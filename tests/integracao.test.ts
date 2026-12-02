import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { subirBanco } from './ambiente'
import type { Ctx } from '@/server/acao'

let parar: () => Promise<void>
let sistema: typeof import('@/server/db').sistema
let tenant: typeof import('@/server/db').tenant
let svc: {
  onb: typeof import('@/server/servicos/onboarding'); vendas: typeof import('@/server/servicos/vendas'); fin: typeof import('@/server/servicos/financeiro')
  est: typeof import('@/server/servicos/estoque'); op: typeof import('@/server/servicos/operacoes')
}
const A = { usuario: '', empresa: '', ctx: null as unknown as Ctx }
const B = { usuario: '', empresa: '', ctx: null as unknown as Ctx }

function ctxDe(usuario: string, empresa: string): Ctx {
  return { sessaoId: 'x', usuario: { id: usuario, nome: 'T', email: 't@t' }, empresa: { id: empresa, config: {} } as Ctx['empresa'], membroId: null, proprietario: true, perfil: null, empresas: [], seg: {} as Ctx['seg'], global: { manutencao: false, aviso: '' } }
}
const emA = <T,>(fn: Parameters<typeof tenant<T>>[2]) => tenant(A.empresa, A.usuario, fn)
const emB = <T,>(fn: Parameters<typeof tenant<T>>[2]) => tenant(B.empresa, B.usuario, fn)

beforeAll(async () => {
  ;({ parar } = await subirBanco())
  ;({ sistema, tenant } = await import('@/server/db'))
  svc = {
    onb: await import('@/server/servicos/onboarding'), vendas: await import('@/server/servicos/vendas'), fin: await import('@/server/servicos/financeiro'),
    est: await import('@/server/servicos/estoque'), op: await import('@/server/servicos/operacoes'),
  }
  for (const [X, email, nome, seg] of [[A, 'a@a.test', 'Oficina Alfa', 'oficina'], [B, 'b@b.test', 'Clínica Beta', 'clinica']] as const) {
    X.usuario = (await sistema((db) => db.um<{ id: string }>(`insert into usuarios (email, nome, senha_hash) values ($1,$2,'x') returning id`, [email, nome])))!.id
    X.empresa = await sistema((db) => svc.onb.criarEmpresa(db, { id: X.usuario, nome, email }, {
      razao_social: nome, fantasia: null, documento: null, telefone: null, cidade: null, uf: null, segmento: seg,
      modulos: ['dashboard', 'cadastros', 'vendas', 'financeiro', 'estoque', 'compras', 'servicos'], regime: null, colaboradores: null,
    }))
    X.ctx = ctxDe(X.usuario, X.empresa)
  }
})
afterAll(async () => { await (globalThis as unknown as { __pool?: { end(): Promise<void> } }).__pool?.end(); await parar() })

describe('onboarding', () => {
  it('cria estrutura inicial do segmento', async () => {
    const r = await emA((db) => db.um<{ perfis: number; cats: number; contas: number; funil: number; membros: number }>(
      `select (select count(*)::int from perfis) perfis, (select count(*)::int from categorias_financeiras) cats, (select count(*)::int from contas_financeiras) contas,
              (select count(*)::int from funil_etapas) funil, (select count(*)::int from membros) membros`))
    expect(r!.perfis).toBeGreaterThanOrEqual(7)
    expect(r!.cats).toBeGreaterThanOrEqual(16)
    expect(r!.contas).toBe(2)
    expect(r!.funil).toBeGreaterThan(3)
    expect(r!.membros).toBe(1)
  })
})

let cliente = '', fornecedor = '', produto = '', servico = '', vendedor = ''

