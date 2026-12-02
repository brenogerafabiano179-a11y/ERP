'use server'

import { z } from 'zod'
import { executar, validar, zOpc } from '@/server/acao'
import { salvarCompra, receberCompra, mudarStatusCompra } from '@/server/servicos/operacoes'

const R = ['/compras', '/estoque', '/financeiro', '/inicio']
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
const dataOpc = z.string().optional().nullable().transform((v) => v || null)

export async function salvarCompraAcao(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('compras', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({
      id: z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null),
      fornecedor_id: z.string().uuid('Selecione o fornecedor'), data, previsao: dataOpc,
      parcelas: z.coerce.number().int().min(1).max(24), primeiro_vencimento: dataOpc, observacoes: zOpc(2000),
      itens: z.array(z.object({ produto_id: z.string().uuid('Escolha o produto'), quantidade: z.coerce.number().positive('Quantidade inválida'), custo_unit: z.coerce.number().min(0, 'Custo inválido') }))
        .min(1, 'Adicione ao menos um item'),
    }), e)
    return salvarCompra(db, ctx, d)
  }, { revalidar: R, msg: 'Compra salva.' })
}

export async function acaoCompra(e: { id: string; acao: 'enviar' | 'receber' | 'cancelar' }) {
  const acao = e?.acao === 'receber' ? 'editar' : e?.acao === 'cancelar' ? 'excluir' : 'editar'
  return executar('compras', acao, async (db, ctx) => {
    const d = validar(z.object({ id: z.string().uuid(), acao: z.enum(['enviar', 'receber', 'cancelar']) }), e)
    if (d.acao === 'receber') await receberCompra(db, ctx, d.id)
    else await mudarStatusCompra(db, ctx, d.id, d.acao === 'enviar' ? 'enviado' : 'cancelado')
  }, { revalidar: R, msg: e?.acao === 'receber' ? 'Compra recebida: estoque e contas a pagar atualizados.' : 'Compra atualizada.' })
}
