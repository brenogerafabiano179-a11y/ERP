'use server'

import { z } from 'zod'
import { executar, validar, auditar, ErroNegocio } from '@/server/acao'
import { trocarPlano } from '@/server/servicos/cobranca'

const R = ['/configuracoes/assinatura', '/configuracoes/modulos', '/inicio']

/**
 * Troca de plano. A empresa (tenant) só tem leitura em planos/assinaturas/faturas;
 * a escrita roda como erp_app depois de validar a permissão de administrar configurações.
 * Sem gateway de pagamento configurado, a fatura nasce pendente e é baixada pelo painel Growthfy.
 */
export async function escolherPlano(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ plano_id: z.string().uuid(), ciclo: z.enum(['mensal', 'anual']) }), e)
    await trocarPlano(db, ctx, d.plano_id, d.ciclo)
  }, { revalidar: R, msg: 'Plano atualizado.', mesmoSomenteLeitura: true, comoSistema: true })
}

export async function cancelarAssinatura(e: { motivo?: string }) {
  return executar('config', 'administrar', async (db, ctx) => {
    if (!ctx.proprietario) throw new ErroNegocio('Só o proprietário da conta pode cancelar a assinatura.')
    const d = validar(z.object({ motivo: z.string().trim().min(3, 'Conte o motivo').max(500) }), e)
    const s = db
    {
      await s.q(`update assinaturas set status = 'cancelada', cancelada_em = now() where empresa_id = $1 and status <> 'cancelada'`, [ctx.empresa.id])
      await s.q(`update faturas_plataforma set status = 'cancelada' where empresa_id = $1 and status = 'pendente'`, [ctx.empresa.id])
      await s.q(`update empresas set status = 'cancelada', atualizado_em = now() where id = $1`, [ctx.empresa.id])
    }
    await auditar(db, ctx, 'cancelar_assinatura', 'empresa', ctx.empresa.id, null, d)
  }, { revalidar: R, msg: 'Assinatura cancelada. Os dados ficam disponíveis para consulta e exportação.', mesmoSomenteLeitura: true, comoSistema: true })
}
