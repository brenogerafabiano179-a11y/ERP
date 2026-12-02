// Cria (ou redefine a senha de) um administrador do painel Growthfy.
// Uso: DATABASE_URL=... node scripts/criar-admin.mjs email@growthfy "Nome" dono
// A senha é lida do terminal (não fica no histórico do shell) ou de ADMIN_SENHA.
import pg from 'pg'
import bcrypt from 'bcryptjs'
import readline from 'node:readline'

const [email, nome, papel = 'dono'] = process.argv.slice(2)
if (!email || !nome || !['dono', 'operacao', 'suporte'].includes(papel)) { console.error('Uso: node scripts/criar-admin.mjs <email> "<nome>" [dono|operacao|suporte]'); process.exit(1) }
const senha = process.env.ADMIN_SENHA ?? await new Promise((r) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question('Senha (mín. 12 caracteres): ', (s) => { rl.close(); r(s) }) })
if (senha.length < 12) { console.error('Senha muito curta.'); process.exit(1) }
const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect()
await c.query(`insert into admins_plataforma (email, nome, senha_hash, papel) values ($1,$2,$3,$4)
  on conflict (email) do update set nome = excluded.nome, senha_hash = excluded.senha_hash, papel = excluded.papel, ativo = true, tentativas = 0, bloqueado_ate = null`,
  [email.toLowerCase(), nome, await bcrypt.hash(senha, 12), papel])
console.log('Administrador pronto:', email, `(${papel})`); await c.end()
