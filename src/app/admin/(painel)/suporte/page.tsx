import Link from 'next/link'
import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao, SeloStatus, cx } from '@/components/ui/base'
import { AbasUrl } from '@/components/ui/cliente'
import { dataHora, relativo } from '@/lib/formato'
import { ResponderAdmin } from './responder'

export const metadata = { title: 'Suporte' }

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string; c?: string }> }) {
  const sp = await searchParams
  await exigirAdminPagina('suporte')
  const w = sp.aba === 'todos' ? 'true' : "c.status in ('aberto','em_atendimento')"
  const d = await sistema(async (db) => {
    const lista = await db.q<{ id: string; assunto: string; status: string; prioridade: string; atualizado_em: string; empresa: string; empresa_id: string }>(
      `select c.id, c.assunto, c.status, c.prioridade, c.atualizado_em, coalesce(e.fantasia, e.razao_social) empresa, e.id empresa_id from chamados c join empresas e on e.id = c.empresa_id
       where ${w} order by case c.prioridade when 'urgente' then 0 when 'alta' then 1 else 2 end, c.atualizado_em limit 200`)
    const sel = lista.find((c) => c.id === sp.c) ?? lista[0]
    const msgs = sel ? await db.q<{ autor: string; autor_nome: string; texto: string; criado_em: string }>('select autor, autor_nome, texto, criado_em from chamado_mensagens where chamado_id = $1 order by criado_em', [sel.id]) : []
    return { lista, sel, msgs }
  })
  return (
    <>
      <Cabecalho titulo="Suporte" descricao="Fila por prioridade e tempo de espera." />
      <div className="mb-3"><AbasUrl padrao="abertos" opcoes={[{ valor: 'abertos', rotulo: 'Em aberto' }, { valor: 'todos', rotulo: 'Todos' }]} /></div>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Cartao className="divide-y divide-line self-start">
          {d.lista.map((c) => <Link key={c.id} href={`/admin/suporte?${new URLSearchParams({ ...(sp.aba ? { aba: sp.aba } : {}), c: c.id })}`} className={cx('block px-4 py-3', c.id === d.sel?.id ? 'bg-subtle' : 'hover:bg-subtle/50')}>
            <p className="truncate text-[13px] font-medium text-ink">{c.assunto}</p><p className="truncate text-[12px] text-ink-3">{c.empresa}</p>
            <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-3"><SeloStatus status={c.prioridade} /><SeloStatus status={c.status} />{relativo(c.atualizado_em)}</p></Link>)}
          {!d.lista.length && <p className="p-4 text-[13px] text-ink-3">Fila vazia.</p>}
        </Cartao>
        {d.sel && <Cartao>
          <div className="border-b border-line px-5 py-3"><p className="font-medium text-ink">{d.sel.assunto}</p><Link href={`/admin/empresas/${d.sel.empresa_id}`} className="text-[12.5px] text-brand hover:underline">{d.sel.empresa}</Link></div>
          <div className="grid gap-3 p-5">{d.msgs.map((m, i) => <div key={i} className={cx('max-w-[85%] rounded-lg px-4 py-3 text-[13.5px]', m.autor === 'growthfy' ? 'justify-self-end border border-brand-100 bg-brand-50' : 'bg-subtle')}>
            <p className="mb-1 text-[12px] text-ink-3">{m.autor_nome} · {dataHora(m.criado_em)}</p><p className="whitespace-pre-wrap text-ink">{m.texto}</p></div>)}</div>
          <ResponderAdmin id={d.sel.id} status={d.sel.status} />
        </Cartao>}
      </div>
    </>
  )
}
