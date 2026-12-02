import 'server-only'
import type { Db } from '../db'
import { auditar, ErroNegocio, type Ctx } from '../acao'
import { hoje, somaDias } from './financeiro'

export const CARENCIA_DIAS = 5   // dias após o vencimento antes de bloquear lançamentos
export const AVISO_RENOVACAO = 5 // fatura de renovação nasce 5 dias antes da cobrança

/**
 * Rotina diária da plataforma (roda como erp_app). Idempotente: rodar duas vezes no mesmo dia não duplica nada.
 */
export async function rotinaDiaria(db: Db) {
  const h = hoje()
  // 1) faturas vencidas
  const vencidas = await db.q(`update faturas_plataforma set status = 'vencida' where status = 'pendente' and vencimento < $1 returning id`, [h])
  // 2) renovação: gera a próxima fatura das assinaturas ativas
  const renov = await db.q<{ id: string; empresa_id: string; valor: number; vencimento: string }>(
    `insert into faturas_plataforma (empresa_id, assinatura_id, descricao, valor, vencimento)
     select a.empresa_id, a.id, 'Growthfy ERP · plano ' || p.nome || ' (' || a.ciclo || ') · renovação', a.valor, a.proxima_cobranca
     from assinaturas a join planos p on p.id = a.plano_id
     where a.status = 'ativa' and a.proxima_cobranca is not null and a.proxima_cobranca <= $1::date
       and not exists (select 1 from faturas_plataforma f where f.assinatura_id = a.id and f.vencimento = a.proxima_cobranca and f.status <> 'cancelada')
     returning id, empresa_id, valor, vencimento::text`, [somaDias(h, AVISO_RENOVACAO)])
  // 3) inadimplência: fatura vencida além da carência bloqueia lançamentos (somente leitura)
  const inad = await db.q<{ id: string }>(
    `update empresas e set status = 'inadimplente', atualizado_em = now()
     where e.status = 'ativa' and exists (select 1 from faturas_plataforma f where f.empresa_id = e.id and f.status = 'vencida' and f.vencimento < $1::date)
     returning e.id`, [somaDias(h, -CARENCIA_DIAS)])
  if (inad.length) await db.q(`update assinaturas set status = 'inadimplente' where status = 'ativa' and empresa_id = any($1::uuid[])`, [inad.map((x) => x.id)])
  // 4) limpeza: sessões expiradas e convites vencidos há mais de 30 dias
  const sessoes = await db.q(`delete from sessoes where expira_em < now() returning id`)
  await db.q(`delete from admin_sessoes where expira_em < now()`)
  await db.q(`delete from convites where aceito_em is null and expira_em < now() - interval '30 days'`)
  // 5) avisos de fim de teste (2 dias antes e no dia seguinte ao fim), uma vez cada
  const avisos = await db.q<{ empresa_id: string; empresa: string; email: string; nome: string; dias: number }>(
    `with alvo as (
       select e.id, coalesce(e.fantasia, e.razao_social) empresa, case when e.trial_ate = $1::date + 2 then 'fim2' else 'fim0' end chave,
              case when e.trial_ate = $1::date + 2 then 2 else 0 end dias
       from empresas e where e.status = 'trial' and e.onboarding_ok
         and ((e.trial_ate = $1::date + 2 and not e.avisos ? 'fim2') or (e.trial_ate = $1::date - 1 and not e.avisos ? 'fim0'))),
     marca as (update empresas e set avisos = e.avisos || jsonb_build_object(alvo.chave, now()) from alvo where e.id = alvo.id returning e.id)
     select a.id empresa_id, a.empresa, u.email, u.nome, a.dias from alvo a
     join membros m on m.empresa_id = a.id and m.proprietario join usuarios u on u.id = m.usuario_id`, [h])
  const faturasNovas = renov.length ? await db.q<{ empresa: string; email: string; valor: number; vencimento: string }>(
    `select coalesce(e.fantasia, e.razao_social) empresa, u.email, f.valor, f.vencimento::text from faturas_plataforma f join empresas e on e.id = f.empresa_id
     join membros m on m.empresa_id = e.id and m.proprietario join usuarios u on u.id = m.usuario_id where f.id = any($1::uuid[])`, [renov.map((x) => x.id)]) : []
  const resumo = { faturas_vencidas: vencidas.length, renovacoes: renov.length, empresas_inadimplentes: inad.length, sessoes_removidas: sessoes.length, avisos_teste: avisos.length }
  // monitoramento: o painel avisa se a rotina parar de rodar
  await db.q(`insert into config_global (chave, valor) values ('ultima_rotina', $1) on conflict (chave) do update set valor = excluded.valor, atualizado_em = now()`,
    [JSON.stringify({ quando: new Date().toISOString(), ...resumo })])
  return { ...resumo, emails: { fimTeste: avisos, faturas: faturasNovas } }
}

