'use server'

import { z } from 'zod'
import { executar, validar, auditar, ErroNegocio, zOpc, garantirDaEmpresa } from '@/server/acao'

const R = ['/crm']
const uuidOpc = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null)

export async function salvarOportunidade(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('crm', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({
      id: uuidOpc, titulo: z.string().trim().min(2, 'Informe o título').max(160), pessoa_id: uuidOpc,
      contato_nome: zOpc(120), contato_telefone: zOpc(30), contato_email: zOpc(160),
      etapa_id: z.string().uuid('Escolha a etapa'), responsavel_id: uuidOpc,
      valor: z.coerce.number().min(0).default(0), previsao: z.string().optional().transform((v) => v || null), origem: zOpc(60),
    }), e)
    if (!d.pessoa_id && !d.contato_nome) throw new ErroNegocio('Escolha um cliente ou informe o nome do contato.', { contato_nome: 'Obrigatório sem cliente' })
    await garantirDaEmpresa(db, 'pessoas', d.pessoa_id, 'Cliente'); await garantirDaEmpresa(db, 'funil_etapas', d.etapa_id, 'Etapa'); await garantirDaEmpresa(db, 'colaboradores', d.responsavel_id, 'Responsável')
    if (d.id) {
      await db.q(`update oportunidades set titulo=$2, pessoa_id=$3, contato_nome=$4, contato_telefone=$5, contato_email=$6, etapa_id=$7, responsavel_id=$8, valor=$9, previsao=$10, origem=$11, atualizado_em=now() where id=$1`,
        [d.id, d.titulo, d.pessoa_id, d.contato_nome, d.contato_telefone, d.contato_email, d.etapa_id, d.responsavel_id, d.valor, d.previsao, d.origem])
      await auditar(db, ctx, 'editar', 'oportunidade', d.id, null, d)
      return d.id
    }
    const r = await db.um<{ id: string }>(`insert into oportunidades (empresa_id, titulo, pessoa_id, contato_nome, contato_telefone, contato_email, etapa_id, responsavel_id, valor, previsao, origem)
      values (app_empresa(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [d.titulo, d.pessoa_id, d.contato_nome, d.contato_telefone, d.contato_email, d.etapa_id, d.responsavel_id, d.valor, d.previsao, d.origem])
    await db.q(`insert into oportunidade_atividades (empresa_id, oportunidade_id, tipo, descricao, usuario_id) values (app_empresa(), $1, 'nota', 'Oportunidade criada', app_usuario())`, [r!.id])
    await auditar(db, ctx, 'criar', 'oportunidade', r!.id, null, d)
    return r!.id
  }, { revalidar: R, msg: 'Oportunidade salva.' })
}

export async function moverOportunidade(e: { id: string; etapa_id: string; motivo_perda?: string }) {
  return executar('crm', 'editar', async (db, ctx) => {
    const d = validar(z.object({ id: z.string().uuid(), etapa_id: z.string().uuid(), motivo_perda: zOpc(300) }), e)
    const et = await db.um<{ nome: string; tipo: string }>('select nome, tipo from funil_etapas where id = $1', [d.etapa_id])
    if (!et) throw new ErroNegocio('Etapa inválida.')
    if (et.tipo === 'perdida' && !d.motivo_perda) throw new ErroNegocio('Informe o motivo da perda.')
    const a = await db.um<{ etapa: string }>('select f.nome etapa from oportunidades o join funil_etapas f on f.id = o.etapa_id where o.id = $1', [d.id])
    if (!a) throw new ErroNegocio('Oportunidade não encontrada.')
    await db.q('update oportunidades set etapa_id = $2, motivo_perda = $3, atualizado_em = now() where id = $1', [d.id, d.etapa_id, et.tipo === 'perdida' ? d.motivo_perda : null])
    await db.q(`insert into oportunidade_atividades (empresa_id, oportunidade_id, tipo, descricao, usuario_id) values (app_empresa(), $1, 'mudanca_etapa', $2, app_usuario())`,
      [d.id, `${a.etapa} → ${et.nome}${d.motivo_perda ? ` (motivo: ${d.motivo_perda})` : ''}`])
    await auditar(db, ctx, 'mover', 'oportunidade', d.id, { etapa: a.etapa }, { etapa: et.nome })
  }, { revalidar: R })
}

export async function registrarAtividade(e: unknown) {
  return executar('crm', 'editar', async (db) => {
    const d = validar(z.object({ oportunidade_id: z.string().uuid(), tipo: z.enum(['nota', 'ligacao', 'reuniao', 'email', 'whatsapp', 'tarefa']), descricao: z.string().trim().min(2, 'Descreva a atividade').max(1000) }), e)
    const o = await db.um('select 1 from oportunidades where id = $1', [d.oportunidade_id])
    if (!o) throw new ErroNegocio('Oportunidade não encontrada.')
    await db.q(`insert into oportunidade_atividades (empresa_id, oportunidade_id, tipo, descricao, usuario_id) values (app_empresa(), $1,$2,$3, app_usuario())`, [d.oportunidade_id, d.tipo, d.descricao])
  }, { revalidar: R, msg: 'Atividade registrada.' })
}

export async function excluirOportunidade(e: { id: string }) {
  return executar('crm', 'excluir', async (db, ctx) => {
    await db.q('delete from oportunidades where id = $1', [e.id])
    await auditar(db, ctx, 'excluir', 'oportunidade', e.id)
  }, { revalidar: R, msg: 'Oportunidade excluída.' })
}
