'use server'

import { emails, urlBase } from '@/server/email'
import { semearDemo, removerDemo } from '@/server/servicos/demo'
import { z } from 'zod'
import { executar, validar, auditar, soDigitos, ErroNegocio, zOpc, garantirDaEmpresa } from '@/server/acao'
import { hashToken, novoToken } from '@/server/auth'
import { ACOES, LISTA_MODULOS, MODULOS, type Acao, type Modulo, type Permissoes } from '@/lib/permissoes'
import { SEGMENTOS, segmento } from '@/lib/segmentos'
import { validaDocumento } from '@/lib/formato'

const R = ['/configuracoes', '/configuracoes/empresa', '/configuracoes/usuarios', '/configuracoes/perfis', '/configuracoes/filiais', '/configuracoes/financeiro', '/configuracoes/modulos']

export async function salvarEmpresa(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({
      razao_social: z.string().trim().min(2, 'Informe a razão social').max(160),
      fantasia: zOpc(120),
      documento: z.string().optional().transform((v) => soDigitos(v) || null).refine((v) => !v || validaDocumento(v), 'CNPJ/CPF inválido'),
      telefone: z.string().optional().transform((v) => soDigitos(v) || null),
      email: zOpc(160), cep: z.string().optional().transform((v) => soDigitos(v) || null),
      endereco: zOpc(160), numero: zOpc(20), bairro: zOpc(80), cidade: zOpc(80),
      uf: z.string().trim().toUpperCase().max(2).optional().transform((v) => v || null),
      regime: zOpc(40),
      estoque_negativo: z.coerce.boolean(),
    }), e)
    const antes = await db.um('select * from empresas where id = app_empresa()')
    const config = { ...ctx.empresa.config, regime: d.regime, estoque_negativo: d.estoque_negativo }
    await db.q(`update empresas set razao_social=$1, fantasia=$2, documento=$3, telefone=$4, email=$5, cep=$6, endereco=$7, numero=$8, bairro=$9, cidade=$10, uf=$11,
                config=$12, atualizado_em=now() where id = app_empresa()`,
      [d.razao_social, d.fantasia, d.documento, d.telefone, d.email, d.cep, d.endereco, d.numero, d.bairro, d.cidade, d.uf, JSON.stringify(config)])
    await auditar(db, ctx, 'editar', 'empresa', ctx.empresa.id, antes, d)
  }, { revalidar: R, msg: 'Dados da empresa salvos.' })
}

export async function salvarModulos(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({
      segmento: z.enum(SEGMENTOS.map((s) => s.id) as [string, ...string[]]),
      modulos: z.array(z.enum(LISTA_MODULOS as [Modulo, ...Modulo[]])).default([]),
    }), e)
    const mods = Array.from(new Set<Modulo>(['dashboard', 'config', ...d.modulos]))
    const fora = mods.filter((m) => ctx.empresa.plano_modulos.length && !ctx.empresa.plano_modulos.includes(m) && !['dashboard', 'config'].includes(m))
    if (fora.length) throw new ErroNegocio(`O plano atual não inclui: ${fora.map((m) => MODULOS[m].nome).join(', ')}. Mude de plano em Assinatura.`)
    const seg = segmento(d.segmento)
    const config = { ...ctx.empresa.config, vocabulario: seg.vocabulario, campos: seg.campos }
    await db.q('update empresas set segmento = $1, modulos = $2, config = $3, atualizado_em = now() where id = app_empresa()', [seg.id, mods, JSON.stringify(config)])
    if (d.segmento !== ctx.empresa.segmento) {
      const existem = await db.um<{ n: number }>('select count(*)::int n from funil_etapas')
      if (!existem?.n) for (const [i, f] of seg.funil.entries())
        await db.q(`insert into funil_etapas (empresa_id, nome, ordem, tipo, probabilidade) values (app_empresa(),$1,$2,$3,$4)`, [f.nome, i + 1, f.tipo ?? 'aberta', f.probabilidade])
      for (const c of seg.categoriasExtra ?? [])
        await db.q(`insert into categorias_financeiras (empresa_id, nome, tipo, grupo_dre, sistema) values (app_empresa(),$1,$2,$3,true) on conflict do nothing`, [c.nome, c.tipo, c.grupo_dre])
    }
    await auditar(db, ctx, 'editar', 'modulos', ctx.empresa.id, { segmento: ctx.empresa.segmento, modulos: ctx.empresa.modulos }, { segmento: seg.id, modulos: mods })
  }, { revalidar: ['/', ...R], msg: 'Módulos atualizados.' })
}

