'use client'
import { useState } from 'react'
import { Pencil, Plus, Wallet } from 'lucide-react'
import { Botao, Campo, Entrada, Selecao, SeloStatus, Tabela, Td, Th } from '@/components/ui/base'
import { FormularioAcao, Modal, useAcao } from '@/components/ui/cliente'
import { data, moeda } from '@/lib/formato'
import { salvarColaborador, salvarItemRH } from './acoes'
import { pagarComissoesAcao } from '../vendas/acoes'

type Op = { id: string; nome: string }
export type Colab = { id: string; nome: string; email: string | null; telefone: string | null; documento: string | null; departamento_id: string | null; cargo_id: string | null
  filial_id: string | null; membro_id: string | null; comissao_pct: number; admissao: string | null }

export function FormColaborador({ c, departamentos, cargos, filiais, membros }: { c?: Colab; departamentos: Op[]; cargos: Op[]; filiais: Op[]; membros: Op[] }) {
  const [aberto, setAberto] = useState(false)
  const sel = (name: keyof Colab, ops: Op[], vazio = '—') => (
    <Selecao name={name} defaultValue={(c?.[name] as string) ?? ''}><option value="">{vazio}</option>{ops.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</Selecao>)
  return (
    <>
      {c ? <Botao variante="fantasma" tamanho="sm" onClick={() => setAberto(true)} aria-label="Editar"><Pencil size={14} /></Botao>
        : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Novo colaborador</Botao>}
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo={c ? 'Editar colaborador' : 'Novo colaborador'} largura="md">
          <FormularioAcao acao={salvarColaborador} extra={{ id: c?.id ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
            {({ pendente, campos }) => (<>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Nome" obrigatorio erro={campos.nome} className="sm:col-span-2"><Entrada name="nome" defaultValue={c?.nome} autoFocus /></Campo>
                <Campo rotulo="E-mail" erro={campos.email}><Entrada name="email" type="email" defaultValue={c?.email ?? ''} /></Campo>
                <Campo rotulo="Telefone"><Entrada name="telefone" defaultValue={c?.telefone ?? ''} /></Campo>
                <Campo rotulo="CPF"><Entrada name="documento" defaultValue={c?.documento ?? ''} /></Campo>
                <Campo rotulo="Admissão"><Entrada name="admissao" type="date" defaultValue={c?.admissao ?? ''} /></Campo>
                <Campo rotulo="Departamento">{sel('departamento_id', departamentos)}</Campo>
                <Campo rotulo="Cargo">{sel('cargo_id', cargos)}</Campo>
                <Campo rotulo="Filial">{sel('filial_id', filiais)}</Campo>
                <Campo rotulo="Comissão sobre vendas (%)" erro={campos.comissao_pct}><Entrada name="comissao_pct" type="number" min="0" max="100" step="0.01" defaultValue={c?.comissao_pct ?? 0} /></Campo>
                <Campo rotulo="Usuário do sistema" ajuda="Liga o colaborador a um login, para vendas e OS dele" className="sm:col-span-2">{sel('membro_id', membros, 'Sem acesso ao sistema')}</Campo>
              </div>
              <div className="-mx-5 -mb-4 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3"><Botao type="button" onClick={() => setAberto(false)}>Cancelar</Botao><Botao type="submit" variante="primario" carregando={pendente}>Salvar</Botao></div>
            </>)}
          </FormularioAcao>
        </Modal>
      )}
    </>
  )
}

export function NovoItemRH({ tabela }: { tabela: 'departamentos' | 'cargos' }) {
  return (
    <FormularioAcao acao={salvarItemRH} extra={{ tabela }} className="flex gap-2 p-3" aoConcluir={() => (document.getElementById(`rh-${tabela}`) as HTMLInputElement | null)?.form?.reset()}>
      {({ pendente, campos }) => (<>
        <Entrada id={`rh-${tabela}`} name="nome" placeholder={tabela === 'cargos' ? 'Novo cargo' : 'Novo departamento'} aria-invalid={!!campos.nome} />
        <Botao type="submit" carregando={pendente}>Adicionar</Botao>
      </>)}
    </FormularioAcao>
  )
}

type Com = { id: string; colaborador: string; venda_id: string; venda_numero: number; cliente: string; base: number; percentual: number; valor: number; status: string; criado_em: string }
export function TabelaComissoes({ linhas, podePagar, hoje }: { linhas: Com[]; podePagar: boolean; hoje: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [aberto, setAberto] = useState(false)
  const [venc, setVenc] = useState(hoje)
  const { executar, pendente } = useAcao(pagarComissoesAcao, { aoConcluir: () => { setAberto(false); setSel(new Set()) } })
  const pend = linhas.filter((l) => l.status === 'pendente')
  const soma = linhas.filter((l) => sel.has(l.id)).reduce((s, l) => s + l.valor, 0)
  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <>
      {podePagar && sel.size > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-line bg-brand-50/60 px-4 py-2.5 text-[13px]">
          <span><b>{sel.size}</b> selecionada(s) · <b className="num">{moeda(soma)}</b></span>
          <Botao tamanho="sm" variante="primario" onClick={() => setAberto(true)}><Wallet size={14} /> Gerar pagamento</Botao>
        </div>
      )}
      <Tabela>
        <thead><tr>{podePagar && <Th className="w-10"><input type="checkbox" aria-label="Selecionar todas pendentes" checked={pend.length > 0 && pend.every((l) => sel.has(l.id))} onChange={(e) => setSel(e.target.checked ? new Set(pend.map((l) => l.id)) : new Set())} /></Th>}
          <Th>Colaborador</Th><Th>Venda</Th><Th>Data</Th><Th direita>Base</Th><Th direita>%</Th><Th direita>Comissão</Th><Th>Status</Th></tr></thead>
        <tbody>{linhas.map((l) => (
          <tr key={l.id}>
            {podePagar && <Td>{l.status === 'pendente' && <input type="checkbox" aria-label="Selecionar" checked={sel.has(l.id)} onChange={() => alternar(l.id)} />}</Td>}
            <Td className="font-medium text-ink">{l.colaborador}</Td>
            <Td><a className="hover:underline" href={`/vendas/${l.venda_id}`}>nº {l.venda_numero}</a><span className="block text-[12px] text-ink-3">{l.cliente}</span></Td>
            <Td>{data(l.criado_em)}</Td><Td direita className="num">{moeda(l.base)}</Td><Td direita className="num">{l.percentual}%</Td>
            <Td direita className="num font-medium text-ink">{moeda(l.valor)}</Td><Td><SeloStatus status={l.status} /></Td>
          </tr>))}</tbody>
      </Tabela>
      {aberto && (
        <Modal aberto aoFechar={() => setAberto(false)} titulo="Gerar pagamento de comissões" descricao={`${sel.size} comissão(ões), ${moeda(soma)}. Cria uma conta a pagar por colaborador.`} largura="sm"
          rodape={<><Botao onClick={() => setAberto(false)}>Voltar</Botao><Botao variante="primario" carregando={pendente} onClick={() => executar({ ids: [...sel], vencimento: venc })}>Gerar</Botao></>}>
          <Campo rotulo="Vencimento"><Entrada type="date" value={venc} onChange={(e) => setVenc(e.target.value)} /></Campo>
        </Modal>
      )}
    </>
  )
}
