import Link from 'next/link'
import { Marca } from '@/components/marca'
import { VERSAO_TERMOS } from '@/lib/legal'

export default function Layout({ children }: { children: React.ReactNode }) {
  const [a, m, d] = VERSAO_TERMOS.split('-')
  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-line bg-surface"><div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4"><Link href="/entrar"><Marca /></Link>
        <nav className="flex gap-4 text-[13px] text-ink-3"><Link href="/termos" className="hover:text-ink">Termos de uso</Link><Link href="/privacidade" className="hover:text-ink">Privacidade</Link></nav></div></header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <article className="legal text-[14.5px] leading-relaxed text-ink-2 [&_h1]:mb-1 [&_h1]:text-[26px] [&_h1]:font-semibold [&_h1]:text-ink [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mb-1.5 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
          <p className="mt-10 border-t border-line pt-4 text-[12.5px] text-ink-4">Versão vigente desde {d}/{m}/{a}.</p>
        </article>
      </main>
    </div>
  )
}
