'use client'
import { useState } from 'react'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { BotaoConfirmar, FormularioAcao } from '@/components/ui/cliente'
import { alterarMinhaSenha, encerrarOutrasSessoes, salvarMeuNome } from '../../(publico)/acoes'

export function FormNome({ nome }: { nome: string }) {
  return (
    <FormularioAcao acao={salvarMeuNome} className="flex flex-wrap items-end gap-3">
      {({ pendente, campos }) => (<>
        <Campo rotulo="Nome" erro={campos.nome} className="min-w-64 flex-1"><Entrada name="nome" defaultValue={nome} /></Campo>
        <Botao type="submit" carregando={pendente}>Salvar</Botao>
      </>)}
    </FormularioAcao>
  )
}

export function FormSenha() {
  const [k, setK] = useState(0)
  return (
    <FormularioAcao key={k} acao={alterarMinhaSenha} aoConcluir={() => setK((x) => x + 1)} className="grid gap-3 sm:grid-cols-3">
      {({ pendente, campos }) => (<>
        <Campo rotulo="Senha atual" erro={campos.atual}><Entrada name="atual" type="password" autoComplete="current-password" /></Campo>
        <Campo rotulo="Nova senha" erro={campos.senha} ajuda="8+ caracteres, letras e números"><Entrada name="senha" type="password" autoComplete="new-password" /></Campo>
        <Campo rotulo="Repita a nova senha" erro={campos.confirmacao}><Entrada name="confirmacao" type="password" autoComplete="new-password" /></Campo>
        <div className="sm:col-span-3"><Botao type="submit" variante="primario" carregando={pendente}>Alterar senha</Botao></div>
      </>)}
    </FormularioAcao>
  )
}

export function BotaoEncerrar() {
  return <BotaoConfirmar acao={encerrarOutrasSessoes} entrada={{}} titulo="Encerrar as outras sessões?" mensagem="Os outros dispositivos precisarão entrar de novo." rotulo="Encerrar as outras" tamanho="sm" />
}
