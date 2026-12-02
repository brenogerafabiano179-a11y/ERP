import { ListaPessoas } from '../pessoas'
export const metadata = { title: 'Clientes' }
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <ListaPessoas papel="cliente" sp={await searchParams} />
}
