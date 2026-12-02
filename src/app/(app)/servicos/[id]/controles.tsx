'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Receipt } from 'lucide-react'
import { Botao, Campo, Entrada, Selecao } from '@/components/ui/base'
import { Modal, useAcao } from '@/components/ui/cliente'
import { moeda } from '@/lib/formato'
import { mudarStatusOSAcao, faturarOSAcao } from '../acoes'

const ROTULO: Record<string, string> = { em_andamento: 'Iniciar', aguardando: 'Aguardando (peça/cliente)', concluida: 'Concluir', cancelada: 'Cancelar' }
const FORMAS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência', 'Crediário']
const A_VISTA = ['Pix', 'Dinheiro', 'Cartão de débito']

export function MudarStatus({ id, para, primario }: { id: string; para: string; primario?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [nota, setNota] = useState('')
  const { executar, pendente } = useAcao(mudarStatusOSAcao, { aoConcluir: () => setAberto(false) })
  const rotulo = para === 'em_andamento' && primario === false ? 'Reabrir' : ROTULO[para] ?? para
  return (
    <>
      <Botao variante={para === 'cancelada' ? 'fantasma' : primario ? 'primario' : 'secundario'} onClick={() => setAberto(true)}>{rotulo}</Botao>
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo={rotulo} largura="sm"
          rodape={<><Botao onClick={() => setAberto(false)}>Voltar</Botao><Botao variante={para === 'cancelada' ? 'perigo' : 'primario'} carregando={pendente} disabled={para === 'cancelada' && !nota.trim()} onClick={() => executar({ id, status: para, nota })}>Confirmar</Botao></>}>
          <Campo rotulo={para === 'cancelada' ? 'Motivo do cancelamento' : 'Nota (opcional)'} obrigatorio={para === 'cancelada'}><Entrada value={nota} onChange={(e) => setNota(e.target.value)} autoFocus /></Campo>
        </Modal>
      )}
    </>
  )
}

export function Faturar({ id, total }: { id: string; total: number }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [forma, setForma] = useState('Pix')
  const [parc, setParc] = useState('1')
  const [venc, setVenc] = useState('')
  const { executar, pendente } = useAcao(faturarOSAcao, { aoConcluir: (vid) => { setAberto(false); if (vid) router.push(`/vendas/${vid}`) } })
  const avista = A_VISTA.includes(forma)
  return (
    <>
      <Botao variante="primario" onClick={() => setAberto(true)}><Receipt size={14} /> Faturar</Botao>
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo="Faturar ordem" descricao={`Total ${moeda(total)}. Gera uma venda faturada, baixa as peças do estoque e cria as contas a receber.`} largura="sm"
          rodape={<><Botao onClick={() => setAberto(false)}>Voltar</Botao><Botao variante="primario" carregando={pendente} onClick={() => executar({ id, forma_pagamento: forma, parcelas: avista ? 1 : parc, primeiro_vencimento: venc })}>Faturar</Botao></>}>
          <div className="grid gap-3">
            <Campo rotulo="Forma de pagamento"><Selecao value={forma} onChange={(e) => setForma(e.target.value)}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</Selecao></Campo>
            {avista ? <p className="text-[12px] text-ink-3">Pagamento à vista: o valor entra como recebido hoje no caixa.</p> : (
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Parcelas"><Entrada type="number" min="1" max="24" value={parc} onChange={(e) => setParc(e.target.value)} /></Campo>
                <Campo rotulo="1º vencimento"><Entrada type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></Campo>
              </div>)}
          </div>
        </Modal>
      )}
    </>
  )
}
