import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Indicador } from '@/components/ui/base'
import { moeda } from '@/lib/formato'
import { QuadroCRM, NovaOportunidadeBotao, type Op } from './quadro'

export const metadata = { title: 'CRM e funil' }

export default async function Page() {
  const ctx = await exigirPagina('crm')
  const d = await ler(ctx, async (db) => {
    const etapas = await db.q<{ id: string; nome: string; tipo: string; probabilidade: number }>('select id, nome, tipo, probabilidade from funil_etapas order by ordem')
    const ops = await db.q<Op>(
      `select o.*, p.nome cliente, c.nome responsavel from oportunidades o left join pessoas p on p.id = o.pessoa_id left join colaboradores c on c.id = o.responsavel_id
       where o.atualizado_em > now() - interval '120 days' or o.etapa_id in (select id from funil_etapas where tipo = 'aberta') order by o.atualizado_em desc limit 600`)
    const atividades = await db.q<{ oportunidade_id: string; tipo: string; descricao: string; data: string; nome: string | null }>(
      `select a.oportunidade_id, a.tipo, a.descricao, a.data, u.nome from oportunidade_atividades a left join usuarios u on u.id = a.usuario_id
       where a.oportunidade_id = any($1::uuid[]) order by a.data desc`, [ops.map((o) => o.id)])
    const clientes = await db.q<{ id: string; nome: string }>('select id, nome from pessoas where cliente and ativo order by nome limit 2000')
    const colaboradores = await db.q<{ id: string; nome: string }>('select id, nome from colaboradores where ativo order by nome')
    return { etapas, ops, atividades, clientes, colaboradores }
  })
  const abertas = d.ops.filter((o) => d.etapas.find((e) => e.id === o.etapa_id)?.tipo === 'aberta')
  const ponderado = abertas.reduce((s, o) => s + o.valor * (d.etapas.find((e) => e.id === o.etapa_id)!.probabilidade / 100), 0)
  const ganhas = d.ops.filter((o) => d.etapas.find((e) => e.id === o.etapa_id)?.tipo === 'ganha')
  const perdidas = d.ops.filter((o) => d.etapas.find((e) => e.id === o.etapa_id)?.tipo === 'perdida')
  const conv = ganhas.length + perdidas.length ? (ganhas.length / (ganhas.length + perdidas.length)) * 100 : null
  return (
    <>
      <Cabecalho titulo="CRM e funil de vendas" descricao="Arraste os cartões entre as etapas. Ao gerar orçamento, a oportunidade é ligada à venda e vai para Ganha quando ele for aprovado."
        acoes={pode(ctx, 'crm', 'criar') && <NovaOportunidadeBotao />} />
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Indicador rotulo="Em negociação" valor={moeda(abertas.reduce((s, o) => s + o.valor, 0))} detalhe={`${abertas.length} oportunidade(s)`} />
        <Indicador rotulo="Previsão ponderada" valor={moeda(ponderado)} detalhe="Valor × probabilidade da etapa" />
        <Indicador rotulo="Ganhas (120 dias)" valor={moeda(ganhas.reduce((s, o) => s + o.valor, 0))} detalhe={`${ganhas.length} negócio(s)`} tom="ok" />
        <Indicador rotulo="Taxa de conversão" valor={conv == null ? '—' : `${conv.toFixed(0)}%`} detalhe={`${perdidas.length} perdida(s)`} />
      </div>
      <QuadroCRM etapas={d.etapas} ops={d.ops} atividades={d.atividades} clientes={d.clientes} colaboradores={d.colaboradores} vocCliente={ctx.seg.vocabulario.cliente}
        podeCriar={pode(ctx, 'crm', 'criar')} podeEditar={pode(ctx, 'crm', 'editar')} podeVender={pode(ctx, 'vendas', 'criar')} />
    </>
  )
}
