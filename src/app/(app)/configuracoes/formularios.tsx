'use client'
import { useState } from 'react'
import { Copy, Plus, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Botao, Campo, Entrada, Selecao, cx } from '@/components/ui/base'
import { FormularioAcao, Modal, useAcao } from '@/components/ui/cliente'
import { ACOES, ACAO_ROTULO, type Acao } from '@/lib/permissoes'
import { salvarEmpresa, salvarModulos, convidarUsuario, alterarMembro, salvarPerfil, salvarFilial, salvarCategoria, salvarConta, salvarCentroCusto, exportarDados } from './acoes'

const rodape = (pendente: boolean, fechar?: () => void, rotulo = 'Salvar') => (
  <div className="-mx-5 -mb-4 mt-1 flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3">
    {fechar && <Botao type="button" onClick={fechar}>Cancelar</Botao>}
    <Botao type="submit" variante="primario" carregando={pendente}>{rotulo}</Botao>
  </div>
)

export function FormEmpresa({ e, editavel }: { e: Record<string, unknown>; editavel: boolean }) {
  const v = (k: string) => (e[k] as string) ?? ''
  const cfg = (e.config ?? {}) as Record<string, unknown>
  return (
    <FormularioAcao acao={salvarEmpresa} className="grid gap-4 p-5">
      {({ pendente, campos }) => (
        <fieldset disabled={!editavel} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Razão social" obrigatorio erro={campos.razao_social}><Entrada name="razao_social" defaultValue={v('razao_social')} /></Campo>
            <Campo rotulo="Nome fantasia"><Entrada name="fantasia" defaultValue={v('fantasia')} /></Campo>
            <Campo rotulo="CNPJ / CPF" erro={campos.documento}><Entrada name="documento" defaultValue={v('documento')} /></Campo>
            <Campo rotulo="Regime tributário">
              <Selecao name="regime" defaultValue={(cfg.regime as string) ?? 'Simples Nacional'}>{['MEI', 'Simples Nacional', 'Lucro Presumido', 'Lucro Real'].map((r) => <option key={r}>{r}</option>)}</Selecao>
            </Campo>
            <Campo rotulo="Telefone"><Entrada name="telefone" defaultValue={v('telefone')} /></Campo>
            <Campo rotulo="E-mail"><Entrada name="email" type="email" defaultValue={v('email')} /></Campo>
          </div>
          <div className="grid gap-4 sm:grid-cols-[120px_1fr_90px]">
            <Campo rotulo="CEP"><Entrada name="cep" defaultValue={v('cep')} /></Campo>
            <Campo rotulo="Endereço"><Entrada name="endereco" defaultValue={v('endereco')} /></Campo>
            <Campo rotulo="Número"><Entrada name="numero" defaultValue={v('numero')} /></Campo>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_80px]">
            <Campo rotulo="Bairro"><Entrada name="bairro" defaultValue={v('bairro')} /></Campo>
            <Campo rotulo="Cidade"><Entrada name="cidade" defaultValue={v('cidade')} /></Campo>
            <Campo rotulo="UF"><Entrada name="uf" maxLength={2} defaultValue={v('uf')} /></Campo>
          </div>
          <label className="flex items-start gap-2.5 rounded-lg border border-line bg-subtle/40 p-3 text-[13px]">
            <input type="checkbox" name="estoque_negativo" defaultChecked={Boolean(cfg.estoque_negativo)} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
            <span><b className="font-medium">Permitir vender sem estoque</b><span className="block text-ink-3">Desligado: o sistema bloqueia a venda quando o saldo não cobre a quantidade.</span></span>
          </label>
          {editavel && <div className="flex justify-end"><Botao type="submit" variante="primario" carregando={pendente}>Salvar alterações</Botao></div>}
        </fieldset>
      )}
    </FormularioAcao>
  )
}

