import clsx from 'clsx'
import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

export const cx = clsx

// --------------------------------------------------------------- Botão
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo' | 'link'
const VAR: Record<Variante, string> = {
  primario: 'bg-brand text-white hover:bg-brand-600 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] border border-brand-600',
  secundario: 'bg-surface text-ink-2 border border-line-strong hover:bg-subtle hover:text-ink shadow-card',
  fantasma: 'text-ink-2 hover:bg-subtle hover:text-ink border border-transparent',
  perigo: 'bg-bad text-white hover:brightness-95 border border-bad',
  link: 'text-brand hover:underline px-0 h-auto border-0',
}
const TAM = { sm: 'h-7 px-2.5 text-[13px] gap-1.5', md: 'h-8 px-3 text-[13px] gap-2', lg: 'h-10 px-4 text-sm gap-2' }

export function botaoClasses(v: Variante = 'secundario', t: keyof typeof TAM = 'md', extra?: string) {
  return cx('inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-[background,color,box-shadow,filter] duration-150 disabled:opacity-50 disabled:pointer-events-none select-none', VAR[v], v !== 'link' && TAM[t], extra)
}

export function Botao({ variante = 'secundario', tamanho = 'md', className, carregando, children, ...p }:
  ComponentProps<'button'> & { variante?: Variante; tamanho?: keyof typeof TAM; carregando?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || carregando} className={botaoClasses(variante, tamanho, className)}>
      {carregando && <span className="size-3.5 rounded-full border-2 border-current border-r-transparent animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function BotaoLink({ href, variante = 'secundario', tamanho = 'md', className, children }:
  { href: string; variante?: Variante; tamanho?: keyof typeof TAM; className?: string; children: ReactNode }) {
  return <Link href={href} className={botaoClasses(variante, tamanho, className)}>{children}</Link>
}

// --------------------------------------------------------------- Campos
const campoBase = 'w-full rounded-md border border-line-strong bg-surface px-2.5 text-[13.5px] text-ink placeholder:text-ink-4 shadow-card transition-[border,box-shadow] focus:border-brand focus:outline-none focus:ring-[3px] focus:ring-brand/15 disabled:bg-subtle disabled:text-ink-3 aria-[invalid=true]:border-bad aria-[invalid=true]:ring-bad/15'

export function Entrada({ className, ...p }: ComponentProps<'input'>) {
  return <input {...p} className={cx(campoBase, 'h-8', className)} />
}
export function Selecao({ className, children, ...p }: ComponentProps<'select'>) {
  return (
    <select {...p} className={cx(campoBase, 'h-8 pr-8 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27 fill=%27%23667085%27%3E%3Cpath d=%27M4.4 6.2a.75.75 0 0 1 1.06.04L8 9.03l2.54-2.79a.75.75 0 1 1 1.1 1.02l-3.08 3.38a.75.75 0 0 1-1.1 0L4.36 7.26a.75.75 0 0 1 .04-1.06z%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_8px_center] bg-no-repeat', className)}>
      {children}
    </select>
  )
}
export function AreaTexto({ className, ...p }: ComponentProps<'textarea'>) {
  return <textarea {...p} className={cx(campoBase, 'py-2 min-h-20 resize-y', className)} />
}

export function Campo({ rotulo, erro, ajuda, obrigatorio, children, className, htmlFor }:
  { rotulo: string; erro?: string; ajuda?: string; obrigatorio?: boolean; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5 min-w-0', className)}>
      <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-ink-2">
        {rotulo}{obrigatorio && <span className="text-bad"> *</span>}
      </label>
      {children}
      {erro ? <p className="text-[12px] text-bad">{erro}</p> : ajuda ? <p className="text-[12px] text-ink-3">{ajuda}</p> : null}
    </div>
  )
}

// --------------------------------------------------------------- Superfícies
export function Cartao({ className, children, ...p }: ComponentProps<'div'>) {
  return <div {...p} className={cx('rounded-lg border border-line bg-surface shadow-card', className)}>{children}</div>
}
export function CartaoTitulo({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-[13.5px] font-semibold text-ink">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-[12.5px] text-ink-3">{descricao}</p>}
      </div>
      {acoes && <div className="flex shrink-0 items-center gap-2">{acoes}</div>}
    </div>
  )
}

