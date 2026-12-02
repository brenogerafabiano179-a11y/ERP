import 'server-only'
import pg from 'pg'
import { createHash } from 'node:crypto'

/**
 * Camada de acesso ao banco.
 *
 * Toda operação roda dentro de uma transação com papel explícito:
 *  - sistema(): papel erp_app. Só para autenticação, onboarding e painel Growthfy.
 *  - tenant():  papel app_tenant + app.empresa_id. O Postgres (RLS) garante que a
 *               transação só enxerga e grava dados da empresa da sessão.
 */

// numeric e bigint chegam como string; convertemos para number (valores monetários cabem em double).
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)))
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)))
// date fica como 'YYYY-MM-DD' (sem fuso)
pg.types.setTypeParser(1082, (v) => v)

const g = globalThis as unknown as { __pool?: pg.Pool; __poolTenant?: pg.Pool; __segredo?: Promise<string> }

function criarPool(url: string): pg.Pool {
  const local = /127\.0\.0\.1|localhost/.test(url)
  if (!local && !process.env.DATABASE_CA) console.warn('[db] DATABASE_CA ausente: TLS sem verificação do certificado do banco')
  const p = new pg.Pool({
    connectionString: url,
    max: local ? 4 : 10,
    idleTimeoutMillis: 20_000,
    // Em produção o certificado do servidor é verificado com a CA do Supabase (DATABASE_CA, conteúdo PEM).
    // Sem a CA a conexão continua criptografada, mas sem verificação de identidade (registrado no log).
    ssl: local ? undefined : process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA.replace(/\\n/g, '\n'), rejectUnauthorized: true } : { rejectUnauthorized: false },
  })
  // conexão ociosa derrubada pelo banco (reinício, manutenção): registra e segue; o pool abre outra
  p.on('error', (e) => console.error('[db] conexão ociosa perdida:', (e as Error).message))
  return p
}

/** Pool do sistema: login erp_app (autenticação, onboarding, painel Growthfy). */
function pool(): pg.Pool {
  if (!g.__pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada')
    g.__pool = criarPool(process.env.DATABASE_URL)
  }
  return g.__pool
}

/** Pool das empresas: login erp_web (só herda app_tenant). Em desenvolvimento usa o mesmo banco. */
function poolTenant(): pg.Pool {
  if (!process.env.DATABASE_URL_TENANT) return pool()
  if (!g.__poolTenant) g.__poolTenant = criarPool(process.env.DATABASE_URL_TENANT)
  return g.__poolTenant
}

export type Db = {
  q<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  um<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>
}

function wrap(c: pg.PoolClient): Db {
  return {
    async q(sql, params) {
      const r = await c.query(sql, params as unknown[])
      return r.rows
    },
    async um(sql, params) {
      const r = await c.query(sql, params as unknown[])
      return (r.rows[0] as never) ?? null
    },
  }
}

async function tx<T>(p: pg.Pool, setup: (c: pg.PoolClient) => Promise<void>, fn: (db: Db) => Promise<T>): Promise<T> {
  const c = await p.connect()
  try {
    await c.query('begin')
    // nenhuma operação segura linhas indefinidamente nem trava a conexão
    await c.query("set local statement_timeout = '20s'; set local lock_timeout = '8s'; set local idle_in_transaction_session_timeout = '30s'")
    await setup(c)
    const out = await fn(wrap(c))
    await c.query('commit')
    return out
  } catch (e) {
    try { await c.query('rollback') } catch { /* conexão já perdida */ }
    throw e
  } finally {
    c.release()
  }
}

/** Operações de plataforma (login, onboarding, painel Growthfy). */
export function sistema<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return tx(pool(), async (c) => {
    await c.query('set local role erp_app')
  }, fn)
}

/** Operações de uma empresa. O isolamento é imposto pelo banco via RLS. */
export function tenant<T>(empresaId: string, usuarioId: string | null, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(empresaId)) throw new Error('empresa inválida')
  return segredo().then((k) => {
    const u = usuarioId ?? ''
    const sig = createHash('sha256').update(`${k}|${u}|${empresaId}`).digest('hex')
    return tx(poolTenant(), async (c) => {
      await c.query('set local role app_tenant')
      await c.query("select set_config('app.empresa_id', $1, true), set_config('app.usuario_id', $2, true), set_config('app.ctx_sig', $3, true)", [empresaId, u, sig])
    }, fn)
  })
}

/** Segredo que assina o contexto da empresa (lido uma vez por processo, só pelo papel do sistema). */
function segredo(): Promise<string> {
  if (!g.__segredo) {
    g.__segredo = sistema((db) => db.um<{ valor: string }>('select valor from contexto_segredo where id = 1'))
      .then((r) => { if (!r) throw new Error('contexto_segredo ausente: aplique as migrações'); return r.valor })
      .catch((e) => { g.__segredo = undefined; throw e })
  }
  return g.__segredo
}