// ------------------------------------------------------------------ Usuários e convites
export async function convidarUsuario(e: unknown) {
  const r = await executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ email: z.string().trim().toLowerCase().email('E-mail inválido'), perfil_id: z.string().uuid('Escolha um perfil') }), e)
    const lim = await db.um<{ limite: number | null; usados: number; pend: number }>(
      `select p.limite_usuarios limite, (select count(*)::int from membros where ativo) usados,
              (select count(*)::int from convites where aceito_em is null and expira_em > now()) pend
       from empresas e left join planos p on p.id = e.plano_id where e.id = app_empresa()`)
    if (lim?.limite != null && lim.usados + lim.pend >= lim.limite)
      throw new ErroNegocio(`Seu plano permite ${lim.limite} usuários (${lim.usados} ativos e ${lim.pend} convites pendentes). Mude de plano para convidar mais.`)
    const ja = await db.um(`select 1 from membros m join usuarios u on u.id = m.usuario_id where u.email = $1 and m.ativo`, [d.email])
    if (ja) throw new ErroNegocio('Esta pessoa já faz parte da empresa.')
    const perfil = await db.um('select 1 from perfis where id = $1', [d.perfil_id])
    if (!perfil) throw new ErroNegocio('Perfil inválido.')
    await db.q(`update convites set expira_em = now() where email = $1 and aceito_em is null`, [d.email])
    const token = novoToken()
    await db.q(`insert into convites (empresa_id, email, perfil_id, token_hash, expira_em, criado_por) values (app_empresa(), $1, $2, $3, now() + interval '7 days', app_usuario())`,
      [d.email, d.perfil_id, hashToken(token)])
    await auditar(db, ctx, 'convidar', 'usuario', null, null, { email: d.email })
    return { link: `/convite/${token}`, email: d.email, empresa: ctx.empresa.fantasia || ctx.empresa.razao_social, quem: ctx.usuario.nome, enviado: false }
  }, { revalidar: ['/configuracoes/usuarios'] })
  // e-mail fora da transação; se falhar, o link continua disponível para enviar manualmente
  if (r.ok && r.dados) r.dados.enviado = await emails.convite(r.dados.email, r.dados.empresa, r.dados.quem, urlBase() + r.dados.link)
  return r
}

export async function cancelarConvite(e: { id: string }) {
  return executar('config', 'administrar', async (db, ctx) => {
    await db.q('update convites set expira_em = now() where id = $1 and aceito_em is null', [e.id])
    await auditar(db, ctx, 'cancelar', 'convite', e.id)
  }, { revalidar: ['/configuracoes/usuarios'], msg: 'Convite cancelado.' })
}

export async function alterarMembro(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ id: z.string().uuid(), perfil_id: z.string().uuid().optional(), ativo: z.coerce.boolean().optional() }), e)
    const m = await db.um<{ usuario_id: string; proprietario: boolean; perfil_id: string; ativo: boolean }>('select usuario_id, proprietario, perfil_id, ativo from membros where id = $1', [d.id])
    if (!m) throw new ErroNegocio('Usuário não encontrado.')
    if (m.proprietario && (d.ativo === false || (d.perfil_id && d.perfil_id !== m.perfil_id)))
      throw new ErroNegocio('O proprietário da conta não pode ser desativado nem perder o perfil de administrador.')
    await garantirDaEmpresa(db, 'perfis', d.perfil_id, 'Perfil')
    if (m.usuario_id === ctx.usuario.id && d.ativo === false) throw new ErroNegocio('Você não pode desativar o próprio acesso.')
    await db.q('update membros set perfil_id = coalesce($2, perfil_id), ativo = coalesce($3, ativo) where id = $1', [d.id, d.perfil_id ?? null, d.ativo ?? null])
    await auditar(db, ctx, 'editar', 'membro', d.id, m, d)
  }, { revalidar: ['/configuracoes/usuarios'], msg: 'Acesso atualizado.' })
}

