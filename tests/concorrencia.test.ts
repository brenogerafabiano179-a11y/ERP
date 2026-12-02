/**
 * Concorrência e ataques contra o banco. Precisa de PostgreSQL real (TEST_PG_URL):
 * PGlite atende uma conexão por vez e não reproduz disputas de bloqueio.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { subirBanco, pgReal } from './ambiente'
import type { Ctx } from '@/server/acao'

const d = pgReal() ? describe : describe.skip
let parar: () => Promise<void>
let tenant: typeof import('@/server/db').tenant
let svc: { vendas: typeof import('@/server/servicos/vendas'); fin: typeof import('@/server/servicos/financeiro'); est: typeof import('@/server/servicos/estoque') }
const E = { u: '', e: '', ctx: null as unknown as Ctx }
const F = { u: '', e: '' }
const em = <T,>(fn: Parameters<typeof tenant<T>>[2]) => tenant(E.e, E.u, fn)
let cliente = '', prodA = '', prodB = ''

const pedido = (itens: { produto_id: string; quantidade: number }[], pag = 'Pix') => em(async (db) => {
  const id = await svc.vendas.salvarDocumento(db, E.ctx, { tipo: 'pedido', pessoa_id: cliente, vendedor_id: null, data: '2026-12-02', validade: null, desconto: 0, forma_pagamento: pag, parcelas: 1, primeiro_vencimento: '2026-12-02', observacoes: null,
    itens: itens.map((i) => ({ ...i, descricao: 'x', preco_unit: 10, desconto: 0 })) })
  return id
})

d('concorrência (PostgreSQL real)', () => {
  beforeAll(async () => {
    ;({ parar } = await subirBanco())
    // como em produção: operações das empresas entram com o login erp_web (só herda app_tenant)
    const pgm = await import('pg'); const adm = new pgm.default.Client({ connectionString: process.env.DATABASE_URL }); await adm.connect()
    await adm.query('alter role erp_web login'); await adm.end()
    process.env.DATABASE_URL_TENANT = process.env.DATABASE_URL!.replace('postgres://postgres@', 'postgres://erp_web@')
    const db = await import('@/server/db'); tenant = db.tenant
    const onb = await import('@/server/servicos/onboarding')
    svc = { vendas: await import('@/server/servicos/vendas'), fin: await import('@/server/servicos/financeiro'), est: await import('@/server/servicos/estoque') }
    for (const [X, email] of [[E, 'c@c.test'], [F, 'f@f.test']] as const) {
      X.u = (await db.sistema((s) => s.um<{ id: string }>(`insert into usuarios (email, nome, senha_hash) values ($1,'T','x') returning id`, [email])))!.id
      X.e = await db.sistema((s) => onb.criarEmpresa(s, { id: X.u, nome: 'T', email }, { razao_social: email, fantasia: null, documento: null, telefone: null, cidade: null, uf: null, segmento: 'varejo', modulos: ['vendas', 'estoque', 'financeiro'], regime: null, colaboradores: null }))
    }
    E.ctx = { sessaoId: 'x', usuario: { id: E.u, nome: 'T', email: 'c@c.test' }, empresa: { id: E.e, config: {} } as Ctx['empresa'], membroId: null, proprietario: true, perfil: null, empresas: [], seg: {} as Ctx['seg'], global: { manutencao: false, aviso: '' } }
    await em(async (db) => {
      cliente = (await db.um<{ id: string }>(`insert into pessoas (empresa_id, nome) values (app_empresa(), 'C') returning id`))!.id
      prodA = (await db.um<{ id: string }>(`insert into produtos (empresa_id, nome, preco, custo) values (app_empresa(), 'A', 10, 5) returning id`))!.id
      prodB = (await db.um<{ id: string }>(`insert into produtos (empresa_id, nome, preco, custo) values (app_empresa(), 'B', 10, 5) returning id`))!.id
      await svc.est.movimentar(db, E.ctx, { produto_id: prodA, tipo: 'entrada', quantidade: 1, custo_unit: 5, origem_tipo: 'ajuste' })
      await svc.est.movimentar(db, E.ctx, { produto_id: prodB, tipo: 'entrada', quantidade: 100, custo_unit: 5, origem_tipo: 'ajuste' })
    })
  }, 60000)
  afterAll(async () => { await (globalThis as unknown as { __pool?: { end(): Promise<void> } }).__pool?.end(); await parar() })

  it('dois usuários faturando o mesmo pedido ao mesmo tempo: só um fatura', async () => {
    const id = await pedido([{ produto_id: prodB, quantidade: 1 }])
    const r = await Promise.allSettled([1, 2, 3].map(() => em((db) => svc.vendas.faturarPedido(db, E.ctx, id))))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const n = await em((db) => db.um<{ t: number }>(`select count(*)::int t from lancamentos where origem_id = $1`, [id]))
    expect(n!.t).toBe(1)
  })

  it('duas vendas disputando a última unidade: só uma passa e o estoque não fica negativo', async () => {
    const [p1, p2] = [await pedido([{ produto_id: prodA, quantidade: 1 }]), await pedido([{ produto_id: prodA, quantidade: 1 }])]
    const r = await Promise.allSettled([p1, p2].map((id) => em((db) => svc.vendas.faturarPedido(db, E.ctx, id))))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const p = await em((db) => db.um<{ e: number }>('select estoque_atual e from produtos where id = $1', [prodA]))
    expect(p!.e).toBe(0)
  })

  it('pedidos com os mesmos produtos em ordem inversa não travam (deadlock)', async () => {
    const ids: string[] = []
    for (let i = 0; i < 8; i++) ids.push(await pedido(i % 2 ? [{ produto_id: prodA, quantidade: 0.001 }, { produto_id: prodB, quantidade: 1 }] : [{ produto_id: prodB, quantidade: 1 }, { produto_id: prodA, quantidade: 0.001 }]))
    await em((db) => svc.est.movimentar(db, E.ctx, { produto_id: prodA, tipo: 'entrada', quantidade: 10, custo_unit: 5, origem_tipo: 'ajuste' }))
    const r = await Promise.allSettled(ids.map((id) => em((db) => svc.vendas.faturarPedido(db, E.ctx, id))))
    const erros = r.filter((x): x is PromiseRejectedResult => x.status === 'rejected').map((x) => String(x.reason?.code ?? x.reason))
    expect(erros).toEqual([])
  })

  it('baixa simultânea do mesmo título: só uma é aceita', async () => {
    const id = await em(async (db) => {
      await svc.fin.criarTitulos(db, E.ctx, { tipo: 'pagar', descricao: 'Aluguel', pessoa_id: null, categoria_id: null, valor: 1000, parcelas: 1, primeiro_vencimento: '2026-12-10', competencia: '2026-12-01', forma_pagamento: null, origem_tipo: null, origem_id: null, quitar_em: null })
      return (await db.um<{ id: string }>(`select id from lancamentos where descricao = 'Aluguel'`))!.id
    })
    const r = await Promise.allSettled([1, 2].map(() => em((db) => svc.fin.baixarTitulo(db, E.ctx, id, { pago_em: '2026-12-10', juros: 0, desconto: 0, conta_id: null, forma_pagamento: 'Pix' }))))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
  })

  it('numeração sequencial sem repetição com 25 pedidos simultâneos', async () => {
    const ids = await Promise.all(Array.from({ length: 25 }, () => pedido([{ produto_id: prodB, quantidade: 1 }])))
    const nums = await em((db) => db.q<{ numero: number }>('select numero from vendas where id = any($1::uuid[])', [ids]))
    expect(new Set(nums.map((x) => x.numero)).size).toBe(25)
  })

  it('SQL malicioso dentro da sessão de uma empresa não alcança outra empresa', async () => {
    await tenant(F.e, F.u, (db) => db.q(`insert into pessoas (empresa_id, nome) values (app_empresa(), 'Segredo da F')`))
    // 1) voltar ao papel de login: continua preso ao RLS (erp_web só herda app_tenant)
    const reset = await em(async (db) => { await db.q('reset role'); return db.q<{ nome: string }>('select nome from pessoas') })
    expect(reset.map((x) => x.nome)).not.toContain('Segredo da F')
    // 2) ler o segredo que assina o contexto: negado
    await expect(em((db) => db.q('select valor from contexto_segredo'))).rejects.toThrow(/permission denied/)
    // 3) trocar a empresa da sessão com set_config: assinatura inválida, consulta recusada
    await expect(em(async (db) => { await db.q(`select set_config('app.empresa_id', $1, true)`, [F.e]); return db.q('select nome from pessoas') })).rejects.toThrow(/contexto de empresa inválido/)
    // 4) virar o papel do sistema: negado
    await expect(em((db) => db.q('set role erp_app'))).rejects.toThrow(/permission denied/)
    // 5) mudar plano/status da própria empresa direto no banco: negado (só colunas cadastrais)
    await expect(em((db) => db.q(`update empresas set status = 'ativa', trial_ate = '2099-01-01' where id = app_empresa()`))).rejects.toThrow(/permission denied/)
    // 6) inserir alguém como membro sem convite: negado
    await expect(em((db) => db.q(`insert into membros (empresa_id, usuario_id, perfil_id) select app_empresa(), $1, id from perfis limit 1`, [F.u]))).rejects.toThrow(/permission denied/)
  })
})
