import Link from 'next/link'
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Wallet, TrendingUp, Package, Wrench } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Aviso, BotaoLink, Cabecalho, Cartao, CartaoTitulo, Indicador, SeloStatus, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { GraficoReceitaDespesa } from '@/components/graficos'
import { data, moeda, numero, pct } from '@/lib/formato'
import { hoje } from '@/server/servicos/financeiro'

export const metadata = { title: 'Painel' }

function saudacao() { const h = (new Date().getUTCHours() + 21) % 24; return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export default async function Page({ searchParams }: { searchParams: Promise<{ bemvindo?: string }> }) {
  const ctx = await exigirPagina('dashboard')
  const sp = await searchParams
  const fin = pode(ctx, 'financeiro'), vend = pode(ctx, 'vendas'), est = pode(ctx, 'estoque'), srv = pode(ctx, 'servicos')
  const d = await ler(ctx, async (db) => {
    const h = hoje()
    const ini = h.slice(0, 8) + '01'
    const iniAnt = new Date(Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 2, 1)).toISOString().slice(0, 10)
    const diaHoje = +h.slice(8, 10)
    const fat = vend ? await db.um<{ mes: number; ant: number; qtd: number }>(
      `select coalesce(sum(total) filter (where faturado_em::date >= $1),0) as mes,
              coalesce(sum(total) filter (where faturado_em::date >= $2 and faturado_em::date < $1 and extract(day from faturado_em) <= $3),0) as ant,
              count(*) filter (where faturado_em::date >= $1)::int as qtd
       from vendas where status = 'faturado'`, [ini, iniAnt, diaHoje]) : null
    const titulos = fin ? await db.um<{ receber: number; receber_venc: number; pagar: number; pagar_venc: number; pagar_7: number }>(
      `select coalesce(sum(valor) filter (where tipo='receber'),0) receber,
              coalesce(sum(valor) filter (where tipo='receber' and vencimento < $1),0) receber_venc,
              coalesce(sum(valor) filter (where tipo='pagar'),0) pagar,
              coalesce(sum(valor) filter (where tipo='pagar' and vencimento < $1),0) pagar_venc,
              coalesce(sum(valor) filter (where tipo='pagar' and vencimento between $1 and ($1::date + 7)),0) pagar_7
       from lancamentos where status = 'aberto'`, [h]) : null
    const saldo = fin ? await db.um<{ saldo: number }>(
      `select coalesce((select sum(saldo_inicial) from contas_financeiras where ativo),0)
            + coalesce((select sum(case when tipo='receber' then valor_pago else -valor_pago end) from lancamentos where status='pago'),0) as saldo`) : null
    const serie = fin ? await db.q<{ m: string; rec: number; desp: number }>(
      `select to_char(date_trunc('month', pago_em), 'YYYY-MM') m,
              coalesce(sum(valor_pago) filter (where tipo='receber'),0) rec, coalesce(sum(valor_pago) filter (where tipo='pagar'),0) desp
       from lancamentos where status='pago' and pago_em >= (date_trunc('month', $1::date) - interval '5 months') group by 1 order by 1`, [h]) : []
    const proximos = fin ? await db.q<{ id: string; tipo: string; descricao: string; vencimento: string; valor: number; pessoa: string | null }>(
      `select l.id, l.tipo, l.descricao, l.vencimento, l.valor, p.nome pessoa from lancamentos l left join pessoas p on p.id = l.pessoa_id
       where l.status='aberto' and l.vencimento <= ($1::date + 10) order by l.vencimento limit 7`, [h]) : []
    const baixo = est ? await db.q<{ id: string; nome: string; estoque_atual: number; estoque_minimo: number; unidade: string }>(
      `select id, nome, estoque_atual, estoque_minimo, unidade from produtos where ativo and tipo='produto' and controla_estoque and estoque_atual <= estoque_minimo and estoque_minimo > 0 order by estoque_atual - estoque_minimo limit 6`) : []
    const os = srv ? await db.q<{ status: string; n: number }>(`select status, count(*)::int n from ordens_servico where status in ('aberta','em_andamento','aguardando','concluida') group by 1`) : []
    const vazio = !(await db.um(`select 1 from (select id from pessoas union all select id from produtos union all select id from lancamentos) x limit 1`))
    return { fat, titulos, saldo, serie, proximos, baixo, os, vazio, h }
  })

  const meses: { mes: string; receitas: number; despesas: number }[] = []
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(Date.UTC(+d.h.slice(0, 4), +d.h.slice(5, 7) - 1 - i, 1))
    const k = dt.toISOString().slice(0, 7)
    const s = d.serie.find((x) => x.m === k)
    meses.push({ mes: MESES[dt.getUTCMonth()], receitas: s?.rec ?? 0, despesas: s?.desp ?? 0 })
  }
  const varFat = d.fat && d.fat.ant > 0 ? ((d.fat.mes - d.fat.ant) / d.fat.ant) * 100 : null
  const voc = ctx.seg.vocabulario

  return (
    <>
      <Cabecalho titulo={`${saudacao()}, ${ctx.usuario.nome.split(' ')[0]}`} descricao={`Resumo de ${ctx.empresa.fantasia || ctx.empresa.razao_social} em ${data(d.h)}.`}
        acoes={<>{vend && pode(ctx, 'vendas', 'criar') && <BotaoLink href="/vendas/novo?tipo=pedido" variante="primario">Nova venda</BotaoLink>}</>} />

      {(sp.bemvindo || d.vazio) && (
        <div className="mb-5">
          <Aviso tom="ok" titulo="Sua empresa está configurada">
            Comece cadastrando <Link className="font-medium underline" href="/cadastros/clientes">{voc.clientes.toLowerCase()}</Link> e{' '}
            <Link className="font-medium underline" href="/cadastros/produtos">produtos ou serviços</Link>, depois registre a primeira venda. Em{' '}
            <Link className="font-medium underline" href="/configuracoes/usuarios">Configurações › Usuários</Link> você convida sua equipe.
          </Aviso>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {d.fat && <Indicador rotulo="Faturado no mês" valor={moeda(d.fat.mes)} icone={<TrendingUp size={15} />}
          detalhe={varFat == null ? `${d.fat.qtd} venda(s)` : `${pct(varFat)} vs. mesmo período do mês anterior`} tom={varFat == null ? 'neutro' : varFat >= 0 ? 'ok' : 'erro'} />}
        {d.saldo && <Indicador rotulo="Saldo em caixa e bancos" valor={moeda(d.saldo.saldo)} icone={<Wallet size={15} />} detalhe="Saldo inicial + baixas registradas" />}
        {d.titulos && <Indicador rotulo="A receber em aberto" valor={moeda(d.titulos.receber)} icone={<ArrowDownLeft size={15} />}
          detalhe={d.titulos.receber_venc > 0 ? `${moeda(d.titulos.receber_venc)} vencido` : 'Nada vencido'} tom={d.titulos.receber_venc > 0 ? 'erro' : 'ok'} />}
        {d.titulos && <Indicador rotulo="A pagar em aberto" valor={moeda(d.titulos.pagar)} icone={<ArrowUpRight size={15} />}
          detalhe={d.titulos.pagar_venc > 0 ? `${moeda(d.titulos.pagar_venc)} vencido` : `${moeda(d.titulos.pagar_7)} nos próximos 7 dias`} tom={d.titulos.pagar_venc > 0 ? 'erro' : 'neutro'} />}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        {fin && (
          <Cartao>
            <CartaoTitulo titulo="Recebido e pago por mês" descricao="Baixas registradas nos últimos 6 meses" acoes={<BotaoLink href="/financeiro/fluxo" tamanho="sm" variante="fantasma">Fluxo de caixa →</BotaoLink>} />
            <div className="px-2 pb-3 pt-2">{meses.some((m) => m.receitas || m.despesas)
              ? <GraficoReceitaDespesa dados={meses} />
              : <Vazio titulo="Ainda sem movimentação" descricao="Quando você der baixa em contas a receber e a pagar, o gráfico aparece aqui." />}</div>
          </Cartao>
        )}
        {fin && (
          <Cartao>
            <CartaoTitulo titulo="Vencimentos próximos" descricao="Até 10 dias, incluindo vencidos" />
            {d.proximos.length ? (
              <ul className="divide-y divide-line">
                {d.proximos.map((p) => (
                  <li key={p.id}>
                    <Link href={`/financeiro?tipo=${p.tipo}&q=${encodeURIComponent(p.descricao)}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-subtle/60">
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink">{p.descricao}</span>
                        <span className="block truncate text-[12px] text-ink-3">{p.pessoa ?? (p.tipo === 'receber' ? 'A receber' : 'A pagar')} · {p.vencimento < d.h ? <span className="text-bad">venceu {data(p.vencimento)}</span> : data(p.vencimento)}</span>
                      </span>
                      <span className={`num shrink-0 text-[13px] font-medium ${p.tipo === 'receber' ? 'text-ok' : 'text-ink'}`}>{p.tipo === 'receber' ? '+' : '−'} {moeda(p.valor)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <Vazio titulo="Nada vencendo" descricao="Nenhuma conta nos próximos 10 dias." />}
          </Cartao>
        )}
      </div>

      <div className={`mt-4 grid gap-4 ${srv && est ? 'lg:grid-cols-2' : ''}`}>
        {srv && (
          <Cartao>
            <CartaoTitulo titulo={voc.oss} acoes={<BotaoLink href="/servicos" tamanho="sm" variante="fantasma">Ver todas →</BotaoLink>} />
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-b-lg bg-line sm:grid-cols-4">
              {['aberta', 'em_andamento', 'aguardando', 'concluida'].map((s) => (
                <Link key={s} href={`/servicos?status=${s}`} className="bg-surface p-4 hover:bg-subtle/60">
                  <SeloStatus status={s} />
                  <p className="num mt-2 text-[22px] font-semibold">{d.os.find((o) => o.status === s)?.n ?? 0}</p>
                </Link>
              ))}
            </div>
          </Cartao>
        )}
        {est && (
          <Cartao>
            <CartaoTitulo titulo="Estoque abaixo do mínimo" acoes={<BotaoLink href="/estoque?aba=baixo" tamanho="sm" variante="fantasma">Ver estoque →</BotaoLink>} />
            {d.baixo.length ? (
              <Tabela><thead><tr><Th>Produto</Th><Th direita>Saldo</Th><Th direita>Mínimo</Th></tr></thead>
                <tbody>{d.baixo.map((p) => (
                  <tr key={p.id}><Td className="font-medium text-ink"><span className="inline-flex items-center gap-2"><AlertTriangle size={13} className="text-warn" />{p.nome}</span></Td>
                    <Td direita className="text-bad">{numero(p.estoque_atual)} {p.unidade}</Td><Td direita>{numero(p.estoque_minimo)}</Td></tr>
                ))}</tbody></Tabela>
            ) : <Vazio icone={<Package size={18} />} titulo="Estoque em dia" descricao="Nenhum produto abaixo do mínimo." />}
          </Cartao>
        )}
        {!srv && !est && null}
      </div>
      {!srv && !fin && !est && <Vazio icone={<Wrench size={18} />} titulo="Seu perfil vê poucos módulos" descricao="Peça ao administrador para liberar mais acessos." />}
    </>
  )
}
