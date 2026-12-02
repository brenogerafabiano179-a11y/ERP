import Link from 'next/link'
import { Download, PieChart } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { dre, intervalo, inadimplencia, vendasResumo, PERIODOS } from '@/server/relatorios'
import { Cabecalho, Cartao, CartaoTitulo, Indicador, Tabela, Td, Th, Vazio, botaoClasses, cx } from '@/components/ui/base'
import { AbasUrl } from '@/components/ui/cliente'
import { GraficoBarrasH, GraficoReceitaDespesa } from '@/components/graficos'
import { Fragment } from 'react'
import { data, moeda, numero } from '@/lib/formato'

export const metadata = { title: 'Relatórios e BI' }
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const pct = (v: number) => (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
const rotMes = (m: string) => `${MES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string; periodo?: string; regime?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('relatorios')
  const verFin = pode(ctx, 'financeiro')
  const aba = sp.aba ?? (verFin ? 'dre' : 'vendas')
  const { de, ate, periodo } = intervalo(sp.periodo)
  const regime = sp.regime === 'caixa' ? 'caixa' : 'competencia'
  const d = await ler(ctx, async (db) => ({
    dre: aba === 'dre' && verFin ? await dre(db, de, ate, regime) : null,
    vendas: aba === 'vendas' ? await vendasResumo(db, de, ate) : null,
    inad: aba === 'inadimplencia' && verFin ? await inadimplencia(db) : null,
  }))
  const q = (p: Record<string, string>) => '?' + new URLSearchParams({ aba, periodo, regime, ...p }).toString()
  const exportar = `/relatorios/exportar?tipo=${aba}&periodo=${periodo}&regime=${regime}`

  return (
    <>
      <Cabecalho titulo="Relatórios e BI" descricao={`${data(de)} a ${data(ate)}. Números calculados direto dos lançamentos e vendas da empresa.`}
        acoes={(d.dre || d.vendas || d.inad) && <a className={botaoClasses()} href={exportar}><Download size={14} /> Exportar CSV</a>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <AbasUrl padrao={verFin ? 'dre' : 'vendas'} opcoes={[...(verFin ? [{ valor: 'dre', rotulo: 'DRE gerencial' }] : []), { valor: 'vendas', rotulo: 'Vendas' }, ...(verFin ? [{ valor: 'inadimplencia', rotulo: 'Inadimplência' }] : [])]} />
        {aba !== 'inadimplencia' && <div className="flex flex-wrap gap-1 text-[12.5px]">
          {Object.entries(PERIODOS).map(([k, r]) => <Link key={k} href={q({ periodo: k })} className={cx('rounded-md px-2.5 py-1', k === periodo ? 'bg-ink text-white' : 'bg-subtle text-ink-2 hover:bg-muted')}>{r}</Link>)}
        </div>}
      </div>

      {d.dre && (() => {
        const r = d.dre
        const rec = r.grupos[0].total
        const margem = (v: number) => (rec ? pct(v / rec) : '—')
        const Linha = ({ rot, porMes, total, forte }: { rot: string; porMes: Record<string, number>; total: number; forte?: boolean }) => (
          <tr className={forte ? 'bg-subtle/70 font-semibold text-ink' : ''}>
            <Td className={forte ? 'font-semibold text-ink' : ''}>{rot}</Td>
            {r.meses.map((m) => <Td key={m} direita className={cx('num', (porMes[m] ?? 0) < 0 && 'text-bad')}>{moeda(porMes[m] ?? 0)}</Td>)}
            <Td direita className={cx('num font-medium', total < 0 && 'text-bad')}>{moeda(total)}</Td>
          </tr>)
        return (<>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Indicador rotulo="Receita bruta" valor={moeda(rec)} />
            <Indicador rotulo="Lucro bruto" valor={moeda(r.lucroBruto.total)} detalhe={`Margem bruta ${margem(r.lucroBruto.total)}`} />
            <Indicador rotulo="Resultado operacional" valor={moeda(r.operacional.total)} detalhe={`Margem ${margem(r.operacional.total)}`} tom={r.operacional.total < 0 ? 'erro' : 'ok'} />
            <Indicador rotulo="Resultado líquido" valor={moeda(r.liquido.total)} detalhe={`Margem líquida ${margem(r.liquido.total)}`} tom={r.liquido.total < 0 ? 'erro' : 'ok'} />
          </div>
          <Cartao>
            <CartaoTitulo titulo="Demonstrativo de resultado" descricao={regime === 'caixa' ? 'Regime de caixa: o que entrou e saiu de fato, pela data do pagamento.' : 'Regime de competência: títulos não cancelados, pela data de competência.'}
              acoes={<div className="flex gap-1 text-[12.5px]">{(['competencia', 'caixa'] as const).map((x) => <Link key={x} href={q({ regime: x })} className={cx('rounded-md px-2.5 py-1', x === regime ? 'bg-ink text-white' : 'bg-subtle text-ink-2')}>{x === 'caixa' ? 'Caixa' : 'Competência'}</Link>)}</div>} />
            {r.meses.length ? (
              <Tabela>
                <thead><tr><Th>Linha</Th>{r.meses.map((m) => <Th key={m} direita>{rotMes(m)}</Th>)}<Th direita>Total</Th></tr></thead>
                <tbody>
                  {r.grupos.map((g, i) => (<Fragment key={g.chave}>
                    {g.categorias.length > 0 && <Linha key={g.chave} rot={g.rotulo} porMes={g.porMes} total={g.total} forte />}
                    {g.categorias.map((c) => <tr key={g.chave + c.nome}><Td className="pl-8 text-ink-2">{c.nome}</Td>{r.meses.map((m) => <Td key={m} direita className="num text-ink-2">{c.porMes[m] ? moeda(c.porMes[m]) : '—'}</Td>)}<Td direita className="num text-ink-2">{moeda(c.total)}</Td></tr>)}
                    {i === 1 && <Linha key="rl" rot="= Receita líquida" porMes={r.receitaLiquida.porMes} total={r.receitaLiquida.total} forte />}
                    {i === 2 && <Linha key="lb" rot="= Lucro bruto" porMes={r.lucroBruto.porMes} total={r.lucroBruto.total} forte />}
                    {i === 3 && <Linha key="op" rot="= Resultado operacional" porMes={r.operacional.porMes} total={r.operacional.total} forte />}
                  </Fragment>))}
                  <Linha rot="= Resultado líquido" porMes={r.liquido.porMes} total={r.liquido.total} forte />
                </tbody>
              </Tabela>
            ) : <Vazio icone={<PieChart size={18} />} titulo="Sem lançamentos no período" descricao="O DRE é montado a partir das contas a pagar e receber, classificadas por categoria." />}
          </Cartao>
          {r.meses.length > 0 && <p className="mt-2 text-[12px] text-ink-3">Para um DRE fiel, classifique as categorias em Configurações › Financeiro (receita, dedução, custo, despesa). Gerencial: não substitui a contabilidade.</p>}
        </>)
      })()}

      {d.vendas && (() => {
        const v = d.vendas
        const margem = v.totais.total ? (v.totais.total - v.totais.custo) / v.totais.total : null
        return (<>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Indicador rotulo="Faturamento" valor={moeda(v.totais.total)} detalhe={`${numero(v.totais.qtd)} venda(s)`} />
            <Indicador rotulo="Ticket médio" valor={moeda(v.totais.qtd ? v.totais.total / v.totais.qtd : 0)} />
            <Indicador rotulo="Clientes atendidos" valor={numero(v.totais.clientes)} />
            {verFin && <Indicador rotulo="Margem bruta" valor={margem == null ? '—' : pct(margem)} detalhe="Preço − custo médio no faturamento" />}
          </div>
          {v.totais.qtd ? (
            <div className="grid gap-4 xl:grid-cols-2">
              <Cartao><CartaoTitulo titulo="Faturamento por mês" /><div className="px-2 pb-4"><GraficoReceitaDespesa dados={v.porMes.map((m) => ({ mes: rotMes(m.mes), receitas: m.total, despesas: 0 }))} /></div></Cartao>
              <Cartao><CartaoTitulo titulo="Por vendedor" />
                <Tabela><thead><tr><Th>Vendedor</Th><Th direita>Vendas</Th><Th direita>Faturamento</Th><Th direita>Comissão</Th></tr></thead>
                  <tbody>{v.porVendedor.map((x) => <tr key={x.nome}><Td className="font-medium text-ink">{x.nome}</Td><Td direita className="num">{x.qtd}</Td><Td direita className="num">{moeda(x.total)}</Td><Td direita className="num">{moeda(x.comissao)}</Td></tr>)}</tbody></Tabela>
              </Cartao>
              <Cartao><CartaoTitulo titulo="Produtos e serviços mais vendidos" />
                <div className="px-4 pb-2"><GraficoBarrasH dados={v.porProduto.slice(0, 8).map((p) => ({ nome: p.nome, valor: p.total }))} /></div>
                <Tabela><thead><tr><Th>Item</Th><Th direita>Qtd.</Th><Th direita>Faturamento</Th>{verFin && <Th direita>Margem</Th>}</tr></thead>
                  <tbody>{v.porProduto.map((p) => <tr key={p.nome}><Td className="text-ink">{p.nome}</Td><Td direita className="num">{numero(p.qtd)}</Td><Td direita className="num">{moeda(p.total)}</Td>
                    {verFin && <Td direita className="num">{p.total ? pct((p.total - p.custo) / p.total) : '—'}</Td>}</tr>)}</tbody></Tabela>
              </Cartao>
              <Cartao><CartaoTitulo titulo={`Melhores ${ctx.seg.vocabulario.clientes.toLowerCase()}`} />
                <Tabela><thead><tr><Th>{ctx.seg.vocabulario.cliente}</Th><Th direita>Compras</Th><Th direita>Total</Th><Th>Última</Th></tr></thead>
                  <tbody>{v.porCliente.map((c) => <tr key={c.nome}><Td className="text-ink">{c.nome}</Td><Td direita className="num">{c.qtd}</Td><Td direita className="num">{moeda(c.total)}</Td><Td>{data(c.ultima)}</Td></tr>)}</tbody></Tabela>
              </Cartao>
            </div>
          ) : <Cartao><Vazio icone={<PieChart size={18} />} titulo="Nenhuma venda faturada no período" descricao="Os relatórios de vendas consideram pedidos faturados." /></Cartao>}
        </>)
      })()}

      {d.inad && (
        <Cartao>
          <CartaoTitulo titulo="Contas a receber vencidas" descricao={`Total vencido: ${moeda(d.inad.reduce((s, x) => s + x.valor, 0))}`} />
          {d.inad.length ? (
            <Tabela><thead><tr><Th>{ctx.seg.vocabulario.cliente}</Th><Th direita>Títulos</Th><Th direita>Valor</Th><Th>Mais antigo</Th><Th direita>Dias em atraso</Th></tr></thead>
              <tbody>{d.inad.map((x) => <tr key={x.nome}><Td className="font-medium text-ink">{x.nome}</Td><Td direita className="num">{x.titulos}</Td><Td direita className="num font-medium text-bad">{moeda(x.valor)}</Td><Td>{data(x.mais_antigo)}</Td>
                <Td direita className={cx('num', x.dias > 30 && 'font-medium text-bad')}>{x.dias}</Td></tr>)}</tbody></Tabela>
          ) : <Vazio titulo="Nenhum título vencido" descricao="Ótimo: todos os recebimentos estão em dia." />}
        </Cartao>
      )}
    </>
  )
}
