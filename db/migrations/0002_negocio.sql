-- =====================================================================
-- Growthfy ERP · 0002 · Tabelas de negócio (todas com empresa_id)
-- Núcleo universal + módulos. Regras de pacote de segmento ficam em
-- empresas.config (vocabulário, campos) e nos dados iniciais, nunca
-- em colunas específicas de um segmento.
-- =====================================================================

-- Pessoas: cadastro único de clientes e fornecedores ----------------------
create table pessoas (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id) on delete cascade,
  tipo_pessoa  text not null default 'PF' check (tipo_pessoa in ('PF','PJ')),
  cliente      boolean not null default true,
  fornecedor   boolean not null default false,
  nome         text not null,
  fantasia     text,
  documento    text,               -- só dígitos
  email        text,
  telefone     text,
  cep text, endereco text, numero text, bairro text, cidade text, uf text,
  limite_credito numeric(12,2) not null default 0,
  observacoes  text,
  campos       jsonb not null default '{}', -- campos personalizados do segmento
  ativo        boolean not null default true,
  demo         boolean not null default false,
  criado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (cliente or fornecedor)
);
create unique index pessoas_doc_uq on pessoas(empresa_id, documento) where documento is not null and documento <> '';
create index pessoas_emp_nome on pessoas(empresa_id, nome);

-- Pessoas & equipe -----------------------------------------------------------
create table departamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  unique (empresa_id, nome)
);
create table cargos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  unique (empresa_id, nome)
);
create table colaboradores (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  nome            text not null,
  email           text,
  telefone        text,
  documento       text,
  departamento_id uuid references departamentos(id) on delete set null,
  cargo_id        uuid references cargos(id) on delete set null,
  filial_id       uuid references filiais(id) on delete set null,
  membro_id       uuid references membros(id) on delete set null, -- acesso ao sistema
  comissao_pct    numeric(5,2) not null default 0 check (comissao_pct between 0 and 100),
  admissao        date,
  ativo           boolean not null default true,
  demo            boolean not null default false,
  criado_em       timestamptz not null default now()
);

-- Financeiro: estrutura ---------------------------------------------------------
create table categorias_financeiras (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  tipo        text not null check (tipo in ('receita','despesa')),
  grupo_dre   text not null check (grupo_dre in ('receita_bruta','deducao','custo','despesa_operacional','resultado_financeiro','nao_operacional')),
  sistema     boolean not null default false,
  ativo       boolean not null default true,
  unique (empresa_id, nome, tipo)
);
create table centros_custo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  ativo boolean not null default true,
  unique (empresa_id, nome)
);
create table contas_financeiras (
  id             uuid primary key default gen_random_uuid(),
  empresa_id     uuid not null references empresas(id) on delete cascade,
  nome           text not null,
  tipo           text not null default 'banco' check (tipo in ('caixa','banco','carteira')),
  saldo_inicial  numeric(14,2) not null default 0,
  data_saldo     date not null default current_date,
  ativo          boolean not null default true,
  unique (empresa_id, nome)
);

-- Produtos e serviços ------------------------------------------------------------
create table produtos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  tipo            text not null default 'produto' check (tipo in ('produto','servico')),
  codigo          text,
  nome            text not null,
  categoria       text,
  unidade         text not null default 'UN',
  preco           numeric(14,2) not null default 0 check (preco >= 0),
  custo           numeric(14,4) not null default 0 check (custo >= 0),
  controla_estoque boolean not null default true,
  estoque_atual   numeric(14,3) not null default 0,
  estoque_minimo  numeric(14,3) not null default 0,
  ncm             text,
  codigo_barras   text,
  campos          jsonb not null default '{}',
  ativo           boolean not null default true,
  demo            boolean not null default false,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
create unique index produtos_codigo_uq on produtos(empresa_id, codigo) where codigo is not null and codigo <> '';

create table estoque_movimentos (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id) on delete cascade,
  produto_id   uuid not null references produtos(id) on delete restrict,
  tipo         text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade   numeric(14,3) not null,   -- positiva; o tipo define o sentido (ajuste = saldo final)
  saldo_apos   numeric(14,3) not null,
  custo_unit   numeric(14,4),
  origem_tipo  text,                     -- venda, compra, os, ajuste, cancelamento
  origem_id    uuid,
  observacao   text,
  usuario_id   uuid references usuarios(id) on delete set null,
  criado_em    timestamptz not null default now()
);
create index estoque_mov_prod on estoque_movimentos(empresa_id, produto_id, criado_em desc);

