import { exigirAdminPagina } from '@/server/admin'
import { sistema } from '@/server/db'
import { Cabecalho } from '@/components/ui/base'
import { MODULOS } from '@/lib/permissoes'
import { FormPlano } from './form'

export const metadata = { title: 'Planos' }

export default async function Page() {
  await exigirAdminPagina('planos')
  const d = await sistema(async (db) => ({
    planos: await db.q<{ id: string; codigo: string; nome: string; preco_mensal: number; limite_usuarios: number | null; limite_filiais: number | null; modulos: string[]; ativo: boolean }>('select id, codigo, nome, preco_mensal, limite_usuarios, limite_filiais, modulos, ativo from planos order by ordem'),
    uso: Object.fromEntries((await db.q<{ plano_id: string; n: number }>(`select plano_id, count(*)::int n from empresas where status <> 'cancelada' group by 1`)).map((x) => [x.plano_id, x.n])),
  }))
  const mods = Object.entries(MODULOS).filter(([, m]) => !m.nucleo).map(([id, m]) => ({ id, nome: m.nome }))
  return (
    <>
      <Cabecalho titulo="Planos" descricao="Mudanças valem para novas assinaturas e para o acesso a módulos imediatamente. Preço de assinaturas existentes não muda sozinho." />
      <div className="grid gap-4 xl:grid-cols-3">{d.planos.map((p) => <FormPlano key={p.id} p={p} modulos={mods} empresas={d.uso[p.id] ?? 0} />)}</div>
    </>
  )
}
