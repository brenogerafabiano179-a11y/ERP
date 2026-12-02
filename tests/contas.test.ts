import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { subirBanco } from './ambiente'

let parar: () => Promise<void>
let sistema: typeof import('@/server/db').sistema
let contas: typeof import('@/server/contas')
let auth: typeof import('@/server/auth')
let u = ''

beforeAll(async () => {
  ;({ parar } = await subirBanco())
  ;({ sistema } = await import('@/server/db')); contas = await import('@/server/contas'); auth = await import('@/server/auth')
  const h = await auth.hashSenha('SenhaAntiga1')
  u = (await sistema((db) => db.um<{ id: string }>(`insert into usuarios (email, nome, senha_hash) values ('r@r.test','Rita',$1) returning id`, [h])))!.id
  await sistema((db) => db.q(`insert into sessoes (usuario_id, token_hash, expira_em) values ($1, 'a', now() + interval '1 day'), ($1, 'b', now() + interval '1 day')`, [u]))
})
afterAll(async () => { await (globalThis as unknown as { __pool?: { end(): Promise<void> } }).__pool?.end(); await parar() })

describe('recuperação e troca de senha', () => {
  it('pedido para e-mail inexistente não falha nem revela nada', async () => {
    await expect(contas.solicitarRedefinicao('ninguem@x.test', '1.1.1.1')).resolves.toBeUndefined()
  })
  it('no máximo 3 pedidos por hora por conta; cada pedido invalida o anterior', async () => {
    for (let i = 0; i < 5; i++) await contas.solicitarRedefinicao('R@R.test ', '1.1.1.1')
    const r = await sistema((db) => db.um<{ total: number; validos: number }>(`select count(*)::int total, count(*) filter (where usado_em is null)::int validos from redefinicoes_senha where usuario_id = $1`, [u]))
    expect(r).toEqual({ total: 3, validos: 1 })
  })
  it('link troca a senha uma única vez, desbloqueia a conta e encerra todas as sessões', async () => {
    const token = auth.novoToken()
    await sistema(async (db) => {
      await db.q(`update usuarios set tentativas = 4, bloqueado_ate = now() + interval '10 minutes' where id = $1`, [u])
      await db.q(`insert into redefinicoes_senha (usuario_id, token_hash, expira_em) values ($1, $2, now() + interval '1 hour')`, [u, auth.hashToken(token)])
    })
    expect(await contas.redefinirSenha(token, 'SenhaNova123')).not.toBeNull()
    expect(await contas.redefinirSenha(token, 'OutraSenha123')).toBeNull()
    const r = await sistema((db) => db.um<{ s: number; bloq: string | null }>(`select (select count(*)::int from sessoes where usuario_id = $1) s, bloqueado_ate bloq from usuarios where id = $1`, [u]))
    expect(r).toEqual({ s: 0, bloq: null })
    expect((await auth.autenticar('r@r.test', 'SenhaNova123')).ok).toBe(true)
    expect((await auth.autenticar('r@r.test', 'SenhaAntiga1')).ok).toBe(false)
  })
  it('link expirado não funciona', async () => {
    const token = auth.novoToken()
    await sistema((db) => db.q(`insert into redefinicoes_senha (usuario_id, token_hash, expira_em) values ($1, $2, now() - interval '1 minute')`, [u, auth.hashToken(token)]))
    expect(await contas.tokenRedefinicaoValido(token)).toBeNull()
    expect(await contas.redefinirSenha(token, 'SenhaNova999')).toBeNull()
  })
  it('troca logado exige a senha atual e mantém só a sessão atual', async () => {
    const atual = (await sistema((db) => db.um<{ id: string }>(`insert into sessoes (usuario_id, token_hash, expira_em) values ($1, 'c', now() + interval '1 day') returning id`, [u])))!.id
    await sistema((db) => db.q(`insert into sessoes (usuario_id, token_hash, expira_em) values ($1, 'd', now() + interval '1 day')`, [u]))
    expect(await contas.alterarSenha(u, atual, 'errada', 'SenhaNova456')).toBe(false)
    expect(await contas.alterarSenha(u, atual, 'SenhaNova123', 'SenhaNova456')).toBe(true)
    const s = await sistema((db) => db.q<{ id: string }>(`select id from sessoes where usuario_id = $1`, [u]))
    expect(s.map((x) => x.id)).toEqual([atual])
  })
  it('5 senhas erradas seguidas bloqueiam a conta por 15 minutos, mesmo com a senha certa depois', async () => {
    for (let i = 0; i < 4; i++) expect((await auth.autenticar('r@r.test', 'errada' + i)).ok).toBe(false)
    const quinta = await auth.autenticar('r@r.test', 'errada5')
    expect(quinta.ok).toBe(false)
    const certa = await auth.autenticar('r@r.test', 'SenhaNova456')
    expect(certa).toEqual({ ok: false, erro: expect.stringMatching(/Muitas tentativas/) })
  })
  it('limite por origem bloqueia depois do máximo na janela', async () => {
    const { dentroDoLimite } = await import('@/server/limites')
    const r = []; for (let i = 0; i < 4; i++) r.push(await dentroDoLimite('teste:9.9.9.9', 3, 15))
    expect(r).toEqual([true, true, true, false])
  })
})
