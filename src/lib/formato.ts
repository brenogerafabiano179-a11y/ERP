export const moeda = (v: number | null | undefined) =>
  (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const moedaCurta = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
  if (a >= 1e3) return 'R$ ' + (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: a >= 1e4 ? 0 : 1 }) + ' mil'
  return 'R$ ' + v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

export const numero = (v: number | null | undefined, casas = 0) =>
  (v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: Math.max(casas, 3) })

export const pct = (v: number) => (v >= 0 ? '+' : '') + v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'

export const data = (s: string | Date | null | undefined) => {
  if (!s) return '—'
  // timestamptz chega como Date: converte para o dia no fuso de Brasília
  if (s instanceof Date) return s.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const d = s.slice(0, 10)
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
}

export const dataHora = (s: string | Date | null | undefined) => {
  if (!s) return '—'
  const d = typeof s === 'string' ? new Date(s) : s
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
}

export const relativo = (s: string | Date) => {
  const d = typeof s === 'string' ? new Date(s) : s
  const min = Math.round((Date.now() - d.getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const dd = Math.round(h / 24)
  if (dd < 30) return `há ${dd} d`
  return dataHora(d).slice(0, 10)
}

export const documento = (s: string | null | undefined) => {
  const d = (s ?? '').replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return s ?? ''
}

export const telefone = (s: string | null | undefined) => {
  const d = (s ?? '').replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3')
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  return s ?? ''
}

export const iniciais = (nome: string) =>
  nome.replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?'

export function validaCPF(c: string) {
  c = c.replace(/\D/g, '')
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false
  for (let k = 9; k < 11; k++) {
    let s = 0
    for (let i = 0; i < k; i++) s += +c[i] * (k + 1 - i)
    const d = ((s * 10) % 11) % 10
    if (d !== +c[k]) return false
  }
  return true
}
export function validaCNPJ(c: string) {
  c = c.replace(/\D/g, '')
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false
  const calc = (n: number) => {
    const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const s = w.reduce((a, x, i) => a + x * +c[i], 0)
    const r = s % 11
    return r < 2 ? 0 : 11 - r
  }
  return calc(12) === +c[12] && calc(13) === +c[13]
}
export const validaDocumento = (s: string) => {
  const d = s.replace(/\D/g, '')
  return d.length === 11 ? validaCPF(d) : d.length === 14 ? validaCNPJ(d) : false
}