// ------------------------------------------------------------------ Perfis
export async function salvarPerfil(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const bruto = e as Record<string, unknown>
    const d = validar(z.object({ id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null), nome: z.string().trim().min(2, 'Informe o nome').max(60), descricao: zOpc(200) }), bruto)
    const perm: Permissoes = {}
    for (const m of LISTA_MODULOS) {
      const acoes = ACOES.filter((a) => bruto[`p_${m}_${a}`] === true || bruto[`p_${m}_${a}`] === 'on')
      // quem pode criar/editar/excluir/administrar precisa poder ver
      if (acoes.length && !acoes.includes('ver')) acoes.unshift('ver')
      if (acoes.length) perm[m] = acoes as Acao[]
    }
    if (d.id) {
      const p = await db.um<{ nome: string; sistema: boolean; permissoes: Permissoes }>('select nome, sistema, permissoes from perfis where id = $1', [d.id])
      if (!p) throw new ErroNegocio('Perfil não encontrado.')
      if (p.nome === 'Administrador') throw new ErroNegocio('O perfil Administrador sempre tem acesso total e não pode ser alterado.')
      await db.q('update perfis set nome = $2, descricao = $3, permissoes = $4 where id = $1', [d.id, d.nome, d.descricao, JSON.stringify(perm)])
      await auditar(db, ctx, 'editar', 'perfil', d.id, p.permissoes, perm)
    } else {
      const r = await db.um<{ id: string }>('insert into perfis (empresa_id, nome, descricao, permissoes) values (app_empresa(),$1,$2,$3) returning id', [d.nome, d.descricao, JSON.stringify(perm)])
      await auditar(db, ctx, 'criar', 'perfil', r!.id, null, perm)
    }
  }, { revalidar: ['/configuracoes/perfis', '/configuracoes/usuarios'], msg: 'Perfil salvo.' })
}

export async function excluirPerfil(e: { id: string }) {
  return executar('config', 'administrar', async (db, ctx) => {
    const p = await db.um<{ sistema: boolean }>('select sistema from perfis where id = $1', [e.id])
    if (!p) throw new ErroNegocio('Perfil não encontrado.')
    if (p.sistema) throw new ErroNegocio('Perfis padrão não podem ser excluídos.')
    const uso = await db.um<{ n: number }>('select count(*)::int n from membros where perfil_id = $1', [e.id])
    if (uso!.n) throw new ErroNegocio(`Há ${uso!.n} usuário(s) com este perfil. Troque o perfil deles antes.`)
    await db.q('delete from perfis where id = $1', [e.id])
    await auditar(db, ctx, 'excluir', 'perfil', e.id)
  }, { revalidar: ['/configuracoes/perfis'], msg: 'Perfil excluído.' })
}

// ------------------------------------------------------------------ Filiais
export async function salvarFilial(e: unknown) {
  return executar('config', 'administrar', async (db, ctx) => {
    const d = validar(z.object({
      id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null),
      nome: z.string().trim().min(2, 'Informe o nome').max(80),
      documento: z.string().optional().transform((v) => soDigitos(v) || null).refine((v) => !v || validaDocumento(v), 'CNPJ inválido'),
      cidade: zOpc(80), uf: z.string().trim().toUpperCase().max(2).optional().transform((v) => v || null),
    }), e)
    if (!d.id) {
      const lim = await db.um<{ limite: number | null; n: number }>(`select p.limite_filiais limite, (select count(*)::int from filiais where ativo) n from empresas e left join planos p on p.id = e.plano_id where e.id = app_empresa()`)
      if (lim?.limite != null && lim.n >= lim.limite) throw new ErroNegocio(`Seu plano permite ${lim.limite} filial(is). Mude de plano para adicionar mais.`)
      const r = await db.um<{ id: string }>('insert into filiais (empresa_id, nome, documento, cidade, uf) values (app_empresa(),$1,$2,$3,$4) returning id', [d.nome, d.documento, d.cidade, d.uf])
      await auditar(db, ctx, 'criar', 'filial', r!.id, null, d)
    } else {
      await db.q('update filiais set nome=$2, documento=$3, cidade=$4, uf=$5 where id=$1', [d.id, d.nome, d.documento, d.cidade, d.uf])
      await auditar(db, ctx, 'editar', 'filial', d.id, null, d)
    }
  }, { revalidar: ['/configuracoes/filiais'], msg: 'Filial salva.' })
}

