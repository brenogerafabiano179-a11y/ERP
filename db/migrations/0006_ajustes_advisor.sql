-- Recomendações do Supabase Advisor
-- 1) search_path fixo nas funções usadas pelas políticas de RLS
alter function app_empresa() set search_path = public, pg_temp;
alter function app_usuario() set search_path = public, pg_temp;
alter function proximo_numero(text) set search_path = public, pg_temp;

-- 2) índice para toda chave estrangeira sem índice (consultas por empresa, joins e exclusões em cascata)
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tabela, c.conname, string_agg(quote_ident(a.attname), ', ' order by k.ord) as colunas
    from pg_constraint c
    cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey)
    group by c.conrelid, c.conname
  loop
    execute format('create index if not exists %I on %s (%s)', left('ix_' || r.conname, 63), r.tabela, r.colunas);
  end loop;
end $$;
