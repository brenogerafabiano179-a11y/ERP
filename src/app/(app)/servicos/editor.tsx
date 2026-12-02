'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { AreaTexto, Botao, Campo, Cartao, CartaoTitulo, Entrada, Selecao } from '@/components/ui/base'
import { useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { moeda, numero } from '@/lib/formato'
import type { CampoPersonalizado, Vocabulario } from '@/lib/segmentos'
import { salvarOSAcao } from './acoes'

type Produto = { id: string; nome: string; preco: number; tipo: string; unidade: string; estoque_atual: number; controla_estoque: boolean }
type Item = { chave: number; produto_id: string | null; descricao: string; quantidade: string; preco_unit: string }
export type OSInicial = { id?: string; pessoa_id?: string | null; responsavel_id?: string | null; objeto?: string; problema?: string | null; diagnostico?: string | null
  prioridade?: string; agendada_para?: string | null; previsao?: string | null; campos?: Record<string, string>
  itens?: { produto_id: string | null; descricao: string; quantidade: number; preco_unit: number }[] }
let seq = 1

function paraLocal(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function EditorOS({ inicial, clientes, colaboradores, produtos, voc, camposSeg }: {
  inicial: OSInicial; clientes: { id: string; nome: string; documento: string | null }[]; colaboradores: { id: string; nome: string }[]; produtos: Produto[]; voc: Vocabulario; camposSeg: CampoPersonalizado[]
}) {
  const router = useRouter()
  const [pessoa, setPessoa] = useState<string | null>(inicial.pessoa_id ?? null)
  const [f, setF] = useState({ responsavel_id: inicial.responsavel_id ?? '', objeto: inicial.objeto ?? '', problema: inicial.problema ?? '', diagnostico: inicial.diagnostico ?? '',
    prioridade: inicial.prioridade ?? 'normal', agendada_para: paraLocal(inicial.agendada_para), previsao: inicial.previsao ?? '' })
  const [campos, setCampos] = useState<Record<string, string>>(inicial.campos ?? {})
  const [itens, setItens] = useState<Item[]>((inicial.itens ?? []).map((i) => ({ chave: seq++, produto_id: i.produto_id, descricao: i.descricao, quantidade: String(i.quantidade), preco_unit: String(i.preco_unit) })))
  const pmap = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos])
  const { executar, pendente, campos: erros } = useAcao(salvarOSAcao, { aoConcluir: (id) => router.push(`/servicos/${id}`) })
  const total = itens.reduce((s, i) => s + Number(i.quantidade || 0) * Number(i.preco_unit || 0), 0)
  const mudar = (k: number, p: Partial<Item>) => setItens((l) => l.map((i) => (i.chave === k ? { ...i, ...p } : i)))
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="grid min-w-0 content-start gap-4">
        <Cartao className="grid gap-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo={voc.cliente} obrigatorio erro={erros.pessoa_id}>
              <Combobox opcoes={clientes.map((c) => ({ valor: c.id, rotulo: c.nome, detalhe: c.documento ?? undefined }))} valor={pessoa} aoMudar={setPessoa} placeholder={`Buscar ${voc.cliente.toLowerCase()}`} />
            </Campo>
            <Campo rotulo={voc.objeto} obrigatorio erro={erros.objeto}><Entrada value={f.objeto} onChange={set('objeto')} placeholder={voc.objeto === 'Veículo' ? 'Gol 2015 prata' : voc.objeto === 'Procedimento' ? 'Limpeza + avaliação' : ''} /></Campo>
          </div>
          <Campo rotulo="Solicitação / problema relatado"><AreaTexto value={f.problema} onChange={set('problema')} /></Campo>
          <Campo rotulo="Diagnóstico / observações técnicas"><AreaTexto value={f.diagnostico} onChange={set('diagnostico')} /></Campo>
          {camposSeg.length > 0 && <div className="grid gap-3 sm:grid-cols-3">
            {camposSeg.map((c) => (
              <Campo key={c.chave} rotulo={c.rotulo}>{c.tipo === 'opcao'
                ? <Selecao value={campos[c.chave] ?? ''} onChange={(e) => setCampos((x) => ({ ...x, [c.chave]: e.target.value }))}><option value="">—</option>{c.opcoes?.map((o) => <option key={o}>{o}</option>)}</Selecao>
                : <Entrada type={c.tipo === 'numero' ? 'number' : c.tipo === 'data' ? 'date' : 'text'} value={campos[c.chave] ?? ''} onChange={(e) => setCampos((x) => ({ ...x, [c.chave]: e.target.value }))} />}</Campo>))}
          </div>}
        </Cartao>
        <Cartao>
          <CartaoTitulo titulo="Serviços e peças" descricao="Peças com controle de estoque só saem do estoque quando a ordem for faturada." />
          {itens.length > 0 && <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead className="text-left text-[12px] text-ink-3"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">Item</th><th className="w-24 px-2 py-2 font-medium">Qtd.</th><th className="w-32 px-2 py-2 font-medium">Preço</th><th className="w-28 px-2 py-2 text-right font-medium">Total</th><th className="w-10" /></tr></thead>
              <tbody>{itens.map((i) => {
                const p = i.produto_id ? pmap.get(i.produto_id) : undefined
                return (
                  <tr key={i.chave} className="border-b border-line align-top">
                    <td className="grid gap-1.5 px-4 py-2">
                      <Combobox opcoes={produtos.map((x) => ({ valor: x.id, rotulo: x.nome, detalhe: x.tipo === 'servico' ? `Serviço · ${moeda(x.preco)}` : `${moeda(x.preco)} · saldo ${numero(x.estoque_atual)} ${x.unidade}` }))} valor={i.produto_id}
                        aoMudar={(id) => { const x = id ? pmap.get(id) : undefined; mudar(i.chave, { produto_id: id, descricao: x?.nome ?? i.descricao, preco_unit: x ? String(x.preco) : i.preco_unit }) }} placeholder="Do catálogo (opcional)" />
                      <Entrada value={i.descricao} onChange={(e) => mudar(i.chave, { descricao: e.target.value })} placeholder="Descrição" />
                      {p?.controla_estoque && p.tipo === 'produto' && Number(i.quantidade) > p.estoque_atual && <span className="text-[11.5px] text-warn">Saldo atual {numero(p.estoque_atual)}: faturar pode falhar.</span>}
                    </td>
                    <td className="px-2 py-2"><Entrada type="number" min="0" step="0.001" value={i.quantidade} onChange={(e) => mudar(i.chave, { quantidade: e.target.value })} /></td>
                    <td className="px-2 py-2"><Entrada type="number" min="0" step="0.01" value={i.preco_unit} onChange={(e) => mudar(i.chave, { preco_unit: e.target.value })} /></td>
                    <td className="num px-2 py-3.5 text-right font-medium text-ink">{moeda(Number(i.quantidade || 0) * Number(i.preco_unit || 0))}</td>
                    <td className="py-2 pr-2"><button type="button" aria-label="Remover" onClick={() => setItens((l) => l.filter((x) => x.chave !== i.chave))} className="grid size-8 place-items-center rounded-md text-ink-4 hover:bg-bad-bg hover:text-bad"><Trash2 size={14} /></button></td>
                  </tr>)
              })}</tbody>
            </table>
          </div>}
          <div className="p-3"><Botao tamanho="sm" variante="fantasma" onClick={() => setItens((l) => [...l, { chave: seq++, produto_id: null, descricao: '', quantidade: '1', preco_unit: '0' }])}><Plus size={14} /> Adicionar serviço ou peça</Botao></div>
        </Cartao>
      </div>
      <Cartao className="sticky top-4 grid content-start gap-4 self-start p-5">
        <div><span className="text-[12px] text-ink-3">Total previsto</span><p className="num text-[26px] font-semibold tracking-tight text-ink">{moeda(total)}</p></div>
        <Campo rotulo="Responsável"><Selecao value={f.responsavel_id} onChange={set('responsavel_id')}><option value="">—</option>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
        <Campo rotulo="Prioridade"><Selecao value={f.prioridade} onChange={set('prioridade')}>{[['baixa', 'Baixa'], ['normal', 'Normal'], ['alta', 'Alta'], ['urgente', 'Urgente']].map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao></Campo>
        <Campo rotulo="Agendada para"><Entrada type="datetime-local" value={f.agendada_para} onChange={set('agendada_para')} /></Campo>
        <Campo rotulo="Previsão de entrega"><Entrada type="date" value={f.previsao} onChange={set('previsao')} /></Campo>
        <Botao variante="primario" carregando={pendente} onClick={() => executar({ id: inicial.id ?? '', pessoa_id: pessoa ?? '', ...f, campos,
          itens: itens.filter((i) => i.descricao.trim()).map((i) => ({ produto_id: i.produto_id ?? '', descricao: i.descricao, quantidade: i.quantidade, preco_unit: i.preco_unit })) })}>Salvar</Botao>
      </Cartao>
    </div>
  )
}
