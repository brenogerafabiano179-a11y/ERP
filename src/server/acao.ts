import 'server-only'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { sistema, tenant, type Db } from './db'
import { ErroAcesso, exigirAcao, pode, type Contexto } from './auth'
import type { Acao, Modulo } from '@/lib/permissoes'

export type Resultado<T = unknown> =
  | { ok: true; dados?: T; msg?: string }
  | { ok: false; erro: string; campos?: Record<string, string> }

export class ErroNegocio extends Error {
  constructor(msg: string, public campos?: Record<string, string>) { super(msg) }
}

export type Ctx = Contexto & { empresa: NonNullable<Contexto['empresa']> }

/** Valida entrada com zod; erros viram mensagens por campo. */
export function validar<S extends z.ZodType>(schema: S, entrada: unknown): z.infer<S> {
  const r = schema.safeParse(entrada)
  if (!r.success) {
    const campos: Record<string, string> = {}
    for (const i of r.error.issues) campos[i.path.join('.') || '_'] ??= i.message
    throw new ErroNegocio('Confira os campos destacados.', campos)
  }
  return r.data
}

export async function auditar(db: Db, ctx: Ctx, acao: string, entidade: string, id: string | null, antes?: unknown, depois?: unknown) {
  await db.q(
    `insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id, antes, depois) values ($1,$2,$3,$4,$5,$6,$7)`,
    [ctx.empresa.id, ctx.usuario.id, acao, entidade, id, antes ? JSON.stringify(antes) : null, depois ? JSON.stringify(depois) : null],
  )
}

function traduzir(e: unknown): string {
  const err = e as { code?: string; message?: string; constraint?: string }
  switch (err.code) {
    case '23505': return 'Já existe um registro com esse dado (documento, código ou número).'
    case '23503': return 'Este registro está ligado a outros dados e não pode ser excluído. Desative-o em vez de excluir.'
    case '23514': return 'Algum valor está fora do permitido. Confira os campos.'
    case '42501': return 'Acesso negado.'
    case '22P02': return 'Valor inválido em algum campo.'
    case '40P01': case '40001': case '55P03': return 'Outra pessoa alterou estes dados ao mesmo tempo. Tente de novo.'
    case '57014': return 'A operação demorou demais e foi cancelada. Tente de novo.'
  }
  if (/row-level security/i.test(err.message ?? '')) return 'Acesso negado.'
  return 'Não foi possível concluir. Tente novamente; se continuar, fale com o suporte.'
}

/**
 * Executa uma ação de negócio: confere sessão + permissão, abre transação
 * isolada da empresa, roda o handler, registra erro amigável e revalida telas.
 */
export async function executar<T>(
  modulo: Modulo, acao: Acao,
  fn: (db: Db, ctx: Ctx) => Promise<T>,
  opts: { revalidar?: string[]; msg?: string; mesmoSomenteLeitura?: boolean; comoSistema?: boolean } = {},
): Promise<Resultado<T>> {
  try {
    // mesmoSomenteLeitura: assinatura e suporte precisam funcionar com o teste expirado
    const ctx = await exigirAcao(modulo, opts.mesmoSomenteLeitura ? 'ver' : acao)
    if (opts.mesmoSomenteLeitura && !pode(ctx, modulo, acao)) throw new ErroAcesso('Você não tem permissão para esta ação.')
    // comoSistema: para tabelas da plataforma (assinatura) em que a empresa só tem leitura.
    // Uma única transação; o handler deve filtrar por ctx.empresa.id explicitamente.
    const dados = opts.comoSistema ? await sistema((db) => fn(db, ctx)) : await tenant(ctx.empresa.id, ctx.usuario.id, (db) => fn(db, ctx))
    for (const p of opts.revalidar ?? []) revalidatePath(p)
    return { ok: true, dados, msg: opts.msg }
  } catch (e) {
    if (e instanceof ErroNegocio) return { ok: false, erro: e.message, campos: e.campos }
    if (e instanceof ErroAcesso) return { ok: false, erro: e.message }
    console.error('[acao]', modulo, acao, e)
    return { ok: false, erro: traduzir(e) }
  }
}

/** Leitura em páginas (server components) com isolamento. */
export function ler<T>(ctx: Ctx, fn: (db: Db) => Promise<T>): Promise<T> {
  return tenant(ctx.empresa.id, ctx.usuario.id, fn)
}

// Utilidades de validação comuns ----------------------------------------------------
export const zTexto = (max = 200) => z.string().trim().max(max, `Máximo de ${max} caracteres`)
export const zObrig = (rot = 'Campo', max = 200) => z.string().trim().min(1, `${rot} é obrigatório`).max(max)
export const zOpc = (max = 200) => z.string().trim().max(max).optional().transform((v) => (v ? v : null))
export const zDinheiro = z.coerce.number({ message: 'Informe um valor' }).min(0, 'Não pode ser negativo').max(1e11)
export const zQtd = z.coerce.number({ message: 'Informe a quantidade' }).positive('Deve ser maior que zero').max(1e9)
export const zData = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')
export const zDataOpc = z.union([zData, z.literal('')]).optional().transform((v) => (v ? v : null))
export const zUuid = z.string().uuid('Selecione uma opção válida')
export const zUuidOpc = z.union([z.string().uuid(), z.literal('')]).optional().nullable().transform((v) => (v ? v : null))
export const soDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '')

/**
 * Garante que um id referenciado pertence à empresa da sessão. Chaves estrangeiras
 * aceitariam ids de outra empresa (o FK ignora RLS); este select passa pelo RLS.
 */
export async function garantirDaEmpresa(db: Db, tabela: 'pessoas' | 'colaboradores' | 'produtos' | 'perfis' | 'filiais' | 'categorias_financeiras' | 'contas_financeiras' | 'centros_custo' | 'projetos' | 'funil_etapas' | 'vendas' | 'departamentos' | 'cargos' | 'membros' | 'tarefas' | 'oportunidades', id: string | null | undefined, rotulo = 'Registro') {
  if (!id) return
  const r = await db.um(`select 1 from ${tabela} where id = $1`, [id])
  if (!r) throw new ErroNegocio(`${rotulo} inválido(a) ou de outra empresa.`)
}
