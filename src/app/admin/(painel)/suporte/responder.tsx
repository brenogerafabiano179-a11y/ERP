'use client'
import { useState } from 'react'
import { AreaTexto, Botao, Selecao } from '@/components/ui/base'
import { useAcao } from '@/components/ui/cliente'
import { responderChamadoAdmin } from '../../acoes'

export function ResponderAdmin({ id, status }: { id: string; status: string }) {
  const [texto, setTexto] = useState('')
  const [st, setSt] = useState(status === 'aberto' ? 'em_atendimento' : status)
  const { executar, pendente } = useAcao(responderChamadoAdmin, { aoConcluir: () => setTexto('') })
  return (
    <div className="grid gap-2 border-t border-line p-4">
      <AreaTexto value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Resposta ao cliente (opcional ao só mudar o status)" />
      <div className="flex items-center justify-end gap-2">
        <Selecao value={st} onChange={(e) => setSt(e.target.value)} className="w-48">{[['aberto', 'Aberto'], ['em_atendimento', 'Em atendimento'], ['resolvido', 'Resolvido'], ['fechado', 'Fechado']].map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao>
        <Botao variante="primario" carregando={pendente} onClick={() => executar({ chamado_id: id, texto, status: st })}>Enviar</Botao>
      </div>
    </div>
  )
}
