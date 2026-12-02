'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { Command } from 'cmdk'
import {
  LayoutDashboard, Sparkles, KanbanSquare, FileText, ShoppingBag, Users, Wrench, FolderKanban, Package, Truck, Tag, Factory,
  ArrowDownLeft, ArrowUpRight, LineChart, PieChart, IdCard, Settings, Search, Menu, X, ChevronsUpDown, LogOut, Check, Plus, type LucideIcon,
} from 'lucide-react'
import { Marca } from '@/components/marca'
import { Avatar, cx } from '@/components/ui/base'
import { sair, trocarEmpresa } from '../(publico)/acoes'

const ICONES: Record<string, LucideIcon> = {
  LayoutDashboard, Sparkles, KanbanSquare, FileText, ShoppingBag, Users, Wrench, FolderKanban, Package, Truck, Tag, Factory,
  ArrowDownLeft, ArrowUpRight, LineChart, PieChart, IdCard, Settings,
}

type Grupo = { titulo: string | null; itens: { href: string; rotulo: string; icone: string }[] }

const ATALHOS = [
  { rotulo: 'Novo orçamento', href: '/vendas/novo?tipo=orcamento' },
  { rotulo: 'Novo pedido de venda', href: '/vendas/novo?tipo=pedido' },
  { rotulo: 'Nova conta a receber', href: '/financeiro?tipo=receber&novo=1' },
  { rotulo: 'Nova conta a pagar', href: '/financeiro?tipo=pagar&novo=1' },
  { rotulo: 'Nova ordem de serviço', href: '/servicos/nova' },
  { rotulo: 'Nova compra', href: '/compras/nova' },
]

