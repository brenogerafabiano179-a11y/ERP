import { notFound, redirect } from 'next/navigation'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { Cabecalho } from '@/components/ui/base'
import { EditorVenda, type DocInicial } from '../../editor'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const ctx = await exigirPagina('vendas', 'editar')
  const d = await ler(ctx, async (db) => {
    const v = await db.um<DocInicial & { numero: number; status: string }>('select * from vendas where id = $1', [id])
    if (!v) return null
    const itens = await db.q<{ produto_id: string | null; descricao: string; quantidade: number; preco_unit: number; desconto: number }>('select produto_id, descricao, quantidade, preco_unit, desconto from venda_itens where venda_id = $1', [id])
    return { v: { ...v, itens }, ...(await listasApoio(db, { clientes: true, colaboradores: true, produtos: true })) }
  })
  if (!d) notFound()
  if (['faturado', 'cancelado'].includes(d.v.status)) redirect(`/vendas/${id}`)
  return (
    <>
      <Cabecalho voltar={{ href: `/vendas/${id}`, rotulo: `Nº ${d.v.numero}` }} titulo={`Editar ${d.v.tipo === 'orcamento' ? 'orçamento' : 'pedido'} nº ${d.v.numero}`} />
      <EditorVenda inicial={d.v} clientes={d.clientes} vendedores={d.colaboradores} produtos={d.produtos} vocCliente={ctx.seg.vocabulario.cliente} permiteNegativo={Boolean(ctx.empresa.config?.estoque_negativo)} />
    </>
  )
}
