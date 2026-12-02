/**
 * Sobe um Postgres real (PGlite) em memória, aplica as migrações e aponta
 * DATABASE_URL para ele. Os testes usam exatamente os mesmos papéis e RLS
 * de produção (erp_app / app_tenant).
 */
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export async function subirBanco(porta = 54400 + Math.floor(Math.random() * 500)) {
  const db = await PGlite.create()
  for (const f of readdirSync('db/migrations').filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(join('db/migrations', f), 'utf8'))
  const srv = new PGLiteSocketServer({ db, port: porta, host: '127.0.0.1', maxConnections: 20 })
  await srv.start()
  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${porta}/postgres`
  return { parar: async () => { await srv.stop(); await db.close() } }
}
