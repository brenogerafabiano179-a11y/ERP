import 'server-only'
import { sistema } from './db'
import { confereSenha, hashSenha, hashToken, novoToken } from './auth'
import { emails, urlBase } from './email'

const VALIDADE_MIN = 60

/** Pede a redefinição. Sempre "dá certo" para quem chama: não revela se o e-mail existe. */
export async function solicitarRedefinicao(email: string, ip: string) {
  const token = novoToken()
  const u = await sistema(async (db) => {
    const u = await db.um<{ id: string; nome: string; email: string; bloqueado: boolean }>('select id, nome, email, bloqueado from usuarios where email = $1', [email.trim().toLowerCase()])
    if (!u || u.bloqueado) return null
    // no máximo 3 pedidos válidos por hora por conta
    const rec = await db.um<{ n: number }>(`select count(*)::int n from redefinicoes_senha where usuario_id = $1 and criado_em > now() - interval '1 hour'`, [u.id])
    if (rec!.n >= 3) return null
    await db.q(`update redefinicoes_senha set usado_em = now() where usuario_id = $1 and usado_em is null`, [u.id]) // invalida pedidos anteriores
    await db.q(`insert into redefinicoes_senha (usuario_id, token_hash, expira_em, ip) values ($1, $2, now() + interval '${VALIDADE_MIN} minutes', $3)`, [u.id, hashToken(token), ip])
    return u
  })
  if (u) await emails.recuperarSenha(u.email, u.nome, `${urlBase()}/redefinir/${token}`)
}

export async function tokenRedefinicaoValido(token: string) {
  return sistema((db) => db.um<{ email: string }>(
    `select u.email from redefinicoes_senha r join usuarios u on u.id = r.usuario_id where r.token_hash = $1 and r.usado_em is null and r.expira_em > now()`, [hashToken(token)]))
}

/** Troca a senha pelo link do e-mail: uso único, encerra todas as sessões e desbloqueia a conta. */
export async function redefinirSenha(token: string, senha: string) {
  const h = await hashSenha(senha)
  const u = await sistema(async (db) => {
    const r = await db.um<{ id: string; usuario_id: string }>(`select id, usuario_id from redefinicoes_senha where token_hash = $1 and usado_em is null and expira_em > now() for update`, [hashToken(token)])
    if (!r) return null
    await db.q('update redefinicoes_senha set usado_em = now() where id = $1', [r.id])
    const u = await db.um<{ id: string; nome: string; email: string }>(`update usuarios set senha_hash = $2, tentativas = 0, bloqueado_ate = null where id = $1 returning id, nome, email`, [r.usuario_id, h])
    await db.q('delete from sessoes where usuario_id = $1', [r.usuario_id])
    return u
  })
  if (u) await emails.senhaAlterada(u.email, u.nome)
  return u
}

/** Troca de senha logado: confere a atual e encerra as outras sessões. */
export async function alterarSenha(usuarioId: string, sessaoId: string, atual: string, nova: string) {
  const u = await sistema((db) => db.um<{ senha_hash: string; nome: string; email: string }>('select senha_hash, nome, email from usuarios where id = $1', [usuarioId]))
  if (!u || !(await confereSenha(atual, u.senha_hash))) return false
  const h = await hashSenha(nova)
  await sistema(async (db) => {
    await db.q('update usuarios set senha_hash = $2 where id = $1', [usuarioId, h])
    await db.q('delete from sessoes where usuario_id = $1 and id <> $2', [usuarioId, sessaoId])
  })
  await emails.senhaAlterada(u.email, u.nome)
  return true
}
