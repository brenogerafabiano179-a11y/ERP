import { Users, Factory } from 'lucide-react'
import { exigirPagina, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Selo, Tabela, Td, Th, Vazio, Avatar } from '@/components/ui/base'
import { AbasUrl, BuscaUrl, LinhaLink } from '@/components/ui/cliente'
import { Paginacao, offset, POR_PAGINA } from '@/components/ui/paginacao'
import { documento, moeda, telefone } from '@/lib/formato'
import { FormPessoa } from './form-pessoa'
import type { CampoPersonalizado } from '@/lib/segmentos'

export async function ListaPessoas({ papel, sp }: { papel: 'cliente' | 'fornecedor'; sp: { q?: string; aba?: string; pagina?: string } }) {
  const ctx = await exigirPagina('cadastros')
  const voc = ctx.seg.vocabulario
  const titulo = papel === 'cliente' ? voc.clientes : 'Fornecedores'
  const singular = papel === 'cliente' ? voc.cliente : 'Fornecedor'
  const aba = sp.aba ?? 'ativos'
  const q = (sp.q ?? '').trim()
  const camposSeg: CampoPersonalizado[] = papel === 'cliente' ? (ctx.seg.campos.pessoa ?? []) : []

  const { linhas, total, contagem } = await ler(ctx, async (db) => {
    const where = [`${papel} = true`, aba === 'ativos' ? 'ativo' : aba === 'inativos' ? 'not ativo' : 'true']
    const params: unknown[] = []
    if (q) { params.push(`%${q}%`, q.replace(/\D/g, '') || '§'); where.push(`(nome ilike $1 or fantasia ilike $1 or email ilike $1 or documento like '%' || $2 || '%' or telefone like '%' || $2 || '%')`) }
    const w = where.join(' and ')
    const linhas = await db.q<{ id: string; nome: string; fantasia: string | null; documento: string | null; email: string | null; telefone: string | null; cidade: string | null; uf: string | null; ativo: boolean; aberto: number; demo: boolean }>(
      `select p.id, p.nome, p.fantasia, p.documento, p.email, p.telefone, p.cidade, p.uf, p.ativo, p.demo,
              coalesce((select sum(valor) from lancamentos l where l.pessoa_id = p.id and l.status = 'aberto' and l.tipo = $${params.length + 1}),0) aberto
       from pessoas p where ${w} order by p.nome limit ${POR_PAGINA} offset ${offset(sp.pagina)}`, [...params, papel === 'cliente' ? 'receber' : 'pagar'])
    const total = (await db.um<{ n: number }>(`select count(*)::int n from pessoas where ${w}`, params))!.n
    const contagem = (await db.um<{ a: number; i: number }>(`select count(*) filter (where ativo)::int a, count(*) filter (where not ativo)::int i from pessoas where ${papel}`))!
    return { linhas, total, contagem }
  })
  const podeCriar = pode(ctx, 'cadastros', 'criar')
  const Icone = papel === 'cliente' ? Users : Factory

  return (
    <>
      <Cabecalho titulo={titulo} descricao={papel === 'cliente' ? `Cadastro único de ${voc.clientes.toLowerCase()}, com histórico de vendas e financeiro.` : 'Fornecedores usados em compras e contas a pagar.'}
        acoes={podeCriar && <FormPessoa papel={papel} singular={singular} camposSeg={camposSeg} />} />
      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <AbasUrl padrao="ativos" opcoes={[{ valor: 'ativos', rotulo: 'Ativos', contagem: contagem.a }, { valor: 'inativos', rotulo: 'Inativos', contagem: contagem.i }, { valor: 'todos', rotulo: 'Todos' }]} />
          <BuscaUrl placeholder="Nome, documento, e-mail ou telefone" />
        </div>
        {linhas.length ? (
          <Tabela>
            <thead><tr><Th>Nome</Th><Th>Documento</Th><Th>Contato</Th><Th>Cidade</Th><Th direita>{papel === 'cliente' ? 'A receber' : 'A pagar'}</Th></tr></thead>
            <tbody>
              {linhas.map((p) => (
                <LinhaLink key={p.id} href={`/cadastros/pessoa/${p.id}`}>
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <Avatar nome={p.nome} tamanho={26} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{p.nome}</span>
                        {p.fantasia && <span className="block truncate text-[12px] text-ink-3">{p.fantasia}</span>}
                      </span>
                      {!p.ativo && <Selo>Inativo</Selo>}{p.demo && <Selo tom="aviso">Demonstração</Selo>}
                    </span>
                  </Td>
                  <Td className="num">{documento(p.documento) || '—'}</Td>
                  <Td><span className="block">{telefone(p.telefone) || '—'}</span>{p.email && <span className="block text-[12px] text-ink-3">{p.email}</span>}</Td>
                  <Td>{p.cidade ? `${p.cidade}${p.uf ? ' / ' + p.uf : ''}` : '—'}</Td>
                  <Td direita className={p.aberto > 0 ? 'font-medium text-ink' : ''}>{p.aberto > 0 ? moeda(p.aberto) : '—'}</Td>
                </LinhaLink>
              ))}
            </tbody>
          </Tabela>
        ) : (
          <Vazio icone={<Icone size={18} />} titulo={q ? 'Nada encontrado' : `Nenhum ${singular.toLowerCase()} ainda`}
            descricao={q ? 'Tente outro termo de busca.' : `Cadastre o primeiro ${singular.toLowerCase()} para usar em vendas e no financeiro.`} />
        )}
        <Paginacao total={total} pagina={sp.pagina} base={papel === 'cliente' ? '/cadastros/clientes' : '/cadastros/fornecedores'} params={{ q: sp.q, aba: sp.aba }} />
      </Cartao>
    </>
  )
}
