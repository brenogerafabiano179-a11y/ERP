import { ListaPessoas } from '../pessoas'
export const metadata = { title: 'Fornecedores' }
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <ListaPessoas papel="fornecedor" sp={await searchParams} />
}
