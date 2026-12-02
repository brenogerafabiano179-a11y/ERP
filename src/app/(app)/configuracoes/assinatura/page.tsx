import { exigirPagina, pode, empresaSomenteLeitura } from '@/server/auth'
import { ler } from '@/server/acao'
import { Aviso, Cabecalho, Cartao, CartaoTitulo, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, dataHora, moeda } from '@/lib/formato'
import { MODULOS } from '@/lib/permissoes'
import { Planos } from './planos'
import { cancelarAssinatura } from './acoes'

export const metadata = { title: 'Assinatura' }

export default async function Page() {
  const ctx = await exigirPagina('config')
  const d = await ler(ctx, async (db) => ({
    planos: await db.q<{ id: string; nome: string; preco_mensal: number; limite_usuarios: number | null; limite_filiais: number | null; modulos: string[] }>('select id, nome, preco_mensal, limite_usuarios, limite_filiais, modulos from planos order by ordem'),
    assinatura: await db.um<{ plano: string; status: string; ciclo: string; valor: number; proxima_cobranca: string | null; plano_id: string }>(
      `select p.nome plano, a.status, a.ciclo, a.valor, a.proxima_cobranca, a.plano_id from assinaturas a join planos p on p.id = a.plano_id where a.status <> 'cancelada' order by a.criado_em desc limit 1`),
    faturas: await db.q<{ id: string; descricao: string; valor: number; vencimento: string; status: string; pago_em: string | null }>('select id, descricao, valor, vencimento, status, pago_em from faturas_plataforma order by vencimento desc limit 24'),
  }))
  const e = ctx.empresa
  const leitura = empresaSomenteLeitura(ctx)
  const gateway = Boolean(process.env.PAGAMENTO_GATEWAY)
  const nomes = Object.fromEntries(Object.entries(MODULOS).filter(([, m]) => !m.nucleo).map(([k, m]) => [k, m.nome]))
  return (
    <>
      <Cabecalho titulo="Assinatura" descricao="Plano, cobrança e faturas da sua conta no Growthfy ERP." />
      <div className="grid gap-4">
        {leitura && (e.status === 'inadimplente'
          ? <Aviso tom="erro" titulo="Aguardando pagamento">O acesso completo volta assim que a fatura em aberto for paga. Nada foi apagado.</Aviso>
          : <Aviso tom="erro" titulo={e.status === 'cancelada' ? 'Assinatura cancelada' : e.status === 'suspensa' ? 'Conta suspensa' : 'Teste grátis encerrado'}>O sistema está em modo somente leitura. Escolha um plano para voltar a lançar dados. Nada foi apagado.</Aviso>)}
        <Cartao className="grid gap-4 p-5 sm:grid-cols-4">
          <div><p className="text-[12px] text-ink-3">Situação</p><div className="mt-1"><SeloStatus status={e.status} /></div></div>
          <div><p className="text-[12px] text-ink-3">Plano</p><p className="mt-1 font-medium text-ink">{d.assinatura?.plano ?? '—'} {d.assinatura && <span className="text-ink-3">· {d.assinatura.ciclo}</span>}</p></div>
          <div><p className="text-[12px] text-ink-3">{e.status === 'trial' ? 'Teste até' : 'Próxima cobrança'}</p><p className="mt-1 font-medium text-ink">{data(e.status === 'trial' ? e.trial_ate : d.assinatura?.proxima_cobranca)}</p></div>
          <div><p className="text-[12px] text-ink-3">Valor</p><p className="num mt-1 font-medium text-ink">{d.assinatura ? moeda(d.assinatura.valor) : '—'}</p></div>
        </Cartao>
        {!gateway && <Aviso tom="info" titulo="Pagamento online ainda não ativado">As faturas são geradas normalmente; o pagamento por Pix/boleto/cartão depende de configurar o gateway (ex.: Asaas). Até lá, a equipe Growthfy envia a cobrança e dá baixa manualmente.</Aviso>}
        <Planos planos={d.planos} atualId={d.assinatura?.plano_id ?? null} cicloAtual={d.assinatura?.ciclo ?? 'mensal'} nomes={nomes} podeTrocar={pode(ctx, 'config', 'administrar')} cancelada={e.status === 'cancelada'} />
        <Cartao>
          <CartaoTitulo titulo="Faturas" />
          {d.faturas.length ? (
            <Tabela><thead><tr><Th>Descrição</Th><Th>Vencimento</Th><Th direita>Valor</Th><Th>Status</Th><Th>Pago em</Th></tr></thead>
              <tbody>{d.faturas.map((f) => <tr key={f.id}><Td className="text-ink">{f.descricao}</Td><Td>{data(f.vencimento)}</Td><Td direita className="num">{moeda(f.valor)}</Td><Td><SeloStatus status={f.status} /></Td><Td>{f.pago_em ? dataHora(f.pago_em).slice(0, 10) : '—'}</Td></tr>)}</tbody></Tabela>
          ) : <p className="px-5 pb-5 text-[13px] text-ink-3">Nenhuma fatura ainda. A primeira é gerada quando você escolhe um plano.</p>}
        </Cartao>
        {ctx.proprietario && e.status !== 'cancelada' && (
          <Cartao className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div><p className="font-medium text-ink">Cancelar assinatura</p><p className="text-[13px] text-ink-3">O sistema fica somente leitura. Você pode exportar os dados em Privacidade e voltar quando quiser.</p></div>
            <BotaoConfirmar acao={cancelarAssinatura} entrada={{}} titulo="Cancelar assinatura?" mensagem="Conte o motivo para melhorarmos. A conta fica em modo somente leitura." rotulo="Cancelar assinatura" perigo pedirMotivo tamanho="md" />
          </Cartao>
        )}
      </div>
    </>
  )
}
