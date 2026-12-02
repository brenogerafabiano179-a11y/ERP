import { obterContexto } from '@/server/auth'
import { sistema } from '@/server/db'
import { redirect } from 'next/navigation'
import { Cabecalho, Cartao, CartaoTitulo, Tabela, Td, Th } from '@/components/ui/base'
import { relativo } from '@/lib/formato'
import { FormNome, FormSenha, BotaoEncerrar } from './forms'

export const metadata = { title: 'Minha conta' }

function navegador(ua: string | null) {
  if (!ua) return 'Desconhecido'
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const s = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return `${b}${s ? ` · ${s}` : ''}`
}

export default async function Page() {
  const ctx = await obterContexto()
  if (!ctx) redirect('/entrar')
  const sessoes = await sistema((db) => db.q<{ id: string; ip: string | null; user_agent: string | null; criado_em: string }>(
    'select id, ip, user_agent, criado_em from sessoes where usuario_id = $1 and expira_em > now() order by criado_em desc limit 20', [ctx.usuario.id]))
  return (
    <>
      <Cabecalho titulo="Minha conta" descricao={ctx.usuario.email} />
      <div className="grid max-w-3xl gap-4">
        <Cartao><CartaoTitulo titulo="Dados pessoais" /><div className="px-5 pb-5"><FormNome nome={ctx.usuario.nome} /></div></Cartao>
        <Cartao><CartaoTitulo titulo="Senha" descricao="Ao trocar, as outras sessões são encerradas e você recebe um aviso por e-mail." /><div className="px-5 pb-5"><FormSenha /></div></Cartao>
        <Cartao>
          <CartaoTitulo titulo="Sessões ativas" descricao="Dispositivos conectados à sua conta." acoes={sessoes.length > 1 && <BotaoEncerrar />} />
          <Tabela><thead><tr><Th>Dispositivo</Th><Th>IP</Th><Th>Entrou</Th></tr></thead>
            <tbody>{sessoes.map((s) => <tr key={s.id}><Td className="text-ink">{navegador(s.user_agent)}{s.id === ctx.sessaoId && <span className="ml-2 text-[11.5px] font-medium text-brand">esta sessão</span>}</Td><Td>{s.ip ?? '—'}</Td><Td>{relativo(s.criado_em)}</Td></tr>)}</tbody></Tabela>
        </Cartao>
      </div>
    </>
  )
}
