import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao, Tabela, Td, Th } from '@/components/ui/base'
import { dataHora } from '@/lib/formato'

export const metadata = { title: 'Auditoria do painel' }

export default async function Page() {
  await exigirAdminPagina('config')
  const l = await sistema((db) => db.q<{ acao: string; entidade: string; entidade_id: string | null; nome: string | null; ip: string | null; criado_em: string; detalhes: unknown }>(
    'select x.acao, x.entidade, x.entidade_id, a.nome, x.ip, x.criado_em, x.detalhes from admin_auditoria x left join admins_plataforma a on a.id = x.admin_id order by x.criado_em desc limit 300'))
  return (
    <>
      <Cabecalho titulo="Auditoria do painel" descricao="Toda ação da equipe Growthfy fica registrada aqui. O registro não pode ser alterado nem apagado." />
      <Cartao><Tabela><thead><tr><Th>Quando</Th><Th>Quem</Th><Th>Ação</Th><Th>Alvo</Th><Th>IP</Th></tr></thead>
        <tbody>{l.map((x, i) => <tr key={i}><Td className="whitespace-nowrap">{dataHora(x.criado_em)}</Td><Td>{x.nome ?? '—'}</Td><Td className="font-medium text-ink">{x.acao}</Td><Td>{x.entidade}{x.entidade_id && <span className="block text-[11.5px] text-ink-4">{x.entidade_id}</span>}</Td><Td>{x.ip ?? '—'}</Td></tr>)}</tbody></Tabela></Cartao>
    </>
  )
}
