import Link from 'next/link'
import { MolduraAuth } from '../moldura'
import { FormCadastro } from './form'

export const metadata = { title: 'Criar conta' }

export default function Page() {
  return (
    <MolduraAuth titulo="Crie sua conta" descricao="7 dias grátis com todos os recursos do plano Profissional. Sem cartão."
      rodape={<>Já tem conta? <Link href="/entrar" className="font-medium text-brand hover:underline">Entrar</Link></>}>
      <FormCadastro />
    </MolduraAuth>
  )
}
