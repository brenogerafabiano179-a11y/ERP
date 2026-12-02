import { ShieldOff } from 'lucide-react'
import { BotaoLink, Cartao, Vazio } from '@/components/ui/base'
import { MODULOS, type Modulo } from '@/lib/permissoes'

export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams
  const nome = m && m in MODULOS ? MODULOS[m as Modulo].nome : 'este módulo'
  return (
    <Cartao className="mx-auto mt-10 max-w-lg">
      <Vazio icone={<ShieldOff size={18} />} titulo={`Sem acesso a ${nome}`}
        descricao="O módulo está desligado para a sua empresa, não faz parte do plano contratado ou o seu perfil não tem permissão. Fale com o administrador."
        acao={<BotaoLink href="/inicio">Voltar ao painel</BotaoLink>} />
    </Cartao>
  )
}
