import 'server-only'
import type { Db } from './db'
import { hoje } from './servicos/financeiro'

export const PERIODOS = { mes: 'Este mês', mes_anterior: 'Mês anterior', trimestre: 'Últimos 3 meses', semestre: 'Últimos 6 meses', ano: 'Este ano', '12m': 'Últimos 12 meses' } as const
export type Periodo = keyof typeof PERIODOS

export function intervalo(p: string | undefined): { de: string; ate: string; periodo: Periodo } {
  const h = hoje(); const [y, m] = h.split('-').map(Number)
  const iso = (a: number, b: number, d = 1) => new Date(Date.UTC(a, b - 1, d)).toISOString().slice(0, 10)
  const periodo = (p && p in PERIODOS ? p : 'semestre') as Periodo
  switch (periodo) {
    case 'mes': return { de: iso(y, m), ate: h, periodo }
    case 'mes_anterior': return { de: iso(y, m - 1), ate: iso(y, m, 0), periodo }
    case 'trimestre': return { de: iso(y, m - 2), ate: h, periodo }
    case 'ano': return { de: iso(y, 1), ate: h, periodo }
    case '12m': return { de: iso(y, m - 11), ate: h, periodo }
    default: return { de: iso(y, m - 5), ate: h, periodo }
  }
}

export const GRUPOS_DRE = [
  ['receita_bruta', 'Receita bruta', 1], ['deducao', '(−) Deduções e devoluções', -1], ['custo', '(−) Custos (CMV / CSP)', -1],
  ['despesa_operacional', '(−) Despesas operacionais', -1], ['resultado_financeiro', '(±) Resultado financeiro', 0], ['nao_operacional', '(±) Não operacional', 0],
] as const

