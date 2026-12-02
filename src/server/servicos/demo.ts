import 'server-only'
import type { Db } from '../db'
import type { Ctx } from '../acao'
import { ErroNegocio } from '../acao'
import { salvarDocumento, faturarPedido } from './vendas'
import { salvarCompra, receberCompra, salvarOS, mudarStatusOS, faturarOS } from './operacoes'
import { criarTitulos, categoriaPorNome, somaDias, hoje } from './financeiro'

/**
 * Dados de demonstração por segmento. Tudo é criado pelos mesmos serviços do sistema
 * (estoque, financeiro, comissão e OS se integram de verdade) e marcado com demo = true,
 * aparecendo com o selo "Demonstração". Pode ser removido em Configurações › Privacidade.
 */
type Pacote = {
  clientes: string[]; fornecedores: string[]; equipe: { nome: string; comissao: number }[]
  produtos: { nome: string; preco: number; custo: number; estoque: number; minimo: number; unidade?: string }[]
  servicos: { nome: string; preco: number }[]
  os?: { objeto: string; problema: string; campos?: Record<string, string> }[]
  oportunidades: { titulo: string; valor: number }[]
  despesas: { descricao: string; valor: number; categoria: string }[]
  projetos?: { nome: string; tarefas: string[] }[]
}

const NOMES = ['Ana Souza', 'Bruno Lima', 'Carla Mendes', 'Diego Rocha', 'Elaine Costa', 'Felipe Araújo', 'Gabriela Nunes', 'Henrique Alves']
const DESPESAS = [{ descricao: 'Aluguel', valor: 2800, categoria: 'Aluguel e condomínio' }, { descricao: 'Energia elétrica', valor: 640, categoria: 'Energia, água e internet' }, { descricao: 'Internet e telefone', valor: 189.9, categoria: 'Energia, água e internet' }]

