import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { Cabecalho, Cartao, Selo, Tabela, Td, Th } from '@/components/ui/base'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { MODULOS, type Acao } from '@/lib/permissoes'
import { EditorPerfil } from '../formularios'
import { excluirPerfil } from '../acoes'

export const metadata = { title: 'Perfis e permissões' }

export default async function Page() {
  const ctx = await exigirPagina('config', 'administrar')
  const perfis = await ler(ctx, (db) => db.q<{ id: string; nome: string; descricao: string | null; permissoes: Record<string, Acao[]>; sistema: boolean; usuarios: number }>(
    `select p.*, (select count(*)::int from membros m where m.perfil_id = p.id and m.ativo) usuarios from perfis p order by sistema desc, nome`))
  const modulos = Object.entries(MODULOS).map(([id, m]) => ({ id, nome: m.nome }))
  return (
    <>
      <Cabecalho titulo="Perfis e permissões" descricao="Defina o que cada perfil pode ver, criar, editar, excluir e administrar em cada módulo. A regra vale no servidor, não só na tela."
        acoes={<EditorPerfil modulos={modulos} />} />
      <Cartao>
        <Tabela>
          <thead><tr><Th>Perfil</Th><Th>Módulos com acesso</Th><Th direita>Usuários</Th><Th /></tr></thead>
          <tbody>
            {perfis.map((p) => (
              <tr key={p.id}>
                <Td><span className="font-medium text-ink">{p.nome}</span>{p.sistema && <span className="ml-2"><Selo>Padrão</Selo></span>}<span className="block text-[12px] text-ink-3">{p.descricao}</span></Td>
                <Td><span className="text-[12.5px]">{Object.keys(p.permissoes).filter((m) => m in MODULOS).map((m) => MODULOS[m as keyof typeof MODULOS].nome).join(', ') || 'Nenhum'}</span></Td>
                <Td direita>{p.usuarios}</Td>
                <Td direita>
                  <span className="inline-flex gap-1">
                    <EditorPerfil modulos={modulos} perfil={{ ...p, bloqueado: p.nome === 'Administrador' }} />
                    {!p.sistema && <BotaoConfirmar acao={excluirPerfil} entrada={{ id: p.id }} variante="fantasma" titulo="Excluir perfil" perigo mensagem="Só é possível excluir perfis sem usuários." rotulo="Excluir" />}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </Cartao>
    </>
  )
}
