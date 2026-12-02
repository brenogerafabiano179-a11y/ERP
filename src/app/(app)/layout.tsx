import Link from 'next/link'
import { exigirPagina, pode, empresaSomenteLeitura } from '@/server/auth'
import { NAVEGACAO } from '@/lib/navegacao'
import { Shell } from './shell'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await exigirPagina()
  const voc = ctx.seg.vocabulario
  const grupos = NAVEGACAO.map((g) => ({
    titulo: g.titulo,
    itens: g.itens.filter((i) => pode(ctx, i.modulo, 'ver')).map((i) => ({
      href: i.href, icone: i.icone,
      rotulo: i.vocab === 'clientes' ? voc.clientes : i.vocab === 'oss' ? voc.oss : i.rotulo,
    })),
  })).filter((g) => g.itens.length)

  const e = ctx.empresa
  const diasTrial = e.status === 'trial' && e.trial_ate ? Math.ceil((new Date(e.trial_ate + 'T23:59:59-03:00').getTime() - Date.now()) / 86400000) : null
  const bloqueada = empresaSomenteLeitura(ctx)

  return (
    <Shell grupos={grupos} usuario={ctx.usuario} perfil={ctx.perfil?.nome ?? ''}
      empresa={{ id: e.id, nome: e.fantasia || e.razao_social, plano: e.plano_nome ?? '' }} empresas={ctx.empresas}
      aviso={ctx.global.manutencao ? <>Sistema em manutenção: consultas liberadas, lançamentos temporariamente bloqueados.{ctx.global.aviso && ` ${ctx.global.aviso}`}</>
        : ctx.global.aviso ? <>{ctx.global.aviso}</>
        : bloqueada
        ? e.status === 'inadimplente' ? <>Aguardando pagamento: o sistema está em modo somente leitura até a confirmação. <Link href="/configuracoes/assinatura" className="font-semibold underline">Ver fatura</Link></>
        : <>Sua conta está em modo somente leitura. <Link href="/configuracoes/assinatura" className="font-semibold underline">Escolher um plano</Link></>
        : diasTrial != null
          ? <>Teste grátis: {diasTrial <= 0 ? 'último dia' : `${diasTrial} dia${diasTrial > 1 ? 's' : ''} restante${diasTrial > 1 ? 's' : ''}`}. <Link href="/configuracoes/assinatura" className="font-semibold underline">Ver planos</Link></>
          : null}
      avisoTom={bloqueada || ctx.global.manutencao ? 'erro' : 'info'}>
      {children}
    </Shell>
  )
}
