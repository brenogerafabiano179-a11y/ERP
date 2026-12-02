import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Selo, Tabela, Td, Th } from '@/components/ui/base'
import { documento } from '@/lib/formato'
import { FormFilial } from '../formularios'

export const metadata = { title: 'Filiais' }

export default async function Page() {
  const ctx = await exigirPagina('config', 'administrar')
  const { filiais, limite } = await ler(ctx, async (db) => ({
    filiais: await db.q<{ id: string; nome: string; documento: string | null; cidade: string | null; uf: string | null; matriz: boolean }>('select * from filiais where ativo order by matriz desc, nome'),
    limite: (await db.um<{ l: number | null }>('select p.limite_filiais l from empresas e left join planos p on p.id = e.plano_id where e.id = app_empresa()'))?.l ?? null,
  }))
  return (
    <>
      <Cabecalho titulo="Filiais" descricao={`${filiais.length}${limite ? ` de ${limite}` : ''} unidades. Vendas e colaboradores podem ser ligados a uma filial.`} acoes={<FormFilial />} />
      <Cartao>
        <Tabela>
          <thead><tr><Th>Unidade</Th><Th>CNPJ</Th><Th>Cidade</Th><Th /></tr></thead>
          <tbody>{filiais.map((f) => (
            <tr key={f.id}><Td className="font-medium text-ink">{f.nome}{f.matriz && <span className="ml-2"><Selo tom="marca">Matriz</Selo></span>}</Td>
              <Td>{documento(f.documento) || '—'}</Td><Td>{[f.cidade, f.uf].filter(Boolean).join(' / ') || '—'}</Td><Td direita><FormFilial filial={f} /></Td></tr>
          ))}</tbody>
        </Tabela>
      </Cartao>
    </>
  )
}
