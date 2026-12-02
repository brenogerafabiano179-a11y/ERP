import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { listasApoio } from '@/server/consultas'
import { hoje, somaDias } from '@/server/servicos/financeiro'
import { Cabecalho } from '@/components/ui/base'
import { EditorVenda } from '../editor'

export const metadata = { title: 'Novo documento de venda' }

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; pessoa?: string; oportunidade?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('vendas', 'criar')
  const tipo = sp.tipo === 'orcamento' ? 'orcamento' : 'pedido'
  const l = await ler(ctx, async (db) => {
    const base = await listasApoio(db, { clientes: true, colaboradores: true, produtos: true })
    const op = sp.oportunidade && /^[0-9a-f-]{36}$/.test(sp.oportunidade)
      ? await db.um<{ id: string; titulo: string; pessoa_id: string | null; valor: number; responsavel_id: string | null }>('select id, titulo, pessoa_id, valor, responsavel_id from oportunidades where id = $1', [sp.oportunidade]) : null
    const meu = await db.um<{ id: string }>('select c.id from colaboradores c join membros m on m.id = c.membro_id where m.usuario_id = app_usuario()')
    return { ...base, op, meu: meu?.id ?? null }
  })
  const h = hoje()
  return (
    <>
      <Cabecalho voltar={{ href: `/vendas?tipo=${tipo}`, rotulo: tipo === 'orcamento' ? 'Orçamentos' : 'Pedidos' }}
        titulo={tipo === 'orcamento' ? 'Novo orçamento' : `Novo ${ctx.seg.vocabulario.pedido.toLowerCase()}`}
        descricao={l.op ? `A partir da oportunidade "${l.op.titulo}".` : undefined} />
      <EditorVenda vocCliente={ctx.seg.vocabulario.cliente} clientes={l.clientes} vendedores={l.colaboradores} produtos={l.produtos}
        permiteNegativo={Boolean(ctx.empresa.config?.estoque_negativo)}
        inicial={{
          tipo, data: h, validade: tipo === 'orcamento' ? somaDias(h, 15) : null, primeiro_vencimento: h,
          pessoa_id: l.op?.pessoa_id ?? (sp.pessoa && /^[0-9a-f-]{36}$/.test(sp.pessoa) ? sp.pessoa : null),
          vendedor_id: l.op?.responsavel_id ?? l.meu, origem_tipo: l.op ? 'oportunidade' : null, origem_id: l.op?.id ?? null,
          itens: l.op && l.op.valor > 0 ? [{ produto_id: null, descricao: l.op.titulo, quantidade: 1, preco_unit: l.op.valor, desconto: 0 }] : undefined,
        }} />
    </>
  )
}
