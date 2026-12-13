-- Pepe (site e Telegram) procura em TUDO do site (Ricardo, 13/12/2026: "qualquer coisa do site deve estar disponível
-- para pesquisa ... cada parte e cantinho do site"). Cada palavra precisa aparecer em algum campo, em qualquer ordem,
-- sem diferença de acento ou maiúscula. A lista de tabelas sai do próprio banco: toda tabela com espaço (atividade_id)
-- entra sozinha, filtrada pelos espaços que o login vê. Cadastros gerais (contatos, responsáveis, secretarias,
-- captação de água) só para Telegram ligado a um login do site; extintores e plano anual pelo acesso de cada um.
-- O resultado é um "pré-filtro": o bot ainda confere campo por campo e tira os dados sensíveis antes de mostrar.

create extension if not exists pg_trgm with schema extensions;

create or replace function public.pms_dobra(t text) returns text
language sql immutable parallel safe set search_path = public as $$
  select translate(lower(coalesce(t, '')), 'áàâãäåéèêëíìîïóòôõöúùûüçñý', 'aaaaaaeeeeiiiiooooouuuucny')
$$;

-- Texto pesquisável de uma linha: só valores (sem ids, links, datas técnicas e senhas).
create or replace function public.pms_texto_busca(r jsonb) returns text
language sql immutable parallel safe set search_path = public as $$
  select public.pms_dobra(string_agg(e.v, ' '))
  from jsonb_each_text(r) e(k, v)
  where e.k !~ '^(id|.*_id|.*_url|url|path|sha256|mime|tamanho|token|pin_hash|pin_falhas|senha|password.*|conteudo|photos|latitude|longitude|accuracy.*|created_by|updated_by|audit_.*|sync_at|created_at|updated_at|order_num|cover_url|resp_url)$'
$$;

create or replace function public.pms_busca_geral(
  p_grupos text[], p_termos text[], p_globais boolean default false, p_extintores boolean default false,
  p_secretarias text[] default '{}', p_limite int default 300)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  pats text[] := array(select '%' || public.pms_dobra(t) || '%' from unnest(coalesce(p_termos, '{}')) t where length(trim(t)) > 0);
  tab record;
  nome text;
  part jsonb;
  out jsonb := '[]'::jsonb;
  lim int := least(greatest(coalesce(p_limite, 300), 1), 1000);
begin
  if coalesce(array_length(pats, 1), 0) = 0 then return out; end if;

  -- 1) Toda tabela com espaço (atividade_id): tabela nova entra sozinha.
  for tab in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name = 'atividade_id'
      and c.table_name !~ '^(whatsapp|telegram|password|mail|fp_|supabase|pms_)'
      and c.table_name not in ('share_links', 'field_templates', 'trash_items', 'bulk_entry_drafts', 'field_history', 'anexo_links')
  loop
    execute format(
      'select coalesce(jsonb_agg(jsonb_build_object(''fonte'', %L, ''row'', s.r)), ''[]'') from (
         select to_jsonb(x) r from public.%I x
         where x.atividade_id::text = any($1) and public.pms_texto_busca(to_jsonb(x)) like all ($2)
         limit $3) s', tab.table_name, tab.table_name)
      into part using coalesce(p_grupos, '{}'), pats, lim;
    out := out || part;
  end loop;

  -- 2) Cadastros gerais que o site mostra a todo login.
  if p_globais then
    foreach nome in array array['contatos', 'responsaveis', 'secretarias', 'water_collection_points'] loop
      if to_regclass('public.' || nome) is null then continue; end if;
      execute format(
        'select coalesce(jsonb_agg(jsonb_build_object(''fonte'', %L, ''row'', s.r)), ''[]'') from (
           select to_jsonb(x) r from public.%I x where public.pms_texto_busca(to_jsonb(x)) like all ($1) limit $2) s',
        nome, nome)
        into part using pats, lim;
      out := out || part;
    end loop;
  end if;

  -- 3) Extintores (módulo próprio) para quem tem acesso a ele.
  if p_extintores then
    select coalesce(jsonb_agg(jsonb_build_object('fonte', 'extintores', 'row', s.r)), '[]') into part from (
      select to_jsonb(x) r from public.extintores x where public.pms_texto_busca(to_jsonb(x)) like all (pats) limit lim) s;
    out := out || part;
  end if;

  -- 4) Plano anual das secretarias que o login vê.
  if coalesce(array_length(p_secretarias, 1), 0) > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('fonte', 'plano_itens', 'row', s.r)), '[]') into part from (
      select to_jsonb(x) || jsonb_build_object('_ano', p.ano) r
      from public.plano_itens x join public.planos p on p.id = x.plano_id
      where x.secretaria_id::text = any(p_secretarias) and public.pms_texto_busca(to_jsonb(x)) like all (pats) limit lim) s;
    out := out || part;
  end if;

  return out;
end $$;

-- Grafias parecidas quando nada aparece ("joao neto" → "joão neto", "jaoo" → "joao").
create or replace function public.pms_busca_parecidas(p_grupos text[], p_termos text[], p_globais boolean default false)
returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  with palavras as (
    select distinct w from (
      select regexp_split_to_table(public.pms_dobra(description), '[^a-z0-9]+') w from public.items where atividade_id::text = any(p_grupos)
      union all
      select regexp_split_to_table(public.pms_dobra(description), '[^a-z0-9]+') from public.subitems where atividade_id::text = any(p_grupos)
      union all
      select regexp_split_to_table(public.pms_dobra(name), '[^a-z0-9]+') from public.atividades where id::text = any(p_grupos)
      union all
      select regexp_split_to_table(public.pms_dobra(nome), '[^a-z0-9]+') from public.contatos where p_globais
      union all
      select regexp_split_to_table(public.pms_dobra(name), '[^a-z0-9]+') from public.responsaveis where p_globais
    ) a where length(w) >= 3
  ), t as (select public.pms_dobra(x) termo from unnest(coalesce(p_termos, '{}')) x where length(x) >= 3)
  select coalesce(jsonb_object_agg(t.termo, (
    select coalesce(jsonb_agg(w order by s desc), '[]') from (
      select p.w, extensions.similarity(p.w, t.termo) s from palavras p
      where p.w <> t.termo and extensions.similarity(p.w, t.termo) >= 0.3
      order by s desc limit 3) z)), '{}'::jsonb)
  from t
$$;

revoke all on function public.pms_busca_geral(text[], text[], boolean, boolean, text[], int) from public, anon, authenticated;
revoke all on function public.pms_busca_parecidas(text[], text[], boolean) from public, anon, authenticated;
grant execute on function public.pms_busca_geral(text[], text[], boolean, boolean, text[], int) to service_role;
grant execute on function public.pms_busca_parecidas(text[], text[], boolean) to service_role;
