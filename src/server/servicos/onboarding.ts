import 'server-only'
import type { Db } from '../db'
import { PERFIS_PADRAO, type Modulo } from '@/lib/permissoes'
import { CATEGORIAS_PADRAO, segmento } from '@/lib/segmentos'
import { somaDias, hoje } from './financeiro'

export type NovaEmpresa = {
  razao_social: string; fantasia: string | null; documento: string | null; telefone: string | null
  cidade: string | null; uf: string | null; segmento: string; modulos: Modulo[]
  regime: string | null; colaboradores: string | null
}

/**
 * Cria a empresa e toda a estrutura inicial do pacote de segmento, numa transação
 * de sistema. Nenhum dado de negócio fictício é criado aqui.
 */
export async function criarEmpresa(db: Db, usuario: { id: string; nome: string; email: string }, e: NovaEmpresa): Promise<string> {
  const seg = segmento(e.segmento)
  const trialDias = Number((await db.um<{ valor: number }>(`select valor from config_global where chave = 'trial_dias'`))?.valor ?? 7)
  const plano = await db.um<{ id: string; preco_mensal: number }>(`select id, preco_mensal from planos where codigo = 'profissional'`)
  const modulos = Array.from(new Set<Modulo>(['dashboard', 'config', ...e.modulos]))
  const emp = await db.um<{ id: string }>(
    `insert into empresas (razao_social, fantasia, documento, telefone, email, cidade, uf, segmento, modulos, plano_id, status, trial_ate, config)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'trial',$11,$12) returning id`,
    [e.razao_social, e.fantasia, e.documento, e.telefone, usuario.email, e.cidade, e.uf, seg.id, modulos, plano?.id ?? null,
     somaDias(hoje(), trialDias - 1), JSON.stringify({ regime: e.regime, porte_equipe: e.colaboradores, vocabulario: seg.vocabulario, campos: seg.campos })])
  const id = emp!.id

  let perfilAdmin = ''
  for (const p of PERFIS_PADRAO) {
    const r = await db.um<{ id: string }>(`insert into perfis (empresa_id, nome, descricao, permissoes, sistema) values ($1,$2,$3,$4,true) returning id`,
      [id, p.nome, p.descricao, JSON.stringify(p.permissoes)])
    if (p.nome === 'Administrador') perfilAdmin = r!.id
  }
  const membro = await db.um<{ id: string }>(`insert into membros (empresa_id, usuario_id, perfil_id, proprietario) values ($1,$2,$3,true) returning id`, [id, usuario.id, perfilAdmin])
  await db.q(`insert into filiais (empresa_id, nome, documento, cidade, uf, matriz) values ($1,$2,$3,$4,$5,true)`, [id, 'Matriz', e.documento, e.cidade, e.uf])

  for (const c of [...CATEGORIAS_PADRAO, ...(seg.categoriasExtra ?? [])])
    await db.q(`insert into categorias_financeiras (empresa_id, nome, tipo, grupo_dre, sistema) values ($1,$2,$3,$4,true) on conflict do nothing`, [id, c.nome, c.tipo, c.grupo_dre])
  await db.q(`insert into contas_financeiras (empresa_id, nome, tipo) values ($1,'Caixa da empresa','caixa'), ($1,'Conta bancária principal','banco')`, [id])
  await db.q(`insert into centros_custo (empresa_id, nome) values ($1,'Geral')`, [id])
  for (const [i, f] of seg.funil.entries())
    await db.q(`insert into funil_etapas (empresa_id, nome, ordem, tipo, probabilidade) values ($1,$2,$3,$4,$5)`, [id, f.nome, i + 1, f.tipo ?? 'aberta', f.probabilidade])
  for (const d of ['Administrativo', 'Comercial', 'Operação'])
    await db.q(`insert into departamentos (empresa_id, nome) values ($1,$2)`, [id, d])
  await db.q(`insert into colaboradores (empresa_id, nome, email, membro_id) values ($1,$2,$3,$4)`, [id, usuario.nome, usuario.email, membro!.id])
  if (plano) await db.q(`insert into assinaturas (empresa_id, plano_id, status, valor, proxima_cobranca) values ($1,$2,'trial',$3,$4)`,
    [id, plano.id, plano.preco_mensal, somaDias(hoje(), trialDias - 1)])
  await db.q(`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, depois) values ($1::uuid,$2,'criar','empresa',$1::text,$3)`,
    [id, usuario.id, JSON.stringify({ segmento: seg.id, modulos })])
  return id
}
