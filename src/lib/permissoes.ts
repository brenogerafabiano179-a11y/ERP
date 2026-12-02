/**
 * Catálogo de módulos e ações. Permissões ficam em perfis.permissoes como
 * { [modulo]: Acao[] }. O servidor sempre confere: módulo ativo na empresa,
 * incluído no plano e permitido ao perfil do usuário.
 */

export const ACOES = ['ver', 'criar', 'editar', 'excluir', 'administrar'] as const
export type Acao = (typeof ACOES)[number]

export const ACAO_ROTULO: Record<Acao, string> = {
  ver: 'Ver', criar: 'Criar', editar: 'Editar', excluir: 'Excluir', administrar: 'Administrar',
}

export const MODULOS = {
  dashboard:  { nome: 'Painel',               descricao: 'Indicadores gerais da empresa', nucleo: true },
  cadastros:  { nome: 'Cadastros',            descricao: 'Clientes, fornecedores, produtos e serviços', nucleo: true },
  crm:        { nome: 'CRM e funil',          descricao: 'Leads, oportunidades e funil de vendas', nucleo: false },
  vendas:     { nome: 'Vendas',               descricao: 'Orçamentos, pedidos, faturamento e comissões', nucleo: true },
  financeiro: { nome: 'Financeiro',           descricao: 'Contas a pagar e receber, fluxo de caixa e DRE', nucleo: true },
  estoque:    { nome: 'Estoque',              descricao: 'Saldos, movimentações e inventário', nucleo: false },
  compras:    { nome: 'Compras',              descricao: 'Pedidos de compra e recebimento', nucleo: false },
  servicos:   { nome: 'Serviços e operações', descricao: 'Ordens de serviço e atendimentos', nucleo: false },
  pessoas:    { nome: 'Pessoas',              descricao: 'Colaboradores, departamentos, cargos e comissões', nucleo: false },
  projetos:   { nome: 'Projetos e tarefas',   descricao: 'Projetos, quadros de tarefas e prazos', nucleo: false },
  relatorios: { nome: 'Relatórios',           descricao: 'Relatórios gerenciais e exportação', nucleo: true },
  ia:         { nome: 'Assistente de IA',     descricao: 'Perguntas sobre os dados e resumos gerenciais', nucleo: false },
  config:     { nome: 'Configurações',        descricao: 'Empresa, usuários, perfis, filiais e plano', nucleo: true },
} as const
export type Modulo = keyof typeof MODULOS
export const LISTA_MODULOS = Object.keys(MODULOS) as Modulo[]

export type Permissoes = Partial<Record<Modulo, Acao[]>>

const tudo = (): Permissoes => Object.fromEntries(LISTA_MODULOS.map((m) => [m, [...ACOES]])) as Permissoes

/** Perfis criados para toda empresa nova. */
export const PERFIS_PADRAO: { nome: string; descricao: string; permissoes: Permissoes }[] = [
  { nome: 'Administrador', descricao: 'Acesso total, incluindo usuários, plano e configurações', permissoes: tudo() },
  {
    nome: 'Gestor', descricao: 'Opera todos os módulos, sem administrar usuários e plano',
    permissoes: {
      ...Object.fromEntries(LISTA_MODULOS.map((m) => [m, ['ver', 'criar', 'editar', 'excluir']])),
      config: ['ver'],
    } as Permissoes,
  },
  {
    nome: 'Financeiro', descricao: 'Contas, cobranças, fluxo de caixa e relatórios',
    permissoes: { dashboard: ['ver'], cadastros: ['ver', 'criar', 'editar'], financeiro: ['ver', 'criar', 'editar', 'excluir'], vendas: ['ver'], compras: ['ver'], relatorios: ['ver'], ia: ['ver'] },
  },
  {
    nome: 'Comercial', descricao: 'CRM, orçamentos e pedidos; sem custos e margens',
    permissoes: { dashboard: ['ver'], cadastros: ['ver', 'criar', 'editar'], crm: ['ver', 'criar', 'editar', 'excluir'], vendas: ['ver', 'criar', 'editar'], estoque: ['ver'], projetos: ['ver', 'criar', 'editar'] },
  },
  {
    nome: 'Operação', descricao: 'Ordens de serviço, tarefas e estoque',
    permissoes: { dashboard: ['ver'], cadastros: ['ver', 'criar'], servicos: ['ver', 'criar', 'editar'], estoque: ['ver', 'criar'], projetos: ['ver', 'criar', 'editar'] },
  },
  {
    nome: 'Estoque e compras', descricao: 'Produtos, movimentações, compras e recebimento',
    permissoes: { dashboard: ['ver'], cadastros: ['ver', 'criar', 'editar'], estoque: ['ver', 'criar', 'editar'], compras: ['ver', 'criar', 'editar'] },
  },
  {
    nome: 'Somente leitura', descricao: 'Consulta tudo, não altera nada',
    permissoes: Object.fromEntries(LISTA_MODULOS.filter((m) => m !== 'config').map((m) => [m, ['ver']])) as Permissoes,
  },
]

export function permite(p: Permissoes, modulo: Modulo, acao: Acao): boolean {
  return Boolean(p[modulo]?.includes(acao))
}
