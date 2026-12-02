'use server'

import { z } from 'zod'
import { executar, validar, ErroNegocio } from '@/server/acao'

const R = ['/configuracoes/suporte']

export async function abrirChamado(e: unknown) {
  return executar('config', 'ver', async (db, ctx) => {
    const d = validar(z.object({ assunto: z.string().trim().min(4, 'Descreva o assunto').max(140), texto: z.string().trim().min(10, 'Conte um pouco mais').max(5000),
      prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).default('normal') }), e)
    const abertos = (await db.um<{ n: number }>(`select count(*)::int n from chamados where status in ('aberto','em_atendimento')`))!.n
    if (abertos >= 10) throw new ErroNegocio('Há 10 chamados em aberto. Aguarde a resposta ou complemente um deles.')
    const c = await db.um<{ id: string }>(`insert into chamados (empresa_id, usuario_id, assunto, prioridade) values (app_empresa(), app_usuario(), $1, $2) returning id`, [d.assunto, d.prioridade])
    await db.q(`insert into chamado_mensagens (chamado_id, autor, autor_nome, texto) values ($1, 'cliente', $2, $3)`, [c!.id, ctx.usuario.nome, d.texto])
    return c!.id
  }, { revalidar: R, msg: 'Chamado aberto. Respondemos por aqui.', mesmoSomenteLeitura: true })
}

export async function responderChamado(e: unknown) {
  return executar('config', 'ver', async (db, ctx) => {
    const d = validar(z.object({ chamado_id: z.string().uuid(), texto: z.string().trim().min(2, 'Escreva a mensagem').max(5000) }), e)
    const c = await db.um<{ status: string }>('select status from chamados where id = $1', [d.chamado_id])
    if (!c) throw new ErroNegocio('Chamado não encontrado.')
    await db.q(`insert into chamado_mensagens (chamado_id, autor, autor_nome, texto) values ($1, 'cliente', $2, $3)`, [d.chamado_id, ctx.usuario.nome, d.texto])
    await db.q(`update chamados set atualizado_em = now(), status = case when status in ('resolvido','fechado') then 'aberto' else status end where id = $1`, [d.chamado_id])
  }, { revalidar: R, msg: 'Mensagem enviada.', mesmoSomenteLeitura: true })
}
