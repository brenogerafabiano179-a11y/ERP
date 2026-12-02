import type { ReactNode } from 'react'
import { Marca } from '@/components/marca'

export function MolduraAuth({ titulo, descricao, children, rodape }: { titulo: string; descricao?: string; children: ReactNode; rodape?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_520px]">
      <section className="relative hidden overflow-hidden bg-[#0c1a17] lg:block">
        <div className="absolute inset-0 opacity-[0.5]" style={{ backgroundImage: 'radial-gradient(circle at 20% 15%, rgb(11 122 95 / .55), transparent 45%), radial-gradient(circle at 85% 80%, rgb(23 92 211 / .25), transparent 40%)' }} />
        <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgb(255 255 255 / .04) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / .04) 1px, transparent 1px)', backgroundSize: '44px 44px' }} />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <Marca claro />
          <div className="max-w-lg">
            <p className="text-[34px] font-semibold leading-[1.15] tracking-[-0.02em]">A gestão inteira da empresa, configurada para o seu tipo de negócio.</p>
            <ul className="mt-8 grid gap-3 text-[14px] text-white/75">
              {['Vendas, financeiro, estoque e serviços conectados', 'Dados de cada empresa isolados no banco de dados', 'Módulos e vocabulário do seu segmento desde o primeiro acesso'].map((t) => (
                <li key={t} className="flex items-center gap-3"><span className="size-1.5 rounded-full bg-[#4fd1a5]" />{t}</li>
              ))}
            </ul>
          </div>
          <p className="text-[12px] text-white/40">© {new Date().getFullYear()} Growthfy Tech</p>
        </div>
      </section>
      <section className="flex items-center justify-center bg-surface px-6 py-12">
        <div className="w-full max-w-sm animate-in">
          <div className="mb-8 lg:hidden"><Marca /></div>
          <h1 className="text-[22px] font-semibold tracking-[-0.01em]">{titulo}</h1>
          {descricao && <p className="mt-1.5 text-[13.5px] text-ink-3">{descricao}</p>}
          <div className="mt-7">{children}</div>
          {rodape && <div className="mt-6 text-[13px] text-ink-3">{rodape}</div>}
        </div>
      </section>
    </main>
  )
}
