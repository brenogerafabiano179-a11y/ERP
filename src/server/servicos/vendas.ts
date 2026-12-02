import 'server-only'
import type { Db } from '../db'
import { ErroNegocio, auditar, garantirDaEmpresa, type Ctx } from '../acao'
import { movimentar } from './estoque'
import { cancelarTitulosDaOrigem, categoriaPorNome, criarTitulos, hoje, r2 } from './financeiro'

export type ItemEntrada = { produto_id: string | null; descricao: string; quantidade: number; preco_unit: number; desconto: number }
export type DocumentoEntrada = {
  id?: string | null
  tipo: 'orcamento' | 'pedido'
  pessoa_id: string
  vendedor_id: string | null
  data: string
  validade: string | null
  desconto: number
  forma_pagamento: string | null
  parcelas: number
  primeiro_vencimento: string | null
  observacoes: string | null
  itens: ItemEntrada[]
  origem_tipo?: string | null
  origem_id?: string | null
}

export const A_VISTA = ['Pix', 'Dinheiro', 'Cartão de débito']

/** Cria ou atualiza orçamento/pedido (só enquanto não faturado). */
export async function salvarDocumento(db: Db, ctx: Ctx, d: DocumentoEntrada): Promise<string> {
  if (!d.itens.length) throw new ErroNegocio('Adicione ao menos um item.')
  await garantirDaEmpresa(db, 'pessoas', d.pessoa_id, 'Cliente')
  await garantirDaEmpresa(db, 'colaboradores', d.vendedor_id, 'Vendedor')
  // custo e validação dos produtos
  const itens = [] as (ItemEntrada & { total: number; custo_unit: number })[]
  for (const it of d.itens) {
    let custo = 0
    if (it.produto_id) {
      const p = await db.um<{ custo: number; ativo: boolean }>('select custo, ativo from produtos where id = $1', [it.produto_id])
      if (!p) throw new ErroNegocio('Produto inexistente na lista de itens.')
      custo = p.custo
    }
    const total = r2(it.quantidade * it.preco_unit - it.desconto)
    if (total < 0) throw new ErroNegocio(`O desconto do item "${it.descricao}" é maior que o valor.`)
    itens.push({ ...it, total, custo_unit: custo })
  }
  const subtotal = r2(itens.reduce((s, i) => s + i.total, 0))
  if (d.desconto > subtotal) throw new ErroNegocio('O desconto geral é maior que o subtotal.')
  const total = r2(subtotal - d.desconto)

  let id = d.id ?? null
  if (id) {
    const atual = await db.um<{ status: string; tipo: string }>('select status, tipo from vendas where id = $1 for update', [id])
    if (!atual) throw new ErroNegocio('Documento não encontrado.')
    if (['faturado', 'cancelado'].includes(atual.status)) throw new ErroNegocio('Documento faturado ou cancelado não pode ser alterado.')
    await db.q(`update vendas set pessoa_id=$2, vendedor_id=$3, data=$4, validade=$5, subtotal=$6, desconto=$7, total=$8, forma_pagamento=$9,
                parcelas=$10, primeiro_vencimento=$11, observacoes=$12, atualizado_em=now() where id=$1`,
      [id, d.pessoa_id, d.vendedor_id, d.data, d.validade, subtotal, d.desconto, total, d.forma_pagamento, d.parcelas, d.primeiro_vencimento, d.observacoes])
    await db.q('delete from venda_itens where venda_id = $1', [id])
  } else {
    const numero = (await db.um<{ n: number }>("select proximo_numero('venda') as n"))!.n
    const r = await db.um<{ id: string }>(
      `insert into vendas (empresa_id, numero, tipo, status, pessoa_id, vendedor_id, data, validade, subtotal, desconto, total, forma_pagamento,
         parcelas, primeiro_vencimento, observacoes, origem_tipo, origem_id, criado_por)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, app_usuario()) returning id`,
      [numero, d.tipo, d.tipo === 'orcamento' ? 'rascunho' : 'aprovado', d.pessoa_id, d.vendedor_id, d.data, d.validade, subtotal, d.desconto, total,
       d.forma_pagamento, d.parcelas, d.primeiro_vencimento, d.observacoes, d.origem_tipo ?? null, d.origem_id ?? null])
    id = r!.id
  }
  for (const i of itens) {
    await db.q(`insert into venda_itens (empresa_id, venda_id, produto_id, descricao, quantidade, preco_unit, desconto, total, custo_unit)
                values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8)`, [id, i.produto_id, i.descricao, i.quantidade, i.preco_unit, i.desconto, i.total, i.custo_unit])
  }
  await auditar(db, ctx, d.id ? 'editar' : 'criar', d.tipo, id, null, { total, itens: itens.length })
  return id!
}

