'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, AlertTriangle } from 'lucide-react'
import { AreaTexto, Botao, Campo, Cartao, CartaoTitulo, Entrada, Selecao, cx } from '@/components/ui/base'
import { useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { moeda, numero, documento as fmtDoc } from '@/lib/formato'
import { salvarVenda } from './acoes'

type Produto = { id: string; nome: string; codigo: string | null; preco: number; tipo: string; unidade: string; estoque_atual: number; controla_estoque: boolean }
type Item = { chave: number; produto_id: string | null; descricao: string; quantidade: string; preco_unit: string; desconto: string }
export type DocInicial = {
  id?: string; tipo: 'orcamento' | 'pedido'; pessoa_id?: string | null; vendedor_id?: string | null; data: string; validade?: string | null; desconto?: number
  forma_pagamento?: string | null; parcelas?: number; primeiro_vencimento?: string | null; observacoes?: string | null; origem_tipo?: string | null; origem_id?: string | null
  itens?: { produto_id: string | null; descricao: string; quantidade: number; preco_unit: number; desconto: number }[]
}

const FORMAS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência', 'Crediário']
const A_VISTA = ['Pix', 'Dinheiro', 'Cartão de débito']
let seq = 1

export function EditorVenda({ inicial, clientes, vendedores, produtos, vocCliente, permiteNegativo }: {
  inicial: DocInicial; clientes: { id: string; nome: string; documento: string | null }[]; vendedores: { id: string; nome: string }[]; produtos: Produto[]; vocCliente: string; permiteNegativo: boolean
}) {
  const router = useRouter()
  const [pessoa, setPessoa] = useState<string | null>(inicial.pessoa_id ?? null)
  const [vendedor, setVendedor] = useState(inicial.vendedor_id ?? '')
  const [dataDoc, setData] = useState(inicial.data)
  const [validade, setValidade] = useState(inicial.validade ?? '')
  const [forma, setForma] = useState(inicial.forma_pagamento ?? 'Pix')
  const [parcelas, setParcelas] = useState(String(inicial.parcelas ?? 1))
  const [venc, setVenc] = useState(inicial.primeiro_vencimento ?? inicial.data)
  const [desc, setDesc] = useState(String(inicial.desconto ?? 0))
  const [obs, setObs] = useState(inicial.observacoes ?? '')
  const [itens, setItens] = useState<Item[]>(
    inicial.itens?.length ? inicial.itens.map((i) => ({ chave: seq++, produto_id: i.produto_id, descricao: i.descricao, quantidade: String(i.quantidade), preco_unit: String(i.preco_unit), desconto: String(i.desconto) }))
      : [{ chave: seq++, produto_id: null, descricao: '', quantidade: '1', preco_unit: '0', desconto: '0' }])
  const { executar, pendente, campos } = useAcao(salvarVenda, { aoConcluir: (id) => router.push(`/vendas/${id}`) })

  const pmap = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos])
  const totalItem = (i: Item) => Math.max(0, Number(i.quantidade || 0) * Number(i.preco_unit || 0) - Number(i.desconto || 0))
  const subtotal = itens.reduce((s, i) => s + totalItem(i), 0)
  const total = Math.max(0, subtotal - Number(desc || 0))
  const nParc = Math.max(1, Number(parcelas) || 1)

  function mudar(chave: number, patch: Partial<Item>) { setItens((l) => l.map((i) => (i.chave === chave ? { ...i, ...patch } : i))) }
  function escolherProduto(chave: number, id: string | null) {
    const p = id ? pmap.get(id) : undefined
    mudar(chave, { produto_id: id, descricao: p?.nome ?? '', preco_unit: p ? String(p.preco) : '0' })
  }

  function salvar() {
    executar({
      id: inicial.id ?? '', tipo: inicial.tipo, pessoa_id: pessoa ?? '', vendedor_id: vendedor, data: dataDoc, validade, desconto: desc, forma_pagamento: forma,
      parcelas: nParc, primeiro_vencimento: venc, observacoes: obs, origem_tipo: inicial.origem_tipo ?? '', origem_id: inicial.origem_id ?? '',
      itens: itens.filter((i) => i.descricao.trim()).map((i) => ({ produto_id: i.produto_id ?? '', descricao: i.descricao, quantidade: i.quantidade, preco_unit: i.preco_unit, desconto: i.desconto || '0' })),
    })
  }

  const opcoesProd = produtos.map((p) => ({ valor: p.id, rotulo: p.nome, detalhe: `${moeda(p.preco)}${p.tipo === 'produto' && p.controla_estoque ? ` · estoque ${numero(p.estoque_atual)} ${p.unidade}` : p.tipo === 'servico' ? ' · serviço' : ''}${p.codigo ? ` · cód. ${p.codigo}` : ''}` }))

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <div className="grid min-w-0 content-start gap-4">
        <Cartao className="grid gap-4 p-4 sm:grid-cols-2">
          <Campo rotulo={vocCliente} obrigatorio erro={campos.pessoa_id}>
            <Combobox opcoes={clientes.map((c) => ({ valor: c.id, rotulo: c.nome, detalhe: fmtDoc(c.documento) || undefined }))} valor={pessoa} aoMudar={(v) => setPessoa(v)}
              placeholder={`Buscar ${vocCliente.toLowerCase()}…`} invalido={!!campos.pessoa_id} autoFocus={!inicial.id}
              rodape={<a href="/cadastros/clientes" target="_blank" className="block rounded-md px-2 py-1.5 text-[12.5px] text-brand hover:bg-subtle">+ Cadastrar novo (abre em outra aba)</a>} />
          </Campo>
          <Campo rotulo="Vendedor" ajuda="A comissão é calculada pelo percentual do colaborador">
            <Selecao value={vendedor} onChange={(e) => setVendedor(e.target.value)}><option value="">Sem vendedor</option>{vendedores.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}</Selecao>
          </Campo>
          <Campo rotulo="Data" erro={campos.data}><Entrada type="date" value={dataDoc} onChange={(e) => setData(e.target.value)} /></Campo>
          {inicial.tipo === 'orcamento' && <Campo rotulo="Válido até"><Entrada type="date" value={validade} onChange={(e) => setValidade(e.target.value)} /></Campo>}
        </Cartao>

        <Cartao>
          <CartaoTitulo titulo="Itens" descricao="Produtos baixam o estoque ao faturar; serviços não." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead><tr className="border-b border-line bg-subtle/60 text-[11.5px] uppercase tracking-[0.04em] text-ink-3">
                <th className="px-3 py-2 text-left font-medium">Produto ou serviço</th><th className="w-24 px-2 py-2 text-right font-medium">Qtd.</th>
                <th className="w-32 px-2 py-2 text-right font-medium">Preço un.</th><th className="w-28 px-2 py-2 text-right font-medium">Desconto</th>
                <th className="w-32 px-3 py-2 text-right font-medium">Total</th><th className="w-10" /></tr></thead>
              <tbody>
                {itens.map((i) => {
                  const p = i.produto_id ? pmap.get(i.produto_id) : undefined
                  const falta = p && p.tipo === 'produto' && p.controla_estoque && !permiteNegativo && Number(i.quantidade) > p.estoque_atual
                  return (
                    <tr key={i.chave} className="border-b border-line align-top">
                      <td className="px-3 py-2">
                        <Combobox opcoes={opcoesProd} valor={i.produto_id} aoMudar={(v) => escolherProduto(i.chave, v)} placeholder="Buscar no catálogo…" />
                        <Entrada value={i.descricao} onChange={(e) => mudar(i.chave, { descricao: e.target.value })} placeholder="Descrição (ou item avulso)" className="mt-1.5 h-7 text-[12.5px]" />
                        {falta && <p className="mt-1 flex items-center gap-1 text-[12px] text-warn"><AlertTriangle size={12} /> Estoque disponível: {numero(p!.estoque_atual)} {p!.unidade}</p>}
                      </td>
                      <td className="px-2 py-2"><Entrada type="number" min="0" step="0.001" value={i.quantidade} onChange={(e) => mudar(i.chave, { quantidade: e.target.value })} className="text-right" /></td>
                      <td className="px-2 py-2"><Entrada type="number" min="0" step="0.01" value={i.preco_unit} onChange={(e) => mudar(i.chave, { preco_unit: e.target.value })} className="text-right" /></td>
                      <td className="px-2 py-2"><Entrada type="number" min="0" step="0.01" value={i.desconto} onChange={(e) => mudar(i.chave, { desconto: e.target.value })} className="text-right" /></td>
                      <td className="num px-3 py-3 text-right font-medium text-ink">{moeda(totalItem(i))}</td>
                      <td className="py-2 pr-2"><button type="button" onClick={() => setItens((l) => l.length > 1 ? l.filter((x) => x.chave !== i.chave) : l)} className="rounded-md p-1.5 text-ink-4 hover:bg-bad-bg hover:text-bad" aria-label="Remover item"><Trash2 size={14} /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5">
            <Botao tamanho="sm" variante="fantasma" onClick={() => setItens((l) => [...l, { chave: seq++, produto_id: null, descricao: '', quantidade: '1', preco_unit: '0', desconto: '0' }])}><Plus size={14} /> Adicionar item</Botao>
            {campos.itens && <span className="text-[12px] text-bad">{campos.itens}</span>}
            {Object.keys(campos).some((k) => k.startsWith('itens.')) && <span className="text-[12px] text-bad">Confira os itens: {Object.entries(campos).find(([k]) => k.startsWith('itens.'))?.[1]}</span>}
          </div>
        </Cartao>

        <Cartao className="p-4"><Campo rotulo="Observações (aparece no documento)"><AreaTexto value={obs} onChange={(e) => setObs(e.target.value)} /></Campo></Cartao>
      </div>

      <div className="grid content-start gap-4 xl:sticky xl:top-6 xl:self-start">
        <Cartao>
          <CartaoTitulo titulo="Pagamento" />
          <div className="grid gap-3 p-4">
            <Campo rotulo="Forma"><Selecao value={forma} onChange={(e) => { setForma(e.target.value); if (A_VISTA.includes(e.target.value)) setParcelas('1') }}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</Selecao></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Parcelas" erro={campos.parcelas}><Entrada type="number" min="1" max="60" value={parcelas} disabled={A_VISTA.includes(forma)} onChange={(e) => setParcelas(e.target.value)} /></Campo>
              <Campo rotulo="1º vencimento"><Entrada type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></Campo>
            </div>
            {A_VISTA.includes(forma) && <p className="text-[12px] text-ink-3">À vista: ao faturar, a conta a receber já nasce paga no caixa.</p>}
          </div>
        </Cartao>
        <Cartao className="p-4">
          <dl className="grid gap-2 text-[13px]">
            <div className="flex justify-between"><dt className="text-ink-3">Subtotal</dt><dd className="num">{moeda(subtotal)}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-ink-3">Desconto geral (R$)</dt><dd><Entrada type="number" min="0" step="0.01" value={desc} onChange={(e) => setDesc(e.target.value)} className="h-7 w-28 text-right" /></dd></div>
            <div className="mt-1 flex justify-between border-t border-line pt-3 text-[16px] font-semibold"><dt>Total</dt><dd className="num">{moeda(total)}</dd></div>
            {nParc > 1 && <p className="text-right text-[12.5px] text-ink-3">{nParc}× de {moeda(total / nParc)}</p>}
          </dl>
          <Botao variante="primario" tamanho="lg" className="mt-4 w-full" carregando={pendente} onClick={salvar}>
            {inicial.id ? 'Salvar alterações' : inicial.tipo === 'orcamento' ? 'Criar orçamento' : 'Criar pedido'}
          </Botao>
          {Object.keys(campos).length > 0 && <p className={cx('mt-2 text-[12px] text-bad')}>Confira os campos destacados.</p>}
        </Cartao>
      </div>
    </div>
  )
}
