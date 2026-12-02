'use client'
import { useState } from 'react'
import { MailCheck } from 'lucide-react'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { pedirRedefinicao } from '../acoes'

export function FormRecuperar() {
  const [enviado, setEnviado] = useState<string | null>(null)
  if (enviado) return (
    <div className="grid gap-3 rounded-lg border border-line bg-subtle p-4 text-[13.5px] text-ink-2">
      <MailCheck size={20} className="text-brand" />
      <p>{enviado}</p>
      <p className="text-[12.5px] text-ink-3">Não chegou? Confira o spam ou peça de novo em alguns minutos.</p>
    </div>
  )
  return (
    <FormularioAcao acao={pedirRedefinicao} aoConcluir={() => setEnviado('Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. Ele vale por 1 hora.')} className="grid gap-4">
      {({ pendente, campos }) => (<>
        <Campo rotulo="E-mail" erro={campos.email} htmlFor="email"><Entrada id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-10" /></Campo>
        <Botao variante="primario" tamanho="lg" type="submit" carregando={pendente} className="w-full">Enviar link</Botao>
      </>)}
    </FormularioAcao>
  )
}
