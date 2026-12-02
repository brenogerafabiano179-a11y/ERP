import 'server-only'
import type { Db } from '../db'
import { ErroNegocio, type Ctx } from '../acao'
import { r2 } from './financeiro'

type Mov = {
  produto_id: string
  tipo: 'entrada' | 'saida' | 'ajuste'
  quantidade: number          // entrada/saída: quantidade movimentada; ajuste: saldo final contado
  custo_unit?: number | null  // entradas recalculam o custo médio
  origem_tipo: string
  origem_id?: string | null
  observacao?: string | null
}

/**
 * Única porta de alteração de saldo. Trava a linha do produto, valida saldo,
 * atualiza estoque_atual e custo médio, e registra o movimento.
 */
export async function movimentar(db: Db, ctx: Ctx, m: Mov) {
  const p = await db.um<{ id: string; nome: string; estoque_atual: number; custo: number; controla_estoque: boolean; tipo: string }>(
    'select id, nome, estoque_atual, custo, controla_estoque, tipo from produtos where id = $1 for update', [m.produto_id])
  if (!p) throw new ErroNegocio('Produto não encontrado.')
  if (p.tipo === 'servico' || !p.controla_estoque) return null
  if (!(m.quantidade >= 0)) throw new ErroNegocio('Quantidade inválida.')

  let saldo = p.estoque_atual
  let custo = p.custo
  if (m.tipo === 'entrada') {
    if (m.custo_unit != null && m.custo_unit >= 0) {
      const base = Math.max(0, saldo)
      custo = base + m.quantidade > 0 ? (base * p.custo + m.quantidade * m.custo_unit) / (base + m.quantidade) : m.custo_unit
    }
    saldo = saldo + m.quantidade
  } else if (m.tipo === 'saida') {
    const permiteNegativo = Boolean(ctx.empresa.config?.estoque_negativo)
    if (!permiteNegativo && saldo - m.quantidade < -1e-9)
      throw new ErroNegocio(`Estoque insuficiente de "${p.nome}": disponível ${fmtQ(saldo)}, necessário ${fmtQ(m.quantidade)}.`)
    saldo = saldo - m.quantidade
  } else {
    saldo = m.quantidade
  }
  saldo = Math.round(saldo * 1000) / 1000
  await db.q('update produtos set estoque_atual = $2, custo = $3, atualizado_em = now() where id = $1', [p.id, saldo, Math.round(custo * 10000) / 10000])
  await db.q(
    `insert into estoque_movimentos (empresa_id, produto_id, tipo, quantidade, saldo_apos, custo_unit, origem_tipo, origem_id, observacao, usuario_id)
     values (app_empresa(), $1,$2,$3,$4,$5,$6,$7,$8, app_usuario())`,
    [p.id, m.tipo, m.tipo === 'ajuste' ? r2(m.quantidade - p.estoque_atual) : m.quantidade, saldo, m.custo_unit ?? p.custo, m.origem_tipo, m.origem_id ?? null, m.observacao ?? null])
  return saldo
}

const fmtQ = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
