-- =====================================================================
-- Growthfy ERP · 0003 · Segurança: papéis e Row Level Security
--
-- Modelo:
--   erp_app     papel de LOGIN usado pelo servidor da aplicação.
--               Acesso total SÓ às operações de sistema (login,
--               onboarding, painel Growthfy) via política "sistema".
--   app_tenant  papel SEM login. Toda requisição de usuário de empresa
--               roda em transação com  SET LOCAL ROLE app_tenant  e
--               set_config('app.empresa_id', ...). As políticas
--               "isolamento" só deixam ver/gravar linhas da empresa
--               da sessão. Mesmo com bug no código, o banco recusa.
--   anon / authenticated (Data API do Supabase): nenhuma política,
--               nenhum privilégio → nada exposto pela API REST.
-- =====================================================================

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_tenant') then
    create role app_tenant nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'erp_app') then
    create role erp_app nologin;  -- recebe LOGIN e senha fora das migrações
  end if;
end $$;
grant app_tenant to erp_app;
grant usage on schema public to erp_app, app_tenant;

create or replace function app_empresa() returns uuid
language sql stable as $$
  select nullif(current_setting('app.empresa_id', true), '')::uuid
$$;
create or replace function app_usuario() returns uuid
language sql stable as $$
  select nullif(current_setting('app.usuario_id', true), '')::uuid
$$;

-- Privilégios de tabela ------------------------------------------------------
grant select, insert, update, delete on all tables in schema public to erp_app;
grant usage, select on all sequences in schema public to erp_app, app_tenant;
grant execute on all functions in schema public to erp_app, app_tenant;

-- Tabelas de negócio + tabelas de plataforma com empresa_id: app_tenant opera.
do $$
declare t text;
begin
  foreach t in array array[
    'perfis','filiais','membros','convites','sequencias',
    'pessoas','departamentos','cargos','colaboradores',
    'categorias_financeiras','centros_custo','contas_financeiras',
    'produtos','estoque_movimentos',
    'funil_etapas','oportunidades','oportunidade_atividades',
    'vendas','venda_itens','comissoes','lancamentos',
    'compras','compra_itens',
    'ordens_servico','os_itens','os_historico',
    'projetos','tarefas','ia_conversas','ia_mensagens','chamados'
  ] loop
    execute format('grant select, insert, update, delete on %I to app_tenant', t);
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy sistema on %I for all to erp_app using (true) with check (true)', t);
    execute format('create policy isolamento on %I for all to app_tenant using (empresa_id = app_empresa()) with check (empresa_id = app_empresa())', t);
  end loop;
end $$;

-- Auditoria: empresa lê e insere o próprio histórico; ninguém altera nem apaga.
grant select, insert on auditoria to app_tenant;
grant usage, select on sequence auditoria_id_seq to app_tenant;
alter table auditoria enable row level security;
alter table auditoria force row level security;
create policy sistema on auditoria for all to erp_app using (true) with check (true);
create policy isolamento_ler on auditoria for select to app_tenant using (empresa_id = app_empresa());
create policy isolamento_inserir on auditoria for insert to app_tenant with check (empresa_id = app_empresa());

-- Empresa: cada tenant vê e edita só a própria linha.
grant select, update on empresas to app_tenant;
alter table empresas enable row level security;
alter table empresas force row level security;
create policy sistema on empresas for all to erp_app using (true) with check (true);
create policy isolamento on empresas for select to app_tenant using (id = app_empresa());
create policy isolamento_editar on empresas for update to app_tenant using (id = app_empresa()) with check (id = app_empresa());

-- Usuários: tenant só enxerga quem é membro da própria empresa (nome e e-mail).
grant select (id, nome, email, ultimo_acesso, criado_em) on usuarios to app_tenant;
alter table usuarios enable row level security;
alter table usuarios force row level security;
create policy sistema on usuarios for all to erp_app using (true) with check (true);
create policy membros_da_empresa on usuarios for select to app_tenant
  using (exists (select 1 from membros m where m.usuario_id = usuarios.id and m.empresa_id = app_empresa()));

-- SaaS: tenant só lê a própria assinatura, faturas e mensagens de suporte.
grant select on planos, assinaturas, faturas_plataforma to app_tenant;
grant select, insert on chamado_mensagens to app_tenant;
alter table planos enable row level security;
alter table planos force row level security;
create policy sistema on planos for all to erp_app using (true) with check (true);
create policy leitura on planos for select to app_tenant using (ativo);
do $$
declare t text;
begin
  foreach t in array array['assinaturas','faturas_plataforma'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy sistema on %I for all to erp_app using (true) with check (true)', t);
    execute format('create policy isolamento on %I for select to app_tenant using (empresa_id = app_empresa())', t);
  end loop;
end $$;
alter table chamado_mensagens enable row level security;
alter table chamado_mensagens force row level security;
create policy sistema on chamado_mensagens for all to erp_app using (true) with check (true);
create policy isolamento on chamado_mensagens for all to app_tenant
  using (exists (select 1 from chamados c where c.id = chamado_id and c.empresa_id = app_empresa()))
  with check (autor = 'cliente' and exists (select 1 from chamados c where c.id = chamado_id and c.empresa_id = app_empresa()));

-- Tabelas exclusivas do sistema/painel Growthfy: só erp_app.
do $$
declare t text;
begin
  foreach t in array array['sessoes','admins_plataforma','admin_sessoes','config_global'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('create policy sistema on %I for all to erp_app using (true) with check (true)', t);
  end loop;
end $$;

-- Data API do Supabase: sem acesso algum para anon/authenticated.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon, authenticated';
    execute 'revoke all on all sequences in schema public from anon, authenticated';
    execute 'revoke execute on all functions in schema public from anon, authenticated';
    execute 'alter default privileges in schema public revoke all on tables from anon, authenticated';
  end if;
end $$;

-- Próximo número de série por empresa (pedido, OS, compra) — atômico.
create or replace function proximo_numero(p_serie text) returns bigint
language plpgsql as $$
declare v bigint;
begin
  insert into sequencias(empresa_id, serie, valor) values (app_empresa(), p_serie, 1)
  on conflict (empresa_id, serie) do update set valor = sequencias.valor + 1
  returning valor into v;
  return v;
end $$;
grant execute on function proximo_numero(text) to app_tenant;
