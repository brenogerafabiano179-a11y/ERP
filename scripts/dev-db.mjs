// Banco Postgres local para desenvolvimento e testes (PGlite = Postgres real em WASM).
// Aplica as migrações em db/migrations e expõe o protocolo Postgres na porta 54329.
// Em produção o app aponta DATABASE_URL para o Supabase; nada aqui é usado.
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv.includes('--memoria') ? undefined : '.pglite'
const port = Number(process.env.DEV_DB_PORT || 54329)
const db = await PGlite.create(dir)

await db.exec(`create table if not exists schema_migrations (nome text primary key, aplicada_em timestamptz default now())`)
const feitas = new Set((await db.query('select nome from schema_migrations')).rows.map(r => r.nome))
for (const f of readdirSync('db/migrations').filter(f => f.endsWith('.sql')).sort()) {
  if (feitas.has(f)) continue
  await db.exec(readFileSync(join('db/migrations', f), 'utf8'))
  await db.query('insert into schema_migrations(nome) values ($1)', [f])
  console.log('migração aplicada:', f)
}

const srv = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 })
await srv.start()
console.log(`Postgres local em postgres://postgres@127.0.0.1:${port}/postgres`)
process.on('SIGINT', async () => { await srv.stop(); await db.close(); process.exit(0) })
process.on('SIGTERM', async () => { await srv.stop(); await db.close(); process.exit(0) })
