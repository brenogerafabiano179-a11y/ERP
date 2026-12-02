import { redirect } from 'next/navigation'
import { obterContexto } from '@/server/auth'
import { Marca } from '@/components/marca'
import { SEGMENTOS } from '@/lib/segmentos'
import { MODULOS } from '@/lib/permissoes'
import { Assistente } from './assistente'
import { sair } from '../acoes'

export const metadata = { title: 'Configurar empresa' }

export default async function Page() {
  const ctx = await obterContexto()
  if (!ctx) redirect('/entrar')
  if (ctx.empresa?.onboarding_ok) redirect('/inicio')
  return (
    <main className="min-h-screen bg-bg">
      <header className="flex items-center justify-between border-b border-line bg-surface px-6 py-3">
        <Marca />
        <form action={sair}><button className="text-[13px] text-ink-3 hover:text-ink">Sair ({ctx.usuario.email})</button></form>
      </header>
      <div className="mx-auto max-w-3xl px-5 py-10">
        <Assistente nome={ctx.usuario.nome.split(' ')[0]}
          segmentos={SEGMENTOS.map((s) => ({ id: s.id, nome: s.nome, descricao: s.descricao, grupo: s.grupo, modulos: s.modulos }))}
          modulos={Object.entries(MODULOS).map(([id, m]) => ({ id, nome: m.nome, descricao: m.descricao, nucleo: m.nucleo }))} />
      </div>
    </main>
  )
}