/** DRE gerencial: competência usa a data de competência de títulos não cancelados; caixa usa o que foi efetivamente pago/recebido. */
export async function dre(db: Db, de: string, ate: string, regime: 'competencia' | 'caixa') {
  const data = regime === 'caixa' ? 'l.pago_em' : 'l.competencia'
  const valor = regime === 'caixa' ? 'coalesce(l.valor_pago, l.valor)' : 'l.valor'
  const filtro = regime === 'caixa' ? "l.status = 'pago'" : "l.status <> 'cancelado'"
  const linhas = await db.q<{ grupo: string; categoria: string; mes: string; sinal: number; valor: number }>(
    `select coalesce(c.grupo_dre, case when l.tipo = 'receber' then 'receita_bruta' else 'despesa_operacional' end) grupo,
            coalesce(c.nome, 'Sem categoria') categoria, to_char(${data}, 'YYYY-MM') mes,
            case when l.tipo = 'receber' then 1 else -1 end sinal, sum(${valor}) valor
     from lancamentos l left join categorias_financeiras c on c.id = l.categoria_id
     where ${filtro} and ${data} between $1 and $2
       -- compra de mercadoria é estoque, não despesa: entra no resultado como CMV quando a mercadoria é vendida
       and coalesce(l.origem_tipo, '') <> 'compra' and coalesce(c.nome, '') <> 'Compras de mercadorias'
     group by 1,2,3,4 order by 1,2,3`, [de, ate])
  const cmv = await db.q<{ mes: string; valor: number }>(
    `select to_char(v.faturado_em, 'YYYY-MM') mes, sum(i.custo_unit * i.quantidade) valor from venda_itens i join vendas v on v.id = i.venda_id
     where v.status = 'faturado' and v.faturado_em::date between $1 and $2 group by 1 having sum(i.custo_unit * i.quantidade) > 0`, [de, ate])
  for (const c of cmv) linhas.push({ grupo: 'custo', categoria: 'CMV (custo médio dos itens vendidos)', mes: c.mes, sinal: -1, valor: c.valor })
  const meses = [...new Set(linhas.map((l) => l.mes))].sort()
  const grupos = GRUPOS_DRE.map(([chave, rotulo]) => {
    const cats = new Map<string, Record<string, number>>()
    for (const l of linhas.filter((x) => x.grupo === chave)) {
      const r = cats.get(l.categoria) ?? {}; r[l.mes] = (r[l.mes] ?? 0) + l.sinal * l.valor; cats.set(l.categoria, r)
    }
    const categorias = [...cats].map(([nome, porMes]) => ({ nome, porMes, total: Object.values(porMes).reduce((s, v) => s + v, 0) })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
    const porMes: Record<string, number> = {}
    for (const c of categorias) for (const [m, v] of Object.entries(c.porMes)) porMes[m] = (porMes[m] ?? 0) + v
    return { chave, rotulo, categorias, porMes, total: categorias.reduce((s, c) => s + c.total, 0) }
  })
  const soma = (ks: string[], m?: string) => grupos.filter((g) => ks.includes(g.chave)).reduce((s, g) => s + (m ? g.porMes[m] ?? 0 : g.total), 0)
  const linhaTotal = (ks: string[]) => ({ porMes: Object.fromEntries(meses.map((m) => [m, soma(ks, m)])), total: soma(ks) })
  return {
    meses, grupos,
    receitaLiquida: linhaTotal(['receita_bruta', 'deducao']),
    lucroBruto: linhaTotal(['receita_bruta', 'deducao', 'custo']),
    operacional: linhaTotal(['receita_bruta', 'deducao', 'custo', 'despesa_operacional']),
    liquido: linhaTotal(GRUPOS_DRE.map((g) => g[0])),
  }
}

export async function vendasResumo(db: Db, de: string, ate: string) {
  const f = `v.status = 'faturado' and v.faturado_em::date between $1 and $2`
  const [totais, porMes, porVendedor, porProduto, porCliente] = await Promise.all([
    db.um<{ qtd: number; total: number; custo: number; clientes: number }>(
      `select count(*)::int qtd, coalesce(sum(v.total),0) total, coalesce((select sum(i.custo_unit * i.quantidade) from venda_itens i join vendas v on v.id = i.venda_id where ${f}),0) custo,
              count(distinct v.pessoa_id)::int clientes from vendas v where ${f}`, [de, ate]),
    db.q<{ mes: string; qtd: number; total: number }>(`select to_char(v.faturado_em, 'YYYY-MM') mes, count(*)::int qtd, sum(v.total) total from vendas v where ${f} group by 1 order by 1`, [de, ate]),
    db.q<{ nome: string; qtd: number; total: number; comissao: number }>(
      `select coalesce(c.nome, 'Sem vendedor') nome, count(*)::int qtd, sum(v.total) total, coalesce(sum((select sum(valor) from comissoes m where m.venda_id = v.id and m.status <> 'estornada')),0) comissao
       from vendas v left join colaboradores c on c.id = v.vendedor_id where ${f} group by 1 order by 3 desc`, [de, ate]),
    db.q<{ nome: string; tipo: string | null; qtd: number; total: number; custo: number }>(
      `select i.descricao nome, p.tipo, sum(i.quantidade) qtd, sum(i.total) total, sum(i.custo_unit * i.quantidade) custo
       from venda_itens i join vendas v on v.id = i.venda_id left join produtos p on p.id = i.produto_id where ${f} group by 1,2 order by 4 desc limit 30`, [de, ate]),
    db.q<{ nome: string; qtd: number; total: number; ultima: string }>(
      `select p.nome, count(*)::int qtd, sum(v.total) total, max(v.faturado_em)::date::text ultima from vendas v join pessoas p on p.id = v.pessoa_id where ${f} group by 1 order by 3 desc limit 30`, [de, ate]),
  ])
  return { totais: totais!, porMes, porVendedor, porProduto, porCliente }
}

export async function inadimplencia(db: Db) {
  return db.q<{ nome: string; titulos: number; valor: number; mais_antigo: string; dias: number }>(
    `select coalesce(p.nome, 'Sem cliente') nome, count(*)::int titulos, sum(l.valor) valor, min(l.vencimento)::text mais_antigo, ($1::date - min(l.vencimento))::int dias
     from lancamentos l left join pessoas p on p.id = l.pessoa_id where l.tipo = 'receber' and l.status = 'aberto' and l.vencimento < $1 group by 1 order by 3 desc limit 50`, [hoje()])
}

export function csv(cab: string[], linhas: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    if (v == null) return ''
    if (typeof v === 'number') return String(v).replace('.', ',')
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v // evita injeção de fórmula no Excel
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [cab, ...linhas].map((l) => l.map(esc).join(';')).join('\r\n')
}
