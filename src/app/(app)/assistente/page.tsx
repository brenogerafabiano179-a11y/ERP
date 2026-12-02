import Link from 'next/link'
import { Plus, Trash2 } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { iaConfigurada, FERRAMENTAS } from '@/server/ia'
import { Aviso, Cabecalho, cx } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { relativo } from '@/lib/formato'
import { Chat } from './chat'
import { excluirConversa } from './acoes'

export const metadata = { title: 'Assistente de IA' }

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('ia')
  const c = sp.c && /^[0-9a-f-]{36}$/.test(sp.c) ? sp.c : null
  const d = await ler(ctx, async (db) => {
    const conversas = await db.q<{ id: string; titulo: string; criado_em: string }>('select id, titulo, criado_em from ia_conversas where usuario_id = app_usuario() order by criado_em desc limit 40')
    const mensagens = c ? await db.q<{ papel: string; conteudo: string; ferramentas: { nome: string; ok: boolean }[] | null }>(
      `select m.papel, m.conteudo, m.ferramentas from ia_mensagens m join ia_conversas v on v.id = m.conversa_id where m.conversa_id = $1 and v.usuario_id = app_usuario() and m.papel <> 'ferramenta' order by m.criado_em`, [c]) : []
    return { conversas, mensagens }
  })
  const voc = ctx.seg.vocabulario
  const sugestoes = [
    pode(ctx, 'financeiro') && 'Como está o resultado deste mês comparado ao anterior?',
    pode(ctx, 'financeiro') && 'Quais contas a receber estão vencidas e quem mais deve?',
    pode(ctx, 'vendas') && `Quais ${voc.clientes.toLowerCase()} não compram há mais de 90 dias?`,
    pode(ctx, 'estoque') && 'O que preciso repor no estoque?',
    pode(ctx, 'servicos') && `Como estão os(as) ${voc.oss.toLowerCase()} em aberto?`,
    pode(ctx, 'crm') && 'Quais oportunidades estão paradas no funil?',
  ].filter(Boolean).slice(0, 4) as string[]
  const qtdFerr = FERRAMENTAS.filter((f) => pode(ctx, f.modulo)).length
  return (
    <>
      <Cabecalho titulo="Assistente de IA" descricao={`Consulta ${qtdFerr} fonte(s) de dados permitidas ao seu perfil. Só lê: não altera nenhum registro.`} />
      {!iaConfigurada() && (
        <div className="mb-4"><Aviso tom="aviso" titulo="Depende de configuração externa">
          O assistente está pronto, mas precisa da chave da API de IA (variável <code>ANTHROPIC_API_KEY</code>) no servidor. Sem ela, nenhuma resposta é gerada e nada é simulado.
        </Aviso></div>
      )}
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <aside className="hidden content-start gap-1 lg:grid">
          <Link href="/assistente" className="mb-2 inline-flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] font-medium text-ink hover:border-line-strong"><Plus size={14} /> Nova conversa</Link>
          {d.conversas.map((v) => (
            <div key={v.id} className={cx('group flex items-center gap-1 rounded-md pr-1', v.id === c ? 'bg-subtle' : 'hover:bg-subtle/60')}>
              <Link href={`/assistente?c=${v.id}`} className="min-w-0 flex-1 px-3 py-1.5"><span className="block truncate text-[13px] text-ink">{v.titulo}</span><span className="text-[11.5px] text-ink-4">{relativo(v.criado_em)}</span></Link>
              <span className="opacity-0 group-hover:opacity-100"><BotaoConfirmar acao={excluirConversa} entrada={{ id: v.id }} variante="fantasma" titulo="Excluir conversa?" mensagem="O histórico desta conversa será apagado." rotulo={<Trash2 size={13} />} perigo /></span>
            </div>))}
        </aside>
        <Chat key={c ?? 'nova'} conversaId={c} mensagens={d.mensagens} sugestoes={sugestoes} />
      </div>
    </>
  )
}
