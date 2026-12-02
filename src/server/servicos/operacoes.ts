import 'server-only'
import type { Db } from '../db'
import { ErroNegocio, auditar, garantirDaEmpresa, type Ctx } from '../acao'
import { movimentar } from './estoque'
import { categoriaPorNome, criarTitulos, hoje, r2 } from './financeiro'
import { faturarPedido, salvarDocumento } from './vendas'

// ------------------------------------------------------------------ Compras
export type CompraEntrada = {
  id?: string | null; fornecedor_id: string; data: string; previsao: string | null; parcelas: number
  primeiro_vencimento: string | null; observacoes: string | null
  itens: { produto_id: string; quantidade: number; custo_unit: number }[]
}

export async function salvarCompra(db: Db, ctx: Ctx, c: CompraEntrada) {
  if (!c.itens.length) throw new ErroNegocio('Adicione ao menos um item.')
  const f = await db.um<{ fornecedor: boolean }>('select fornecedor from pessoas where id = $1', [c.fornecedor_id])
  if (!f?.fornecedor) throw new ErroNegocio('Selecione um fornecedor cadastrado.')
  const total = r2(c.itens.reduce((s, i) => s + i.quantidade * i.custo_unit, 0))
  let id = c.id ?? null
  if (id) {
    const a = await db.um<{ status: string }>('select status from compras where id = $1 for update', [id])
    if (!a) throw new ErroNegocio('Compra não encontrada.')
    if (a.status !== 'rascunho' && a.status !== 'enviado') throw new ErroNegocio('Compra recebida ou cancelada não pode ser alterada.')
    await db.q(`update compras set fornecedor_id=$2, data=$3, previsao=$4, total=$5, parcelas=$6, primeiro_vencimento=$7, observacoes=$8 where id=$1`,
      [id, c.fornecedor_id, c.data, c.previsao, total, c.parcelas, c.primeiro_vencimento, c.observacoes])
    await db.q('delete from compra_itens where compra_id = $1 order by produto_id', [id])
  } else {
    const n = (await db.um<{ n: number }>("select proximo_numero('compra') as n"))!.n
    id = (await db.um<{ id: string }>(
      `insert into compras (empresa_id, numero, fornecedor_id, data, previsao, total, parcelas, primeiro_vencimento, observacoes, criado_por)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8, app_usuario()) returning id`,
      [n, c.fornecedor_id, c.data, c.previsao, total, c.parcelas, c.primeiro_vencimento, c.observacoes]))!.id
  }
  for (const i of c.itens) {
    const p = await db.um<{ tipo: string }>('select tipo from produtos where id = $1', [i.produto_id])
    if (p?.tipo !== 'produto') throw new ErroNegocio('Só produtos (não serviços) entram em compras.')
    await db.q(`insert into compra_itens (empresa_id, compra_id, produto_id, quantidade, custo_unit, total) values (app_empresa(), $1,$2,$3,$4,$5)`,
      [id, i.produto_id, i.quantidade, i.custo_unit, r2(i.quantidade * i.custo_unit)])
  }
  await auditar(db, ctx, c.id ? 'editar' : 'criar', 'compra', id, null, { total })
  return id!
}

