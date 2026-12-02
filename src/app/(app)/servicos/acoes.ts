'use server'

import { z } from 'zod'
import { executar, validar, zOpc, ErroNegocio } from '@/server/acao'
import { salvarOS, mudarStatusOS, faturarOS, STATUS_OS } from '@/server/servicos/operacoes'
import { A_VISTA } from '@/server/servicos/vendas'
import { hoje } from '@/server/servicos/financeiro'

const R = ['/servicos', '/vendas', '/financeiro', '/estoque', '/inicio']
const uuidOpc = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null)

export async function salvarOSAcao(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('servicos', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({
      id: uuidOpc, pessoa_id: z.string().uuid('Selecione o cliente'), responsavel_id: uuidOpc,
      objeto: z.string().trim().min(2, 'Descreva o que será atendido').max(200), problema: zOpc(2000), diagnostico: zOpc(2000),
      prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']),
      agendada_para: z.string().optional().nullable().transform((v) => (v ? new Date(v).toISOString() : null)),
      previsao: z.string().optional().nullable().transform((v) => v || null),
      campos: z.record(z.string(), z.string().max(300)).default({}),
      itens: z.array(z.object({ produto_id: uuidOpc, descricao: z.string().trim().min(1, 'Descreva o item').max(200), quantidade: z.coerce.number().positive('Quantidade inválida'), preco_unit: z.coerce.number().min(0, 'Preço inválido') })).default([]),
    }), e)
    return salvarOS(db, ctx, d)
  }, { revalidar: R, msg: 'Ordem salva.' })
}

export async function mudarStatusOSAcao(e: { id: string; status: string; nota?: string }) {
  return executar('servicos', 'editar', async (db, ctx) => {
    const d = validar(z.object({ id: z.string().uuid(), status: z.enum(STATUS_OS), nota: zOpc(500) }), e)
    if (d.status === 'faturada') throw new ErroNegocio('Use "Faturar" para gerar a cobrança.')
    await mudarStatusOS(db, ctx, d.id, d.status, d.nota)
  }, { revalidar: R, msg: 'Status atualizado.' })
}

export async function faturarOSAcao(e: unknown) {
  return executar('vendas', 'criar', async (db, ctx) => {
    const d = validar(z.object({ id: z.string().uuid(), forma_pagamento: z.string().min(1, 'Escolha a forma'), parcelas: z.coerce.number().int().min(1).max(24),
      primeiro_vencimento: z.string().optional().nullable().transform((v) => v || null) }), e)
    const avista = A_VISTA.includes(d.forma_pagamento)
    return faturarOS(db, ctx, d.id, { forma_pagamento: d.forma_pagamento, parcelas: avista ? 1 : d.parcelas, primeiro_vencimento: avista ? hoje() : d.primeiro_vencimento ?? hoje() })
  }, { revalidar: R, msg: 'Ordem faturada: venda e contas a receber criadas.' })
}
