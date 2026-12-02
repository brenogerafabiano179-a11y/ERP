import type { Modulo } from './permissoes'

/**
 * Pacotes de segmento. Um pacote é CONFIGURAÇÃO sobre o núcleo universal:
 * módulos recomendados, vocabulário, campos personalizados, etapas do funil,
 * categorias financeiras e status. Novos segmentos = novo item aqui; nenhuma
 * coluna específica de segmento entra no banco.
 */

export type CampoPersonalizado = {
  chave: string
  rotulo: string
  tipo: 'texto' | 'numero' | 'data' | 'opcao'
  opcoes?: string[]
}

export type Vocabulario = {
  cliente: string        // singular
  clientes: string       // plural
  os: string             // ordem de serviço / atendimento
  oss: string
  objeto: string         // o que é atendido: equipamento, veículo, paciente...
  pedido: string
}

export type Segmento = {
  id: string
  nome: string
  descricao: string
  grupo: 'Serviços com agenda' | 'Manutenção e OS' | 'Comércio' | 'B2B e projetos' | 'Geral'
  modulos: Modulo[]
  vocabulario: Vocabulario
  campos: { pessoa?: CampoPersonalizado[]; os?: CampoPersonalizado[]; produto?: CampoPersonalizado[] }
  funil: { nome: string; tipo?: 'aberta' | 'ganha' | 'perdida'; probabilidade: number }[]
  categoriasExtra?: { nome: string; tipo: 'receita' | 'despesa'; grupo_dre: GrupoDRE }[]
  servicosExemplo?: { nome: string; preco: number }[]
}

export type GrupoDRE = 'receita_bruta' | 'deducao' | 'custo' | 'despesa_operacional' | 'resultado_financeiro' | 'nao_operacional'

const NUCLEO: Modulo[] = ['dashboard', 'cadastros', 'vendas', 'financeiro', 'relatorios', 'config']

const VOC_PADRAO: Vocabulario = { cliente: 'Cliente', clientes: 'Clientes', os: 'Ordem de serviço', oss: 'Ordens de serviço', objeto: 'Equipamento', pedido: 'Pedido' }

const FUNIL_PADRAO: Segmento['funil'] = [
  { nome: 'Novo contato', probabilidade: 10 },
  { nome: 'Qualificado', probabilidade: 30 },
  { nome: 'Proposta enviada', probabilidade: 60 },
  { nome: 'Negociação', probabilidade: 80 },
  { nome: 'Ganho', tipo: 'ganha', probabilidade: 100 },
  { nome: 'Perdido', tipo: 'perdida', probabilidade: 0 },
]

