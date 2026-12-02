'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { exigirAcao, ErroAcesso } from '@/server/auth'
import { tenant } from '@/server/db'
import { validar, ErroNegocio, type Resultado, type Ctx } from '@/server/acao'
import { responder, iaConfigurada, LIMITE_DIARIO } from '@/server/ia'

export async function perguntar(e: unknown): Promise<Resultado<{ conversa_id: string }>> {
  try {
    const ctx = (await exigirAcao('ia', 'ver')) as Ctx
    if (!iaConfigurada()) throw new ErroNegocio('O assistente ainda não foi ativado: falta configurar a chave da API de IA no servidor (ANTHROPIC_API_KEY).')
    const d = validar(z.object({ conversa_id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || null), texto: z.string().trim().min(2, 'Escreva a pergunta').max(2000) }), e)
    const { conversaId, historico } = await tenant(ctx.empresa.id, ctx.usuario.id, async (db) => {
      const usadas = (await db.um<{ n: number }>(`select count(*)::int n from ia_mensagens where papel = 'usuario' and criado_em > now() - interval '1 day'`))!.n
      if (usadas >= LIMITE_DIARIO) throw new ErroNegocio(`Limite de ${LIMITE_DIARIO} perguntas por dia da empresa atingido.`)
      let id = d.conversa_id
      if (id) {
        if (!(await db.um('select 1 from ia_conversas where id = $1 and usuario_id = app_usuario()', [id]))) throw new ErroNegocio('Conversa não encontrada.')
      } else {
        id = (await db.um<{ id: string }>(`insert into ia_conversas (empresa_id, usuario_id, titulo) values (app_empresa(), app_usuario(), $1) returning id`, [d.texto.slice(0, 70)]))!.id
      }
      const ant = await db.q<{ papel: string; conteudo: string }>(`select papel, conteudo from (select papel, conteudo, criado_em from ia_mensagens where conversa_id = $1 and papel in ('usuario','assistente') order by criado_em desc limit 12) x order by criado_em`, [id])
      await db.q(`insert into ia_mensagens (empresa_id, conversa_id, papel, conteudo) values (app_empresa(), $1, 'usuario', $2)`, [id, d.texto])
      return { conversaId: id!, historico: [...ant.map((m) => ({ role: m.papel === 'usuario' ? 'user' as const : 'assistant' as const, content: m.conteudo })), { role: 'user' as const, content: d.texto }] }
    })
    let r
    try { r = await responder(ctx, conversaId, historico) }
    catch (err) { throw new ErroNegocio((err as Error).message || 'O serviço de IA falhou.') }
    await tenant(ctx.empresa.id, ctx.usuario.id, (db) => db.q(
      `insert into ia_mensagens (empresa_id, conversa_id, papel, conteudo, ferramentas, tokens_in, tokens_out) values (app_empresa(), $1, 'assistente', $2, $3, $4, $5)`,
      [conversaId, r.texto, JSON.stringify(r.usadas), r.tin, r.tout]))
    revalidatePath('/assistente')
    return { ok: true, dados: { conversa_id: conversaId } }
  } catch (err) {
    if (err instanceof ErroNegocio || err instanceof ErroAcesso) return { ok: false, erro: err.message }
    console.error(err); return { ok: false, erro: 'Não foi possível responder agora.' }
  }
}

export async function excluirConversa(e: { id: string }): Promise<Resultado> {
  try {
    const ctx = (await exigirAcao('ia', 'ver')) as Ctx
    await tenant(ctx.empresa.id, ctx.usuario.id, (db) => db.q('delete from ia_conversas where id = $1 and usuario_id = app_usuario()', [e.id]))
    revalidatePath('/assistente'); return { ok: true, msg: 'Conversa excluída.' }
  } catch (err) { return { ok: false, erro: (err as Error).message } }
}
