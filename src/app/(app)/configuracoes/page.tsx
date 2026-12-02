import Link from 'next/link'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Selo, SeloStatus } from '@/components/ui/base'
import { MODULOS, type Modulo } from '@/lib/permissoes'
import { data, moeda } from '@/lib/formato'

export const metadata = { title: 'Configurações' }

export default async function Page() {
  const ctx = await exigirPagina('config')
  const d = await ler(ctx, async (db) => ({
    membros: (await db.um<{ n: number }>('select count(*)::int n from membros where ativo'))!.n,
    filiais: (await db.um<{ n: number }>('select count(*)::int n from filiais where ativo'))!.n,
    plano: await db.um<{ nome: string; preco_mensal: number; limite_usuarios: number | null; limite_filiais: number | null }>(
      'select p.nome, p.preco_mensal, p.limite_usuarios, p.limite_filiais from empresas e join planos p on p.id = e.plano_id where e.id = app_empresa()'),
  }))
  const e = ctx.empresa
  return (
    <>
      <Cabecalho titulo="Configurações" descricao="Resumo da conta. Use o menu ao lado para alterar cada parte." />
      <div className="grid gap-4 md:grid-cols-2">
        <Cartao className="p-5">
          <p className="text-[12.5px] text-ink-3">Empresa</p>
          <p className="mt-1 text-[16px] font-semibold">{e.fantasia || e.razao_social}</p>
          <p className="text-[13px] text-ink-3">Segmento: {ctx.seg.nome}</p>
          <Link href="/configuracoes/empresa" className="mt-3 inline-block text-[13px] font-medium text-brand hover:underline">Editar dados →</Link>
        </Cartao>
        <Cartao className="p-5">
          <p className="text-[12.5px] text-ink-3">Plano</p>
          <p className="mt-1 flex items-center gap-2 text-[16px] font-semibold">{d.plano?.nome ?? 'Sem plano'} <SeloStatus status={e.status} /></p>
          <p className="text-[13px] text-ink-3">{d.plano ? `${moeda(d.plano.preco_mensal)}/mês` : ''}{e.status === 'trial' && e.trial_ate ? ` · teste até ${data(e.trial_ate)}` : ''}</p>
          <Link href="/configuracoes/assinatura" className="mt-3 inline-block text-[13px] font-medium text-brand hover:underline">Ver plano e faturas →</Link>
        </Cartao>
        <Cartao className="p-5">
          <p className="text-[12.5px] text-ink-3">Equipe</p>
          <p className="mt-1 text-[16px] font-semibold num">{d.membros}{d.plano?.limite_usuarios ? ` de ${d.plano.limite_usuarios}` : ''} usuários · {d.filiais}{d.plano?.limite_filiais ? ` de ${d.plano.limite_filiais}` : ''} filiais</p>
          <Link href="/configuracoes/usuarios" className="mt-3 inline-block text-[13px] font-medium text-brand hover:underline">Gerenciar usuários →</Link>
        </Cartao>
        <Cartao className="p-5">
          <p className="text-[12.5px] text-ink-3">Módulos ativos</p>
          <div className="mt-2 flex flex-wrap gap-1.5">{e.modulos.filter((m) => m in MODULOS).map((m) => <Selo key={m} tom="marca">{MODULOS[m as Modulo].nome}</Selo>)}</div>
          <Link href="/configuracoes/modulos" className="mt-3 inline-block text-[13px] font-medium text-brand hover:underline">Ligar ou desligar módulos →</Link>
        </Cartao>
      </div>
    </>
  )
}