export async function mudarStatusOrcamento(db: Db, ctx: Ctx, id: string, status: 'enviado' | 'recusado') {
  const v = await db.um<{ tipo: string; status: string }>('select tipo, status from vendas where id = $1 for update', [id])
  if (!v || v.tipo !== 'orcamento') throw new ErroNegocio('Orçamento não encontrado.')
  if (!['rascunho', 'enviado'].includes(v.status)) throw new ErroNegocio('Este orçamento já foi aprovado, recusado ou cancelado.')
  await db.q('update vendas set status = $2, atualizado_em = now() where id = $1', [id, status])
  await auditar(db, ctx, status === 'enviado' ? 'enviar' : 'recusar', 'orcamento', id, { status: v.status }, { status })
}

/** Aprovar orçamento = convertê-lo em pedido (mesmo documento, mesma numeração). */
export async function aprovarOrcamento(db: Db, ctx: Ctx, id: string) {
  const v = await db.um<{ tipo: string; status: string; origem_tipo: string | null; origem_id: string | null }>('select tipo, status, origem_tipo, origem_id from vendas where id = $1 for update', [id])
  if (!v || v.tipo !== 'orcamento') throw new ErroNegocio('Orçamento não encontrado.')
  if (!['rascunho', 'enviado'].includes(v.status)) throw new ErroNegocio('Só orçamentos em rascunho ou enviados podem ser aprovados.')
  await db.q(`update vendas set tipo = 'pedido', status = 'aprovado', atualizado_em = now() where id = $1`, [id])
  if (v.origem_tipo === 'oportunidade' && v.origem_id) {
    const ganha = await db.um<{ id: string }>(`select id from funil_etapas where tipo = 'ganha' order by ordem limit 1`)
    if (ganha) await db.q('update oportunidades set etapa_id = $2, atualizado_em = now() where id = $1', [v.origem_id, ganha.id])
  }
  await auditar(db, ctx, 'aprovar', 'orcamento', id, { tipo: 'orcamento' }, { tipo: 'pedido', status: 'aprovado' })
}

/**
 * Faturar pedido: baixa estoque, gera contas a receber (parcelas ou à vista já pago),
 * gera comissão do vendedor. Tudo na mesma transação.
 */
export async function faturarPedido(db: Db, ctx: Ctx, id: string) {
  const v = await db.um<{ id: string; numero: number; tipo: string; status: string; pessoa_id: string | null; vendedor_id: string | null; total: number;
    forma_pagamento: string | null; parcelas: number; primeiro_vencimento: string | null; data: string }>(
    'select * from vendas where id = $1 for update', [id])
  if (!v || v.tipo !== 'pedido') throw new ErroNegocio('Pedido não encontrado.')
  if (v.status !== 'aprovado') throw new ErroNegocio(v.status === 'faturado' ? 'Este pedido já foi faturado.' : 'Só pedidos aprovados podem ser faturados.')
  if (!v.pessoa_id) throw new ErroNegocio('Informe o cliente antes de faturar.')
  if (!(v.total > 0)) throw new ErroNegocio('O total do pedido precisa ser maior que zero.')

  const itens = await db.q<{ produto_id: string | null; quantidade: number; tipo: string | null }>(
    `select vi.produto_id, vi.quantidade, p.tipo from venda_itens vi left join produtos p on p.id = vi.produto_id where vi.venda_id = $1 order by vi.produto_id`, [id])
  for (const i of itens) {
    if (i.produto_id && i.tipo === 'produto')
      await movimentar(db, ctx, { produto_id: i.produto_id, tipo: 'saida', quantidade: i.quantidade, origem_tipo: 'venda', origem_id: id, observacao: `Pedido nº ${v.numero}` })
  }

  // custo dos itens congelado no momento da venda (custo médio vigente), base do CMV no DRE
  await db.q(`update venda_itens vi set custo_unit = p.custo from produtos p where p.id = vi.produto_id and vi.venda_id = $1`, [id])

  const soServico = itens.every((i) => i.tipo === 'servico' || !i.produto_id)
  const categoria = await categoriaPorNome(db, soServico ? 'Prestação de serviços' : 'Vendas de produtos', 'receita')
  const aVista = A_VISTA.includes(v.forma_pagamento ?? '') && v.parcelas === 1
  await criarTitulos(db, ctx, {
    tipo: 'receber', descricao: `Pedido nº ${v.numero}`, pessoa_id: v.pessoa_id, categoria_id: categoria, valor: v.total,
    parcelas: v.parcelas, primeiro_vencimento: v.primeiro_vencimento ?? hoje(), competencia: v.data,
    forma_pagamento: v.forma_pagamento, origem_tipo: 'venda', origem_id: id, quitar_em: aVista ? hoje() : null,
  })

  if (v.vendedor_id) {
    const c = await db.um<{ comissao_pct: number }>('select comissao_pct from colaboradores where id = $1', [v.vendedor_id])
    if (c && c.comissao_pct > 0) {
      await db.q(`insert into comissoes (empresa_id, venda_id, colaborador_id, base, percentual, valor) values (app_empresa(), $1,$2,$3,$4,$5)`,
        [id, v.vendedor_id, v.total, c.comissao_pct, r2((v.total * c.comissao_pct) / 100)])
    }
  }
  await db.q(`update vendas set status = 'faturado', faturado_em = now(), atualizado_em = now() where id = $1`, [id])
  await auditar(db, ctx, 'faturar', 'pedido', id, { status: 'aprovado' }, { status: 'faturado', total: v.total })
}

