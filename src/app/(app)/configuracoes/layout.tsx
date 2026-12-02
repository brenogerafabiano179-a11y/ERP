import { exigirPagina, pode } from '@/server/auth'
import { SubNav } from './subnav'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const ctx = await exigirPagina('config')
  const adm = pode(ctx, 'config', 'administrar')
  const fin = pode(ctx, 'financeiro', 'administrar')
  const itens = [
    { href: '/configuracoes', rotulo: 'Visão geral' },
    { href: '/configuracoes/empresa', rotulo: 'Empresa' },
    adm && { href: '/configuracoes/modulos', rotulo: 'Segmento e módulos' },
    adm && { href: '/configuracoes/usuarios', rotulo: 'Usuários' },
    adm && { href: '/configuracoes/perfis', rotulo: 'Perfis e permissões' },
    adm && { href: '/configuracoes/filiais', rotulo: 'Filiais' },
    fin && { href: '/configuracoes/financeiro', rotulo: 'Estrutura financeira' },
    adm && { href: '/configuracoes/assinatura', rotulo: 'Plano e assinatura' },
    adm && { href: '/configuracoes/auditoria', rotulo: 'Auditoria' },
    { href: '/configuracoes/suporte', rotulo: 'Suporte' },
    adm && { href: '/configuracoes/privacidade', rotulo: 'Privacidade e dados' },
  ].filter(Boolean) as { href: string; rotulo: string }[]
  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <SubNav itens={itens} />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
