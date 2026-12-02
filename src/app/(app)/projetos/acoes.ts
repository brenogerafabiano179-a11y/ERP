'use server'

import { z } from 'zod'
import { executar, validar, auditar, zOpc, garantirDaEmpresa, ErroNegocio } from '@/server/acao'

const R = ['/projetos']
const uuidOpc = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null)
const dataOpc = z.string().optional().nullable().transform((v) => v || null)

export async function salvarProjeto(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('projetos', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({ id: uuidOpc, nome: z.string().trim().min(2, 'Informe o nome').max(140), pessoa_id: uuidOpc, responsavel_id: uuidOpc,
      status: z.enum(['planejado', 'ativo', 'pausado', 'concluido', 'cancelado']), inicio: dataOpc, prazo: dataOpc,
      orcamento: z.union([z.literal(''), z.coerce.number().min(0)]).optional().transform((v) => (v === '' || v == null ? null : Number(v))), descricao: zOpc(3000) }), e)
    if (d.inicio && d.prazo && d.prazo < d.inicio) throw new ErroNegocio('O prazo deve ser depois do início.', { prazo: 'Antes do início' })
    await garantirDaEmpresa(db, 'pessoas', d.pessoa_id, 'Cliente'); await garantirDaEmpresa(db, 'colaboradores', d.responsavel_id, 'Responsável')
    const v = [d.nome, d.pessoa_id, d.responsavel_id, d.status, d.inicio, d.prazo, d.orcamento, d.descricao]
    if (d.id) {
      await db.q('update projetos set nome=$2, pessoa_id=$3, responsavel_id=$4, status=$5, inicio=$6, prazo=$7, orcamento=$8, descricao=$9 where id=$1', [d.id, ...v])
      await auditar(db, ctx, 'editar', 'projeto', d.id, null, d); return d.id
    }
    const r = await db.um<{ id: string }>('insert into projetos (empresa_id, nome, pessoa_id, responsavel_id, status, inicio, prazo, orcamento, descricao) values (app_empresa(),$1,$2,$3,$4,$5,$6,$7,$8) returning id', v)
    await auditar(db, ctx, 'criar', 'projeto', r!.id, null, d); return r!.id
  }, { revalidar: R, msg: 'Projeto salvo.' })
}

export async function salvarTarefa(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('projetos', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({ id: uuidOpc, projeto_id: uuidOpc, titulo: z.string().trim().min(2, 'Informe o título').max(200), descricao: zOpc(3000), responsavel_id: uuidOpc,
      status: z.enum(['a_fazer', 'fazendo', 'revisao', 'feito']).default('a_fazer'), prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).default('normal'), prazo: dataOpc }), e)
    await garantirDaEmpresa(db, 'projetos', d.projeto_id, 'Projeto'); await garantirDaEmpresa(db, 'colaboradores', d.responsavel_id, 'Responsável')
    if (d.id) {
      await db.q(`update tarefas set projeto_id=$2, titulo=$3, descricao=$4, responsavel_id=$5, status=$6, prioridade=$7, prazo=$8,
        concluida_em = case when $6 = 'feito' then coalesce(concluida_em, now()) else null end where id=$1`, [d.id, d.projeto_id, d.titulo, d.descricao, d.responsavel_id, d.status, d.prioridade, d.prazo])
      await auditar(db, ctx, 'editar', 'tarefa', d.id, null, d); return d.id
    }
    const r = await db.um<{ id: string }>(`insert into tarefas (empresa_id, projeto_id, titulo, descricao, responsavel_id, status, prioridade, prazo, ordem, criado_por, concluida_em)
      values (app_empresa(),$1,$2,$3,$4,$5,$6,$7,(select coalesce(max(ordem),0)+1 from tarefas), app_usuario(), case when $5 = 'feito' then now() end) returning id`,
      [d.projeto_id, d.titulo, d.descricao, d.responsavel_id, d.status, d.prioridade, d.prazo])
    return r!.id
  }, { revalidar: R, msg: 'Tarefa salva.' })
}

export async function moverTarefa(e: { id: string; status: string }) {
  return executar('projetos', 'editar', async (db) => {
    const d = validar(z.object({ id: z.string().uuid(), status: z.enum(['a_fazer', 'fazendo', 'revisao', 'feito']) }), e)
    const r = await db.q(`update tarefas set status = $2, concluida_em = case when $2 = 'feito' then coalesce(concluida_em, now()) else null end where id = $1 returning id`, [d.id, d.status])
    if (!r.length) throw new ErroNegocio('Tarefa não encontrada.')
  }, { revalidar: R })
}

export async function excluirTarefa(e: { id: string }) {
  return executar('projetos', 'excluir', async (db, ctx) => {
    await db.q('delete from tarefas where id = $1', [e.id]); await auditar(db, ctx, 'excluir', 'tarefa', e.id)
  }, { revalidar: R, msg: 'Tarefa excluída.' })
}
