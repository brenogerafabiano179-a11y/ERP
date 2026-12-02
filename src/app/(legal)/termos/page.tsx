import { contato } from '../contato'

export const metadata = { title: 'Termos de uso' }

export default function Page() {
  const c = contato()
  return (<>
    <h1>Termos de uso do Growthfy ERP</h1>
    <p className="text-ink-3">{c.razao}{c.cnpj ? `, CNPJ ${c.cnpj}` : ''} (“Growthfy”). Contato: {c.email}.</p>

    <h2>1. O que é o serviço</h2>
    <p>O Growthfy ERP é um sistema de gestão empresarial acessado pela internet (software como serviço). Ele inclui cadastros, vendas, financeiro, estoque, compras, ordens de serviço, CRM, projetos, relatórios e, conforme o plano, um assistente de inteligência artificial. Os módulos disponíveis dependem do plano contratado.</p>

    <h2>2. Conta e responsabilidades</h2>
    <ul>
      <li>Para usar o sistema é preciso criar uma conta com dados verdadeiros. Você é responsável por manter a senha em sigilo e pelo que for feito com o seu acesso.</li>
      <li>O administrador da empresa decide quem acessa o sistema e com quais permissões, e responde pelos usuários que convidar.</li>
      <li>Os dados lançados no sistema (clientes, vendas, valores, documentos) são de responsabilidade da empresa usuária, inclusive quanto à base legal para tratar dados pessoais de seus próprios clientes, fornecedores e colaboradores.</li>
      <li>É proibido usar o serviço para atividades ilícitas, tentar acessar dados de outras empresas, testar vulnerabilidades sem autorização por escrito, ou sobrecarregar a plataforma de forma intencional.</li>
    </ul>

    <h2>3. Teste grátis</h2>
    <p>Novas empresas têm um período de teste gratuito (atualmente de 7 dias), sem necessidade de cartão. Ao fim do teste, sem plano contratado, o sistema fica em modo somente leitura: os dados continuam disponíveis para consulta e exportação, mas novos lançamentos ficam bloqueados.</p>

    <h2>4. Planos, pagamento e renovação</h2>
    <ul>
      <li>Os planos são mensais ou anuais, com os valores exibidos na tela de assinatura no momento da contratação. O plano anual corresponde a 10 mensalidades.</li>
      <li>A assinatura renova automaticamente no fim de cada ciclo. A fatura de renovação é emitida com antecedência e enviada ao e-mail do proprietário da conta.</li>
      <li>O acesso completo é liberado após a confirmação do primeiro pagamento. Durante o teste, a primeira cobrança vence no dia seguinte ao fim do teste.</li>
      <li>Fatura vencida há mais de 5 dias deixa o sistema em modo somente leitura até a regularização. Persistindo a inadimplência, a conta pode ser suspensa.</li>
      <li>A troca de plano feita por cliente com assinatura paga passa a valer no ciclo seguinte, sem cobrança em duplicidade do período já pago. Módulos fora do novo plano são desligados, sem apagar dados.</li>
      <li>Reajustes de preço serão comunicados com antecedência mínima de 30 dias e valem a partir da renovação seguinte.</li>
    </ul>

    <h2>5. Cancelamento</h2>
    <p>O proprietário pode cancelar a assinatura a qualquer momento em Configurações › Assinatura, sem multa. O acesso passa a ser somente leitura, permitindo exportar os dados. Valores de períodos já iniciados não são reembolsados, exceto quando a lei exigir. A exclusão definitiva dos dados pode ser solicitada ao suporte e é irreversível.</p>

    <h2>6. Disponibilidade e suporte</h2>
    <p>Trabalhamos para manter o serviço disponível de forma contínua, mas podem ocorrer interrupções para manutenção, atualizações ou por falhas de terceiros (hospedagem, internet). Manutenções programadas serão avisadas no próprio sistema sempre que possível. O suporte é prestado pelo canal de chamados dentro do sistema, em dias úteis.</p>

    <h2>7. Relatórios, impostos e inteligência artificial</h2>
    <ul>
      <li>Os relatórios (como o DRE gerencial) são ferramentas de gestão e não substituem a contabilidade nem a orientação de um contador.</li>
      <li>Nesta versão o sistema não emite notas fiscais. O cumprimento das obrigações fiscais e trabalhistas continua sendo responsabilidade da empresa usuária.</li>
      <li>O assistente de IA gera respostas automaticamente a partir dos dados que o seu perfil pode ver. As respostas podem conter erros e devem ser conferidas antes de decisões importantes. O assistente apenas consulta dados: não cria, altera nem exclui registros.</li>
    </ul>

    <h2>8. Propriedade intelectual</h2>
    <p>O software, a marca e os materiais do Growthfy ERP pertencem à Growthfy. A assinatura concede uma licença de uso, não exclusiva e intransferível, enquanto ela estiver ativa. Os dados lançados pela empresa continuam sendo dela.</p>

    <h2>9. Limitação de responsabilidade</h2>
    <p>Na máxima extensão permitida pela lei, a responsabilidade da Growthfy por danos relacionados ao serviço fica limitada ao valor pago pela empresa nos 12 meses anteriores ao fato. A Growthfy não responde por lucros cessantes, por decisões tomadas com base nos relatórios ou pelo uso indevido de credenciais da conta.</p>

    <h2>10. Privacidade</h2>
    <p>O tratamento de dados pessoais está descrito na <a href="/privacidade" className="text-brand hover:underline">Política de Privacidade</a>, que faz parte destes termos.</p>

    <h2>11. Alterações e foro</h2>
    <p>Estes termos podem ser atualizados. Mudanças relevantes serão avisadas no sistema ou por e-mail antes de entrarem em vigor. Fica eleito o foro da comarca de {c.foro}, ressalvado o foro do domicílio do consumidor quando a lei o garantir.</p>
  </>)
}
