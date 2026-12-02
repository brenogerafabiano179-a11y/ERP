import { FileText, Plus } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoLink, Cabecalho, Cartao, Indicador, Selo, SeloStatus, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BuscaUrl, LinhaLink } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { data, moeda } from '@/lib/formato'

export const metadata = { title: 'Vendas' }

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; status?: string; q?: string; pagina?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('vendas')
  const tipo = sp.tipo === 'orcamento' ? 'orcamento' : 'pedido'
  const statusValidos = tipo === 'orcamento' ? ['rascunho', 'enviado', 'recusado', 'cancelado'] : ['aprovado', 'faturado', 'cancelado']
  const status = sp.status && statusValidos.includes(sp.status) ? sp.status : 'todos'
  const q = (sp.q ?? '').trim()
  const voc = ctx.seg.vocabulario

  const d = await ler(ctx, async (db) => {
    const p: unknown[] = [tipo]; const w = ['v.tipo = $1']
    if (status !== 'todos') { p.push(status); w.push(`v.status = $${p.length}`) }
    if (q) { p.push(`%${q}%`); w.push(`(pe.nome ilike $${p.length} or v.numero::text = $${p.length + 1})`); p.push(q.replace(/\D/g, '') || '0') }
    const ws = w.join(' and ')
    const linhas = await db.q<{ id: string; numero: number; status: string; data: string; total: number; cliente: string | null; vendedor: string | null; validade: string | null; demo: boolean; origem_tipo: string | null }>(
      `select v.id, v.numero, v.status, v.data, v.total, pe.nome cliente, c.nome vendedor, v.validade, v.demo, v.origem_tipo
       from vendas v left join pessoas pe on pe.id = v.pessoa_id left join colaboradores c on c.id = v.vendedor_id
       where ${ws} order by v.data desc, v.numero desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, p)
    const total = (await db.um<{ n: number }>(`select count(*)::int n from vendas v left join pessoas pe on pe.id = v.pessoa_id where ${ws}`, p))!.n
    const cont = await db.q<{ status: string; n: number; soma: number }>(`select status, count(*)::int n, coalesce(sum(total),0) soma from vendas where tipo = $1 group by 1`, [tipo])
    const mes = await db.um<{ fat: number; qtd: number; conv: number; tot: number }>(
      `select coalesce(sum(total) filter (where status='faturado' and faturado_em >= date_trunc('month', now())),0) fat,
              count(*) filter (where status='faturado' and faturado_em >= date_trunc('month', now()))::int qtd,
              count(*) filter (where tipo='pedido' and origem_tipo is null and criado_em >= now() - interval '90 days')::int conv,
              count(*) filter (where criado_em >= now() - interval '90 days')::int tot from vendas`)
    return { linhas, total, cont, mes }
  })
  const c = (s: string) => d.cont.find((x) => x.status === s)
  const abas = tipo === 'orcamento'
    ? [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'rascunho', rotulo: 'Rascunho', contagem: c('rascunho')?.n ?? 0 }, { valor: 'enviado', rotulo: 'Enviados', contagem: c('enviado')?.n ?? 0 }, { valor: 'recusado', rotulo: 'Recusados', contagem: c('recusado')?.n ?? 0 }]
    : [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'aprovado', rotulo: 'A faturar', contagem: c('aprovado')?.n ?? 0 }, { valor: 'faturado', rotulo: 'Faturados', contagem: c('faturado')?.n ?? 0 }, { valor: 'cancelado', rotulo: 'Cancelados', contagem: c('cancelado')?.n ?? 0 }]
  const titulo = tipo === 'orcamento' ? 'Orçamentos' : 'Pedidos e vendas'

  return (
    <>
      <Cabecalho titulo={titulo}
        descricao={tipo === 'orcamento' ? 'Propostas enviadas aos clientes. Ao aprovar, o orçamento vira pedido com a mesma numeração.' : 'Ao faturar um pedido, o sistema baixa o estoque, gera as contas a receber e a comissão do vendedor.'}
        acoes={pode(ctx, 'vendas', 'criar') && <BotaoLink href={`/vendas/novo?tipo=${tipo}`} variante="primario"><Plus size={15} /> {tipo === 'orcamento' ? 'Novo orçamento' : `Novo ${voc.pedido.toLowerCase()}`}</BotaoLink>} />
      {tipo === 'pedido' && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Indicador rotulo="Faturado no mês" valor={moeda(d.mes!.fat)} detalhe={`${d.mes!.qtd} venda(s)`} />
          <Indicador rotulo="Aguardando faturamento" valor={moeda(c('aprovado')?.soma ?? 0)} detalhe={`${c('aprovado')?.n ?? 0} pedido(s)`} />
          <Indicador rotulo="Ticket médio do mês" valor={moeda(d.mes!.qtd ? d.mes!.fat / d.mes!.qtd : 0)} />
        </div>
      )}
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl parametro="status" padrao="todos" opcoes={abas} />
          <BuscaUrl placeholder={`${voc.cliente} ou número`} />
        </div>
        {d.linhas.length ? (
          <Tabela>
            <thead><tr><Th>Nº</Th><Th>{voc.cliente}</Th><Th>Data</Th>{tipo === 'orcamento' && <Th>Validade</Th>}<Th>Vendedor</Th><Th>Situação</Th><Th direita>Total</Th></tr></thead>
            <tbody>
              {d.linhas.map((v) => (
                <LinhaLink key={v.id} href={`/vendas/${v.id}`}>
                  <Td className="num font-medium text-ink">{v.numero}</Td>
                  <Td className="text-ink">{v.cliente ?? '—'}{v.origem_tipo === 'os' && <span className="ml-2"><Selo tom="info">{voc.os}</Selo></span>}{v.demo && <span className="ml-2"><Selo tom="aviso">Demonstração</Selo></span>}</Td>
                  <Td>{data(v.data)}</Td>
                  {tipo === 'orcamento' && <Td>{data(v.validade)}</Td>}
                  <Td>{v.vendedor ?? '—'}</Td>
                  <Td><SeloStatus status={v.status} /></Td>
                  <Td direita className="font-medium text-ink">{moeda(v.total)}</Td>
                </LinhaLink>
              ))}
            </tbody>
          </Tabela>
        ) : <Vazio icone={<FileText size={18} />} titulo={q ? 'Nada encontrado' : tipo === 'orcamento' ? 'Nenhum orçamento' : 'Nenhuma venda'} descricao={q ? 'Tente outro termo.' : 'Crie o primeiro pelo botão acima ou pela busca rápida (Ctrl K).'} />}
        <Paginacao total={d.total} pagina={sp.pagina} base="/vendas" params={{ tipo, status: sp.status, q: sp.q }} />
      </Cartao>
    </>
  )
}