describe('vendas → estoque → financeiro → comissão', () => {
  it('prepara cadastros', async () => {
    await emA(async (db) => {
      cliente = (await db.um<{ id: string }>(`insert into pessoas (empresa_id, nome, cliente) values (app_empresa(), 'Cliente A', true) returning id`))!.id
      fornecedor = (await db.um<{ id: string }>(`insert into pessoas (empresa_id, nome, cliente, fornecedor) values (app_empresa(), 'Fornecedor A', false, true) returning id`))!.id
      produto = (await db.um<{ id: string }>(`insert into produtos (empresa_id, nome, preco, custo) values (app_empresa(), 'Filtro de óleo', 50, 20) returning id`))!.id
      servico = (await db.um<{ id: string }>(`insert into produtos (empresa_id, tipo, nome, preco, controla_estoque) values (app_empresa(), 'servico', 'Troca de óleo', 80, false) returning id`))!.id
      vendedor = (await db.um<{ id: string }>(`insert into colaboradores (empresa_id, nome, comissao_pct) values (app_empresa(), 'Vendedor', 5) returning id`))!.id
      await svc.est.movimentar(db, A.ctx, { produto_id: produto, tipo: 'entrada', quantidade: 10, custo_unit: 20, origem_tipo: 'ajuste' })
    })
    const p = await emA((db) => db.um<{ estoque_atual: number }>('select estoque_atual from produtos where id = $1', [produto]))
    expect(p!.estoque_atual).toBe(10)
  })

  it('bloqueia venda sem estoque suficiente', async () => {
    await expect(emA(async (db) => {
      const id = await svc.vendas.salvarDocumento(db, A.ctx, { tipo: 'pedido', pessoa_id: cliente, vendedor_id: null, data: '2026-12-02', validade: null, desconto: 0, forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: '2026-12-02', observacoes: null, itens: [{ produto_id: produto, descricao: 'Filtro', quantidade: 11, preco_unit: 50, desconto: 0 }] })
      await svc.vendas.faturarPedido(db, A.ctx, id)
    })).rejects.toThrow(/Estoque insuficiente/)
    // a transação inteira voltou: nenhum pedido ficou gravado
    const n = await emA((db) => db.um<{ n: number }>('select count(*)::int n from vendas'))
    expect(n!.n).toBe(0)
  })

  let vendaParcelada = ''
  it('fatura pedido parcelado: baixa estoque, gera 3 parcelas e comissão', async () => {
    vendaParcelada = await emA(async (db) => {
      const id = await svc.vendas.salvarDocumento(db, A.ctx, { tipo: 'pedido', pessoa_id: cliente, vendedor_id: vendedor, data: '2026-12-02', validade: null, desconto: 10, forma_pagamento: 'Boleto', parcelas: 3, primeiro_vencimento: '2027-01-02', observacoes: null,
        itens: [{ produto_id: produto, descricao: 'Filtro', quantidade: 4, preco_unit: 50, desconto: 0 }, { produto_id: servico, descricao: 'Troca', quantidade: 1, preco_unit: 80, desconto: 0 }] })
      await svc.vendas.faturarPedido(db, A.ctx, id)
      return id
    })
    const r = await emA((db) => db.um<{ estoque: number; parcelas: number; soma: number; comissao: number; status: string }>(
      `select (select estoque_atual from produtos where id = $2) estoque, (select count(*)::int from lancamentos where origem_id = $1) parcelas,
              (select sum(valor) from lancamentos where origem_id = $1) soma, (select valor from comissoes where venda_id = $1) comissao, (select status from vendas where id = $1) status`, [vendaParcelada, produto]))
    expect(r!.estoque).toBe(6)
    expect(r!.parcelas).toBe(3)
    expect(r!.soma).toBeCloseTo(270, 2) // 4×50 + 80 − 10
    expect(r!.comissao).toBeCloseTo(13.5, 2)
    expect(r!.status).toBe('faturado')
  })

  it('não fatura duas vezes', async () => {
    await expect(emA((db) => svc.vendas.faturarPedido(db, A.ctx, vendaParcelada))).rejects.toThrow(/já foi faturado/)
  })

  it('cancelamento com parcela paga: estoque volta, abertas cancelam, paga vira estorno, comissão estorna', async () => {
    await emA(async (db) => {
      const p1 = await db.um<{ id: string }>(`select id from lancamentos where origem_id = $1 order by parcela limit 1`, [vendaParcelada])
      await svc.fin.baixarTitulo(db, A.ctx, p1!.id, { pago_em: '2027-01-02', juros: 0, desconto: 0, conta_id: null, forma_pagamento: 'Boleto' })
      await svc.vendas.cancelarVenda(db, A.ctx, vendaParcelada, 'Cliente desistiu')
    })
    const r = await emA((db) => db.um<{ estoque: number; canceladas: number; pagas: number; estorno: number; comissao: string }>(
      `select (select estoque_atual from produtos where id = $2) estoque,
              (select count(*)::int from lancamentos where origem_id = $1 and origem_tipo = 'venda' and status = 'cancelado') canceladas,
              (select count(*)::int from lancamentos where origem_id = $1 and origem_tipo = 'venda' and status = 'pago') pagas,
              (select sum(valor) from lancamentos where origem_id = $1 and origem_tipo = 'estorno' and tipo = 'pagar') estorno,
              (select status from comissoes where venda_id = $1) comissao`, [vendaParcelada, produto]))
    expect(r!.estoque).toBe(10)
    expect(r!.canceladas).toBe(2)
    expect(r!.pagas).toBe(1)
    expect(r!.estorno).toBeCloseTo(90, 2)
    expect(r!.comissao).toBe('estornada')
  })

  it('venda à vista nasce paga no caixa', async () => {
    const id = await emA(async (db) => {
      const id = await svc.vendas.salvarDocumento(db, A.ctx, { tipo: 'pedido', pessoa_id: cliente, vendedor_id: null, data: '2026-12-02', validade: null, desconto: 0, forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: '2026-12-02', observacoes: null, itens: [{ produto_id: servico, descricao: 'Troca', quantidade: 1, preco_unit: 80, desconto: 0 }] })
      await svc.vendas.faturarPedido(db, A.ctx, id); return id
    })
    const l = await emA((db) => db.um<{ status: string; conta_id: string | null; valor_pago: number }>('select status, conta_id, valor_pago from lancamentos where origem_id = $1', [id]))
    expect(l!.status).toBe('pago'); expect(l!.conta_id).not.toBeNull(); expect(l!.valor_pago).toBe(80)
  })

  it('orçamento aprovado vira pedido com a mesma numeração', async () => {
    const r = await emA(async (db) => {
      const id = await svc.vendas.salvarDocumento(db, A.ctx, { tipo: 'orcamento', pessoa_id: cliente, vendedor_id: null, data: '2026-12-02', validade: '2026-12-20', desconto: 0, forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: null, observacoes: null, itens: [{ produto_id: servico, descricao: 'Troca', quantidade: 1, preco_unit: 80, desconto: 0 }] })
      const antes = await db.um<{ numero: number }>('select numero from vendas where id = $1', [id])
      await svc.vendas.aprovarOrcamento(db, A.ctx, id)
      const depois = await db.um<{ numero: number; tipo: string; status: string }>('select numero, tipo, status from vendas where id = $1', [id])
      return { antes: antes!.numero, ...depois! }
    })
    expect(r.tipo).toBe('pedido'); expect(r.status).toBe('aprovado'); expect(r.numero).toBe(r.antes)
  })
})