export async function receberCompra(db: Db, ctx: Ctx, id: string) {
  const c = await db.um<{ numero: number; status: string; fornecedor_id: string; total: number; parcelas: number; primeiro_vencimento: string | null }>(
    'select numero, status, fornecedor_id, total, parcelas, primeiro_vencimento from compras where id = $1 for update', [id])
  if (!c) throw new ErroNegocio('Compra não encontrada.')
  if (!['rascunho', 'enviado'].includes(c.status)) throw new ErroNegocio('Esta compra já foi recebida ou cancelada.')
  const itens = await db.q<{ produto_id: string; quantidade: number; custo_unit: number }>('select produto_id, quantidade, custo_unit from compra_itens where compra_id = $1 order by produto_id', [id])
  for (const i of itens)
    await movimentar(db, ctx, { produto_id: i.produto_id, tipo: 'entrada', quantidade: i.quantidade, custo_unit: i.custo_unit, origem_tipo: 'compra', origem_id: id, observacao: `Compra nº ${c.numero}` })
  const cat = await categoriaPorNome(db, 'Compras de mercadorias', 'despesa')
  await criarTitulos(db, ctx, {
    tipo: 'pagar', descricao: `Compra nº ${c.numero}`, pessoa_id: c.fornecedor_id, categoria_id: cat, valor: c.total,
    parcelas: c.parcelas, primeiro_vencimento: c.primeiro_vencimento ?? hoje(), origem_tipo: 'compra', origem_id: id,
  })
  await db.q(`update compras set status = 'recebido', recebido_em = now() where id = $1`, [id])
  await auditar(db, ctx, 'receber', 'compra', id, { status: c.status }, { status: 'recebido' })
}

export async function mudarStatusCompra(db: Db, ctx: Ctx, id: string, status: 'enviado' | 'cancelado') {
  const c = await db.um<{ status: string }>('select status from compras where id = $1 for update', [id])
  if (!c) throw new ErroNegocio('Compra não encontrada.')
  if (c.status === 'recebido') throw new ErroNegocio('Compra já recebida: para devolver mercadoria, faça um ajuste de estoque e um lançamento a receber do fornecedor.')
  if (c.status === 'cancelado') throw new ErroNegocio('Compra já cancelada.')
  await db.q('update compras set status = $2 where id = $1', [id, status])
  await auditar(db, ctx, status === 'enviado' ? 'enviar' : 'cancelar', 'compra', id, { status: c.status }, { status })
}

// ------------------------------------------------------------- Ordens de serviço
export const STATUS_OS = ['aberta', 'em_andamento', 'aguardando', 'concluida', 'faturada', 'cancelada'] as const
const TRANSICOES: Record<string, string[]> = {
  aberta: ['em_andamento', 'aguardando', 'concluida', 'cancelada'],
  em_andamento: ['aguardando', 'concluida', 'cancelada'],
  aguardando: ['em_andamento', 'concluida', 'cancelada'],
  concluida: ['em_andamento'],
  faturada: [],
  cancelada: [],
}

export type OsEntrada = {
  id?: string | null; pessoa_id: string; responsavel_id: string | null; objeto: string; problema: string | null; diagnostico: string | null
  prioridade: string; agendada_para: string | null; previsao: string | null; campos: Record<string, string>
  itens: { produto_id: string | null; descricao: string; quantidade: number; preco_unit: number }[]
}

