# Growthfy ERP — documento de acompanhamento

Atualizado em 02/12/2026. Este arquivo acompanha o código: arquitetura, decisões, o que existe, como testar e o que falta.

## 1. O que é

ERP SaaS multiempresa e multissetorial da Growthfy Tech. Cada empresa escolhe o segmento no cadastro (clínica, estética, oficina, assistência técnica, varejo, alimentação, distribuidora, agência, construção ou geral) e recebe vocabulário, campos, etapas de funil, categorias financeiras e módulos recomendados para aquele negócio. O mesmo código atende todos.

## 2. Arquitetura

| Camada | Escolha | Por quê |
|---|---|---|
| Aplicação | Next.js 15 (App Router, server components, server actions), React 19, TypeScript 5.9 | Uma base só para tela e servidor; regras rodam no servidor |
| Interface | Tailwind v4 com design system próprio (`src/app/globals.css`, `src/components/ui`) | Visual consistente, quadrado e compacto, desktop primeiro e responsivo |
| Banco | PostgreSQL no Supabase (projeto `growthfy-erp`, São Paulo) | Postgres gerenciado, backup diário, RLS nativo |
| Dev e testes | PGlite (Postgres em memória) via `npm run db:dev` | Testes contra Postgres real, sem depender da nuvem |
| Validação | zod em toda ação de servidor | Nada do navegador é confiado |

### Isolamento entre empresas (multi-tenant)

O isolamento é garantido no banco, não na tela:

- Toda tabela de negócio tem `empresa_id`, RLS ligado e **forçado**.
- Cada operação abre uma transação com `set local role app_tenant` e `app.empresa_id` / `app.usuario_id`. A política `isolamento` só deixa ver e gravar linhas da empresa da sessão.
- Chave estrangeira ignora RLS, então toda referência recebida da tela passa por `garantirDaEmpresa()` antes de ser usada.
- Tabelas da plataforma (sessões, admins, configuração global, auditoria do painel) só são acessíveis ao papel `erp_app`.
- A Data API do Supabase (`anon` / `authenticated`) não tem acesso a nada.

### Autenticação e permissões

- Sessão própria: cookie httpOnly `gf_sessao`. O banco guarda só o hash SHA-256 do token. Sessões duram 14 dias.
- Senha com bcrypt. Após 5 erros, a conta fica bloqueada por 15 minutos.
- Perfis com permissões granulares por módulo e ação (`ver`, `criar`, `editar`, `excluir`, `administrar`). Há 7 perfis padrão e o cliente pode criar outros.
- `pode()` só libera quando o módulo está ligado na empresa, está incluído no plano e é permitido ao perfil.
- Teste vencido, conta cancelada ou modo manutenção deixam o sistema em somente leitura.
- Painel Growthfy com login, cookie (`gf_admin`, 8 h) e tabela próprios. Tem 3 papéis: dono, operação e suporte. Um login de cliente nunca abre o painel, e um login do painel nunca abre o sistema do cliente.

### Integrações entre módulos (regras no servidor, `src/server/servicos`)

| Evento | Efeito |
|---|---|
| Pedido faturado | Baixa no estoque (custo médio), contas a receber em parcelas (à vista nasce pago no caixa), comissão do vendedor |
| Venda cancelada | Estoque volta, parcelas abertas são canceladas, parcelas pagas viram lançamento de estorno, comissão é estornada; o histórico fica guardado |
| Compra recebida | Entrada no estoque, novo custo médio, contas a pagar |
| OS concluída e faturada | Gera venda faturada, com o mesmo efeito de um pedido faturado |
| Orçamento aprovado | Vira pedido com o mesmo número; a oportunidade do CRM vai para "Ganha" |
| Comissões pagas | Viram conta a pagar por colaborador |
| Recebimento baixado | Atualiza o saldo da conta e o fluxo de caixa |

## 3. Módulos entregues

1. **Painel**: indicadores dos últimos 30 dias, gráfico de 6 meses, vencimentos, OS por status, estoque baixo.
2. **Cadastros**: clientes e fornecedores, com campos do segmento e validação de CPF/CNPJ; produtos e serviços (o custo fica oculto para quem não pode vê-lo).
3. **CRM**: funil em quadro de arrastar, atividades, motivo de perda, previsão ponderada, orçamento a partir da oportunidade.
4. **Vendas**: orçamento → pedido → faturamento, parcelas, cancelamento com estorno, impressão.
5. **Financeiro**: contas a pagar e a receber, baixa em lote, estorno, recorrência, fluxo de caixa projetado para 30, 60 e 90 dias.
6. **Estoque**: saldos, itens a repor, movimentações, entrada, saída e ajuste por inventário, sempre com motivo e autor.
7. **Compras**: rascunho → enviada → recebida.
8. **Serviços/OS**: transições de status com histórico, campos do segmento (placa, IMEI…), faturamento.
9. **Pessoas**: equipe, departamentos, cargos, comissões.
10. **Projetos e tarefas**: quadro, prazos, progresso por projeto.
11. **Relatórios**: DRE gerencial (por competência ou por caixa, com CMV real), vendas, inadimplência, exportação CSV protegida contra injeção de fórmula.
12. **Assistente de IA**: perguntas em linguagem natural respondidas com dados reais (detalhes na seção 5).
13. **Configurações**: empresa, segmento e módulos, usuários e convites, perfis, filiais, estrutura financeira, auditoria, privacidade (exportação LGPD), assinatura, suporte.
14. **Painel Growthfy** (`/admin`): visão geral (MRR, testes, conversão, cancelamentos), empresas (suspender, reativar, estender teste), faturas (baixa manual), suporte, planos, configuração global (dias de teste, aviso, manutenção), auditoria do painel. O painel só vê metadados e contagens de uso, nunca dados de negócio dos clientes (LGPD).

