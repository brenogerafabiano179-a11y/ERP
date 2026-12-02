import { exigirPagina } from '@/server/auth'
import { Aviso, Cabecalho, Cartao } from '@/components/ui/base'
import { BotaoExportar } from '../formularios'

export const metadata = { title: 'Privacidade e dados' }

export default async function Page() {
  await exigirPagina('config', 'administrar')
  return (
    <>
      <Cabecalho titulo="Privacidade e dados (LGPD)" descricao="Como os dados da sua empresa são tratados e como exportá-los." />
      <div className="grid gap-4">
        <Cartao className="p-5 text-[13.5px] leading-relaxed text-ink-2">
          <ul className="grid gap-2.5">
            <li><b className="text-ink">Isolamento:</b> cada empresa tem os dados separados no banco por regras de segurança em nível de linha (RLS). Mesmo um erro na aplicação não expõe dados de outra empresa.</li>
            <li><b className="text-ink">Hospedagem:</b> banco de dados PostgreSQL gerenciado em São Paulo (Brasil), com criptografia em trânsito e em repouso e backups diários do provedor.</li>
            <li><b className="text-ink">Senhas:</b> guardadas com hash bcrypt; ninguém da Growthfy consegue lê-las. Sessões expiram em 14 dias e o login bloqueia após 5 tentativas erradas.</li>
            <li><b className="text-ink">Auditoria:</b> operações importantes ficam registradas em Configurações › Auditoria.</li>
            <li><b className="text-ink">Seus direitos:</b> você pode exportar todos os dados a qualquer momento e pedir a exclusão da conta pelo Suporte.</li>
          </ul>
        </Cartao>
        <Cartao className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="font-medium">Exportar dados da empresa</p><p className="text-[13px] text-ink-3">Arquivo JSON com cadastros, vendas, financeiro, estoque, serviços e projetos.</p></div>
          <BotaoExportar />
        </Cartao>
        <Aviso tom="aviso" titulo="Exclusão da conta">Para excluir definitivamente a empresa e todos os dados, abra um chamado em Suporte. A exclusão é irreversível e é feita após confirmação do proprietário.</Aviso>
      </div>
    </>
  )
}
