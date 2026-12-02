import 'server-only'
import pg from 'pg'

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

const g = globalThis as unknown as { __pool?: pg.Pool }

function pool(): pg.Pool {
  if (!g.__pool) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL não configurada')
    const local = /127\.0\.0\.1|localhost/.test(url)
    g.__pool = new pg.Pool({
      connectionString: url,
      max: local ? 4 : 10,
      idleTimeoutMillis: 20_000,
      ssl: local ? undefined : { rejectUnauthorized: false },
    })
  }
  return g.__pool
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

async function tx<T>(setup: (c: pg.PoolClient) => Promise<void>, fn: (db: Db) => Promise<T>): Promise<T> {
  const c = await pool().connect()
  try {
    await c.query('begin')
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
  return tx(async (c) => {
    await c.query('set local role erp_app')
  }, fn)
}

/** Operações de uma empresa. O isolamento é imposto pelo banco via RLS. */
export function tenant<T>(empresaId: string, usuarioId: string | null, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(empresaId)) throw new Error('empresa inválida')
  return tx(async (c) => {
    await c.query('set local role app_tenant')
    await c.query("select set_config('app.empresa_id', $1, true), set_config('app.usuario_id', $2, true)", [empresaId, usuarioId ?? ''])
  }, fn)
}
