-- Recuperação de senha e limite de tentativas por origem (IP).
create table if not exists redefinicoes_senha (
  id         uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references usuarios(id) on delete cascade,
  token_hash text not null unique,
  expira_em  timestamptz not null,
  usado_em   timestamptz,
  ip         text,
  criado_em  timestamptz not null default now()
);
create index if not exists ix_redefinicoes_usuario on redefinicoes_senha(usuario_id);

create table if not exists limites (
  chave  text not null,
  janela timestamptz not null,
  n      int not null default 0,
  primary key (chave, janela)
);

do $$
declare t text;
begin
  foreach t in array array['redefinicoes_senha','limites'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists sistema on %I', t);
    execute format('create policy sistema on %I for all to erp_app using (true) with check (true)', t);
    execute format('grant select, insert, update, delete on %I to erp_app', t);
    execute format('revoke all on %I from app_tenant', t);
  end loop;
end $$;

-- e-mails de aviso já enviados (evita repetir o aviso de fim de teste)
alter table empresas add column if not exists avisos jsonb not null default '{}';