-- CRM -----------------------------------------------------------------------------------
create table funil_etapas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  nome        text not null,
  ordem       int not null,
  tipo        text not null default 'aberta' check (tipo in ('aberta','ganha','perdida')),
  probabilidade int not null default 0 check (probabilidade between 0 and 100)
);
create table oportunidades (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  titulo          text not null,
  pessoa_id       uuid references pessoas(id) on delete set null,
  contato_nome    text,           -- lead ainda sem cadastro
  contato_telefone text,
  contato_email   text,
  etapa_id        uuid not null references funil_etapas(id),
  responsavel_id  uuid references colaboradores(id) on delete set null,
  valor           numeric(14,2) not null default 0,
  previsao        date,
  origem          text,
  motivo_perda    text,
  venda_id        uuid,           -- preenchido ao converter em orçamento
  demo            boolean not null default false,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
create table oportunidade_atividades (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  oportunidade_id uuid not null references oportunidades(id) on delete cascade,
  tipo            text not null check (tipo in ('nota','ligacao','reuniao','email','whatsapp','tarefa','mudanca_etapa')),
  descricao       text not null,
  data            timestamptz not null default now(),
  usuario_id      uuid references usuarios(id) on delete set null
);

-- Vendas (orçamentos e pedidos no mesmo documento) ----------------------------------------
create table vendas (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  numero          bigint not null,
  tipo            text not null check (tipo in ('orcamento','pedido')),
  status          text not null check (status in ('rascunho','enviado','aprovado','recusado','faturado','cancelado')),
  pessoa_id       uuid references pessoas(id),
  vendedor_id     uuid references colaboradores(id) on delete set null,
  filial_id       uuid references filiais(id) on delete set null,
  data            date not null default current_date,
  validade        date,
  subtotal        numeric(14,2) not null default 0,
  desconto        numeric(14,2) not null default 0,
  total           numeric(14,2) not null default 0,
  forma_pagamento text,
  parcelas        int not null default 1 check (parcelas between 1 and 60),
  primeiro_vencimento date,
  observacoes     text,
  origem_tipo     text,          -- oportunidade, os
  origem_id       uuid,
  faturado_em     timestamptz,
  cancelado_em    timestamptz,
  motivo_cancelamento text,
  demo            boolean not null default false,
  criado_por      uuid references usuarios(id) on delete set null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  unique (empresa_id, numero)
);
create table venda_itens (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  venda_id    uuid not null references vendas(id) on delete cascade,
  produto_id  uuid references produtos(id),
  descricao   text not null,
  quantidade  numeric(14,3) not null check (quantidade > 0),
  preco_unit  numeric(14,2) not null check (preco_unit >= 0),
  desconto    numeric(14,2) not null default 0,
  total       numeric(14,2) not null,
  custo_unit  numeric(14,4) not null default 0
);
create table comissoes (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  venda_id        uuid not null references vendas(id) on delete cascade,
  colaborador_id  uuid not null references colaboradores(id),
  base            numeric(14,2) not null,
  percentual      numeric(5,2) not null,
  valor           numeric(14,2) not null,
  status          text not null default 'pendente' check (status in ('pendente','paga','estornada')),
  criado_em       timestamptz not null default now()
);

-- Contas a pagar e a receber -------------------------------------------------------------------
create table lancamentos (
  id               uuid primary key default gen_random_uuid(),
  empresa_id       uuid not null references empresas(id) on delete cascade,
  tipo             text not null check (tipo in ('receber','pagar')),
  descricao        text not null,
  pessoa_id        uuid references pessoas(id) on delete set null,
  categoria_id     uuid references categorias_financeiras(id),
  centro_custo_id  uuid references centros_custo(id) on delete set null,
  conta_id         uuid references contas_financeiras(id),
  valor            numeric(14,2) not null check (valor > 0),
  vencimento       date not null,
  competencia      date not null,
  status           text not null default 'aberto' check (status in ('aberto','pago','cancelado')),
  pago_em          date,
  valor_pago       numeric(14,2),
  juros            numeric(14,2) not null default 0,
  desconto         numeric(14,2) not null default 0,
  forma_pagamento  text,
  parcela          int not null default 1,
  total_parcelas   int not null default 1,
  origem_tipo      text,      -- venda, compra, os, comissao, estorno, manual
  origem_id        uuid,
  observacoes      text,
  demo             boolean not null default false,
  criado_por       uuid references usuarios(id) on delete set null,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  check ((status = 'pago') = (pago_em is not null))
);
create index lanc_emp_venc on lancamentos(empresa_id, tipo, status, vencimento);
create index lanc_origem on lancamentos(empresa_id, origem_tipo, origem_id);

-- Compras -------------------------------------------------------------------------------------------
create table compras (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references empresas(id) on delete cascade,
  numero        bigint not null,
  fornecedor_id uuid not null references pessoas(id),
  status        text not null default 'rascunho' check (status in ('rascunho','enviado','recebido','cancelado')),
  data          date not null default current_date,
  previsao      date,
  total         numeric(14,2) not null default 0,
  parcelas      int not null default 1 check (parcelas between 1 and 24),
  primeiro_vencimento date,
  observacoes   text,
  recebido_em   timestamptz,
  demo          boolean not null default false,
  criado_por    uuid references usuarios(id) on delete set null,
  criado_em     timestamptz not null default now(),
  unique (empresa_id, numero)
);
create table compra_itens (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  compra_id   uuid not null references compras(id) on delete cascade,
  produto_id  uuid not null references produtos(id),
  quantidade  numeric(14,3) not null check (quantidade > 0),
  custo_unit  numeric(14,4) not null check (custo_unit >= 0),
  total       numeric(14,2) not null
);

-- Serviços e operações: ordens de serviço ------------------------------------------------------------
create table ordens_servico (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  numero          bigint not null,
  pessoa_id       uuid not null references pessoas(id),
  responsavel_id  uuid references colaboradores(id) on delete set null,
  objeto          text not null,         -- equipamento, veículo, paciente/procedimento (vocabulário do segmento)
  problema        text,
  diagnostico     text,
  status          text not null default 'aberta'
                  check (status in ('aberta','em_andamento','aguardando','concluida','faturada','cancelada')),
  prioridade      text not null default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  agendada_para   timestamptz,
  previsao        date,
  total           numeric(14,2) not null default 0,
  venda_id        uuid references vendas(id) on delete set null,
  campos          jsonb not null default '{}',
  demo            boolean not null default false,
  criado_em       timestamptz not null default now(),
  concluida_em    timestamptz,
  unique (empresa_id, numero)
);
create table os_itens (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  os_id       uuid not null references ordens_servico(id) on delete cascade,
  produto_id  uuid references produtos(id),
  descricao   text not null,
  quantidade  numeric(14,3) not null check (quantidade > 0),
  preco_unit  numeric(14,2) not null check (preco_unit >= 0),
  total       numeric(14,2) not null
);
create table os_historico (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  os_id       uuid not null references ordens_servico(id) on delete cascade,
  de_status   text,
  para_status text not null,
  nota        text,
  usuario_id  uuid references usuarios(id) on delete set null,
  criado_em   timestamptz not null default now()
);

-- Projetos e tarefas -------------------------------------------------------------------------------------
create table projetos (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  nome            text not null,
  pessoa_id       uuid references pessoas(id) on delete set null,
  responsavel_id  uuid references colaboradores(id) on delete set null,
  status          text not null default 'ativo' check (status in ('planejado','ativo','pausado','concluido','cancelado')),
  inicio          date,
  prazo           date,
  orcamento       numeric(14,2),
  descricao       text,
  demo            boolean not null default false,
  criado_em       timestamptz not null default now()
);
create table tarefas (
  id              uuid primary key default gen_random_uuid(),
  empresa_id      uuid not null references empresas(id) on delete cascade,
  projeto_id      uuid references projetos(id) on delete cascade,
  titulo          text not null,
  descricao       text,
  responsavel_id  uuid references colaboradores(id) on delete set null,
  status          text not null default 'a_fazer' check (status in ('a_fazer','fazendo','revisao','feito')),
  prioridade      text not null default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  prazo           date,
  ordem           double precision not null default 0,
  concluida_em    timestamptz,
  demo            boolean not null default false,
  criado_por      uuid references usuarios(id) on delete set null,
  criado_em       timestamptz not null default now()
);

-- Inteligência artificial -----------------------------------------------------------------------------------
create table ia_conversas (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references empresas(id) on delete cascade,
  usuario_id  uuid not null references usuarios(id) on delete cascade,
  titulo      text not null default 'Nova conversa',
  criado_em   timestamptz not null default now()
);
create table ia_mensagens (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references empresas(id) on delete cascade,
  conversa_id  uuid not null references ia_conversas(id) on delete cascade,
  papel        text not null check (papel in ('usuario','assistente','ferramenta')),
  conteudo     text not null,
  ferramentas  jsonb,        -- chamadas de ferramenta executadas (auditáveis)
  tokens_in    int,
  tokens_out   int,
  criado_em    timestamptz not null default now()
);
