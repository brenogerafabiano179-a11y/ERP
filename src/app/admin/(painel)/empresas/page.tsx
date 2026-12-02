import Link from 'next/link'
import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { AbasUrl, BuscaUrl } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { data, dataHora, documento, relativo } from '@/lib/formato'

export const metadata = { title: 'Empresas' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; aba?: string; pagina?: string }> }) {
  const sp = await searchParams
  await exigirAdminPagina('empresas')
  const st = ['trial', 'ativa', 'inadimplente', 'suspensa', 'cancelada'].includes(sp.aba ?? '') ? sp.aba! : null
  const d = await sistema(async (db) => {
    const w = ['e.onboarding_ok']; const p: unknown[] = []
    if (st) { p.push(st); w.push(`e.status = $${p.length}`) }
    if (sp.q?.trim()) { p.push(`%${sp.q.trim()}%`); w.push(`(e.razao_social ilike $${p.length} or e.fantasia ilike $${p.length} or e.documento ilike $${p.length} or e.email ilike $${p.length})`) }
    const ws = w.join(' and ')
    const linhas = await db.q<{ id: string; nome: string; documento: string | null; segmento: string; status: string; plano: string | null; trial_ate: string | null; criado_em: string; usuarios: number; ultimo: string | null }>(
      `select e.id, coalesce(e.fantasia, e.razao_social) nome, e.documento, e.segmento, e.status, p.nome plano, e.trial_ate::text, e.criado_em,
         (select count(*)::int from membros m where m.empresa_id = e.id and m.ativo) usuarios,
         (select max(u.ultimo_acesso) from membros m join usuarios u on u.id = m.usuario_id where m.empresa_id = e.id) ultimo
       from empresas e left join planos p on p.id = e.plano_id where ${ws} order by e.criado_em desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, p)
    const total = (await db.um<{ n: number }>(`select count(*)::int n from empresas e where ${ws}`, p))!.n
    return { linhas, total }
  })
  return (
    <>
      <Cabecalho titulo="Empresas" descricao={`${d.total} empresa(s)`} />
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="todas" opcoes={[{ valor: 'todas', rotulo: 'Todas' }, { valor: 'trial', rotulo: 'Teste' }, { valor: 'ativa', rotulo: 'Ativas' }, { valor: 'inadimplente', rotulo: 'Inadimplentes' }, { valor: 'suspensa', rotulo: 'Suspensas' }, { valor: 'cancelada', rotulo: 'Canceladas' }]} />
          <BuscaUrl placeholder="Nome, CNPJ ou e-mail" />
        </div>
        <Tabela>
          <thead><tr><Th>Empresa</Th><Th>Segmento</Th><Th>Plano</Th><Th>Status</Th><Th direita>Usuários</Th><Th>Último acesso</Th><Th>Criada</Th></tr></thead>
          <tbody>{d.linhas.map((e) => (
            <tr key={e.id} className="hover:bg-subtle/50">
              <Td><Link href={`/admin/empresas/${e.id}`} className="font-medium text-ink hover:underline">{e.nome}</Link>{e.documento && <span className="block text-[12px] text-ink-3">{documento(e.documento)}</span>}</Td>
              <Td>{e.segmento}</Td><Td>{e.plano ?? '—'}</Td>
              <Td><SeloStatus status={e.status} />{e.status === 'trial' && <span className="block text-[12px] text-ink-3">até {data(e.trial_ate)}</span>}</Td>
              <Td direita className="num">{e.usuarios}</Td><Td>{e.ultimo ? relativo(e.ultimo) : '—'}</Td><Td>{dataHora(e.criado_em).slice(0, 10)}</Td>
            </tr>))}</tbody>
        </Tabela>
        <Paginacao total={d.total} pagina={sp.pagina} base="/admin/empresas" params={{ q: sp.q, aba: sp.aba }} />
      </Cartao>
    </>
  )
}
