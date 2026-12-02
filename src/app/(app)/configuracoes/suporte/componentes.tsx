'use client'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AreaTexto, Botao, Campo, Entrada, Selecao } from '@/components/ui/base'
import { FormularioAcao, Modal } from '@/components/ui/cliente'
import { abrirChamado, responderChamado } from './acoes'

export function NovoChamado() {
  const [aberto, setAberto] = useState(false)
  return (<>
    <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Abrir chamado</Botao>
    {aberto && <Modal aberto aoFechar={() => setAberto(false)} titulo="Abrir chamado" largura="md">
      <FormularioAcao acao={abrirChamado} aoConcluir={() => setAberto(false)} className="grid gap-4">
        {({ pendente, campos }) => (<>
          <Campo rotulo="Assunto" obrigatorio erro={campos.assunto}><Entrada name="assunto" autoFocus /></Campo>
          <Campo rotulo="Prioridade"><Selecao name="prioridade" defaultValue="normal"><option value="baixa">Baixa · dúvida</option><option value="normal">Normal</option><option value="alta">Alta · atrapalha o trabalho</option><option value="urgente">Urgente · sistema parado</option></Selecao></Campo>
          <Campo rotulo="Descreva o que aconteceu" obrigatorio erro={campos.texto} ajuda="Diga a tela, o que fez e o que esperava. Nunca envie senhas."><AreaTexto name="texto" className="min-h-32" /></Campo>
          <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3"><Botao type="button" onClick={() => setAberto(false)}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Enviar</Botao></div>
        </>)}
      </FormularioAcao>
    </Modal>}
  </>)
}

export function Responder({ id }: { id: string }) {
  const [k, setK] = useState(0)
  return (
    <FormularioAcao key={k} acao={responderChamado} extra={{ chamado_id: id }} aoConcluir={() => setK((x) => x + 1)} className="grid gap-2 border-t border-line p-4">
      {({ pendente, campos }) => (<>
        <AreaTexto name="texto" placeholder="Escreva uma resposta…" aria-invalid={!!campos.texto} />
        <div className="flex justify-end"><Botao type="submit" tamanho="sm" variante="primario" carregando={pendente}>Enviar</Botao></div>
      </>)}
    </FormularioAcao>
  )
}
