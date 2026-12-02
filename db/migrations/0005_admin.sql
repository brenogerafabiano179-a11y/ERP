-- Painel Growthfy: papéis de administrador, bloqueio por tentativas e trilha de auditoria própria.
alter table admins_plataforma add column papel text not null default 'operacao' check (papel in ('dono','operacao','suporte'));
alter table admins_plataforma add column tentativas int not null default 0;
alter table admins_plataforma add column bloqueado_ate timestamptz;
alter table admins_plataforma add column ultimo_acesso timestamptz;

create table admin_auditoria (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references admins_plataforma(id) on delete set null,
  acao        text not null,
  entidade    text not null,
  entidade_id text,
  detalhes    jsonb,
  ip          text,
  criado_em   timestamptz not null default now()
);
create index admin_auditoria_data on admin_auditoria(criado_em desc);
alter table admin_auditoria enable row level security;
alter table admin_auditoria force row level security;
create policy sistema on admin_auditoria for all to erp_app using (true) with check (true);
grant select, insert on admin_auditoria to erp_app;
-- registro de auditoria do painel é só de inclusão
revoke update, delete on admin_auditoria from erp_app;
