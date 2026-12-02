import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { BuscaUrl } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { dataHora } from '@/lib/formato'

export const metadata = { title: 'Auditoria' }

const ACAO: Record<string, string> = { criar: 'Criou', editar: 'Editou', excluir: 'Excluiu', cancelar: 'Cancelou', faturar: 'Faturou', baixar: 'Deu baixa', estornar_baixa: 'Estornou baixa', login: 'Entrou no sistema', aprovar: 'Aprovou', receber: 'Recebeu', status: 'Mudou status', convidar: 'Convidou', desativar: 'Desativou', reativar: 'Reativou', exportar: 'Exportou dados', enviar: 'Enviou', recusar: 'Recusou' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; pagina?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('config', 'administrar')
  const q = (sp.q ?? '').trim()
  const { linhas, total } = await ler(ctx, async (db) => {
    const params: unknown[] = []; let w = 'true'
    if (q) { params.push(`%${q}%`); w = '(a.entidade ilike $1 or a.acao ilike $1 or u.nome ilike $1 or a.entidade_id ilike $1)' }
    return {
      linhas: await db.q<{ id: number; acao: string; entidade: string; entidade_id: string | null; criado_em: string; nome: string | null; ip: string | null }>(
        `select a.id, a.acao, a.entidade, a.entidade_id, a.criado_em, u.nome, a.ip from auditoria a left join usuarios u on u.id = a.usuario_id where ${w} order by a.criado_em desc limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, params),
      total: (await db.um<{ n: number }>(`select count(*)::int n from auditoria a left join usuarios u on u.id = a.usuario_id where ${w}`, params))!.n,
    }
  })
  return (
    <>
      <Cabecalho titulo="Auditoria" descricao="Registro imutável de quem fez o quê e quando. Nem administradores conseguem apagar." />
      <Cartao>
        <div className="border-b border-line px-4 py-3"><BuscaUrl placeholder="Usuário, ação ou entidade" /></div>
        {linhas.length ? (
          <Tabela><thead><tr><Th>Quando</Th><Th>Quem</Th><Th>Ação</Th><Th>Entidade</Th></tr></thead>
            <tbody>{linhas.map((l) => (
              <tr key={l.id}><Td className="num whitespace-nowrap">{dataHora(l.criado_em)}</Td><Td className="text-ink">{l.nome ?? 'Sistema'}</Td>
                <Td>{ACAO[l.acao] ?? l.acao}</Td><Td><span className="capitalize">{l.entidade.replace(/_/g, ' ')}</span>{l.entidade_id && <span className="ml-2 font-mono text-[11px] text-ink-4">{l.entidade_id.slice(0, 8)}</span>}</Td></tr>
            ))}</tbody></Tabela>
        ) : <Vazio titulo="Sem registros" />}
        <Paginacao total={total} pagina={sp.pagina} base="/configuracoes/auditoria" params={{ q: sp.q }} />
      </Cartao>
    </>
  )
}
