import Link from 'next/link'
import { redirect } from 'next/navigation'
import { obterContexto } from '@/server/auth'
import { MolduraAuth } from '../moldura'
import { FormEntrar } from './form'

export const metadata = { title: 'Entrar' }

export default async function Page() {
  const ctx = await obterContexto()
  if (ctx) redirect(ctx.empresa ? '/inicio' : '/onboarding')
  return (
    <MolduraAuth titulo="Entrar na sua conta" descricao="Use o e-mail e a senha cadastrados."
      rodape={<>Ainda não tem conta? <Link href="/cadastro" className="font-medium text-brand hover:underline">Comece o teste grátis de 7 dias</Link></>}>
      <FormEntrar />
    </MolduraAuth>
  )
}
