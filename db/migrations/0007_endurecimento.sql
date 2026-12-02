-- Auditoria de dez/2026: endurecimento do isolamento e regras de cobrança.

-- 1) Contexto de empresa assinado -------------------------------------------------
-- O servidor define app.empresa_id e app.usuario_id em cada transação. Para que um SQL
-- injetado (hoje não há ponto de injeção; isto é defesa em profundidade) não consiga trocar
-- de empresa com set_config, o servidor também envia app.ctx_sig = sha256(segredo|usuario|empresa).
-- O segredo fica numa tabela que app_tenant não lê; app_empresa() recusa contexto sem assinatura válida.
create table if not exists contexto_segredo (id int primary key default 1 check (id = 1), valor text not null);
insert into contexto_segredo (valor)
  select encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex')
  where not exists (select 1 from contexto_segredo);
alter table contexto_segredo enable row level security;
drop policy if exists sistema on contexto_segredo;
create policy sistema on contexto_segredo for select to erp_app using (true);
revoke all on contexto_segredo from app_tenant;
grant select on contexto_segredo to erp_app;

create or replace function app_empresa() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  e text := nullif(current_setting('app.empresa_id', true), '');
  u text := coalesce(current_setting('app.usuario_id', true), '');
  s text := current_setting('app.ctx_sig', true);
  k text;
begin
  if e is null then return null; end if;
  select valor into k from contexto_segredo where id = 1;
  if s is null or s <> encode(sha256(convert_to(k || '|' || u || '|' || e, 'UTF8')), 'hex') then
    raise exception 'contexto de empresa inválido' using errcode = '42501';
  end if;
  return e::uuid;
end $$;
revoke all on function app_empresa() from public;
grant execute on function app_empresa() to erp_app, app_tenant;

-- Avalia app_empresa() uma vez por consulta (e não por linha): (select app_empresa())
do $$
declare r record; q text; c text;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) like '%app_empresa()%'
             and (coalesce(qual, '') || coalesce(with_check, '')) not ilike '%select app_empresa()%'
  loop
    q := replace(r.qual, 'app_empresa()', '(select app_empresa())');
    c := replace(r.with_check, 'app_empresa()', '(select app_empresa())');
    if q is not null and c is not null then execute format('alter policy %I on %I using (%s) with check (%s)', r.policyname, r.tablename, q, c);
    elsif q is not null then execute format('alter policy %I on %I using (%s)', r.policyname, r.tablename, q);
    else execute format('alter policy %I on %I with check (%s)', r.policyname, r.tablename, c);
    end if;
  end loop;
end $$;

-- 2) Login separado para as operações das empresas ---------------------------------
-- erp_web só herda app_tenant: um "reset role" volta para um papel ainda preso ao RLS.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'erp_web') then create role erp_web nologin; end if;
end $$;
grant app_tenant to erp_web;
grant usage on schema public to erp_web;

-- 3) Colunas que a empresa pode alterar -----------------------------------------------
-- Plano, status e teste só mudam pelo servidor (erp_app), nunca pela sessão da empresa.
revoke update on empresas from app_tenant;
grant update (razao_social, fantasia, documento, telefone, email, cep, endereco, numero, bairro, cidade, uf, segmento, modulos, config, atualizado_em) on empresas to app_tenant;
-- Membros entram só por convite (servidor); a empresa só troca perfil e ativa/desativa.
revoke insert, update, delete on membros from app_tenant;
grant update (perfil_id, ativo) on membros to app_tenant;

-- 4) Cobrança ---------------------------------------------------------------------------
-- "aguardando": plano escolhido, primeiro pagamento ainda não confirmado (não conta no MRR).
alter table assinaturas drop constraint if exists assinaturas_status_check;
alter table assinaturas add constraint assinaturas_status_check check (status in ('trial','aguardando','ativa','inadimplente','cancelada'));
create index if not exists faturas_pendentes on faturas_plataforma (vencimento) where status in ('pendente','vencida');
