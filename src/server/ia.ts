import 'server-only'
import { tenant, type Db } from './db'
import { pode } from './auth'
import type { Ctx } from './acao'
import type { Modulo } from '@/lib/permissoes'
import { hoje } from './servicos/financeiro'
import { dre, intervalo, vendasResumo } from './relatorios'

/**
 * Assistente de IA: o modelo só enxerga dados por meio destas ferramentas de LEITURA.
 * Cada ferramenta roda dentro de tenant() (RLS da empresa) e só é oferecida se o perfil
 * do usuário tiver permissão de ver o módulo correspondente. Nada aqui altera dados.
 */
type Ferramenta = { nome: string; descricao: string; modulo: Modulo; schema: Record<string, unknown>; executar: (db: Db, ctx: Ctx, e: Record<string, unknown>) => Promise<unknown> }
const periodoSchema = { type: 'string', enum: ['mes', 'mes_anterior', 'trimestre', 'semestre', 'ano', '12m'], description: 'Período de análise' }
const lim = (n: unknown, max = 50) => Math.min(max, Math.max(1, Number(n) || 10))

export const FERRAMENTAS: Ferramenta[] = [
  { nome: 'resumo_financeiro', modulo: 'financeiro', descricao: 'DRE gerencial resumido (receita, custos, despesas, resultado) por mês no período, e saldos das contas.',
    schema: { type: 'object', properties: { periodo: periodoSchema, regime: { type: 'string', enum: ['competencia', 'caixa'] } } },
    async executar(db, _c, e) {
      const { de, ate } = intervalo(e.periodo as string)
      const r = await dre(db, de, ate, e.regime === 'caixa' ? 'caixa' : 'competencia')
      const saldos = await db.q(`select c.nome, c.saldo_inicial + coalesce((select sum(case when l.tipo='receber' then l.valor_pago else -l.valor_pago end) from lancamentos l where l.conta_id = c.id and l.status='pago'),0) saldo from contas_financeiras c where c.ativo`)
      return { de, ate, meses: r.meses, grupos: r.grupos.map((g) => ({ grupo: g.rotulo, total: g.total, porMes: g.porMes, principais: g.categorias.slice(0, 6).map((c) => ({ categoria: c.nome, total: c.total })) })),
        resultado_liquido: r.liquido, saldos_contas: saldos }
    } },
  { nome: 'contas', modulo: 'financeiro', descricao: 'Lista contas a receber ou a pagar em aberto, vencidas ou a vencer nos próximos dias.',
    schema: { type: 'object', properties: { tipo: { type: 'string', enum: ['receber', 'pagar'] }, situacao: { type: 'string', enum: ['vencidas', 'a_vencer'] }, dias: { type: 'integer', description: 'Janela para a vencer (padrão 30)' }, limite: { type: 'integer' } }, required: ['tipo', 'situacao'] },
    async executar(db, _c, e) {
      const venc = e.situacao === 'vencidas' ? 'l.vencimento < $1' : `l.vencimento between $1 and ($1::date + ${Math.min(365, Number(e.dias) || 30)})`
      const linhas = await db.q(`select l.descricao, p.nome pessoa, l.vencimento, l.valor from lancamentos l left join pessoas p on p.id = l.pessoa_id
        where l.tipo = $2 and l.status = 'aberto' and ${venc} order by l.vencimento limit ${lim(e.limite)}`, [hoje(), e.tipo === 'pagar' ? 'pagar' : 'receber'])
      const tot = await db.um(`select count(*)::int qtd, coalesce(sum(valor),0) total from lancamentos l where l.tipo = $2 and l.status = 'aberto' and ${venc}`, [hoje(), e.tipo === 'pagar' ? 'pagar' : 'receber'])
      return { hoje: hoje(), ...tot, titulos: linhas }
    } },
  { nome: 'vendas', modulo: 'vendas', descricao: 'Faturamento, ticket médio, vendas por mês, por vendedor, produtos e clientes que mais compraram no período.',
    schema: { type: 'object', properties: { periodo: periodoSchema } },
    async executar(db, ctx, e) {
      const { de, ate } = intervalo(e.periodo as string)
      const v = await vendasResumo(db, de, ate)
      const verCusto = pode(ctx, 'financeiro')
      return { de, ate, totais: verCusto ? v.totais : { ...v.totais, custo: undefined }, porMes: v.porMes, porVendedor: v.porVendedor,
        produtos: v.porProduto.slice(0, 15).map((p) => (verCusto ? p : { ...p, custo: undefined })), clientes: v.porCliente.slice(0, 15) }
    } },
  { nome: 'clientes_inativos', modulo: 'vendas', descricao: 'Clientes que já compraram mas não compram há X dias (para reativação).',
    schema: { type: 'object', properties: { dias: { type: 'integer' }, limite: { type: 'integer' } } },
    async executar(db, _c, e) {
      return db.q(`select p.nome, p.telefone, max(v.faturado_em)::date ultima_compra, count(*)::int compras, sum(v.total) total from vendas v join pessoas p on p.id = v.pessoa_id
        where v.status = 'faturado' group by p.id having max(v.faturado_em) < now() - ($1 || ' days')::interval order by sum(v.total) desc limit ${lim(e.limite)}`, [String(Math.min(3650, Number(e.dias) || 90))])
    } },
  { nome: 'estoque', modulo: 'estoque', descricao: 'Saldos de estoque; pode filtrar só itens abaixo do mínimo ou buscar por nome.',
    schema: { type: 'object', properties: { somente_baixo: { type: 'boolean' }, busca: { type: 'string' }, limite: { type: 'integer' } } },
    async executar(db, ctx, e) {
      const w = [`ativo and tipo = 'produto' and controla_estoque`]; const p: unknown[] = []
      if (e.somente_baixo) w.push('estoque_minimo > 0 and estoque_atual <= estoque_minimo')
      if (e.busca) { p.push(`%${String(e.busca).slice(0, 60)}%`); w.push(`nome ilike $${p.length}`) }
      const custo = pode(ctx, 'financeiro') ? ', custo' : ''
      return db.q(`select nome, unidade, estoque_atual, estoque_minimo, preco${custo} from produtos where ${w.join(' and ')} order by nome limit ${lim(e.limite)}`, p)
    } },
  { nome: 'ordens_servico', modulo: 'servicos', descricao: 'Ordens de serviço/atendimentos por status, com cliente, responsável, previsão e valor.',
    schema: { type: 'object', properties: { status: { type: 'string', enum: ['ativas', 'aberta', 'em_andamento', 'aguardando', 'concluida', 'faturada', 'cancelada'] }, limite: { type: 'integer' } } },
    async executar(db, _c, e) {
      const st = !e.status || e.status === 'ativas' ? "o.status in ('aberta','em_andamento','aguardando')" : 'o.status = $1'
      return db.q(`select o.numero, p.nome cliente, o.objeto, o.status, o.prioridade, c.nome responsavel, o.previsao, o.agendada_para, o.total
        from ordens_servico o join pessoas p on p.id = o.pessoa_id left join colaboradores c on c.id = o.responsavel_id where ${st} order by o.criado_em desc limit ${lim(e.limite)}`,
        !e.status || e.status === 'ativas' ? [] : [e.status])
    } },
  { nome: 'funil_crm', modulo: 'crm', descricao: 'Oportunidades por etapa do funil, valores, previsão ponderada e oportunidades paradas.',
    schema: { type: 'object', properties: {} },
    async executar(db) {
      const etapas = await db.q(`select f.nome etapa, f.tipo, f.probabilidade, count(o.id)::int qtd, coalesce(sum(o.valor),0) valor from funil_etapas f left join oportunidades o on o.etapa_id = f.id group by f.id order by f.ordem`)
      const paradas = await db.q(`select o.titulo, coalesce(p.nome, o.contato_nome) contato, f.nome etapa, o.valor, o.atualizado_em::date desde from oportunidades o join funil_etapas f on f.id = o.etapa_id left join pessoas p on p.id = o.pessoa_id
        where f.tipo = 'aberta' and o.atualizado_em < now() - interval '14 days' order by o.valor desc limit 15`)
      return { etapas, paradas_ha_mais_de_14_dias: paradas }
    } },
  { nome: 'buscar_cadastro', modulo: 'cadastros', descricao: 'Busca clientes ou fornecedores por nome, documento ou telefone e mostra o histórico resumido.',
    schema: { type: 'object', properties: { termo: { type: 'string' } }, required: ['termo'] },
    async executar(db, _c, e) {
      const t = `%${String(e.termo ?? '').slice(0, 60)}%`
      return db.q(`select p.nome, p.cliente, p.fornecedor, p.telefone, p.email, p.cidade,
          (select count(*)::int from vendas v where v.pessoa_id = p.id and v.status = 'faturado') compras,
          (select coalesce(sum(valor),0) from lancamentos l where l.pessoa_id = p.id and l.tipo='receber' and l.status='aberto' and l.vencimento < current_date) vencido
        from pessoas p where p.nome ilike $1 or p.documento ilike $1 or p.telefone ilike $1 order by p.nome limit 10`, [t])
    } },
]

