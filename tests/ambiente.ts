/**
 * Banco para os testes, com os mesmos papéis e RLS de produção (erp_app / app_tenant).
 * - Com TEST_PG_URL (ex.: postgres://postgres@127.0.0.1:54330/postgres): cria um banco novo
 *   num PostgreSQL real — necessário para os testes de concorrência.
 * - Sem ela: PGlite em memória (Postgres compilado para WASM, uma conexão por vez).
 */
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import pg from 'pg'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const migracoes = () => readdirSync('db/migrations').filter((x) => x.endsWith('.sql')).sort().map((f) => readFileSync(join('db/migrations', f), 'utf8'))
export const pgReal = () => Boolean(process.env.TEST_PG_URL)

export async function subirBanco(porta = 54400 + Math.floor(Math.random() * 500)) {
  if (process.env.TEST_PG_URL) {
    const nome = `gf_teste_${Date.now()}_${Math.floor(Math.random() * 1e4)}`
    const adm = new pg.Client({ connectionString: process.env.TEST_PG_URL }); await adm.connect()
    await adm.query(`create database ${nome}`)
    const url = process.env.TEST_PG_URL.replace(/\/[^/]*$/, `/${nome}`)
    const c = new pg.Client({ connectionString: url }); await c.connect()
    for (const sql of migracoes()) await c.query(sql)
    await c.end()
    process.env.DATABASE_URL = url
    return { parar: async () => { await adm.query(`drop database if exists ${nome} with (force)`); await adm.end() } }
  }
  const db = await PGlite.create()
  for (const sql of migracoes()) await db.exec(sql)
  const srv = new PGLiteSocketServer({ db, port: porta, host: '127.0.0.1', maxConnections: 20 })
  await srv.start()
  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${porta}/postgres`
  return { parar: async () => { await srv.stop(); await db.close() } }
}
