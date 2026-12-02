import { NextResponse, type NextRequest } from 'next/server'
import { obterContexto, pode } from '@/server/auth'
import { ler } from '@/server/acao'
import { csv, dre, intervalo, inadimplencia, vendasResumo } from '@/server/relatorios'

export async function GET(req: NextRequest) {
  const ctx = await obterContexto()
  if (!ctx?.empresa) return new NextResponse('Não autenticado', { status: 401 })
  if (!pode(ctx, 'relatorios')) return new NextResponse('Sem permissão', { status: 403 })
  const sp = req.nextUrl.searchParams
  const tipo = sp.get('tipo')
  const { de, ate } = intervalo(sp.get('periodo') ?? undefined)
  const c = ctx as Parameters<typeof ler>[0]
  let corpo: string
  if (tipo === 'dre') {
    if (!pode(ctx, 'financeiro')) return new NextResponse('Sem permissão', { status: 403 })
    const d = await ler(c, (db) => dre(db, de, ate, sp.get('regime') === 'caixa' ? 'caixa' : 'competencia'))
    const linhas: (string | number)[][] = []
    for (const g of d.grupos) {
      linhas.push([g.rotulo, ...d.meses.map((m) => g.porMes[m] ?? 0), g.total])
      for (const cat of g.categorias) linhas.push([`   ${cat.nome}`, ...d.meses.map((m) => cat.porMes[m] ?? 0), cat.total])
    }
    linhas.push(['Resultado líquido', ...d.meses.map((m) => d.liquido.porMes[m]), d.liquido.total])
    corpo = csv(['Linha', ...d.meses, 'Total'], linhas)
  } else if (tipo === 'vendas') {
    const v = await ler(c, (db) => vendasResumo(db, de, ate))
    corpo = csv(['Produto/serviço', 'Quantidade', 'Faturamento', ...(pode(ctx, 'financeiro') ? ['Custo'] : [])], v.porProduto.map((p) => [p.nome, p.qtd, p.total, ...(pode(ctx, 'financeiro') ? [p.custo] : [])]))
  } else if (tipo === 'inadimplencia') {
    if (!pode(ctx, 'financeiro')) return new NextResponse('Sem permissão', { status: 403 })
    const l = await ler(c, (db) => inadimplencia(db))
    corpo = csv(['Cliente', 'Títulos', 'Valor', 'Vencimento mais antigo', 'Dias'], l.map((x) => [x.nome, x.titulos, x.valor, x.mais_antigo, x.dias]))
  } else return new NextResponse('Relatório inválido', { status: 400 })
  return new NextResponse(corpo, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${tipo}-${de}-a-${ate}.csv"`, 'cache-control': 'no-store' } })
}
