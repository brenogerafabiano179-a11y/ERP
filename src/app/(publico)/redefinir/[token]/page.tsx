import Link from 'next/link'
import { tokenRedefinicaoValido } from '@/server/contas'
import { MolduraAuth } from '../../moldura'
import { FormRedefinir } from './form'

export const metadata = { title: 'Nova senha' }

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const ok = token.length >= 20 && token.length <= 100 ? await tokenRedefinicaoValido(token) : null
  if (!ok) return (
    <MolduraAuth titulo="Link inválido ou expirado" descricao="Os links de redefinição valem por 1 hora e só podem ser usados uma vez.">
      <Link href="/recuperar" className="font-medium text-brand hover:underline">Pedir um novo link</Link>
    </MolduraAuth>
  )
  return (
    <MolduraAuth titulo="Criar nova senha" descricao={`Conta ${ok.email}. Depois de salvar, todas as sessões abertas serão encerradas.`}>
      <FormRedefinir token={token} />
    </MolduraAuth>
  )
}
