'use client'
import { Botao, Campo, Cartao, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { salvarPlano } from '../../acoes'

type P = { id: string; codigo: string; nome: string; preco_mensal: number; limite_usuarios: number | null; limite_filiais: number | null; modulos: string[]; ativo: boolean }
export function FormPlano({ p, modulos, empresas }: { p: P; modulos: { id: string; nome: string }[]; empresas: number }) {
  return (
    <Cartao className="p-5">
      <p className="font-semibold text-ink">{p.nome} <span className="text-[12px] font-normal text-ink-3">· {empresas} empresa(s)</span></p>
      <FormularioAcao acao={salvarPlano} extra={{ id: p.id }} className="mt-4 grid gap-3">
        {({ pendente }) => (<>
          <div className="grid grid-cols-3 gap-2">
            <Campo rotulo="Preço/mês"><Entrada name="preco_mensal" type="number" step="0.01" min="0" defaultValue={p.preco_mensal} /></Campo>
            <Campo rotulo="Usuários"><Entrada name="limite_usuarios" type="number" min="1" defaultValue={p.limite_usuarios ?? ''} placeholder="∞" /></Campo>
            <Campo rotulo="Filiais"><Entrada name="limite_filiais" type="number" min="1" defaultValue={p.limite_filiais ?? ''} placeholder="∞" /></Campo>
          </div>
          <fieldset className="grid gap-1.5 text-[13px]"><legend className="mb-1 text-[12px] text-ink-3">Módulos incluídos</legend>
            {modulos.map((m) => <label key={m.id} className="flex items-center gap-2"><input type="checkbox" name="modulos[]" value={m.id} defaultChecked={p.modulos.includes(m.id)} />{m.nome}</label>)}
            {['dashboard', 'config'].filter((m) => p.modulos.includes(m)).map((m) => <input key={m} type="hidden" name="modulos[]" value={m} />)}
          </fieldset>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="ativo" defaultChecked={p.ativo} />Disponível para novas assinaturas</label>
          <Botao type="submit" variante="primario" carregando={pendente}>Salvar plano</Botao>
        </>)}
      </FormularioAcao>
    </Cartao>
  )
}
