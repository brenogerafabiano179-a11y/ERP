'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cx } from '@/components/ui/base'

export function NavAdmin({ itens }: { itens: { href: string; rotulo: string }[] }) {
  const p = usePathname()
  return <nav className="flex gap-1 overflow-x-auto lg:flex-col">{itens.map((i) => {
    const ativo = i.href === '/admin' ? p === '/admin' : p.startsWith(i.href)
    return <Link key={i.href} href={i.href} className={cx('whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px]', ativo ? 'bg-white/10 font-medium text-white' : 'text-white/65 hover:bg-white/5 hover:text-white')}>{i.rotulo}</Link>
  })}</nav>
}
