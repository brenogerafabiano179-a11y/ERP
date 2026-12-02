import { redirect } from 'next/navigation'
import { obterAdmin } from '@/server/admin'
import { Marca } from '@/components/marca'
import { FormEntrarAdmin } from './form'

export const metadata = { title: 'Painel Growthfy' }

export default async function Page() {
  if (await obterAdmin()) redirect('/admin')
  return (
    <main className="grid min-h-screen place-items-center bg-[#0b1512] px-4">
      <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#101c18] p-7 text-white shadow-2xl">
        <div className="mb-6 [&_*]:!text-white"><Marca /></div>
        <h1 className="text-[18px] font-semibold">Painel interno</h1>
        <p className="mb-5 mt-1 text-[13px] text-white/60">Acesso restrito à equipe Growthfy. Separado das contas dos clientes.</p>
        <FormEntrarAdmin />
      </div>
    </main>
  )
}
