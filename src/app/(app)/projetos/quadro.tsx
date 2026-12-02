'use client'
import { useState } from 'react'
import { Plus, Pencil, CalendarDays } from 'lucide-react'
import { AreaTexto, Avatar, Botao, Campo, Entrada, Selecao, SeloStatus, cx } from '@/components/ui/base'
import { FormularioAcao, Modal, useAcao } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { data } from '@/lib/formato'
import { salvarProjeto, salvarTarefa, moverTarefa, excluirTarefa } from './acoes'

type Op = { id: string; nome: string }
export type Tarefa = { id: string; projeto_id: string | null; projeto: string | null; titulo: string; descricao: string | null; responsavel_id: string | null; responsavel: string | null; status: string; prioridade: string; prazo: string | null }
export type Projeto = { id: string; nome: string; pessoa_id: string | null; responsavel_id: string | null; status: string; inicio: string | null; prazo: string | null; orcamento: number | null; descricao: string | null }
const COLUNAS = [['a_fazer', 'A fazer'], ['fazendo', 'Fazendo'], ['revisao', 'Revisão'], ['feito', 'Feito']] as const
const rodape = (pendente: boolean, fechar: () => void, extra?: React.ReactNode) => (
  <div className="-mx-5 -mb-4 flex items-center justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">{extra}<span className="flex-1" /><Botao type="button" onClick={fechar}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao></div>)

