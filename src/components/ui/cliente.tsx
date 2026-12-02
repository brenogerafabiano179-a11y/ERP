'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type ReactNode, type FormEvent } from 'react'
import { toast } from 'sonner'
import { X, Search } from 'lucide-react'
import { Botao, cx, Entrada } from './base'

export type Resultado<T = unknown> = { ok: true; dados?: T; msg?: string } | { ok: false; erro: string; campos?: Record<string, string> }
type AcaoServidor<T = unknown> = (entrada: never) => Promise<Resultado<T>>

/** Executa uma server action com feedback (toast) e atualização da tela. */
export function useAcao<T = unknown>(acao: AcaoServidor<T>, opts: { sucesso?: string; aoConcluir?: (d?: T) => void } = {}) {
  const [pendente, iniciar] = useTransition()
  const [campos, setCampos] = useState<Record<string, string>>({})
  const router = useRouter()
  function executar(entrada: unknown) {
    return new Promise<Resultado<T>>((resolve) => {
      iniciar(async () => {
        const r = await (acao as (e: unknown) => Promise<Resultado<T>>)(entrada)
        if (r.ok) {
          setCampos({})
          if (opts.sucesso || r.msg) toast.success(r.msg ?? opts.sucesso)
          opts.aoConcluir?.(r.dados)
          router.refresh()
        } else {
          setCampos(r.campos ?? {})
          toast.error(r.erro)
        }
        resolve(r)
      })
    })
  }
  return { executar, pendente, campos }
}

/** Formulário que envia os campos como objeto para a server action. */
export function FormularioAcao<T = unknown>({ acao, extra, sucesso, aoConcluir, children, className, id }: {
  acao: AcaoServidor<T>; extra?: Record<string, unknown>; sucesso?: string; aoConcluir?: (d?: T) => void
  children: (s: { pendente: boolean; campos: Record<string, string> }) => ReactNode; className?: string; id?: string
}) {
  const { executar, pendente, campos } = useAcao(acao, { sucesso, aoConcluir })
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const obj: Record<string, unknown> = {}
    for (const [k, v] of fd.entries()) {
      if (k.endsWith('[]')) { const kk = k.slice(0, -2); (obj[kk] ??= [] as unknown[]); (obj[kk] as unknown[]).push(v) }
      else obj[k] = v
    }
    // checkboxes desmarcados não aparecem no FormData
    e.currentTarget.querySelectorAll<HTMLInputElement>('input[type=checkbox][name]').forEach((c) => { if (!c.name.endsWith('[]')) obj[c.name] = c.checked })
    executar({ ...obj, ...extra })
  }
  return <form id={id} onSubmit={enviar} className={className} noValidate>{children({ pendente, campos })}</form>
}

