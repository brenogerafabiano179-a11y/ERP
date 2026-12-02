import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { hoje } from '@/server/servicos/financeiro'
import { Cabecalho } from '@/components/ui/base'
import { EditorCompra } from '../editor'

export const metadata = { title: 'Nova compra' }

export default async function Page() {
  const ctx = await exigirPagina('compras', 'criar')
  const l = await ler(ctx, (db) => listasApoio(db, { fornecedores: true, produtos: true }))
  return (
    <>
      <Cabecalho titulo="Nova compra" voltar={{ href: "/compras", rotulo: "Compras" }} />
      <EditorCompra inicial={{ data: hoje() }} fornecedores={l.fornecedores} produtos={l.produtos.filter((p) => p.tipo === 'produto' && p.controla_estoque)} />
    </>
  )
}
