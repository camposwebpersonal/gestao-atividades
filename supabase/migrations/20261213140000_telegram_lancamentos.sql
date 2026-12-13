-- Lançamentos pelo bot do Telegram: espaços em que o login ligado ao Telegram pode cadastrar.
-- Mesma regra do site: admin, quem criou o espaço, ou permissão de gerenciar o espaço
-- (e "pode criar itens" não desligado). Só espaços de itens (fora contas, estoque e distribuição).
create or replace function public.pms_bot_grupos_lancar(p_user text)
returns table(id text, modulo text, secretaria_id text)
language plpgsql stable security definer set search_path to ''
as $function$
declare perms jsonb; adm boolean;
begin
  if p_user is null or not exists (select 1 from public.users u where u.id = p_user) then return; end if;
  adm := public.pms_bot_user_is_admin(p_user);
  perms := coalesce(public.pms_bot_user_perms(p_user), '{}'::jsonb);
  return query
    select a.id, public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao), a.demanda_secretaria_id
    from public.atividades a
    where coalesce(a.controle_contas, 0) = 0
      and coalesce(a.controle_estoque, 0) = 0
      and coalesce(a.controle_distribuicao, 0) = 0
      and (adm
        or a.created_by = p_user
        or (coalesce(perms->>'pode_criar_itens', 'true') <> 'false'
            and public.pms_group_allows(perms,
                  public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao),
                  a.id, a.demanda_secretaria_id, 'gerenciar')));
end $function$;
revoke all on function public.pms_bot_grupos_lancar(text) from public, anon, authenticated;
grant execute on function public.pms_bot_grupos_lancar(text) to service_role;