export function FormModulos({ segAtual, segmentos, modulos, ativos, doPlano }: {
  segAtual: string; segmentos: { id: string; nome: string; modulos: string[] }[]; modulos: { id: string; nome: string; descricao: string }[]; ativos: string[]; doPlano: string[]
}) {
  const [seg, setSeg] = useState(segAtual)
  const [mods, setMods] = useState(ativos)
  const { executar, pendente } = useAcao(salvarModulos)
  const recomendados = segmentos.find((s) => s.id === seg)?.modulos ?? []
  return (
    <div className="grid gap-5 p-5">
      <Campo rotulo="Tipo de negócio" ajuda="Muda o vocabulário (ex.: Paciente, Veículo), os campos personalizados e as sugestões de módulos. Seus dados não são alterados.">
        <Selecao value={seg} onChange={(e) => setSeg(e.target.value)} className="max-w-sm">{segmentos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</Selecao>
      </Campo>
      <div className="grid gap-2 sm:grid-cols-2">
        {modulos.map((m) => {
          const on = mods.includes(m.id); const plano = !doPlano.length || doPlano.includes(m.id)
          return (
            <label key={m.id} className={cx('flex items-start gap-3 rounded-lg border p-3', !plano ? 'cursor-not-allowed opacity-55' : 'cursor-pointer', on ? 'border-brand/50 bg-brand-50/50' : 'border-line')}>
              <input type="checkbox" disabled={!plano} checked={on && plano} onChange={() => setMods(on ? mods.filter((x) => x !== m.id) : [...mods, m.id])} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
              <span className="text-[13px]">
                <span className="flex items-center gap-2 font-medium">{m.nome}
                  {recomendados.includes(m.id) && <span className="rounded bg-brand/10 px-1.5 text-[10.5px] font-semibold uppercase text-brand">recomendado</span>}
                  {!plano && <span className="rounded bg-subtle px-1.5 text-[10.5px] font-semibold uppercase text-ink-3">outro plano</span>}</span>
                <span className="text-ink-3">{m.descricao}</span>
              </span>
            </label>
          )
        })}
      </div>
      <div className="flex justify-end gap-2">
        <Botao onClick={() => setMods(recomendados.filter((m) => !['dashboard', 'config'].includes(m)))}>Usar recomendados</Botao>
        <Botao variante="primario" carregando={pendente} onClick={() => executar({ segmento: seg, modulos: mods })}>Salvar</Botao>
      </div>
    </div>
  )
}

export function Convidar({ perfis }: { perfis: { id: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [enviado, setEnviado] = useState(false)
  return (
    <>
      <Botao variante="primario" onClick={() => { setLink(null); setAberto(true) }}><Plus size={15} /> Convidar pessoa</Botao>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Convidar para a empresa" descricao="A pessoa cria a senha pelo link. O convite vale por 7 dias." largura="sm">
        {link ? (
          <div className="grid gap-3 text-[13px]">
            <p className="text-ink-2">{enviado ? 'Convite enviado por e-mail. Se preferir, mande também este link pelo WhatsApp:' : 'Convite criado. Envie este link para a pessoa (WhatsApp ou e-mail):'}</p>
            <div className="flex gap-2"><Entrada readOnly value={link} onFocus={(e) => e.target.select()} />
              <Botao onClick={async () => { await navigator.clipboard.writeText(link); toast.success('Link copiado') }}><Copy size={14} /></Botao></div>
            <p className="text-[12px] text-ink-3">O envio automático por e-mail será ativado quando o provedor de e-mail for configurado.</p>
            <div className="flex justify-end"><Botao onClick={() => setAberto(false)}>Concluir</Botao></div>
          </div>
        ) : (
          <FormularioAcao acao={convidarUsuario} aoConcluir={(d) => { const x = d as { link: string; enviado: boolean }; setEnviado(x.enviado); setLink(window.location.origin + x.link) }} className="grid gap-4">
            {({ pendente, campos }) => (
              <>
                <Campo rotulo="E-mail" obrigatorio erro={campos.email}><Entrada name="email" type="email" autoFocus /></Campo>
                <Campo rotulo="Perfil de acesso" erro={campos.perfil_id}>
                  <Selecao name="perfil_id" defaultValue={perfis.find((p) => p.nome === 'Gestor')?.id}>{perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Selecao>
                </Campo>
                {rodape(pendente, () => setAberto(false), 'Gerar convite')}
              </>
            )}
          </FormularioAcao>
        )}
      </Modal>
    </>
  )
}

export function TrocarPerfil({ membroId, perfilId, perfis, bloqueado }: { membroId: string; perfilId: string; perfis: { id: string; nome: string }[]; bloqueado: boolean }) {
  const { executar, pendente } = useAcao(alterarMembro)
  return (
    <Selecao defaultValue={perfilId} disabled={bloqueado || pendente} onChange={(e) => executar({ id: membroId, perfil_id: e.target.value })} className="h-7 w-44 text-[12.5px]">
      {perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </Selecao>
  )
}

export function EditorPerfil({ perfil, modulos }: { perfil?: { id: string; nome: string; descricao: string | null; permissoes: Record<string, Acao[]>; bloqueado?: boolean }; modulos: { id: string; nome: string }[] }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      {perfil ? <Botao tamanho="sm" variante="fantasma" onClick={() => setAberto(true)}><Pencil size={13} /> {perfil.bloqueado ? 'Ver' : 'Editar'}</Botao>
        : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Novo perfil</Botao>}
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} largura="lg" titulo={perfil ? `Perfil ${perfil.nome}` : 'Novo perfil'} descricao="Marque o que este perfil pode fazer em cada módulo.">
        <FormularioAcao acao={salvarPerfil} extra={{ id: perfil?.id ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (
            <fieldset disabled={perfil?.bloqueado} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" defaultValue={perfil?.nome ?? ''} /></Campo>
                <Campo rotulo="Descrição"><Entrada name="descricao" defaultValue={perfil?.descricao ?? ''} /></Campo>
              </div>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-[13px]">
                  <thead><tr className="bg-subtle/70"><th className="px-3 py-2 text-left text-[11.5px] font-medium uppercase text-ink-3">Módulo</th>
                    {ACOES.map((a) => <th key={a} className="px-2 py-2 text-center text-[11.5px] font-medium uppercase text-ink-3">{ACAO_ROTULO[a]}</th>)}</tr></thead>
                  <tbody>
                    {modulos.map((m) => (
                      <tr key={m.id} className="border-t border-line">
                        <td className="px-3 py-2 text-ink-2">{m.nome}</td>
                        {ACOES.map((a) => (
                          <td key={a} className="px-2 py-2 text-center">
                            <input type="checkbox" name={`p_${m.id}_${a}`} defaultChecked={perfil?.permissoes?.[m.id]?.includes(a)} className="size-4 accent-[var(--color-brand)]" aria-label={`${m.nome}: ${ACAO_ROTULO[a]}`} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[12px] text-ink-3">Administrar = ações sensíveis: configurações, estrutura financeira, ver custos. Qualquer ação marcada inclui &quot;Ver&quot; automaticamente.</p>
              {!perfil?.bloqueado && rodape(pendente, () => setAberto(false))}
            </fieldset>
          )}
        </FormularioAcao>
      </Modal>
    </>
  )
}

export function FormFilial({ filial }: { filial?: { id: string; nome: string; documento: string | null; cidade: string | null; uf: string | null } }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      {filial ? <Botao tamanho="sm" variante="fantasma" onClick={() => setAberto(true)}><Pencil size={13} /></Botao> : <Botao variante="primario" onClick={() => setAberto(true)}><Plus size={15} /> Nova filial</Botao>}
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo={filial ? 'Editar filial' : 'Nova filial'} largura="sm">
        <FormularioAcao acao={salvarFilial} extra={{ id: filial?.id ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (<>
            <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" defaultValue={filial?.nome ?? ''} autoFocus /></Campo>
            <Campo rotulo="CNPJ" erro={campos.documento}><Entrada name="documento" defaultValue={filial?.documento ?? ''} /></Campo>
            <div className="grid grid-cols-[1fr_80px] gap-3">
              <Campo rotulo="Cidade"><Entrada name="cidade" defaultValue={filial?.cidade ?? ''} /></Campo>
              <Campo rotulo="UF"><Entrada name="uf" maxLength={2} defaultValue={filial?.uf ?? ''} /></Campo>
            </div>
            {rodape(pendente, () => setAberto(false))}
          </>)}
        </FormularioAcao>
      </Modal>
    </>
  )
}

const GRUPOS_DRE = [['receita_bruta', 'Receita bruta'], ['deducao', 'Deduções'], ['custo', 'Custos'], ['despesa_operacional', 'Despesas operacionais'], ['resultado_financeiro', 'Resultado financeiro'], ['nao_operacional', 'Não operacional']]
export function FormCategoria() {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Botao tamanho="sm" onClick={() => setAberto(true)}><Plus size={14} /> Categoria</Botao>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Nova categoria financeira" largura="sm">
        <FormularioAcao acao={salvarCategoria} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (<>
            <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" autoFocus /></Campo>
            <Campo rotulo="Tipo"><Selecao name="tipo"><option value="despesa">Despesa</option><option value="receita">Receita</option></Selecao></Campo>
            <Campo rotulo="Grupo no DRE" ajuda="Define em que linha do DRE gerencial os valores aparecem."><Selecao name="grupo_dre" defaultValue="despesa_operacional">{GRUPOS_DRE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</Selecao></Campo>
            {rodape(pendente, () => setAberto(false))}
          </>)}
        </FormularioAcao>
      </Modal>
    </>
  )
}

export function FormConta({ conta }: { conta?: { id: string; nome: string; tipo: string; saldo_inicial: number; data_saldo: string } }) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      {conta ? <Botao tamanho="sm" variante="fantasma" onClick={() => setAberto(true)}><Pencil size={13} /></Botao> : <Botao tamanho="sm" onClick={() => setAberto(true)}><Plus size={14} /> Conta</Botao>}
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo={conta ? 'Editar conta' : 'Nova conta'} largura="sm">
        <FormularioAcao acao={salvarConta} extra={{ id: conta?.id ?? '' }} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (<>
            <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" defaultValue={conta?.nome ?? ''} placeholder="Ex.: Banco do Brasil, Caixa da loja" /></Campo>
            <Campo rotulo="Tipo"><Selecao name="tipo" defaultValue={conta?.tipo ?? 'banco'}><option value="banco">Conta bancária</option><option value="caixa">Caixa</option><option value="carteira">Carteira digital</option></Selecao></Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Saldo inicial (R$)" erro={campos.saldo_inicial}><Entrada name="saldo_inicial" type="number" step="0.01" defaultValue={conta?.saldo_inicial ?? 0} /></Campo>
              <Campo rotulo="Data do saldo" erro={campos.data_saldo}><Entrada name="data_saldo" type="date" defaultValue={conta?.data_saldo ?? new Date().toISOString().slice(0, 10)} /></Campo>
            </div>
            {rodape(pendente, () => setAberto(false))}
          </>)}
        </FormularioAcao>
      </Modal>
    </>
  )
}

export function FormCentro() {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Botao tamanho="sm" onClick={() => setAberto(true)}><Plus size={14} /> Centro de custo</Botao>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Novo centro de custo" largura="sm">
        <FormularioAcao acao={salvarCentroCusto} aoConcluir={() => setAberto(false)} className="grid gap-4">
          {({ pendente, campos }) => (<>
            <Campo rotulo="Nome" obrigatorio erro={campos.nome}><Entrada name="nome" autoFocus placeholder="Ex.: Loja centro, Marketing" /></Campo>
            {rodape(pendente, () => setAberto(false))}
          </>)}
        </FormularioAcao>
      </Modal>
    </>
  )
}

export function BotaoExportar() {
  const { executar, pendente } = useAcao(exportarDados)
  return (
    <Botao carregando={pendente} onClick={async () => {
      const r = await executar({})
      if (r.ok && r.dados) {
        const blob = new Blob([r.dados as string], { type: 'application/json' })
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `growthfy-dados-${new Date().toISOString().slice(0, 10)}.json`; a.click()
        toast.success('Arquivo gerado')
      }
    }}>Exportar todos os dados (JSON)</Botao>
  )
}
