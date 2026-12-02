-- Growthfy ERP · 0004 · Planos comerciais (hipótese de lançamento aprovada)
insert into planos (codigo, nome, preco_mensal, limite_usuarios, limite_filiais, limite_notas, modulos, ordem) values
 ('essencial',    'Essencial',    149.00, 3,    1,    100,
   array['dashboard','cadastros','vendas','financeiro','servicos','relatorios','config'], 1),
 ('profissional', 'Profissional', 299.00, 10,   3,    500,
   array['dashboard','cadastros','crm','vendas','financeiro','estoque','compras','servicos','pessoas','projetos','relatorios','config'], 2),
 ('empresa',      'Empresa',      599.00, null, null, 2000,
   array['dashboard','cadastros','crm','vendas','financeiro','estoque','compras','servicos','pessoas','projetos','relatorios','ia','config'], 3)
on conflict (codigo) do nothing;

insert into config_global (chave, valor) values
 ('trial_dias', '7'::jsonb),
 ('manutencao', '{"ativa": false, "mensagem": ""}'::jsonb)
on conflict (chave) do nothing;
