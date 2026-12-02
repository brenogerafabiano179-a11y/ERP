import Link from 'next/link'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { hoje } from '@/server/servicos/financeiro'
import { Cabecalho, Cartao, SeloStatus, cx } from '@/components/ui/base'
import { data, moeda } from '@/lib/formato'
import { QuadroTarefas, FormProjeto, type Tarefa, type Projeto } from './quadro'

export const metadata = { title: 'Projetos e tarefas' }

export default async function Page({ searchParams }: { searchParams: Promise<{ projeto?: string; minhas?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('projetos')
  const proj = sp.projeto && /^[0-9a-f-]{36}$/.test(sp.projeto) ? sp.projeto : null
  const d = await ler(ctx, async (db) => {
    const projetos = await db.q<Projeto & { cliente: string | null; total: number; feitas: number }>(
      `select p.*, c.nome cliente, (select count(*)::int from tarefas t where t.projeto_id = p.id) total, (select count(*)::int from tarefas t where t.projeto_id = p.id and t.status = 'feito') feitas
       from projetos p left join pessoas c on c.id = p.pessoa_id order by case p.status when 'ativo' then 0 when 'planejado' then 1 when 'pausado' then 2 else 3 end, p.prazo nulls last, p.nome`)
    const w: string[] = ["(t.status <> 'feito' or t.concluida_em > now() - interval '30 days')"]; const params: unknown[] = []
    if (proj) { params.push(proj); w.push(`t.projeto_id = $${params.length}`) }
    if (sp.minhas) w.push('t.responsavel_id in (select id from colaboradores where membro_id in (select id from membros where usuario_id = app_usuario()))')
    const tarefas = await db.q<Tarefa>(`select t.*, p.nome projeto, c.nome responsavel from tarefas t left join projetos p on p.id = t.projeto_id left join colaboradores c on c.id = t.responsavel_id
      where ${w.join(' and ')} order by case t.prioridade when 'urgente' then 0 when 'alta' then 1 else 2 end, t.prazo nulls last, t.ordem limit 800`, params)
    const colaboradores = await db.q<{ id: string; nome: string }>('select id, nome from colaboradores where ativo order by nome')
    const clientes = await db.q<{ id: string; nome: string }>('select id, nome from pessoas where cliente and ativo order by nome limit 2000')
    return { projetos, tarefas, colaboradores, clientes }
  })
  const atual = d.projetos.find((p) => p.id === proj)
  const podeEditar = pode(ctx, 'projetos', 'editar')
  const h = hoje()
  return (
    <>
      <Cabecalho titulo={atual ? atual.nome : 'Projetos e tarefas'} voltar={atual ? { href: '/projetos', rotulo: 'Todos os projetos' } : undefined}
        descricao={atual ? [atual.cliente, atual.prazo && `prazo ${data(atual.prazo)}`, atual.orcamento != null && `orçamento ${moeda(atual.orcamento)}`].filter(Boolean).join(' · ') : 'Arraste as tarefas entre as colunas. Filtre por projeto para ver o quadro de cada um.'}
        acoes={atual ? (podeEditar && <FormProjeto p={atual} clientes={d.clientes} colaboradores={d.colaboradores} />) : (pode(ctx, 'projetos', 'criar') && <FormProjeto clientes={d.clientes} colaboradores={d.colaboradores} />)} />
      {!atual && d.projetos.length > 0 && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {d.projetos.filter((p) => !['concluido', 'cancelado'].includes(p.status)).slice(0, 8).map((p) => {
            const pct = p.total ? Math.round((p.feitas / p.total) * 100) : 0
            const atrasado = p.prazo && p.prazo < h
            return (
              <Link key={p.id} href={`/projetos?projeto=${p.id}`}>
                <Cartao className="h-full p-4 transition-colors hover:border-line-strong">
                  <div className="flex items-start justify-between gap-2"><p className="font-medium text-ink">{p.nome}</p><SeloStatus status={p.status} /></div>
                  <p className="mt-0.5 truncate text-[12px] text-ink-3">{p.cliente ?? 'Interno'}{p.prazo && <> · <span className={cx(atrasado && 'font-medium text-bad')}>prazo {data(p.prazo)}</span></>}</p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
                  <p className="mt-1.5 text-[12px] text-ink-3">{p.feitas}/{p.total} tarefas · {pct}%</p>
                </Cartao>
              </Link>)
          })}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <Link href={proj ? `/projetos?projeto=${proj}` : '/projetos'} className={cx('rounded-md px-2.5 py-1', !sp.minhas ? 'bg-ink text-white' : 'bg-subtle text-ink-2')}>Todas</Link>
        <Link href={`/projetos?${proj ? `projeto=${proj}&` : ''}minhas=1`} className={cx('rounded-md px-2.5 py-1', sp.minhas ? 'bg-ink text-white' : 'bg-subtle text-ink-2')}>Minhas</Link>
        <span className="text-ink-4">·</span><span className="text-ink-3">Concluídas há mais de 30 dias ficam ocultas.</span>
      </div>
      <QuadroTarefas tarefas={d.tarefas} projetos={d.projetos.map((p) => ({ id: p.id, nome: p.nome }))} colaboradores={d.colaboradores} projetoAtual={proj} hoje={h}
        podeCriar={pode(ctx, 'projetos', 'criar')} podeEditar={podeEditar} podeExcluir={pode(ctx, 'projetos', 'excluir')} />
    </>
  )
}