const PACOTES: Record<string, Pacote> = {
  clinica: {
    clientes: NOMES, fornecedores: ['Dental Cremer', 'Laboratório Prótese Sul'], equipe: [{ nome: 'Dra. Paula Ribeiro', comissao: 30 }, { nome: 'Dr. Marcos Vieira', comissao: 30 }],
    produtos: [{ nome: 'Resina composta A2', preco: 0, custo: 89, estoque: 12, minimo: 5, unidade: 'UN' }, { nome: 'Luva de procedimento (cx)', preco: 0, custo: 32, estoque: 3, minimo: 6, unidade: 'CX' }],
    servicos: [{ nome: 'Limpeza e profilaxia', preco: 220 }, { nome: 'Restauração em resina', preco: 280 }, { nome: 'Clareamento a laser', preco: 900 }],
    os: [{ objeto: 'Limpeza e profilaxia', problema: 'Retorno semestral', campos: { profissional_sala: 'Sala 1' } }, { objeto: 'Restauração', problema: 'Dor no dente 26', campos: { profissional_sala: 'Sala 2' } }],
    oportunidades: [{ titulo: 'Implante + coroa', valor: 4200 }, { titulo: 'Aparelho ortodôntico', valor: 3600 }, { titulo: 'Clareamento', valor: 900 }],
    despesas: DESPESAS,
  },
  oficina: {
    clientes: NOMES, fornecedores: ['Auto Peças Central', 'Distribuidora Lubrificantes ES'], equipe: [{ nome: 'Roberto (mecânico)', comissao: 10 }, { nome: 'Sandra (balcão)', comissao: 3 }],
    produtos: [{ nome: 'Óleo 5W30 sintético (L)', preco: 58, custo: 32, estoque: 40, minimo: 12, unidade: 'L' }, { nome: 'Filtro de óleo', preco: 45, custo: 19, estoque: 18, minimo: 6 }, { nome: 'Pastilha de freio dianteira', preco: 189, custo: 92, estoque: 4, minimo: 4 }],
    servicos: [{ nome: 'Troca de óleo (mão de obra)', preco: 60 }, { nome: 'Revisão completa', preco: 350 }, { nome: 'Alinhamento e balanceamento', preco: 120 }],
    os: [{ objeto: 'Onix 2020 prata', problema: 'Barulho ao frear', campos: { placa: 'RQX4A21', km: '58200' } }, { objeto: 'Gol 2015 branco', problema: 'Revisão dos 90 mil', campos: { placa: 'PPB1C34', km: '90150' } }],
    oportunidades: [{ titulo: 'Revisão frota (5 veículos)', valor: 2400 }, { titulo: 'Troca de embreagem', valor: 1800 }],
    despesas: DESPESAS,
  },
  varejo: {
    clientes: NOMES, fornecedores: ['Malharia Vitória', 'Calçados Serra'], equipe: [{ nome: 'Júlia (vendedora)', comissao: 5 }, { nome: 'Pedro (vendedor)', comissao: 5 }],
    produtos: [{ nome: 'Camiseta básica algodão', preco: 59.9, custo: 22, estoque: 60, minimo: 15 }, { nome: 'Calça jeans slim', preco: 189.9, custo: 78, estoque: 24, minimo: 8 }, { nome: 'Tênis casual', preco: 249.9, custo: 115, estoque: 5, minimo: 6 }, { nome: 'Boné aba curva', preco: 49.9, custo: 15, estoque: 30, minimo: 10 }],
    servicos: [{ nome: 'Ajuste de barra', preco: 25 }],
    oportunidades: [{ titulo: 'Uniformes empresa local (40 peças)', valor: 3200 }, { titulo: 'Kit presente fim de ano', valor: 850 }],
    despesas: DESPESAS,
  },
  distribuidora: {
    clientes: ['Mercado Bom Preço', 'Padaria Pão Quente', 'Restaurante Sabor da Terra', 'Lanchonete do Zé', 'Mercearia Central', 'Supermercado Ideal'], fornecedores: ['Indústria Alimentos Sul', 'Bebidas Capixaba'], equipe: [{ nome: 'Carlos (representante)', comissao: 3 }, { nome: 'Fernanda (representante)', comissao: 3 }],
    produtos: [{ nome: 'Arroz tipo 1 5kg (fardo 6)', preco: 168, custo: 132, estoque: 80, minimo: 20, unidade: 'FD' }, { nome: 'Feijão carioca 1kg (fardo 10)', preco: 92, custo: 71, estoque: 45, minimo: 15, unidade: 'FD' }, { nome: 'Óleo de soja 900ml (cx 20)', preco: 145, custo: 118, estoque: 12, minimo: 15, unidade: 'CX' }, { nome: 'Refrigerante 2L (fardo 6)', preco: 48, custo: 34, estoque: 100, minimo: 30, unidade: 'FD' }],
    servicos: [{ nome: 'Frete entrega programada', preco: 35 }],
    oportunidades: [{ titulo: 'Contrato mensal Rede Ideal', valor: 18000 }, { titulo: 'Cotação Restaurante Novo Sabor', valor: 4200 }],
    despesas: [...DESPESAS, { descricao: 'Combustível da frota', valor: 1850, categoria: 'Despesas administrativas' }],
  },
  agencia: {
    clientes: ['Clínica Sorriso Pleno', 'Imobiliária Horizonte', 'Academia Força Total', 'Pizzaria Forno a Lenha', 'Construtora Alicerce'], fornecedores: ['Meta Ads', 'Hospedagem Cloud'], equipe: [{ nome: 'Larissa (designer)', comissao: 0 }, { nome: 'Thiago (gestor de tráfego)', comissao: 5 }],
    produtos: [],
    servicos: [{ nome: 'Gestão de tráfego pago (mensal)', preco: 1500 }, { nome: 'Site institucional', preco: 3500 }, { nome: 'Social media (mensal)', preco: 1200 }],
    oportunidades: [{ titulo: 'Site + tráfego Imobiliária Horizonte', valor: 6500 }, { titulo: 'Social media Academia', valor: 1200 }, { titulo: 'Landing page Construtora', valor: 2200 }],
    despesas: [...DESPESAS, { descricao: 'Assinaturas de software', valor: 420, categoria: 'Despesas administrativas' }],
    projetos: [{ nome: 'Site Imobiliária Horizonte', tarefas: ['Briefing com cliente', 'Wireframe das páginas', 'Layout da home', 'Publicar e configurar domínio'] }, { nome: 'Campanha de lançamento Academia', tarefas: ['Definir público', 'Criar criativos', 'Subir campanhas'] }],
  },
}

export const SEGMENTOS_COM_DEMO = Object.keys(PACOTES)
const pacote = (seg: string) => PACOTES[seg] ?? PACOTES.varejo

