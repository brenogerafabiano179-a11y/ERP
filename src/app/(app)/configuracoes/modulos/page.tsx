import { exigirPagina } from '@/server/auth'
import { Cabecalho, Cartao } from '@/components/ui/base'
import { MODULOS } from '@/lib/permissoes'
import { SEGMENTOS } from '@/lib/segmentos'
import { FormModulos } from '../formularios'

export const metadata = { title: 'Segmento e módulos' }

export default async function Page() {
  const ctx = await exigirPagina('config', 'administrar')
  return (
    <>
      <Cabecalho titulo="Segmento e módulos" descricao="O núcleo (painel, cadastros, vendas, financeiro, relatórios e configurações) é sempre o mesmo. Os demais módulos você liga conforme a operação." />
      <Cartao>
        <FormModulos segAtual={ctx.empresa.segmento} segmentos={SEGMENTOS.map((s) => ({ id: s.id, nome: s.nome, modulos: s.modulos }))}
          modulos={Object.entries(MODULOS).filter(([id]) => !['dashboard', 'config'].includes(id)).map(([id, m]) => ({ id, nome: m.nome, descricao: m.descricao }))}
          ativos={ctx.empresa.modulos} doPlano={ctx.empresa.plano_modulos} />
      </Cartao>
    </>
  )
}