export function Cabecalho({ titulo, descricao, acoes, voltar, extra }:
  { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode; voltar?: { href: string; rotulo: string }; extra?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {voltar && <Link href={voltar.href} className="mb-1.5 inline-flex items-center gap-1 text-[12.5px] text-ink-3 hover:text-ink">← {voltar.rotulo}</Link>}
        <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-ink">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-[70ch] text-[13px] text-ink-3">{descricao}</p>}
        {extra}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </header>
  )
}

// --------------------------------------------------------------- Selos
type Tom = 'neutro' | 'ok' | 'aviso' | 'erro' | 'info' | 'marca'
const TOM: Record<Tom, string> = {
  neutro: 'bg-subtle text-ink-2 ring-line', ok: 'bg-ok-bg text-ok ring-ok/20', aviso: 'bg-warn-bg text-warn ring-warn/20',
  erro: 'bg-bad-bg text-bad ring-bad/20', info: 'bg-info-bg text-info ring-info/20', marca: 'bg-brand-50 text-brand ring-brand/20',
}
export function Selo({ tom = 'neutro', children, ponto }: { tom?: Tom; children: ReactNode; ponto?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset', TOM[tom])}>
      {ponto && <span className="size-1.5 rounded-full bg-current" />}{children}
    </span>
  )
}

export const SELO_STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: 'Rascunho', tom: 'neutro' }, enviado: { rotulo: 'Enviado', tom: 'info' }, aprovado: { rotulo: 'Aprovado', tom: 'marca' },
  recusado: { rotulo: 'Recusado', tom: 'erro' }, faturado: { rotulo: 'Faturado', tom: 'ok' }, cancelado: { rotulo: 'Cancelado', tom: 'erro' },
  aberto: { rotulo: 'Em aberto', tom: 'info' }, pago: { rotulo: 'Pago', tom: 'ok' }, vencido: { rotulo: 'Vencido', tom: 'erro' },
  recebido: { rotulo: 'Recebido', tom: 'ok' }, aberta: { rotulo: 'Aberta', tom: 'info' }, em_andamento: { rotulo: 'Em andamento', tom: 'marca' },
  aguardando: { rotulo: 'Aguardando', tom: 'aviso' }, concluida: { rotulo: 'Concluída', tom: 'ok' }, faturada: { rotulo: 'Faturada', tom: 'ok' },
  cancelada: { rotulo: 'Cancelada', tom: 'erro' }, a_fazer: { rotulo: 'A fazer', tom: 'neutro' }, fazendo: { rotulo: 'Fazendo', tom: 'marca' },
  revisao: { rotulo: 'Revisão', tom: 'aviso' }, feito: { rotulo: 'Feito', tom: 'ok' }, pendente: { rotulo: 'Pendente', tom: 'aviso' },
  paga: { rotulo: 'Paga', tom: 'ok' }, estornada: { rotulo: 'Estornada', tom: 'erro' }, trial: { rotulo: 'Teste grátis', tom: 'info' },
  ativa: { rotulo: 'Ativa', tom: 'ok' }, inadimplente: { rotulo: 'Inadimplente', tom: 'aviso' }, suspensa: { rotulo: 'Suspensa', tom: 'erro' },
  ativo: { rotulo: 'Ativo', tom: 'ok' }, planejado: { rotulo: 'Planejado', tom: 'neutro' }, pausado: { rotulo: 'Pausado', tom: 'aviso' }, concluido: { rotulo: 'Concluído', tom: 'ok' },
  baixa: { rotulo: 'Baixa', tom: 'neutro' }, normal: { rotulo: 'Normal', tom: 'info' }, alta: { rotulo: 'Alta', tom: 'aviso' }, urgente: { rotulo: 'Urgente', tom: 'erro' },
  em_atendimento: { rotulo: 'Em atendimento', tom: 'marca' }, resolvido: { rotulo: 'Resolvido', tom: 'ok' }, fechado: { rotulo: 'Fechado', tom: 'neutro' },
}
export function SeloStatus({ status }: { status: string }) {
  const s = SELO_STATUS[status] ?? { rotulo: status, tom: 'neutro' as Tom }
  return <Selo tom={s.tom} ponto>{s.rotulo}</Selo>
}

