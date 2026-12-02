import type { Modulo } from './permissoes'

export type ItemNav = { href: string; rotulo: string; modulo: Modulo; icone: string; vocab?: 'clientes' | 'oss' }
export type GrupoNav = { titulo: string | null; itens: ItemNav[] }

export const NAVEGACAO: GrupoNav[] = [
  { titulo: null, itens: [
    { href: '/inicio', rotulo: 'Painel', modulo: 'dashboard', icone: 'LayoutDashboard' },
    { href: '/assistente', rotulo: 'Assistente de IA', modulo: 'ia', icone: 'Sparkles' },
  ] },
  { titulo: 'Comercial', itens: [
    { href: '/crm', rotulo: 'CRM e funil', modulo: 'crm', icone: 'KanbanSquare' },
    { href: '/vendas?tipo=orcamento', rotulo: 'Orçamentos', modulo: 'vendas', icone: 'FileText' },
    { href: '/vendas?tipo=pedido', rotulo: 'Pedidos e vendas', modulo: 'vendas', icone: 'ShoppingBag' },
    { href: '/cadastros/clientes', rotulo: 'Clientes', modulo: 'cadastros', icone: 'Users', vocab: 'clientes' },
  ] },
  { titulo: 'Operações', itens: [
    { href: '/servicos', rotulo: 'Ordens de serviço', modulo: 'servicos', icone: 'Wrench', vocab: 'oss' },
    { href: '/projetos', rotulo: 'Projetos e tarefas', modulo: 'projetos', icone: 'FolderKanban' },
    { href: '/estoque', rotulo: 'Estoque', modulo: 'estoque', icone: 'Package' },
    { href: '/compras', rotulo: 'Compras', modulo: 'compras', icone: 'Truck' },
    { href: '/cadastros/produtos', rotulo: 'Produtos e serviços', modulo: 'cadastros', icone: 'Tag' },
    { href: '/cadastros/fornecedores', rotulo: 'Fornecedores', modulo: 'cadastros', icone: 'Factory' },
  ] },
  { titulo: 'Financeiro', itens: [
    { href: '/financeiro?tipo=receber', rotulo: 'Contas a receber', modulo: 'financeiro', icone: 'ArrowDownLeft' },
    { href: '/financeiro?tipo=pagar', rotulo: 'Contas a pagar', modulo: 'financeiro', icone: 'ArrowUpRight' },
    { href: '/financeiro/fluxo', rotulo: 'Fluxo de caixa', modulo: 'financeiro', icone: 'LineChart' },
  ] },
  { titulo: 'Gestão', itens: [
    { href: '/relatorios', rotulo: 'Relatórios e BI', modulo: 'relatorios', icone: 'PieChart' },
    { href: '/pessoas', rotulo: 'Pessoas e comissões', modulo: 'pessoas', icone: 'IdCard' },
    { href: '/configuracoes', rotulo: 'Configurações', modulo: 'config', icone: 'Settings' },
  ] },
]
