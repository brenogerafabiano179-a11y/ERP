'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUp, Sparkles, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { cx } from '@/components/ui/base'
import { perguntar } from './acoes'

type M = { papel: string; conteudo: string; ferramentas: { nome: string; ok: boolean }[] | null }
const NOMES: Record<string, string> = { resumo_financeiro: 'resultado financeiro', contas: 'contas a pagar/receber', vendas: 'vendas', clientes_inativos: 'clientes inativos', estoque: 'estoque', ordens_servico: 'ordens de serviço', funil_crm: 'funil do CRM', buscar_cadastro: 'cadastros' }

function Texto({ t }: { t: string }) {
  // Markdown mínimo e seguro: **negrito** e listas com "- ". Sem HTML cru.
  const linhas = t.split('\n')
  const fmt = (s: string): ReactNode[] => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p))
  return <div className="grid gap-1.5">{linhas.map((l, i) => /^\s*[-•]\s+/.test(l) ? <p key={i} className="flex gap-2 pl-1"><span className="text-ink-4">•</span><span>{fmt(l.replace(/^\s*[-•]\s+/, ''))}</span></p>
    : /^#{1,3}\s/.test(l) ? <p key={i} className="mt-1 font-semibold text-ink">{fmt(l.replace(/^#+\s/, ''))}</p> : l.trim() ? <p key={i}>{fmt(l)}</p> : null)}</div>
}

export function Chat({ conversaId, mensagens, sugestoes }: { conversaId: string | null; mensagens: M[]; sugestoes: string[] }) {
  const router = useRouter()
  const [texto, setTexto] = useState('')
  const [pendente, setPendente] = useState<string | null>(null)
  const fim = useRef<HTMLDivElement>(null)
  useEffect(() => { fim.current?.scrollIntoView({ behavior: 'smooth' }) }, [mensagens.length, pendente])

  async function enviar(t: string) {
    const q = t.trim(); if (!q || pendente) return
    setPendente(q); setTexto('')
    const r = await perguntar({ conversa_id: conversaId ?? '', texto: q })
    if (!r.ok) { toast.error(r.erro); setTexto(q); setPendente(null); return }
    if (!conversaId && r.dados) router.push(`/assistente?c=${r.dados.conversa_id}`)
    router.refresh()
    setTimeout(() => setPendente(null), 300)
  }

  return (
    <div className="flex min-h-[calc(100vh-220px)] flex-col">
      <div className="flex-1 space-y-5 pb-6">
        {!mensagens.length && !pendente && (
          <div className="mx-auto max-w-xl pt-10 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-xl bg-brand-50 text-brand"><Sparkles size={20} /></span>
            <h2 className="mt-3 text-[17px] font-semibold text-ink">Pergunte sobre a sua empresa</h2>
            <p className="mt-1 text-[13px] text-ink-3">As respostas vêm dos dados reais do sistema, respeitando o que o seu perfil pode ver.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">{sugestoes.map((s) => <button key={s} onClick={() => enviar(s)} className="rounded-lg border border-line bg-surface px-3 py-2.5 text-left text-[13px] text-ink-2 hover:border-line-strong hover:text-ink">{s}</button>)}</div>
          </div>
        )}
        {mensagens.map((m, i) => (
          <div key={i} className={cx('flex', m.papel === 'usuario' ? 'justify-end' : 'justify-start')}>
            <div className={cx('max-w-[760px] rounded-xl px-4 py-3 text-[13.5px] leading-relaxed', m.papel === 'usuario' ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-2')}>
              {m.papel === 'usuario' ? <p className="whitespace-pre-wrap">{m.conteudo}</p> : <Texto t={m.conteudo} />}
              {m.ferramentas && m.ferramentas.length > 0 && <p className="mt-2 flex flex-wrap items-center gap-1 border-t border-line pt-2 text-[11.5px] text-ink-4"><Wrench size={11} />Consultou: {[...new Set(m.ferramentas.map((f) => NOMES[f.nome] ?? f.nome))].join(', ')}</p>}
            </div>
          </div>
        ))}
        {pendente && (<>
          <div className="flex justify-end"><div className="max-w-[760px] rounded-xl bg-ink px-4 py-3 text-[13.5px] text-white">{pendente}</div></div>
          <div className="flex"><div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-3"><span className="size-2 animate-pulse rounded-full bg-brand" />Consultando os dados…</div></div>
        </>)}
        <div ref={fim} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); enviar(texto) }} className="sticky bottom-4 flex items-end gap-2 rounded-xl border border-line-strong bg-surface p-2 shadow-pop">
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} maxLength={2000} placeholder="Ex.: quanto tenho a receber esta semana?"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(texto) } }}
          className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[13.5px] outline-none placeholder:text-ink-4" />
        <button type="submit" aria-label="Enviar" disabled={!texto.trim() || !!pendente} className="grid size-9 place-items-center rounded-lg bg-brand text-white disabled:opacity-40"><ArrowUp size={16} /></button>
      </form>
    </div>
  )
}
