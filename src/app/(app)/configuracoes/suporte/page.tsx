import Link from 'next/link'
import { LifeBuoy } from 'lucide-react'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, SeloStatus, Vazio, cx } from '@/components/ui/base'
import { dataHora, relativo } from '@/lib/formato'
import { NovoChamado, Responder } from './componentes'

export const metadata = { title: 'Suporte' }

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('config')
  const d = await ler(ctx, async (db) => {
    const chamados = await db.q<{ id: string; assunto: string; status: string; prioridade: string; atualizado_em: string; autor: string | null }>(
      'select c.id, c.assunto, c.status, c.prioridade, c.atualizado_em, u.nome autor from chamados c left join usuarios u on u.id = c.usuario_id order by c.atualizado_em desc limit 100')
    const sel = chamados.find((c) => c.id === sp.c) ?? chamados[0]
    const msgs = sel ? await db.q<{ autor: string; autor_nome: string; texto: string; criado_em: string }>('select autor, autor_nome, texto, criado_em from chamado_mensagens where chamado_id = $1 order by criado_em', [sel.id]) : []
    return { chamados, sel, msgs }
  })
  return (
    <>
      <Cabecalho titulo="Suporte" descricao="Fale com a equipe Growthfy. As respostas aparecem aqui." acoes={<NovoChamado />} />
      {d.chamados.length ? (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <Cartao className="divide-y divide-line self-start">
            {d.chamados.map((c) => (
              <Link key={c.id} href={`/configuracoes/suporte?c=${c.id}`} className={cx('block px-4 py-3', c.id === d.sel?.id ? 'bg-subtle' : 'hover:bg-subtle/50')}>
                <p className="truncate text-[13px] font-medium text-ink">{c.assunto}</p>
                <p className="mt-1 flex items-center gap-2 text-[12px] text-ink-3"><SeloStatus status={c.status} />{relativo(c.atualizado_em)}</p>
              </Link>))}
          </Cartao>
          {d.sel && (
            <Cartao>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3"><p className="font-medium text-ink">{d.sel.assunto}</p><span className="flex gap-1.5"><SeloStatus status={d.sel.prioridade} /><SeloStatus status={d.sel.status} /></span></div>
              <div className="grid gap-3 p-5">{d.msgs.map((m, i) => (
                <div key={i} className={cx('max-w-[85%] rounded-lg px-4 py-3 text-[13.5px]', m.autor === 'cliente' ? 'justify-self-end bg-subtle' : 'border border-brand-100 bg-brand-50')}>
                  <p className="mb-1 text-[12px] text-ink-3">{m.autor === 'growthfy' ? `${m.autor_nome} · Growthfy` : m.autor_nome} · {dataHora(m.criado_em)}</p>
                  <p className="whitespace-pre-wrap text-ink">{m.texto}</p>
                </div>))}</div>
              <Responder id={d.sel.id} />
            </Cartao>
          )}
        </div>
      ) : <Cartao><Vazio icone={<LifeBuoy size={18} />} titulo="Nenhum chamado" descricao="Dúvida, problema ou sugestão? Abra um chamado e acompanhe a resposta por aqui." /></Cartao>}
    </>
  )
}
