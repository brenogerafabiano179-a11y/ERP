import 'server-only'
import type { Db } from '../db'
import { ErroNegocio, auditar, garantirDaEmpresa, type Ctx } from '../acao'

export const FORMAS_PAGAMENTO = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência', 'Crediário'] as const

export function somaDias(data: string, dias: number) {
  const d = new Date(data + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10)
}
export function somaMeses(data: string, meses: number) {
  const d = new Date(data + 'T12:00:00Z'); const dia = d.getUTCDate()
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + meses)
  const ult = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ult)); return d.toISOString().slice(0, 10)
}
export const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) // America/Sao_Paulo
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Divide um valor em parcelas que somam exatamente o total (centavos na última). */
export function dividir(total: number, n: number): number[] {
  const base = Math.floor((total * 100) / n) / 100
  const arr = Array(n).fill(base)
  arr[n - 1] = r2(total - base * (n - 1))
  return arr
}

export async function categoriaPorNome(db: Db, nome: string, tipo: 'receita' | 'despesa'): Promise<string | null> {
  const c = await db.um<{ id: string }>('select id from categorias_financeiras where nome = $1 and tipo = $2 and ativo limit 1', [nome, tipo])
  return c?.id ?? null
}

export async function contaPadrao(db: Db): Promise<string | null> {
  const c = await db.um<{ id: string }>(`select id from contas_financeiras where ativo order by (tipo = 'banco') desc, nome limit 1`)
  return c?.id ?? null
}

type NovoTitulo = {
  tipo: 'receber' | 'pagar'
  descricao: string
  pessoa_id?: string | null
  categoria_id?: string | null
  centro_custo_id?: string | null
  conta_id?: string | null
  valor: number
  parcelas?: number
  primeiro_vencimento: string
  intervalo?: 'mensal' | number // número = dias
  competencia?: string
  forma_pagamento?: string | null
  origem_tipo?: string | null
  origem_id?: string | null
  observacoes?: string | null
  quitar_em?: string | null // títulos à vista (Pix/dinheiro no ato) já nascem pagos
}

/** Gera um ou mais títulos (parcelas). Retorna os ids criados. */
export async function criarTitulos(db: Db, ctx: Ctx, t: NovoTitulo): Promise<string[]> {
  const n = Math.max(1, Math.min(60, t.parcelas ?? 1))
  if (!(t.valor > 0)) throw new ErroNegocio('O valor precisa ser maior que zero.')
  await garantirDaEmpresa(db, 'pessoas', t.pessoa_id, 'Pessoa')
  await garantirDaEmpresa(db, 'categorias_financeiras', t.categoria_id, 'Categoria')
  await garantirDaEmpresa(db, 'centros_custo', t.centro_custo_id, 'Centro de custo')
  await garantirDaEmpresa(db, 'contas_financeiras', t.conta_id, 'Conta')
  const valores = dividir(r2(t.valor), n)
  const ids: string[] = []
  const conta = t.conta_id ?? (t.quitar_em ? await contaPadrao(db) : null)
  for (let i = 0; i < n; i++) {
    const venc = t.intervalo && typeof t.intervalo === 'number' ? somaDias(t.primeiro_vencimento, t.intervalo * i) : somaMeses(t.primeiro_vencimento, i)
    const pago = t.quitar_em && n === 1
    const r = await db.um<{ id: string }>(
      `insert into lancamentos (empresa_id, tipo, descricao, pessoa_id, categoria_id, centro_custo_id, conta_id, valor, vencimento, competencia,
         status, pago_em, valor_pago, forma_pagamento, parcela, total_parcelas, origem_tipo, origem_id, observacoes, criado_por)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8,$9, $10,$11,$12,$13,$14,$15,$16,$17,$18, app_usuario()) returning id`,
      [t.tipo, n > 1 ? `${t.descricao} (${i + 1}/${n})` : t.descricao, t.pessoa_id ?? null, t.categoria_id ?? null, t.centro_custo_id ?? null,
       conta, valores[i], venc, t.competencia ?? t.primeiro_vencimento,
       pago ? 'pago' : 'aberto', pago ? t.quitar_em : null, pago ? valores[i] : null, t.forma_pagamento ?? null,
       i + 1, n, t.origem_tipo ?? 'manual', t.origem_id ?? null, t.observacoes ?? null])
    ids.push(r!.id)
  }
  await auditar(db, ctx, 'criar', 'lancamento', ids[0], null, { tipo: t.tipo, descricao: t.descricao, valor: t.valor, parcelas: n, origem: t.origem_tipo })
  return ids
}

