import 'server-only'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { cache } from 'react'
import { sistema } from './db'
import { permite, type Acao, type Modulo, type Permissoes } from '@/lib/permissoes'
import { segmento as obterSegmento, type Segmento } from '@/lib/segmentos'

export const COOKIE = 'gf_sessao'
const DURACAO_DIAS = 14
const MAX_TENTATIVAS = 5
const BLOQUEIO_MIN = 15

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')
export const novoToken = () => randomBytes(32).toString('base64url')

export async function hashSenha(s: string) { return bcrypt.hash(s, 11) }
export async function confereSenha(s: string, h: string) { return bcrypt.compare(s, h) }

export class ErroAcesso extends Error {}

export type Contexto = {
  sessaoId: string
  usuario: { id: string; nome: string; email: string }
  empresa: {
    id: string; razao_social: string; fantasia: string | null; segmento: string; modulos: string[]
    status: string; trial_ate: string | null; onboarding_ok: boolean; config: Record<string, unknown>
    plano_codigo: string | null; plano_nome: string | null; plano_modulos: string[]
  } | null
  membroId: string | null
  proprietario: boolean
  perfil: { id: string; nome: string; permissoes: Permissoes } | null
  empresas: { id: string; nome: string }[]
  seg: Segmento
  global: { manutencao: boolean; aviso: string }
}

async function ipAtual() {
  const h = await headers()
  return (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || null
}

/** Valida e-mail e senha; bloqueia por 15 min após 5 erros seguidos. */
export async function autenticar(email: string, senha: string): Promise<{ ok: true; usuarioId: string } | { ok: false; erro: string }> {
  email = email.trim().toLowerCase()
  return sistema(async (db) => {
    const u = await db.um<{ id: string; senha_hash: string; tentativas: number; bloqueado: boolean; bloqueado_ate: string | null }>(
      'select id, senha_hash, tentativas, bloqueado, bloqueado_ate from usuarios where email = $1', [email])
    const generico = 'E-mail ou senha incorretos.'
    if (!u) { await bcrypt.hash(senha, 4); return { ok: false, erro: generico } }
    if (u.bloqueado) return { ok: false, erro: 'Acesso desativado. Fale com o administrador da sua empresa.' }
    if (u.bloqueado_ate && new Date(u.bloqueado_ate) > new Date())
      return { ok: false, erro: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }
    if (!(await confereSenha(senha, u.senha_hash))) {
      const t = u.tentativas + 1
      // na 5ª falha seguida: bloqueia por BLOQUEIO_MIN e zera o contador para o próximo ciclo
      await db.q(`update usuarios set tentativas = case when $2::int >= $3::int then 0 else $2::int end,
                  bloqueado_ate = case when $2::int >= $3::int then now() + ($4::text || ' minutes')::interval else null end where id = $1`,
        [u.id, t, MAX_TENTATIVAS, String(BLOQUEIO_MIN)])
      return { ok: false, erro: generico }
    }
    await db.q('update usuarios set tentativas = 0, bloqueado_ate = null, ultimo_acesso = now() where id = $1', [u.id])
    return { ok: true, usuarioId: u.id }
  })
}

export async function criarSessao(usuarioId: string, empresaId?: string | null) {
  const token = novoToken()
  const h = await headers()
  const ip = await ipAtual()
  await sistema(async (db) => {
    let emp = empresaId ?? null
    if (!emp) {
      const m = await db.um<{ empresa_id: string }>(
        'select empresa_id from membros where usuario_id = $1 and ativo order by proprietario desc, criado_em limit 1', [usuarioId])
      emp = m?.empresa_id ?? null
    }
    await db.q(`insert into sessoes (usuario_id, empresa_id, token_hash, expira_em, ip, user_agent)
                values ($1, $2, $3, now() + interval '${DURACAO_DIAS} days', $4, $5)`,
      [usuarioId, emp, hashToken(token), ip, (h.get('user-agent') ?? '').slice(0, 300)])
    if (emp) await db.q(`insert into auditoria (empresa_id, usuario_id, acao, entidade, ip) values ($1,$2,'login','sessao',$3)`, [emp, usuarioId, ip])
  })
  const c = await cookies()
  c.set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production',
    maxAge: DURACAO_DIAS * 86400,
  })
}

export async function encerrarSessao() {
  const c = await cookies()
  const t = c.get(COOKIE)?.value
  if (t) await sistema((db) => db.q('delete from sessoes where token_hash = $1', [hashToken(t)]))
  c.delete(COOKIE)
}

