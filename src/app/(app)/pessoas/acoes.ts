'use server'

import { z } from 'zod'
import { executar, validar, auditar, zOpc, garantirDaEmpresa, ErroNegocio, soDigitos } from '@/server/acao'

const R = ['/pessoas']
const uuidOpc = z.string().uuid().optional().nullable().or(z.literal('')).transform((v) => v || null)

export async function salvarColaborador(e: unknown) {
  const edicao = Boolean((e as { id?: string })?.id)
  return executar('pessoas', edicao ? 'editar' : 'criar', async (db, ctx) => {
    const d = validar(z.object({
      id: uuidOpc, nome: z.string().trim().min(2, 'Informe o nome').max(120), email: z.string().trim().email('E-mail inválido').optional().or(z.literal('')).transform((v) => v || null),
      telefone: zOpc(30), documento: zOpc(20), departamento_id: uuidOpc, cargo_id: uuidOpc, filial_id: uuidOpc, membro_id: uuidOpc,
      comissao_pct: z.coerce.number().min(0, 'Entre 0 e 100').max(100, 'Entre 0 e 100').default(0), admissao: z.string().optional().transform((v) => v || null),
    }), e)
    await garantirDaEmpresa(db, 'departamentos', d.departamento_id, 'Departamento'); await garantirDaEmpresa(db, 'cargos', d.cargo_id, 'Cargo')
    await garantirDaEmpresa(db, 'filiais', d.filial_id, 'Filial'); await garantirDaEmpresa(db, 'membros', d.membro_id, 'Usuário')
    const doc = d.documento ? soDigitos(d.documento) : null
    const v = [d.nome, d.email, d.telefone, doc, d.departamento_id, d.cargo_id, d.filial_id, d.membro_id, d.comissao_pct, d.admissao]
    if (d.id) {
      await db.q(`update colaboradores set nome=$2, email=$3, telefone=$4, documento=$5, departamento_id=$6, cargo_id=$7, filial_id=$8, membro_id=$9, comissao_pct=$10, admissao=$11 where id=$1`, [d.id, ...v])
      await auditar(db, ctx, 'editar', 'colaborador', d.id, null, d)
      return d.id
    }
    const r = await db.um<{ id: string }>(`insert into colaboradores (empresa_id, nome, email, telefone, documento, departamento_id, cargo_id, filial_id, membro_id, comissao_pct, admissao)
      values (app_empresa(),$1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, v)
    await auditar(db, ctx, 'criar', 'colaborador', r!.id, null, d)
    return r!.id
  }, { revalidar: R, msg: 'Colaborador salvo.' })
}

export async function alternarAtivoColaborador(e: { id: string }) {
  return executar('pessoas', 'editar', async (db, ctx) => {
    const r = await db.um<{ ativo: boolean }>('update colaboradores set ativo = not ativo where id = $1 returning ativo', [e.id])
    if (!r) throw new ErroNegocio('Colaborador não encontrado.')
    await auditar(db, ctx, r.ativo ? 'reativar' : 'desativar', 'colaborador', e.id)
  }, { revalidar: R })
}

export async function salvarItemRH(e: unknown) {
  return executar('pessoas', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ tabela: z.enum(['departamentos', 'cargos']), nome: z.string().trim().min(2, 'Informe o nome').max(80) }), e)
    await db.q(`insert into ${d.tabela} (empresa_id, nome) values (app_empresa(), $1)`, [d.nome])
    await auditar(db, ctx, 'criar', d.tabela === 'cargos' ? 'cargo' : 'departamento', null, null, d)
  }, { revalidar: R, msg: 'Adicionado.' })
}

export async function excluirItemRH(e: { tabela: 'departamentos' | 'cargos'; id: string }) {
  return executar('pessoas', 'administrar', async (db, ctx) => {
    const d = validar(z.object({ tabela: z.enum(['departamentos', 'cargos']), id: z.string().uuid() }), e)
    await db.q(`delete from ${d.tabela} where id = $1`, [d.id])
    await auditar(db, ctx, 'excluir', d.tabela === 'cargos' ? 'cargo' : 'departamento', d.id)
  }, { revalidar: R, msg: 'Removido. Colaboradores vinculados ficaram sem esse campo.' })
}
