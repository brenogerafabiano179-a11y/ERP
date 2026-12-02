import 'server-only'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { sistema, type Db } from './db'
import { confereSenha, hashToken, novoToken, ErroAcesso } from './auth'
import { ErroNegocio } from './acao'

/**
 * Autenticação do painel Growthfy: tabela, cookie e sessão próprios, sem relação
 * com os usuários das empresas. Um login de cliente nunca abre o painel, e vice-versa.
 */
export const COOKIE_ADMIN = 'gf_admin'
const HORAS = 8
export type Papel = 'dono' | 'operacao' | 'suporte'
export type Admin = { id: string; nome: string; email: string; papel: Papel; sessaoId: string }

// Quem pode o quê no painel
const REGRAS: Record<string, Papel[]> = {
  ver: ['dono', 'operacao', 'suporte'],
  suporte: ['dono', 'operacao', 'suporte'],
  empresas: ['dono', 'operacao'],
  financeiro: ['dono', 'operacao'],
  planos: ['dono'],
  config: ['dono'],
}
export type Area = keyof typeof REGRAS
export const adminPode = (a: Admin | null, area: Area) => Boolean(a && REGRAS[area].includes(a.papel))

export async function autenticarAdmin(email: string, senha: string) {
  return sistema(async (db) => {
    const a = await db.um<{ id: string; senha_hash: string; ativo: boolean; tentativas: number; bloqueado_ate: string | null }>(
      'select id, senha_hash, ativo, tentativas, bloqueado_ate from admins_plataforma where email = $1', [email.trim().toLowerCase()])
    if (!a || !a.ativo) { await confereSenha(senha, '$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv'); return null }
    if (a.bloqueado_ate && new Date(a.bloqueado_ate) > new Date()) throw new ErroAcesso('Muitas tentativas. Aguarde 30 minutos.')
    if (!(await confereSenha(senha, a.senha_hash))) {
      await db.q(`update admins_plataforma set tentativas = tentativas + 1, bloqueado_ate = case when tentativas + 1 >= 5 then now() + interval '30 minutes' end where id = $1`, [a.id])
      return null
    }
    await db.q('update admins_plataforma set tentativas = 0, bloqueado_ate = null, ultimo_acesso = now() where id = $1', [a.id])
    return a.id
  })
}

export async function criarSessaoAdmin(adminId: string) {
  const token = novoToken()
  await sistema((db) => db.q(`insert into admin_sessoes (admin_id, token_hash, expira_em) values ($1, $2, now() + interval '${HORAS} hours')`, [adminId, hashToken(token)]))
  ;(await cookies()).set(COOKIE_ADMIN, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: HORAS * 3600 })
  await auditarAdmin(null, adminId, 'entrar', 'sessao', null)
}

export async function encerrarSessaoAdmin() {
  const jar = await cookies(); const t = jar.get(COOKIE_ADMIN)?.value
  if (t) await sistema((db) => db.q('delete from admin_sessoes where token_hash = $1', [hashToken(t)]))
  jar.delete(COOKIE_ADMIN)
}

export const obterAdmin = cache(async (): Promise<Admin | null> => {
  const t = (await cookies()).get(COOKIE_ADMIN)?.value
  if (!t) return null
  return sistema((db) => db.um<Admin>(
    `select a.id, a.nome, a.email, a.papel, s.id "sessaoId" from admin_sessoes s join admins_plataforma a on a.id = s.admin_id
     where s.token_hash = $1 and s.expira_em > now() and a.ativo`, [hashToken(t)]))
})

export async function exigirAdminPagina(area: Area = 'ver') {
  const a = await obterAdmin()
  if (!a) redirect('/admin/entrar')
  if (!adminPode(a, area)) redirect('/admin?sem_acesso=1')
  return a
}

export async function auditarAdmin(db: Db | null, adminId: string, acao: string, entidade: string, id: string | null, detalhes?: unknown) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const f = (d: Db) => d.q('insert into admin_auditoria (admin_id, acao, entidade, entidade_id, detalhes, ip) values ($1,$2,$3,$4,$5,$6)', [adminId, acao, entidade, id, detalhes ? JSON.stringify(detalhes) : null, ip])
  if (db) await f(db); else await sistema(f)
}

/** Ação do painel: confere sessão e papel, roda como erp_app numa transação e audita. */
export async function executarAdmin<T>(area: Area, fn: (db: Db, a: Admin) => Promise<T>, revalidar: string[] = []): Promise<{ ok: true; dados?: T; msg?: string } | { ok: false; erro: string }> {
  const { revalidatePath } = await import('next/cache')
  try {
    const a = await obterAdmin()
    if (!a) return { ok: false, erro: 'Sessão do painel expirada.' }
    if (!adminPode(a, area)) return { ok: false, erro: 'Seu papel no painel não permite esta ação.' }
    const dados = await sistema((db) => fn(db, a))
    for (const p of revalidar) revalidatePath(p)
    return { ok: true, dados, msg: 'Feito.' }
  } catch (e) {
    const m = (e as Error).message
    if (e instanceof ErroNegocio || e instanceof ErroAcesso) return { ok: false, erro: m }
    console.error('[admin]', e); return { ok: false, erro: 'Não foi possível concluir.' }
  }
}
