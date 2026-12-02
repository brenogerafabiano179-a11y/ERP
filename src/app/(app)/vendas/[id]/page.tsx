import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pencil, Printer } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Aviso, BotaoLink, Cabecalho, Cartao, CartaoTitulo, Selo, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, dataHora, documento, moeda, numero } from '@/lib/formato'
import { hoje } from '@/server/servicos/financeiro'
import { acaoVenda } from '../acoes'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const ctx = await exigirPagina('vendas')
  const voc = ctx.seg.vocabulario
  const verCusto = pode(ctx, 'financeiro') || pode(ctx, 'vendas', 'administrar')
  const d = await ler(ctx, async (db) => {
    const v = await db.um<Record<string, never> & { id: string; numero: number; tipo: string; status: string; data: string; validade: string | null; subtotal: number; desconto: number; total: number;
      forma_pagamento: string | null; parcelas: number; primeiro_vencimento: string | null; observacoes: string | null; faturado_em: string | null; cancelado_em: string | null;
      motivo_cancelamento: string | null; origem_tipo: string | null; origem_id: string | null; pessoa_id: string | null; cliente: string | null; cliente_doc: string | null; vendedor: string | null; criado_em: string }>(
      `select v.*, p.nome cliente, p.documento cliente_doc, c.nome vendedor from vendas v left join pessoas p on p.id = v.pessoa_id left join colaboradores c on c.id = v.vendedor_id where v.id = $1`, [id])
    if (!v) return null
    const itens = await db.q<{ id: string; descricao: string; quantidade: number; preco_unit: number; desconto: number; total: number; custo_unit: number; tipo: string | null; unidade: string | null }>(
      `select vi.*, p.tipo, p.unidade from venda_itens vi left join produtos p on p.id = vi.produto_id where vi.venda_id = $1 order by vi.descricao`, [id])
    const titulos = pode(ctx, 'financeiro') ? await db.q<{ id: string; descricao: string; vencimento: string; valor: number; status: string; pago_em: string | null; tipo: string }>(
      `select id, descricao, vencimento, valor, status, pago_em, tipo from lancamentos where origem_id = $1 and origem_tipo in ('venda','estorno') order by parcela, vencimento`, [id]) : []
    const comissoes = await db.q<{ nome: string; valor: number; percentual: number; status: string }>(`select c.nome, cm.valor, cm.percentual, cm.status from comissoes cm join colaboradores c on c.id = cm.colaborador_id where cm.venda_id = $1`, [id])
    const hist = await db.q<{ acao: string; criado_em: string; nome: string | null }>(`select a.acao, a.criado_em, u.nome from auditoria a left join usuarios u on u.id = a.usuario_id where a.entidade_id = $1 order by a.criado_em`, [id])
    return { v, itens, titulos, comissoes, hist }
  })
  if (!d) notFound()
  const { v } = d
  const ehOrc = v.tipo === 'orcamento'
  const editavel = !['faturado', 'cancelado'].includes(v.status) && pode(ctx, 'vendas', 'editar')
  const custo = d.itens.reduce((s, i) => s + i.custo_unit * i.quantidade, 0)
  const margem = v.total > 0 ? ((v.total - custo) / v.total) * 100 : 0
  const ACOES_HIST: Record<string, string> = { criar: 'Criado', editar: 'Editado', enviar: 'Marcado como enviado', aprovar: 'Aprovado', recusar: 'Recusado', faturar: 'Faturado', cancelar: 'Cancelado' }

  return (
    <>
      <Cabecalho voltar={{ href: `/vendas?tipo=${v.tipo}`, rotulo: ehOrc ? 'Orçamentos' : 'Pedidos' }}
        titulo={<span className="flex items-center gap-3">{ehOrc ? 'Orçamento' : voc.pedido} nº {v.numero} <SeloStatus status={v.status} /></span>}
        descricao={`${v.cliente ?? 'Sem cliente'} · ${data(v.data)}${v.vendedor ? ` · vendedor ${v.vendedor}` : ''}`}
        acoes={<>
          <BotaoLink href={`/vendas/${v.id}/imprimir`}><Printer size={14} /> Imprimir</BotaoLink>
          {editavel && <BotaoLink href={`/vendas/${v.id}/editar`}><Pencil size={14} /> Editar</BotaoLink>}
          {ehOrc && v.status === 'rascunho' && pode(ctx, 'vendas', 'editar') && <BotaoConfirmar acao={acaoVenda} entrada={{ id: v.id, acao: 'enviar' }} tamanho="md" titulo="Marcar como enviado" mensagem="Use depois de enviar o orçamento ao cliente (impresso, PDF ou WhatsApp)." rotulo="Marcar enviado" />}
          {ehOrc && ['rascunho', 'enviado'].includes(v.status) && pode(ctx, 'vendas', 'editar') && <>
            <BotaoConfirmar acao={acaoVenda} entrada={{ id: v.id, acao: 'recusar' }} tamanho="md" titulo="Cliente recusou" mensagem="O orçamento fica registrado como recusado." rotulo="Recusado" />
            <BotaoConfirmar acao={acaoVenda} entrada={{ id: v.id, acao: 'aprovar' }} tamanho="md" variante="primario" titulo="Aprovar orçamento" mensagem="O orçamento vira pedido, com a mesma numeração, pronto para faturar." rotulo="Aprovar" />
          </>}
          {!ehOrc && v.status === 'aprovado' && pode(ctx, 'vendas', 'editar') && (
            <BotaoConfirmar acao={acaoVenda} entrada={{ id: v.id, acao: 'faturar' }} tamanho="md" variante="primario" titulo="Faturar pedido" rotuloConfirmar="Faturar"
              mensagem={<ul className="grid list-disc gap-1 pl-4"><li>Baixa o estoque dos produtos</li><li>Gera {v.parcelas > 1 ? `${v.parcelas} parcelas` : 'a conta'} a receber de {moeda(v.total)}{['Pix', 'Dinheiro', 'Cartão de débito'].includes(v.forma_pagamento ?? '') ? ' (já paga, à vista)' : ''}</li><li>Calcula a comissão do vendedor</li></ul>} rotulo="Faturar" />
          )}
          {v.status !== 'cancelado' && pode(ctx, 'vendas', 'excluir') && (
            <BotaoConfirmar acao={acaoVenda} entrada={{ id: v.id, acao: 'cancelar' }} tamanho="md" variante="fantasma" perigo pedirMotivo titulo="Cancelar" rotuloConfirmar="Cancelar documento"
              mensagem={v.status === 'faturado' ? 'O estoque volta, as parcelas em aberto são canceladas e valores já recebidos viram um estorno a pagar ao cliente. Tudo fica registrado.' : 'O documento fica cancelado no histórico.'} rotulo="Cancelar" />
          )}
        </>} />

      {v.status === 'cancelado' && <div className="mb-4"><Aviso tom="erro" titulo={`Cancelado em ${dataHora(v.cancelado_em)}`}>Motivo: {v.motivo_cancelamento}</Aviso></div>}
      {ehOrc && v.validade && v.validade < hoje() && ['rascunho', 'enviado'].includes(v.status) && <div className="mb-4"><Aviso tom="aviso">Este orçamento venceu em {data(v.validade)}.</Aviso></div>}

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-4">
          <Cartao>
            <CartaoTitulo titulo="Itens" />
            <Tabela>
              <thead><tr><Th>Descrição</Th><Th direita>Qtd.</Th><Th direita>Preço un.</Th><Th direita>Desconto</Th><Th direita>Total</Th></tr></thead>
              <tbody>
                {d.itens.map((i) => (
                  <tr key={i.id}><Td className="text-ink">{i.descricao}{i.tipo === 'servico' && <span className="ml-2"><Selo tom="info">Serviço</Selo></span>}</Td>
                    <Td direita>{numero(i.quantidade)} {i.unidade ?? ''}</Td><Td direita>{moeda(i.preco_unit)}</Td><Td direita>{i.desconto ? moeda(i.desconto) : '—'}</Td><Td direita className="font-medium text-ink">{moeda(i.total)}</Td></tr>
                ))}
              </tbody>
            </Tabela>
            <dl className="ml-auto grid w-full max-w-xs gap-1.5 px-4 py-3 text-[13px]">
              <div className="flex justify-between"><dt className="text-ink-3">Subtotal</dt><dd className="num">{moeda(v.subtotal)}</dd></div>
              {v.desconto > 0 && <div className="flex justify-between"><dt className="text-ink-3">Desconto</dt><dd className="num">− {moeda(v.desconto)}</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 text-[15px] font-semibold"><dt>Total</dt><dd className="num">{moeda(v.total)}</dd></div>
              {verCusto && <div className="flex justify-between text-[12px] text-ink-3"><dt>Margem bruta</dt><dd className="num">{margem.toFixed(1)}% · {moeda(v.total - custo)}</dd></div>}
            </dl>
          </Cartao>
          {d.titulos.length > 0 && (
            <Cartao>
              <CartaoTitulo titulo="Financeiro gerado" descricao="Contas a receber criadas no faturamento" acoes={<Link href="/financeiro?tipo=receber" className="text-[12.5px] font-medium text-brand hover:underline">Abrir contas a receber →</Link>} />
              <Tabela><thead><tr><Th>Parcela</Th><Th>Vencimento</Th><Th>Situação</Th><Th direita>Valor</Th></tr></thead>
                <tbody>{d.titulos.map((t) => (
                  <tr key={t.id}><Td className="text-ink">{t.descricao}{t.tipo === 'pagar' && <span className="ml-2"><Selo tom="erro">Estorno</Selo></span>}</Td><Td>{data(t.vencimento)}</Td>
                    <Td><SeloStatus status={t.status === 'aberto' && t.vencimento < hoje() ? 'vencido' : t.status} /></Td><Td direita>{moeda(t.valor)}</Td></tr>
                ))}</tbody></Tabela>
            </Cartao>
          )}
          {v.observacoes && <Cartao className="p-4 text-[13px]"><p className="mb-1 text-[12px] text-ink-3">Observações</p><p className="whitespace-pre-wrap text-ink-2">{v.observacoes}</p></Cartao>}
        </div>
        <div className="grid content-start gap-4">
          <Cartao>
            <CartaoTitulo titulo="Resumo" />
            <dl className="grid gap-3 px-4 py-3 text-[13px]">
              <div><dt className="text-[12px] text-ink-3">{voc.cliente}</dt><dd className="mt-0.5">{v.pessoa_id ? <Link href={`/cadastros/pessoa/${v.pessoa_id}`} className="font-medium text-ink hover:underline">{v.cliente}</Link> : '—'}{v.cliente_doc && <span className="block text-ink-3">{documento(v.cliente_doc)}</span>}</dd></div>
              <div><dt className="text-[12px] text-ink-3">Pagamento</dt><dd className="mt-0.5">{v.forma_pagamento ?? '—'}{v.parcelas > 1 ? ` em ${v.parcelas}×` : ''}{v.primeiro_vencimento ? `, 1º venc. ${data(v.primeiro_vencimento)}` : ''}</dd></div>
              {v.faturado_em && <div><dt className="text-[12px] text-ink-3">Faturado em</dt><dd className="mt-0.5">{dataHora(v.faturado_em)}</dd></div>}
              {v.origem_tipo === 'os' && v.origem_id && <div><dt className="text-[12px] text-ink-3">Origem</dt><dd className="mt-0.5"><Link href={`/servicos/${v.origem_id}`} className="text-brand hover:underline">{voc.os}</Link></dd></div>}
              {v.origem_tipo === 'oportunidade' && <div><dt className="text-[12px] text-ink-3">Origem</dt><dd className="mt-0.5"><Link href="/crm" className="text-brand hover:underline">Oportunidade do CRM</Link></dd></div>}
            </dl>
          </Cartao>
          {d.comissoes.length > 0 && (
            <Cartao><CartaoTitulo titulo="Comissão" />
              {d.comissoes.map((c, i) => <div key={i} className="flex items-center justify-between px-4 py-3 text-[13px]"><span>{c.nome} · {c.percentual}%</span><span className="flex items-center gap-2"><span className="num font-medium">{moeda(c.valor)}</span><SeloStatus status={c.status} /></span></div>)}
            </Cartao>
          )}
          <Cartao>
            <CartaoTitulo titulo="Histórico" />
            <ol className="grid gap-3 px-4 py-3">
              {d.hist.map((h, i) => (
                <li key={i} className="flex gap-3 text-[12.5px]"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" /><span><span className="text-ink">{ACOES_HIST[h.acao] ?? h.acao}</span><span className="block text-ink-3">{h.nome ?? 'Sistema'} · {dataHora(h.criado_em)}</span></span></li>
              ))}
            </ol>
          </Cartao>
        </div>
      </div>
    </>
  )
}
