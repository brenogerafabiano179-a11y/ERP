'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { AreaTexto, Botao, Campo, Cartao, CartaoTitulo, Entrada } from '@/components/ui/base'
import { useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { moeda, numero } from '@/lib/formato'
import { salvarCompraAcao } from './acoes'

type Produto = { id: string; nome: string; custo: number; unidade: string; estoque_atual: number }
type Item = { chave: number; produto_id: string | null; quantidade: string; custo_unit: string }
export type CompraInicial = { id?: string; fornecedor_id?: string | null; data: string; previsao?: string | null; parcelas?: number; primeiro_vencimento?: string | null; observacoes?: string | null
  itens?: { produto_id: string; quantidade: number; custo_unit: number }[] }
let seq = 1

export function EditorCompra({ inicial, fornecedores, produtos }: { inicial: CompraInicial; fornecedores: { id: string; nome: string; documento: string | null }[]; produtos: Produto[] }) {
  const router = useRouter()
  const [forn, setForn] = useState<string | null>(inicial.fornecedor_id ?? null)
  const [dataDoc, setData] = useState(inicial.data)
  const [prev, setPrev] = useState(inicial.previsao ?? '')
  const [parc, setParc] = useState(String(inicial.parcelas ?? 1))
  const [venc, setVenc] = useState(inicial.primeiro_vencimento ?? '')
  const [obs, setObs] = useState(inicial.observacoes ?? '')
  const [itens, setItens] = useState<Item[]>(inicial.itens?.length ? inicial.itens.map((i) => ({ chave: seq++, produto_id: i.produto_id, quantidade: String(i.quantidade), custo_unit: String(i.custo_unit) }))
    : [{ chave: seq++, produto_id: null, quantidade: '1', custo_unit: '0' }])
  const pmap = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos])
  const { executar, pendente, campos } = useAcao(salvarCompraAcao, { aoConcluir: (id) => router.push(`/compras/${id}`) })
  const total = itens.reduce((s, i) => s + Number(i.quantidade || 0) * Number(i.custo_unit || 0), 0)
  const mudar = (k: number, p: Partial<Item>) => setItens((l) => l.map((i) => (i.chave === k ? { ...i, ...p } : i)))

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="grid min-w-0 content-start gap-4">
        <Cartao className="p-5">
          <div className="grid gap-4 sm:grid-cols-[1fr_160px_160px]">
            <Campo rotulo="Fornecedor" obrigatorio erro={campos.fornecedor_id}>
              <Combobox opcoes={fornecedores.map((f) => ({ valor: f.id, rotulo: f.nome, detalhe: f.documento ?? undefined }))} valor={forn} aoMudar={setForn} placeholder="Buscar fornecedor" />
            </Campo>
            <Campo rotulo="Data" obrigatorio><Entrada type="date" value={dataDoc} onChange={(e) => setData(e.target.value)} /></Campo>
            <Campo rotulo="Previsão de entrega"><Entrada type="date" value={prev} onChange={(e) => setPrev(e.target.value)} /></Campo>
          </div>
          {!fornecedores.length && <p className="mt-2 text-[12px] text-ink-3">Nenhum fornecedor cadastrado. Cadastre em Fornecedores.</p>}
        </Cartao>
        <Cartao>
          <CartaoTitulo titulo="Itens" descricao="Só produtos com estoque entram em compras. O custo informado atualiza o custo médio no recebimento." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px]">
              <thead className="text-left text-[12px] text-ink-3"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">Produto</th><th className="w-28 px-2 py-2 font-medium">Qtd.</th><th className="w-36 px-2 py-2 font-medium">Custo unit.</th><th className="w-32 px-2 py-2 text-right font-medium">Total</th><th className="w-10" /></tr></thead>
              <tbody>{itens.map((i) => {
                const p = i.produto_id ? pmap.get(i.produto_id) : undefined
                return (
                  <tr key={i.chave} className="border-b border-line align-top">
                    <td className="px-4 py-2"><Combobox opcoes={produtos.map((x) => ({ valor: x.id, rotulo: x.nome, detalhe: `Saldo ${numero(x.estoque_atual)} ${x.unidade} · último custo ${moeda(x.custo)}` }))} valor={i.produto_id}
                      aoMudar={(id) => mudar(i.chave, { produto_id: id, custo_unit: id ? String(pmap.get(id)?.custo ?? 0) : '0' })} placeholder="Buscar produto" />
                      {p && <span className="mt-1 block text-[11.5px] text-ink-3">Saldo atual {numero(p.estoque_atual)} {p.unidade}</span>}</td>
                    <td className="px-2 py-2"><Entrada type="number" min="0" step="0.001" value={i.quantidade} onChange={(e) => mudar(i.chave, { quantidade: e.target.value })} /></td>
                    <td className="px-2 py-2"><Entrada type="number" min="0" step="0.01" value={i.custo_unit} onChange={(e) => mudar(i.chave, { custo_unit: e.target.value })} /></td>
                    <td className="num px-2 py-3.5 text-right font-medium text-ink">{moeda(Number(i.quantidade || 0) * Number(i.custo_unit || 0))}</td>
                    <td className="py-2 pr-2"><button type="button" aria-label="Remover item" disabled={itens.length === 1} onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))} className="grid size-8 place-items-center rounded-md text-ink-4 hover:bg-bad-bg hover:text-bad disabled:opacity-30"><Trash2 size={14} /></button></td>
                  </tr>)
              })}</tbody>
            </table>
          </div>
          <div className="p-3"><Botao tamanho="sm" variante="fantasma" onClick={() => setItens((l) => [...l, { chave: seq++, produto_id: null, quantidade: '1', custo_unit: '0' }])}><Plus size={14} /> Adicionar item</Botao></div>
          {campos.itens && <p className="px-4 pb-3 text-[12px] text-bad">{campos.itens}</p>}
        </Cartao>
        <Cartao className="p-5"><Campo rotulo="Observações"><AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Condições, frete, nº da nota do fornecedor…" /></Campo></Cartao>
      </div>
      <Cartao className="sticky top-4 grid content-start gap-4 self-start p-5">
        <div><span className="text-[12px] text-ink-3">Total da compra</span><p className="num text-[26px] font-semibold tracking-tight text-ink">{moeda(total)}</p></div>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Parcelas"><Entrada type="number" min="1" max="24" value={parc} onChange={(e) => setParc(e.target.value)} /></Campo>
          <Campo rotulo="1º vencimento"><Entrada type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></Campo>
        </div>
        <p className="text-[12px] text-ink-3">As contas a pagar são criadas quando a compra for <b>recebida</b>, junto com a entrada no estoque.</p>
        <Botao variante="primario" carregando={pendente} onClick={() => executar({ id: inicial.id ?? '', fornecedor_id: forn ?? '', data: dataDoc, previsao: prev, parcelas: parc, primeiro_vencimento: venc, observacoes: obs,
          itens: itens.filter((i) => i.produto_id).map((i) => ({ produto_id: i.produto_id!, quantidade: i.quantidade, custo_unit: i.custo_unit })) })}>Salvar compra</Botao>
      </Cartao>
    </div>
  )
}
