import { Tag } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Selo, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BotaoConfirmar, BuscaUrl } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { moeda, numero } from '@/lib/formato'
import { FormProduto, type ProdutoForm } from '../form-produto'
import { alternarAtivoProduto, excluirProduto } from '../acoes'

export const metadata = { title: 'Produtos e serviços' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; aba?: string; pagina?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('cadastros')
  const aba = sp.aba ?? 'todos'
  const q = (sp.q ?? '').trim()
  // Custos e margens só para quem vê financeiro ou administra cadastros
  const verCusto = pode(ctx, 'financeiro') || pode(ctx, 'cadastros', 'administrar') || pode(ctx, 'estoque', 'editar')
  const { linhas, total, cont, categorias } = await ler(ctx, async (db) => {
    const where = ['ativo']
    if (aba === 'produto' || aba === 'servico') where.push(`tipo = '${aba}'`)
    if (aba === 'inativos') where[0] = 'not ativo'
    const params: unknown[] = []
    if (q) { params.push(`%${q}%`); where.push('(nome ilike $1 or codigo ilike $1 or categoria ilike $1 or codigo_barras ilike $1)') }
    const w = where.join(' and ')
    const linhas = await db.q<ProdutoForm & { id: string; estoque_atual: number; ativo: boolean; demo: boolean }>(
      `select * from produtos where ${w} order by nome limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params)
    const total = (await db.um<{ n: number }>(`select count(*)::int n from produtos where ${w}`, params))!.n
    const cont = (await db.um<{ p: number; s: number; i: number }>(`select count(*) filter (where tipo='produto' and ativo)::int p, count(*) filter (where tipo='servico' and ativo)::int s, count(*) filter (where not ativo)::int i from produtos`))!
    const categorias = (await db.q<{ categoria: string }>(`select distinct categoria from produtos where categoria is not null order by 1`)).map((c) => c.categoria)
    return { linhas, total, cont, categorias }
  })
  const camposSeg = ctx.seg.campos.produto ?? []
  const podeEditar = pode(ctx, 'cadastros', 'editar')
  const podeExcluir = pode(ctx, 'cadastros', 'excluir')

  return (
    <>
      <Cabecalho titulo="Produtos e serviços" descricao="Catálogo usado em orçamentos, pedidos, ordens de serviço, compras e estoque."
        acoes={pode(ctx, 'cadastros', 'criar') && <FormProduto camposSeg={camposSeg} categorias={categorias} verCusto={verCusto} />} />
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="todos" opcoes={[{ valor: 'todos', rotulo: 'Todos' }, { valor: 'produto', rotulo: 'Produtos', contagem: cont.p }, { valor: 'servico', rotulo: 'Serviços', contagem: cont.s }, { valor: 'inativos', rotulo: 'Inativos', contagem: cont.i }]} />
          <BuscaUrl placeholder="Nome, código ou categoria" />
        </div>
        {linhas.length ? (
          <Tabela>
            <thead><tr><Th>Item</Th><Th>Categoria</Th><Th direita>Preço</Th>{verCusto && <Th direita>Margem</Th>}<Th direita>Estoque</Th><Th className="w-24" /></tr></thead>
            <tbody>
              {linhas.map((p) => {
                const margem = p.preco! > 0 ? ((p.preco! - p.custo!) / p.preco!) * 100 : null
                const baixo = p.tipo === 'produto' && p.controla_estoque && p.estoque_atual <= (p.estoque_minimo ?? 0) && (p.estoque_minimo ?? 0) > 0
                return (
                  <tr key={p.id} className="group hover:bg-subtle/50">
                    <Td>
                      <span className="flex items-center gap-2">
                        <span className="font-medium text-ink">{p.nome}</span>
                        <Selo tom={p.tipo === 'servico' ? 'info' : 'neutro'}>{p.tipo === 'servico' ? 'Serviço' : 'Produto'}</Selo>
                        {p.demo && <Selo tom="aviso">Demonstração</Selo>}
                      </span>
                      {p.codigo && <span className="text-[12px] text-ink-3">Cód. {p.codigo}</span>}
                    </Td>
                    <Td>{p.categoria ?? '—'}</Td>
                    <Td direita className="font-medium text-ink">{moeda(p.preco)}</Td>
                    {verCusto && <Td direita className={margem != null && margem < 0 ? 'text-bad' : ''}>{margem == null ? '—' : `${margem.toFixed(1)}%`}</Td>}
                    <Td direita className={baixo ? 'font-medium text-bad' : ''}>{p.tipo === 'servico' || !p.controla_estoque ? '—' : `${numero(p.estoque_atual)} ${p.unidade}`}</Td>
                    <Td direita>
                      {podeEditar && (
                        <span className="inline-flex items-center gap-1 opacity-60 group-hover:opacity-100">
                          <FormProduto produto={p} camposSeg={camposSeg} categorias={categorias} verCusto={verCusto} />
                          <BotaoConfirmar acao={alternarAtivoProduto} entrada={{ id: p.id }} variante="fantasma" titulo={p.ativo ? 'Desativar item' : 'Reativar item'}
                            mensagem={p.ativo ? 'O item deixa de aparecer em vendas e compras. O histórico continua.' : 'O item volta a aparecer nas seleções.'} rotulo={p.ativo ? 'Desativar' : 'Reativar'} />
                          {podeExcluir && <BotaoConfirmar acao={excluirProduto} entrada={{ id: p.id }} variante="fantasma" perigo titulo="Excluir item?"
                            mensagem="Só é possível excluir itens que nunca foram usados em vendas, compras, OS ou estoque. Se já foi usado, desative." rotulo="Excluir" />}
                        </span>
                      )}
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </Tabela>
        ) : <Vazio icone={<Tag size={18} />} titulo={q ? 'Nada encontrado' : 'Catálogo vazio'} descricao={q ? 'Tente outro termo.' : 'Cadastre produtos e serviços para vender, comprar e controlar estoque.'} />}
        <Paginacao total={total} pagina={sp.pagina} base="/cadastros/produtos" params={{ q: sp.q, aba: sp.aba }} />
      </Cartao>
    </>
  )
}
