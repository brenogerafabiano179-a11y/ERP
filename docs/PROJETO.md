# Growthfy ERP — documento de acompanhamento

Atualizado em 02/12/2026, após a auditoria de lançamento. Este arquivo acompanha o código: arquitetura, decisões, o que existe, como testar e o que falta.

**Situação:** pronto em código para os primeiros clientes pagantes; ainda não publicado. A auditoria encontrou 38 problemas (8 críticos, 14 altos, 11 médios, 5 baixos); 37 foram corrigidos e testados. O único aberto é o backup do banco (depende do plano Pro do Supabase). Relatório completo: [Growthfy ERP — Auditoria de lançamento](https://claude.ai/artifact/WkkiZDTk21p9cjEFx5bGgj).

## 1. O que é

ERP SaaS multiempresa e multissetorial da Growthfy Tech. Cada empresa escolhe o segmento no cadastro (clínica, estética, oficina, assistência técnica, varejo, alimentação, distribuidora, agência, construção ou geral) e recebe vocabulário, campos, etapas de funil, categorias financeiras e módulos recomendados para aquele negócio. O mesmo código atende todos.

## 2. Arquitetura

| Camada | Escolha | Por quê |
|---|---|---|
| Aplicação | Next.js 15 (App Router, server components, server actions), React 19, TypeScript 5.9 | Uma base só para tela e servidor; regras rodam no servidor |
| Interface | Tailwind v4 com design system próprio (`src/app/globals.css`, `src/components/ui`) | Visual consistente, quadrado e compacto, desktop primeiro e responsivo |
| Banco | PostgreSQL no Supabase (projeto `growthfy-erp`, São Paulo) | Postgres gerenciado, RLS nativo. Backup diário só no plano Pro (pendente) |
| Hospedagem | Vercel, região `gru1`, com cron diário (`vercel.json`) | Perto do banco; a rotina de cobrança roda sem servidor próprio |
| E-mail | Resend via HTTP (`src/server/email.ts`) | Sem dependência; sem chave, o sistema funciona e avisa no painel |
| Dev e testes | PGlite (Postgres em memória) via `npm run db:dev` | Testes contra Postgres real, sem depender da nuvem |
| Validação | zod em toda ação de servidor | Nada do navegador é confiado |

### Isolamento entre empresas (multi-tenant)

O isolamento é garantido no banco, não na tela:

- Toda tabela de negócio tem `empresa_id`, RLS ligado e **forçado**.
- Cada operação abre uma transação com `set local role app_tenant` e `app.empresa_id` / `app.usuario_id`. A política `isolamento` só deixa ver e gravar linhas da empresa da sessão.
- O contexto é **assinado**: o servidor grava `app.ctx_sig = sha256(segredo|usuário|empresa)`, e `app_empresa()` recusa a operação (erro 42501) se a assinatura não bater. O segredo fica em `contexto_segredo`, legível só por `erp_app`. Uma eventual injeção de SQL não consegue trocar de empresa.
- Operações das empresas usam um login separado, `erp_web` (`DATABASE_URL_TENANT`), que só herda `app_tenant` e não consegue voltar a `erp_app`.
- Permissões por coluna: a empresa só altera os dados cadastrais de `empresas` e só `perfil_id`/`ativo` de `membros`; não insere membros (só por convite).
- Toda transação tem limites: 20 s por consulta, 8 s de espera por bloqueio, 30 s ocioso.
- Chave estrangeira ignora RLS, então toda referência recebida da tela passa por `garantirDaEmpresa()` antes de ser usada.
- Tabelas da plataforma (sessões, admins, configuração global, auditoria do painel) só são acessíveis ao papel `erp_app`.
- A Data API do Supabase (`anon` / `authenticated`) não tem acesso a nada.

### Autenticação e permissões

- Sessão própria: cookie httpOnly `gf_sessao`. O banco guarda só o hash SHA-256 do token. Sessões duram 14 dias.
- Senha com bcrypt. Após 5 erros, a conta fica bloqueada por 15 minutos.
- Limites por IP (tabela `limites`): login 20/15 min, cadastro 10/h, recuperação 5/h, redefinição 10/h, troca de senha 5/15 min por usuário, login do painel 10/15 min.
- Recuperação de senha por e-mail (link de 1 hora, uso único, encerra todas as sessões) e página **Minha conta** (`/conta`): nome, troca de senha, sessões ativas.
- Aceite dos Termos e da Política de Privacidade gravado com data e versão (`usuarios.termos_aceitos_em`, `termos_versao`).
- Cabeçalhos CSP e HSTS (`next.config.mjs`).
- Perfis com permissões granulares por módulo e ação (`ver`, `criar`, `editar`, `excluir`, `administrar`). Há 7 perfis padrão e o cliente pode criar outros.
- `pode()` só libera quando o módulo está ligado na empresa, está incluído no plano e é permitido ao perfil.
- Teste vencido, conta cancelada, inadimplente ou modo manutenção deixam o sistema em somente leitura.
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

Operações que disputam estoque bloqueiam os produtos sempre na mesma ordem (`produto_id`), o que evita deadlock. Conflitos e tempo esgotado voltam ao usuário como "tente de novo". O custo dos itens (CMV) é congelado no faturamento.

### Cobrança (`src/server/servicos/cobranca.ts`)

- O acesso pago só é liberado depois do pagamento confirmado. Assinatura nova de conta vencida ou cancelada nasce como `aguardando`.
- Troca de plano de um cliente ativo vale a partir da próxima cobrança, sem cobrar de novo o período atual.
- Rotina diária (`/api/cron/diario`, 09:00 UTC, protegida por `CRON_SECRET`): marca faturas vencidas, gera renovação 5 dias antes, deixa inadimplente após 5 dias de carência, limpa sessões e convites expirados, envia aviso de fim de teste e grava `config_global.ultima_rotina`. O painel alerta se a rotina ficar mais de 26 h parada.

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

Dados de demonstração são marcados (`demo = true`) e aparecem com o selo "Demonstração". O cliente pode carregá-los no cadastro ou em Configurações › Privacidade, com conteúdo próprio para clínica, oficina, varejo, distribuidora e agência, e removê-los com um clique (`src/server/servicos/demo.ts`). Excluir cliente ou fornecedor com histórico é bloqueado; só é possível desativar.

Páginas públicas: `/termos`, `/privacidade`, `/recuperar`, `/redefinir/[token]`.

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
| Contexto de empresa assinado + login `erp_web` separado | Defesa em profundidade: mesmo uma injeção de SQL não atravessa empresas |
| Acesso só após pagamento; inadimplente após 5 dias | Antes, conta cancelada voltava a ter acesso sem pagar e o MRR era inflado |
| Cadastro com histórico não pode ser excluído | A exclusão apagava em silêncio o vínculo de contas a receber |

## 5. O que depende de configuração externa

| Item | Variável | Sem ela |
|---|---|---|
| Assistente de IA | `ANTHROPIC_API_KEY` (opcional: `AI_MODEL`, padrão `claude-sonnet-5-5`) | A tela avisa que não está configurado; nenhuma resposta é simulada |
| Pagamento online da assinatura | `PAGAMENTO_GATEWAY` + integração (ex.: Asaas) | A fatura é gerada e a baixa é manual no painel |
| Banco de produção (sistema) | `DATABASE_URL` (pooler do Supabase, usuário `erp_app.sqfquivaaykdqqjyacli`) | Obrigatória |
| Banco de produção (empresas) | `DATABASE_URL_TENANT` (usuário `erp_web`) | Usa `DATABASE_URL`; funciona, mas perde a camada extra |
| Certificado do banco | `DATABASE_CA` (CA do Supabase) | Conexão criptografada sem verificar o certificado |
| Rotina diária | `CRON_SECRET` | A rota recusa; sem renovação nem inadimplência |
| E-mails | `RESEND_API_KEY`, `EMAIL_REMETENTE`, `APP_URL` | Recuperação de senha e convites não chegam; o painel alerta |
| Páginas legais | `EMPRESA_RAZAO`, `EMPRESA_CNPJ`, `EMAIL_PRIVACIDADE`, `EMPRESA_FORO` | Textos saem sem CNPJ |
| Aviso de backup | `BACKUP_DIARIO=1` | A Política não promete backup |

O assistente só usa ferramentas de **leitura**: resumo financeiro, contas, vendas, clientes inativos, estoque, OS, funil e busca de cadastro. Cada ferramenta roda sob o RLS da empresa e só é oferecida se o perfil do usuário puder ver o módulo correspondente.

## 6. Testes

- `npm test`: 48 testes de integração. Com `TEST_PG_URL` apontando para um PostgreSQL 16 real, os 48 passam; sem ele, rodam em PGlite (42 passam, 6 de concorrência são pulados). Cobrem vendas, estoque, financeiro, compras, OS, comissões, DRE com CMV, IA, isolamento, **cobrança e renovação** (`cobranca.test.ts`), **contas e senhas** (`contas.test.ts`), **permissões dos 7 perfis** (`permissoes.test.ts`), **demonstração por segmento** (`demo.test.ts`) e **concorrência e ataques** (`concorrencia.test.ts`: faturamento simultâneo, última unidade, deadlock, pagamento duplo, numeração, 6 tentativas de atravessar empresas).
- `tests/e2e/onboarding.py`, `tests/e2e/modulos.py`, `tests/e2e/saas.py`: navegador real (Playwright). Cobrem cadastro, onboarding por segmento, compra → estoque → OS → faturamento → financeiro, CRM, tarefas, relatórios, CSV, assinatura, suporte, painel com papéis e separação de acessos.
- `tests/e2e/crud.py` (17 etapas conferidas no banco), `tests/e2e/segmentos.py` (5 empresas de demonstração pelo cadastro), `tests/e2e/varredura.py` (42 telas em desktop e celular: erros e rolagem horizontal). Rodar contra o build de produção (`npm run build && npm start`).
- `npm run build`: build de produção sem erros.

Para rodar localmente: `npm install`, `npm run db:dev` (num terminal) e `npm run dev`.
Para criar um admin do painel: `DATABASE_URL=... node scripts/criar-admin.mjs email "Nome" dono`.

## 7. Pendências e roadmap

| Prioridade | Item | Quem |
|---|---|---|
| Agora | Aplicar as migrations 0007, 0008 e 0009 no Supabase (o pedido de confirmação ficou sem resposta) | Breno confirma |
| Agora | Criar o repositório `growthfy-erp` no GitHub e publicar na Vercel com as variáveis da seção 5; criar o primeiro admin | Breno cria o repo |
| Agora | Supabase Pro para backup diário (depois, ligar `BACKUP_DIARIO=1`) | Breno |
| Agora | Resend com domínio verificado | Breno |
| Próximo | Gateway Asaas (Pix, boleto, cartão, webhook chamando `confirmarPagamento`) | Precisa da conta Asaas |
| Próximo | CNPJ nas páginas legais e revisão por advogado | Breno |
| Depois | Agenda (clínicas e estética), PDV (varejo), tabela de preço com efeito (distribuidora) | |
| Depois | Nota fiscal (NF-e/NFS-e via Focus NFe ou PlugNotas) | |
| Depois | WhatsApp, conciliação bancária, automações, ações de escrita da IA com confirmação | |
| Baixo | Tabelas em cartões no celular; exportação LGPD em partes; CSP sem `unsafe-inline` (nonce) | |
