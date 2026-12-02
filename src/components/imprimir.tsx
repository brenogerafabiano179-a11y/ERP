'use client'
import { Printer } from 'lucide-react'
import { Botao } from './ui/base'
export function BotaoImprimir() {
  return <Botao variante="primario" onClick={() => window.print()} className="print:hidden"><Printer size={14} /> Imprimir ou salvar PDF</Botao>
}
