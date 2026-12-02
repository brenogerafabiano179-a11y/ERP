import { sistema } from '@/server/db'
import { hashToken, obterContexto } from '@/server/auth'
import { MolduraAuth } from '../../moldura'
import { FormConvite } from './form'

export const metadata = { title: 'Aceitar convite' }

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const c = await sistema((db) => db.um<{ email: string; empresa: string; existe: boolean }>(
    `select c.email, coalesce(e.fantasia, e.razao_social) empresa, exists(select 1 from usuarios u where u.email = c.email) existe
     from convites c join empresas e on e.id = c.empresa_id where c.token_hash = $1 and c.aceito_em is null and c.expira_em > now()`, [hashToken(token)]))
  const ctx = await obterContexto()
  if (!c) return <MolduraAuth titulo="Convite inválido" descricao="Este link expirou ou já foi usado. Peça um novo convite ao administrador da empresa."><span /></MolduraAuth>
  return (
    <MolduraAuth titulo={`Entrar em ${c.empresa}`} descricao={`Convite para ${c.email}.`}>
      <FormConvite token={token} existe={c.existe} logadoComoConvidado={ctx?.usuario.email === c.email} />
    </MolduraAuth>
  )
}
