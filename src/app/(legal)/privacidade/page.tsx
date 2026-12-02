import { contato } from '../contato'

export const metadata = { title: 'Política de privacidade' }

export default function Page() {
  const c = contato()
  return (<>
    <h1>Política de privacidade</h1>
    <p className="text-ink-3">Como o Growthfy ERP trata dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). Encarregado (DPO): {c.email}.</p>

    <h2>1. Papéis</h2>
    <ul>
      <li><b>Dados da sua conta</b> (nome, e-mail, senha, acessos): a {c.razao} é a <b>controladora</b>.</li>
      <li><b>Dados que a sua empresa lança no sistema</b> (clientes, pacientes, fornecedores, colaboradores, vendas): a sua empresa é a controladora e a Growthfy é a <b>operadora</b>, tratando esses dados apenas para prestar o serviço, conforme as suas instruções.</li>
    </ul>

    <h2>2. Dados que coletamos</h2>
    <ul>
      <li>Cadastro: nome, e-mail, senha (guardada apenas como hash bcrypt, que não pode ser revertido).</li>
      <li>Empresa: razão social, CNPJ/CPF, telefone, endereço, segmento.</li>
      <li>Uso e segurança: data e hora de acesso, endereço IP, navegador, registro de operações (auditoria) e tentativas de login.</li>
      <li>Cobrança: plano, valores, faturas e situação de pagamento.</li>
      <li>Suporte: mensagens enviadas nos chamados.</li>
    </ul>

    <h2>3. Para que usamos</h2>
    <ul>
      <li>Prestar o serviço contratado e manter a conta (execução de contrato).</li>
      <li>Segurança, prevenção de fraude e de acessos indevidos, auditoria (legítimo interesse e cumprimento de obrigação legal).</li>
      <li>Cobrança da assinatura e emissão de faturas (execução de contrato e obrigação legal).</li>
      <li>E-mails transacionais: convites, redefinição de senha, aviso de fim do teste e de faturas. Não enviamos propaganda sem o seu consentimento.</li>
    </ul>
    <p>Não vendemos dados pessoais e não usamos os dados lançados pela sua empresa para outras finalidades.</p>

    <h2>4. Com quem compartilhamos</h2>
    <p>Usamos fornecedores (suboperadores) necessários para o funcionamento do serviço:</p>
    <ul>
      <li><b>Supabase</b>: banco de dados, hospedado em São Paulo (Brasil).</li>
      <li><b>Vercel</b>: hospedagem da aplicação, com processamento configurado para São Paulo (Brasil).</li>
      <li><b>Resend</b>: envio de e-mails transacionais (Estados Unidos): recebe o e-mail de destino e o conteúdo da mensagem.</li>
      <li><b>Anthropic</b>: modelo de inteligência artificial do assistente (Estados Unidos). Só é acionado quando um usuário faz uma pergunta ao assistente, e recebe a pergunta e os dados consultados para respondê-la. Pelos termos comerciais do provedor, esses dados não são usados para treinar modelos.</li>
    </ul>
    <p>Nos casos de transferência internacional, adotamos fornecedores com garantias contratuais de proteção de dados, nos termos do art. 33 da LGPD. Dados também podem ser informados a autoridades quando a lei ou uma ordem judicial exigir.</p>

    <h2>5. Segurança</h2>
    <ul>
      <li>Os dados de cada empresa são isolados no banco por regras de segurança em nível de linha (RLS), verificadas pelo próprio banco em todas as operações.</li>
      <li>Conexões criptografadas (HTTPS/TLS) e dados criptografados em repouso pelo provedor de hospedagem.</li>
      <li>Sessões com cookie protegido (httpOnly), bloqueio após tentativas de login erradas e limite de tentativas por origem.</li>
      <li>Registro de auditoria das operações importantes, que não pode ser alterado pelos usuários.</li>
    </ul>

    <h2>6. Cookies</h2>
    <p>Usamos apenas cookies essenciais para manter a sessão de login. Não usamos cookies de publicidade ou de rastreamento de terceiros.</p>

    <h2>7. Por quanto tempo guardamos</h2>
    <p>Enquanto a conta estiver ativa. Após o cancelamento, os dados ficam disponíveis para exportação e são excluídos mediante solicitação, exceto o que precisarmos manter por obrigação legal (por exemplo, registros fiscais da cobrança e registros de acesso pelo prazo do Marco Civil da Internet).</p>

    <h2>8. Seus direitos</h2>
    <p>Você pode pedir confirmação do tratamento, acesso, correção, portabilidade (a exportação completa está em Configurações › Privacidade), anonimização ou exclusão, informações sobre compartilhamento e revisão de decisões automatizadas, pelo e-mail {c.email} ou pelos chamados de suporte. Titulares cujos dados foram lançados por uma empresa cliente (por exemplo, pacientes de uma clínica) devem fazer o pedido diretamente a essa empresa, e nós a apoiaremos no atendimento.</p>

    <h2>9. Incidentes e contato</h2>
    <p>Em caso de incidente de segurança com risco relevante, comunicaremos as empresas afetadas e a ANPD nos prazos legais. Dúvidas sobre esta política: {c.email}.</p>
  </>)
}
