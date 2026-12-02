import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { subirBanco } from './ambiente'
import type { Ctx } from '@/server/acao'

let parar: () => Promise<void>
let sistema: typeof import('@/server/db').sistema
let cob: typeof import('@/server/servicos/cobranca')
let fin: typeof import('@/server/servicos/financeiro')
let planoEss = '', planoPro = ''

async function novaEmpresa(email: string, ajuste: string) {
  const onb = await import('@/server/servicos/onboarding')
  const u = (await sistema((db) => db.um<{ id: string }>(`insert into usuarios (email, nome, senha_hash) values ($1,'T','x') returning id`, [email])))!.id
  const e = await sistema((db) => onb.criarEmpresa(db, { id: u, nome: 'T', email }, { razao_social: email, fantasia: null, documento: null, telefone: null, cidade: null, uf: null, segmento: 'varejo', modulos: ['vendas', 'estoque', 'financeiro', 'crm'], regime: null, colaboradores: null }))
  if (ajuste) await sistema((db) => db.q(`update empresas set ${ajuste} where id = $1`, [e]))
  const ctx = { sessaoId: 'x', usuario: { id: u, nome: 'T', email }, empresa: { id: e, config: {} } as Ctx['empresa'], membroId: null, proprietario: true, perfil: null, empresas: [], seg: {} as Ctx['seg'], global: { manutencao: false, aviso: '' } } as Ctx
  return { e, ctx }
}
const estado = (e: string) => sistema((db) => db.um<{ status: string; ass: string; venc: string; fat: string; prox: string | null; mrr: number }>(
  `select e.status, (select status from assinaturas where empresa_id = e.id and status <> 'cancelada' order by criado_em desc limit 1) ass,
          (select vencimento::text from faturas_plataforma where empresa_id = e.id and status <> 'cancelada' order by criado_em desc limit 1) venc,
          (select id::text from faturas_plataforma where empresa_id = e.id and status in ('pendente','vencida') order by criado_em desc limit 1) fat,
          (select proxima_cobranca::text from assinaturas where empresa_id = e.id and status <> 'cancelada' order by criado_em desc limit 1) prox,
          (select coalesce(sum(valor),0) from assinaturas where empresa_id = e.id and status = 'ativa') mrr
   from empresas e where e.id = $1`, [e])).then((x) => x!)

beforeAll(async () => {
  ;({ parar } = await subirBanco())
  ;({ sistema } = await import('@/server/db'))
  cob = await import('@/server/servicos/cobranca'); fin = await import('@/server/servicos/financeiro')
  planoEss = (await sistema((db) => db.um<{ id: string }>(`select id from planos where codigo = 'essencial'`)))!.id
  planoPro = (await sistema((db) => db.um<{ id: string }>(`select id from planos where codigo = 'profissional'`)))!.id
})
afterAll(async () => { await (globalThis as unknown as { __pool?: { end(): Promise<void> } }).__pool?.end(); await parar() })

describe('cobrança da assinatura', () => {
  it('em teste: escolher plano mantém o teste e a 1ª cobrança vence no dia seguinte ao fim', async () => {
    const { e, ctx } = await novaEmpresa('t1@x.test', '')
    const trial = (await sistema((db) => db.um<{ t: string }>('select trial_ate::text t from empresas where id = $1', [e])))!.t
    await sistema((db) => cob.trocarPlano(db, ctx, planoPro, 'mensal'))
    const s = await estado(e)
    expect(s.status).toBe('trial'); expect(s.ass).toBe('trial'); expect(s.venc).toBe(fin.somaDias(trial, 1)); expect(s.mrr).toBe(0)
  })

  it('teste vencido: escolher plano NÃO libera o acesso antes do pagamento e não entra no MRR', async () => {
    const { e, ctx } = await novaEmpresa('t2@x.test', `trial_ate = current_date - 3`)
    await sistema((db) => cob.trocarPlano(db, ctx, planoEss, 'mensal'))
    const s = await estado(e)
    expect(s.status).toBe('inadimplente'); expect(s.ass).toBe('aguardando'); expect(s.mrr).toBe(0)
    // pagamento confirmado → ativa, próxima cobrança em 1 mês
    await sistema((db) => cob.confirmarPagamento(db, s.fat))
    const p = await estado(e)
    expect(p.status).toBe('ativa'); expect(p.ass).toBe('ativa'); expect(p.mrr).toBeGreaterThan(0)
    expect(p.prox).toBe(new Date(Date.UTC(+fin.hoje().slice(0, 4), +fin.hoje().slice(5, 7), +fin.hoje().slice(8, 10))).toISOString().slice(0, 10))
  })

  it('conta cancelada que assina de novo também espera o pagamento', async () => {
    const { e, ctx } = await novaEmpresa('t3@x.test', `status = 'cancelada'`)
    await sistema((db) => cob.trocarPlano(db, ctx, planoEss, 'anual'))
    expect((await estado(e)).status).toBe('inadimplente')
  })

  it('cliente pagante que troca de plano não é cobrado duas vezes no mesmo período', async () => {
    const { e, ctx } = await novaEmpresa('t4@x.test', `trial_ate = current_date - 1`)
    await sistema((db) => cob.trocarPlano(db, ctx, planoEss, 'mensal'))
    { const f = (await estado(e)).fat; await sistema((db) => cob.confirmarPagamento(db, f)) }
    const antes = await estado(e)
    await sistema((db) => cob.trocarPlano(db, ctx, planoPro, 'mensal'))
    const depois = await estado(e)
    expect(depois.status).toBe('ativa'); expect(depois.venc).toBe(antes.prox)
  })

  it('rotina diária: gera renovação uma vez, marca vencidas e bloqueia após a carência', async () => {
    const { e, ctx } = await novaEmpresa('t5@x.test', `trial_ate = current_date - 1`)
    await sistema((db) => cob.trocarPlano(db, ctx, planoEss, 'mensal'))
    { const f = (await estado(e)).fat; await sistema((db) => cob.confirmarPagamento(db, f)) }
    // renovação chegando em 3 dias
    await sistema((db) => db.q(`update assinaturas set proxima_cobranca = current_date + 3 where empresa_id = $1 and status = 'ativa'`, [e]))
    await sistema((db) => cob.rotinaDiaria(db)); await sistema((db) => cob.rotinaDiaria(db))
    const n = await sistema((db) => db.um<{ n: number }>(`select count(*)::int n from faturas_plataforma where empresa_id = $1 and descricao like '%renovação'`, [e]))
    expect(n!.n).toBe(1)
    // não pagou: vencida há 10 dias → inadimplente (somente leitura)
    await sistema((db) => db.q(`update faturas_plataforma set vencimento = current_date - 10 where empresa_id = $1 and descricao like '%renovação'`, [e]))
    await sistema((db) => db.q(`update assinaturas set proxima_cobranca = current_date - 10 where empresa_id = $1 and status = 'ativa'`, [e]))
    await sistema((db) => cob.rotinaDiaria(db))
    const s = await estado(e)
    expect(s.status).toBe('inadimplente'); expect(s.mrr).toBe(0)
    // pagou: volta a ativa
    await sistema((db) => cob.confirmarPagamento(db, s.fat))
    expect((await estado(e)).status).toBe('ativa')
  })
})