describe('compras e ordens de serviço', () => {
  it('compra recebida: entra no estoque, recalcula custo médio e gera contas a pagar', async () => {
    await emA(async (db) => {
      const id = await svc.op.salvarCompra(db, A.ctx, { fornecedor_id: fornecedor, data: '2026-12-02', previsao: null, parcelas: 2, primeiro_vencimento: '2027-01-10', observacoes: null, itens: [{ produto_id: produto, quantidade: 10, custo_unit: 30 }] })
      await svc.op.receberCompra(db, A.ctx, id)
      await expect(svc.op.receberCompra(db, A.ctx, id)).rejects.toThrow(/já foi recebida/)
    })
    const p = await emA((db) => db.um<{ estoque_atual: number; custo: number; pagar: number }>(
      `select estoque_atual, custo, (select sum(valor) from lancamentos where tipo='pagar' and origem_tipo='compra') pagar from produtos where id = $1`, [produto]))
    expect(p!.estoque_atual).toBe(20)
    expect(p!.custo).toBeCloseTo(25, 2) // (10×20 + 10×30) / 20
    expect(p!.pagar).toBeCloseTo(300, 2)
  })

  it('OS: respeita transições e fatura gerando venda e contas a receber', async () => {
    const r = await emA(async (db) => {
      const id = await svc.op.salvarOS(db, A.ctx, { pessoa_id: cliente, responsavel_id: vendedor, objeto: 'Gol 2015', problema: 'Barulho', diagnostico: null, prioridade: 'normal', agendada_para: null, previsao: null, campos: { placa: 'ABC1D23' },
        itens: [{ produto_id: produto, descricao: 'Filtro', quantidade: 1, preco_unit: 50 }, { produto_id: servico, descricao: 'Mão de obra', quantidade: 1, preco_unit: 120 }] })
      await expect(svc.op.faturarOS(db, A.ctx, id, { forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: '2026-12-02' })).rejects.toThrow(/Conclua/)
      await svc.op.mudarStatusOS(db, A.ctx, id, 'em_andamento', null)
      await svc.op.mudarStatusOS(db, A.ctx, id, 'concluida', null)
      const vendaId = await svc.op.faturarOS(db, A.ctx, id, { forma_pagamento: 'Cartão de crédito', parcelas: 2, primeiro_vencimento: '2027-01-02' })
      return { id, vendaId }
    })
    const v = await emA((db) => db.um<{ status: string; total: number; os: string; parcelas: number; estoque: number }>(
      `select v.status, v.total, (select status from ordens_servico where id = $2) os, (select count(*)::int from lancamentos where origem_id = $1) parcelas,
              (select estoque_atual from produtos where id = $3) estoque from vendas v where v.id = $1`, [r.vendaId, r.id, produto]))
    expect(v!.status).toBe('faturado'); expect(v!.total).toBe(170); expect(v!.os).toBe('faturada'); expect(v!.parcelas).toBe(2); expect(v!.estoque).toBe(19)
  })

  it('comissões pagas viram conta a pagar', async () => {
    const n = await emA(async (db) => {
      const ids = (await db.q<{ id: string }>(`select id from comissoes where status = 'pendente'`)).map((x) => x.id)
      await svc.vendas.pagarComissoes(db, A.ctx, ids, '2027-01-05')
      return (await db.um<{ n: number }>(`select count(*)::int n from lancamentos where origem_tipo = 'comissao'`))!.n
    })
    expect(n).toBe(1)
  })
})