export const SEGMENTOS: Segmento[] = [
  {
    id: 'clinica', nome: 'Clínicas e consultórios', grupo: 'Serviços com agenda',
    descricao: 'Clínicas médicas, odontológicas, fisioterapia, psicologia e estética',
    modulos: [...NUCLEO, 'servicos', 'crm', 'pessoas'],
    vocabulario: { cliente: 'Paciente', clientes: 'Pacientes', os: 'Atendimento', oss: 'Atendimentos', objeto: 'Procedimento', pedido: 'Plano de tratamento' },
    campos: {
      pessoa: [
        { chave: 'nascimento', rotulo: 'Data de nascimento', tipo: 'data' },
        { chave: 'convenio', rotulo: 'Convênio', tipo: 'texto' },
        { chave: 'alergias', rotulo: 'Alergias', tipo: 'texto' },
      ],
      os: [{ chave: 'profissional_sala', rotulo: 'Sala', tipo: 'texto' }],
    },
    funil: [
      { nome: 'Contato inicial', probabilidade: 10 }, { nome: 'Avaliação agendada', probabilidade: 40 },
      { nome: 'Orçamento apresentado', probabilidade: 60 }, { nome: 'Tratamento fechado', tipo: 'ganha', probabilidade: 100 },
      { nome: 'Não fechou', tipo: 'perdida', probabilidade: 0 },
    ],
    categoriasExtra: [
      { nome: 'Consultas e procedimentos', tipo: 'receita', grupo_dre: 'receita_bruta' },
      { nome: 'Material clínico', tipo: 'despesa', grupo_dre: 'custo' },
      { nome: 'Laboratório de prótese', tipo: 'despesa', grupo_dre: 'custo' },
    ],
    servicosExemplo: [{ nome: 'Consulta de avaliação', preco: 150 }, { nome: 'Retorno', preco: 0 }],
  },
  {
    id: 'estetica', nome: 'Estética e beleza', grupo: 'Serviços com agenda',
    descricao: 'Salões, barbearias, clínicas de estética e spas',
    modulos: [...NUCLEO, 'servicos', 'estoque', 'crm', 'pessoas'],
    vocabulario: { cliente: 'Cliente', clientes: 'Clientes', os: 'Atendimento', oss: 'Atendimentos', objeto: 'Serviço', pedido: 'Comanda' },
    campos: { pessoa: [{ chave: 'nascimento', rotulo: 'Aniversário', tipo: 'data' }, { chave: 'preferencias', rotulo: 'Preferências', tipo: 'texto' }] },
    funil: FUNIL_PADRAO,
    servicosExemplo: [{ nome: 'Corte', preco: 60 }, { nome: 'Limpeza de pele', preco: 180 }],
  },
  {
    id: 'oficina', nome: 'Oficinas mecânicas', grupo: 'Manutenção e OS',
    descricao: 'Oficinas, auto centers, funilaria e elétrica automotiva',
    modulos: [...NUCLEO, 'servicos', 'estoque', 'compras', 'pessoas'],
    vocabulario: { cliente: 'Cliente', clientes: 'Clientes', os: 'Ordem de serviço', oss: 'Ordens de serviço', objeto: 'Veículo', pedido: 'Pedido' },
    campos: {
      os: [
        { chave: 'placa', rotulo: 'Placa', tipo: 'texto' },
        { chave: 'km', rotulo: 'Quilometragem', tipo: 'numero' },
        { chave: 'combustivel', rotulo: 'Combustível na entrada', tipo: 'opcao', opcoes: ['Reserva', '1/4', '1/2', '3/4', 'Cheio'] },
      ],
    },
    funil: FUNIL_PADRAO,
    categoriasExtra: [{ nome: 'Peças', tipo: 'despesa', grupo_dre: 'custo' }, { nome: 'Mão de obra', tipo: 'receita', grupo_dre: 'receita_bruta' }],
  },
  {
    id: 'assistencia', nome: 'Assistência técnica e manutenção', grupo: 'Manutenção e OS',
    descricao: 'Informática, celulares, eletrodomésticos e manutenção predial',
    modulos: [...NUCLEO, 'servicos', 'estoque', 'compras', 'pessoas'],
    vocabulario: VOC_PADRAO,
    campos: { os: [{ chave: 'numero_serie', rotulo: 'Número de série', tipo: 'texto' }, { chave: 'acessorios', rotulo: 'Acessórios deixados', tipo: 'texto' }, { chave: 'garantia_dias', rotulo: 'Garantia (dias)', tipo: 'numero' }] },
    funil: FUNIL_PADRAO,
  },
  {
    id: 'varejo', nome: 'Lojas e varejo', grupo: 'Comércio',
    descricao: 'Lojas de roupas, calçados, materiais, presentes e comércio em geral',
    modulos: [...NUCLEO, 'estoque', 'compras', 'crm', 'pessoas'],
    vocabulario: VOC_PADRAO,
    campos: { produto: [{ chave: 'tamanho', rotulo: 'Tamanho', tipo: 'texto' }, { chave: 'cor', rotulo: 'Cor', tipo: 'texto' }, { chave: 'marca', rotulo: 'Marca', tipo: 'texto' }] },
    funil: FUNIL_PADRAO,
    categoriasExtra: [{ nome: 'Mercadorias para revenda', tipo: 'despesa', grupo_dre: 'custo' }],
  },
  {
    id: 'alimentacao', nome: 'Restaurantes, mercados e mercearias', grupo: 'Comércio',
    descricao: 'Restaurantes, lanchonetes, padarias, supermercados e mercearias',
    modulos: [...NUCLEO, 'estoque', 'compras', 'pessoas'],
    vocabulario: { ...VOC_PADRAO, pedido: 'Comanda' },
    campos: { produto: [{ chave: 'validade_dias', rotulo: 'Validade (dias)', tipo: 'numero' }] },
    funil: FUNIL_PADRAO,
    categoriasExtra: [{ nome: 'Insumos', tipo: 'despesa', grupo_dre: 'custo' }],
  },
  {
    id: 'distribuidora', nome: 'Distribuidoras e atacado', grupo: 'Comércio',
    descricao: 'Distribuição, atacado e representação comercial',
    modulos: [...NUCLEO, 'crm', 'estoque', 'compras', 'pessoas'],
    vocabulario: VOC_PADRAO,
    campos: { pessoa: [{ chave: 'rota', rotulo: 'Rota de entrega', tipo: 'texto' }, { chave: 'tabela', rotulo: 'Tabela de preço', tipo: 'opcao', opcoes: ['Varejo', 'Atacado', 'Especial'] }] },
    funil: FUNIL_PADRAO,
  },
  {
    id: 'agencia', nome: 'Agências e empresas de tecnologia', grupo: 'B2B e projetos',
    descricao: 'Agências de marketing, software houses, consultorias e escritórios contábeis',
    modulos: [...NUCLEO, 'crm', 'projetos', 'pessoas'],
    vocabulario: { ...VOC_PADRAO, os: 'Entrega', oss: 'Entregas', objeto: 'Projeto' },
    campos: { pessoa: [{ chave: 'segmento_cliente', rotulo: 'Segmento do cliente', tipo: 'texto' }] },
    funil: FUNIL_PADRAO,
    categoriasExtra: [{ nome: 'Contratos recorrentes', tipo: 'receita', grupo_dre: 'receita_bruta' }, { nome: 'Ferramentas e softwares', tipo: 'despesa', grupo_dre: 'despesa_operacional' }],
  },
  {
    id: 'construcao', nome: 'Construtoras e obras', grupo: 'B2B e projetos',
    descricao: 'Construtoras, empreiteiras, reformas e instalações',
    modulos: [...NUCLEO, 'crm', 'projetos', 'compras', 'estoque', 'pessoas'],
    vocabulario: { ...VOC_PADRAO, objeto: 'Obra' },
    campos: {},
    funil: FUNIL_PADRAO,
    categoriasExtra: [{ nome: 'Materiais de obra', tipo: 'despesa', grupo_dre: 'custo' }, { nome: 'Empreiteiros', tipo: 'despesa', grupo_dre: 'custo' }],
  },
  {
    id: 'geral', nome: 'Outro tipo de negócio', grupo: 'Geral',
    descricao: 'Configuração equilibrada; ative módulos conforme precisar',
    modulos: [...NUCLEO, 'crm', 'estoque', 'compras'],
    vocabulario: VOC_PADRAO,
    campos: {},
    funil: FUNIL_PADRAO,
  },
]

