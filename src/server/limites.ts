import 'server-only'
import { headers } from 'next/headers'
import { sistema } from './db'

export async function ipDaRequisicao() {
  const h = await headers()
  return (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'desconhecido'
}

/**
 * Limite de tentativas por chave (ex.: "login:<ip>") numa janela fixa. Guardado no banco
 * para valer entre instâncias serverless. Retorna true se ainda está dentro do limite.
 */
export async function dentroDoLimite(chave: string, max: number, janelaMin: number) {
  const r = await sistema(async (db) => {
    const linha = await db.um<{ n: number }>(
      `insert into limites (chave, janela, n) values ($1, to_timestamp(floor(extract(epoch from now()) / ($2 * 60)) * ($2 * 60)), 1)
       on conflict (chave, janela) do update set n = limites.n + 1 returning n`, [chave.slice(0, 200), janelaMin])
    if (Math.random() < 0.02) await db.q(`delete from limites where janela < now() - interval '1 day'`)
    return linha!.n
  })
  return r <= max
}
