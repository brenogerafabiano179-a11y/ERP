import Link from 'next/link'
import { notFound } from 'next/navigation'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Avatar, Cabecalho, Cartao, CartaoTitulo, Indicador, Selo, SeloStatus, Tabela, Td, Th, Vazio } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, documento, moeda, telefone } from '@/lib/formato'
import { FormPessoa, type PessoaForm } from '../../form-pessoa'
import { alternarAtivoPessoa, excluirPessoa } from '../../acoes'
import { hoje } from '@/server/servicos/financeiro'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const ctx = await exigirPagina('cadastros')
  const voc = ctx.seg.vocabulario
  const d = await ler(ctx, async (db) => {
    const p = await db.um<PessoaForm & { id: string; ativo: boolean; criado_em: string; demo: boolean }>('select * from pessoas where id = $1', [id])
    if (!p) return null
    const vendas = pode(ctx, 'vendas') ? await db.q<{ id: string; numero: number; tipo: string; status: string; data: string; total: number }>(
      'select id, numero, tipo, status, data, total from vendas where pessoa_id = $1 order by data desc, numero desc limit 20', [id]) : []
    const titulos = pode(ctx, 'financeiro') ? await db.q<{ id: string; tipo: string; descricao: string; vencimento: string; valor: number; status: string }>(
      'select id, tipo, descricao, vencimento, valor, status from lancamentos where pessoa_id = $1 and status <> $2 order by vencimento desc limit 20', [id, 'cancelado']) : []
    const os = pode(ctx, 'servicos') ? await db.q<{ id: string; numero: number; objeto: string; status: string; total: number; criado_em: string }>(
      'select id, numero, objeto, status, total, criado_em from ordens_servico where pessoa_id = $1 order by criado_em desc limit 10', [id]) : []
    const resumo = await db.um<{ comprado: number; aberto: number; vencido: number }>(
      `select coalesce((select sum(total) from vendas where pessoa_id = $1 and status = 'faturado'),0) comprado,
              coalesce((select sum(valor) from lancamentos where pessoa_id = $1 and status = 'aberto' and tipo = 'receber'),0) aberto,
              coalesce((select sum(valor) from lancamentos where pessoa_id = $1 and status = 'aberto' and tipo = 'receber' and vencimento < $2),0) vencido`, [id, hoje()])
    return { p, vendas, titulos, os, resumo }
  })
  if (!d) notFound()
  const { p } = d
  const papel = p.cliente ? 'cliente' : 'fornecedor'
  const campos = (ctx.seg.campos.pessoa ?? []).filter((c) => p.campos?.[c.chave])

  return (
    <>
      <Cabecalho voltar={{ href: p.cliente ? '/cadastros/clientes' : '/cadastros/fornecedores', rotulo: p.cliente ? voc.clientes : 'Fornecedores' }}
        titulo={<span className="flex items-center gap-3"><Avatar nome={p.nome!} tamanho={34} />{p.nome}{!p.ativo && <Selo>Inativo</Selo>}</span>}
        descricao={[p.cliente && voc.cliente, p.fornecedor && 'Fornecedor', `desde ${data(p.criado_em)}`].filter(Boolean).join(' · ')}
        acoes={<>
          {pode(ctx, 'vendas', 'criar') && p.cliente && <Link href={`/vendas/novo?tipo=pedido&pessoa=${p.id}`} className="text-[13px] font-medium text-brand hover:underline">Nova venda</Link>}
          {pode(ctx, 'cadastros', 'editar') && <BotaoConfirmar acao={alternarAtivoPessoa} entrada={{ id: p.id }} titulo={p.ativo ? 'Desativar cadastro' : 'Reativar cadastro'}
            mensagem={p.ativo ? 'O cadastro some das listas de seleção, mas o histórico é mantido.' : 'O cadastro volta a aparecer nas listas.'} rotulo={p.ativo ? 'Desativar' : 'Reativar'} />}
          {pode(ctx, 'cadastros', 'excluir') && <BotaoConfirmar acao={excluirPessoa} entrada={{ id: p.id }} titulo="Excluir cadastro" perigo rotuloConfirmar="Excluir"
            mensagem="A exclusão só é permitida se não houver vendas, contas ou ordens ligadas. Caso haja, desative o cadastro." rotulo="Excluir" />}
          {pode(ctx, 'cadastros', 'editar') && <FormPessoa papel={papel} singular={p.cliente ? voc.cliente : 'Fornecedor'} camposSeg={ctx.seg.campos.pessoa ?? []} pessoa={p} />}
        </>} />

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="grid content-start gap-4">
          <Cartao>
            <CartaoTitulo titulo="Dados" />
            <dl className="grid gap-3 px-4 py-3 text-[13px]">
              {[['Documento', documento(p.documento)], ['Telefone', telefone(p.telefone)], ['E-mail', p.email],
                ['Endereço', [p.endereco, p.numero, p.bairro].filter(Boolean).join(', ')], ['Cidade', [p.cidade, p.uf].filter(Boolean).join(' / ')],
                ['Limite de crédito', p.limite_credito ? moeda(p.limite_credito) : null],
                ...campos.map((c) => [c.rotulo, c.tipo === 'data' ? data(p.campos![c.chave]) : p.campos![c.chave]]),
                ['Observações', p.observacoes]].map(([k, v]) => (
                <div key={k as string}><dt className="text-[12px] text-ink-3">{k}</dt><dd className="mt-0.5 text-ink">{v || '—'}</dd></div>
              ))}
            </dl>
          </Cartao>
        </div>
        <div className="grid content-start gap-4">
          {p.cliente && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Indicador rotulo="Total comprado" valor={moeda(d.resumo!.comprado)} />
              <Indicador rotulo="Em aberto" valor={moeda(d.resumo!.aberto)} />
              <Indicador rotulo="Vencido" valor={moeda(d.resumo!.vencido)} tom={d.resumo!.vencido > 0 ? 'erro' : 'ok'} detalhe={d.resumo!.vencido > 0 ? 'Cobrar' : 'Em dia'} />
            </div>
          )}
          {pode(ctx, 'vendas') && p.cliente && (
            <Cartao>
              <CartaoTitulo titulo="Vendas e orçamentos" />
              {d.vendas.length ? (
                <Tabela><thead><tr><Th>Nº</Th><Th>Tipo</Th><Th>Data</Th><Th>Situação</Th><Th direita>Total</Th></tr></thead>
                  <tbody>{d.vendas.map((v) => (
                    <tr key={v.id} className="hover:bg-subtle/50"><Td><Link className="font-medium text-ink hover:underline" href={`/vendas/${v.id}`}>{v.numero}</Link></Td>
                      <Td>{v.tipo === 'orcamento' ? 'Orçamento' : voc.pedido}</Td><Td>{data(v.data)}</Td><Td><SeloStatus status={v.status} /></Td><Td direita>{moeda(v.total)}</Td></tr>
                  ))}</tbody></Tabela>
              ) : <Vazio titulo="Nenhuma venda ainda" />}
            </Cartao>
          )}
          {pode(ctx, 'servicos') && d.os.length > 0 && (
            <Cartao>
              <CartaoTitulo titulo={voc.oss} />
              <Tabela><thead><tr><Th>Nº</Th><Th>{voc.objeto}</Th><Th>Abertura</Th><Th>Situação</Th><Th direita>Total</Th></tr></thead>
                <tbody>{d.os.map((o) => (
                  <tr key={o.id} className="hover:bg-subtle/50"><Td><Link className="font-medium text-ink hover:underline" href={`/servicos/${o.id}`}>{o.numero}</Link></Td>
                    <Td>{o.objeto}</Td><Td>{data(o.criado_em)}</Td><Td><SeloStatus status={o.status} /></Td><Td direita>{moeda(o.total)}</Td></tr>
                ))}</tbody></Tabela>
            </Cartao>
          )}
          {pode(ctx, 'financeiro') && (
            <Cartao>
              <CartaoTitulo titulo="Financeiro" />
              {d.titulos.length ? (
                <Tabela><thead><tr><Th>Descrição</Th><Th>Vencimento</Th><Th>Situação</Th><Th direita>Valor</Th></tr></thead>
                  <tbody>{d.titulos.map((t) => (
                    <tr key={t.id}><Td className="text-ink">{t.descricao}<span className="ml-2 text-[12px] text-ink-4">{t.tipo === 'receber' ? 'a receber' : 'a pagar'}</span></Td>
                      <Td>{data(t.vencimento)}</Td><Td><SeloStatus status={t.status === 'aberto' && t.vencimento < hoje() ? 'vencido' : t.status} /></Td><Td direita>{moeda(t.valor)}</Td></tr>
                  ))}</tbody></Tabela>
              ) : <Vazio titulo="Sem lançamentos" />}
            </Cartao>
          )}
        </div>
      </div>
    </>
  )
}
