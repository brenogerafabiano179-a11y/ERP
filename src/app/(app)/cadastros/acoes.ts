'use server'

import { z } from 'zod'
import { executar, validar, auditar, soDigitos, ErroNegocio, zOpc, zDinheiro } from '@/server/acao'
import { validaDocumento } from '@/lib/formato'
import { pode } from '@/server/auth'

const schemaPessoa = z.object({
  id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null),
  tipo_pessoa: z.enum(['PF', 'PJ']),
  cliente: z.coerce.boolean(),
  fornecedor: z.coerce.boolean(),
  nome: z.string().trim().min(2, 'Informe o nome').max(160),
  fantasia: zOpc(120),
  documento: z.string().optional().transform((v) => soDigitos(v) || null).refine((v) => !v || validaDocumento(v), 'CPF/CNPJ inválido'),
  email: z.string().trim().max(160).optional().transform((v) => v || null).refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'E-mail inválido'),
  telefone: z.string().optional().transform((v) => soDigitos(v) || null),
  cep: z.string().optional().transform((v) => soDigitos(v) || null),
  endereco: zOpc(160), numero: zOpc(20), bairro: zOpc(80), cidade: zOpc(80),
  uf: z.string().trim().toUpperCase().max(2).optional().transform((v) => v || null),
  limite_credito: zDinheiro.optional().default(0),
  observacoes: zOpc(2000),
  campos: z.record(z.string(), z.string().max(300)).optional().default({}),
}).refine((d) => d.cliente || d.fornecedor, { message: 'Marque cliente e/ou fornecedor', path: ['cliente'] })

export async function salvarPessoa(entrada: unknown) {
  return executar('cadastros', (entrada as { id?: string })?.id ? 'editar' : 'criar', async (db, ctx) => {
    const bruto = entrada as Record<string, unknown>
    const campos: Record<string, string> = {}
    for (const [k, v] of Object.entries(bruto)) if (k.startsWith('campo_') && typeof v === 'string' && v) campos[k.slice(6)] = v
    const d = validar(schemaPessoa, { ...bruto, campos })
    if (d.id) {
      const antes = await db.um('select * from pessoas where id = $1', [d.id])
      if (!antes) throw new ErroNegocio('Cadastro não encontrado.')
      await db.q(`update pessoas set tipo_pessoa=$2, cliente=$3, fornecedor=$4, nome=$5, fantasia=$6, documento=$7, email=$8, telefone=$9, cep=$10,
                  endereco=$11, numero=$12, bairro=$13, cidade=$14, uf=$15, limite_credito=$16, observacoes=$17, campos=$18, atualizado_em=now() where id=$1`,
        [d.id, d.tipo_pessoa, d.cliente, d.fornecedor, d.nome, d.fantasia, d.documento, d.email, d.telefone, d.cep, d.endereco, d.numero, d.bairro, d.cidade, d.uf, d.limite_credito, d.observacoes, JSON.stringify(d.campos)])
      await auditar(db, ctx, 'editar', 'pessoa', d.id, antes, d)
      return d.id
    }
    const r = await db.um<{ id: string }>(
      `insert into pessoas (empresa_id, tipo_pessoa, cliente, fornecedor, nome, fantasia, documento, email, telefone, cep, endereco, numero, bairro, cidade, uf, limite_credito, observacoes, campos)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning id`,
      [d.tipo_pessoa, d.cliente, d.fornecedor, d.nome, d.fantasia, d.documento, d.email, d.telefone, d.cep, d.endereco, d.numero, d.bairro, d.cidade, d.uf, d.limite_credito, d.observacoes, JSON.stringify(d.campos)])
    await auditar(db, ctx, 'criar', 'pessoa', r!.id, null, d)
    return r!.id
  }, { revalidar: ['/cadastros/clientes', '/cadastros/fornecedores'], msg: 'Cadastro salvo.' })
}

export async function alternarAtivoPessoa(e: { id: string }) {
  return executar('cadastros', 'editar', async (db, ctx) => {
    const r = await db.um<{ ativo: boolean }>('update pessoas set ativo = not ativo where id = $1 returning ativo', [e.id])
    if (!r) throw new ErroNegocio('Cadastro não encontrado.')
    await auditar(db, ctx, r.ativo ? 'reativar' : 'desativar', 'pessoa', e.id)
    return r.ativo
  }, { revalidar: ['/cadastros/clientes', '/cadastros/fornecedores'], msg: 'Situação atualizada.' })
}

export async function excluirPessoa(e: { id: string }) {
  return executar('cadastros', 'excluir', async (db, ctx) => {
    const antes = await db.um('select * from pessoas where id = $1', [e.id])
    if (!antes) throw new ErroNegocio('Cadastro não encontrado.')
    // histórico nunca é desligado em silêncio: com movimento, só desativando
    const uso = await db.um<{ n: number }>(`select (select count(*) from vendas where pessoa_id = $1) + (select count(*) from lancamentos where pessoa_id = $1)
      + (select count(*) from compras where fornecedor_id = $1) + (select count(*) from ordens_servico where pessoa_id = $1)
      + (select count(*) from oportunidades where pessoa_id = $1) + (select count(*) from projetos where pessoa_id = $1) as n`, [e.id])
    if (Number(uso!.n) > 0) throw new ErroNegocio('Este cadastro tem vendas, contas, compras, OS, oportunidades ou projetos. Para preservar o histórico, desative em vez de excluir.')
    await db.q('delete from pessoas where id = $1', [e.id])
    await auditar(db, ctx, 'excluir', 'pessoa', e.id, antes)
  }, { revalidar: ['/cadastros/clientes', '/cadastros/fornecedores'], msg: 'Cadastro excluído.' })
}

