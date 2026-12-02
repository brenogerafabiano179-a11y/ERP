'use client'
import { Botao, Campo, Entrada } from '@/components/ui/base'
import { FormularioAcao } from '@/components/ui/cliente'
import { salvarConfigGlobal } from '../../acoes'

export function FormConfig({ trial, manutencao, aviso }: { trial: number; manutencao: boolean; aviso: string }) {
  return (
    <FormularioAcao acao={salvarConfigGlobal} className="grid gap-4">
      {({ pendente }) => (<>
        <Campo rotulo="Dias de teste grátis (novas empresas)"><Entrada name="trial_dias" type="number" min="1" max="60" defaultValue={trial} /></Campo>
        <Campo rotulo="Aviso no topo do sistema" ajuda="Aparece para todos os usuários. Deixe vazio para não mostrar."><Entrada name="aviso" defaultValue={aviso} maxLength={300} /></Campo>
        <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" name="manutencao" defaultChecked={manutencao} className="mt-0.5" /><span><b>Modo manutenção</b><span className="block text-ink-3">Todas as empresas ficam só leitura (consultas continuam).</span></span></label>
        <Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao>
      </>)}
    </FormularioAcao>
  )
}
