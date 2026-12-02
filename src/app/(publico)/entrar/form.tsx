'use client'
import Link from 'next/link'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { entrar } from '../acoes'

export function FormEntrar() {
  return (
    <FormularioAcao acao={entrar} className="grid gap-4">
      {({ pendente, campos }) => (
        <>
          <Campo rotulo="E-mail" erro={campos.email} htmlFor="email">
            <Entrada id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-10" aria-invalid={!!campos.email} />
          </Campo>
          <Campo rotulo="Senha" erro={campos.senha} htmlFor="senha">
            <Entrada id="senha" name="senha" type="password" autoComplete="current-password" required className="h-10" aria-invalid={!!campos.senha} />
          </Campo>
          <Link href="/recuperar" className="-mt-2 justify-self-end text-[12.5px] text-brand hover:underline">Esqueci minha senha</Link>
          <Botao variante="primario" tamanho="lg" type="submit" carregando={pendente} className="mt-1 w-full">Entrar</Botao>
        </>
      )}
    </FormularioAcao>
  )
}
