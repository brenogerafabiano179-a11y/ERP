import { redirect } from 'next/navigation'
import { obterContexto } from '@/server/auth'

export default async function Raiz() {
  const ctx = await obterContexto()
  redirect(!ctx ? '/entrar' : ctx.empresa?.onboarding_ok ? '/inicio' : '/onboarding')
}
