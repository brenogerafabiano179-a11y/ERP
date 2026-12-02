'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { sistema } from '@/server/db'
import { autenticar, criarSessao, encerrarSessao, hashSenha, hashToken, obterContexto, COOKIE } from '@/server/auth'
import { ErroNegocio, validar, soDigitos, type Resultado } from '@/server/acao'
import { criarEmpresa } from '@/server/servicos/onboarding'
import { LISTA_MODULOS, type Modulo } from '@/lib/permissoes'
import { SEGMENTOS } from '@/lib/segmentos'
import { validaDocumento } from '@/lib/formato'
import { cookies } from 'next/headers'

const senhaForte = z.string().min(8, 'Mínimo de 8 caracteres').max(200).regex(/[A-Za-z]/, 'Inclua letras').regex(/\d/, 'Inclua números')

export async function entrar(e: { email: string; senha: string }): Promise<Resultado> {
  const d = validar(z.object({ email: z.string().email('E-mail inválido'), senha: z.string().min(1, 'Informe a senha') }), e)
  const r = await autenticar(d.email, d.senha)
  if (!r.ok) return { ok: false, erro: r.erro }
  await criarSessao(r.usuarioId)
  redirect('/inicio')
}

export async function cadastrar(e: unknown): Promise<Resultado> {
  try {
    const d = validar(z.object({
      nome: z.string().trim().min(3, 'Informe seu nome completo').max(120),
      email: z.string().trim().toLowerCase().email('E-mail inválido'),
      senha: senhaForte,
      aceite: z.literal(true, { message: 'É preciso aceitar os termos e a política de privacidade' }),
    }), e)
    const existe = await sistema((db) => db.um('select 1 from usuarios where email = $1', [d.email]))
    if (existe) throw new ErroNegocio('Já existe uma conta com este e-mail. Entre com sua senha.', { email: 'E-mail já cadastrado' })
    const h = await hashSenha(d.senha)
    const u = await sistema((db) => db.um<{ id: string }>('insert into usuarios (email, nome, senha_hash) values ($1,$2,$3) returning id', [d.email, d.nome, h]))
    await criarSessao(u!.id)
  } catch (err) {
    if (err instanceof ErroNegocio) return { ok: false, erro: err.message, campos: err.campos }
    console.error(err); return { ok: false, erro: 'Não foi possível criar a conta agora.' }
  }
  redirect('/onboarding')
}

export async function sair() {
  await encerrarSessao()
  redirect('/entrar')
}

export async function concluirOnboarding(e: unknown): Promise<Resultado> {
  const ctx = await obterContexto()
  if (!ctx) return { ok: false, erro: 'Sessão expirada. Entre novamente.' }
  try {
    const d = validar(z.object({
      razao_social: z.string().trim().min(2, 'Informe o nome da empresa').max(160),
      fantasia: z.string().trim().max(120).optional().transform((v) => v || null),
      documento: z.string().optional().transform((v) => soDigitos(v) || null)
        .refine((v) => !v || validaDocumento(v), 'CNPJ ou CPF inválido'),
      telefone: z.string().optional().transform((v) => soDigitos(v) || null),
      cidade: z.string().trim().max(80).optional().transform((v) => v || null),
      uf: z.string().trim().toUpperCase().max(2).optional().transform((v) => v || null),
      segmento: z.enum(SEGMENTOS.map((s) => s.id) as [string, ...string[]], { message: 'Escolha o tipo de negócio' }),
      modulos: z.array(z.enum(LISTA_MODULOS as [Modulo, ...Modulo[]])).min(1, 'Escolha ao menos um módulo'),
      regime: z.string().optional().transform((v) => v || null),
      colaboradores: z.string().optional().transform((v) => v || null),
    }), e)
    if (d.documento) {
      const dup = await sistema((db) => db.um('select 1 from empresas where documento = $1', [d.documento]))
      if (dup) throw new ErroNegocio('Este CNPJ/CPF já tem uma conta. Peça um convite ao administrador dela.', { documento: 'Documento já cadastrado' })
    }
    const qtd = await sistema((db) => db.um<{ n: number }>(`select count(*)::int n from membros m where m.usuario_id = $1 and m.proprietario`, [ctx.usuario.id]))
    if ((qtd?.n ?? 0) >= 10) throw new ErroNegocio('Limite de 10 empresas por usuário. Fale com o suporte para ampliar.')
    const empresaId = await sistema((db) => criarEmpresa(db, ctx.usuario, d))
    await sistema((db) => db.q(`update empresas set onboarding_ok = true where id = $1`, [empresaId]))
    await sistema((db) => db.q('update sessoes set empresa_id = $2 where id = $1', [ctx.sessaoId, empresaId]))
  } catch (err) {
    if (err instanceof ErroNegocio) return { ok: false, erro: err.message, campos: err.campos }
    console.error(err); return { ok: false, erro: 'Não foi possível concluir a configuração.' }
  }
  redirect('/inicio?bemvindo=1')
}

