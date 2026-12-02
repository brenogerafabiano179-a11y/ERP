import { NextResponse, type NextRequest } from 'next/server'

// Proteção de rotas na borda: sem cookie de sessão, nenhuma tela interna é servida.
// A validação real da sessão, da empresa e das permissões acontece no servidor (auth.ts) e no banco (RLS).
const PUBLICAS = ['/entrar', '/cadastro', '/convite', '/admin/entrar', '/api/saude', '/api/cron', '/recuperar', '/redefinir', '/termos', '/privacidade']

export function middleware(req: NextRequest) {
  const p = req.nextUrl.pathname
  if (PUBLICAS.some((x) => p === x || p.startsWith(x + '/'))) return NextResponse.next()
  if (p.startsWith('/admin')) {
    if (!req.cookies.get('gf_admin')) return NextResponse.redirect(new URL('/admin/entrar', req.url))
    return NextResponse.next()
  }
  if (p === '/') return NextResponse.next()
  if (!req.cookies.get('gf_sessao')) return NextResponse.redirect(new URL('/entrar', req.url))
  return NextResponse.next()
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|jpg|webp)$).*)'] }
