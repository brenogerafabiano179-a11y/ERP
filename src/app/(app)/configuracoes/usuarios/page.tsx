import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Avatar, Cabecalho, Cartao, CartaoTitulo, Selo, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, relativo } from '@/lib/formato'
import { Convidar, TrocarPerfil } from '../formularios'
import { alterarMembro, cancelarConvite } from '../acoes'

export const metadata = { title: 'Usuários' }

export default async function Page() {
  const ctx = await exigirPagina('config', 'administrar')
  const d = await ler(ctx, async (db) => ({
    membros: await db.q<{ id: string; nome: string; email: string; ultimo_acesso: string | null; perfil_id: string; perfil: string; proprietario: boolean; ativo: boolean; usuario_id: string }>(
      `select m.id, u.nome, u.email, u.ultimo_acesso, m.perfil_id, p.nome perfil, m.proprietario, m.ativo, u.id usuario_id
       from membros m join usuarios u on u.id = m.usuario_id join perfis p on p.id = m.perfil_id order by m.ativo desc, u.nome`),
    convites: await db.q<{ id: string; email: string; perfil: string; expira_em: string }>(
      `select c.id, c.email, p.nome perfil, c.expira_em from convites c join perfis p on p.id = c.perfil_id where c.aceito_em is null and c.expira_em > now() order by c.criado_em desc`),
    perfis: await db.q<{ id: string; nome: string }>('select id, nome from perfis order by sistema desc, nome'),
    limite: (await db.um<{ l: number | null }>('select p.limite_usuarios l from empresas e left join planos p on p.id = e.plano_id where e.id = app_empresa()'))?.l ?? null,
  }))
  const ativos = d.membros.filter((m) => m.ativo).length
  return (
    <>
      <Cabecalho titulo="Usuários" descricao={`${ativos}${d.limite ? ` de ${d.limite}` : ''} usuários ativos. Cada pessoa entra com o próprio e-mail e vê só o que o perfil permite.`}
        acoes={<Convidar perfis={d.perfis} />} />
      <Cartao>
        <Tabela>
          <thead><tr><Th>Pessoa</Th><Th>Perfil</Th><Th>Último acesso</Th><Th>Situação</Th><Th /></tr></thead>
          <tbody>
            {d.membros.map((m) => (
              <tr key={m.id}>
                <Td><span className="flex items-center gap-2.5"><Avatar nome={m.nome} /><span><span className="block font-medium text-ink">{m.nome}{m.proprietario && <span className="ml-2"><Selo tom="marca">Proprietário</Selo></span>}</span><span className="text-[12px] text-ink-3">{m.email}</span></span></span></Td>
                <Td><TrocarPerfil membroId={m.id} perfilId={m.perfil_id} perfis={d.perfis} bloqueado={m.proprietario} /></Td>
                <Td>{m.ultimo_acesso ? relativo(m.ultimo_acesso) : 'Nunca'}</Td>
                <Td>{m.ativo ? <Selo tom="ok" ponto>Ativo</Selo> : <Selo>Desativado</Selo>}</Td>
                <Td direita>{!m.proprietario && m.usuario_id !== ctx.usuario.id && (
                  <BotaoConfirmar acao={alterarMembro} entrada={{ id: m.id, ativo: !m.ativo }} variante="fantasma" titulo={m.ativo ? 'Desativar acesso' : 'Reativar acesso'}
                    mensagem={m.ativo ? `${m.nome} não conseguirá mais entrar nesta empresa. O histórico continua.` : `${m.nome} volta a acessar a empresa.`} rotulo={m.ativo ? 'Desativar' : 'Reativar'} perigo={m.ativo} />
                )}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </Cartao>
      <Cartao className="mt-4">
        <CartaoTitulo titulo="Convites pendentes" />
        {d.convites.length ? (
          <Tabela><thead><tr><Th>E-mail</Th><Th>Perfil</Th><Th>Expira</Th><Th /></tr></thead>
            <tbody>{d.convites.map((c) => (
              <tr key={c.id}><Td className="text-ink">{c.email}</Td><Td>{c.perfil}</Td><Td>{data(c.expira_em)}</Td>
                <Td direita><BotaoConfirmar acao={cancelarConvite} entrada={{ id: c.id }} variante="fantasma" titulo="Cancelar convite" mensagem="O link deixará de funcionar." rotulo="Cancelar" /></Td></tr>
            ))}</tbody></Tabela>
        ) : <Vazio titulo="Nenhum convite pendente" />}
      </Cartao>
    </>
  )
}
