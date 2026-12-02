'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { cx } from './base'

export type Opcao = { valor: string; rotulo: string; detalhe?: string }

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Seleção com busca, acessível pelo teclado. */
export function Combobox({ opcoes, valor, aoMudar, placeholder = 'Selecione…', vazio = 'Nada encontrado', invalido, name, rodape, autoFocus }: {
  opcoes: Opcao[]; valor: string | null; aoMudar: (v: string | null, o?: Opcao) => void; placeholder?: string; vazio?: string
  invalido?: boolean; name?: string; rodape?: React.ReactNode; autoFocus?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [q, setQ] = useState('')
  const [ativo, setAtivo] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)
  // Fora de modais a lista é desenhada sobre a página (portal + posição fixa), para não ser cortada
  // por tabelas com rolagem horizontal. Dentro de <dialog> fica no lugar (o modal já é camada superior).
  const [flutuante, setFlutuante] = useState<{ top: number; left: number; width: number; acima: boolean } | null>(null)
  const sel = opcoes.find((o) => o.valor === valor)
  const lista = useMemo(() => {
    const t = norm(q.trim())
    return (t ? opcoes.filter((o) => norm(o.rotulo + ' ' + (o.detalhe ?? '')).includes(t)) : opcoes).slice(0, 60)
  }, [q, opcoes])
  useEffect(() => {
    const f = (e: MouseEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !listaRef.current?.contains(t)) setAberto(false) }
    document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f)
  }, [])
  useLayoutEffect(() => {
    if (!aberto || !ref.current || ref.current.closest('dialog')) { setFlutuante(null); return }
    const medir = () => {
      const r = ref.current!.getBoundingClientRect()
      const acima = r.bottom + 270 > window.innerHeight && r.top > 270
      setFlutuante({ top: acima ? r.top - 4 : r.bottom + 4, left: r.left, width: Math.max(r.width, 240), acima })
    }
    medir()
    window.addEventListener('scroll', medir, true); window.addEventListener('resize', medir)
    return () => { window.removeEventListener('scroll', medir, true); window.removeEventListener('resize', medir) }
  }, [aberto])
  useEffect(() => setAtivo(0), [q])
  function escolher(o: Opcao) { aoMudar(o.valor, o); setAberto(false); setQ('') }
  return (
    <div ref={ref} className="relative">
      {name && <input type="hidden" name={name} value={valor ?? ''} />}
      <div className={cx('flex h-8 items-center rounded-md border bg-surface shadow-card focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/15', invalido ? 'border-bad' : 'border-line-strong')}>
        <input role="combobox" aria-expanded={aberto} aria-invalid={invalido} autoFocus={autoFocus}
          value={aberto ? q : sel?.rotulo ?? ''} placeholder={sel ? sel.rotulo : placeholder}
          onFocus={() => setAberto(true)} onClick={() => setAberto(true)} onChange={(e) => { setQ(e.target.value); setAberto(true) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (!aberto) setAberto(true); else setAtivo((a) => Math.min(a + 1, lista.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => Math.max(a - 1, 0)) }
            else if (e.key === 'Enter' && aberto && lista[ativo]) { e.preventDefault(); escolher(lista[ativo]) }
            else if (e.key === 'Escape') setAberto(false)
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[13.5px] outline-none placeholder:text-ink-4" />
        <button type="button" tabIndex={-1} aria-label="Abrir lista" onClick={() => setAberto((a) => !a)} className="mr-1 grid size-6 place-items-center rounded text-ink-4 hover:text-ink"><ChevronDown size={14} /></button>
      </div>
      {aberto && (() => {
        const conteudo = (
          <div ref={listaRef} role="listbox" style={flutuante ? { position: 'fixed', top: flutuante.top, left: flutuante.left, width: flutuante.width, transform: flutuante.acima ? 'translateY(-100%)' : undefined } : undefined}
            className={cx('z-50 max-h-64 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-pop animate-in', !flutuante && 'absolute left-0 right-0 top-full mt-1')}>
            {lista.length ? lista.map((o, i) => (
              <button type="button" key={o.valor} role="option" aria-selected={o.valor === valor} onMouseEnter={() => setAtivo(i)} onClick={() => escolher(o)}
                className={cx('flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px]', i === ativo && 'bg-subtle')}>
                <span className="min-w-0"><span className="block truncate text-ink">{o.rotulo}</span>{o.detalhe && <span className="block truncate text-[11.5px] text-ink-3">{o.detalhe}</span>}</span>
                {o.valor === valor && <Check size={14} className="shrink-0 text-brand" />}
              </button>
            )) : <p className="px-2 py-3 text-center text-[12.5px] text-ink-3">{vazio}</p>}
            {rodape && <div className="mt-1 border-t border-line pt-1">{rodape}</div>}
          </div>
        )
        return flutuante ? createPortal(conteudo, document.body) : conteudo
      })()}
    </div>
  )
}