// ------------------------------------------------------------------ Estrutura financeira
export async function salvarCategoria(e: unknown) {
  return executar('financeiro', 'administrar', async (db, ctx) => {
    const d = validar(z.object({
      id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null),
      nome: z.string().trim().min(2, 'Informe o nome').max(80),
      tipo: z.enum(['receita', 'despesa']),
      grupo_dre: z.enum(['receita_bruta', 'deducao', 'custo', 'despesa_operacional', 'resultado_financeiro', 'nao_operacional']),
    }), e)
    if (d.id) await db.q('update categorias_financeiras set nome=$2, tipo=$3, grupo_dre=$4 where id=$1 and not sistema', [d.id, d.nome, d.tipo, d.grupo_dre])
    else await db.q('insert into categorias_financeiras (empresa_id, nome, tipo, grupo_dre) values (app_empresa(),$1,$2,$3)', [d.nome, d.tipo, d.grupo_dre])
    await auditar(db, ctx, d.id ? 'editar' : 'criar', 'categoria', d.id, null, d)
  }, { revalidar: ['/configuracoes/financeiro'], msg: 'Categoria salva.' })
}

export async function salvarConta(e: unknown) {
  return executar('financeiro', 'administrar', async (db, ctx) => {
    const d = validar(z.object({
      id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null),
      nome: z.string().trim().min(2, 'Informe o nome').max(80),
      tipo: z.enum(['caixa', 'banco', 'carteira']),
      saldo_inicial: z.coerce.number().min(-1e10).max(1e10),
      data_saldo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida'),
    }), e)
    if (d.id) await db.q('update contas_financeiras set nome=$2, tipo=$3, saldo_inicial=$4, data_saldo=$5 where id=$1', [d.id, d.nome, d.tipo, d.saldo_inicial, d.data_saldo])
    else await db.q('insert into contas_financeiras (empresa_id, nome, tipo, saldo_inicial, data_saldo) values (app_empresa(),$1,$2,$3,$4)', [d.nome, d.tipo, d.saldo_inicial, d.data_saldo])
    await auditar(db, ctx, d.id ? 'editar' : 'criar', 'conta', d.id, null, d)
  }, { revalidar: ['/configuracoes/financeiro', '/financeiro/fluxo', '/inicio'], msg: 'Conta salva.' })
}

export async function salvarCentroCusto(e: unknown) {
  return executar('financeiro', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ nome: z.string().trim().min(2, 'Informe o nome').max(80) }), e)
    await db.q('insert into centros_custo (empresa_id, nome) values (app_empresa(),$1)', [d.nome])
    await auditar(db, ctx, 'criar', 'centro_custo', null, null, d)
  }, { revalidar: ['/configuracoes/financeiro'], msg: 'Centro de custo criado.' })
}

export async function alternarAtivoEstrutura(e: { tabela: string; id: string }) {
  return executar('financeiro', 'administrar', async (db, ctx) => {
    const t = { categoria: 'categorias_financeiras', conta: 'contas_financeiras', centro: 'centros_custo' }[e.tabela]
    if (!t) throw new ErroNegocio('Item inválido.')
    await db.q(`update ${t} set ativo = not ativo where id = $1`, [e.id])
    await auditar(db, ctx, 'alternar', e.tabela, e.id)
  }, { revalidar: ['/configuracoes/financeiro'], msg: 'Atualizado.' })
}

// ------------------------------------------------------------------ LGPD
export async function exportarDados() {
  return executar('config', 'administrar', async (db, ctx) => {
    const tabelas = ['pessoas', 'produtos', 'vendas', 'venda_itens', 'lancamentos', 'compras', 'compra_itens', 'ordens_servico', 'os_itens', 'colaboradores', 'projetos', 'tarefas', 'oportunidades', 'estoque_movimentos', 'categorias_financeiras', 'contas_financeiras']
    const out: Record<string, unknown> = { empresa: await db.um('select * from empresas where id = app_empresa()'), gerado_em: new Date().toISOString() }
    for (const t of tabelas) out[t] = await db.q(`select * from ${t}`)
    await auditar(db, ctx, 'exportar', 'dados', ctx.empresa.id)
    return JSON.stringify(out)
  })
}

// ------------------------------------------------------------------ Demonstração
export async function carregarDemo() {
  return executar('config', 'administrar', async (db, ctx) => {
    const r = await semearDemo(db, ctx, ctx.empresa.segmento)
    await auditar(db, ctx, 'carregar_demo', 'empresa', ctx.empresa.id, null, r)
  }, { revalidar: ['/', '/inicio', '/configuracoes/privacidade'], msg: 'Dados de demonstração carregados.' })
}

export async function removerDemoAcao() {
  return executar('config', 'administrar', async (db, ctx) => {
    await removerDemo(db)
    await auditar(db, ctx, 'remover_demo', 'empresa', ctx.empresa.id)
  }, { revalidar: ['/', '/inicio', '/configuracoes/privacidade'], msg: 'Dados de demonstração removidos.' })
}
