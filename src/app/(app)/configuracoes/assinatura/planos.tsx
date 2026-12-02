'use client'
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Botao, Selo, cx } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { moeda } from '@/lib/formato'
import { escolherPlano } from './acoes'

type Plano = { id: string; nome: string; preco_mensal: number; limite_usuarios: number | null; limite_filiais: number | null; modulos: string[] }
export function Planos({ planos, atualId, cicloAtual, nomes, podeTrocar, cancelada }: { planos: Plano[]; atualId: string | null; cicloAtual: string; nomes: Record<string, string>; podeTrocar: boolean; cancelada: boolean }) {
  const [ciclo, setCiclo] = useState<'mensal' | 'anual'>(cicloAtual === 'anual' ? 'anual' : 'mensal')
  return (
    <div>
      <div className="mb-3 inline-flex rounded-lg bg-subtle p-1 text-[13px]">
        {(['mensal', 'anual'] as const).map((c) => <button key={c} onClick={() => setCiclo(c)} className={cx('rounded-md px-3 py-1', ciclo === c ? 'bg-surface font-medium text-ink shadow-card' : 'text-ink-3')}>{c === 'mensal' ? 'Mensal' : 'Anual (2 meses grátis)'}</button>)}
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {planos.map((p) => {
          const atual = p.id === atualId && ciclo === cicloAtual && !cancelada
          const valor = ciclo === 'anual' ? p.preco_mensal * 10 : p.preco_mensal
          return (
            <div key={p.id} className={cx('flex flex-col rounded-xl border bg-surface p-5', atual ? 'border-brand ring-1 ring-brand' : 'border-line')}>
              <div className="flex items-center justify-between"><p className="font-semibold text-ink">{p.nome}</p>{atual && <Selo tom="marca">Plano atual</Selo>}</div>
              <p className="mt-2"><span className="num text-[24px] font-semibold tracking-tight text-ink">{moeda(valor)}</span><span className="text-[13px] text-ink-3">/{ciclo === 'anual' ? 'ano' : 'mês'}</span></p>
              <p className="text-[12px] text-ink-3">{p.limite_usuarios ? `Até ${p.limite_usuarios} usuários` : 'Usuários ilimitados'} · {p.limite_filiais ? `${p.limite_filiais} filial(is)` : 'filiais ilimitadas'}</p>
              <ul className="mt-4 grid flex-1 content-start gap-1.5 text-[13px] text-ink-2">{p.modulos.filter((m) => nomes[m]).map((m) => <li key={m} className="flex items-center gap-2"><Check size={13} className="text-brand" />{nomes[m]}</li>)}</ul>
              <div className="mt-5">
                {atual ? <Botao className="w-full" disabled>Plano atual</Botao> : podeTrocar
                  ? <BotaoConfirmar acao={escolherPlano} entrada={{ plano_id: p.id, ciclo }} titulo={`Mudar para ${p.nome} (${ciclo})?`} tamanho="md" variante="primario"
                      mensagem={`Valor: ${moeda(valor)}/${ciclo === 'anual' ? 'ano' : 'mês'}. Módulos que não fazem parte do plano serão desligados (os dados continuam salvos). Uma fatura é gerada.`} rotulo="Escolher este plano" rotuloConfirmar="Confirmar" />
                  : <p className="text-[12px] text-ink-3">Só administradores trocam o plano.</p>}
              </div>
            </div>)
        })}
      </div>
    </div>
  )
}
