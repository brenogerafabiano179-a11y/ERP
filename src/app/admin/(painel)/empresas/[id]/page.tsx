import { notFound } from 'next/navigation'
import { adminPode, exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao, CartaoTitulo, Indicador, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, dataHora, documento, moeda, numero, relativo, telefone } from '@/lib/formato'
import { mudarStatusEmpresa, baixarFatura } from '../../../acoes'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const a = await exigirAdminPagina('empresas')
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const d = await sistema(async (db) => {
    const e = await db.um<{ id: string; razao_social: string; fantasia: string | null; documento: string | null; email: string | null; telefone: string | null; cidade: string | null; uf: string | null; segmento: string; status: string; trial_ate: string | null; modulos: string[]; plano: string | null; criado_em: string }>(
      `select e.*, e.trial_ate::text, p.nome plano from empresas e left join planos p on p.id = e.plano_id where e.id = $1`, [id])
    if (!e) return null
    // Uso: apenas contagens (sem conteúdo de negócio)
    const uso = (await db.um<{ pessoas: number; vendas30: number; lanc30: number; os30: number; produtos: number; ia30: number }>(
      `select (select count(*)::int from pessoas where empresa_id = $1) pessoas, (select count(*)::int from vendas where empresa_id = $1 and criado_em > now() - interval '30 days') vendas30,
              (select count(*)::int from lancamentos where empresa_id = $1 and criado_em > now() - interval '30 days') lanc30, (select count(*)::int from ordens_servico where empresa_id = $1 and criado_em > now() - interval '30 days') os30,
              (select count(*)::int from produtos where empresa_id = $1) produtos, (select count(*)::int from ia_mensagens where empresa_id = $1 and papel = 'usuario' and criado_em > now() - interval '30 days') ia30`, [id]))!
    const usuarios = await db.q<{ nome: string; email: string; perfil: string; proprietario: boolean; ativo: boolean; ultimo_acesso: string | null }>(
      `select u.nome, u.email, p.nome perfil, m.proprietario, m.ativo, u.ultimo_acesso from membros m join usuarios u on u.id = m.usuario_id join perfis p on p.id = m.perfil_id where m.empresa_id = $1 order by m.proprietario desc, u.nome`, [id])
    const faturas = await db.q<{ id: string; descricao: string; valor: number; vencimento: string; status: string }>('select id, descricao, valor, vencimento::text, status from faturas_plataforma where empresa_id = $1 order by vencimento desc limit 12', [id])
    const hist = await db.q<{ acao: string; nome: string | null; criado_em: string; detalhes: unknown }>(`select x.acao, ad.nome, x.criado_em, x.detalhes from admin_auditoria x left join admins_plataforma ad on ad.id = x.admin_id where x.entidade = 'empresa' and x.entidade_id = $1 order by x.criado_em desc limit 10`, [id])
    return { e, uso, usuarios, faturas, hist }
  })
  if (!d) notFound()
  const { e } = d
  const fin = adminPode(a, 'financeiro')
  return (
    <>
      <Cabecalho titulo={<span className="flex items-center gap-3">{e.fantasia || e.razao_social} <SeloStatus status={e.status} /></span>} voltar={{ href: '/admin/empresas', rotulo: 'Empresas' }}
        descricao={[e.razao_social, e.documento && documento(e.documento), e.segmento, e.plano && `plano ${e.plano}`].filter(Boolean).join(' · ')}
        acoes={<>
          {['trial', 'suspensa'].includes(e.status) && <BotaoConfirmar acao={mudarStatusEmpresa} entrada={{ id, acao: 'estender_teste', dias: 7 }} titulo="Estender teste em 7 dias?" mensagem={`Teste atual até ${data(e.trial_ate)}.`} rotulo="Estender teste +7" tamanho="md" />}
          {['suspensa', 'inadimplente'].includes(e.status) && <BotaoConfirmar acao={mudarStatusEmpresa} entrada={{ id, acao: 'reativar' }} titulo="Reativar empresa?" mensagem="Sem assinatura paga, volta ao teste por 3 dias." rotulo="Reativar" tamanho="md" variante="primario" />}
          {!['suspensa', 'cancelada'].includes(e.status) && <BotaoConfirmar acao={mudarStatusEmpresa} entrada={{ id, acao: 'suspender' }} titulo="Suspender empresa?" mensagem="Os usuários perdem acesso a tudo, exceto à tela de assinatura. Os dados são mantidos." rotulo="Suspender" perigo pedirMotivo tamanho="md" />}
        </>} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Indicador rotulo="Cadastros" valor={numero(d.uso.pessoas)} /><Indicador rotulo="Produtos" valor={numero(d.uso.produtos)} />
        <Indicador rotulo="Vendas (30d)" valor={numero(d.uso.vendas30)} /><Indicador rotulo="Lançamentos (30d)" valor={numero(d.uso.lanc30)} />
        <Indicador rotulo="OS (30d)" valor={numero(d.uso.os30)} /><Indicador rotulo="Perguntas IA (30d)" valor={numero(d.uso.ia30)} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-4">
          <Cartao><CartaoTitulo titulo="Usuários" />
            <Tabela><thead><tr><Th>Nome</Th><Th>Perfil</Th><Th>Último acesso</Th></tr></thead>
              <tbody>{d.usuarios.map((u) => <tr key={u.email} className={u.ativo ? '' : 'opacity-50'}><Td><span className="font-medium text-ink">{u.nome}</span>{u.proprietario && <span className="ml-2 text-[11.5px] text-brand">proprietário</span>}<span className="block text-[12px] text-ink-3">{u.email}</span></Td><Td>{u.perfil}</Td><Td>{u.ultimo_acesso ? relativo(u.ultimo_acesso) : 'nunca'}</Td></tr>)}</tbody></Tabela>
          </Cartao>
          <Cartao><CartaoTitulo titulo="Faturas" />
            {d.faturas.length ? <Tabela><thead><tr><Th>Descrição</Th><Th>Vencimento</Th><Th direita>Valor</Th><Th>Status</Th><Th /></tr></thead>
              <tbody>{d.faturas.map((f) => <tr key={f.id}><Td>{f.descricao}</Td><Td>{data(f.vencimento)}</Td><Td direita className="num">{moeda(f.valor)}</Td><Td><SeloStatus status={f.status} /></Td>
                <Td direita>{fin && ['pendente', 'vencida'].includes(f.status) && <BotaoConfirmar acao={baixarFatura} entrada={{ id: f.id, acao: 'pagar' }} titulo="Confirmar pagamento?" mensagem={`Marca ${moeda(f.valor)} como pago e ativa a assinatura.`} rotulo="Dar baixa" variante="primario" />}</Td></tr>)}</tbody></Tabela>
              : <p className="px-5 pb-5 text-[13px] text-ink-3">Nenhuma fatura.</p>}
          </Cartao>
        </div>
        <div className="grid content-start gap-4">
          <Cartao className="p-5 text-[13px]"><dl className="grid gap-3">
            <div><dt className="text-[12px] text-ink-3">Contato</dt><dd>{e.email ?? '—'}<span className="block">{e.telefone ? telefone(e.telefone) : ''}</span></dd></div>
            <div><dt className="text-[12px] text-ink-3">Cidade</dt><dd>{[e.cidade, e.uf].filter(Boolean).join(' / ') || '—'}</dd></div>
            <div><dt className="text-[12px] text-ink-3">Módulos ativos</dt><dd>{e.modulos.join(', ')}</dd></div>
            <div><dt className="text-[12px] text-ink-3">Cliente desde</dt><dd>{dataHora(e.criado_em).slice(0, 10)}</dd></div>
          </dl></Cartao>
          <Cartao><CartaoTitulo titulo="Histórico no painel" />
            <ul className="grid gap-2 px-5 pb-4 text-[12.5px]">{d.hist.length ? d.hist.map((h, i) => <li key={i}><b className="text-ink">{h.acao}</b> · {h.nome ?? '—'} · {relativo(h.criado_em)}</li>) : <li className="text-ink-3">Nenhuma ação ainda.</li>}</ul>
          </Cartao>
        </div>
      </div>
    </>
  )
}
