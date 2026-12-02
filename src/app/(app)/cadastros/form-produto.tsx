'use client'
import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { Botao, Campo, Entrada, Selecao } from '@/components/ui/base'
import { FormularioAcao, Modal } from '@/components/ui/cliente'
import type { CampoPersonalizado } from '@/lib/segmentos'
import { moeda } from '@/lib/formato'
import { salvarProduto } from './acoes'

export type ProdutoForm = {
  id?: string; tipo?: string; codigo?: string | null; nome?: string; categoria?: string | null; unidade?: string; preco?: number; custo?: number
  controla_estoque?: boolean; estoque_minimo?: number; ncm?: string | null; codigo_barras?: string | null; campos?: Record<string, string>
}

export function FormProduto({ produto, camposSeg, categorias, verCusto }: { produto?: ProdutoForm; camposSeg: CampoPersonalizado[]; categorias: string[]; verCusto: boolean }) {
  const [aberto, setAberto] = useState(false)
  const p = produto ?? { tipo: 'produto', unidade: 'UN', controla_estoque: true }
  const [tipo, setTipo] = useState(p.tipo ?? 'produto')
  const [preco, setPreco] = useState(String(p.preco ?? ''))
  const [custo, setCusto] = useState(String(p.custo ?? ''))
  const margem = Number(preco) > 0 ? ((Number(preco) - Number(custo || 0)) / Number(preco)) * 100 : null
  return (
    <>
      {produto ? <Botao tamanho="sm" variante="fantasma" onClick={(e) => { e.stopPropagation(); setAberto(true) }} aria-label="Editar"><Pencil size={13} /></Botao>
        : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Novo item</Botao>}
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} largura="lg" titulo={produto ? 'Editar item' : 'Novo produto ou serviço'}>
        <FormularioAcao acao={salvarProduto} extra={{ id: p.id ?? '', ...(verCusto ? {} : { custo: p.custo ?? 0 }) }} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (
            <>
              <div className="grid gap-4 sm:grid-cols-[160px_1fr_140px]">
                <Campo rotulo="Tipo">
                  <Selecao name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} disabled={!!produto}>
                    <option value="produto">Produto</option><option value="servico">Serviço</option>
                  </Selecao>
                  {produto && <input type="hidden" name="tipo" value={tipo} />}
                </Campo>
                <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" defaultValue={p.nome ?? ''} autoFocus aria-invalid={!!campos.nome} /></Campo>
                <Campo rotulo="Código" erro={campos.codigo}><Entrada name="codigo" defaultValue={p.codigo ?? ''} /></Campo>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Campo rotulo="Categoria">
                  <Entrada name="categoria" list="categorias-produto" defaultValue={p.categoria ?? ''} />
                  <datalist id="categorias-produto">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
                </Campo>
                <Campo rotulo="Unidade"><Entrada name="unidade" defaultValue={p.unidade ?? (tipo === 'servico' ? 'SV' : 'UN')} maxLength={6} /></Campo>
                <Campo rotulo="Preço de venda (R$)" obrigatorio erro={campos.preco}><Entrada name="preco" type="number" step="0.01" min="0" value={preco} onChange={(e) => setPreco(e.target.value)} /></Campo>
              </div>
              {verCusto && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <Campo rotulo="Custo (R$)" erro={campos.custo} ajuda={tipo === 'produto' ? 'Atualizado pelo custo médio nas compras' : undefined}>
                    <Entrada name="custo" type="number" step="0.01" min="0" value={custo} onChange={(e) => setCusto(e.target.value)} />
                  </Campo>
                  <div className="flex flex-col justify-end pb-1.5 text-[13px]">
                    <span className="text-ink-3">Margem</span>
                    <span className={margem == null ? 'text-ink-4' : margem < 0 ? 'font-semibold text-bad' : 'font-semibold text-ok'}>
                      {margem == null ? '—' : `${margem.toFixed(1)}% · ${moeda(Number(preco) - Number(custo || 0))}`}
                    </span>
                  </div>
                </div>
              )}
              {tipo === 'produto' && (
                <div className="grid gap-4 rounded-lg border border-line bg-subtle/40 p-3 sm:grid-cols-4">
                  <label className="flex items-center gap-2 text-[13px] sm:col-span-4"><input type="checkbox" name="controla_estoque" defaultChecked={p.controla_estoque ?? true} className="size-4 accent-[var(--color-brand)]" /> Controlar estoque deste produto</label>
                  {!produto && <Campo rotulo="Estoque inicial"><Entrada name="estoque_inicial" type="number" step="0.001" min="0" defaultValue="0" /></Campo>}
                  <Campo rotulo="Estoque mínimo"><Entrada name="estoque_minimo" type="number" step="0.001" min="0" defaultValue={p.estoque_minimo ?? 0} /></Campo>
                  <Campo rotulo="NCM" erro={campos.ncm}><Entrada name="ncm" inputMode="numeric" defaultValue={p.ncm ?? ''} /></Campo>
                  <Campo rotulo="Código de barras"><Entrada name="codigo_barras" inputMode="numeric" defaultValue={p.codigo_barras ?? ''} /></Campo>
                </div>
              )}
              {camposSeg.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-3">
                  {camposSeg.map((c) => (
                    <Campo key={c.chave} rotulo={c.rotulo}><Entrada name={`campo_${c.chave}`} defaultValue={p.campos?.[c.chave] ?? ''} /></Campo>
                  ))}
                </div>
              )}
              <div className="-mx-5 -mb-4 mt-1 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">
                <Botao type="button" onClick={() => setAberto(false)}>Cancelar</Botao>
                <Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao>
              </div>
            </>
          )}
        </FormularioAcao>
      </Modal>
    </>
  )
}
