import { Truck, Plus } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoLink, Cabecalho, Cartao, Selo, SeloStatus, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BuscaUrl, LinhaLink } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { data, moeda } from '@/lib/formato'

export const metadata = { title: 'Compras' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; aba?: string; pagina?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('compras')
  const aba = sp.aba ?? 'abertas'
  const q = (sp.q ?? '').trim()
  const d = await ler(ctx, async (db) => {
    const w: string[] = [aba === 'abertas' ? "c.status in ('rascunho','enviado')" : aba === 'recebidas' ? "c.status = 'recebido'" : aba === 'canceladas' ? "c.status = 'cancelado'" : 'true']
    const params: unknown[] = []
    if (q) { params.push(`%${q}%`); w.push(`(p.nome ilike $1 or c.numero::text = $2)`); params.push(q) }
    const ws = w.join(' and ')
    const linhas = await db.q<{ id: string; numero: number; fornecedor: string; status: string; data: string; previsao: string | null; total: number; itens: number; demo: boolean }>(
      `select c.id, c.numero, p.nome fornecedor, c.status, c.data, c.previsao, c.total, c.demo, (select count(*)::int from compra_itens i where i.compra_id = c.id) itens
       from compras c join pessoas p on p.id = c.fornecedor_id where ${ws} order by c.data desc, c.numero desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params)
    const total = (await db.um<{ n: number }>(`select count(*)::int n from compras c join pessoas p on p.id = c.fornecedor_id where ${ws}`, params))!.n
    const cont = (await db.um<{ a: number; r: number }>(`select count(*) filter (where status in ('rascunho','enviado'))::int a, count(*) filter (where status='recebido')::int r from compras`))!
    return { linhas, total, cont }
  })
  return (
    <>
      <Cabecalho titulo="Compras" descricao="Ao receber uma compra, o estoque entra, o custo médio é recalculado e as contas a pagar são geradas."
        acoes={pode(ctx, 'compras', 'criar') && <BotaoLink variante="primario" href="/compras/nova"><Plus size={15} /> Nova compra</BotaoLink>} />
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="abertas" opcoes={[{ valor: 'abertas', rotulo: 'Em aberto', contagem: d.cont.a }, { valor: 'recebidas', rotulo: 'Recebidas', contagem: d.cont.r }, { valor: 'canceladas', rotulo: 'Canceladas' }, { valor: 'todas', rotulo: 'Todas' }]} />
          <BuscaUrl placeholder="Fornecedor ou número" />
        </div>
        {d.linhas.length ? (
          <Tabela>
            <thead><tr><Th>Nº</Th><Th>Fornecedor</Th><Th>Data</Th><Th>Previsão</Th><Th direita>Itens</Th><Th direita>Total</Th><Th>Status</Th></tr></thead>
            <tbody>{d.linhas.map((c) => (
              <LinhaLink key={c.id} href={`/compras/${c.id}`}>
                <Td className="num font-medium text-ink">{c.numero}</Td>
                <Td><span className="flex items-center gap-2">{c.fornecedor}{c.demo && <Selo tom="aviso">Demonstração</Selo>}</span></Td>
                <Td>{data(c.data)}</Td><Td>{data(c.previsao)}</Td>
                <Td direita className="num">{c.itens}</Td><Td direita className="num font-medium text-ink">{moeda(c.total)}</Td>
                <Td><SeloStatus status={c.status} /></Td>
              </LinhaLink>))}</tbody>
          </Tabela>
        ) : <Vazio icone={<Truck size={18} />} titulo="Nenhuma compra" descricao="Registre pedidos de compra para controlar o que chega e o que você deve aos fornecedores." />}
        <Paginacao total={d.total} pagina={sp.pagina} base="/compras" params={{ q: sp.q, aba: sp.aba }} />
      </Cartao>
    </>
  )
}