export async function trocarEmpresa(e: { empresa_id: string }): Promise<Resultado> {
  const ctx = await obterContexto()
  if (!ctx) return { ok: false, erro: 'Sessão expirada.' }
  if (!ctx.empresas.some((x) => x.id === e.empresa_id)) return { ok: false, erro: 'Você não tem acesso a essa empresa.' }
  await sistema((db) => db.q('update sessoes set empresa_id = $2 where id = $1', [ctx.sessaoId, e.empresa_id]))
  redirect('/inicio')
}

export async function aceitarConvite(e: unknown): Promise<Resultado> {
  try {
    const d = validar(z.object({ token: z.string().min(10), nome: z.string().trim().min(3, 'Informe seu nome').max(120), senha: senhaForte.optional().or(z.literal('')) }), e)
    const ctxAtual = await obterContexto()
    const usuarioId = await sistema(async (db) => {
      const c = await db.um<{ id: string; empresa_id: string; email: string; perfil_id: string }>(
        `select id, empresa_id, email, perfil_id from convites where token_hash = $1 and aceito_em is null and expira_em > now() for update`, [hashToken(d.token)])
      if (!c) throw new ErroNegocio('Convite inválido ou expirado. Peça um novo ao administrador.')
      let u = await db.um<{ id: string }>('select id from usuarios where email = $1', [c.email])
      if (u && ctxAtual?.usuario.id !== u.id) throw new ErroNegocio('Já existe uma conta com este e-mail. Entre com ela e abra o link do convite de novo.')
      if (!u) {
        if (!d.senha) throw new ErroNegocio('Crie uma senha.', { senha: 'Obrigatório' })
        u = await db.um<{ id: string }>('insert into usuarios (email, nome, senha_hash) values ($1,$2,$3) returning id', [c.email, d.nome, await hashSenha(d.senha)])
      }
      await db.q(`insert into membros (empresa_id, usuario_id, perfil_id) values ($1,$2,$3)
                  on conflict (empresa_id, usuario_id) do update set ativo = true, perfil_id = excluded.perfil_id`, [c.empresa_id, u!.id, c.perfil_id])
      const m = await db.um<{ id: string }>('select id from membros where empresa_id = $1 and usuario_id = $2', [c.empresa_id, u!.id])
      const col = await db.um('select 1 from colaboradores where empresa_id = $1 and membro_id = $2', [c.empresa_id, m!.id])
      if (!col) await db.q('insert into colaboradores (empresa_id, nome, email, membro_id) values ($1,$2,$3,$4)', [c.empresa_id, d.nome, c.email, m!.id])
      await db.q('update convites set aceito_em = now() where id = $1', [c.id])
      await db.q(`insert into auditoria (empresa_id, usuario_id, acao, entidade, entidade_id) values ($1,$2,'aceitar','convite',$3)`, [c.empresa_id, u!.id, c.id])
      return { usuario: u!.id, empresa: c.empresa_id }
    })
    if (ctxAtual) (await cookies()).delete(COOKIE)
    await criarSessao(usuarioId.usuario, usuarioId.empresa)
  } catch (err) {
    if (err instanceof ErroNegocio) return { ok: false, erro: err.message, campos: err.campos }
    console.error(err); return { ok: false, erro: 'Não foi possível aceitar o convite.' }
  }
  redirect('/inicio')
}