/** Cancelar respeitando estornos: estoque volta, títulos abertos cancelam, pagos geram estorno, comissões estornam. */
export async function cancelarVenda(db: Db, ctx: Ctx, id: string, motivo: string) {
  if (!motivo.trim()) throw new ErroNegocio('Informe o motivo do cancelamento.')
  const v = await db.um<{ numero: number; tipo: string; status: string; origem_tipo: string | null; origem_id: string | null }>(
    'select numero, tipo, status, origem_tipo, origem_id from vendas where id = $1 for update', [id])
  if (!v) throw new ErroNegocio('Documento não encontrado.')
  if (v.status === 'cancelado') throw new ErroNegocio('Já está cancelado.')
  let resumo = { cancelados: 0, estornado: 0 }
  if (v.status === 'faturado') {
    const itens = await db.q<{ produto_id: string | null; quantidade: number; custo_unit: number; tipo: string | null }>(
      `select vi.produto_id, vi.quantidade, vi.custo_unit, p.tipo from venda_itens vi left join produtos p on p.id = vi.produto_id where vi.venda_id = $1 order by vi.produto_id`, [id])
    for (const i of itens) {
      if (i.produto_id && i.tipo === 'produto')
        await movimentar(db, ctx, { produto_id: i.produto_id, tipo: 'entrada', quantidade: i.quantidade, custo_unit: i.custo_unit, origem_tipo: 'cancelamento', origem_id: id, observacao: `Cancelamento do pedido nº ${v.numero}` })
    }
    resumo = await cancelarTitulosDaOrigem(db, ctx, 'venda', id, motivo)
    await db.q(`update comissoes set status = 'estornada' where venda_id = $1 and status = 'pendente'`, [id])
    if (v.origem_tipo === 'os' && v.origem_id)
      await db.q(`update ordens_servico set status = 'concluida', venda_id = null where id = $1`, [v.origem_id])
  }
  await db.q(`update vendas set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = $2, atualizado_em = now() where id = $1`, [id, motivo])
  await auditar(db, ctx, 'cancelar', v.tipo, id, { status: v.status }, { status: 'cancelado', motivo, ...resumo })
  return resumo
}

/** Paga comissões selecionadas gerando um título a pagar para o colaborador. */
export async function pagarComissoes(db: Db, ctx: Ctx, ids: string[], vencimento: string) {
  const cs = await db.q<{ id: string; colaborador_id: string; valor: number; status: string; nome: string }>(
    `select c.id, c.colaborador_id, c.valor, c.status, co.nome from comissoes c join colaboradores co on co.id = c.colaborador_id where c.id = any($1::uuid[]) for update of c`, [ids])
  if (!cs.length) throw new ErroNegocio('Selecione comissões pendentes.')
  if (cs.some((c) => c.status !== 'pendente')) throw new ErroNegocio('Só comissões pendentes podem ser pagas.')
  const porColab = new Map<string, { nome: string; total: number; ids: string[] }>()
  for (const c of cs) {
    const g = porColab.get(c.colaborador_id) ?? { nome: c.nome, total: 0, ids: [] }
    g.total = r2(g.total + c.valor); g.ids.push(c.id); porColab.set(c.colaborador_id, g)
  }
  const cat = await categoriaPorNome(db, 'Comissões', 'despesa')
  for (const [, g] of porColab) {
    const [tid] = await criarTitulos(db, ctx, { tipo: 'pagar', descricao: `Comissões · ${g.nome}`, categoria_id: cat, valor: g.total, primeiro_vencimento: vencimento, origem_tipo: 'comissao' })
    await db.q(`update comissoes set status = 'paga' where id = any($1::uuid[])`, [g.ids])
    await auditar(db, ctx, 'pagar_comissoes', 'comissao', tid, null, { ids: g.ids, total: g.total })
  }
}