/** Janela modal acessível baseada em <dialog>. */
export function Modal({ aberto, aoFechar, titulo, descricao, children, rodape, largura = 'md' }: {
  aberto: boolean; aoFechar: () => void; titulo: ReactNode; descricao?: ReactNode; children: ReactNode; rodape?: ReactNode; largura?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[largura]
  return (
    <dialog ref={ref} onClose={aoFechar} onClick={(e) => { if (e.target === ref.current) aoFechar() }}
      className={cx('m-auto w-[calc(100%-24px)] rounded-xl border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-transparent open:animate-in', w)}>
      {aberto && (
        <div className="flex max-h-[88vh] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold">{titulo}</h2>
              {descricao && <p className="mt-0.5 text-[13px] text-ink-3">{descricao}</p>}
            </div>
            <button onClick={aoFechar} className="rounded-md p-1 text-ink-3 hover:bg-subtle hover:text-ink" aria-label="Fechar"><X size={16} /></button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {rodape && <div className="flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">{rodape}</div>}
        </div>
      )}
    </dialog>
  )
}

/** Botão que pede confirmação antes de executar uma ação destrutiva/irreversível. */
export function BotaoConfirmar<T>({ acao, entrada, titulo, mensagem, rotulo, rotuloConfirmar, perigo, tamanho = 'sm', variante = 'secundario', pedirMotivo, sucesso }: {
  acao: AcaoServidor<T>; entrada: Record<string, unknown>; titulo: string; mensagem: ReactNode; rotulo: ReactNode; rotuloConfirmar?: string
  perigo?: boolean; tamanho?: 'sm' | 'md'; variante?: 'primario' | 'secundario' | 'fantasma' | 'perigo'; pedirMotivo?: boolean; sucesso?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const { executar, pendente } = useAcao(acao, { sucesso, aoConcluir: () => setAberto(false) })
  return (
    <>
      <Botao tamanho={tamanho} variante={variante} onClick={() => setAberto(true)}>{rotulo}</Botao>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo={titulo} largura="sm"
        rodape={<>
          <Botao onClick={() => setAberto(false)}>Voltar</Botao>
          <Botao variante={perigo ? 'perigo' : 'primario'} carregando={pendente} disabled={pedirMotivo && !motivo.trim()}
            onClick={() => executar({ ...entrada, motivo })}>{rotuloConfirmar ?? 'Confirmar'}</Botao>
        </>}>
        <div className="text-[13.5px] text-ink-2">{mensagem}</div>
        {pedirMotivo && (
          <div className="mt-3">
            <label className="mb-1.5 block text-[12.5px] font-medium text-ink-2">Motivo *</label>
            <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus placeholder="Ex.: cliente desistiu da compra" />
          </div>
        )}
      </Modal>
    </>
  )
}

/** Campo de busca que atualiza ?q= na URL (filtragem no servidor). */
export function BuscaUrl({ placeholder = 'Buscar…', parametro = 'q' }: { placeholder?: string; parametro?: string }) {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams()
  const [v, setV] = useState(sp.get(parametro) ?? '')
  const [, iniciar] = useTransition()
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams(sp.toString())
      if (v) p.set(parametro, v); else p.delete(parametro)
      p.delete('pagina')
      if (p.toString() !== sp.toString()) iniciar(() => router.replace(`${path}?${p.toString()}`, { scroll: false }))
    }, 280)
    return () => clearTimeout(t)
  }, [v]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative w-full max-w-xs">
      <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-4" />
      <Entrada value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="pl-8" aria-label={placeholder} />
    </div>
  )
}

/** Filtro em abas via URL. */
export function AbasUrl({ opcoes, parametro = 'aba', padrao }: { opcoes: { valor: string; rotulo: string; contagem?: number }[]; parametro?: string; padrao: string }) {
  const router = useRouter(); const path = usePathname(); const sp = useSearchParams()
  const atual = sp.get(parametro) ?? padrao
  return (
    <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-subtle p-0.5" role="tablist">
      {opcoes.map((o) => (
        <button key={o.valor} role="tab" aria-selected={atual === o.valor}
          onClick={() => { const p = new URLSearchParams(sp.toString()); p.set(parametro, o.valor); p.delete('pagina'); router.replace(`${path}?${p}`, { scroll: false }) }}
          className={cx('whitespace-nowrap rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors',
            atual === o.valor ? 'bg-surface text-ink shadow-card ring-1 ring-line' : 'text-ink-3 hover:text-ink')}>
          {o.rotulo}{o.contagem != null && <span className="ml-1.5 num text-ink-4">{o.contagem}</span>}
        </button>
      ))}
    </div>
  )
}

/** Linha de tabela clicável que navega. */
export function LinhaLink({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter()
  return (
    <tr onClick={() => router.push(href)} onKeyDown={(e) => { if (e.key === 'Enter') router.push(href) }} tabIndex={0}
      className="cursor-pointer transition-colors hover:bg-subtle/60 focus:bg-subtle/60 focus:outline-none">{children}</tr>
  )
}