export function segmento(id: string | null | undefined): Segmento {
  return SEGMENTOS.find((s) => s.id === id) ?? SEGMENTOS[SEGMENTOS.length - 1]
}

/** Plano de contas gerencial universal (todos os segmentos). */
export const CATEGORIAS_PADRAO: { nome: string; tipo: 'receita' | 'despesa'; grupo_dre: GrupoDRE }[] = [
  { nome: 'Vendas de produtos', tipo: 'receita', grupo_dre: 'receita_bruta' },
  { nome: 'Prestação de serviços', tipo: 'receita', grupo_dre: 'receita_bruta' },
  { nome: 'Receitas financeiras', tipo: 'receita', grupo_dre: 'resultado_financeiro' },
  { nome: 'Outras receitas', tipo: 'receita', grupo_dre: 'nao_operacional' },
  { nome: 'Impostos sobre vendas', tipo: 'despesa', grupo_dre: 'deducao' },
  { nome: 'Devoluções e cancelamentos', tipo: 'despesa', grupo_dre: 'deducao' },
  { nome: 'Custo das mercadorias vendidas', tipo: 'despesa', grupo_dre: 'custo' },
  { nome: 'Compras de mercadorias', tipo: 'despesa', grupo_dre: 'custo' },
  { nome: 'Comissões', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Salários e encargos', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Aluguel e condomínio', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Energia, água e internet', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Marketing', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Serviços contábeis', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Despesas administrativas', tipo: 'despesa', grupo_dre: 'despesa_operacional' },
  { nome: 'Tarifas bancárias e juros', tipo: 'despesa', grupo_dre: 'resultado_financeiro' },
]