describe('isolamento entre empresas (RLS)', () => {
  it('empresa B não enxerga nenhum dado da empresa A', async () => {
    const r = await emB((db) => db.um<{ p: number; v: number; l: number; pr: number; e: number; a: number }>(
      `select (select count(*)::int from pessoas) p, (select count(*)::int from vendas) v, (select count(*)::int from lancamentos) l,
              (select count(*)::int from produtos) pr, (select count(*)::int from empresas) e, (select count(*)::int from auditoria where empresa_id <> app_empresa()) a`))
    expect(r).toEqual({ p: 0, v: 0, l: 0, pr: 0, e: 1, a: 0 })
  })
  it('empresa B não consegue alterar nem apagar dados de A, mesmo sabendo o id', async () => {
    const r = await emB(async (db) => {
      const up = await db.q(`update produtos set preco = 0 where id = $1 returning id`, [produto])
      const del = await db.q(`delete from pessoas where id = $1 returning id`, [cliente])
      return { up: up.length, del: del.length }
    })
    expect(r).toEqual({ up: 0, del: 0 })
    const p = await emA((db) => db.um<{ preco: number }>('select preco from produtos where id = $1', [produto]))
    expect(p!.preco).toBe(50)
  })
  it('empresa B não consegue inserir linhas com empresa_id de A', async () => {
    await expect(emB((db) => db.q(`insert into pessoas (empresa_id, nome) values ($1, 'Intruso')`, [A.empresa]))).rejects.toThrow(/row-level security/)
  })
  it('empresa B não consegue referenciar cliente de A num pedido', async () => {
    await expect(emB((db) => svc.vendas.salvarDocumento(db, B.ctx, { tipo: 'pedido', pessoa_id: cliente, vendedor_id: null, data: '2026-12-02', validade: null, desconto: 0, forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: null, observacoes: null, itens: [{ produto_id: null, descricao: 'x', quantidade: 1, preco_unit: 1, desconto: 0 }] })))
      .rejects.toThrow(/outra empresa/)
  })
  it('sem empresa definida na sessão, nada é visível', async () => {
    const { Pool } = await import('pg')
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
    const c = await pool.connect()
    await c.query('begin'); await c.query('set local role app_tenant')
    const r = await c.query('select count(*)::int n from pessoas')
    await c.query('rollback'); c.release(); await pool.end()
    expect(r.rows[0].n).toBe(0)
  })
  it('auditoria não pode ser alterada nem apagada pelo tenant', async () => {
    const r = await emA(async (db) => ({ up: (await db.q(`update auditoria set acao = 'x' returning id`)).length }))
      .catch((e: Error) => ({ erro: e.message }))
    expect(JSON.stringify(r)).toMatch(/permission denied|"up":0/)
  })
})

