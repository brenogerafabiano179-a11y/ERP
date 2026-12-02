import { NextResponse, type NextRequest } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { sistema } from '@/server/db'
import { rotinaDiaria } from '@/server/servicos/cobranca'
import { emails } from '@/server/email'
import { data, moeda } from '@/lib/formato'

export const dynamic = 'force-dynamic'

/** Chamado pelo Vercel Cron (Authorization: Bearer CRON_SECRET). */
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET
  const enviado = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  if (!segredo || enviado.length !== segredo.length || !timingSafeEqual(Buffer.from(enviado), Buffer.from(segredo)))
    return new NextResponse('Não autorizado', { status: 401 })
  const { emails: fila, ...r } = await sistema((db) => rotinaDiaria(db))
  // e-mails depois da transação; falha de envio não desfaz a rotina
  let enviados = 0
  for (const a of fila.fimTeste) if (await emails.fimDoTeste(a.email, a.nome, a.empresa, a.dias)) enviados++
  for (const f of fila.faturas) if (await emails.fatura(f.email, f.empresa, moeda(f.valor), data(f.vencimento))) enviados++
  const out = { ...r, emails_enviados: enviados, emails_previstos: fila.fimTeste.length + fila.faturas.length }
  console.log('[cron diário]', JSON.stringify(out))
  return NextResponse.json({ ok: true, ...out })
}
