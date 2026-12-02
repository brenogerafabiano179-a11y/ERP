import { describe, expect, it } from 'vitest'
import { PERFIS_PADRAO } from '@/lib/permissoes'
import { pode, empresaSomenteLeitura, type Contexto } from '@/server/auth'

const ctx = (perfil: string, extra: Partial<NonNullable<Contexto['empresa']>> = {}): Contexto => ({
  sessaoId: 's', usuario: { id: 'u', nome: 'U', email: 'u@u' }, membroId: 'm', proprietario: false, empresas: [], seg: {} as Contexto['seg'], global: { manutencao: false, aviso: '' },
  perfil: { id: 'p', nome: perfil, permissoes: PERFIS_PADRAO.find((p) => p.nome === perfil)!.permissoes },
  empresa: { id: 'e', razao_social: 'E', fantasia: null, segmento: 'varejo', status: 'ativa', trial_ate: null, onboarding_ok: true, config: {}, plano_codigo: 'empresa', plano_nome: 'Empresa',
    modulos: ['dashboard', 'cadastros', 'crm', 'vendas', 'financeiro', 'estoque', 'compras', 'servicos', 'pessoas', 'projetos', 'relatorios', 'ia', 'config'],
    plano_modulos: ['dashboard', 'cadastros', 'crm', 'vendas', 'financeiro', 'estoque', 'compras', 'servicos', 'pessoas', 'projetos', 'relatorios', 'ia', 'config'], ...extra },
})

describe('permissões dos perfis padrão', () => {
  it('Somente leitura não grava em lugar nenhum', () => {
    const c = ctx('Somente leitura')
    for (const m of ['vendas', 'financeiro', 'estoque', 'cadastros', 'config'] as const) for (const a of ['criar', 'editar', 'excluir', 'administrar'] as const) expect(pode(c, m, a), `${m}.${a}`).toBe(false)
  })
  it('Comercial vende mas não vê financeiro nem administra configurações', () => {
    const c = ctx('Comercial')
    expect(pode(c, 'vendas', 'criar')).toBe(true); expect(pode(c, 'financeiro')).toBe(false); expect(pode(c, 'config', 'administrar')).toBe(false)
  })
  it('módulo fora do plano fica bloqueado mesmo para o Administrador', () => {
    const c = ctx('Administrador', { plano_modulos: ['dashboard', 'cadastros', 'vendas', 'financeiro', 'config'] })
    expect(pode(c, 'vendas', 'criar')).toBe(true); expect(pode(c, 'ia')).toBe(false); expect(pode(c, 'estoque', 'ver')).toBe(false)
  })
  it('conta suspensa só vê configurações; teste vencido e inadimplente ficam somente leitura', () => {
    expect(pode(ctx('Administrador', { status: 'suspensa' }), 'vendas')).toBe(false)
    expect(empresaSomenteLeitura(ctx('Administrador', { status: 'trial', trial_ate: '2020-01-01' }))).toBe(true)
    expect(empresaSomenteLeitura(ctx('Administrador', { status: 'inadimplente' }))).toBe(true)
    expect(empresaSomenteLeitura(ctx('Administrador'))).toBe(false)
  })
})
