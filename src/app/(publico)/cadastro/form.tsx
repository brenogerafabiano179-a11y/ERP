'use client'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { cadastrar } from '../acoes'

export function FormCadastro() {
  return (
    <FormularioAcao acao={cadastrar} className="grid gap-4">
      {({ pendente, campos }) => (
        <>
          <Campo rotulo="Seu nome" erro={campos.nome} htmlFor="nome">
            <Entrada id="nome" name="nome" autoComplete="name" className="h-10" autoFocus aria-invalid={!!campos.nome} />
          </Campo>
          <Campo rotulo="E-mail de trabalho" erro={campos.email} htmlFor="email">
            <Entrada id="email" name="email" type="email" autoComplete="email" className="h-10" aria-invalid={!!campos.email} />
          </Campo>
          <Campo rotulo="Senha" erro={campos.senha} ajuda="Mínimo de 8 caracteres, com letras e números." htmlFor="senha">
            <Entrada id="senha" name="senha" type="password" autoComplete="new-password" className="h-10" aria-invalid={!!campos.senha} />
          </Campo>
          <label className="flex items-start gap-2.5 text-[12.5px] text-ink-3">
            <input type="checkbox" name="aceite" className="mt-0.5 size-4 accent-[var(--color-brand)]" />
            <span>Li e aceito os <a href="/termos" target="_blank" className="font-medium text-brand hover:underline">termos de uso</a> e a <a href="/privacidade" target="_blank" className="font-medium text-brand hover:underline">política de privacidade</a>.</span>
          </label>
          {campos.aceite && <p className="-mt-2 text-[12px] text-bad">{campos.aceite}</p>}
          <Botao variante="primario" tamanho="lg" type="submit" carregando={pendente} className="w-full">Criar conta e configurar empresa</Botao>
        </>
      )}
    </FormularioAcao>
  )
}
