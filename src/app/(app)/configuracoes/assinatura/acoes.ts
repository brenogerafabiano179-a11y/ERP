'use server'

import { z } from 'zod'
import { executar, validar, auditar, ErroNegocio } from '@/server/acao'
import { hoje, somaDias } from '@/server/servicos/financeiro'

const R = ['/configuracoes/assinatura', '/configuracoes/modulos', '/inicio']

/**
 * Troca de plano. A empresa (tenant) só tem leitura em planos/assinaturas/faturas;
 * a escrita roda como erp_app depois de validar a permissão de administrar configurações.
 * Sem gateway de pagamento configurado, a fatura nasce pendente e é baixada pelo painel Growthfy.
 */
export async function escolherPlano(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ plano_id: z.string().uuid(), ciclo: z.enum(['mensal', 'anual']) }), e)
    const empId = ctx.empresa.id
    const s = db
    const usados = (await db.um<{ n: number }>('select count(*)::int n from membros where ativo and empresa_id = $1', [empId]))!.n
    {
      const p = await s.um<{ id: string; nome: string; preco_mensal: number; limite_usuarios: number | null; modulos: string[] }>('select * from planos where id = $1 and ativo', [d.plano_id])
      if (!p) throw new ErroNegocio('Plano indisponível.')
      if (p.limite_usuarios != null && usados > p.limite_usuarios) throw new ErroNegocio(`O plano ${p.nome} permite ${p.limite_usuarios} usuário(s) e a empresa tem ${usados} ativo(s). Desative usuários antes.`)
      const emp = (await s.um<{ status: string; trial_ate: string | null; modulos: string[]; plano_id: string | null }>('select status, trial_ate, modulos, plano_id from empresas where id = $1 for update', [empId]))!
      const atual = await s.um<{ plano_id: string; ciclo: string }>(`select plano_id, ciclo from assinaturas where empresa_id = $1 and status <> 'cancelada' order by criado_em desc limit 1`, [empId])
      if (atual && atual.plano_id === p.id && atual.ciclo === d.ciclo && emp.status !== 'cancelada') throw new ErroNegocio('Este já é o seu plano atual.')
      const modulos = emp.modulos.filter((m) => m === 'dashboard' || m === 'config' || p.modulos.includes(m))
      const valor = d.ciclo === 'anual' ? Math.round(p.preco_mensal * 10 * 100) / 100 : p.preco_mensal
      const emTeste = emp.status === 'trial' && emp.trial_ate && emp.trial_ate >= hoje()
      const venc = emTeste ? somaDias(emp.trial_ate!, 1) : hoje()
      await s.q(`update assinaturas set status = 'cancelada', cancelada_em = now() where empresa_id = $1 and status <> 'cancelada'`, [empId])
      const a = await s.um<{ id: string }>(`insert into assinaturas (empresa_id, plano_id, status, ciclo, valor, proxima_cobranca) values ($1,$2,$3,$4,$5,$6) returning id`,
        [empId, p.id, emTeste ? 'trial' : 'ativa', d.ciclo, valor, venc])
      await s.q(`update faturas_plataforma set status = 'cancelada' where empresa_id = $1 and status = 'pendente'`, [empId])
      await s.q(`insert into faturas_plataforma (empresa_id, assinatura_id, descricao, valor, vencimento) values ($1,$2,$3,$4,$5)`,
        [empId, a!.id, `Growthfy ERP · plano ${p.nome} (${d.ciclo})`, valor, venc])
      await s.q(`update empresas set plano_id = $2, modulos = $3, status = case when status = 'cancelada' then 'inadimplente' else status end, atualizado_em = now() where id = $1`, [empId, p.id, modulos])
      await auditar(db, ctx, 'trocar_plano', 'empresa', empId, { plano_id: emp.plano_id }, { plano_id: p.id, ciclo: d.ciclo, valor, desativados: emp.modulos.filter((m) => !modulos.includes(m)) })
    }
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
