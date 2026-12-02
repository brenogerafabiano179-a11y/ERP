import Link from 'next/link'
import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Aviso, Cabecalho, Cartao, CartaoTitulo, Indicador, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { data, moeda, numero, relativo } from '@/lib/formato'

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ sem_acesso?: string }> }) {
  const sp = await searchParams
  await exigirAdminPagina()
  const d = await sistema(async (db) => ({
    emp: (await db.um<{ total: number; trial: number; ativa: number; inad: number; susp: number; canc: number; novas30: number }>(
      `select count(*)::int total, count(*) filter (where status='trial')::int trial, count(*) filter (where status='ativa')::int ativa, count(*) filter (where status='inadimplente')::int inad,
              count(*) filter (where status='suspensa')::int susp, count(*) filter (where status='cancelada')::int canc, count(*) filter (where criado_em > now() - interval '30 days')::int novas30 from empresas where onboarding_ok`))!,
    mrr: (await db.um<{ mrr: number; canc30: number }>(`select coalesce(sum(case when ciclo='anual' then valor/12 else valor end) filter (where status='ativa'),0) mrr,
              count(*) filter (where status='cancelada' and cancelada_em > now() - interval '30 days')::int canc30 from assinaturas`))!,
    usuarios: (await db.um<{ total: number; ativos7: number }>(`select count(*)::int total, count(*) filter (where ultimo_acesso > now() - interval '7 days')::int ativos7 from usuarios`))!,
    faturas: (await db.um<{ pend: number; valor: number; vencidas: number }>(`select count(*)::int pend, coalesce(sum(valor),0) valor, count(*) filter (where vencimento < current_date)::int vencidas from faturas_plataforma where status in ('pendente','vencida')`))!,
    chamados: (await db.um<{ abertos: number; urgentes: number }>(`select count(*) filter (where status in ('aberto','em_atendimento'))::int abertos, count(*) filter (where status in ('aberto','em_atendimento') and prioridade in ('alta','urgente'))::int urgentes from chamados`))!,
    segmentos: await db.q<{ segmento: string; n: number }>(`select segmento, count(*)::int n from empresas where onboarding_ok and status <> 'cancelada' group by 1 order by 2 desc`),
    recentes: await db.q<{ id: string; nome: string; segmento: string; status: string; criado_em: string; trial_ate: string | null }>(
      `select id, coalesce(fantasia, razao_social) nome, segmento, status, criado_em, trial_ate from empresas where onboarding_ok order by criado_em desc limit 8`),
    rotina: (await db.um<{ valor: { quando: string; renovacoes: number; empresas_inadimplentes: number } }>(`select valor from config_global where chave = 'ultima_rotina'`))?.valor ?? null,
    expirando: await db.q<{ id: string; nome: string; trial_ate: string }>(`select id, coalesce(fantasia, razao_social) nome, trial_ate::text from empresas where status = 'trial' and trial_ate between current_date and current_date + 3 order by trial_ate`),
  }))
  const conv = d.emp.ativa + d.emp.canc + d.emp.inad > 0 ? Math.round((d.emp.ativa / Math.max(1, d.emp.total - d.emp.trial)) * 100) : null
  return (
    <>
      <Cabecalho titulo="Visão geral" descricao="Indicadores da plataforma. Dados de negócio das empresas não aparecem aqui (LGPD): só metadados de conta e uso." />
      {sp.sem_acesso && <div className="mb-4"><Aviso tom="aviso">Seu papel no painel não dá acesso àquela área.</Aviso></div>}
      {(!d.rotina || Date.now() - new Date(d.rotina.quando).getTime() > 26 * 3600e3) && (
        <div className="mb-4"><Aviso tom="erro" titulo="Rotina diária parada">{d.rotina ? `Última execução ${relativo(d.rotina.quando)}.` : 'Ainda não rodou nenhuma vez.'} Sem ela, faturas de renovação não são geradas e inadimplentes não são bloqueados. Confira o Cron da Vercel e a variável CRON_SECRET.</Aviso></div>
      )}
      {(!process.env.RESEND_API_KEY || !process.env.EMAIL_REMETENTE) && <div className="mb-4"><Aviso tom="aviso" titulo="E-mail não configurado">Recuperação de senha, convites e avisos de cobrança não estão sendo enviados. Configure RESEND_API_KEY e EMAIL_REMETENTE.</Aviso></div>}
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Indicador rotulo="MRR" valor={moeda(d.mrr.mrr)} detalhe={`${d.emp.ativa} assinante(s) ativo(s)`} tom="ok" />
        <Indicador rotulo="Empresas em teste" valor={numero(d.emp.trial)} detalhe={`${d.expirando.length} terminam em até 3 dias`} />
        <Indicador rotulo="Novas em 30 dias" valor={numero(d.emp.novas30)} detalhe={conv == null ? 'Sem histórico de conversão' : `Conversão ${conv}% após o teste`} />
        <Indicador rotulo="Cancelamentos 30 dias" valor={numero(d.mrr.canc30)} tom={d.mrr.canc30 ? 'erro' : 'neutro'} />
        <Indicador rotulo="Faturas em aberto" valor={moeda(d.faturas.valor)} detalhe={`${d.faturas.pend} fatura(s) · ${d.faturas.vencidas} vencida(s)`} tom={d.faturas.vencidas ? 'erro' : 'neutro'} />
        <Indicador rotulo="Inadimplentes / suspensas" valor={`${d.emp.inad} / ${d.emp.susp}`} />
        <Indicador rotulo="Usuários" valor={numero(d.usuarios.total)} detalhe={`${d.usuarios.ativos7} ativos nos últimos 7 dias`} />
        <Indicador rotulo="Chamados abertos" valor={numero(d.chamados.abertos)} detalhe={`${d.chamados.urgentes} alta/urgente`} tom={d.chamados.urgentes ? 'erro' : 'neutro'} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Cartao><CartaoTitulo titulo="Empresas recentes" acoes={<Link href="/admin/empresas" className="text-[13px] text-brand hover:underline">Ver todas</Link>} />
          <Tabela><thead><tr><Th>Empresa</Th><Th>Segmento</Th><Th>Status</Th><Th>Criada</Th></tr></thead>
            <tbody>{d.recentes.map((e) => <tr key={e.id}><Td><Link className="font-medium text-ink hover:underline" href={`/admin/empresas/${e.id}`}>{e.nome}</Link></Td><Td>{e.segmento}</Td><Td><SeloStatus status={e.status} /></Td><Td>{relativo(e.criado_em)}</Td></tr>)}</tbody></Tabela>
        </Cartao>
        <div className="grid content-start gap-4">
          <Cartao><CartaoTitulo titulo="Teste terminando" />
            <ul className="grid gap-2 px-5 pb-4 text-[13px]">{d.expirando.length ? d.expirando.map((e) => <li key={e.id} className="flex justify-between"><Link className="hover:underline" href={`/admin/empresas/${e.id}`}>{e.nome}</Link><span className="text-ink-3">{data(e.trial_ate)}</span></li>) : <li className="text-ink-3">Nenhuma.</li>}</ul>
          </Cartao>
          <Cartao><CartaoTitulo titulo="Por segmento" />
            <ul className="grid gap-1.5 px-5 pb-4 text-[13px]">{d.segmentos.map((s) => <li key={s.segmento} className="flex justify-between"><span>{s.segmento}</span><span className="num text-ink-3">{s.n}</span></li>)}</ul>
          </Cartao>
        </div>
      </div>
    </>
  )
}
