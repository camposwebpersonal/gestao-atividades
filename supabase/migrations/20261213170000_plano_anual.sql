-- Plano anual por secretaria (pedido do Ricardo, 13/12/2026).
-- • Cada secretaria tem o seu plano do ano (planos) e os itens dele (plano_itens), com a situação
--   'planejamento' | 'execucao' | 'executado'.
-- • Quem vê: administradores, quem tem "Vê tudo" (permissoes.ver_tudo) e quem enxerga a secretaria no
--   site (mesma regra de window.userCanSeeSecretaria), além dos responsáveis delegados.
-- • Quem marca a situação: só administradores e os responsáveis que o administrador delegou
--   (plano_responsaveis), sempre pela função pms_plano_marcar (guarda o histórico).
-- • O PDF completo (plano_documentos) só para administradores e quem tem "Vê tudo".
-- Só acrescenta tabelas e funções novas; nada existente muda.

create table if not exists public.planos (
  id uuid primary key default gen_random_uuid(),
  ano int not null,
  secretaria_id text not null,
  titulo text not null default '',
  lema text not null default '',
  resumo text not null default '',
  vigencia text not null default '',
  coordenacao text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (ano, secretaria_id)
);

create table if not exists public.plano_itens (
  id uuid primary key default gen_random_uuid(),
  plano_id uuid not null references public.planos(id) on delete cascade,
  secretaria_id text not null,
  secao text not null default '',
  codigo text not null default '',
  titulo text not null,
  mes int check (mes between 1 and 12),
  periodo text not null default '',
  descricao text not null default '',
  meta text not null default '',
  parceiras text[] not null default '{}',
  ordem int not null default 0,
  status text not null default 'planejamento' check (status in ('planejamento', 'execucao', 'executado')),
  status_em timestamptz,
  status_por text,
  status_por_nome text,
  observacao text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plano_itens_plano_idx on public.plano_itens (plano_id, ordem);
create index if not exists plano_itens_secretaria_idx on public.plano_itens (secretaria_id);

create table if not exists public.plano_responsaveis (
  plano_id uuid not null references public.planos(id) on delete cascade,
  user_id text not null,
  created_at timestamptz not null default now(),
  created_by text,
  primary key (plano_id, user_id)
);
create index if not exists plano_responsaveis_user_idx on public.plano_responsaveis (user_id);

create table if not exists public.plano_historico (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.plano_itens(id) on delete cascade,
  de text,
  para text not null,
  observacao text not null default '',
  user_id text,
  user_nome text,
  created_at timestamptz not null default now()
);
create index if not exists plano_historico_item_idx on public.plano_historico (item_id, created_at desc);

create table if not exists public.plano_documentos (
  id uuid primary key default gen_random_uuid(),
  ano int not null,
  plano_id uuid references public.planos(id) on delete set null,
  nome text not null,
  mime text not null default 'application/pdf',
  tamanho int not null default 0,
  conteudo bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists plano_documentos_plano_idx on public.plano_documentos (plano_id);

-- ── Regras de acesso (uma versão por login, usada pelo site e pelo bot) ──
create or replace function public.pms_plano_ver_tudo_de(p_user text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.role = 'admin' or u.is_admin is true
      or public.pms_jsonobj(u.extra_fields)->'permissoes'->'ver_tudo' = 'true'::jsonb
    from public.users u where u.id = p_user), false);
$$;

create or replace function public.pms_plano_secretarias_de(p_user text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare perms jsonb; m jsonb; out text[];
begin
  if p_user is null or not exists (select 1 from public.users u where u.id = p_user) then return array[]::text[]; end if;
  if public.pms_plano_ver_tudo_de(p_user) then
    return (select coalesce(array_agg(distinct p.secretaria_id), array[]::text[]) from public.planos p);
  end if;
  perms := coalesce(public.pms_bot_user_perms(p_user), '{}'::jsonb);
  m := perms->'modulos'->'atendimentos';
  out := array[]::text[];
  if public.pms_module_allows(perms, 'atendimentos', 'acesso') then
    if m->'escopo_configurado' is distinct from 'true'::jsonb or public.pms_perm_allows(m->'todos_grupos', 'acesso') then
      out := (select coalesce(array_agg(distinct p.secretaria_id), array[]::text[]) from public.planos p);
    else
      out := (select coalesce(array_agg(k), array[]::text[]) from jsonb_each(coalesce(m->'secretarias', '{}'::jsonb)) e(k, v)
               where public.pms_perm_allows(v, 'acesso'))
          || (select coalesce(array_agg(distinct g.secretaria_id), array[]::text[]) from public.pms_bot_grupos(p_user) g
               where g.modulo = 'atendimentos' and g.secretaria_id is not null);
    end if;
  end if;
  out := out || (select coalesce(array_agg(distinct p.secretaria_id), array[]::text[])
                 from public.plano_responsaveis r join public.planos p on p.id = r.plano_id where r.user_id = p_user);
  return (select coalesce(array_agg(distinct x), array[]::text[]) from unnest(out) x where x is not null);
end $$;

create or replace function public.pms_plano_pode_marcar_de(p_user text, p_plano uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pms_bot_user_is_admin(p_user)
      or exists (select 1 from public.plano_responsaveis r where r.plano_id = p_plano and r.user_id = p_user);
$$;

create or replace function public.pms_plano_ver_tudo() returns boolean
language sql stable security definer set search_path = '' as $$ select public.pms_plano_ver_tudo_de((select auth.uid())::text); $$;
create or replace function public.pms_plano_secretarias() returns text[]
language sql stable security definer set search_path = '' as $$ select public.pms_plano_secretarias_de((select auth.uid())::text); $$;

-- Marca a situação de um item (site e bot). p_user: o login que marca (o bot passa o login ligado ao Telegram).
create or replace function public.pms_plano_marcar_de(p_user text, p_item uuid, p_status text, p_obs text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it public.plano_itens; nome text;
begin
  if p_status not in ('planejamento', 'execucao', 'executado') then raise exception 'Situação inválida.'; end if;
  select * into it from public.plano_itens where id = p_item;
  if not found then raise exception 'Item do plano não encontrado.'; end if;
  if not public.pms_plano_pode_marcar_de(p_user, it.plano_id) then
    raise exception 'Só o responsável delegado por esta secretaria pode mudar a situação deste item.';
  end if;
  select coalesce(nullif(u.display_name, ''), u.email, 'Usuário') into nome from public.users u where u.id = p_user;
  if it.status is distinct from p_status or coalesce(p_obs, '') <> '' then
    insert into public.plano_historico (item_id, de, para, observacao, user_id, user_nome)
      values (it.id, it.status, p_status, coalesce(p_obs, ''), p_user, nome);
  end if;
  update public.plano_itens set status = p_status, status_em = now(), status_por = p_user, status_por_nome = nome,
    observacao = case when p_obs is null then observacao else p_obs end, updated_at = now()
    where id = p_item returning * into it;
  return to_jsonb(it);
end $$;

create or replace function public.pms_plano_marcar(p_item uuid, p_status text, p_obs text default null) returns jsonb
language sql security definer set search_path = '' as $$ select public.pms_plano_marcar_de((select auth.uid())::text, p_item, p_status, p_obs); $$;

-- PDF completo em base64 (só administradores e "Vê tudo").
create or replace function public.pms_plano_documento_de(p_user text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.plano_documentos;
begin
  if not public.pms_plano_ver_tudo_de(p_user) then raise exception 'O PDF completo do plano é só para quem vê tudo.'; end if;
  select * into d from public.plano_documentos where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object('nome', d.nome, 'mime', d.mime, 'tamanho', d.tamanho, 'base64', encode(d.conteudo, 'base64'));
end $$;
create or replace function public.pms_plano_documento(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select public.pms_plano_documento_de((select auth.uid())::text, p_id); $$;

revoke all on function public.pms_plano_ver_tudo_de(text), public.pms_plano_secretarias_de(text), public.pms_plano_pode_marcar_de(text, uuid),
  public.pms_plano_marcar_de(text, uuid, text, text), public.pms_plano_documento_de(text, uuid) from public, anon, authenticated;
grant execute on function public.pms_plano_ver_tudo_de(text), public.pms_plano_secretarias_de(text), public.pms_plano_pode_marcar_de(text, uuid),
  public.pms_plano_marcar_de(text, uuid, text, text), public.pms_plano_documento_de(text, uuid) to service_role;
revoke all on function public.pms_plano_ver_tudo(), public.pms_plano_secretarias(), public.pms_plano_marcar(uuid, text, text), public.pms_plano_documento(uuid) from public, anon;
grant execute on function public.pms_plano_ver_tudo(), public.pms_plano_secretarias(), public.pms_plano_marcar(uuid, text, text), public.pms_plano_documento(uuid) to authenticated, service_role;

-- ── RLS: leitura por secretaria visível; escrita direta só de administradores ──
alter table public.planos enable row level security;
alter table public.plano_itens enable row level security;
alter table public.plano_responsaveis enable row level security;
alter table public.plano_historico enable row level security;
alter table public.plano_documentos enable row level security;
revoke all on public.planos, public.plano_itens, public.plano_responsaveis, public.plano_historico, public.plano_documentos from anon;

create policy planos_ler on public.planos for select to authenticated
  using (secretaria_id = any ((select public.pms_plano_secretarias())::text[]));
create policy planos_admin on public.planos for all to authenticated
  using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));

create policy plano_itens_ler on public.plano_itens for select to authenticated
  using (secretaria_id = any ((select public.pms_plano_secretarias())::text[]));
create policy plano_itens_admin on public.plano_itens for all to authenticated
  using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));

create policy plano_responsaveis_ler on public.plano_responsaveis for select to authenticated
  using (exists (select 1 from public.planos p where p.id = plano_id and p.secretaria_id = any ((select public.pms_plano_secretarias())::text[])));
create policy plano_responsaveis_admin on public.plano_responsaveis for all to authenticated
  using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));

create policy plano_historico_ler on public.plano_historico for select to authenticated
  using (exists (select 1 from public.plano_itens i where i.id = item_id and i.secretaria_id = any ((select public.pms_plano_secretarias())::text[])));

-- documentos: só a lista (sem o conteúdo) para quem vê tudo; o arquivo sai por pms_plano_documento
create policy plano_documentos_ler on public.plano_documentos for select to authenticated
  using ((select public.pms_plano_ver_tudo()));
create policy plano_documentos_admin on public.plano_documentos for all to authenticated
  using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));

grant select on public.planos, public.plano_itens, public.plano_responsaveis, public.plano_historico to authenticated;
grant insert, update, delete on public.planos, public.plano_itens, public.plano_responsaveis to authenticated;
revoke select on public.plano_documentos from authenticated;
grant select (id, ano, plano_id, nome, mime, tamanho, created_at) on public.plano_documentos to authenticated;
grant insert, update, delete on public.plano_documentos to authenticated;
