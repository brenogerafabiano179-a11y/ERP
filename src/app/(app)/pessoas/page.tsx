import { IdCard, Trash2 } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { hoje } from '@/server/servicos/financeiro'
import { Avatar, Cabecalho, Cartao, CartaoTitulo, Indicador, Selo, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { AbasUrl, BotaoConfirmar } from '@/components/ui/cliente'
import { data, moeda, telefone } from '@/lib/formato'
import { FormColaborador, NovoItemRH, TabelaComissoes, type Colab } from './componentes'
import { alternarAtivoColaborador, excluirItemRH } from './acoes'

export const metadata = { title: 'Pessoas e comissões' }

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string; status?: string }> }) {
  const sp = await searchParams
  const ctx = await exigirPagina('pessoas')
  const aba = sp.aba ?? 'equipe'
  const d = await ler(ctx, async (db) => {
    const departamentos = await db.q<{ id: string; nome: string; n: number }>('select d.id, d.nome, (select count(*)::int from colaboradores c where c.departamento_id = d.id and c.ativo) n from departamentos d order by nome')
    const cargos = await db.q<{ id: string; nome: string; n: number }>('select g.id, g.nome, (select count(*)::int from colaboradores c where c.cargo_id = g.id and c.ativo) n from cargos g order by nome')
    const filiais = await db.q<{ id: string; nome: string }>('select id, nome from filiais where ativo order by nome')
    const membros = await db.q<{ id: string; nome: string }>(`select m.id, u.nome || ' (' || u.email || ')' nome from membros m join usuarios u on u.id = m.usuario_id where m.ativo order by u.nome`)
    const colabs = await db.q<Colab & { ativo: boolean; demo: boolean; departamento: string | null; cargo: string | null; tem_acesso: boolean; vendas_mes: number }>(
      `select c.*, d.nome departamento, g.nome cargo, c.membro_id is not null tem_acesso,
         (select coalesce(sum(v.total),0) from vendas v where v.vendedor_id = c.id and v.status = 'faturado' and v.faturado_em >= date_trunc('month', now())) vendas_mes
       from colaboradores c left join departamentos d on d.id = c.departamento_id left join cargos g on g.id = c.cargo_id order by c.ativo desc, c.nome`)
    const com = await db.q<{ id: string; colaborador: string; venda_id: string; venda_numero: number; cliente: string; base: number; percentual: number; valor: number; status: string; criado_em: string }>(
      `select m.id, c.nome colaborador, v.id venda_id, v.numero venda_numero, p.nome cliente, m.base, m.percentual, m.valor, m.status, m.criado_em
       from comissoes m join colaboradores c on c.id = m.colaborador_id join vendas v on v.id = m.venda_id join pessoas p on p.id = v.pessoa_id
       where ${sp.status === 'todas' ? 'true' : "m.status = 'pendente'"} order by m.criado_em desc limit 500`)
    const resumo = (await db.um<{ pend: number; pagas: number }>(`select coalesce(sum(valor) filter (where status='pendente'),0) pend, coalesce(sum(valor) filter (where status='paga' and criado_em >= date_trunc('month', now())),0) pagas from comissoes`))!
    return { departamentos, cargos, filiais, membros, colabs, com, resumo }
  })
  const podeCriar = pode(ctx, 'pessoas', 'criar'), podeEditar = pode(ctx, 'pessoas', 'editar'), podeAdm = pode(ctx, 'pessoas', 'administrar')
  const listas = { departamentos: d.departamentos, cargos: d.cargos, filiais: d.filiais, membros: d.membros }
  const ativos = d.colabs.filter((c) => c.ativo)
  return (
    <>
      <Cabecalho titulo="Pessoas e comissões" descricao="Equipe, estrutura e comissões geradas automaticamente quando uma venda com vendedor é faturada."
        acoes={aba === 'equipe' && podeCriar && <FormColaborador {...listas} />} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Indicador rotulo="Colaboradores ativos" valor={ativos.length} detalhe={`${ativos.filter((c) => c.tem_acesso).length} com acesso ao sistema`} />
        <Indicador rotulo="Comissões a pagar" valor={moeda(d.resumo.pend)} tom={d.resumo.pend ? 'erro' : 'neutro'} />
        <Indicador rotulo="Comissões pagas no mês" valor={moeda(d.resumo.pagas)} />
      </div>
      <Cartao>
        <div className="border-b border-line px-4 py-3"><AbasUrl padrao="equipe" opcoes={[{ valor: 'equipe', rotulo: 'Equipe', contagem: ativos.length }, { valor: 'comissoes', rotulo: 'Comissões' }, { valor: 'estrutura', rotulo: 'Departamentos e cargos' }]} /></div>
        {aba === 'equipe' && (d.colabs.length ? (
          <Tabela>
            <thead><tr><Th>Nome</Th><Th>Departamento / cargo</Th><Th>Contato</Th><Th>Admissão</Th><Th direita>Comissão</Th><Th direita>Vendas no mês</Th><Th className="w-24" /></tr></thead>
            <tbody>{d.colabs.map((c) => (
              <tr key={c.id} className={`group hover:bg-subtle/50 ${c.ativo ? '' : 'opacity-55'}`}>
                <Td><span className="flex items-center gap-2.5"><Avatar nome={c.nome} /><span><span className="flex items-center gap-2 font-medium text-ink">{c.nome}{!c.ativo && <Selo>Inativo</Selo>}{c.demo && <Selo tom="aviso">Demonstração</Selo>}</span>
                  {c.tem_acesso && <span className="text-[12px] text-ink-3">Acessa o sistema</span>}</span></span></Td>
                <Td>{c.departamento ?? '—'}<span className="block text-[12px] text-ink-3">{c.cargo ?? ''}</span></Td>
                <Td>{c.email ?? '—'}<span className="block text-[12px] text-ink-3">{c.telefone ? telefone(c.telefone) : ''}</span></Td>
                <Td>{data(c.admissao)}</Td>
                <Td direita className="num">{c.comissao_pct ? `${c.comissao_pct}%` : '—'}</Td>
                <Td direita className="num">{moeda(c.vendas_mes)}</Td>
                <Td direita>{podeEditar && <span className="inline-flex items-center gap-1 opacity-60 group-hover:opacity-100">
                  <FormColaborador c={c} {...listas} />
                  <BotaoConfirmar acao={alternarAtivoColaborador} entrada={{ id: c.id }} variante="fantasma" titulo={c.ativo ? 'Desativar colaborador?' : 'Reativar colaborador?'} mensagem={c.ativo ? 'Ele deixa de aparecer nas seleções. Histórico e comissões continuam.' : 'Volta a aparecer nas seleções.'} rotulo={c.ativo ? 'Desativar' : 'Reativar'} />
                </span>}</Td>
              </tr>))}</tbody>
          </Tabela>
        ) : <Vazio icone={<IdCard size={18} />} titulo="Nenhum colaborador" descricao="Cadastre a equipe para atribuir vendas, ordens de serviço, tarefas e comissões." />)}
        {aba === 'comissoes' && (<>
          <div className="border-b border-line px-4 py-2.5"><AbasUrl parametro="status" padrao="pendentes" opcoes={[{ valor: 'pendentes', rotulo: 'Pendentes' }, { valor: 'todas', rotulo: 'Todas' }]} /></div>
          {d.com.length ? <TabelaComissoes linhas={d.com} podePagar={podeEditar && pode(ctx, 'financeiro', 'criar')} hoje={hoje()} />
            : <Vazio titulo="Sem comissões aqui" descricao="Defina o percentual do colaborador e informe o vendedor no pedido. A comissão nasce no faturamento e é estornada se a venda for cancelada." />}
        </>)}
        {aba === 'estrutura' && (
          <div className="grid gap-px bg-line md:grid-cols-2">
            {(['departamentos', 'cargos'] as const).map((t) => (
              <div key={t} className="bg-surface">
                <CartaoTitulo titulo={t === 'cargos' ? 'Cargos' : 'Departamentos'} />
                <ul className="divide-y divide-line border-y border-line">{d[t].map((x) => (
                  <li key={x.id} className="flex items-center justify-between px-4 py-2 text-[13px]"><span>{x.nome} <span className="text-ink-3">· {x.n}</span></span>
                    {podeAdm && <BotaoConfirmar acao={excluirItemRH} entrada={{ tabela: t, id: x.id }} variante="fantasma" titulo={`Remover "${x.nome}"?`} mensagem="Os colaboradores vinculados ficam sem esse campo." rotulo={<Trash2 size={13} />} perigo />}</li>))}
                  {!d[t].length && <li className="px-4 py-3 text-[13px] text-ink-3">Nenhum ainda.</li>}</ul>
                {podeAdm && <NovoItemRH tabela={t} />}
              </div>))}
          </div>
        )}
      </Cartao>
    </>
  )
}