export const iaConfigurada = () => Boolean(process.env.ANTHROPIC_API_KEY)
export const LIMITE_DIARIO = 80

type Bloco = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> } | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }
type Msg = { role: 'user' | 'assistant'; content: string | Bloco[] }

function sistemaPrompt(ctx: Ctx) {
  const e = ctx.empresa
  return `Você é o assistente de gestão do Growthfy ERP para a empresa "${e.fantasia || e.razao_social}" (segmento: ${ctx.seg.nome}). Hoje é ${hoje()}.
Responda em português do Brasil, direto e prático, como um consultor de gestão. Use as ferramentas para buscar números reais antes de afirmar qualquer dado da empresa; nunca invente valores.
Se uma ferramenta não existir para o que foi pedido, diga que você não tem acesso a esse dado (pode ser falta de permissão do perfil do usuário).
Você só lê dados: não consegue criar, alterar ou excluir registros; indique a tela do sistema onde o usuário faz isso.
Formate valores em R$ e datas em dd/mm/aaaa. Seja breve: use listas curtas só quando ajudarem. Vocabulário do segmento: clientes = "${ctx.seg.vocabulario.clientes}", ordens = "${ctx.seg.vocabulario.oss}".`
}

async function chamarModelo(sistema: string, msgs: Msg[], ferramentas: Ferramenta[]) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-sonnet-5-5', max_tokens: 1500, system: sistema, messages: msgs,
      tools: ferramentas.map((f) => ({ name: f.nome, description: f.descricao, input_schema: f.schema })) }),
    signal: AbortSignal.timeout(60000),
  })
  if (!r.ok) {
    const t = await r.text().catch(() => '')
    console.error('IA erro', r.status, t.slice(0, 500))
    throw new Error(r.status === 401 ? 'Chave da API de IA inválida.' : r.status === 429 ? 'Limite da API de IA atingido. Tente em instantes.' : 'O serviço de IA não respondeu.')
  }
  return r.json() as Promise<{ content: Bloco[]; stop_reason: string; usage: { input_tokens: number; output_tokens: number } }>
}

