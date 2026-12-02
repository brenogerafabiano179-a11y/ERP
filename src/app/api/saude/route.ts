import { NextResponse } from 'next/server'
import { sistema } from '@/server/db'

export const dynamic = 'force-dynamic'

/** Verificação de saúde para monitoramento externo: não expõe dados, só se o banco responde. */
export async function GET() {
  const t = Date.now()
  try {
    await sistema((db) => db.um('select 1'))
    return NextResponse.json({ ok: true, banco: 'ok', ms: Date.now() - t }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ ok: false, banco: 'indisponível' }, { status: 503, headers: { 'cache-control': 'no-store' } })
  }
}
