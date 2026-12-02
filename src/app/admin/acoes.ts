'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { autenticarAdmin, criarSessaoAdmin, encerrarSessaoAdmin, executarAdmin, auditarAdmin } from '@/server/admin'
import { ErroAcesso } from '@/server/auth'
import { ErroNegocio } from '@/server/acao'
import { hoje, somaDias } from '@/server/servicos/financeiro'

export async function entrarAdmin(e: unknown): Promise<{ ok: false; erro: string } | { ok: true }> {
  const d = z.object({ email: z.string().email(), senha: z.string().min(1) }).safeParse(e)
  if (!d.success) return { ok: false, erro: 'Informe e-mail e senha.' }
  let id: string | null
  try { id = await autenticarAdmin(d.data.email, d.data.senha) } catch (err) { return { ok: false, erro: err instanceof ErroAcesso ? err.message : 'Falha ao entrar.' } }
  if (!id) return { ok: false, erro: 'E-mail ou senha incorretos.' }
  await criarSessaoAdmin(id)
  redirect('/admin')
}

export async function sairAdmin() { await encerrarSessaoAdmin(); redirect('/admin/entrar') }

const R = ['/admin', '/admin/empresas', '/admin/faturas']

export async function mudarStatusEmpresa(e: { id: string; acao: 'suspender' | 'reativar' | 'estender_teste'; dias?: number; motivo?: string }) {
  return executarAdmin('empresas', async (db, a) => {
    const d = z.object({ id: z.string().uuid(), acao: z.enum(['suspender', 'reativar', 'estender_teste']), dias: z.coerce.number().int().min(1).max(60).optional(), motivo: z.string().trim().max(300).optional() }).parse(e)
    const emp = await db.um<{ status: string; trial_ate: string | null }>('select status, trial_ate from empresas where id = $1 for update', [d.id])
    if (!emp) throw new ErroNegocio('Empresa não encontrada.')
    if (d.acao === 'suspender') {
      if (!d.motivo) throw new ErroNegocio('Informe o motivo da suspensão.')
      await db.q(`update empresas set status = 'suspensa', atualizado_em = now() where id = $1`, [d.id])
    } else if (d.acao === 'reativar') {
      const pago = await db.um(`select 1 from assinaturas where empresa_id = $1 and status = 'ativa'`, [d.id])
      await db.q(`update empresas set status = $2, atualizado_em = now() where id = $1`, [d.id, pago ? 'ativa' : 'trial'])
      if (!pago) await db.q(`update empresas set trial_ate = greatest(coalesce(trial_ate, current_date), $2::date) where id = $1`, [d.id, somaDias(hoje(), 3)])
    } else {
      const base = emp.trial_ate && emp.trial_ate > hoje() ? emp.trial_ate : hoje()
      await db.q(`update empresas set trial_ate = $2, status = 'trial', atualizado_em = now() where id = $1 and status in ('trial','suspensa')`, [d.id, somaDias(base, d.dias ?? 7)])
    }
    await auditarAdmin(db, a.id, d.acao, 'empresa', d.id, { antes: emp, motivo: d.motivo, dias: d.dias })
  }, R)
}

export async function baixarFatura(e: { id: string; acao: 'pagar' | 'cancelar' }) {
  return executarAdmin('financeiro', async (db, a) => {
    const d = z.object({ id: z.string().uuid(), acao: z.enum(['pagar', 'cancelar']) }).parse(e)
    const f = await db.um<{ empresa_id: string; assinatura_id: string | null; status: string; vencimento: string }>('select empresa_id, assinatura_id, status, vencimento from faturas_plataforma where id = $1 for update', [d.id])
    if (!f) throw new ErroNegocio('Fatura não encontrada.')
    if (!['pendente', 'vencida'].includes(f.status)) throw new ErroNegocio('Fatura já paga ou cancelada.')
    if (d.acao === 'cancelar') await db.q(`update faturas_plataforma set status = 'cancelada' where id = $1`, [d.id])
    else {
      await db.q(`update faturas_plataforma set status = 'paga', pago_em = now() where id = $1`, [d.id])
      if (f.assinatura_id) {
        const s = await db.um<{ ciclo: string }>(`update assinaturas set status = 'ativa' where id = $1 returning ciclo`, [f.assinatura_id])
        const prox = s?.ciclo === 'anual' ? `($2::date + interval '1 year')::date` : `($2::date + interval '1 month')::date`
        await db.q(`update assinaturas set proxima_cobranca = ${prox} where id = $1`, [f.assinatura_id, f.vencimento > hoje() ? f.vencimento : hoje()])
      }
      await db.q(`update empresas set status = 'ativa', atualizado_em = now() where id = $1 and status <> 'cancelada'`, [f.empresa_id])
    }
    await auditarAdmin(db, a.id, `fatura_${d.acao}`, 'fatura', d.id, { empresa_id: f.empresa_id })
  }, R)
}

export async function salvarPlano(e: unknown) {
  return executarAdmin('planos', async (db, a) => {
    const d = z.object({ id: z.string().uuid(), preco_mensal: z.coerce.number().min(0), limite_usuarios: z.union([z.literal(''), z.coerce.number().int().min(1)]).transform((v) => (v === '' ? null : v)),
      limite_filiais: z.union([z.literal(''), z.coerce.number().int().min(1)]).transform((v) => (v === '' ? null : v)), modulos: z.array(z.string()).min(1), ativo: z.coerce.boolean() }).parse(e)
    const antes = await db.um('select preco_mensal, limite_usuarios, limite_filiais, modulos, ativo from planos where id = $1', [d.id])
    await db.q('update planos set preco_mensal=$2, limite_usuarios=$3, limite_filiais=$4, modulos=$5, ativo=$6 where id=$1', [d.id, d.preco_mensal, d.limite_usuarios, d.limite_filiais, d.modulos, d.ativo])
    await auditarAdmin(db, a.id, 'editar', 'plano', d.id, { antes, depois: d })
  }, ['/admin/planos'])
}

export async function responderChamadoAdmin(e: unknown) {
  return executarAdmin('suporte', async (db, a) => {
    const d = z.object({ chamado_id: z.string().uuid(), texto: z.string().trim().max(5000).optional().default(''), status: z.enum(['aberto', 'em_atendimento', 'resolvido', 'fechado']) }).parse(e)
    if (d.texto) await db.q(`insert into chamado_mensagens (chamado_id, autor, autor_nome, texto) values ($1, 'growthfy', $2, $3)`, [d.chamado_id, a.nome, d.texto])
    await db.q('update chamados set status = $2, atualizado_em = now() where id = $1', [d.chamado_id, d.status])
    await auditarAdmin(db, a.id, 'responder', 'chamado', d.chamado_id, { status: d.status })
  }, ['/admin/suporte'])
}

export async function salvarConfigGlobal(e: unknown) {
  return executarAdmin('config', async (db, a) => {
    const d = z.object({ trial_dias: z.coerce.number().int().min(1).max(60), manutencao: z.coerce.boolean(), aviso: z.string().trim().max(300).optional().default('') }).parse(e)
    for (const [k, v] of Object.entries(d)) await db.q(`insert into config_global (chave, valor) values ($1, $2) on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`, [k, JSON.stringify(v)])
    await auditarAdmin(db, a.id, 'editar', 'config_global', null, d)
  }, ['/admin/config'])
}
