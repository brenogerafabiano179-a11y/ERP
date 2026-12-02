'use server'

import { z } from 'zod'
import { executar, validar, ErroNegocio, zOpc } from '@/server/acao'
import { salvarDocumento, aprovarOrcamento, faturarPedido, cancelarVenda, mudarStatusOrcamento, pagarComissoes, A_VISTA } from '@/server/servicos/vendas'
import { hoje } from '@/server/servicos/financeiro'

const R = ['/vendas', '/inicio', '/financeiro', '/estoque']

const schemaDoc = z.object({
  id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  tipo: z.enum(['orcamento', 'pedido']),
  pessoa_id: z.string().uuid('Selecione o cliente'),
  vendedor_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida'),
  validade: z.string().optional().nullable().transform((v) => v || null),
  desconto: z.coerce.number().min(0, 'Desconto inválido'),
  forma_pagamento: zOpc(40),
  parcelas: z.coerce.number().int().min(1).max(60),
  primeiro_vencimento: z.string().optional().nullable().transform((v) => v || null),
  observacoes: zOpc(2000),
  origem_tipo: z.string().optional().nullable().transform((v) => v || null),
  origem_id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
  itens: z.array(z.object({
    produto_id: z.string().uuid().nullable().or(z.literal('')).transform((v) => v || null),
    descricao: z.string().trim().min(1, 'Descreva o item').max(200),
    quantidade: z.coerce.number().positive('Quantidade inválida'),
    preco_unit: z.coerce.number().min(0, 'Preço inválido'),
    desconto: z.coerce.number().min(0).default(0),
  })).min(1, 'Adicione ao menos um item'),
})

export async function salvarVenda(e: unknown) {
  const ehEdicao = Boolean((e as { id?: string })?.id)
  return executar('vendas', ehEdicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(schemaDoc, e)
    if (A_VISTA.includes(d.forma_pagamento ?? '') && d.parcelas > 1) throw new ErroNegocio(`${d.forma_pagamento} não permite parcelamento.`, { parcelas: 'Use 1 parcela' })
    const id = await salvarDocumento(db, ctx, { ...d, primeiro_vencimento: d.primeiro_vencimento ?? hoje() })
    if (d.origem_tipo === 'oportunidade' && d.origem_id) await db.q('update oportunidades set venda_id = $2 where id = $1', [d.origem_id, id])
    return id
  }, { revalidar: R, msg: ehEdicao ? 'Documento atualizado.' : 'Documento criado.' })
}

export async function acaoVenda(e: { id: string; acao: 'enviar' | 'recusar' | 'aprovar' | 'faturar' | 'cancelar'; motivo?: string }) {
  const perm = e.acao === 'cancelar' ? 'excluir' : 'editar'
  return executar('vendas', perm, async (db, ctx) => {
    const id = validar(z.string().uuid(), e.id)
    switch (e.acao) {
      case 'enviar': return mudarStatusOrcamento(db, ctx, id, 'enviado')
      case 'recusar': return mudarStatusOrcamento(db, ctx, id, 'recusado')
      case 'aprovar': return aprovarOrcamento(db, ctx, id)
      case 'faturar': return faturarPedido(db, ctx, id)
      case 'cancelar': return cancelarVenda(db, ctx, id, e.motivo ?? '')
    }
  }, {
    revalidar: R,
    msg: { enviar: 'Orçamento marcado como enviado.', recusar: 'Orçamento recusado.', aprovar: 'Orçamento aprovado e convertido em pedido.', faturar: 'Pedido faturado: estoque, contas a receber e comissão gerados.', cancelar: 'Cancelado com estornos.' }[e.acao],
  })
}

export async function pagarComissoesAcao(e: { ids: string[]; vencimento: string }) {
  return executar('pessoas', 'editar', async (db, ctx) => {
    const d = validar(z.object({ ids: z.array(z.string().uuid()).min(1, 'Selecione comissões'), vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), e)
    await pagarComissoes(db, ctx, d.ids, d.vencimento)
  }, { revalidar: ['/pessoas', '/financeiro'], msg: 'Comissões enviadas para contas a pagar.' })
}