export function Shell({ grupos, usuario, perfil, empresa, empresas, aviso, avisoTom, children }: {
  grupos: Grupo[]; usuario: { nome: string; email: string }; perfil: string
  empresa: { id: string; nome: string; plano: string }; empresas: { id: string; nome: string }[]
  aviso: ReactNode; avisoTom: 'info' | 'erro'; children: ReactNode
}) {
  const path = usePathname(); const sp = useSearchParams(); const router = useRouter()
  const [menu, setMenu] = useState(false)
  const [paleta, setPaleta] = useState(false)
  const [trocar, setTrocar] = useState(false)

  useEffect(() => { setMenu(false) }, [path, sp])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaleta((p) => !p) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])

  const ativo = (href: string) => {
    const [p, q] = href.split('?')
    if (q) { const [k, v] = q.split('='); return path === p && sp.get(k) === v }
    return path === p || (p !== '/inicio' && path.startsWith(p + '/'))
  }

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="relative px-3 pt-3">
        <button onClick={() => setTrocar(!trocar)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-subtle">
          <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand text-[12px] font-semibold text-white">{empresa.nome.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-ink">{empresa.nome}</span>
            <span className="block truncate text-[11.5px] text-ink-3">{empresa.plano || 'Sem plano'}</span>
          </span>
          <ChevronsUpDown size={14} className="text-ink-4" />
        </button>
        {trocar && (
          <div className="absolute left-3 right-3 top-full z-30 mt-1 rounded-lg border border-line bg-surface p-1 shadow-pop animate-in">
            {empresas.map((e) => (
              <button key={e.id} onClick={() => e.id !== empresa.id && trocarEmpresa({ empresa_id: e.id })}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[13px] hover:bg-subtle">
                <span className="truncate">{e.nome}</span>{e.id === empresa.id && <Check size={14} className="text-brand" />}
              </button>
            ))}
            <div className="my-1 border-t border-line" />
            <Link href="/onboarding/nova" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-ink-2 hover:bg-subtle"><Plus size={14} /> Nova empresa</Link>
          </div>
        )}
      </div>
      <button onClick={() => setPaleta(true)} className="mx-3 mt-3 flex items-center gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-[12.5px] text-ink-3 shadow-card hover:border-line-strong">
        <Search size={13} /> Buscar ou ir para… <kbd className="ml-auto rounded border border-line bg-subtle px-1 text-[10.5px] text-ink-4">Ctrl K</kbd>
      </button>
      <div className="mt-3 flex-1 overflow-y-auto px-3 pb-4">
        {grupos.map((g, gi) => (
          <div key={gi} className="mb-3">
            {g.titulo && <p className="px-2 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-4">{g.titulo}</p>}
            {g.itens.map((i) => {
              const I = ICONES[i.icone] ?? LayoutDashboard
              const on = ativo(i.href)
              return (
                <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}
                  className={cx('group flex items-center gap-2.5 rounded-md px-2 py-[5px] text-[13px] transition-colors',
                    on ? 'bg-surface font-medium text-ink shadow-card ring-1 ring-line' : 'text-ink-2 hover:bg-subtle hover:text-ink')}>
                  <I size={15} className={on ? 'text-brand' : 'text-ink-4 group-hover:text-ink-3'} strokeWidth={1.9} />{i.rotulo}
                </Link>
              )
            })}
          </div>
        ))}
      </div>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-1 rounded-lg">
          <Link href="/conta" title="Minha conta" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-subtle">
            <Avatar nome={usuario.nome} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-medium text-ink">{usuario.nome}</span>
              <span className="block truncate text-[11.5px] text-ink-3">{perfil}</span>
            </span>
          </Link>
          <form action={sair}><button title="Sair" aria-label="Sair" className="rounded-md p-1.5 text-ink-3 hover:bg-subtle hover:text-ink"><LogOut size={15} /></button></form>
        </div>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr] print:block">
      <aside className="print:hidden sticky top-0 hidden h-screen border-r border-line bg-[#fbfcfd] lg:block">{nav}</aside>
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] bg-[#fbfcfd] shadow-pop animate-slide">{nav}</aside>
        </div>
      )}
      <div className="min-w-0">
        <div className="print:hidden sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface/85 px-4 py-2.5 backdrop-blur lg:hidden">
          <button onClick={() => setMenu(true)} aria-label="Abrir menu" className="rounded-md p-1.5 hover:bg-subtle"><Menu size={18} /></button>
          <Marca />
          <button onClick={() => setPaleta(true)} aria-label="Buscar" className="rounded-md p-1.5 hover:bg-subtle"><Search size={18} /></button>
        </div>
        {aviso && (
          <div className={cx('print:hidden border-b px-5 py-2 text-[12.5px]', avisoTom === 'erro' ? 'border-bad/20 bg-bad-bg text-bad' : 'border-info/15 bg-info-bg text-info')}>{aviso}</div>
        )}
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7 animate-in">{children}</main>
      </div>

      {paleta && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 p-4 pt-[12vh] backdrop-blur-[2px]" onClick={() => setPaleta(false)}>
          <Command label="Busca rápida" className="w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface shadow-pop animate-in" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search size={15} className="text-ink-4" />
              <Command.Input autoFocus placeholder="Ir para uma tela ou criar algo…" className="h-11 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-4" />
              <button onClick={() => setPaleta(false)} aria-label="Fechar"><X size={15} className="text-ink-4" /></button>
            </div>
            <Command.List className="max-h-[50vh] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-6 text-center text-[13px] text-ink-3">Nada encontrado.</Command.Empty>
              <Command.Group heading="Criar" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:text-ink-4">
                {ATALHOS.map((a) => (
                  <Command.Item key={a.href} onSelect={() => { setPaleta(false); router.push(a.href) }} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-[13px] aria-selected:bg-subtle">
                    <Plus size={14} className="text-ink-4" />{a.rotulo}
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Ir para" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:text-ink-4">
                {grupos.flatMap((g) => g.itens).map((i) => {
                  const I = ICONES[i.icone] ?? LayoutDashboard
                  return (
                    <Command.Item key={i.href} onSelect={() => { setPaleta(false); router.push(i.href) }} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-[13px] aria-selected:bg-subtle">
                      <I size={14} className="text-ink-4" />{i.rotulo}
                    </Command.Item>
                  )
                })}
              </Command.Group>
            </Command.List>
          </Command>
        </div>
      )}
    </div>
  )
}
