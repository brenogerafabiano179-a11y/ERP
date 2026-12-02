'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { Plus, CheckCircle2, MoreHorizontal, Undo2, Ban, Pencil } from 'lucide-react'
import { AreaTexto, Botao, Campo, Entrada, Selecao, SeloStatus, cx } from '@/components/ui/base'
import { FormularioAcao, Modal, useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { data, moeda } from '@/lib/formato'
import { novoLancamento, baixar, estornar, cancelarLancamento, editarLancamento } from './acoes'

type Opc = { id: string; nome: string }
type Cat = { id: string; nome: string; tipo: string }
export type Titulo = {
  id: string; descricao: string; pessoa: string | null; pessoa_id: string | null; categoria: string | null; categoria_id: string | null; centro_custo_id: string | null
  vencimento: string; valor: number; status: string; pago_em: string | null; valor_pago: number | null; forma_pagamento: string | null; conta: string | null
  origem_tipo: string | null; origem_id: string | null; observacoes: string | null
}
const FORMAS = ['Pix', 'Dinheiro', 'Boleto', 'Transferência', 'Cartão de crédito', 'Cartão de débito', 'Débito automático']
const hojeStr = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

export function NovoLancamento({ tipo, pessoas, categorias, centros, contas, abrir }: { tipo: 'receber' | 'pagar'; pessoas: Opc[]; categorias: Cat[]; centros: Opc[]; contas: Opc[]; abrir?: boolean }) {
  const [aberto, setAberto] = useState(Boolean(abrir))
  const [pessoa, setPessoa] = useState<string | null>(null)
  const [pago, setPago] = useState(false)
  const [rec, setRec] = useState(false)
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams()
  const fechar = () => { setAberto(false); if (sp.get('novo')) { const p = new URLSearchParams(sp.toString()); p.delete('novo'); router.replace(`${path}?${p}`) } }
  const cats = categorias.filter((c) => c.tipo === (tipo === 'receber' ? 'receita' : 'despesa'))
  return (
    <>
      <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> {tipo === 'receber' ? 'Nova conta a receber' : 'Nova conta a pagar'}</Botao>
      <Modal aberto={aberto} aoFechar={fechar} titulo={tipo === 'receber' ? 'Nova conta a receber' : 'Nova conta a pagar'} largura="lg">
        <FormularioAcao acao={novoLancamento} extra={{ tipo, pessoa_id: pessoa ?? '' }} aoConcluir={fechar} className="grid gap-4">
          {({ pendente, campos }) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Descrição" obrigatorio erro={campos.descricao} className="sm:col-span-2"><Entrada name="descricao" autoFocus placeholder={tipo === 'pagar' ? 'Ex.: Aluguel de dezembro' : 'Ex.: Mensalidade de consultoria'} /></Campo>
                <Campo rotulo={tipo === 'receber' ? 'Cliente' : 'Fornecedor'}>
                  <Combobox opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))} valor={pessoa} aoMudar={setPessoa} placeholder="Opcional" />
                </Campo>
                <Campo rotulo="Categoria" obrigatorio erro={campos.categoria_id}>
                  <Selecao name="categoria_id" defaultValue=""><option value="" disabled>Selecione</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao>
                </Campo>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <Campo rotulo={rec ? 'Valor mensal (R$)' : 'Valor total (R$)'} obrigatorio erro={campos.valor}><Entrada name="valor" type="number" step="0.01" min="0" /></Campo>
                <Campo rotulo={rec ? 'Meses' : 'Parcelas'} erro={campos.parcelas}><Entrada name="parcelas" type="number" min="1" max="60" defaultValue="1" disabled={pago} /></Campo>
                <Campo rotulo={rec ? '1º vencimento' : 'Vencimento'} obrigatorio erro={campos.vencimento}><Entrada name="vencimento" type="date" defaultValue={hojeStr()} /></Campo>
                <Campo rotulo="Centro de custo"><Selecao name="centro_custo_id" defaultValue=""><option value="">—</option>{centros.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
              </div>
              <div className="flex flex-wrap gap-5 text-[13px]">
                <label className="flex items-center gap-2"><input type="checkbox" name="recorrente" checked={rec} onChange={(e) => { setRec(e.target.checked); if (e.target.checked) setPago(false) }} className="size-4 accent-[var(--color-brand)]" /> Repetir todo mês (conta fixa)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="ja_pago" checked={pago} onChange={(e) => { setPago(e.target.checked); if (e.target.checked) setRec(false) }} className="size-4 accent-[var(--color-brand)]" /> Já foi {tipo === 'receber' ? 'recebido' : 'pago'}</label>
              </div>
              {pago && (
                <div className="grid gap-4 rounded-lg border border-line bg-subtle/40 p-3 sm:grid-cols-2">
                  <Campo rotulo="Conta"><Selecao name="conta_id">{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
                  <Campo rotulo="Forma"><Selecao name="forma_pagamento">{FORMAS.map((f) => <option key={f}>{f}</option>)}</Selecao></Campo>
                </div>
              )}
              <Campo rotulo="Observações"><AreaTexto name="observacoes" className="min-h-14" /></Campo>
              <div className="-mx-5 -mb-4 mt-1 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">
                <Botao type="button" onClick={fechar}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao>
              </div>
            </>
          )}
        </FormularioAcao>
      </Modal>
    </>
  )
}

