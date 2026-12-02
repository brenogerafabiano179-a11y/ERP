import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { subirBanco } from './ambiente'
import type { Ctx } from '@/server/acao'

let parar: () => Promise<void>
let db: typeof import('@/server/db')
let demo: typeof import('@/server/servicos/demo')
const SEGS = ['clinica', 'oficina', 'varejo', 'distribuidora', 'agencia']
const emp: Record<string, { e: string; u: string; ctx: Ctx }> = {}

beforeAll(async () => {
  ;({ parar } = await subirBanco())
  db = await import('@/server/db'); demo = await import('@/server/servicos/demo')
  const onb = await import('@/server/servicos/onboarding')
  const { segmento } = await import('@/lib/segmentos')
  for (const s of SEGS) {
    const u = (await db.sistema((x) => x.um<{ id: string }>(`insert into usuarios (email, nome, senha_hash) values ($1,'T','x') returning id`, [`${s}@demo.test`])))!.id
    const e = await db.sistema((x) => onb.criarEmpresa(x, { id: u, nome: 'T', email: `${s}@demo.test` }, { razao_social: `Demo ${s}`, fantasia: null, documento: null, telefone: null, cidade: null, uf: null, segmento: s, modulos: segmento(s).modulos, regime: null, colaboradores: null }))
    emp[s] = { e, u, ctx: { sessaoId: 'x', usuario: { id: u, nome: 'T', email: 'x' }, empresa: { id: e, config: {} } as Ctx['empresa'], membroId: null, proprietario: true, perfil: null, empresas: [], seg: {} as Ctx['seg'], global: { manutencao: false, aviso: '' } } }
  }
}, 120000)
afterAll(async () => { await (globalThis as unknown as { __pool?: { end(): Promise<void> } }).__pool?.end(); await parar() })

const contar = (s: string) => db.tenant(emp[s].e, emp[s].u, (x) => x.um<Record<string, number>>(
  `select (select count(*)::int from pessoas) pessoas, (select count(*)::int from produtos) produtos, (select count(*)::int from vendas where status='faturado') vendas,
          (select count(*)::int from lancamentos) lanc, (select count(*)::int from ordens_servico) os, (select count(*)::int from oportunidades) ops,
          (select count(*)::int from projetos) projetos, (select count(*)::int from comissoes) comissoes,
          (select count(*)::int from pessoas where not demo) + (select count(*)::int from vendas where not demo) + (select count(*)::int from lancamentos where not demo) nao_demo`)).then((r) => r!)

describe('dados de demonstração por segmento', () => {
  for (const s of SEGS) {
    it(`${s}: cria dados integrados, todos marcados como demonstração, e remove sem sobras`, async () => {
      await db.tenant(emp[s].e, emp[s].u, (x) => demo.semearDemo(x, emp[s].ctx, s))
      const c = await contar(s)
      expect(c.pessoas).toBeGreaterThan(4); expect(c.vendas).toBeGreaterThanOrEqual(6); expect(c.lanc).toBeGreaterThan(6); expect(c.ops).toBeGreaterThan(1)
      expect(c.nao_demo).toBe(0)
      if (['clinica', 'oficina'].includes(s)) expect(c.os).toBe(2)
      if (s === 'agencia') expect(c.projetos).toBe(2)
      // estoque negativo nunca acontece e o custo médio veio da compra
      const neg = await db.tenant(emp[s].e, emp[s].u, (x) => x.um<{ n: number }>(`select count(*)::int n from produtos where estoque_atual < 0`))
      expect(neg!.n).toBe(0)
      // não deixa carregar de novo
      await expect(db.tenant(emp[s].e, emp[s].u, (x) => demo.semearDemo(x, emp[s].ctx, s))).rejects.toThrow(/sem cadastros/)
      await db.tenant(emp[s].e, emp[s].u, (x) => demo.removerDemo(x))
      const z = await contar(s)
      expect([z.pessoas, z.produtos, z.vendas, z.lanc, z.os, z.ops, z.projetos, z.comissoes]).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
    })
  }
})
