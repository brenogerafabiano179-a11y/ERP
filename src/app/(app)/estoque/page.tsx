import Link from 'next/link'
import { Package } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Indicador, Selo, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BuscaUrl } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { dataHora, moeda, numero } from '@/lib/formato'
import { NovoMovimento } from './movimento'

export const metadata = { title: 'Estoque' }

const ORIGEM: Record<string, string> = { venda: 'Venda', compra: 'Compra', os: 'Ordem de serviço', manual: 'Manual', ajuste: 'Ajuste', cancelamento: 'Cancelamento' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; aba?: string; pagina?: string; produto?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('estoque')
  const aba = sp.aba ?? 'saldos'
  const q = (sp.q ?? '').trim()
  const verCusto = pode(ctx, 'financeiro') || pode(ctx, 'estoque', 'editar')
  const d = await ler(ctx, async (db) => {
    const resumo = (await db.um<{ itens: number; valor: number; baixo: number; zerado: number }>(
      `select count(*)::int itens, coalesce(sum(greatest(estoque_atual,0) * custo),0) valor,
              count(*) filter (where estoque_minimo > 0 and estoque_atual <= estoque_minimo and estoque_atual > 0)::int baixo,
              count(*) filter (where estoque_atual <= 0)::int zerado
       from produtos where ativo and tipo = 'produto' and controla_estoque`))!
    const produtos = await db.q<{ id: string; nome: string; estoque_atual: number; unidade: string; custo: number }>(
      `select id, nome, estoque_atual, unidade, custo from produtos where ativo and tipo = 'produto' and controla_estoque order by nome`)
    const params: unknown[] = []
    let linhas: unknown[] = []; let total = 0
    if (aba === 'movimentos') {
      const w: string[] = ['true']
      if (q) { params.push(`%${q}%`); w.push(`(p.nome ilike $${params.length} or m.observacao ilike $${params.length})`) }
      if (sp.produto) { params.push(sp.produto); w.push(`m.produto_id = $${params.length}::uuid`) }
      linhas = await db.q(`select m.*, p.nome produto, p.unidade, u.nome usuario from estoque_movimentos m join produtos p on p.id = m.produto_id left join usuarios u on u.id = m.usuario_id
        where ${w.join(' and ')} order by m.criado_em desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params)
      total = (await db.um<{ n: number }>(`select count(*)::int n from estoque_movimentos m join produtos p on p.id = m.produto_id where ${w.join(' and ')}`, params))!.n
    } else {
      const w = [`ativo and tipo = 'produto' and controla_estoque`]
      if (aba === 'baixo') w.push('estoque_minimo > 0 and estoque_atual <= estoque_minimo')
      if (q) { params.push(`%${q}%`); w.push('(nome ilike $1 or codigo ilike $1 or categoria ilike $1)') }
      linhas = await db.q(`select id, nome, codigo, categoria, unidade, estoque_atual, estoque_minimo, custo, preco, demo,
          (select max(criado_em) from estoque_movimentos m where m.produto_id = produtos.id) ultimo
        from produtos where ${w.join(' and ')} order by (estoque_minimo > 0 and estoque_atual <= estoque_minimo) desc, nome limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params)
      total = (await db.um<{ n: number }>(`select count(*)::int n from produtos where ${w.join(' and ')}`, params))!.n
    }
    return { resumo, produtos, linhas, total }
  })
  const podeMov = pode(ctx, 'estoque', 'editar')
  type Saldo = { id: string; nome: string; codigo: string | null; categoria: string | null; unidade: string; estoque_atual: number; estoque_minimo: number; custo: number; preco: number; demo: boolean; ultimo: string | null }
  type Mov = { id: string; produto: string; unidade: string; tipo: string; quantidade: number; saldo_apos: number; custo_unit: number | null; origem_tipo: string | null; origem_id: string | null; observacao: string | null; usuario: string | null; criado_em: string }

  return (
    <>
      <Cabecalho titulo="Estoque" descricao="Saldos atualizados automaticamente por vendas, compras recebidas e ordens de serviço. Ajustes manuais ficam registrados com motivo e autor."
        acoes={podeMov && <NovoMovimento produtos={d.produtos} verCusto={verCusto} />} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Itens controlados" valor={numero(d.resumo.itens)} />
        {verCusto && <Indicador rotulo="Valor em estoque (custo)" valor={moeda(d.resumo.valor)} detalhe="Saldo × custo médio" />}
        <Indicador rotulo="Abaixo do mínimo" valor={numero(d.resumo.baixo)} tom={d.resumo.baixo ? 'erro' : 'neutro'} />
        <Indicador rotulo="Zerados ou negativos" valor={numero(d.resumo.zerado)} tom={d.resumo.zerado ? 'erro' : 'neutro'} />
      </div>
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="saldos" opcoes={[{ valor: 'saldos', rotulo: 'Saldos' }, { valor: 'baixo', rotulo: 'Repor', contagem: d.resumo.baixo }, { valor: 'movimentos', rotulo: 'Movimentações' }]} />
          <BuscaUrl placeholder={aba === 'movimentos' ? 'Produto ou observação' : 'Nome, código ou categoria'} />
        </div>
        {!d.linhas.length ? <Vazio icone={<Package size={18} />} titulo="Nada por aqui" descricao={aba === 'movimentos' ? 'As movimentações aparecem quando você vende, compra ou ajusta.' : 'Cadastre produtos com controle de estoque em Produtos e serviços.'} />
          : aba === 'movimentos' ? (
            <Tabela>
              <thead><tr><Th>Data</Th><Th>Produto</Th><Th>Tipo</Th><Th direita>Qtd.</Th><Th direita>Saldo após</Th><Th>Origem</Th><Th>Por</Th></tr></thead>
              <tbody>{(d.linhas as Mov[]).map((m) => (
                <tr key={m.id}>
                  <Td className="whitespace-nowrap">{dataHora(m.criado_em)}</Td>
                  <Td><span className="font-medium text-ink">{m.produto}</span>{m.observacao && <span className="block text-[12px] text-ink-3">{m.observacao}</span>}</Td>
                  <Td><Selo tom={m.tipo === 'entrada' ? 'ok' : m.tipo === 'saida' ? 'erro' : 'info'}>{m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'saida' ? 'Saída' : 'Ajuste'}</Selo></Td>
                  <Td direita className="num">{m.tipo === 'saida' ? '−' : m.tipo === 'entrada' ? '+' : '='}{numero(m.quantidade)}</Td>
                  <Td direita className="num">{numero(m.saldo_apos)} {m.unidade}</Td>
                  <Td>{m.origem_tipo === 'venda' && m.origem_id ? <Link className="hover:underline" href={`/vendas/${m.origem_id}`}>Venda</Link>
                    : m.origem_tipo === 'compra' && m.origem_id ? <Link className="hover:underline" href={`/compras/${m.origem_id}`}>Compra</Link>
                    : ORIGEM[m.origem_tipo ?? ''] ?? m.origem_tipo ?? '—'}</Td>
                  <Td>{m.usuario ?? '—'}</Td>
                </tr>))}</tbody>
            </Tabela>
          ) : (
            <Tabela>
              <thead><tr><Th>Produto</Th><Th direita>Saldo</Th><Th direita>Mínimo</Th>{verCusto && <Th direita>Custo médio</Th>}{verCusto && <Th direita>Valor</Th>}<Th>Última mov.</Th><Th className="w-28" /></tr></thead>
              <tbody>{(d.linhas as Saldo[]).map((p) => {
                const baixo = p.estoque_minimo > 0 && p.estoque_atual <= p.estoque_minimo
                return (
                  <tr key={p.id} className="group hover:bg-subtle/50">
                    <Td><span className="flex items-center gap-2"><span className="font-medium text-ink">{p.nome}</span>{baixo && <Selo tom="erro">Repor</Selo>}{p.demo && <Selo tom="aviso">Demonstração</Selo>}</span>
                      <span className="text-[12px] text-ink-3">{[p.codigo && `Cód. ${p.codigo}`, p.categoria].filter(Boolean).join(' · ')}</span></Td>
                    <Td direita className={`num font-medium ${p.estoque_atual <= 0 ? 'text-bad' : 'text-ink'}`}>{numero(p.estoque_atual)} {p.unidade}</Td>
                    <Td direita className="num">{p.estoque_minimo ? numero(p.estoque_minimo) : '—'}</Td>
                    {verCusto && <Td direita className="num">{moeda(p.custo)}</Td>}
                    {verCusto && <Td direita className="num">{moeda(Math.max(0, p.estoque_atual) * p.custo)}</Td>}
                    <Td>{p.ultimo ? <Link className="hover:underline" href={`/estoque?aba=movimentos&produto=${p.id}`}>{dataHora(p.ultimo)}</Link> : '—'}</Td>
                    <Td direita>{podeMov && <span className="opacity-60 group-hover:opacity-100"><NovoMovimento produtos={d.produtos} verCusto={verCusto} inicial={p.id} /></span>}</Td>
                  </tr>)
              })}</tbody>
            </Tabela>
          )}
        <Paginacao total={d.total} pagina={sp.pagina} base="/estoque" params={{ q: sp.q, aba: sp.aba, produto: sp.produto }} />
      </Cartao>
    </>
  )
}
