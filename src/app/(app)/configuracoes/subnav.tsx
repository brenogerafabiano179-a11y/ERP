'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/base'

export function SubNav({ itens }: { itens: { href: string; rotulo: string }[] }) {
  const p = usePathname()
  return (
    <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-6 lg:flex-col lg:self-start" aria-label="Configurações">
      <p className="mb-2 hidden px-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4 lg:block">Configurações</p>
      {itens.map((i) => (
        <Link key={i.href} href={i.href} className={cx('whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] transition-colors',
          p === i.href ? 'bg-surface font-medium text-ink shadow-card ring-1 ring-line' : 'text-ink-3 hover:bg-subtle hover:text-ink')}>{i.rotulo}</Link>
      ))}
    </nav>
  )
}
