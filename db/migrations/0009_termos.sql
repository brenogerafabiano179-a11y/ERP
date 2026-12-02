-- Registro do aceite dos termos de uso e da política de privacidade (prova de consentimento, LGPD).
alter table usuarios add column if not exists termos_aceitos_em timestamptz;
alter table usuarios add column if not exists termos_versao text;