export async function salvarOS(db: Db, ctx: Ctx, o: OsEntrada) {
  await garantirDaEmpresa(db, 'pessoas', o.pessoa_id, 'Cliente')
  await garantirDaEmpresa(db, 'colaboradores', o.responsavel_id, 'Responsável')
  for (const i of o.itens) await garantirDaEmpresa(db, 'produtos', i.produto_id, 'Item')
  const total = r2(o.itens.reduce((s, i) => s + i.quantidade * i.preco_unit, 0))
  let id = o.id ?? null
  if (id) {
    const a = await db.um<{ status: string }>('select status from ordens_servico where id = $1 for update', [id])
    if (!a) throw new ErroNegocio('Ordem não encontrada.')
    if (['faturada', 'cancelada'].includes(a.status)) throw new ErroNegocio('Ordem faturada ou cancelada não pode ser alterada.')
    await db.q(`update ordens_servico set pessoa_id=$2, responsavel_id=$3, objeto=$4, problema=$5, diagnostico=$6, prioridade=$7,
                agendada_para=$8, previsao=$9, campos=$10, total=$11 where id=$1`,
      [id, o.pessoa_id, o.responsavel_id, o.objeto, o.problema, o.diagnostico, o.prioridade, o.agendada_para, o.previsao, JSON.stringify(o.campos), total])
    await db.q('delete from os_itens where os_id = $1', [id])
  } else {
    const n = (await db.um<{ n: number }>("select proximo_numero('os') as n"))!.n
    id = (await db.um<{ id: string }>(
      `insert into ordens_servico (empresa_id, numero, pessoa_id, responsavel_id, objeto, problema, diagnostico, prioridade, agendada_para, previsao, campos, total)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
      [n, o.pessoa_id, o.responsavel_id, o.objeto, o.problema, o.diagnostico, o.prioridade, o.agendada_para, o.previsao, JSON.stringify(o.campos), total]))!.id
    await db.q(`insert into os_historico (empresa_id, os_id, de_status, para_status, nota, usuario_id) values (app_empresa(), $1, null, 'aberta', 'Ordem aberta', app_usuario())`, [id])
  }
  for (const i of o.itens)
    await db.q(`insert into os_itens (empresa_id, os_id, produto_id, descricao, quantidade, preco_unit, total) values (app_empresa(), $1,$2,$3,$4,$5,$6)`,
      [id, i.produto_id, i.descricao, i.quantidade, i.preco_unit, r2(i.quantidade * i.preco_unit)])
  await auditar(db, ctx, o.id ? 'editar' : 'criar', 'os', id, null, { total })
  return id!
}

export async function mudarStatusOS(db: Db, ctx: Ctx, id: string, para: string, nota: string | null) {
  const o = await db.um<{ status: string }>('select status from ordens_servico where id = $1 for update', [id])
  if (!o) throw new ErroNegocio('Ordem não encontrada.')
  if (!TRANSICOES[o.status]?.includes(para)) throw new ErroNegocio(`Não é possível passar de "${o.status}" para "${para}".`)
  await db.q(`update ordens_servico set status = $2, concluida_em = case when $2 = 'concluida' then now() else concluida_em end where id = $1`, [id, para])
  await db.q(`insert into os_historico (empresa_id, os_id, de_status, para_status, nota, usuario_id) values (app_empresa(), $1,$2,$3,$4, app_usuario())`, [id, o.status, para, nota])
  await auditar(db, ctx, 'status', 'os', id, { status: o.status }, { status: para })
}

/** Faturar OS concluída: vira pedido faturado (estoque das peças, contas a receber, comissão). */
export async function faturarOS(db: Db, ctx: Ctx, id: string, pg: { forma_pagamento: string; parcelas: number; primeiro_vencimento: string }) {
  const o = await db.um<{ numero: number; status: string; pessoa_id: string; responsavel_id: string | null; objeto: string }>(
    'select numero, status, pessoa_id, responsavel_id, objeto from ordens_servico where id = $1 for update', [id])
  if (!o) throw new ErroNegocio('Ordem não encontrada.')
  if (o.status !== 'concluida') throw new ErroNegocio('Conclua a ordem antes de faturar.')
  const itens = await db.q<{ produto_id: string | null; descricao: string; quantidade: number; preco_unit: number }>('select produto_id, descricao, quantidade, preco_unit from os_itens where os_id = $1', [id])
  if (!itens.length) throw new ErroNegocio('Adicione serviços ou peças à ordem antes de faturar.')
  const vendaId = await salvarDocumento(db, ctx, {
    tipo: 'pedido', pessoa_id: o.pessoa_id, vendedor_id: o.responsavel_id, data: hoje(), validade: null, desconto: 0,
    forma_pagamento: pg.forma_pagamento, parcelas: pg.parcelas, primeiro_vencimento: pg.primeiro_vencimento,
    observacoes: `Gerado da OS nº ${o.numero} · ${o.objeto}`, origem_tipo: 'os', origem_id: id,
    itens: itens.map((i) => ({ ...i, desconto: 0 })),
  })
  await faturarPedido(db, ctx, vendaId)
  await db.q(`update ordens_servico set status = 'faturada', venda_id = $2 where id = $1`, [id, vendaId])
  await db.q(`insert into os_historico (empresa_id, os_id, de_status, para_status, nota, usuario_id) values (app_empresa(), $1,'concluida','faturada','Faturada', app_usuario())`, [id])
  return vendaId
}
