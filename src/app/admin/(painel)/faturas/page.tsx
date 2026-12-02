import Link from 'next/link'
import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { AbasUrl, BotaoConfirmar } from '@/components/ui/cliente'
import { data, moeda } from '@/lib/formato'
import { baixarFatura } from '../../acoes'

export const metadata = { title: 'Faturas' }

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const sp = await searchParams
  await exigirAdminPagina('financeiro')
  const aba = sp.aba ?? 'abertas'
  const w = aba === 'abertas' ? "f.status in ('pendente','vencida')" : aba === 'pagas' ? "f.status = 'paga'" : 'true'
  const linhas = await sistema((db) => db.q<{ id: string; empresa_id: string; empresa: string; descricao: string; valor: number; vencimento: string; status: string; pago_em: string | null }>(
    `select f.id, f.empresa_id, coalesce(e.fantasia, e.razao_social) empresa, f.descricao, f.valor, f.vencimento::text, case when f.status = 'pendente' and f.vencimento < current_date then 'vencida' else f.status end status, f.pago_em
     from faturas_plataforma f join empresas e on e.id = f.empresa_id where ${w} order by f.vencimento desc limit 300`))
  return (
    <>
      <Cabecalho titulo="Assinaturas e faturas" descricao="Sem gateway configurado, a baixa é manual (após conferir o Pix/boleto). Com gateway, o webhook fará isso automaticamente." />
      <Cartao>
        <div className="border-b border-line px-4 py-3"><AbasUrl padrao="abertas" opcoes={[{ valor: 'abertas', rotulo: 'Em aberto' }, { valor: 'pagas', rotulo: 'Pagas' }, { valor: 'todas', rotulo: 'Todas' }]} /></div>
        <Tabela>
          <thead><tr><Th>Empresa</Th><Th>Descrição</Th><Th>Vencimento</Th><Th direita>Valor</Th><Th>Status</Th><Th /></tr></thead>
          <tbody>{linhas.map((f) => <tr key={f.id}>
            <Td><Link className="font-medium text-ink hover:underline" href={`/admin/empresas/${f.empresa_id}`}>{f.empresa}</Link></Td><Td>{f.descricao}</Td><Td>{data(f.vencimento)}</Td>
            <Td direita className="num">{moeda(f.valor)}</Td><Td><SeloStatus status={f.status} /></Td>
            <Td direita>{['pendente', 'vencida'].includes(f.status) && <span className="inline-flex gap-1">
              <BotaoConfirmar acao={baixarFatura} entrada={{ id: f.id, acao: 'pagar' }} titulo="Confirmar pagamento?" mensagem={`${f.empresa}: ${moeda(f.valor)}. Ativa a assinatura.`} rotulo="Dar baixa" variante="primario" />
              <BotaoConfirmar acao={baixarFatura} entrada={{ id: f.id, acao: 'cancelar' }} titulo="Cancelar fatura?" mensagem="A fatura deixa de ser cobrada." rotulo="Cancelar" variante="fantasma" perigo />
            </span>}</Td></tr>)}</tbody>
        </Tabela>
        {!linhas.length && <p className="p-5 text-[13px] text-ink-3">Nenhuma fatura.</p>}
      </Cartao>
    </>
  )
}