export async function baixarTitulo(db: Db, ctx: Ctx, id: string, b: { pago_em: string; juros: number; desconto: number; conta_id: string | null; forma_pagamento: string | null }) {
  const l = await db.um<{ id: string; status: string; valor: number; descricao: string }>('select id, status, valor, descricao from lancamentos where id = $1 for update', [id])
  if (!l) throw new ErroNegocio('Título não encontrado.')
  if (l.status !== 'aberto') throw new ErroNegocio('Só é possível baixar títulos em aberto.')
  const valorPago = r2(l.valor + b.juros - b.desconto)
  if (valorPago <= 0) throw new ErroNegocio('O desconto não pode ser maior que o valor.')
  await garantirDaEmpresa(db, 'contas_financeiras', b.conta_id, 'Conta')
  const conta = b.conta_id ?? (await contaPadrao(db))
  if (!conta) throw new ErroNegocio('Cadastre uma conta (caixa ou banco) em Configurações › Financeiro antes de dar baixa.')
  await db.q(`update lancamentos set status = 'pago', pago_em = $2, valor_pago = $3, juros = $4, desconto = $5, conta_id = $6,
              forma_pagamento = coalesce($7, forma_pagamento), atualizado_em = now() where id = $1`,
    [id, b.pago_em, valorPago, b.juros, b.desconto, conta, b.forma_pagamento])
  await auditar(db, ctx, 'baixar', 'lancamento', id, { status: 'aberto' }, { status: 'pago', valor_pago: valorPago, pago_em: b.pago_em })
}

export async function estornarBaixa(db: Db, ctx: Ctx, id: string) {
  const l = await db.um<{ status: string }>('select status from lancamentos where id = $1 for update', [id])
  if (!l || l.status !== 'pago') throw new ErroNegocio('Só é possível estornar títulos pagos.')
  await db.q(`update lancamentos set status = 'aberto', pago_em = null, valor_pago = null, juros = 0, desconto = 0, atualizado_em = now() where id = $1`, [id])
  await auditar(db, ctx, 'estornar_baixa', 'lancamento', id, { status: 'pago' }, { status: 'aberto' })
}

/**
 * Cancela os títulos de uma origem (venda, compra, comissão).
 * Abertos → cancelados. Pagos → mantidos (histórico) e é gerado um estorno no sentido contrário.
 */
export async function cancelarTitulosDaOrigem(db: Db, ctx: Ctx, origemTipo: string, origemId: string, motivo: string) {
  const ts = await db.q<{ id: string; tipo: 'receber' | 'pagar'; status: string; valor_pago: number | null; pessoa_id: string | null; descricao: string }>(
    `select id, tipo, status, valor_pago, pessoa_id, descricao from lancamentos where origem_tipo = $1 and origem_id = $2 and status <> 'cancelado' for update`, [origemTipo, origemId])
  let estornado = 0
  for (const t of ts) {
    if (t.status === 'aberto') {
      await db.q(`update lancamentos set status = 'cancelado', observacoes = coalesce(observacoes || ' · ', '') || $2, atualizado_em = now() where id = $1`, [t.id, `Cancelado: ${motivo}`])
    } else if (t.status === 'pago' && t.valor_pago) {
      estornado += t.valor_pago
    }
  }
  if (estornado > 0) {
    const tipoEstorno = ts[0].tipo === 'receber' ? 'pagar' : 'receber'
    const cat = await categoriaPorNome(db, tipoEstorno === 'pagar' ? 'Devoluções e cancelamentos' : 'Outras receitas', tipoEstorno === 'pagar' ? 'despesa' : 'receita')
    await criarTitulos(db, ctx, {
      tipo: tipoEstorno, descricao: `Estorno · ${ts[0].descricao.replace(/ \(\d+\/\d+\)$/, '')}`, pessoa_id: ts[0].pessoa_id,
      categoria_id: cat, valor: r2(estornado), primeiro_vencimento: hoje(), origem_tipo: 'estorno', origem_id: origemId,
      observacoes: `Valor já recebido/pago antes do cancelamento. Motivo: ${motivo}`,
    })
  }
  return { cancelados: ts.filter((t) => t.status === 'aberto').length, estornado: r2(estornado) }
}
