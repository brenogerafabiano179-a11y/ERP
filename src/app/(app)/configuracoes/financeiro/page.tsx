import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, CartaoTitulo, Selo, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { data, moeda } from '@/lib/formato'
import { FormCategoria, FormCentro, FormConta } from '../formularios'
import { alternarAtivoEstrutura } from '../acoes'

export const metadata = { title: 'Estrutura financeira' }
const GRUPO: Record<string, string> = { receita_bruta: 'Receita bruta', deducao: 'Deduções', custo: 'Custos', despesa_operacional: 'Despesas operacionais', resultado_financeiro: 'Resultado financeiro', nao_operacional: 'Não operacional' }

export default async function Page() {
  const ctx = await exigirPagina('financeiro', 'administrar')
  const d = await ler(ctx, async (db) => ({
    contas: await db.q<{ id: string; nome: string; tipo: string; saldo_inicial: number; data_saldo: string; ativo: boolean; saldo: number }>(
      `select c.*, c.saldo_inicial + coalesce((select sum(case when l.tipo='receber' then l.valor_pago else -l.valor_pago end) from lancamentos l where l.conta_id = c.id and l.status='pago'),0) saldo
       from contas_financeiras c order by ativo desc, nome`),
    categorias: await db.q<{ id: string; nome: string; tipo: string; grupo_dre: string; sistema: boolean; ativo: boolean }>('select * from categorias_financeiras order by tipo desc, grupo_dre, nome'),
    centros: await db.q<{ id: string; nome: string; ativo: boolean }>('select * from centros_custo order by nome'),
  }))
  const alternar = (tabela: string, id: string, ativo: boolean) => (
    <BotaoConfirmar acao={alternarAtivoEstrutura} entrada={{ tabela, id }} variante="fantasma" titulo={ativo ? 'Desativar' : 'Reativar'} mensagem={ativo ? 'Deixa de aparecer nas seleções; lançamentos antigos continuam.' : 'Volta a aparecer nas seleções.'} rotulo={ativo ? 'Desativar' : 'Reativar'} />
  )
  return (
    <>
      <Cabecalho titulo="Estrutura financeira" descricao="Contas, plano de contas gerencial (que alimenta o DRE) e centros de custo." />
      <Cartao>
        <CartaoTitulo titulo="Contas (caixa e bancos)" descricao="O saldo é o inicial somado às baixas registradas em cada conta." acoes={<FormConta />} />
        <Tabela><thead><tr><Th>Conta</Th><Th>Tipo</Th><Th>Saldo inicial</Th><Th direita>Saldo atual</Th><Th /></tr></thead>
          <tbody>{d.contas.map((c) => (
            <tr key={c.id} className={c.ativo ? '' : 'opacity-50'}><Td className="font-medium text-ink">{c.nome}</Td><Td className="capitalize">{c.tipo}</Td>
              <Td className="num">{moeda(c.saldo_inicial)} em {data(c.data_saldo)}</Td><Td direita className="font-medium text-ink">{moeda(c.saldo)}</Td>
              <Td direita><span className="inline-flex gap-1"><FormConta conta={c} />{alternar('conta', c.id, c.ativo)}</span></Td></tr>
          ))}</tbody></Tabela>
      </Cartao>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Cartao>
          <CartaoTitulo titulo="Plano de contas gerencial" acoes={<FormCategoria />} />
          <Tabela><thead><tr><Th>Categoria</Th><Th>Tipo</Th><Th>Grupo no DRE</Th><Th /></tr></thead>
            <tbody>{d.categorias.map((c) => (
              <tr key={c.id} className={c.ativo ? '' : 'opacity-50'}><Td className="text-ink">{c.nome}{c.sistema && <span className="ml-2"><Selo>Padrão</Selo></span>}</Td>
                <Td><Selo tom={c.tipo === 'receita' ? 'ok' : 'neutro'}>{c.tipo === 'receita' ? 'Receita' : 'Despesa'}</Selo></Td><Td>{GRUPO[c.grupo_dre]}</Td>
                <Td direita>{!c.sistema && alternar('categoria', c.id, c.ativo)}</Td></tr>
            ))}</tbody></Tabela>
        </Cartao>
        <Cartao className="self-start">
          <CartaoTitulo titulo="Centros de custo" acoes={<FormCentro />} />
          <Tabela><tbody>{d.centros.map((c) => (
            <tr key={c.id} className={c.ativo ? '' : 'opacity-50'}><Td className="text-ink">{c.nome}</Td><Td direita>{alternar('centro', c.id, c.ativo)}</Td></tr>
          ))}</tbody></Tabela>
        </Cartao>
      </div>
    </>
  )
}
