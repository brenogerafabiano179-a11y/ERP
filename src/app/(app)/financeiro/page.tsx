import { Wallet } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Entrada, Indicador, Vazio } from '@/components/ui/base'
import { AbasUrl, BuscaUrl } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { moeda } from '@/lib/formato'
import { hoje } from '@/server/servicos/financeiro'
import { NovoLancamento, TabelaTitulos, type Titulo } from './componentes'

export const metadata = { title: 'Financeiro' }

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; aba?: string; q?: string; de?: string; ate?: string; pagina?: string; novo?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('financeiro')
  const tipo = sp.tipo === 'pagar' ? 'pagar' : 'receber'
  const aba = ['abertos', 'vencidos', 'pagos', 'cancelados', 'todos'].includes(sp.aba ?? '') ? sp.aba! : 'abertos'
  const h = hoje()
  const ehData = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null)
  const de = ehData(sp.de), ate = ehData(sp.ate)
  const q = (sp.q ?? '').trim()

  const d = await ler(ctx, async (db) => {
    const p: unknown[] = [tipo]; const w = ['l.tipo = $1']
    if (aba === 'abertos') w.push(`l.status = 'aberto'`)
    if (aba === 'vencidos') { p.push(h); w.push(`l.status = 'aberto' and l.vencimento < $${p.length}`) }
    if (aba === 'pagos') w.push(`l.status = 'pago'`)
    if (aba === 'cancelados') w.push(`l.status = 'cancelado'`)
    if (de) { p.push(de); w.push(`${aba === 'pagos' ? 'l.pago_em' : 'l.vencimento'} >= $${p.length}`) }
    if (ate) { p.push(ate); w.push(`${aba === 'pagos' ? 'l.pago_em' : 'l.vencimento'} <= $${p.length}`) }
    if (q) { p.push(`%${q}%`); w.push(`(l.descricao ilike $${p.length} or pe.nome ilike $${p.length} or c.nome ilike $${p.length})`) }
    const ws = w.join(' and ')
    const base = `from lancamentos l left join pessoas pe on pe.id = l.pessoa_id left join categorias_financeiras c on c.id = l.categoria_id left join contas_financeiras cf on cf.id = l.conta_id where ${ws}`
    const titulos = await db.q<Titulo>(
      `select l.id, l.descricao, pe.nome pessoa, l.pessoa_id, c.nome categoria, l.categoria_id, l.centro_custo_id, l.vencimento, l.valor, l.status, l.pago_em, l.valor_pago,
              l.forma_pagamento, cf.nome conta, l.origem_tipo, l.origem_id, l.observacoes
       ${base} order by ${aba === 'pagos' ? 'l.pago_em desc' : 'l.vencimento, l.descricao'} limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, p)
    const tot = (await db.um<{ n: number; soma: number }>(`select count(*)::int n, coalesce(sum(l.valor),0) soma ${base}`, p))!
    const resumo = (await db.um<{ aberto: number; vencido: number; hoje: number; mes_pago: number }>(
      `select coalesce(sum(valor) filter (where status='aberto'),0) aberto, coalesce(sum(valor) filter (where status='aberto' and vencimento < $2),0) vencido,
              coalesce(sum(valor) filter (where status='aberto' and vencimento = $2),0) hoje,
              coalesce(sum(valor_pago) filter (where status='pago' and pago_em >= date_trunc('month', $2::date)),0) mes_pago
       from lancamentos where tipo = $1`, [tipo, h]))!
    const cont = await db.q<{ k: string; n: number }>(`select case when status='aberto' and vencimento < $2 then 'vencidos' when status='aberto' then 'abertos' when status='pago' then 'pagos' else 'cancelados' end k, count(*)::int n from lancamentos where tipo=$1 group by 1`, [tipo, h])
    const pessoas = await db.q<{ id: string; nome: string }>(`select id, nome from pessoas where ativo and ${tipo === 'receber' ? 'cliente' : 'fornecedor'} order by nome limit 2000`)
    const categorias = await db.q<{ id: string; nome: string; tipo: string }>(`select id, nome, tipo from categorias_financeiras where ativo order by nome`)
    const centros = await db.q<{ id: string; nome: string }>(`select id, nome from centros_custo where ativo order by nome`)
    const contas = await db.q<{ id: string; nome: string }>(`select id, nome from contas_financeiras where ativo order by (tipo='banco') desc, nome`)
    return { titulos, tot, resumo, cont, pessoas, categorias, centros, contas }
  })
  const n = (k: string) => d.cont.find((c) => c.k === k)?.n ?? 0
  const R = tipo === 'receber'

  return (
    <>
      <Cabecalho titulo={R ? 'Contas a receber' : 'Contas a pagar'}
        descricao={R ? 'Parcelas de vendas faturadas e lançamentos avulsos. Selecione várias para dar baixa de uma vez.' : 'Compras recebidas, comissões, contas fixas e despesas avulsas.'}
        acoes={pode(ctx, 'financeiro', 'criar') && <NovoLancamento tipo={tipo} pessoas={d.pessoas} categorias={d.categorias} centros={d.centros} contas={d.contas} abrir={sp.novo === '1'} />} />
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Indicador rotulo="Em aberto" valor={moeda(d.resumo.aberto)} />
        <Indicador rotulo="Vencido" valor={moeda(d.resumo.vencido)} tom={d.resumo.vencido > 0 ? 'erro' : 'ok'} detalhe={d.resumo.vencido > 0 ? (R ? 'Cobrar clientes' : 'Regularizar pagamentos') : 'Nada vencido'} />
        <Indicador rotulo="Vence hoje" valor={moeda(d.resumo.hoje)} />
        <Indicador rotulo={R ? 'Recebido no mês' : 'Pago no mês'} valor={moeda(d.resumo.mes_pago)} />
      </div>
      <Cartao>
        <div className="grid gap-3 border-b border-line px-4 py-3">
          <div className="-mx-1 overflow-x-auto px-1">
            <AbasUrl padrao="abertos" opcoes={[{ valor: 'abertos', rotulo: 'A vencer', contagem: n('abertos') }, { valor: 'vencidos', rotulo: 'Vencidos', contagem: n('vencidos') }, { valor: 'pagos', rotulo: R ? 'Recebidos' : 'Pagos', contagem: n('pagos') }, { valor: 'cancelados', rotulo: 'Cancelados' }, { valor: 'todos', rotulo: 'Todos' }]} />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="min-w-0 sm:max-w-sm sm:flex-1"><BuscaUrl placeholder="Descrição, pessoa ou categoria" /></div>
            <form className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3 sm:ml-auto">
              <input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="aba" value={aba} />{q && <input type="hidden" name="q" value={q} />}
              <span className="mr-0.5">{aba === 'pagos' ? (R ? 'Recebidos de' : 'Pagos de') : 'Vencimento de'}</span>
              <span className="w-[140px]"><Entrada type="date" name="de" defaultValue={de ?? ''} className="h-8" aria-label="De" /></span> até <span className="w-[140px]"><Entrada type="date" name="ate" defaultValue={ate ?? ''} className="h-8" aria-label="Até" /></span>
              <button className="h-8 rounded-md border border-line-strong px-2.5 text-ink-2 hover:bg-subtle">Aplicar</button>
              {(de || ate) && <a href={`?tipo=${tipo}&aba=${aba}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className="px-1 text-brand hover:underline">limpar</a>}
            </form>
          </div>
        </div>
        {d.titulos.length ? (
          <TabelaTitulos titulos={d.titulos} tipo={tipo} contas={d.contas} categorias={d.categorias} centros={d.centros} hoje={h}
            podeEditar={pode(ctx, 'financeiro', 'editar')} podeExcluir={pode(ctx, 'financeiro', 'excluir')} />
        ) : <Vazio icone={<Wallet size={18} />} titulo="Nenhum lançamento neste filtro" descricao={R ? 'Vendas faturadas geram contas a receber automaticamente.' : 'Compras recebidas e comissões geram contas a pagar automaticamente.'} />}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[13px]"><span className="text-ink-3">Total do filtro</span><span className="num font-semibold">{moeda(d.tot.soma)}</span></div>
        <Paginacao total={d.tot.n} pagina={sp.pagina} base="/financeiro" params={{ tipo, aba: sp.aba, q: sp.q, de: sp.de, ate: sp.ate }} />
      </Cartao>
    </>
  )
}
