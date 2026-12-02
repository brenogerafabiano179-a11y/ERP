import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao } from '@/components/ui/base'
import { FormEmpresa } from '../formularios'

export const metadata = { title: 'Empresa' }

export default async function Page() {
  const ctx = await exigirPagina('config')
  const e = await ler(ctx, (db) => db.um<Record<string, unknown>>('select * from empresas where id = app_empresa()'))
  return (
    <>
      <Cabecalho titulo="Dados da empresa" descricao="Usados em documentos, orçamentos e na emissão fiscal." />
      <Cartao><FormEmpresa e={e!} editavel={pode(ctx, 'config', 'administrar')} /></Cartao>
    </>
  )
}
