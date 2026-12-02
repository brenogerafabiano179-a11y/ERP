import { notFound } from 'next/navigation'
import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoImprimir } from '@/components/imprimir'
import { data, documento, moeda, numero, telefone } from '@/lib/formato'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const ctx = await exigirPagina('vendas')
  const d = await ler(ctx, async (db) => {
    const v = await db.um<{ numero: number; tipo: string; status: string; data: string; validade: string | null; subtotal: number; desconto: number; total: number; forma_pagamento: string | null; parcelas: number; observacoes: string | null; cliente: string | null; doc: string | null; tel: string | null; email: string | null; endereco: string | null; cidade: string | null; uf: string | null }>(
      `select v.*, p.nome cliente, p.documento doc, p.telefone tel, p.email, concat_ws(', ', p.endereco, p.numero, p.bairro) endereco, p.cidade, p.uf from vendas v left join pessoas p on p.id = v.pessoa_id where v.id = $1`, [id])
    if (!v) return null
    const itens = await db.q<{ descricao: string; quantidade: number; preco_unit: number; desconto: number; total: number; unidade: string | null }>(`select vi.*, p.unidade from venda_itens vi left join produtos p on p.id = vi.produto_id where vi.venda_id = $1`, [id])
    const e = await db.um<{ razao_social: string; fantasia: string | null; documento: string | null; telefone: string | null; email: string | null; endereco: string | null; numero: string | null; cidade: string | null; uf: string | null }>('select * from empresas where id = app_empresa()')
    return { v, itens, e }
  })
  if (!d) notFound()
  const { v, e } = d
  return (
    <div>
      <div className="mb-4 flex justify-end print:hidden"><BotaoImprimir /></div>
      <article className="mx-auto max-w-[800px] bg-white p-10 text-[13px] text-ink shadow-card ring-1 ring-line print:max-w-none print:p-0 print:shadow-none print:ring-0">
        <header className="flex items-start justify-between border-b-2 border-ink pb-5">
          <div><p className="text-[18px] font-semibold">{e!.fantasia || e!.razao_social}</p><p className="text-ink-3">{e!.razao_social}{e!.documento ? ` · ${documento(e!.documento)}` : ''}</p>
            <p className="text-ink-3">{[e!.endereco, e!.numero, e!.cidade, e!.uf].filter(Boolean).join(', ')}</p><p className="text-ink-3">{[telefone(e!.telefone), e!.email].filter(Boolean).join(' · ')}</p></div>
          <div className="text-right"><p className="text-[11px] uppercase tracking-[0.08em] text-ink-3">{v.tipo === 'orcamento' ? 'Orçamento' : 'Pedido de venda'}</p><p className="text-[24px] font-semibold num">nº {v.numero}</p><p className="text-ink-3">Emitido em {data(v.data)}</p>{v.validade && <p className="text-ink-3">Válido até {data(v.validade)}</p>}</div>
        </header>
        <section className="mt-5"><p className="text-[11px] uppercase tracking-[0.08em] text-ink-3">{ctx.seg.vocabulario.cliente}</p><p className="font-medium">{v.cliente}</p>
          <p className="text-ink-3">{[documento(v.doc), telefone(v.tel), v.email].filter(Boolean).join(' · ')}</p><p className="text-ink-3">{[v.endereco, v.cidade, v.uf].filter(Boolean).join(', ')}</p></section>
        <table className="mt-6 w-full border-collapse">
          <thead><tr className="border-b border-ink text-left text-[11px] uppercase tracking-[0.06em] text-ink-3"><th className="py-2">Descrição</th><th className="py-2 text-right">Qtd.</th><th className="py-2 text-right">Preço un.</th><th className="py-2 text-right">Desconto</th><th className="py-2 text-right">Total</th></tr></thead>
          <tbody>{d.itens.map((i, k) => <tr key={k} className="border-b border-line"><td className="py-2">{i.descricao}</td><td className="num py-2 text-right">{numero(i.quantidade)} {i.unidade ?? ''}</td><td className="num py-2 text-right">{moeda(i.preco_unit)}</td><td className="num py-2 text-right">{i.desconto ? moeda(i.desconto) : '—'}</td><td className="num py-2 text-right">{moeda(i.total)}</td></tr>)}</tbody>
        </table>
        <div className="ml-auto mt-4 w-64 text-[13px]">
          <div className="flex justify-between py-1"><span className="text-ink-3">Subtotal</span><span className="num">{moeda(v.subtotal)}</span></div>
          {v.desconto > 0 && <div className="flex justify-between py-1"><span className="text-ink-3">Desconto</span><span className="num">− {moeda(v.desconto)}</span></div>}
          <div className="flex justify-between border-t border-ink py-2 text-[16px] font-semibold"><span>Total</span><span className="num">{moeda(v.total)}</span></div>
        </div>
        <p className="mt-4"><span className="text-ink-3">Pagamento: </span>{v.forma_pagamento ?? 'A combinar'}{v.parcelas > 1 ? ` em ${v.parcelas}× de ${moeda(v.total / v.parcelas)}` : ''}</p>
        {v.observacoes && <p className="mt-3 whitespace-pre-wrap text-ink-2">{v.observacoes}</p>}
        <footer className="mt-16 grid grid-cols-2 gap-10 text-center text-[12px] text-ink-3"><div className="border-t border-ink-3 pt-2">{e!.fantasia || e!.razao_social}</div><div className="border-t border-ink-3 pt-2">{v.cliente}</div></footer>
      </article>
    </div>
  )
}
