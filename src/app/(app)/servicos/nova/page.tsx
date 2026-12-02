import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { Cabecalho } from '@/components/ui/base'
import { EditorOS } from '../editor'

export const metadata = { title: 'Nova ordem' }

export default async function Page({ searchParams }: { searchParams: Promise<{ pessoa?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('servicos', 'criar')
  const l = await ler(ctx, (db) => listasApoio(db, { clientes: true, colaboradores: true, produtos: true }))
  const voc = ctx.seg.vocabulario
  return (
    <>
      <Cabecalho titulo={`Novo(a) ${voc.os.toLowerCase()}`} voltar={{ href: '/servicos', rotulo: voc.oss }} />
      <EditorOS inicial={{ pessoa_id: sp.pessoa ?? null }} clientes={l.clientes} colaboradores={l.colaboradores} produtos={l.produtos} voc={voc} camposSeg={ctx.seg.campos.os ?? []} />
    </>
  )
}
