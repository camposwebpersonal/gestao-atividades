-- Pepe do site (13/12/2026): a mesma busca em tudo do Pepe do Telegram, para o login que está no site.
-- O acesso vem do próprio login (auth.uid()), com as mesmas regras do bot: só os espaços que ele vê, extintores se
-- o módulo estiver liberado e o plano anual das secretarias dele. Campos pessoais saem da resposta (o site abre o
-- registro completo para quem tem acesso a ele).
create or replace function public.pms_limpa_sensivel(r jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, case when k = 'extra_fields' and jsonb_typeof(v) = 'object' then public.pms_limpa_sensivel(v) else v end), '{}'::jsonb)
  from jsonb_each(coalesce(r, '{}'::jsonb)) as e(k, v)
  where public.pms_dobra(k) !~ '(senha|password|pix|conta bancaria|agencia|cpf|rg$|^rg |telefone|celular|whats|fone|e ?mail|nascimento|token|pin_)'
$$;

create or replace function public.pms_busca_site(p_termos text[], p_limite int default 150)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid text := (select auth.uid())::text;
  grupos text[]; ext boolean; secs text[]; linhas jsonb; termos text[];
begin
  if uid is null or not exists (select 1 from public.users u where u.id = uid) then return '{"linhas":[],"parecidas":{}}'::jsonb; end if;
  select array_agg(distinct public.pms_dobra(t)) into termos from unnest(coalesce(p_termos, '{}')) t where length(public.pms_dobra(t)) > 0;
  if termos is null then return '{"linhas":[],"parecidas":{}}'::jsonb; end if;
  termos := termos[1:8];
  select coalesce(array_agg(g.id), '{}') into grupos from public.pms_bot_grupos(uid) g;
  ext := coalesce(public.pms_bot_module_allows(uid, 'extintores'), false);
  secs := coalesce(public.pms_plano_secretarias_de(uid), '{}');
  linhas := public.pms_busca_geral(grupos, termos, true, ext, secs, least(greatest(coalesce(p_limite, 150), 1), 300));
  select coalesce(jsonb_agg(jsonb_build_object('fonte', l->>'fonte', 'row', public.pms_limpa_sensivel(l->'row'))), '[]'::jsonb) into linhas
  from jsonb_array_elements(coalesce(linhas, '[]'::jsonb)) l;
  return jsonb_build_object('linhas', linhas,
    'parecidas', case when jsonb_array_length(linhas) = 0 then public.pms_busca_parecidas(grupos, termos, true) else '{}'::jsonb end);
end $$;

revoke all on function public.pms_busca_site(text[], int) from public, anon;
grant execute on function public.pms_busca_site(text[], int) to authenticated;
revoke all on function public.pms_limpa_sensivel(jsonb) from public, anon, authenticated;
