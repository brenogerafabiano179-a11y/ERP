'use client'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Plus, Phone, Calendar, MessageCircle, Mail, StickyNote, FileText } from 'lucide-react'
import { AreaTexto, Avatar, Botao, BotaoLink, Campo, Entrada, Selecao, cx } from '@/components/ui/base'
import { FormularioAcao, Modal, useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { data, dataHora, moeda } from '@/lib/formato'
import { salvarOportunidade, moverOportunidade, registrarAtividade, excluirOportunidade } from './acoes'

type Etapa = { id: string; nome: string; tipo: string; probabilidade: number }
export type Op = { id: string; titulo: string; pessoa_id: string | null; cliente: string | null; contato_nome: string | null; contato_telefone: string | null; contato_email: string | null
  etapa_id: string; responsavel_id: string | null; responsavel: string | null; valor: number; previsao: string | null; origem: string | null; venda_id: string | null; atualizado_em: string; motivo_perda: string | null }
type Ativ = { oportunidade_id: string; tipo: string; descricao: string; data: string; nome: string | null }
const ICONE: Record<string, typeof Phone> = { ligacao: Phone, reuniao: Calendar, whatsapp: MessageCircle, email: Mail, nota: StickyNote, tarefa: StickyNote, mudanca_etapa: StickyNote }

export function QuadroCRM({ etapas, ops, atividades, clientes, colaboradores, podeCriar, podeEditar, podeVender, vocCliente }: {
  etapas: Etapa[]; ops: Op[]; atividades: Ativ[]; clientes: { id: string; nome: string }[]; colaboradores: { id: string; nome: string }[]
  podeCriar: boolean; podeEditar: boolean; podeVender: boolean; vocCliente: string
}) {
  const [form, setForm] = useState<Partial<Op> | null>(null)
  const [det, setDet] = useState<Op | null>(null)
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const [perda, setPerda] = useState<{ id: string; etapa: string } | null>(null)
  const [motivo, setMotivo] = useState('')
  const mover = useAcao(moverOportunidade, { aoConcluir: () => { setPerda(null); setMotivo('') } })

  function soltar(etapa: Etapa) {
    setSobre(null)
    const id = arrastando; setArrastando(null)
    if (!id) return
    const op = ops.find((o) => o.id === id)
    if (!op || op.etapa_id === etapa.id) return
    if (etapa.tipo === 'perdida') { setPerda({ id, etapa: etapa.id }); return }
    mover.executar({ id, etapa_id: etapa.id })
  }

  return (
    <>
      <AbrirNova aoAbrir={() => podeCriar && setForm({ etapa_id: etapas[0]?.id })} />
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex min-w-max gap-3">
          {etapas.map((et) => {
            const lista = ops.filter((o) => o.etapa_id === et.id)
            const soma = lista.reduce((s, o) => s + o.valor, 0)
            return (
              <section key={et.id} onDragOver={(e) => { if (podeEditar) { e.preventDefault(); setSobre(et.id) } }} onDragLeave={() => setSobre(null)} onDrop={() => soltar(et)}
                className={cx('flex w-[272px] shrink-0 flex-col rounded-xl border bg-subtle/60 transition-colors', sobre === et.id ? 'border-brand bg-brand-50/60' : 'border-line')}>
                <header className="flex items-center justify-between px-3 pb-2 pt-3">
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                    <span className={cx('size-2 rounded-full', et.tipo === 'ganha' ? 'bg-ok' : et.tipo === 'perdida' ? 'bg-bad' : 'bg-brand')} />{et.nome}
                    <span className="num rounded-full bg-surface px-1.5 text-[11px] font-medium text-ink-3 ring-1 ring-line">{lista.length}</span>
                  </span>
                  <span className="num text-[12px] text-ink-3">{moeda(soma)}</span>
                </header>
                <div className="grid min-h-24 content-start gap-2 px-2 pb-3">
                  {lista.map((o) => (
                    <article key={o.id} draggable={podeEditar} onDragStart={() => setArrastando(o.id)} onDragEnd={() => setArrastando(null)} onClick={() => setDet(o)}
                      className={cx('cursor-pointer rounded-lg border border-line bg-surface p-3 shadow-card transition-all hover:-translate-y-px hover:border-line-strong hover:shadow-pop', arrastando === o.id && 'opacity-50')}>
                      <p className="text-[13px] font-medium leading-snug text-ink">{o.titulo}</p>
                      <p className="mt-0.5 truncate text-[12px] text-ink-3">{o.cliente ?? o.contato_nome ?? '—'}</p>
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="num text-[13px] font-semibold text-ink">{moeda(o.valor)}</span>
                        <span className="flex items-center gap-1.5 text-[11.5px] text-ink-4">{o.previsao && data(o.previsao).slice(0, 5)}{o.responsavel && <Avatar nome={o.responsavel} tamanho={20} />}</span>
                      </div>
                    </article>
                  ))}
                  {!lista.length && <p className="py-6 text-center text-[12px] text-ink-4">Arraste oportunidades para cá</p>}
                </div>
              </section>
            )
          })}
        </div>
      </div>

      {form && (
        <Modal aberto aoFechar={() => setForm(null)} titulo={form.id ? 'Editar oportunidade' : 'Nova oportunidade'} largura="md">
          <FormOp op={form} etapas={etapas} clientes={clientes} colaboradores={colaboradores} vocCliente={vocCliente} aoFechar={() => setForm(null)} />
        </Modal>
      )}
      {det && (
        <Modal aberto aoFechar={() => setDet(null)} titulo={det.titulo} descricao={`${det.cliente ?? det.contato_nome ?? ''} · ${moeda(det.valor)}`} largura="lg">
          <div className="grid gap-5 md:grid-cols-[1fr_260px]">
            <div>
              <FormAtividade id={det.id} />
              <ol className="mt-4 grid gap-3">
                {atividades.filter((a) => a.oportunidade_id === det.id).map((a, i) => {
                  const I = ICONE[a.tipo] ?? StickyNote
                  return <li key={i} className="flex gap-3 text-[13px]"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-subtle text-ink-3"><I size={13} /></span>
                    <span><span className="text-ink">{a.descricao}</span><span className="block text-[12px] text-ink-3">{a.nome ?? 'Sistema'} · {dataHora(a.data)}</span></span></li>
                })}
              </ol>
            </div>
            <div className="grid content-start gap-3 text-[13px]">
              <dl className="grid gap-2 rounded-lg border border-line p-3">
                <div><dt className="text-[12px] text-ink-3">Etapa</dt><dd>{etapas.find((e) => e.id === det.etapa_id)?.nome}</dd></div>
                <div><dt className="text-[12px] text-ink-3">Responsável</dt><dd>{det.responsavel ?? '—'}</dd></div>
                <div><dt className="text-[12px] text-ink-3">Previsão de fechamento</dt><dd>{data(det.previsao)}</dd></div>
                <div><dt className="text-[12px] text-ink-3">Contato</dt><dd>{[det.contato_telefone, det.contato_email].filter(Boolean).join(' · ') || '—'}</dd></div>
                <div><dt className="text-[12px] text-ink-3">Origem</dt><dd>{det.origem ?? '—'}</dd></div>
                {det.motivo_perda && <div><dt className="text-[12px] text-ink-3">Motivo da perda</dt><dd>{det.motivo_perda}</dd></div>}
              </dl>
              {det.venda_id ? <BotaoLink href={`/vendas/${det.venda_id}`}><FileText size={14} /> Ver orçamento</BotaoLink>
                : podeVender && det.pessoa_id && <BotaoLink variante="primario" href={`/vendas/novo?tipo=orcamento&oportunidade=${det.id}`}><FileText size={14} /> Gerar orçamento</BotaoLink>}
              {podeVender && !det.pessoa_id && <p className="text-[12px] text-ink-3">Para gerar orçamento, cadastre o contato como {vocCliente.toLowerCase()} e vincule à oportunidade.</p>}
              {podeEditar && <Botao onClick={() => { setForm(det); setDet(null) }}>Editar</Botao>}
              {podeEditar && <ExcluirOp id={det.id} aoConcluir={() => setDet(null)} />}
            </div>
          </div>
        </Modal>
      )}
      {perda && (
        <Modal aberto aoFechar={() => setPerda(null)} titulo="Marcar como perdida" largura="sm"
          rodape={<><Botao onClick={() => setPerda(null)}>Voltar</Botao><Botao variante="perigo" disabled={!motivo.trim()} carregando={mover.pendente} onClick={() => mover.executar({ id: perda.id, etapa_id: perda.etapa, motivo_perda: motivo })}>Confirmar</Botao></>}>
          <Campo rotulo="Por que a oportunidade foi perdida?"><Selecao value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Selecione</option>{['Preço', 'Escolheu concorrente', 'Sem resposta', 'Sem orçamento no momento', 'Não era o perfil', 'Outro'].map((m) => <option key={m}>{m}</option>)}</Selecao></Campo>
        </Modal>
      )}
    </>
  )
}

function ExcluirOp({ id, aoConcluir }: { id: string; aoConcluir: () => void }) {
  const { executar, pendente } = useAcao(excluirOportunidade, { aoConcluir })
  const [conf, setConf] = useState(false)
  return conf ? <Botao variante="perigo" carregando={pendente} onClick={() => executar({ id })}>Confirmar exclusão</Botao> : <Botao variante="fantasma" onClick={() => setConf(true)}>Excluir</Botao>
}

function FormAtividade({ id }: { id: string }) {
  const [tipo, setTipo] = useState('nota')
  return (
    <FormularioAcao acao={registrarAtividade} extra={{ oportunidade_id: id, tipo }} className="grid gap-2">
      {({ pendente, campos }) => (<>
        <div className="flex gap-1">{[['nota', 'Nota'], ['ligacao', 'Ligação'], ['whatsapp', 'WhatsApp'], ['reuniao', 'Reunião'], ['email', 'E-mail']].map(([v, r]) => (
          <button type="button" key={v} onClick={() => setTipo(v)} className={cx('rounded-md px-2 py-1 text-[12px]', tipo === v ? 'bg-ink text-white' : 'bg-subtle text-ink-2 hover:bg-muted')}>{r}</button>))}</div>
        <AreaTexto name="descricao" placeholder="O que aconteceu? Próximo passo?" className="min-h-16" aria-invalid={!!campos.descricao} />
        <div className="flex justify-end"><Botao type="submit" tamanho="sm" variante="primario" carregando={pendente}>Registrar</Botao></div>
      </>)}
    </FormularioAcao>
  )
}

function FormOp({ op, etapas, clientes, colaboradores, vocCliente, aoFechar }: { op: Partial<Op>; etapas: Etapa[]; clientes: { id: string; nome: string }[]; colaboradores: { id: string; nome: string }[]; vocCliente: string; aoFechar: () => void }) {
  const [pessoa, setPessoa] = useState<string | null>(op.pessoa_id ?? null)
  return (
    <FormularioAcao acao={salvarOportunidade} extra={{ id: op.id ?? '', pessoa_id: pessoa ?? '' }} aoConcluir={aoFechar} className="grid gap-4">
      {({ pendente, campos }) => (<>
        <Campo rotulo="Título" obrigatorio erro={campos.titulo}><Entrada name="titulo" defaultValue={op.titulo ?? ''} autoFocus placeholder="Ex.: Implante + coroa · Maria" /></Campo>
        <Campo rotulo={`${vocCliente} cadastrado`} ajuda="Ou preencha o contato abaixo para um lead novo">
          <Combobox opcoes={clientes.map((c) => ({ valor: c.id, rotulo: c.nome }))} valor={pessoa} aoMudar={setPessoa} placeholder="Opcional" />
        </Campo>
        {!pessoa && <div className="grid gap-3 sm:grid-cols-3">
          <Campo rotulo="Nome do contato" erro={campos.contato_nome}><Entrada name="contato_nome" defaultValue={op.contato_nome ?? ''} /></Campo>
          <Campo rotulo="Telefone"><Entrada name="contato_telefone" defaultValue={op.contato_telefone ?? ''} /></Campo>
          <Campo rotulo="E-mail"><Entrada name="contato_email" defaultValue={op.contato_email ?? ''} /></Campo>
        </div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Etapa"><Selecao name="etapa_id" defaultValue={op.etapa_id}>{etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Responsável"><Selecao name="responsavel_id" defaultValue={op.responsavel_id ?? ''}><option value="">—</option>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
          <Campo rotulo="Valor estimado (R$)"><Entrada name="valor" type="number" min="0" step="0.01" defaultValue={op.valor ?? 0} /></Campo>
          <Campo rotulo="Previsão de fechamento"><Entrada name="previsao" type="date" defaultValue={op.previsao ?? ''} /></Campo>
          <Campo rotulo="Origem"><Selecao name="origem" defaultValue={op.origem ?? ''}><option value="">—</option>{['Indicação', 'Instagram', 'Google', 'WhatsApp', 'Site', 'Passou na frente', 'Outro'].map((o) => <option key={o}>{o}</option>)}</Selecao></Campo>
        </div>
        <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3"><Botao type="button" onClick={aoFechar}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao></div>
      </>)}
    </FormularioAcao>
  )
}

export function LinkPessoa({ id, nome }: { id: string; nome: string }) { return <Link href={`/cadastros/pessoa/${id}`} className="hover:underline">{nome}</Link> }

/** O botão fica no cabeçalho da página; avisa o quadro por um evento da janela. */
export function NovaOportunidadeBotao() {
  return <Botao variante="primario" onClick={() => window.dispatchEvent(new Event('gf:nova-oportunidade'))}><Plus size={15} /> Nova oportunidade</Botao>
}
function AbrirNova({ aoAbrir }: { aoAbrir: () => void }) {
  const ref = useRef(aoAbrir); ref.current = aoAbrir
  useEffect(() => { const f = () => ref.current(); window.addEventListener('gf:nova-oportunidade', f); return () => window.removeEventListener('gf:nova-oportunidade', f) }, [])
  return null
}