// --------------------------------------------------------------- Tabela
export function Tabela({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-[13px]">{children}</table>
    </div>
  )
}
export function Th({ children, className, direita }: { children?: ReactNode; className?: string; direita?: boolean }) {
  return <th className={cx('sticky top-0 z-[1] whitespace-nowrap border-b border-line bg-subtle/70 px-3 py-2 text-left text-[11.5px] font-medium uppercase tracking-[0.04em] text-ink-3 backdrop-blur', direita && 'text-right', className)}>{children}</th>
}
export function Td({ children, className, direita, ...p }: ComponentProps<'td'> & { direita?: boolean }) {
  return <td {...p} className={cx('border-b border-line px-3 py-2.5 align-middle text-ink-2', direita && 'text-right num whitespace-nowrap', className)}>{children}</td>
}

// --------------------------------------------------------------- Estados
export function Vazio({ icone, titulo, descricao, acao }: { icone?: ReactNode; titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icone && <div className="mb-3 grid size-10 place-items-center rounded-lg border border-line bg-subtle text-ink-3">{icone}</div>}
      <p className="text-[14px] font-medium text-ink">{titulo}</p>
      {descricao && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{descricao}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  )
}

export function Indicador({ rotulo, valor, detalhe, tom, icone }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: 'ok' | 'erro' | 'neutro'; icone?: ReactNode }) {
  return (
    <Cartao className="p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[12px] font-medium text-ink-3 sm:text-[12.5px]">{rotulo}</p>
        {icone && <span className="text-ink-4">{icone}</span>}
      </div>
      <p className="num mt-1.5 truncate text-[17px] font-semibold tracking-[-0.02em] text-ink sm:text-[22px]">{valor}</p>
      {detalhe && <p className={cx('mt-1 text-[12.5px]', tom === 'ok' ? 'text-ok' : tom === 'erro' ? 'text-bad' : 'text-ink-3')}>{detalhe}</p>}
    </Cartao>
  )
}

export function Aviso({ tom = 'info', titulo, children }: { tom?: 'info' | 'aviso' | 'erro' | 'ok'; titulo?: string; children: ReactNode }) {
  const c = { info: 'border-info/25 bg-info-bg text-info', aviso: 'border-warn/25 bg-warn-bg text-warn', erro: 'border-bad/25 bg-bad-bg text-bad', ok: 'border-ok/25 bg-ok-bg text-ok' }[tom]
  return (
    <div className={cx('rounded-lg border px-3.5 py-2.5 text-[13px]', c)}>
      {titulo && <p className="font-semibold">{titulo}</p>}
      <div className="text-ink-2">{children}</div>
    </div>
  )
}

export function Avatar({ nome, tamanho = 28 }: { nome: string; tamanho?: number }) {
  const ini = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')
  const hue = [...nome].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    <span className="grid shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white" style={{ width: tamanho, height: tamanho, background: `oklch(0.58 0.09 ${hue})` }}>{ini}</span>
  )
}

export function Rotulo({ children }: { children: ReactNode }) {
  return <p className="text-[11.5px] font-medium uppercase tracking-[0.05em] text-ink-4">{children}</p>
}
