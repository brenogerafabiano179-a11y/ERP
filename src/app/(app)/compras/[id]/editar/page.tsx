import { notFound, redirect } from 'next/navigation'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { Cabecalho } from '@/components/ui/base'
import { EditorCompra, type CompraInicial } from '../../editor'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await exigirPagina('compras', 'editar')
  const d = await ler(ctx, async (db) => {
    const c = await db.um<CompraInicial & { numero: number; status: string }>('select id, numero, status, fornecedor_id, data::text, previsao::text, parcelas, primeiro_vencimento::text, observacoes from compras where id = $1', [id])
    if (!c) return null
    c.itens = await db.q('select produto_id, quantidade, custo_unit from compra_itens where compra_id = $1', [id])
    return { c, l: await listasApoio(db, { fornecedores: true, produtos: true }) }
  })
  if (!d) notFound()
  if (!['rascunho', 'enviado'].includes(d.c.status)) redirect(`/compras/${id}`)
  return (
    <>
      <Cabecalho titulo={`Editar compra nº ${d.c.numero}`} voltar={{ href: `/compras/${id}`, rotulo: "Compra" }} />
      <EditorCompra inicial={d.c} fornecedores={d.l.fornecedores} produtos={d.l.produtos.filter((p) => p.tipo === 'produto' && p.controla_estoque)} />
    </>
  )
}
