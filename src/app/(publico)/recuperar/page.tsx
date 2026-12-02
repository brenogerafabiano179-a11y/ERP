import Link from 'next/link'
import { MolduraAuth } from '../moldura'
import { FormRecuperar } from './form'

export const metadata = { title: 'Recuperar senha' }

export default function Page() {
  return (
    <MolduraAuth titulo="Esqueceu a senha?" descricao="Informe o e-mail da conta. Enviaremos um link para criar uma nova senha."
      rodape={<Link href="/entrar" className="font-medium text-brand hover:underline">Voltar para o login</Link>}>
      <FormRecuperar />
    </MolduraAuth>
  )
}