/** Troca/escolha de plano (roda como erp_app; a permissão já foi conferida pela ação). */
export async function trocarPlano(db: Db, ctx: Ctx, planoId: string, ciclo: 'mensal' | 'anual') {
  const empId = ctx.empresa.id
  const s = db
    const usados = (await db.um<{ n: number }>('select count(*)::int n from membros where ativo and empresa_id = $1', [empId]))!.n
    {
      const p = await s.um<{ id: string; nome: string; preco_mensal: number; limite_usuarios: number | null; modulos: string[] }>('select * from planos where id = $1 and ativo', [planoId])
      if (!p) throw new ErroNegocio('Plano indisponível.')
      if (p.limite_usuarios != null && usados > p.limite_usuarios) throw new ErroNegocio(`O plano ${p.nome} permite ${p.limite_usuarios} usuário(s) e a empresa tem ${usados} ativo(s). Desative usuários antes.`)
      const emp = (await s.um<{ status: string; trial_ate: string | null; modulos: string[]; plano_id: string | null }>('select status, trial_ate, modulos, plano_id from empresas where id = $1 for update', [empId]))!
      const atual = await s.um<{ id: string; plano_id: string; ciclo: string; status: string; proxima_cobranca: string | null }>(`select id, plano_id, ciclo, status, proxima_cobranca::text from assinaturas where empresa_id = $1 and status <> 'cancelada' order by criado_em desc limit 1`, [empId])
      // mesmo plano e ciclo: bloqueia só se já estiver pago ou com fatura emitida (em teste, assinar o plano testado é permitido)
      const temFatura = atual ? await s.um(`select 1 from faturas_plataforma where assinatura_id = $1 and status <> 'cancelada'`, [atual.id]) : null
      if (atual && atual.plano_id === p.id && atual.ciclo === ciclo && emp.status !== 'cancelada' && (atual.status === 'ativa' || temFatura)) throw new ErroNegocio('Este já é o seu plano atual.')
      const modulos = emp.modulos.filter((m) => m === 'dashboard' || m === 'config' || p.modulos.includes(m))
      const valor = ciclo === 'anual' ? Math.round(p.preco_mensal * 10 * 100) / 100 : p.preco_mensal
      const emTeste = emp.status === 'trial' && emp.trial_ate && emp.trial_ate >= hoje()
      // em teste: 1ª cobrança no dia seguinte ao fim do teste; cliente pagante: novo valor a partir do próximo ciclo (sem cobrar 2x o mesmo período)
      const venc = emTeste ? somaDias(emp.trial_ate!, 1) : emp.status === 'ativa' && atual?.proxima_cobranca && atual.proxima_cobranca > hoje() ? atual.proxima_cobranca : hoje()
      await s.q(`update assinaturas set status = 'cancelada', cancelada_em = now() where empresa_id = $1 and status <> 'cancelada'`, [empId])
      // Acesso só é liberado com pagamento confirmado: em teste segue no teste; cliente pagante troca de plano
      // sem perder acesso; teste vencido ou conta cancelada fica aguardando o primeiro pagamento.
      const statusAss = emTeste ? 'trial' : emp.status === 'ativa' ? 'ativa' : 'aguardando'
      const a = await s.um<{ id: string }>(`insert into assinaturas (empresa_id, plano_id, status, ciclo, valor, proxima_cobranca) values ($1,$2,$3,$4,$5,$6) returning id`,
        [empId, p.id, statusAss, ciclo, valor, venc])
      await s.q(`update faturas_plataforma set status = 'cancelada' where empresa_id = $1 and status = 'pendente'`, [empId])
      await s.q(`insert into faturas_plataforma (empresa_id, assinatura_id, descricao, valor, vencimento) values ($1,$2,$3,$4,$5)`,
        [empId, a!.id, `Growthfy ERP · plano ${p.nome} (${ciclo})`, valor, venc])
      await s.q(`update empresas set plano_id = $2, modulos = $3, status = case when status = 'cancelada' or (status = 'trial' and not $4) then 'inadimplente' else status end, atualizado_em = now() where id = $1`, [empId, p.id, modulos, Boolean(emTeste)])
      await auditar(db, ctx, 'trocar_plano', 'empresa', empId, { plano_id: emp.plano_id }, { plano_id: p.id, ciclo: ciclo, valor, desativados: emp.modulos.filter((m) => !modulos.includes(m)) })
    }
}

/** Pagamento confirmado (baixa manual no painel ou, no futuro, webhook do gateway). */
export async function confirmarPagamento(db: Db, faturaId: string, gatewayId?: string) {
  const f = await db.um<{ empresa_id: string; assinatura_id: string | null; status: string; vencimento: string }>(
    'select empresa_id, assinatura_id, status, vencimento::text from faturas_plataforma where id = $1 for update', [faturaId])
  if (!f) throw new ErroNegocio('Fatura não encontrada.')
  if (!['pendente', 'vencida'].includes(f.status)) throw new ErroNegocio('Fatura já paga ou cancelada.')
  await db.q(`update faturas_plataforma set status = 'paga', pago_em = now(), gateway_id = coalesce($2, gateway_id) where id = $1`, [faturaId, gatewayId ?? null])
  if (f.assinatura_id) {
    const base = f.vencimento > hoje() ? f.vencimento : hoje()
    await db.q(`update assinaturas set status = 'ativa',
                proxima_cobranca = ($2::date + case when ciclo = 'anual' then interval '1 year' else interval '1 month' end)::date
                where id = $1`, [f.assinatura_id, base])
  }
  // só volta a ativa se não houver outra fatura vencida em aberto
  await db.q(`update empresas set status = 'ativa', atualizado_em = now() where id = $1 and status <> 'cancelada'
              and not exists (select 1 from faturas_plataforma x where x.empresa_id = $1 and x.status = 'vencida')`, [f.empresa_id])
  return f.empresa_id
}