describe('relatórios', () => {
  it('DRE usa CMV dos itens vendidos e não lança compra de estoque como custo', async () => {
    const { dre } = await import('@/server/relatorios')
    const r = await emA((db) => dre(db, '2026-01-01', '2027-12-31', 'competencia'))
    const custo = r.grupos.find((g) => g.chave === 'custo')!
    expect(custo.categorias.map((c) => c.nome)).not.toContain('Compras de mercadorias')
    expect(custo.categorias.some((c) => c.nome.startsWith('CMV'))).toBe(true)
    expect(custo.total).toBeLessThan(0)
  })
  it('empresa B não vê o DRE de A', async () => {
    const { dre } = await import('@/server/relatorios')
    const r = await emB((db) => dre(db, '2026-01-01', '2027-12-31', 'competencia'))
    expect(r.meses).toEqual([])
  })
})

describe('ferramentas do assistente de IA (somente leitura, sob RLS)', () => {
  it('todas executam sem erro e só retornam dados da própria empresa', async () => {
    const { FERRAMENTAS } = await import('@/server/ia')
    const entradas: Record<string, Record<string, unknown>> = { contas: { tipo: 'pagar', situacao: 'a_vencer', dias: 365 }, buscar_cadastro: { termo: 'Cliente' } }
    for (const f of FERRAMENTAS) {
      const a = await emA((db) => f.executar(db, A.ctx, entradas[f.nome] ?? {}))
      expect(a, f.nome).toBeDefined()
    }
    const busca = FERRAMENTAS.find((f) => f.nome === 'buscar_cadastro')!
    expect(((await emA((db) => busca.executar(db, A.ctx, { termo: 'Cliente A' }))) as unknown[]).length).toBe(1)
    expect(((await emB((db) => busca.executar(db, B.ctx, { termo: 'Cliente A' }))) as unknown[]).length).toBe(0)
  })
  it('sem chave de API o assistente se declara não configurado', async () => {
    const { iaConfigurada } = await import('@/server/ia')
    const antes = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY
    expect(iaConfigurada()).toBe(false)
    if (antes) process.env.ANTHROPIC_API_KEY = antes
  })
})
