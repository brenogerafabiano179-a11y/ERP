-- =====================================================================
-- Growthfy ERP · 0001 · Plataforma (multi-tenant, identidade, SaaS)
-- Tabelas globais da plataforma. Acesso apenas pela conexão de sistema
-- (autenticação, onboarding e painel Growthfy). As tabelas de negócio
-- ficam em 0002 e são protegidas por RLS em 0003.
-- =====================================================================


-- Planos comercializados ------------------------------------------------
create table planos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique,
  nome             text not null,
  preco_mensal     numeric(12,2) not null check (preco_mensal >= 0),
  limite_usuarios  int,              -- null = ilimitado
  limite_filiais   int,
  limite_notas     int,
  modulos          text[] not null default '{}',
  ativo            boolean not null default true,
  ordem            int not null default 0,
  criado_em        timestamptz not null default now()
);

-- Empresas (tenants) ----------------------------------------------------
create table empresas (
  id            uuid primary key default gen_random_uuid(),
  razao_social  text not null,
  fantasia      text,
  documento     text,                         -- CNPJ ou CPF, só dígitos
  segmento      text not null default 'geral',
  modulos       text[] not null default '{}', -- módulos ativos
  plano_id      uuid references planos(id),
  status        text not null default 'trial'
                check (status in ('trial','ativa','inadimplente','suspensa','cancelada')),
  trial_ate     date,
  onboarding_ok boolean not null default false,
  config        jsonb not null default '{}',   -- vocabulário, campos personalizados, regime etc.
  telefone      text,
  email         text,
  cep text, endereco text, numero text, bairro text, cidade text, uf text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index empresas_documento_uq on empresas(documento) where documento is not null and documento <> '';

-- Identidade global de usuários -----------------------------------------
create table usuarios (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique,
  nome           text not null,
  senha_hash     text not null,
  ultimo_acesso  timestamptz,
  bloqueado      boolean not null default false,
  tentativas     int not null default 0,
  bloqueado_ate  timestamptz,
  criado_em      timestamptz not null default now(),
  check (email = lower(email))
);

-- Perfis de acesso (por empresa) -----------------------------------------
create table perfis (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  descricao   text,
  permissoes  jsonb not null default '{}', -- { "financeiro": ["ver","criar",...], ... }
  sistema     boolean not null default false, -- perfis padrão não podem ser excluídos
  criado_em   timestamptz not null default now(),
  unique (empresa_id, nome)
);

-- Filiais -------------------------------------------------------------------
create table filiais (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  documento   text,
  cidade      text,
  uf          text,
  matriz      boolean not null default false,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- Vínculo usuário × empresa ------------------------------------------------
create table membros (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  usuario_id  uuid not null references usuarios(id) on delete cascade,
  perfil_id   uuid not null references perfis(id),
  proprietario boolean not null default false,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now(),
  unique (empresa_id, usuario_id)
);

-- Convites pendentes ----------------------------------------------------------
create table convites (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  email       text not null,
  perfil_id   uuid not null references perfis(id),
  token_hash  text not null unique,
  expira_em   timestamptz not null,
  aceito_em   timestamptz,
  criado_por  uuid references usuarios(id),
  criado_em   timestamptz not null default now()
);

-- Sessões (cookie httpOnly com token aleatório; guardamos só o hash) ----------
create table sessoes (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references usuarios(id) on delete cascade,
  empresa_id  uuid references empresas(id) on delete cascade,
  token_hash  text not null unique,
  expira_em   timestamptz not null,
  ip          text,
  user_agent  text,
  criado_em   timestamptz not null default now()
);
create index sessoes_usuario_idx on sessoes(usuario_id);

-- Auditoria (imutável) ----------------------------------------------------------
create table auditoria (
  id          bigserial primary key,
  empresa_id  uuid references empresas(id) on delete cascade,
  usuario_id  uuid references usuarios(id) on delete set null,
  acao        text not null,          -- criar, editar, excluir, cancelar, login, ...
  entidade    text not null,
  entidade_id text,
  antes       jsonb,
  depois      jsonb,
  ip          text,
  criado_em   timestamptz not null default now()
);
create index auditoria_empresa_idx on auditoria(empresa_id, criado_em desc);

-- SaaS: assinaturas e faturas da plataforma ------------------------------------------
create table assinaturas (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references empresas(id) on delete cascade,
  plano_id         uuid not null references planos(id),
  status           text not null default 'trial'
                   check (status in ('trial','ativa','inadimplente','cancelada')),
  ciclo            text not null default 'mensal' check (ciclo in ('mensal','anual')),
  valor            numeric(12,2) not null,
  inicio           date not null default current_date,
  proxima_cobranca date,
  cancelada_em     timestamptz,
  criado_em        timestamptz not null default now()
);

create table faturas_plataforma (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id) on delete cascade,
  assinatura_id  uuid references assinaturas(id) on delete set null,
  descricao      text not null,
  valor          numeric(12,2) not null,
  vencimento     date not null,
  status         text not null default 'pendente' check (status in ('pendente','paga','vencida','cancelada')),
  pago_em        timestamptz,
  gateway_id     text,          -- id da cobrança no gateway (quando configurado)
  criado_em      timestamptz not null default now()
);

-- Suporte -----------------------------------------------------------------------------
create table chamados (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  usuario_id  uuid references usuarios(id) on delete set null,
  assunto     text not null,
  status      text not null default 'aberto' check (status in ('aberto','em_atendimento','resolvido','fechado')),
  prioridade  text not null default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create table chamado_mensagens (
  id          uuid primary key default gen_random_uuid(),
  chamado_id  uuid not null references chamados(id) on delete cascade,
  autor       text not null check (autor in ('cliente','growthfy')),
  autor_nome  text not null,
  texto       text not null,
  criado_em   timestamptz not null default now()
);

-- Painel Growthfy: administradores da plataforma (identidade SEPARADA) ---------------
create table admins_plataforma (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  nome        text not null,
  senha_hash  text not null,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create table admin_sessoes (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references admins_plataforma(id) on delete cascade,
  token_hash  text not null unique,
  expira_em   timestamptz not null,
  criado_em   timestamptz not null default now()
);

create table config_global (
  chave       text primary key,
  valor       jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- Numeração sequencial por empresa (pedido, OS, compra...) ---------------------------
create table sequencias (
  empresa_id uuid not null references empresas(id) on delete cascade,
  serie      text not null,
  valor      bigint not null default 0,
  primary key (empresa_id, serie)
);
