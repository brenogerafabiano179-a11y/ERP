import { Wrench, Plus } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoLink, Cabecalho, Cartao, Selo, SeloStatus, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BuscaUrl, LinhaLink } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { data, dataHora, moeda } from '@/lib/formato'

export const metadata = { title: 'Ordens de serviço' }

const ABAS: Record<string, string> = {
  ativas: "o.status in ('aberta','em_andamento','aguardando')", concluidas: "o.status = 'concluida'", faturadas: "o.status = 'faturada'", canceladas: "o.status = 'cancelada'", todas: 'true',
}

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; aba?: string; pagina?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('servicos')
  const voc = ctx.seg.vocabulario
  const aba = ABAS[sp.aba ?? ''] ? sp.aba! : 'ativas'
  const q = (sp.q ?? '').trim()
  const d = await ler(ctx, async (db) => {
    const w = [ABAS[aba]]; const params: unknown[] = []
    if (q) { params.push(`%${q}%`, q); w.push('(p.nome ilike $1 or o.objeto ilike $1 or o.numero::text = $2)') }
    const ws = w.join(' and ')
    const linhas = await db.q<{ id: string; numero: number; cliente: string; objeto: string; status: string; prioridade: string; responsavel: string | null; agendada_para: string | null; previsao: string | null; total: number; demo: boolean }>(
      `select o.id, o.numero, p.nome cliente, o.objeto, o.status, o.prioridade, c.nome responsavel, o.agendada_para, o.previsao, o.total, o.demo
       from ordens_servico o join pessoas p on p.id = o.pessoa_id left join colaboradores c on c.id = o.responsavel_id
       where ${ws} order by case o.prioridade when 'urgente' then 0 when 'alta' then 1 else 2 end, coalesce(o.agendada_para, o.criado_em) desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params)
    const total = (await db.um<{ n: number }>(`select count(*)::int n from ordens_servico o join pessoas p on p.id = o.pessoa_id where ${ws}`, params))!.n
    const cont = (await db.um<{ a: number; c: number }>(`select count(*) filter (where status in ('aberta','em_andamento','aguardando'))::int a, count(*) filter (where status='concluida')::int c from ordens_servico`))!
    return { linhas, total, cont }
  })
  return (
    <>
      <Cabecalho titulo={voc.oss} descricao={`Acompanhe cada ${voc.os.toLowerCase()} do início ao faturamento. Concluída, ela vira venda com contas a receber e baixa das peças no estoque.`}
        acoes={pode(ctx, 'servicos', 'criar') && <BotaoLink variante="primario" href="/servicos/nova"><Plus size={15} /> Novo(a) {voc.os.toLowerCase()}</BotaoLink>} />
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="ativas" opcoes={[{ valor: 'ativas', rotulo: 'Em andamento', contagem: d.cont.a }, { valor: 'concluidas', rotulo: 'A faturar', contagem: d.cont.c }, { valor: 'faturadas', rotulo: 'Faturadas' }, { valor: 'canceladas', rotulo: 'Canceladas' }, { valor: 'todas', rotulo: 'Todas' }]} />
          <BuscaUrl placeholder={`${voc.cliente}, ${voc.objeto.toLowerCase()} ou número`} />
        </div>
        {d.linhas.length ? (
          <Tabela>
            <thead><tr><Th>Nº</Th><Th>{voc.cliente}</Th><Th>{voc.objeto}</Th><Th>Responsável</Th><Th>Agenda / previsão</Th><Th direita>Total</Th><Th>Status</Th></tr></thead>
            <tbody>{d.linhas.map((o) => (
              <LinhaLink key={o.id} href={`/servicos/${o.id}`}>
                <Td className="num font-medium text-ink">{o.numero}</Td>
                <Td><span className="flex items-center gap-2">{o.cliente}{o.demo && <Selo tom="aviso">Demonstração</Selo>}</span></Td>
                <Td><span className="flex items-center gap-2">{o.objeto}{['alta', 'urgente'].includes(o.prioridade) && <SeloStatus status={o.prioridade} />}</span></Td>
                <Td>{o.responsavel ?? '—'}</Td>
                <Td>{o.agendada_para ? dataHora(o.agendada_para) : data(o.previsao)}</Td>
                <Td direita className="num font-medium text-ink">{moeda(o.total)}</Td>
                <Td><SeloStatus status={o.status} /></Td>
              </LinhaLink>))}</tbody>
          </Tabela>
        ) : <Vazio icone={<Wrench size={18} />} titulo="Nada por aqui" descricao={`Abra um(a) ${voc.os.toLowerCase()} para registrar o atendimento, os serviços e as peças.`} />}
        <Paginacao total={d.total} pagina={sp.pagina} base="/servicos" params={{ q: sp.q, aba: sp.aba }} />
      </Cartao>
    </>
  )
}
