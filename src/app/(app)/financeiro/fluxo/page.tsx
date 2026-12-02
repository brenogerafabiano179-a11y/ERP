import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Aviso, Cabecalho, Cartao, CartaoTitulo, Indicador, Tabela, Td, Th } from '@/components/ui/base'
import { AbasUrl } from '@/components/ui/cliente'
import { GraficoSaldo } from '@/components/graficos'
import { data, moeda } from '@/lib/formato'
import { hoje, somaDias } from '@/server/servicos/financeiro'

export const metadata = { title: 'Fluxo de caixa' }

export default async function Page({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('financeiro')
  const dias = [30, 60, 90].includes(Number(sp.dias)) ? Number(sp.dias) : 60
  const h = hoje(); const fim = somaDias(h, dias)
  const d = await ler(ctx, async (db) => {
    const contas = await db.q<{ nome: string; tipo: string; saldo: number }>(
      `select c.nome, c.tipo, c.saldo_inicial + coalesce((select sum(case when l.tipo='receber' then l.valor_pago else -l.valor_pago end) from lancamentos l where l.conta_id = c.id and l.status='pago'),0) saldo
       from contas_financeiras c where c.ativo order by saldo desc`)
    const semConta = (await db.um<{ v: number }>(`select coalesce(sum(case when tipo='receber' then valor_pago else -valor_pago end),0) v from lancamentos where status='pago' and conta_id is null`))!.v
    const movs = await db.q<{ dia: string; entradas: number; saidas: number }>(
      `select greatest(vencimento, $1::date)::text dia, coalesce(sum(valor) filter (where tipo='receber'),0) entradas, coalesce(sum(valor) filter (where tipo='pagar'),0) saidas
       from lancamentos where status='aberto' and vencimento <= $2 group by 1 order by 1`, [h, fim])
    const vencidos = (await db.um<{ r: number; p: number }>(`select coalesce(sum(valor) filter (where tipo='receber'),0) r, coalesce(sum(valor) filter (where tipo='pagar'),0) p from lancamentos where status='aberto' and vencimento < $1`, [h]))!
    const realizado = await db.q<{ m: string; entradas: number; saidas: number }>(
      `select to_char(date_trunc('month', pago_em),'MM/YYYY') m, coalesce(sum(valor_pago) filter (where tipo='receber'),0) entradas, coalesce(sum(valor_pago) filter (where tipo='pagar'),0) saidas
       from lancamentos where status='pago' and pago_em >= date_trunc('month', $1::date) - interval '5 months' group by date_trunc('month', pago_em), 1 order by date_trunc('month', pago_em)`, [h])
    return { contas, semConta, movs, vencidos, realizado }
  })
  const saldoAtual = d.contas.reduce((s, c) => s + c.saldo, 0) + d.semConta
  // série diária de saldo projetado
  const serie: { dia: string; saldo: number }[] = []
  let saldo = saldoAtual, menor = { valor: saldoAtual, dia: h }
  const porDia = new Map(d.movs.map((m) => [m.dia, m]))
  for (let i = 0; i <= dias; i++) {
    const dia = somaDias(h, i)
    const m = porDia.get(dia)
    if (m) saldo += m.entradas - m.saidas
    if (saldo < menor.valor) menor = { valor: saldo, dia }
    serie.push({ dia: data(dia).slice(0, 5), saldo: Math.round(saldo * 100) / 100 })
  }
  const entradas = d.movs.reduce((s, m) => s + m.entradas, 0), saidas = d.movs.reduce((s, m) => s + m.saidas, 0)
  // agrupado por semana
  const semanas: { ini: string; fim: string; e: number; s: number; saldo: number }[] = []
  let acum = saldoAtual
  for (let i = 0; i < Math.ceil((dias + 1) / 7); i++) {
    const ini = somaDias(h, i * 7), f = somaDias(h, Math.min(dias, i * 7 + 6))
    const ms = d.movs.filter((m) => m.dia >= ini && m.dia <= f)
    const e = ms.reduce((s, m) => s + m.entradas, 0), s2 = ms.reduce((s, m) => s + m.saidas, 0)
    acum += e - s2; semanas.push({ ini, fim: f, e, s: s2, saldo: acum })
  }

  return (
    <>
      <Cabecalho titulo="Fluxo de caixa" descricao="Saldo atual das contas e projeção pelos vencimentos em aberto. Títulos vencidos entram como se fossem pagos hoje."
        acoes={<AbasUrl parametro="dias" padrao="60" opcoes={[{ valor: '30', rotulo: '30 dias' }, { valor: '60', rotulo: '60 dias' }, { valor: '90', rotulo: '90 dias' }]} />} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador rotulo="Saldo atual" valor={moeda(saldoAtual)} detalhe={`${d.contas.length} conta(s)`} />
        <Indicador rotulo={`Entradas previstas (${dias}d)`} valor={moeda(entradas)} tom="ok" detalhe={d.vencidos.r > 0 ? `inclui ${moeda(d.vencidos.r)} vencido` : undefined} />
        <Indicador rotulo={`Saídas previstas (${dias}d)`} valor={moeda(saidas)} detalhe={d.vencidos.p > 0 ? `inclui ${moeda(d.vencidos.p)} vencido` : undefined} />
        <Indicador rotulo="Menor saldo projetado" valor={moeda(menor.valor)} tom={menor.valor < 0 ? 'erro' : 'neutro'} detalhe={`em ${data(menor.dia)}`} />
      </div>
      {menor.valor < 0 && <div className="mt-4"><Aviso tom="erro" titulo="Atenção: caixa negativo previsto">Pelo que está lançado, o saldo fica negativo em {data(menor.dia)}. Antecipe recebimentos, renegocie pagamentos ou providencie capital de giro.</Aviso></div>}
      <Cartao className="mt-4">
        <CartaoTitulo titulo="Saldo projetado dia a dia" />
        <div className="px-2 pb-3 pt-2"><GraficoSaldo dados={serie} /></div>
      </Cartao>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Cartao>
          <CartaoTitulo titulo="Por semana" />
          <Tabela><thead><tr><Th>Semana</Th><Th direita>Entradas</Th><Th direita>Saídas</Th><Th direita>Saldo ao final</Th></tr></thead>
            <tbody>{semanas.map((s) => (
              <tr key={s.ini}><Td>{data(s.ini).slice(0, 5)} a {data(s.fim).slice(0, 5)}</Td><Td direita className="text-ok">{s.e ? moeda(s.e) : '—'}</Td><Td direita>{s.s ? moeda(s.s) : '—'}</Td><Td direita className={s.saldo < 0 ? 'font-semibold text-bad' : 'font-medium text-ink'}>{moeda(s.saldo)}</Td></tr>
            ))}</tbody></Tabela>
        </Cartao>
        <div className="grid content-start gap-4">
          <Cartao>
            <CartaoTitulo titulo="Saldo por conta" />
            <Tabela><tbody>{d.contas.map((c) => <tr key={c.nome}><Td className="text-ink">{c.nome}<span className="ml-2 text-[12px] capitalize text-ink-4">{c.tipo}</span></Td><Td direita className={c.saldo < 0 ? 'text-bad' : 'font-medium text-ink'}>{moeda(c.saldo)}</Td></tr>)}</tbody></Tabela>
          </Cartao>
          <Cartao>
            <CartaoTitulo titulo="Realizado nos últimos meses" />
            <Tabela><thead><tr><Th>Mês</Th><Th direita>Entradas</Th><Th direita>Saídas</Th><Th direita>Resultado</Th></tr></thead>
              <tbody>{d.realizado.map((r) => <tr key={r.m}><Td>{r.m}</Td><Td direita>{moeda(r.entradas)}</Td><Td direita>{moeda(r.saidas)}</Td><Td direita className={r.entradas - r.saidas < 0 ? 'text-bad' : 'text-ok'}>{moeda(r.entradas - r.saidas)}</Td></tr>)}
                {!d.realizado.length && <tr><Td colSpan={4} className="text-center text-ink-3">Sem baixas registradas ainda.</Td></tr>}</tbody></Tabela>
          </Cartao>
        </div>
      </div>
    </>
  )
}