/** Executa uma conversa: histórico salvo no banco, até 6 rodadas de ferramentas. */
export async function responder(ctx: Ctx, conversaId: string, historico: Msg[]) {
  const disponiveis = FERRAMENTAS.filter((f) => pode(ctx, f.modulo))
  const msgs = [...historico]
  const usadas: { nome: string; entrada: unknown; ok: boolean }[] = []
  let tin = 0, tout = 0
  for (let rodada = 0; rodada < 6; rodada++) {
    const r = await chamarModelo(sistemaPrompt(ctx), msgs, disponiveis)
    tin += r.usage.input_tokens; tout += r.usage.output_tokens
    msgs.push({ role: 'assistant', content: r.content })
    const chamadas = r.content.filter((b): b is Extract<Bloco, { type: 'tool_use' }> => b.type === 'tool_use')
    if (r.stop_reason !== 'tool_use' || !chamadas.length) {
      const texto = r.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('\n').trim()
      return { texto: texto || 'Não consegui formular uma resposta.', usadas, tin, tout }
    }
    const resultados: Bloco[] = []
    for (const c of chamadas) {
      const f = disponiveis.find((x) => x.nome === c.name)
      try {
        if (!f) throw new Error('Ferramenta indisponível para este perfil.')
        const dados = await tenant(ctx.empresa.id, ctx.usuario.id, (db) => f.executar(db, ctx, c.input ?? {}))
        usadas.push({ nome: c.name, entrada: c.input, ok: true })
        resultados.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(dados).slice(0, 60000) })
      } catch (err) {
        usadas.push({ nome: c.name, entrada: c.input, ok: false })
        resultados.push({ type: 'tool_result', tool_use_id: c.id, content: (err as Error).message, is_error: true })
      }
    }
    msgs.push({ role: 'user', content: resultados })
  }
  return { texto: 'A pergunta exigiu consultas demais. Tente algo mais específico.', usadas, tin, tout }
}
