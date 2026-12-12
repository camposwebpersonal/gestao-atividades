-- Bot do Telegram: relatórios com o MESMO acesso que a pessoa tem no site.
-- A pessoa liga o Telegram ao próprio login (bot /vincular → link → confirma no site logada).
-- Só acrescenta: uma coluna opcional e funções novas. Nenhum dado existente muda.

alter table public.whatsapp_recipients add column if not exists user_id text references public.users(id) on delete set null;
create index if not exists whatsapp_recipients_user_idx on public.whatsapp_recipients(user_id);

-- Permissões do site de um usuário (as mesmas que pms_my_perms lê do login).
create or replace function public.pms_bot_user_perms(p_user text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(public.pms_jsonobj(u.extra_fields)->'permissoes', '{}'::jsonb) from public.users u where u.id = p_user;
$$;

create or replace function public.pms_bot_user_is_admin(p_user text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users u where u.id = p_user and (u.role = 'admin' or u.is_admin is true));
$$;

-- Espaços (grupos) que o usuário vê no site, com o módulo de cada um. Mesma regra de pms_my_group_ids.
create or replace function public.pms_bot_grupos(p_user text)
returns table (id text, modulo text, secretaria_id text)
language plpgsql stable security definer set search_path = '' as $$
declare perms jsonb; adm boolean;
begin
  if p_user is null or not exists (select 1 from public.users u where u.id = p_user) then return; end if;
  adm := public.pms_bot_user_is_admin(p_user);
  perms := coalesce(public.pms_bot_user_perms(p_user), '{}'::jsonb);
  return query
    select a.id, public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao), a.demanda_secretaria_id
    from public.atividades a
    where adm
       or a.created_by = p_user
       or public.pms_group_allows(perms,
            public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao),
            a.id, a.demanda_secretaria_id, 'acesso')
       or exists (select 1 from public.atividades d
            where d.id = public.pms_jsonobj(a.extra_fields)->>'reserva_destino'
              and public.pms_group_allows(perms,
                    public.pms_group_module(d.name, d.description, d.extra_fields, d.controle_estoque, d.controle_contas, d.controle_distribuicao),
                    d.id, d.demanda_secretaria_id, 'acesso'));
end $$;

create or replace function public.pms_bot_module_allows(p_user text, p_module text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users u where u.id = p_user)
     and (public.pms_bot_user_is_admin(p_user) or public.pms_module_allows(coalesce(public.pms_bot_user_perms(p_user), '{}'::jsonb), p_module, 'acesso'));
$$;

revoke all on function public.pms_bot_user_perms(text) from public, anon, authenticated;
revoke all on function public.pms_bot_user_is_admin(text) from public, anon, authenticated;
revoke all on function public.pms_bot_grupos(text) from public, anon, authenticated;
revoke all on function public.pms_bot_module_allows(text, text) from public, anon, authenticated;
grant execute on function public.pms_bot_user_perms(text) to service_role;
grant execute on function public.pms_bot_user_is_admin(text) to service_role;
grant execute on function public.pms_bot_grupos(text) to service_role;
grant execute on function public.pms_bot_module_allows(text, text) to service_role;

-- Ligar o Telegram ao login: o bot guarda um código de uso único (15 min) em telegram_bot_state.data.vinc.
-- p_confirmar = false só mostra de quem é o Telegram; true liga ao usuário logado.
create or replace function public.pms_telegram_vincular(p_code text, p_confirmar boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid text := (select auth.uid())::text; st record; nome text; meu text;
begin
  if uid is null then raise exception 'Entre no sistema para ligar o Telegram.'; end if;
  select coalesce(nullif(u.display_name, ''), u.email) into meu from public.users u where u.id = uid;
  if meu is null then raise exception 'Seu usuário não tem cadastro no sistema.'; end if;
  if p_code is null or length(p_code) < 16 then raise exception 'Link inválido. Peça outro no bot com /vincular.'; end if;
  select s.chat_id, s.recipient_id, r.nome into st
    from public.telegram_bot_state s join public.whatsapp_recipients r on r.id = s.recipient_id
    where s.data->>'vinc' = p_code and s.data->>'vinc_exp' > to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    for update of s;
  if not found then raise exception 'Este link venceu ou já foi usado. Peça outro no bot com /vincular.'; end if;
  if not p_confirmar then return jsonb_build_object('telegram', st.nome, 'usuario', meu); end if;
  update public.whatsapp_recipients set user_id = uid, updated_at = now() where id = st.recipient_id returning whatsapp_recipients.nome into nome;
  update public.telegram_bot_state set data = (data - 'vinc' - 'vinc_exp') || jsonb_build_object('vinc_ok', true), updated_at = now() where chat_id = st.chat_id;
  return jsonb_build_object('telegram', nome, 'usuario', meu, 'ok', true);
end $$;
revoke all on function public.pms_telegram_vincular(text, boolean) from public, anon;
grant execute on function public.pms_telegram_vincular(text, boolean) to authenticated;
