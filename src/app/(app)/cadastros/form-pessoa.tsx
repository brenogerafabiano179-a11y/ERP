'use client'
import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { AreaTexto, Botao, Campo, Entrada, Selecao } from '@/components/ui/base'
import { FormularioAcao, Modal } from '@/components/ui/cliente'
import type { CampoPersonalizado } from '@/lib/segmentos'
import { salvarPessoa } from './acoes'

export type PessoaForm = {
  id?: string; tipo_pessoa?: string; cliente?: boolean; fornecedor?: boolean; nome?: string; fantasia?: string | null; documento?: string | null
  email?: string | null; telefone?: string | null; cep?: string | null; endereco?: string | null; numero?: string | null; bairro?: string | null
  cidade?: string | null; uf?: string | null; limite_credito?: number; observacoes?: string | null; campos?: Record<string, string>
}

export function FormPessoa({ papel, singular, camposSeg, pessoa, aoCriar }: {
  papel: 'cliente' | 'fornecedor'; singular: string; camposSeg: CampoPersonalizado[]; pessoa?: PessoaForm; aoCriar?: (id: string) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [tipo, setTipo] = useState(pessoa?.tipo_pessoa ?? 'PF')
  const router = useRouter()
  const p = pessoa ?? {}
  return (
    <>
      {pessoa ? <Botao onClick={() => setAberto(true)}><Pencil size={14} /> Editar</Botao>
        : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Novo {singular.toLowerCase()}</Botao>}
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} largura="lg" titulo={pessoa ? `Editar ${singular.toLowerCase()}` : `Novo ${singular.toLowerCase()}`}>
        <FormularioAcao acao={salvarPessoa} extra={{ id: p.id ?? '' }}
          aoConcluir={(id) => { setAberto(false); if (!pessoa) { if (aoCriar) aoCriar(id as string); else router.push(`/cadastros/pessoa/${id}`) } }}
          className="grid gap-4">
          {({ pendente, campos }) => (
            <>
              <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                <Campo rotulo="Tipo">
                  <Selecao name="tipo_pessoa" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                    <option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option>
                  </Selecao>
                </Campo>
                <Campo rotulo={tipo === 'PJ' ? 'Razão social' : 'Nome completo'} obrigatorio erro={campos.nome}>
                  <Entrada name="nome" defaultValue={p.nome ?? ''} autoFocus aria-invalid={!!campos.nome} />
                </Campo>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <Campo rotulo={tipo === 'PJ' ? 'CNPJ' : 'CPF'} erro={campos.documento}><Entrada name="documento" inputMode="numeric" defaultValue={p.documento ?? ''} aria-invalid={!!campos.documento} /></Campo>
                {tipo === 'PJ' && <Campo rotulo="Nome fantasia"><Entrada name="fantasia" defaultValue={p.fantasia ?? ''} /></Campo>}
                <Campo rotulo="Telefone / WhatsApp"><Entrada name="telefone" inputMode="tel" defaultValue={p.telefone ?? ''} /></Campo>
                <Campo rotulo="E-mail" erro={campos.email}><Entrada name="email" type="email" defaultValue={p.email ?? ''} aria-invalid={!!campos.email} /></Campo>
              </div>
              {camposSeg.length > 0 && (
                <div className="grid gap-4 rounded-lg border border-line bg-subtle/40 p-3 sm:grid-cols-3">
                  {camposSeg.map((c) => (
                    <Campo key={c.chave} rotulo={c.rotulo}>
                      {c.tipo === 'opcao'
                        ? <Selecao name={`campo_${c.chave}`} defaultValue={p.campos?.[c.chave] ?? ''}><option value="">—</option>{c.opcoes?.map((o) => <option key={o}>{o}</option>)}</Selecao>
                        : <Entrada name={`campo_${c.chave}`} type={c.tipo === 'data' ? 'date' : c.tipo === 'numero' ? 'number' : 'text'} defaultValue={p.campos?.[c.chave] ?? ''} />}
                    </Campo>
                  ))}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-[120px_1fr_90px]">
                <Campo rotulo="CEP"><Entrada name="cep" inputMode="numeric" defaultValue={p.cep ?? ''} /></Campo>
                <Campo rotulo="Endereço"><Entrada name="endereco" defaultValue={p.endereco ?? ''} /></Campo>
                <Campo rotulo="Número"><Entrada name="numero" defaultValue={p.numero ?? ''} /></Campo>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr_80px]">
                <Campo rotulo="Bairro"><Entrada name="bairro" defaultValue={p.bairro ?? ''} /></Campo>
                <Campo rotulo="Cidade"><Entrada name="cidade" defaultValue={p.cidade ?? ''} /></Campo>
                <Campo rotulo="UF"><Entrada name="uf" maxLength={2} defaultValue={p.uf ?? ''} /></Campo>
              </div>
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <Campo rotulo="Observações"><AreaTexto name="observacoes" defaultValue={p.observacoes ?? ''} className="min-h-16" /></Campo>
                <Campo rotulo="Limite de crédito (R$)" ajuda="Usado em vendas a prazo"><Entrada name="limite_credito" type="number" step="0.01" min="0" defaultValue={p.limite_credito ?? 0} /></Campo>
              </div>
              <div className="flex flex-wrap items-center gap-5 text-[13px]">
                <label className="flex items-center gap-2"><input type="checkbox" name="cliente" defaultChecked={pessoa ? p.cliente : papel === 'cliente'} className="size-4 accent-[var(--color-brand)]" /> É cliente</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="fornecedor" defaultChecked={pessoa ? p.fornecedor : papel === 'fornecedor'} className="size-4 accent-[var(--color-brand)]" /> É fornecedor</label>
                {campos.cliente && <span className="text-[12px] text-bad">{campos.cliente}</span>}
              </div>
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