export function QuadroTarefas({ tarefas, projetos, colaboradores, projetoAtual, hoje, podeCriar, podeEditar, podeExcluir }: {
  tarefas: Tarefa[]; projetos: Op[]; colaboradores: Op[]; projetoAtual: string | null; hoje: string; podeCriar: boolean; podeEditar: boolean; podeExcluir: boolean
}) {
  const [form, setForm] = useState<Partial<Tarefa> | null>(null)
  const [arr, setArr] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const [otim, setOtim] = useState<Record<string, string>>({})
  const mover = useAcao(moverTarefa, {})
  const st = (t: Tarefa) => otim[t.id] ?? t.status

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="grid min-w-[980px] grid-cols-4 gap-3">
          {COLUNAS.map(([s, r]) => {
            const lista = tarefas.filter((t) => st(t) === s)
            return (
              <section key={s} onDragOver={(e) => { if (podeEditar) { e.preventDefault(); setSobre(s) } }} onDragLeave={() => setSobre(null)}
                onDrop={() => { setSobre(null); if (arr && tarefas.find((t) => t.id === arr && st(t) !== s)) { setOtim((o) => ({ ...o, [arr]: s })); mover.executar({ id: arr, status: s }) } setArr(null) }}
                className={cx('flex flex-col rounded-xl border bg-subtle/60', sobre === s ? 'border-brand bg-brand-50/60' : 'border-line')}>
                <header className="flex items-center justify-between px-3 pb-2 pt-3">
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">{r}<span className="num rounded-full bg-surface px-1.5 text-[11px] font-medium text-ink-3 ring-1 ring-line">{lista.length}</span></span>
                  {podeCriar && <button type="button" aria-label={`Nova tarefa em ${r}`} onClick={() => setForm({ status: s, projeto_id: projetoAtual })} className="grid size-6 place-items-center rounded text-ink-3 hover:bg-surface hover:text-ink"><Plus size={14} /></button>}
                </header>
                <div className="grid min-h-24 content-start gap-2 px-2 pb-3">
                  {lista.map((t) => {
                    const atrasada = t.prazo && t.prazo < hoje && s !== 'feito'
                    return (
                      <article key={t.id} draggable={podeEditar} onDragStart={() => setArr(t.id)} onDragEnd={() => setArr(null)} onClick={() => podeEditar && setForm(t)}
                        className={cx('cursor-pointer rounded-lg border border-line bg-surface p-3 shadow-card transition-all hover:border-line-strong', arr === t.id && 'opacity-50', s === 'feito' && 'opacity-70')}>
                        <p className={cx('text-[13px] font-medium leading-snug text-ink', s === 'feito' && 'line-through decoration-ink-4')}>{t.titulo}</p>
                        {!projetoAtual && t.projeto && <p className="mt-0.5 truncate text-[11.5px] text-ink-3">{t.projeto}</p>}
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">{['alta', 'urgente'].includes(t.prioridade) && <SeloStatus status={t.prioridade} />}
                            {t.prazo && <span className={cx('inline-flex items-center gap-1 text-[11.5px]', atrasada ? 'font-medium text-bad' : 'text-ink-3')}><CalendarDays size={11} />{data(t.prazo).slice(0, 5)}</span>}</span>
                          {t.responsavel && <Avatar nome={t.responsavel} tamanho={20} />}
                        </div>
                      </article>)
                  })}
                </div>
              </section>)
          })}
        </div>
      </div>
      {form && (
        <Modal aberto aoFechar={() => setForm(null)} titulo={form.id ? 'Editar tarefa' : 'Nova tarefa'} largura="md">
          <FormularioAcao acao={salvarTarefa} extra={{ id: form.id ?? '' }} aoConcluir={() => setForm(null)} className="grid gap-4">
            {({ pendente, campos }) => (<>
              <Campo rotulo="Título" obrigatorio erro={campos.titulo}><Entrada name="titulo" defaultValue={form.titulo ?? ''} autoFocus /></Campo>
              <Campo rotulo="Descrição"><AreaTexto name="descricao" defaultValue={form.descricao ?? ''} /></Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Projeto"><Selecao name="projeto_id" defaultValue={form.projeto_id ?? ''}><option value="">Sem projeto</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Selecao></Campo>
                <Campo rotulo="Responsável"><Selecao name="responsavel_id" defaultValue={form.responsavel_id ?? ''}><option value="">—</option>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
                <Campo rotulo="Status"><Selecao name="status" defaultValue={form.status ?? 'a_fazer'}>{COLUNAS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao></Campo>
                <Campo rotulo="Prioridade"><Selecao name="prioridade" defaultValue={form.prioridade ?? 'normal'}>{[['baixa', 'Baixa'], ['normal', 'Normal'], ['alta', 'Alta'], ['urgente', 'Urgente']].map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao></Campo>
                <Campo rotulo="Prazo"><Entrada name="prazo" type="date" defaultValue={form.prazo ?? ''} /></Campo>
              </div>
              {rodape(pendente, () => setForm(null), form.id && podeExcluir ? <ExcluirT id={form.id} fechar={() => setForm(null)} /> : null)}
            </>)}
          </FormularioAcao>
        </Modal>
      )}
    </>
  )
}

function ExcluirT({ id, fechar }: { id: string; fechar: () => void }) {
  const [c, setC] = useState(false)
  const { executar, pendente } = useAcao(excluirTarefa, { aoConcluir: fechar })
  return c ? <Botao type="button" variante="perigo" carregando={pendente} onClick={() => executar({ id })}>Confirmar exclusão</Botao> : <Botao type="button" variante="fantasma" onClick={() => setC(true)}>Excluir</Botao>
}

export function FormProjeto({ p, clientes, colaboradores }: { p?: Projeto; clientes: Op[]; colaboradores: Op[] }) {
  const [aberto, setAberto] = useState(false)
  const [cli, setCli] = useState<string | null>(p?.pessoa_id ?? null)
  return (
    <>
      {p ? <Botao onClick={() => setAberto(true)}><Pencil size={14} /> Editar projeto</Botao> : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Novo projeto</Botao>}
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo={p ? 'Editar projeto' : 'Novo projeto'} largura="md">
          <FormularioAcao acao={salvarProjeto} extra={{ id: p?.id ?? '', pessoa_id: cli ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
            {({ pendente, campos }) => (<>
              <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" defaultValue={p?.nome} autoFocus /></Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Cliente"><Combobox opcoes={clientes.map((c) => ({ valor: c.id, rotulo: c.nome }))} valor={cli} aoMudar={setCli} placeholder="Opcional" /></Campo>
                <Campo rotulo="Responsável"><Selecao name="responsavel_id" defaultValue={p?.responsavel_id ?? ''}><option value="">—</option>{colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</Selecao></Campo>
                <Campo rotulo="Status"><Selecao name="status" defaultValue={p?.status ?? 'ativo'}>{[['planejado', 'Planejado'], ['ativo', 'Ativo'], ['pausado', 'Pausado'], ['concluido', 'Concluído'], ['cancelado', 'Cancelado']].map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao></Campo>
                <Campo rotulo="Orçamento (R$)"><Entrada name="orcamento" type="number" min="0" step="0.01" defaultValue={p?.orcamento ?? ''} /></Campo>
                <Campo rotulo="Início"><Entrada name="inicio" type="date" defaultValue={p?.inicio ?? ''} /></Campo>
                <Campo rotulo="Prazo" erro={campos.prazo}><Entrada name="prazo" type="date" defaultValue={p?.prazo ?? ''} /></Campo>
              </div>
              <Campo rotulo="Descrição / escopo"><AreaTexto name="descricao" defaultValue={p?.descricao ?? ''} /></Campo>
              {rodape(pendente, () => setAberto(false))}
            </>)}
          </FormularioAcao>
        </Modal>
      )}
    </>
  )
}