export async function semearDemo(db: Db, ctx: Ctx, segmento: string) {
  // só em empresa ainda sem movimento: assim nada real é marcado como demonstração
  const uso = await db.um<{ n: number }>(`select (select count(*) from pessoas) + (select count(*) from vendas) + (select count(*) from lancamentos) + (select count(*) from ordens_servico) as n`)
  if (Number(uso!.n) > 0) throw new ErroNegocio('Os dados de demonstração só podem ser carregados numa empresa ainda sem cadastros nem lançamentos.')
  const p = pacote(segmento)
  const h = hoje()
  const id = async (sql: string, v: unknown[]) => (await db.um<{ id: string }>(sql, v))!.id

  const clientes: string[] = []
  for (const [i, nome] of p.clientes.entries())
    clientes.push(await id(`insert into pessoas (empresa_id, nome, cliente, telefone, cidade, uf, demo) values (app_empresa(), $1, true, $2, 'Vitória', 'ES', true) returning id`, [nome, `2799${String(1000000 + i * 137).slice(0, 7)}`]))
  const fornecedores: string[] = []
  for (const nome of p.fornecedores)
    fornecedores.push(await id(`insert into pessoas (empresa_id, nome, cliente, fornecedor, demo) values (app_empresa(), $1, false, true, true) returning id`, [nome]))
  const equipe: string[] = []
  for (const c of p.equipe)
    equipe.push(await id(`insert into colaboradores (empresa_id, nome, comissao_pct, demo) values (app_empresa(), $1, $2, true) returning id`, [c.nome, c.comissao]))

  const produtos: string[] = []
  for (const x of p.produtos)
    produtos.push(await id(`insert into produtos (empresa_id, nome, preco, custo, estoque_minimo, unidade, demo) values (app_empresa(), $1, $2, $3, $4, $5, true) returning id`, [x.nome, x.preco, x.custo, x.minimo, x.unidade ?? 'UN']))
  const servicos: string[] = []
  for (const x of p.servicos)
    servicos.push(await id(`insert into produtos (empresa_id, tipo, nome, preco, controla_estoque, demo) values (app_empresa(), 'servico', $1, $2, false, true) returning id`, [x.nome, x.preco]))

  // estoque entra por uma compra recebida (gera contas a pagar e custo médio)
  if (produtos.length && fornecedores.length) {
    const compra = await salvarCompra(db, ctx, { fornecedor_id: fornecedores[0], data: somaDias(h, -20), previsao: null, parcelas: 2, primeiro_vencimento: somaDias(h, 10), observacoes: 'Compra de demonstração',
      itens: p.produtos.map((x, i) => ({ produto_id: produtos[i], quantidade: x.estoque, custo_unit: x.custo })) })
    await receberCompra(db, ctx, compra)
  }

  // vendas dos últimos dias: algumas à vista, algumas parceladas, um orçamento em aberto
  const itensVenda = (k: number) => {
    const lista = [...p.produtos.map((x, i) => ({ id: produtos[i], preco: x.preco, nome: x.nome })).filter((x) => x.preco > 0), ...p.servicos.map((x, i) => ({ id: servicos[i], preco: x.preco, nome: x.nome })).filter((x) => x.preco > 0)]
    const a = lista[k % lista.length], b = lista[(k + 1) % lista.length]
    return [{ produto_id: a.id, descricao: a.nome, quantidade: 1 + (k % 2), preco_unit: a.preco, desconto: 0 }, ...(k % 3 === 0 && b !== a ? [{ produto_id: b.id, descricao: b.nome, quantidade: 1, preco_unit: b.preco, desconto: 0 }] : [])]
  }
  for (let k = 0; k < 6; k++) {
    const vid = await salvarDocumento(db, ctx, { tipo: 'pedido', pessoa_id: clientes[k % clientes.length], vendedor_id: equipe[k % equipe.length], data: somaDias(h, -(k * 4)), validade: null, desconto: 0,
      forma_pagamento: k % 2 ? 'Boleto' : 'Pix', parcelas: k % 2 ? 2 : 1, primeiro_vencimento: k % 2 ? somaDias(h, -(k * 4) + 30) : somaDias(h, -(k * 4)), observacoes: null, itens: itensVenda(k) })
    await faturarPedido(db, ctx, vid)
  }
  const orc = await salvarDocumento(db, ctx, { tipo: 'orcamento', pessoa_id: clientes[1], vendedor_id: equipe[0], data: h, validade: somaDias(h, 10), desconto: 0, forma_pagamento: 'Pix', parcelas: 1, primeiro_vencimento: null, observacoes: null, itens: itensVenda(2) })
  void orc

  // OS: uma concluída e faturada, uma em andamento
  if (p.os && servicos.length) {
    for (const [i, o] of p.os.entries()) {
      const itens = [{ produto_id: servicos[i % servicos.length], descricao: p.servicos[i % servicos.length].nome, quantidade: 1, preco_unit: p.servicos[i % servicos.length].preco },
        ...(produtos[i] && p.produtos[i].preco > 0 ? [{ produto_id: produtos[i], descricao: p.produtos[i].nome, quantidade: 1, preco_unit: p.produtos[i].preco }] : [])]
      const osId = await salvarOS(db, ctx, { pessoa_id: clientes[i + 2], responsavel_id: equipe[0], objeto: o.objeto, problema: o.problema, diagnostico: null, prioridade: i ? 'alta' : 'normal', agendada_para: null, previsao: somaDias(h, 2), campos: o.campos ?? {}, itens })
      await mudarStatusOS(db, ctx, osId, 'em_andamento', null)
      if (i === 0) { await mudarStatusOS(db, ctx, osId, 'concluida', null); await faturarOS(db, ctx, osId, { forma_pagamento: 'Cartão de crédito', parcelas: 1, primeiro_vencimento: somaDias(h, 30) }) }
    }
  }

  // despesas fixas: uma vencida, as outras a vencer
  for (const [i, d] of p.despesas.entries()) {
    const cat = await categoriaPorNome(db, d.categoria, 'despesa')
    await criarTitulos(db, ctx, { tipo: 'pagar', descricao: d.descricao, pessoa_id: null, categoria_id: cat, valor: d.valor, parcelas: 1, primeiro_vencimento: somaDias(h, i === 0 ? -3 : 5 + i * 3), competencia: h, forma_pagamento: null, origem_tipo: 'manual', origem_id: null, quitar_em: null })
  }

  // CRM
  const etapas = await db.q<{ id: string }>(`select id from funil_etapas where tipo = 'aberta' order by ordem`)
  for (const [i, o] of p.oportunidades.entries())
    await db.q(`insert into oportunidades (empresa_id, titulo, pessoa_id, etapa_id, responsavel_id, valor, previsao, origem, demo) values (app_empresa(), $1, $2, $3, $4, $5, $6, 'Indicação', true)`,
      [o.titulo, clientes[(i + 3) % clientes.length], etapas[i % etapas.length].id, equipe[0], o.valor, somaDias(h, 15 + i * 7)])

  // projetos
  for (const pr of p.projetos ?? []) {
    const pid = await id(`insert into projetos (empresa_id, nome, pessoa_id, responsavel_id, status, inicio, prazo, demo) values (app_empresa(), $1, $2, $3, 'ativo', $4, $5, true) returning id`, [pr.nome, clientes[0], equipe[0], somaDias(h, -10), somaDias(h, 20)])
    for (const [i, t] of pr.tarefas.entries())
      await db.q(`insert into tarefas (empresa_id, projeto_id, titulo, responsavel_id, status, prioridade, prazo, ordem, demo) values (app_empresa(), $1, $2, $3, $4, 'normal', $5, $6, true)`,
        [pid, t, equipe[i % equipe.length], ['feito', 'fazendo', 'a_fazer', 'a_fazer'][i] ?? 'a_fazer', somaDias(h, i * 4), i])
  }

  // tudo o que os serviços criaram nesta empresa vazia também é demonstração
  for (const t of ['vendas', 'lancamentos', 'compras', 'ordens_servico']) await db.q(`update ${t} set demo = true`)
  return { clientes: clientes.length, produtos: produtos.length + servicos.length }
}

