'use client'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { confirmarRedefinicao } from '../../acoes'

export function FormRedefinir({ token }: { token: string }) {
  return (
    <FormularioAcao acao={confirmarRedefinicao} extra={{ token }} className="grid gap-4">
      {({ pendente, campos }) => (<>
        <Campo rotulo="Nova senha" erro={campos.senha} htmlFor="senha" ajuda="Mínimo de 8 caracteres, com letras e números"><Entrada id="senha" name="senha" type="password" autoComplete="new-password" required autoFocus className="h-10" /></Campo>
        <Campo rotulo="Repita a nova senha" erro={campos.confirmacao} htmlFor="confirmacao"><Entrada id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required className="h-10" /></Campo>
        <Botao variante="primario" tamanho="lg" type="submit" carregando={pendente} className="w-full">Salvar e entrar</Botao>
      </>)}
    </FormularioAcao>
  )
}