/** Lê a sessão atual (uma vez por requisição). */
export const obterContexto = cache(async (): Promise<Contexto | null> => {
  const c = await cookies()
  const t = c.get(COOKIE)?.value
  if (!t) return null
  return sistema(async (db) => {
    const s = await db.um<{ id: string; usuario_id: string; empresa_id: string | null; nome: string; email: string }>(
      `select s.id, s.usuario_id, s.empresa_id, u.nome, u.email from sessoes s join usuarios u on u.id = s.usuario_id
       where s.token_hash = $1 and s.expira_em > now() and not u.bloqueado`, [hashToken(t)])
    if (!s) return null
    const empresas = await db.q<{ id: string; nome: string }>(
      `select e.id, coalesce(e.fantasia, e.razao_social) as nome from membros m join empresas e on e.id = m.empresa_id
       where m.usuario_id = $1 and m.ativo and e.status <> 'cancelada' order by nome`, [s.usuario_id])
    const g = Object.fromEntries((await db.q<{ chave: string; valor: unknown }>(`select chave, valor from config_global where chave in ('manutencao','aviso')`)).map((x) => [x.chave, x.valor]))
    let ctx: Contexto = {
      global: { manutencao: g.manutencao === true, aviso: typeof g.aviso === 'string' ? g.aviso : '' },
      sessaoId: s.id, usuario: { id: s.usuario_id, nome: s.nome, email: s.email },
      empresa: null, membroId: null, proprietario: false, perfil: null, empresas, seg: obterSegmento('geral'),
    }
    if (!s.empresa_id) return ctx
    const r = await db.um<Record<string, unknown>>(
      `select e.id, e.razao_social, e.fantasia, e.segmento, e.modulos, e.status, e.trial_ate::text, e.onboarding_ok, e.config,
              p.codigo as plano_codigo, p.nome as plano_nome, coalesce(p.modulos, '{}') as plano_modulos,
              m.id as membro_id, m.proprietario, pf.id as perfil_id, pf.nome as perfil_nome, pf.permissoes
       from membros m join empresas e on e.id = m.empresa_id join perfis pf on pf.id = m.perfil_id
       left join planos p on p.id = e.plano_id
       where m.usuario_id = $1 and m.empresa_id = $2 and m.ativo`, [s.usuario_id, s.empresa_id])
    if (!r) return ctx
    ctx = {
      ...ctx,
      empresa: {
        id: r.id as string, razao_social: r.razao_social as string, fantasia: r.fantasia as string | null,
        segmento: r.segmento as string, modulos: r.modulos as string[], status: r.status as string,
        trial_ate: r.trial_ate as string | null, onboarding_ok: r.onboarding_ok as boolean,
        config: (r.config as Record<string, unknown>) ?? {}, plano_codigo: r.plano_codigo as string | null,
        plano_nome: r.plano_nome as string | null, plano_modulos: r.plano_modulos as string[],
      },
      membroId: r.membro_id as string, proprietario: r.proprietario as boolean,
      perfil: { id: r.perfil_id as string, nome: r.perfil_nome as string, permissoes: (r.permissoes as Permissoes) ?? {} },
      seg: obterSegmento(r.segmento as string),
    }
    return ctx
  })
})

/** Módulo ligado na empresa, incluído no plano e com a ação permitida ao perfil. */
export function pode(ctx: Contexto | null, modulo: Modulo, acao: Acao = 'ver'): boolean {
  if (!ctx?.empresa || !ctx.perfil) return false
  const e = ctx.empresa
  if (!['dashboard', 'config'].includes(modulo)) {
    if (!e.modulos.includes(modulo)) return false
    if (e.plano_modulos.length && !e.plano_modulos.includes(modulo)) return false
  }
  if (e.status === 'suspensa') return acao === 'ver' && modulo === 'config'
  // cancelada: só configurações, para poder exportar dados e assinar de novo
  if (e.status === 'cancelada') return modulo === 'config' && permite(ctx.perfil.permissoes, modulo, acao)
  return permite(ctx.perfil.permissoes, modulo, acao)
}

export function empresaSomenteLeitura(ctx: Contexto | null) {
  const e = ctx?.empresa
  if (!e) return true
  if (ctx?.global.manutencao) return true
  if (e.status === 'trial' && e.trial_ate && new Date(e.trial_ate + 'T23:59:59-03:00') < new Date()) return true
  // inadimplente: aguardando pagamento (1ª fatura ou renovação vencida há mais de 5 dias)
  return ['suspensa', 'cancelada', 'inadimplente'].includes(e.status)
}

/** Para páginas: exige login, empresa e permissão; senão redireciona. */
export async function exigirPagina(modulo?: Modulo, acao: Acao = 'ver'): Promise<Contexto & { empresa: NonNullable<Contexto['empresa']> }> {
  const ctx = await obterContexto()
  if (!ctx) redirect('/entrar')
  if (!ctx.empresa) redirect('/onboarding')
  if (!ctx.empresa.onboarding_ok) redirect('/onboarding')
  if (modulo && !pode(ctx, modulo, acao)) redirect('/sem-acesso?m=' + modulo)
  return ctx as Contexto & { empresa: NonNullable<Contexto['empresa']> }
}

/** Para ações de servidor: lança erro em vez de redirecionar. */
export async function exigirAcao(modulo: Modulo, acao: Acao) {
  const ctx = await obterContexto()
  if (!ctx?.empresa) throw new ErroAcesso('Sessão expirada. Entre novamente.')
  if (!pode(ctx, modulo, acao)) throw new ErroAcesso('Você não tem permissão para esta ação.')
  if (acao !== 'ver' && empresaSomenteLeitura(ctx))
    throw new ErroAcesso('O período de teste terminou ou a conta está suspensa. Escolha um plano em Configurações › Assinatura.')
  return ctx as Contexto & { empresa: NonNullable<Contexto['empresa']> }
}
