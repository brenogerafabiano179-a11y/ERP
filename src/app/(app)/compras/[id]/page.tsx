import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoLink, Cabecalho, Cartao, CartaoTitulo, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, dataHora, moeda, numero } from '@/lib/formato'
import { acaoCompra } from '../acoes'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await exigirPagina('compras')
  const d = await ler(ctx, async (db) => {
    const c = await db.um<{ id: string; numero: number; status: string; fornecedor_id: string; fornecedor: string; data: string; previsao: string | null; total: number; parcelas: number; primeiro_vencimento: string | null; observacoes: string | null; recebido_em: string | null; criado_por: string | null }>(
      `select c.*, p.nome fornecedor, u.nome criado_por from compras c join pessoas p on p.id = c.fornecedor_id left join usuarios u on u.id = c.criado_por where c.id = $1`, [id])
    if (!c) return null
    const itens = await db.q<{ produto: string; unidade: string; quantidade: number; custo_unit: number; total: number }>(
      'select p.nome produto, p.unidade, i.quantidade, i.custo_unit, i.total from compra_itens i join produtos p on p.id = i.produto_id where i.compra_id = $1', [id])
    const titulos = await db.q<{ id: string; parcela: number; total_parcelas: number; vencimento: string; valor: number; status: string }>(
      `select id, parcela, total_parcelas, vencimento, valor, status from lancamentos where origem_tipo = 'compra' and origem_id = $1 order by parcela`, [id])
    return { c, itens, titulos }
  })
  if (!d) notFound()
  const { c } = d
  const aberta = ['rascunho', 'enviado'].includes(c.status)
  return (
    <>
      <Cabecalho titulo={<span className="flex items-center gap-3">Compra nº {c.numero} <SeloStatus status={c.status} /></span>} descricao={`${c.fornecedor} · ${data(c.data)}`}
        voltar={{ href: '/compras', rotulo: 'Compras' }}
        acoes={aberta && <>
          {pode(ctx, 'compras', 'editar') && <BotaoLink href={`/compras/${c.id}/editar`}><Pencil size={14} /> Editar</BotaoLink>}
          {pode(ctx, 'compras', 'editar') && c.status === 'rascunho' && <BotaoConfirmar acao={acaoCompra} entrada={{ id: c.id, acao: 'enviar' as const }} titulo="Marcar como enviada ao fornecedor?" mensagem="Indica que o pedido foi feito. Ainda pode ser editado." rotulo="Marcar enviada" tamanho="md" />}
          {pode(ctx, 'compras', 'excluir') && <BotaoConfirmar acao={acaoCompra} entrada={{ id: c.id, acao: 'cancelar' as const }} titulo="Cancelar compra?" mensagem="A compra fica cancelada no histórico. Nada entra no estoque." rotulo="Cancelar" perigo tamanho="md" />}
          {pode(ctx, 'compras', 'editar') && <BotaoConfirmar acao={acaoCompra} entrada={{ id: c.id, acao: 'receber' as const }} titulo="Confirmar recebimento?"
            mensagem={`Os ${d.itens.length} item(ns) entram no estoque, o custo médio é recalculado e ${c.parcelas} conta(s) a pagar de ${moeda(c.total)} no total são criadas.`} rotulo="Receber mercadoria" rotuloConfirmar="Receber" variante="primario" tamanho="md" />}
        </>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="grid content-start gap-4">
          <Cartao>
            <CartaoTitulo titulo="Itens" />
            <Tabela>
              <thead><tr><Th>Produto</Th><Th direita>Qtd.</Th><Th direita>Custo unit.</Th><Th direita>Total</Th></tr></thead>
              <tbody>{d.itens.map((i, k) => <tr key={k}><Td className="font-medium text-ink">{i.produto}</Td><Td direita className="num">{numero(i.quantidade)} {i.unidade}</Td><Td direita className="num">{moeda(i.custo_unit)}</Td><Td direita className="num font-medium text-ink">{moeda(i.total)}</Td></tr>)}</tbody>
              <tfoot><tr><Td colSpan={3} direita className="font-medium">Total</Td><Td direita className="num text-[15px] font-semibold text-ink">{moeda(c.total)}</Td></tr></tfoot>
            </Tabela>
          </Cartao>
          {d.titulos.length > 0 && (
            <Cartao>
              <CartaoTitulo titulo="Contas a pagar geradas" />
              <Tabela>
                <thead><tr><Th>Parcela</Th><Th>Vencimento</Th><Th direita>Valor</Th><Th>Status</Th></tr></thead>
                <tbody>{d.titulos.map((t) => <tr key={t.id}><Td>{t.parcela}/{t.total_parcelas}</Td><Td>{data(t.vencimento)}</Td><Td direita className="num">{moeda(t.valor)}</Td><Td><SeloStatus status={t.status} /></Td></tr>)}</tbody>
              </Tabela>
            </Cartao>
          )}
        </div>
        <Cartao className="grid content-start gap-3 self-start p-5 text-[13px]">
          <dl className="grid gap-3">
            <div><dt className="text-[12px] text-ink-3">Fornecedor</dt><dd><Link className="hover:underline" href={`/cadastros/pessoa/${c.fornecedor_id}`}>{c.fornecedor}</Link></dd></div>
            <div><dt className="text-[12px] text-ink-3">Previsão de entrega</dt><dd>{data(c.previsao)}</dd></div>
            <div><dt className="text-[12px] text-ink-3">Pagamento</dt><dd>{c.parcelas}× · 1º vencimento {data(c.primeiro_vencimento)}</dd></div>
            {c.recebido_em && <div><dt className="text-[12px] text-ink-3">Recebida em</dt><dd>{dataHora(c.recebido_em)}</dd></div>}
            <div><dt className="text-[12px] text-ink-3">Criada por</dt><dd>{c.criado_por ?? '—'}</dd></div>
            {c.observacoes && <div><dt className="text-[12px] text-ink-3">Observações</dt><dd className="whitespace-pre-wrap">{c.observacoes}</dd></div>}
          </dl>
        </Cartao>
      </div>
    </>
  )
}
