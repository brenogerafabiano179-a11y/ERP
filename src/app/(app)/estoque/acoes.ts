'use server'

import { z } from 'zod'
import { executar, validar, auditar, zOpc, garantirDaEmpresa, ErroNegocio } from '@/server/acao'
import { movimentar } from '@/server/servicos/estoque'

const R = ['/estoque', '/cadastros/produtos', '/inicio']

/** Entrada avulsa, saída avulsa (perda, uso interno) ou ajuste por contagem. Sempre passa pelo serviço único. */
export async function movimentarManual(e: unknown) {
  return executar('estoque', 'editar', async (db, ctx) => {
    const d = validar(z.object({
      produto_id: z.string().uuid('Escolha o produto'),
      tipo: z.enum(['entrada', 'saida', 'ajuste']),
      quantidade: z.coerce.number().min(0, 'Quantidade inválida'),
      custo_unit: z.union([z.literal(''), z.coerce.number().min(0)]).optional().transform((v) => (v === '' || v == null ? null : Number(v))),
      observacao: zOpc(300),
    }), e)
    if (d.tipo !== 'ajuste' && d.quantidade <= 0) throw new ErroNegocio('Informe uma quantidade maior que zero.', { quantidade: 'Maior que zero' })
    if (d.tipo !== 'entrada' && !d.observacao) throw new ErroNegocio('Explique o motivo da saída ou do ajuste.', { observacao: 'Obrigatório' })
    await garantirDaEmpresa(db, 'produtos', d.produto_id, 'Produto')
    const r = await movimentar(db, ctx, { ...d, origem_tipo: 'manual' })
    if (r === null) throw new ErroNegocio('Este item não controla estoque.')
    await auditar(db, ctx, `estoque_${d.tipo}`, 'produto', d.produto_id, null, d)
  }, { revalidar: R, msg: 'Movimento registrado.' })
}
