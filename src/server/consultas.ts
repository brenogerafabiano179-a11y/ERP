import 'server-only'
import type { Db } from './db'

/** Listas de apoio usadas em vários formulários (sempre filtradas pelo RLS da empresa). */
export async function listasApoio(db: Db, opts: { clientes?: boolean; fornecedores?: boolean; colaboradores?: boolean; produtos?: boolean; servicosSo?: boolean } = {}) {
  const [clientes, fornecedores, colaboradores, produtos] = await Promise.all([
    opts.clientes ? db.q<{ id: string; nome: string; documento: string | null }>(`select id, nome, documento from pessoas where cliente and ativo order by nome limit 2000`) : [],
    opts.fornecedores ? db.q<{ id: string; nome: string; documento: string | null }>(`select id, nome, documento from pessoas where fornecedor and ativo order by nome limit 2000`) : [],
    opts.colaboradores ? db.q<{ id: string; nome: string; comissao_pct: number }>(`select id, nome, comissao_pct from colaboradores where ativo order by nome`) : [],
    opts.produtos ? db.q<{ id: string; nome: string; codigo: string | null; preco: number; custo: number; tipo: string; unidade: string; estoque_atual: number; controla_estoque: boolean }>(
      `select id, nome, codigo, preco, custo, tipo, unidade, estoque_atual, controla_estoque from produtos where ativo ${opts.servicosSo ? "and tipo = 'servico'" : ''} order by nome limit 3000`) : [],
  ])
  return { clientes, fornecedores, colaboradores, produtos }
}
