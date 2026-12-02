import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho, Cartao } from '@/components/ui/base'
import { FormConfig } from './form'

export const metadata = { title: 'Configuração global' }

export default async function Page() {
  await exigirAdminPagina('config')
  const g = Object.fromEntries((await sistema((db) => db.q<{ chave: string; valor: unknown }>('select chave, valor from config_global'))).map((x) => [x.chave, x.valor]))
  const ia = Boolean(process.env.ANTHROPIC_API_KEY), gw = Boolean(process.env.PAGAMENTO_GATEWAY)
  return (
    <>
      <Cabecalho titulo="Configuração global" descricao="Vale para todas as empresas." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao className="p-5"><FormConfig trial={Number(g.trial_dias ?? 7)} manutencao={g.manutencao === true} aviso={typeof g.aviso === 'string' ? g.aviso : ''} /></Cartao>
        <Cartao className="grid content-start gap-2 p-5 text-[13px]">
          <p className="font-medium text-ink">Integrações (variáveis de ambiente do servidor)</p>
          <p>Assistente de IA (ANTHROPIC_API_KEY): <b className={ia ? 'text-ok' : 'text-bad'}>{ia ? 'configurado' : 'não configurado'}</b>{ia && ` · modelo ${process.env.AI_MODEL || 'claude-sonnet-5-5'}`}</p>
          <p>Gateway de pagamento (PAGAMENTO_GATEWAY): <b className={gw ? 'text-ok' : 'text-bad'}>{gw ? process.env.PAGAMENTO_GATEWAY : 'não configurado'}</b></p>
          <p className="text-ink-3">Chaves nunca são exibidas nem salvas no banco. Altere no painel da hospedagem (Vercel) e publique de novo.</p>
        </Cartao>
      </div>
    </>
  )
}