/** Remove tudo o que foi marcado como demonstração, na ordem das dependências. */
export async function removerDemo(db: Db) {
  const vendas = `select id from vendas where demo`
  await db.q(`delete from comissoes where venda_id in (${vendas})`)
  await db.q(`delete from lancamentos where demo or origem_id in (${vendas}) or origem_id in (select id from compras where demo)`)
  await db.q(`update ordens_servico set venda_id = null where demo`)
  await db.q(`delete from os_historico where os_id in (select id from ordens_servico where demo)`)
  await db.q(`delete from os_itens where os_id in (select id from ordens_servico where demo)`)
  await db.q(`delete from ordens_servico where demo`)
  await db.q(`delete from oportunidade_atividades where oportunidade_id in (select id from oportunidades where demo)`)
  await db.q(`delete from oportunidades where demo`)
  await db.q(`delete from venda_itens where venda_id in (${vendas})`)
  await db.q(`delete from vendas where demo`)
  await db.q(`delete from compra_itens where compra_id in (select id from compras where demo)`)
  await db.q(`delete from compras where demo`)
  await db.q(`delete from estoque_movimentos where produto_id in (select id from produtos where demo)`)
  await db.q(`delete from tarefas where demo or projeto_id in (select id from projetos where demo)`)
  await db.q(`delete from projetos where demo`)
  await db.q(`delete from produtos where demo`)
  await db.q(`delete from pessoas where demo`)
  await db.q(`delete from colaboradores where demo`)
}
