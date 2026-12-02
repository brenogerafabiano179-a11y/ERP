import { notFound, redirect } from 'next/navigation'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { Cabecalho } from '@/components/ui/base'
import { EditorOS, type OSInicial } from '../../editor'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await exigirPagina('servicos', 'editar')
  const d = await ler(ctx, async (db) => {
    const o = await db.um<OSInicial & { numero: number; status: string }>(
      'select id, numero, status, pessoa_id, responsavel_id, objeto, problema, diagnostico, prioridade, agendada_para, previsao::text, campos from ordens_servico where id = $1', [id])
    if (!o) return null
    o.itens = await db.q('select produto_id, descricao, quantidade, preco_unit from os_itens where os_id = $1', [id])
    return { o, l: await listasApoio(db, { clientes: true, colaboradores: true, produtos: true }) }
  })
  if (!d) notFound()
  if (['faturada', 'cancelada'].includes(d.o.status)) redirect(`/servicos/${id}`)
  const voc = ctx.seg.vocabulario
  return (
    <>
      <Cabecalho titulo={`Editar ${voc.os.toLowerCase()} nº ${d.o.numero}`} voltar={{ href: `/servicos/${id}`, rotulo: voc.os }} />
      <EditorOS inicial={d.o} clientes={d.l.clientes} colaboradores={d.l.colaboradores} produtos={d.l.produtos} voc={voc} camposSeg={ctx.seg.campos.os ?? []} />
    </>
  )
}
