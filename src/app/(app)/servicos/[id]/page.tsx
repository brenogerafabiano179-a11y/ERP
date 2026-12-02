import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Pencil } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoLink, Cabecalho, Cartao, CartaoTitulo, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { data, dataHora, moeda, numero } from '@/lib/formato'
import { MudarStatus, Faturar } from './controles'

const PROXIMOS: Record<string, string[]> = {
  aberta: ['em_andamento', 'aguardando', 'concluida', 'cancelada'], em_andamento: ['concluida', 'aguardando', 'cancelada'],
  aguardando: ['em_andamento', 'concluida', 'cancelada'], concluida: ['em_andamento'], faturada: [], cancelada: [],
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await exigirPagina('servicos')
  const voc = ctx.seg.vocabulario
  const d = await ler(ctx, async (db) => {
    const o = await db.um<{ id: string; numero: number; status: string; pessoa_id: string; cliente: string; telefone: string | null; objeto: string; problema: string | null; diagnostico: string | null; prioridade: string; responsavel: string | null
      agendada_para: string | null; previsao: string | null; total: number; campos: Record<string, string>; venda_id: string | null; criado_em: string; concluida_em: string | null }>(
      `select o.*, p.nome cliente, p.telefone, c.nome responsavel from ordens_servico o join pessoas p on p.id = o.pessoa_id left join colaboradores c on c.id = o.responsavel_id where o.id = $1`, [id])
    if (!o) return null
    const itens = await db.q<{ descricao: string; quantidade: number; preco_unit: number; total: number; tipo: string | null }>(
      'select i.descricao, i.quantidade, i.preco_unit, i.total, p.tipo from os_itens i left join produtos p on p.id = i.produto_id where i.os_id = $1', [id])
    const hist = await db.q<{ de_status: string | null; para_status: string; nota: string | null; criado_em: string; nome: string | null }>(
      'select h.de_status, h.para_status, h.nota, h.criado_em, u.nome from os_historico h left join usuarios u on u.id = h.usuario_id where h.os_id = $1 order by h.criado_em desc', [id])
    return { o, itens, hist }
  })
  if (!d) notFound()
  const { o } = d
  const podeEditar = pode(ctx, 'servicos', 'editar')
  const editavel = !['faturada', 'cancelada'].includes(o.status)
  const camposSeg = ctx.seg.campos.os ?? []
  return (
    <>
      <Cabecalho titulo={<span className="flex flex-wrap items-center gap-3">{voc.os} nº {o.numero} <SeloStatus status={o.status} />{o.prioridade !== 'normal' && <SeloStatus status={o.prioridade} />}</span>}
        descricao={`${o.cliente} · ${o.objeto}`} voltar={{ href: '/servicos', rotulo: voc.oss }}
        acoes={<>
          {podeEditar && editavel && <BotaoLink href={`/servicos/${o.id}/editar`}><Pencil size={14} /> Editar</BotaoLink>}
          {podeEditar && PROXIMOS[o.status].map((s, i) => <MudarStatus key={s} id={o.id} para={s} primario={o.status === 'concluida' ? false : i === 0} />)}
          {o.status === 'concluida' && pode(ctx, 'vendas', 'criar') && <Faturar id={o.id} total={o.total} />}
          {o.venda_id && <BotaoLink variante="primario" href={`/vendas/${o.venda_id}`}>Ver venda gerada</BotaoLink>}
        </>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="grid content-start gap-4">
          <Cartao className="grid gap-4 p-5 text-[13.5px] sm:grid-cols-2">
            <div><p className="text-[12px] text-ink-3">Solicitação</p><p className="whitespace-pre-wrap text-ink">{o.problema || '—'}</p></div>
            <div><p className="text-[12px] text-ink-3">Diagnóstico</p><p className="whitespace-pre-wrap text-ink">{o.diagnostico || '—'}</p></div>
            {camposSeg.filter((c) => o.campos?.[c.chave]).map((c) => <div key={c.chave}><p className="text-[12px] text-ink-3">{c.rotulo}</p><p className="text-ink">{c.tipo === 'data' ? data(o.campos[c.chave]) : o.campos[c.chave]}</p></div>)}
          </Cartao>
          <Cartao>
            <CartaoTitulo titulo="Serviços e peças" />
            {d.itens.length ? (
              <Tabela>
                <thead><tr><Th>Item</Th><Th direita>Qtd.</Th><Th direita>Preço</Th><Th direita>Total</Th></tr></thead>
                <tbody>{d.itens.map((i, k) => <tr key={k}><Td className="text-ink">{i.descricao}{i.tipo === 'produto' && <span className="ml-2 text-[11.5px] text-ink-3">peça</span>}</Td><Td direita className="num">{numero(i.quantidade)}</Td><Td direita className="num">{moeda(i.preco_unit)}</Td><Td direita className="num font-medium text-ink">{moeda(i.total)}</Td></tr>)}</tbody>
                <tfoot><tr><Td colSpan={3} direita className="font-medium">Total</Td><Td direita className="num text-[15px] font-semibold text-ink">{moeda(o.total)}</Td></tr></tfoot>
              </Tabela>
            ) : <p className="px-5 pb-5 text-[13px] text-ink-3">Nenhum item ainda. Edite a ordem para incluir serviços e peças antes de faturar.</p>}
          </Cartao>
        </div>
        <div className="grid content-start gap-4">
          <Cartao className="p-5 text-[13px]">
            <dl className="grid gap-3">
              <div><dt className="text-[12px] text-ink-3">{voc.cliente}</dt><dd><Link className="hover:underline" href={`/cadastros/pessoa/${o.pessoa_id}`}>{o.cliente}</Link>{o.telefone && <span className="block text-ink-3">{o.telefone}</span>}</dd></div>
              <div><dt className="text-[12px] text-ink-3">Responsável</dt><dd>{o.responsavel ?? '—'}</dd></div>
              <div><dt className="text-[12px] text-ink-3">Agendada para</dt><dd>{o.agendada_para ? dataHora(o.agendada_para) : '—'}</dd></div>
              <div><dt className="text-[12px] text-ink-3">Previsão</dt><dd>{data(o.previsao)}</dd></div>
              <div><dt className="text-[12px] text-ink-3">Aberta em</dt><dd>{dataHora(o.criado_em)}</dd></div>
              {o.concluida_em && <div><dt className="text-[12px] text-ink-3">Concluída em</dt><dd>{dataHora(o.concluida_em)}</dd></div>}
            </dl>
          </Cartao>
          <Cartao>
            <CartaoTitulo titulo="Histórico" />
            <ol className="grid gap-3 px-5 pb-5 text-[13px]">{d.hist.map((h, i) => (
              <li key={i} className="border-l-2 border-line pl-3"><span className="flex items-center gap-2"><SeloStatus status={h.para_status} /></span>
                {h.nota && <span className="mt-1 block text-ink">{h.nota}</span>}<span className="block text-[12px] text-ink-3">{h.nome ?? 'Sistema'} · {dataHora(h.criado_em)}</span></li>))}</ol>
          </Cartao>
        </div>
      </div>
    </>
  )
}
