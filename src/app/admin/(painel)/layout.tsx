import Link from 'next/link'
import { exigirAdminPagina, adminPode } from '@/server/admin'
import { sairAdmin } from '../acoes'
import { NavAdmin } from './nav'

export const metadata = { title: { template: '%s · Painel Growthfy', default: 'Painel Growthfy' }, robots: { index: false } }

export default async function Layout({ children }: { children: React.ReactNode }) {
  const a = await exigirAdminPagina()
  const itens = [
    ['/admin', 'Visão geral', 'ver'], ['/admin/empresas', 'Empresas', 'empresas'], ['/admin/faturas', 'Assinaturas e faturas', 'financeiro'],
    ['/admin/suporte', 'Suporte', 'suporte'], ['/admin/planos', 'Planos', 'planos'], ['/admin/config', 'Configuração global', 'config'], ['/admin/auditoria', 'Auditoria', 'config'],
  ].filter(([, , area]) => adminPode(a, area as 'ver')).map(([href, rotulo]) => ({ href, rotulo }))
  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[220px_1fr]">
      <aside className="flex flex-col border-r border-white/10 bg-[#0b1512] px-3 py-4 text-white lg:sticky lg:top-0 lg:h-screen">
        <Link href="/admin" className="mb-5 px-2 text-[14px] font-semibold">Growthfy <span className="text-white/50">· painel</span></Link>
        <NavAdmin itens={itens} />
        <div className="mt-auto border-t border-white/10 px-2 pt-3 text-[12px] text-white/60">
          <p className="truncate text-white/90">{a.nome}</p><p>{a.papel}</p>
          <form action={sairAdmin}><button className="mt-2 text-white/70 underline hover:text-white">Sair</button></form>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  )
}
