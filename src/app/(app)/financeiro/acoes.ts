'use server'

import { z } from 'zod'
import { executar, validar, auditar, ErroNegocio, zOpc, garantirDaEmpresa } from '@/server/acao'
import { baixarTitulo, criarTitulos, estornarBaixa, somaMeses } from '@/server/servicos/financeiro'

const R = ['/financeiro', '/financeiro/fluxo', '/inicio', '/relatorios']
const uuidOpc = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null)
const dataObr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida')

export async function novoLancamento(e: unknown) {
  return executar('financeiro', 'criar', async (db, ctx) => {
    const d = validar(z.object({
      tipo: z.enum(['receber', 'pagar']),
      descricao: z.string().trim().min(2, 'Descreva o lançamento').max(200),
      pessoa_id: uuidOpc, categoria_id: z.string().uuid('Escolha a categoria'), centro_custo_id: uuidOpc, conta_id: uuidOpc,
      valor: z.coerce.number().positive('Informe um valor maior que zero').max(1e10),
      parcelas: z.coerce.number().int().min(1).max(60).default(1),
      vencimento: dataObr, competencia: z.string().optional().transform((v) => v || null),
      forma_pagamento: zOpc(40), observacoes: zOpc(1000),
      ja_pago: z.coerce.boolean().default(false),
      recorrente: z.coerce.boolean().default(false),
    }), e)
    const cat = await db.um<{ tipo: string }>('select tipo from categorias_financeiras where id = $1', [d.categoria_id])
    if (!cat) throw new ErroNegocio('Categoria inválida.', { categoria_id: 'Inválida' })
    if ((d.tipo === 'receber') !== (cat.tipo === 'receita')) throw new ErroNegocio('A categoria não combina com o tipo do lançamento.', { categoria_id: d.tipo === 'receber' ? 'Escolha uma receita' : 'Escolha uma despesa' })
    if (d.ja_pago && d.parcelas > 1) throw new ErroNegocio('Lançamentos parcelados não podem nascer pagos. Dê baixa em cada parcela.', { parcelas: 'Use 1 para já pago' })
    // recorrente = mesma conta todo mês (ex.: aluguel); "parcelas" aqui vira número de meses e o valor não é dividido
    const ids = d.recorrente
      ? await (async () => {
          const out: string[] = []
          for (let i = 0; i < d.parcelas; i++)
            out.push(...await criarTitulos(db, ctx, { ...d, parcelas: 1, descricao: `${d.descricao} (${i + 1}/${d.parcelas})`, competencia: somaMeses(d.vencimento, i), primeiro_vencimento: somaMeses(d.vencimento, i), origem_tipo: 'manual' }))
          return out
        })()
      : await criarTitulos(db, ctx, { ...d, primeiro_vencimento: d.vencimento, competencia: d.competencia ?? d.vencimento, origem_tipo: 'manual', quitar_em: d.ja_pago ? d.vencimento : null })
    return ids.length
  }, { revalidar: R, msg: 'Lançamento criado.' })
}

export async function baixar(e: unknown) {
  return executar('financeiro', 'editar', async (db, ctx) => {
    const d = validar(z.object({
      ids: z.array(z.string().uuid()).min(1),
      pago_em: dataObr, juros: z.coerce.number().min(0).default(0), desconto: z.coerce.number().min(0).default(0),
      conta_id: uuidOpc, forma_pagamento: zOpc(40),
    }), e)
    if (d.ids.length > 1 && (d.juros || d.desconto)) throw new ErroNegocio('Juros e desconto só podem ser informados na baixa de um título por vez.')
    for (const id of d.ids) await baixarTitulo(db, ctx, id, d)
    return d.ids.length
  }, { revalidar: R, msg: 'Baixa registrada.' })
}

export async function estornar(e: { id: string }) {
  return executar('financeiro', 'editar', async (db, ctx) => { await estornarBaixa(db, ctx, validar(z.string().uuid(), e.id)) }, { revalidar: R, msg: 'Baixa estornada.' })
}

export async function cancelarLancamento(e: { id: string; motivo?: string }) {
  return executar('financeiro', 'excluir', async (db, ctx) => {
    const l = await db.um<{ status: string; origem_tipo: string | null }>('select status, origem_tipo from lancamentos where id = $1 for update', [e.id])
    if (!l) throw new ErroNegocio('Lançamento não encontrado.')
    if (l.status !== 'aberto') throw new ErroNegocio('Só lançamentos em aberto podem ser cancelados. Estorne a baixa antes.')
    if (l.origem_tipo && !['manual', 'estorno', 'comissao'].includes(l.origem_tipo)) throw new ErroNegocio('Este título veio de uma venda ou compra. Cancele o documento de origem para manter tudo consistente.')
    if (!e.motivo?.trim()) throw new ErroNegocio('Informe o motivo.')
    await db.q(`update lancamentos set status = 'cancelado', observacoes = coalesce(observacoes || ' · ', '') || $2, atualizado_em = now() where id = $1`, [e.id, `Cancelado: ${e.motivo}`])
    await auditar(db, ctx, 'cancelar', 'lancamento', e.id, { status: 'aberto' }, { status: 'cancelado', motivo: e.motivo })
  }, { revalidar: R, msg: 'Lançamento cancelado.' })
}

export async function editarLancamento(e: unknown) {
  return executar('financeiro', 'editar', async (db, ctx) => {
    const d = validar(z.object({
      id: z.string().uuid(), descricao: z.string().trim().min(2).max(200), vencimento: dataObr,
      valor: z.coerce.number().positive().max(1e10), categoria_id: z.string().uuid(), centro_custo_id: uuidOpc, observacoes: zOpc(1000),
    }), e)
    const l = await db.um<{ status: string; origem_tipo: string | null; valor: number; vencimento: string }>('select status, origem_tipo, valor, vencimento from lancamentos where id = $1 for update', [d.id])
    if (!l) throw new ErroNegocio('Lançamento não encontrado.')
    if (l.status !== 'aberto') throw new ErroNegocio('Só lançamentos em aberto podem ser editados.')
    await garantirDaEmpresa(db, 'categorias_financeiras', d.categoria_id, 'Categoria')
    await garantirDaEmpresa(db, 'centros_custo', d.centro_custo_id, 'Centro de custo')
    if (l.origem_tipo && l.origem_tipo !== 'manual' && d.valor !== l.valor) throw new ErroNegocio('O valor de títulos gerados por vendas ou compras não pode ser alterado aqui. Ajuste o documento de origem; vencimento e categoria podem mudar.')
    await db.q(`update lancamentos set descricao=$2, vencimento=$3, valor=$4, categoria_id=$5, centro_custo_id=$6, observacoes=$7, atualizado_em=now() where id=$1`,
      [d.id, d.descricao, d.vencimento, d.valor, d.categoria_id, d.centro_custo_id, d.observacoes])
    await auditar(db, ctx, 'editar', 'lancamento', d.id, l, d)
  }, { revalidar: R, msg: 'Lançamento atualizado.' })
}
