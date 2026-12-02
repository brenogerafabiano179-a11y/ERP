'use client'
import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { Botao, Campo, Entrada, cx } from '@/components/ui/base'
import { FormularioAcao, Modal } from '@/components/ui/cliente'
import { Combobox } from '@/components/ui/combobox'
import { numero } from '@/lib/formato'
import { movimentarManual } from './acoes'

type P = { id: string; nome: string; estoque_atual: number; unidade: string; custo: number }
const TIPOS = [
  { v: 'entrada', r: 'Entrada', a: 'Mercadoria que chegou fora de uma compra (doação, devolução, saldo inicial).' },
  { v: 'saida', r: 'Saída', a: 'Perda, quebra, vencimento ou uso interno.' },
  { v: 'ajuste', r: 'Ajuste por contagem', a: 'Informe o saldo contado no inventário; o sistema calcula a diferença.' },
] as const

export function NovoMovimento({ produtos, verCusto, inicial }: { produtos: P[]; verCusto: boolean; inicial?: string }) {
  const [aberto, setAberto] = useState(false)
  const [tipo, setTipo] = useState<'entrada' | 'saida' | 'ajuste'>('entrada')
  const [prod, setProd] = useState<string | null>(inicial ?? null)
  const p = produtos.find((x) => x.id === prod)
  return (
    <>
      <Botao variante={inicial ? 'fantasma' : 'primario'} tamanho={inicial ? 'sm' : 'md'} onClick={() => setAberto(true)}><ArrowLeftRight size={14} />{inicial ? 'Movimentar' : 'Movimentar estoque'}</Botao>
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo="Movimentar estoque" largura="md">
          <FormularioAcao acao={movimentarManual} extra={{ tipo, produto_id: prod ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
            {({ pendente, campos }) => (<>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-subtle p-1">
                {TIPOS.map((t) => <button key={t.v} type="button" onClick={() => setTipo(t.v)} className={cx('rounded-md px-2 py-1.5 text-[13px]', tipo === t.v ? 'bg-surface font-medium text-ink shadow-card' : 'text-ink-3 hover:text-ink')}>{t.r}</button>)}
              </div>
              <p className="-mt-2 text-[12px] text-ink-3">{TIPOS.find((t) => t.v === tipo)!.a}</p>
              <Campo rotulo="Produto" obrigatorio erro={campos.produto_id}>
                <Combobox opcoes={produtos.map((x) => ({ valor: x.id, rotulo: x.nome, detalhe: `${numero(x.estoque_atual)} ${x.unidade}` }))} valor={prod} aoMudar={setProd} placeholder="Buscar produto" />
              </Campo>
              {p && <p className="-mt-2 text-[12px] text-ink-3">Saldo atual: <b className="text-ink">{numero(p.estoque_atual)} {p.unidade}</b></p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo={tipo === 'ajuste' ? 'Saldo contado' : 'Quantidade'} obrigatorio erro={campos.quantidade}><Entrada name="quantidade" type="number" step="0.001" min="0" /></Campo>
                {tipo === 'entrada' && verCusto && <Campo rotulo="Custo unitário (R$)" ajuda="Recalcula o custo médio"><Entrada name="custo_unit" type="number" step="0.01" min="0" placeholder={p ? String(p.custo) : ''} /></Campo>}
              </div>
              <Campo rotulo="Motivo / observação" obrigatorio={tipo !== 'entrada'} erro={campos.observacao}><Entrada name="observacao" placeholder={tipo === 'ajuste' ? 'Inventário de dezembro' : tipo === 'saida' ? 'Produto vencido' : 'Saldo inicial'} /></Campo>
              <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3"><Botao type="button" onClick={() => setAberto(false)}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Registrar</Botao></div>
            </>)}
          </FormularioAcao>
        </Modal>
      )}
    </>
  )
}
