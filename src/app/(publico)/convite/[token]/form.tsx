'use client'
import Link from 'next/link'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { aceitarConvite } from '../../acoes'

export function FormConvite({ token, existe, logadoComoConvidado }: { token: string; existe: boolean; logadoComoConvidado: boolean }) {
  if (existe && !logadoComoConvidado)
    return <p className="text-[13.5px] text-ink-2">Você já tem conta com este e-mail. <Link href="/entrar" className="font-medium text-brand underline">Entre</Link> e abra este link de novo para aceitar.</p>
  return (
    <FormularioAcao acao={aceitarConvite} extra={{ token }} className="grid gap-4">
      {({ pendente, campos }) => (
        <>
          <Campo rotulo="Seu nome" erro={campos.nome}><Entrada name="nome" className="h-10" autoFocus /></Campo>
          {!existe && <Campo rotulo="Crie uma senha" erro={campos.senha} ajuda="Mínimo de 8 caracteres, com letras e números."><Entrada name="senha" type="password" className="h-10" autoComplete="new-password" /></Campo>}
          {!existe && <p className="text-[12.5px] text-ink-3">Ao aceitar, você concorda com os <a href="/termos" target="_blank" className="text-brand hover:underline">termos de uso</a> e a <a href="/privacidade" target="_blank" className="text-brand hover:underline">política de privacidade</a>.</p>}
          <Botao variante="primario" tamanho="lg" type="submit" carregando={pendente} className="w-full">Aceitar convite</Botao>
        </>
      )}
    </FormularioAcao>
  )
}