const schemaProduto = z.object({
  id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null),
  tipo: z.enum(['produto', 'servico']),
  codigo: zOpc(40),
  nome: z.string().trim().min(2, 'Informe o nome').max(160),
  categoria: zOpc(80),
  unidade: z.string().trim().min(1).max(6).default('UN'),
  preco: zDinheiro,
  custo: zDinheiro,
  controla_estoque: z.coerce.boolean(),
  estoque_minimo: z.coerce.number().min(0).default(0),
  ncm: z.string().optional().transform((v) => soDigitos(v) || null).refine((v) => !v || v.length === 8, 'NCM tem 8 dígitos'),
  codigo_barras: z.string().optional().transform((v) => soDigitos(v) || null),
  estoque_inicial: z.coerce.number().min(0).optional().default(0),
  campos: z.record(z.string(), z.string().max(300)).optional().default({}),
})

export async function salvarProduto(entrada: unknown) {
  return executar('cadastros', (entrada as { id?: string })?.id ? 'editar' : 'criar', async (db, ctx) => {
    const bruto = entrada as Record<string, unknown>
    const campos: Record<string, string> = {}
    for (const [k, v] of Object.entries(bruto)) if (k.startsWith('campo_') && typeof v === 'string' && v) campos[k.slice(6)] = v
    const d = validar(schemaProduto, { ...bruto, campos })
    const verCusto = pode(ctx, 'financeiro') || pode(ctx, 'cadastros', 'administrar') || pode(ctx, 'estoque', 'editar')
    if (!verCusto) d.custo = d.id ? ((await db.um<{ custo: number }>('select custo from produtos where id = $1', [d.id]))?.custo ?? 0) : 0
    const controla = d.tipo === 'produto' && d.controla_estoque
    if (d.id) {
      const antes = await db.um('select * from produtos where id = $1', [d.id])
      if (!antes) throw new ErroNegocio('Produto não encontrado.')
      await db.q(`update produtos set tipo=$2, codigo=$3, nome=$4, categoria=$5, unidade=$6, preco=$7, custo=$8, controla_estoque=$9, estoque_minimo=$10,
                  ncm=$11, codigo_barras=$12, campos=$13, atualizado_em=now() where id=$1`,
        [d.id, d.tipo, d.codigo, d.nome, d.categoria, d.unidade.toUpperCase(), d.preco, d.custo, controla, d.estoque_minimo, d.ncm, d.codigo_barras, JSON.stringify(d.campos)])
      await auditar(db, ctx, 'editar', 'produto', d.id, antes, d)
      return d.id
    }
    const r = await db.um<{ id: string }>(
      `insert into produtos (empresa_id, tipo, codigo, nome, categoria, unidade, preco, custo, controla_estoque, estoque_minimo, ncm, codigo_barras, campos)
       values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
      [d.tipo, d.codigo, d.nome, d.categoria, d.unidade.toUpperCase(), d.preco, d.custo, controla, d.estoque_minimo, d.ncm, d.codigo_barras, JSON.stringify(d.campos)])
    if (controla && d.estoque_inicial > 0) {
      const { movimentar } = await import('@/server/servicos/estoque')
      await movimentar(db, ctx, { produto_id: r!.id, tipo: 'entrada', quantidade: d.estoque_inicial, custo_unit: d.custo, origem_tipo: 'ajuste', observacao: 'Estoque inicial' })
    }
    await auditar(db, ctx, 'criar', 'produto', r!.id, null, d)
    return r!.id
  }, { revalidar: ['/cadastros/produtos', '/estoque'], msg: 'Produto salvo.' })
}

export async function alternarAtivoProduto(e: { id: string }) {
  return executar('cadastros', 'editar', async (db, ctx) => {
    const r = await db.um<{ ativo: boolean }>('update produtos set ativo = not ativo where id = $1 returning ativo', [e.id])
    if (!r) throw new ErroNegocio('Produto não encontrado.')
    await auditar(db, ctx, r.ativo ? 'reativar' : 'desativar', 'produto', e.id)
  }, { revalidar: ['/cadastros/produtos'], msg: 'Situação atualizada.' })
}

export async function excluirProduto(e: { id: string }) {
  return executar('cadastros', 'excluir', async (db, ctx) => {
    const antes = await db.um('select * from produtos where id = $1', [e.id])
    if (!antes) throw new ErroNegocio('Produto não encontrado.')
    await db.q('delete from produtos where id = $1', [e.id])
    await auditar(db, ctx, 'excluir', 'produto', e.id, antes)
  }, { revalidar: ['/cadastros/produtos'], msg: 'Produto excluído.' })
}
