'use client'
import { useMemo, useState } from 'react'
import { Check, Building2, Layers, Boxes, Rocket } from 'lucide-react'
import { Botao, Campo, Cartao, Entrada, Selecao, cx } from '@/components/ui/base'
import { useAcao } from '@/components/ui/cliente'
import { concluirOnboarding } from '../acoes'

type Seg = { id: string; nome: string; descricao: string; grupo: string; modulos: string[] }
type Mod = { id: string; nome: string; descricao: string; nucleo: boolean }

const PASSOS = [
  { t: 'Empresa', i: Building2 }, { t: 'Segmento', i: Layers }, { t: 'Módulos', i: Boxes }, { t: 'Concluir', i: Rocket },
]

export function Assistente({ nome, segmentos, modulos }: { nome: string; segmentos: Seg[]; modulos: Mod[] }) {
  const [passo, setPasso] = useState(0)
  const [demo, setDemo] = useState(false)
  const [emp, setEmp] = useState({ razao_social: '', fantasia: '', documento: '', telefone: '', cidade: '', uf: '', regime: 'Simples Nacional', colaboradores: '1 a 5' })
  const [seg, setSeg] = useState<string>('')
  const [mods, setMods] = useState<string[]>([])
  const { executar, pendente, campos } = useAcao(concluirOnboarding)
  const grupos = useMemo(() => Array.from(new Set(segmentos.map((s) => s.grupo))), [segmentos])
  const segAtual = segmentos.find((s) => s.id === seg)

  function escolherSeg(id: string) {
    setSeg(id)
    setMods(segmentos.find((s) => s.id === id)!.modulos.filter((m) => m !== 'config' && m !== 'dashboard'))
  }
  const podeAvancar = passo === 0 ? emp.razao_social.trim().length >= 2 : passo === 1 ? !!seg : passo === 2 ? mods.length > 0 : true
  const opcionais = modulos.filter((m) => !['dashboard', 'config'].includes(m.id))

  return (
    <div className="animate-in">
      <p className="text-[13px] font-medium text-brand">Olá, {nome}</p>
      <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.02em]">Vamos configurar sua empresa</h1>
      <p className="mt-1 text-[13.5px] text-ink-3">Leva cerca de 2 minutos. Tudo pode ser alterado depois em Configurações.</p>

      <ol className="mt-7 flex items-center gap-2">
        {PASSOS.map((p, i) => (
          <li key={p.t} className="flex flex-1 items-center gap-2">
            <span className={cx('grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold ring-1 transition-colors',
              i < passo ? 'bg-brand text-white ring-brand' : i === passo ? 'bg-brand-50 text-brand ring-brand/40' : 'bg-surface text-ink-4 ring-line')}>
              {i < passo ? <Check size={14} /> : i + 1}
            </span>
            <span className={cx('hidden text-[12.5px] font-medium sm:block', i === passo ? 'text-ink' : 'text-ink-3')}>{p.t}</span>
            {i < PASSOS.length - 1 && <span className={cx('h-px flex-1', i < passo ? 'bg-brand' : 'bg-line')} />}
          </li>
        ))}
      </ol>

      <Cartao className="mt-6 p-6">
        {passo === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Razão social ou nome da empresa" obrigatorio erro={campos.razao_social} className="sm:col-span-2">
              <Entrada value={emp.razao_social} onChange={(e) => setEmp({ ...emp, razao_social: e.target.value })} autoFocus />
            </Campo>
            <Campo rotulo="Nome fantasia"><Entrada value={emp.fantasia} onChange={(e) => setEmp({ ...emp, fantasia: e.target.value })} /></Campo>
            <Campo rotulo="CNPJ ou CPF" erro={campos.documento} ajuda="Validamos os dígitos verificadores.">
              <Entrada value={emp.documento} inputMode="numeric" onChange={(e) => setEmp({ ...emp, documento: e.target.value })} />
            </Campo>
            <Campo rotulo="Telefone"><Entrada value={emp.telefone} inputMode="tel" onChange={(e) => setEmp({ ...emp, telefone: e.target.value })} /></Campo>
            <div className="grid grid-cols-[1fr_80px] gap-3">
              <Campo rotulo="Cidade"><Entrada value={emp.cidade} onChange={(e) => setEmp({ ...emp, cidade: e.target.value })} /></Campo>
              <Campo rotulo="UF"><Entrada value={emp.uf} maxLength={2} onChange={(e) => setEmp({ ...emp, uf: e.target.value.toUpperCase() })} /></Campo>
            </div>
            <Campo rotulo="Regime tributário">
              <Selecao value={emp.regime} onChange={(e) => setEmp({ ...emp, regime: e.target.value })}>
                {['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real'].map((r) => <option key={r}>{r}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Tamanho da equipe">
              <Selecao value={emp.colaboradores} onChange={(e) => setEmp({ ...emp, colaboradores: e.target.value })}>
                {['Só eu', '1 a 5', '6 a 20', '21 a 50', 'Mais de 50'].map((r) => <option key={r}>{r}</option>)}
              </Selecao>
            </Campo>
          </div>
        )}

        {passo === 1 && (
          <div className="grid gap-6">
            <p className="text-[13.5px] text-ink-2">Qual é o tipo do seu negócio? Isso define módulos, vocabulário e campos iniciais.</p>
            {grupos.map((g) => (
              <div key={g}>
                <p className="mb-2 text-[11.5px] font-medium uppercase tracking-[0.05em] text-ink-4">{g}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {segmentos.filter((s) => s.grupo === g).map((s) => (
                    <button key={s.id} onClick={() => escolherSeg(s.id)}
                      className={cx('rounded-lg border p-3.5 text-left transition-all', seg === s.id ? 'border-brand bg-brand-50 ring-[3px] ring-brand/15' : 'border-line bg-surface hover:border-line-strong hover:bg-subtle/50')}>
                      <p className="text-[13.5px] font-medium text-ink">{s.nome}</p>
                      <p className="mt-0.5 text-[12.5px] text-ink-3">{s.descricao}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {passo === 2 && (
          <div>
            <p className="text-[13.5px] text-ink-2">Recomendamos estes módulos para <b>{segAtual?.nome}</b>. Ligue ou desligue o que fizer sentido.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {opcionais.map((m) => {
                const on = mods.includes(m.id)
                const rec = segAtual?.modulos.includes(m.id)
                return (
                  <label key={m.id} className={cx('flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors', on ? 'border-brand/50 bg-brand-50/60' : 'border-line hover:bg-subtle/50')}>
                    <input type="checkbox" checked={on} onChange={() => setMods(on ? mods.filter((x) => x !== m.id) : [...mods, m.id])} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
                    <span>
                      <span className="flex items-center gap-2 text-[13.5px] font-medium">{m.nome}{rec && <span className="rounded bg-brand/10 px-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-brand">recomendado</span>}</span>
                      <span className="mt-0.5 block text-[12.5px] text-ink-3">{m.descricao}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        )}

        {passo === 3 && (
          <div className="grid gap-3 text-[13.5px]">
            <p className="text-ink-2">Confira e conclua. Sua empresa começa no <b>teste grátis de 7 dias</b> do plano Profissional.</p>
            <dl className="mt-2 grid grid-cols-[160px_1fr] gap-y-2 rounded-lg border border-line bg-subtle/50 p-4">
              <dt className="text-ink-3">Empresa</dt><dd className="font-medium">{emp.fantasia || emp.razao_social}</dd>
              <dt className="text-ink-3">Segmento</dt><dd>{segAtual?.nome}</dd>
              <dt className="text-ink-3">Módulos</dt><dd>{mods.map((m) => modulos.find((x) => x.id === m)?.nome).join(', ')}</dd>
              <dt className="text-ink-3">Criado automaticamente</dt><dd>Plano de contas gerencial, caixa e conta bancária, funil de vendas do segmento, perfis de acesso e filial matriz.</dd>
            </dl>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 hover:bg-subtle/50">
              <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span><span className="font-medium text-ink">Começar com dados de exemplo</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-3">Clientes, produtos, vendas e contas fictícios do seu segmento, com o selo "Demonstração", para explorar o sistema. Você remove tudo com um clique em Configurações › Privacidade.</span></span>
            </label>
            {Object.keys(campos).length > 0 && <p className="text-bad">{Object.values(campos)[0]}</p>}
          </div>
        )}
      </Cartao>

      <div className="mt-5 flex justify-between">
        <Botao onClick={() => setPasso(passo - 1)} disabled={passo === 0}>Voltar</Botao>
        {passo < 3
          ? <Botao variante="primario" onClick={() => setPasso(passo + 1)} disabled={!podeAvancar}>Continuar</Botao>
          : <Botao variante="primario" carregando={pendente} onClick={() => executar({ ...emp, segmento: seg, modulos: mods, demo })}>Concluir e abrir o sistema</Botao>}
      </div>
    </div>
  )
}
