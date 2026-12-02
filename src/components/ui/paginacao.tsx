import Link from 'next/link'
import { botaoClasses } from './base'

export const POR_PAGINA = 50
export const offset = (pagina?: string) => (Math.max(1, Number(pagina) || 1) - 1) * POR_PAGINA

export function Paginacao({ total, pagina, base, params }: { total: number; pagina?: string; base: string; params: Record<string, string | undefined> }) {
  const atual = Math.max(1, Number(pagina) || 1)
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const url = (n: number) => { const p = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]); p.set('pagina', String(n)); return `${base}?${p}` }
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12.5px] text-ink-3">
      <span className="num">{total === 0 ? 'Nenhum registro' : `${(atual - 1) * POR_PAGINA + 1}–${Math.min(total, atual * POR_PAGINA)} de ${total}`}</span>
      {paginas > 1 && (
        <div className="flex gap-1.5">
          {atual > 1 ? <Link href={url(atual - 1)} className={botaoClasses('secundario', 'sm')}>Anterior</Link> : <span className={botaoClasses('secundario', 'sm', 'opacity-40')}>Anterior</span>}
          {atual < paginas ? <Link href={url(atual + 1)} className={botaoClasses('secundario', 'sm')}>Próxima</Link> : <span className={botaoClasses('secundario', 'sm', 'opacity-40')}>Próxima</span>}
        </div>
      )}
    </div>
  )
}