function ModalBaixa({ titulos, tipo, contas, aoFechar }: { titulos: Titulo[]; tipo: string; contas: Opc[]; aoFechar: () => void }) {
  const um = titulos.length === 1 ? titulos[0] : null
  const [juros, setJuros] = useState('0'); const [desc, setDesc] = useState('0')
  const total = titulos.reduce((s, t) => s + t.valor, 0) + Number(juros || 0) - Number(desc || 0)
  return (
    <Modal aberto aoFechar={aoFechar} largura="sm" titulo={tipo === 'receber' ? 'Registrar recebimento' : 'Registrar pagamento'}
      descricao={um ? `${um.descricao} · vence ${data(um.vencimento)}` : `${titulos.length} títulos selecionados`}>
      <FormularioAcao acao={baixar} extra={{ ids: titulos.map((t) => t.id) }} aoConcluir={aoFechar} className="grid gap-4">
        {({ pendente, campos }) => (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Data" erro={campos.pago_em}><Entrada name="pago_em" type="date" defaultValue={hojeStr()} /></Campo>
              <Campo rotulo="Forma"><Selecao name="forma_pagamento" defaultValue={um?.forma_pagamento ?? 'Pix'}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</Selecao></Campo>
            </div>
            <Campo rotulo="Conta (caixa ou banco)"><Selecao name="conta_id">{contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
            {um && (
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Juros / multa (R$)"><Entrada name="juros" type="number" min="0" step="0.01" value={juros} onChange={(e) => setJuros(e.target.value)} /></Campo>
                <Campo rotulo="Desconto (R$)"><Entrada name="desconto" type="number" min="0" step="0.01" value={desc} onChange={(e) => setDesc(e.target.value)} /></Campo>
              </div>
            )}
            <div className="flex items-center justify-between rounded-lg bg-subtle px-3 py-2.5 text-[13px]"><span className="text-ink-3">Valor da baixa</span><span className="num text-[16px] font-semibold">{moeda(total)}</span></div>
            <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">
              <Botao type="button" onClick={aoFechar}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Confirmar baixa</Botao>
            </div>
          </>
        )}
      </FormularioAcao>
    </Modal>
  )
}

function ModalEditar({ t, categorias, centros, tipo, aoFechar }: { t: Titulo; categorias: Cat[]; centros: Opc[]; tipo: string; aoFechar: () => void }) {
  const cats = categorias.filter((c) => c.tipo === (tipo === 'receber' ? 'receita' : 'despesa'))
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Editar lançamento" largura="md">
      <FormularioAcao acao={editarLancamento} extra={{ id: t.id }} aoConcluir={aoFechar} className="grid gap-4">
        {({ pendente, campos }) => (<>
          <Campo rotulo="Descrição" erro={campos.descricao}><Entrada name="descricao" defaultValue={t.descricao} /></Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Valor (R$)" erro={campos.valor} ajuda={t.origem_tipo && t.origem_tipo !== 'manual' ? 'Definido pelo documento de origem' : undefined}><Entrada name="valor" type="number" step="0.01" defaultValue={t.valor} readOnly={!!t.origem_tipo && t.origem_tipo !== 'manual'} /></Campo>
            <Campo rotulo="Vencimento" erro={campos.vencimento}><Entrada name="vencimento" type="date" defaultValue={t.vencimento} /></Campo>
            <Campo rotulo="Categoria"><Selecao name="categoria_id" defaultValue={t.categoria_id ?? ''}>{cats.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
            <Campo rotulo="Centro de custo"><Selecao name="centro_custo_id" defaultValue={t.centro_custo_id ?? ''}><option value="">—</option>{centros.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
          </div>
          <Campo rotulo="Observações"><AreaTexto name="observacoes" defaultValue={t.observacoes ?? ''} className="min-h-14" /></Campo>
          <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3"><Botao type="button" onClick={aoFechar}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao></div>
        </>)}
      </FormularioAcao>
    </Modal>
  )
}

function ModalCancelar({ t, aoFechar }: { t: Titulo; aoFechar: () => void }) {
  const [motivo, setMotivo] = useState('')
  const { executar, pendente } = useAcao(cancelarLancamento, { aoConcluir: aoFechar })
  return (
    <Modal aberto aoFechar={aoFechar} titulo="Cancelar lançamento" largura="sm"
      rodape={<><Botao onClick={aoFechar}>Voltar</Botao><Botao variante="perigo" carregando={pendente} disabled={!motivo.trim()} onClick={() => executar({ id: t.id, motivo })}>Cancelar lançamento</Botao></>}>
      <p className="text-[13.5px] text-ink-2">{t.descricao} · {moeda(t.valor)}. O lançamento continua no histórico como cancelado.</p>
      <div className="mt-3"><Campo rotulo="Motivo"><Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus /></Campo></div>
    </Modal>
  )
}

export function TabelaTitulos({ titulos, tipo, contas, categorias, centros, podeEditar, podeExcluir, hoje }: {
  titulos: Titulo[]; tipo: 'receber' | 'pagar'; contas: Opc[]; categorias: Cat[]; centros: Opc[]; podeEditar: boolean; podeExcluir: boolean; hoje: string
}) {
  const [sel, setSel] = useState<string[]>([])
  const [baixa, setBaixa] = useState<Titulo[] | null>(null)
  const [edit, setEdit] = useState<Titulo | null>(null)
  const [canc, setCanc] = useState<Titulo | null>(null)
  const [estorno, setEstorno] = useState<Titulo | null>(null)
  const [menu, setMenuId] = useState<string | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const setMenu = (id: string | null, el?: HTMLElement) => { if (id && el) { const r = el.getBoundingClientRect(); const alto = 160; setPos({ top: r.bottom + alto > window.innerHeight ? r.top - alto : r.bottom + 4, left: Math.max(8, r.right - 192) }) } setMenuId(id) }
  const { executar: estornarAcao, pendente: estornando } = useAcao(estornar, { aoConcluir: () => setEstorno(null) })
  useEffect(() => setSel([]), [titulos])
  useEffect(() => {
    // a raiz do React no App Router é o próprio document: o clique que abre o menu também chega aqui,
    // então ignoramos cliques no botão de ações e dentro do menu
    const fora = (e: MouseEvent) => { if (!(e.target as Element).closest?.('[data-menu-acoes],[role=menu]')) setMenuId(null) }
    const fechar = () => setMenuId(null)
    document.addEventListener('click', fora); window.addEventListener('scroll', fechar, true); window.addEventListener('resize', fechar)
    return () => { document.removeEventListener('click', fora); window.removeEventListener('scroll', fechar, true); window.removeEventListener('resize', fechar) }
  }, [])
  const abertos = useMemo(() => titulos.filter((t) => t.status === 'aberto'), [titulos])
  const selTit = titulos.filter((t) => sel.includes(t.id))
  const somaSel = selTit.reduce((s, t) => s + t.valor, 0)
  const origemHref = (t: Titulo) => t.origem_tipo === 'venda' ? `/vendas/${t.origem_id}` : t.origem_tipo === 'compra' ? `/compras/${t.origem_id}` : null

  return (
    <>
      {sel.length > 0 && (
        <div className="sticky top-14 z-10 flex items-center justify-between gap-3 border-b border-brand/20 bg-brand-50 px-4 py-2 text-[13px] lg:top-0">
          <span><b className="num">{sel.length}</b> selecionado(s) · <b className="num">{moeda(somaSel)}</b></span>
          <span className="flex gap-2"><Botao tamanho="sm" onClick={() => setSel([])}>Limpar</Botao><Botao tamanho="sm" variante="primario" onClick={() => setBaixa(selTit)}><CheckCircle2 size={14} /> {tipo === 'receber' ? 'Receber' : 'Pagar'} selecionados</Botao></span>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead><tr className="text-[11.5px] uppercase tracking-[0.04em] text-ink-3">
            <th className="w-10 border-b border-line bg-subtle/70 px-3 py-2">{podeEditar && abertos.length > 0 && <input type="checkbox" aria-label="Selecionar todos" checked={sel.length === abertos.length && sel.length > 0} onChange={(e) => setSel(e.target.checked ? abertos.map((t) => t.id) : [])} className="size-4 accent-[var(--color-brand)]" />}</th>
            <th className="border-b border-line bg-subtle/70 px-3 py-2 text-left font-medium">Descrição</th>
            <th className="hidden border-b border-line bg-subtle/70 px-3 py-2 text-left font-medium md:table-cell">Categoria</th>
            <th className="border-b border-line bg-subtle/70 px-3 py-2 text-left font-medium">Vencimento</th>
            <th className="hidden border-b border-line bg-subtle/70 px-3 py-2 text-left font-medium sm:table-cell">Situação</th>
            <th className="border-b border-line bg-subtle/70 px-3 py-2 text-right font-medium">Valor</th>
            <th className="w-12 border-b border-line bg-subtle/70" /></tr></thead>
          <tbody>
            {titulos.map((t) => {
              const vencido = t.status === 'aberto' && t.vencimento < hoje
              const href = origemHref(t)
              return (
                <tr key={t.id} className={cx('group transition-colors hover:bg-subtle/50', sel.includes(t.id) && 'bg-brand-50/60', t.status === 'cancelado' && 'opacity-55')}>
                  <td className="border-b border-line px-3 py-2.5">{podeEditar && t.status === 'aberto' && <input type="checkbox" aria-label="Selecionar" checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} className="size-4 accent-[var(--color-brand)]" />}</td>
                  <td className="border-b border-line px-3 py-2.5">
                    <span className="block font-medium text-ink">{href ? <Link href={href} className="hover:underline">{t.descricao}</Link> : t.descricao}</span>
                    <span className="text-[12px] text-ink-3">{t.pessoa ?? '—'}{t.forma_pagamento ? ` · ${t.forma_pagamento}` : ''}</span>
                  </td>
                  <td className="hidden border-b border-line px-3 py-2.5 text-ink-2 md:table-cell">{t.categoria ?? <span className="text-ink-4">Sem categoria</span>}</td>
                  <td className={cx('num border-b border-line px-3 py-2.5', vencido ? 'font-medium text-bad' : 'text-ink-2')}>{data(t.vencimento)}</td>
                  <td className="hidden border-b border-line px-3 py-2.5 sm:table-cell"><SeloStatus status={vencido ? 'vencido' : t.status} />{t.pago_em && <span className="ml-2 text-[12px] text-ink-3">em {data(t.pago_em)}</span>}</td>
                  <td className="num border-b border-line px-3 py-2.5 text-right font-medium text-ink">{moeda(t.valor)}{t.valor_pago != null && t.valor_pago !== t.valor && <span className="block text-[11.5px] font-normal text-ink-3">pago {moeda(t.valor_pago)}</span>}</td>
                  <td className="relative border-b border-line px-2 py-2.5 text-right">
                    {(podeEditar || podeExcluir) && t.status !== 'cancelado' && (
                      <button onClick={(e) => { e.stopPropagation(); setMenu(menu === t.id ? null : t.id, e.currentTarget) }} className="rounded-md p-1.5 text-ink-3 hover:bg-muted" data-menu-acoes aria-label="Ações" aria-haspopup="menu" aria-expanded={menu === t.id}><MoreHorizontal size={15} /></button>
                    )}
                    {menu === t.id && (
                      <div role="menu" style={{ top: pos.top, left: pos.left }} className="fixed z-50 w-48 rounded-lg border border-line bg-surface p-1 text-left shadow-pop animate-in" onClick={(e) => e.stopPropagation()}>
                        {t.status === 'aberto' && podeEditar && <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-subtle" onClick={() => { setMenu(null); setBaixa([t]) }}><CheckCircle2 size={14} /> {tipo === 'receber' ? 'Receber' : 'Pagar'}</button>}
                        {t.status === 'aberto' && podeEditar && <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-subtle" onClick={() => { setMenu(null); setEdit(t) }}><Pencil size={14} /> Editar</button>}
                        {t.status === 'pago' && podeEditar && <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-subtle" onClick={() => { setMenu(null); setEstorno(t) }}><Undo2 size={14} /> Estornar baixa</button>}
                        {t.status === 'aberto' && podeExcluir && <button className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-bad hover:bg-bad-bg" onClick={() => { setMenu(null); setCanc(t) }}><Ban size={14} /> Cancelar</button>}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {baixa && <ModalBaixa titulos={baixa} tipo={tipo} contas={contas} aoFechar={() => setBaixa(null)} />}
      {edit && <ModalEditar t={edit} categorias={categorias} centros={centros} tipo={tipo} aoFechar={() => setEdit(null)} />}
      {canc && <ModalCancelar t={canc} aoFechar={() => setCanc(null)} />}
      {estorno && (
        <Modal aberto aoFechar={() => setEstorno(null)} titulo="Estornar baixa?" descricao={`${estorno.descricao} · ${moeda(estorno.valor_pago ?? estorno.valor)}`} largura="sm"
          rodape={<><Botao onClick={() => setEstorno(null)}>Voltar</Botao><Botao variante="perigo" carregando={estornando} onClick={() => estornarAcao({ id: estorno.id })}>Estornar</Botao></>}>
          <p className="text-[13.5px] text-ink-2">O título volta para em aberto e o valor sai do saldo da conta. A operação fica registrada na auditoria.</p>
        </Modal>
      )}
    </>
  )
}
