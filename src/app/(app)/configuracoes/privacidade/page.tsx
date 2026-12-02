import { exigirPagina } from '@/server/auth'
import { ler } from '@/server/acao'
import { BotaoConfirmar } from '@/components/ui/cliente'
import { carregarDemo, removerDemoAcao } from '../acoes'
import { Aviso, Cabecalho, Cartao } from '@/components/ui/base'
import { BotaoExportar } from '../formularios'

export const metadata = { title: 'Privacidade e dados' }

export default async function Page() {
  const ctx = await exigirPagina('config', 'administrar')
  const d = await ler(ctx, (db) => db.um<{ demo: number; total: number }>(`select (select count(*)::int from pessoas where demo) demo,
    (select count(*) from pessoas) + (select count(*) from vendas) + (select count(*) from lancamentos) as total`))
  const backup = process.env.BACKUP_DIARIO === '1'
  return (
    <>
      <Cabecalho titulo="Privacidade e dados (LGPD)" descricao="Como os dados da sua empresa são tratados e como exportá-los." />
      <div className="grid gap-4">
        <Cartao className="p-5 text-[13.5px] leading-relaxed text-ink-2">
          <ul className="grid gap-2.5">
            <li><b className="text-ink">Isolamento:</b> cada empresa tem os dados separados no banco por regras de segurança em nível de linha (RLS). Mesmo um erro na aplicação não expõe dados de outra empresa.</li>
            <li><b className="text-ink">Hospedagem:</b> banco de dados PostgreSQL gerenciado em São Paulo (Brasil), com criptografia em trânsito e em repouso{backup ? ' e cópias de segurança diárias' : ''}.</li>
            <li><b className="text-ink">Senhas:</b> guardadas com hash bcrypt; ninguém da Growthfy consegue lê-las. Sessões expiram em 14 dias e o login bloqueia após 5 tentativas erradas.</li>
            <li><b className="text-ink">Auditoria:</b> operações importantes ficam registradas em Configurações › Auditoria.</li>
            <li><b className="text-ink">Seus direitos:</b> você pode exportar todos os dados a qualquer momento e pedir a exclusão da conta pelo Suporte.</li>
          </ul>
        </Cartao>
        <Cartao className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="font-medium">Exportar dados da empresa</p><p className="text-[13px] text-ink-3">Arquivo JSON com cadastros, vendas, financeiro, estoque, serviços e projetos.</p></div>
          <BotaoExportar />
        </Cartao>
        <Cartao className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div><p className="font-medium">Dados de demonstração</p><p className="text-[13px] text-ink-3">{d!.demo > 0 ? 'Há registros de exemplo marcados como "Demonstração". Remova antes de começar a usar de verdade.' : 'Clientes, produtos, vendas e contas fictícios do seu segmento, para conhecer o sistema. Só numa empresa ainda vazia.'}</p></div>
          {d!.demo > 0
            ? <BotaoConfirmar acao={removerDemoAcao} entrada={{}} titulo="Remover dados de demonstração?" mensagem="Apaga os clientes, produtos, vendas, contas, OS, oportunidades e projetos de exemplo. O que você cadastrou continua." rotulo="Remover exemplos" perigo tamanho="md" />
            : Number(d!.total) === 0 && <BotaoConfirmar acao={carregarDemo} entrada={{}} titulo="Carregar dados de exemplo?" mensagem="Cria registros fictícios do seu segmento, marcados como Demonstração." rotulo="Carregar exemplos" tamanho="md" />}
        </Cartao>
        <Aviso tom="aviso" titulo="Exclusão da conta">Para excluir definitivamente a empresa e todos os dados, abra um chamado em Suporte. A exclusão é irreversível e é feita após confirmação do proprietário.</Aviso>
      </div>
    </>
  )
}