Dados de demonstração são marcados (`demo = true`) e aparecem com o selo "Demonstração".

## 4. Decisões registradas

| Decisão | Justificativa |
|---|---|
| Autenticação própria em vez de Supabase Auth | A sessão precisa carregar a empresa ativa e alimentar o RLS por `set local`; isso evita expor o banco pela Data API |
| Banco acessado só pelo servidor (papel `erp_app`) | Nenhuma chave de banco vai para o navegador |
| DRE usa o CMV (custo dos itens vendidos), não as compras | Compra de mercadoria é estoque; lançá-la como custo distorcia o resultado |
| Troca de plano numa transação única como `erp_app` | O primeiro desenho abria uma 2ª conexão dentro de uma transação aberta (travou nos testes) |
| Assinatura e suporte funcionam em somente leitura | Quem tem o teste vencido precisa conseguir assinar e pedir ajuda |
| Limite de 10 empresas por usuário e de 80 perguntas de IA por empresa por dia | Evita abuso do teste grátis e custo descontrolado de IA |
| Índice em toda chave estrangeira e `search_path` fixo nas funções | Recomendações do Supabase Advisor (segurança: 0 alertas) |

## 5. O que depende de configuração externa

| Item | Variável | Sem ela |
|---|---|---|
| Assistente de IA | `ANTHROPIC_API_KEY` (opcional: `AI_MODEL`, padrão `claude-sonnet-5-5`) | A tela avisa que não está configurado; nenhuma resposta é simulada |
| Pagamento online da assinatura | `PAGAMENTO_GATEWAY` + integração (ex.: Asaas) | A fatura é gerada e a baixa é manual no painel |
| Banco de produção | `DATABASE_URL` (pooler do Supabase, usuário `erp_app.sqfquivaaykdqqjyacli`) | Obrigatória |

O assistente só usa ferramentas de **leitura**: resumo financeiro, contas, vendas, clientes inativos, estoque, OS, funil e busca de cadastro. Cada ferramenta roda sob o RLS da empresa e só é oferecida se o perfil do usuário puder ver o módulo correspondente.

## 6. Testes

- `npm test`: 21 testes de integração contra Postgres real. Cobrem onboarding; vendas (estoque, parcelas, comissão, bloqueio sem saldo, faturamento duplo, cancelamento com parcela paga, venda à vista); orçamento → pedido; compras (custo médio, contas a pagar); OS (transições, faturamento); comissões; DRE com CMV; ferramentas de IA; e isolamento entre 2 empresas (ler, alterar, apagar, inserir e referenciar dados da outra; sessão sem empresa; auditoria imutável).
- `tests/e2e/onboarding.py`, `tests/e2e/modulos.py`, `tests/e2e/saas.py`: navegador real (Playwright). Cobrem cadastro, onboarding por segmento, compra → estoque → OS → faturamento → financeiro, CRM, tarefas, relatórios, CSV, assinatura, suporte, painel com papéis e separação de acessos.
- `npm run build`: build de produção sem erros.

Para rodar localmente: `npm install`, `npm run db:dev` (num terminal) e `npm run dev`.
Para criar um admin do painel: `DATABASE_URL=... node scripts/criar-admin.mjs email "Nome" dono`.

## 7. Pendências e roadmap

| Prioridade | Item |
|---|---|
| Agora | Publicar na Vercel (falta o repositório no GitHub) e criar o primeiro admin em produção |
| Próximo | Gateway de pagamento (Asaas: Pix, boleto, cartão, webhook de baixa automática) |
| Próximo | E-mails transacionais (convite, recuperação de senha, aviso de fim de teste); hoje o convite gera um link para copiar |
| Próximo | Recuperação de senha por e-mail |
| Depois | Nota fiscal (NF-e/NFS-e via integrador como Focus NFe ou PlugNotas) |
| Depois | Agenda (clínicas e estética), WhatsApp (lembretes e cobrança), conciliação bancária (OFX/Open Finance) |
| Depois | Automações (regras "quando X, faça Y") e ações de escrita da IA com confirmação |
| Depois | Testes automatizados de tela em celular (o layout é responsivo, mas o e2e roda em desktop) |
