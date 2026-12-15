-- ── SALA LILÁS (Secretaria da Mulher, 15/12/2026) ──
-- Pedido do Ricardo: card de lançamentos "Sala Lilás" dentro da Secretaria da Mulher com
--  • NOTIFICAÇÕES COMPULSÓRIAS: ficha preenchida pela enfermagem/médicos (modelo da ficha SINAN de violência
--    interpessoal/autoprovocada) = item do grupo; nº SINAN, situação (Registrada, Conferida, Encaminhada) e anexos.
--  • ENCAMINHAMENTOS: cada encaminhamento = subitem da notificação, para uma secretaria; cada secretaria tem
--    e-mails cadastrados aqui e o aviso sai por e-mail automaticamente.
-- O e-mail leva só o mínimo (protocolo, serviço solicitado e link do sistema, que pede login): os dados da
-- vítima nunca saem por e-mail. O envio automático nasce DESLIGADO (sala_lilas_config.envio_auto = false):
-- enquanto estiver desligado o encaminhamento fica só registrado.

-- 1) grupo SALA LILÁS na mesma secretaria das MULHERES CADASTRADAS (herda as permissões da Secretaria da Mulher)
insert into public.atividades (id, name, description, observacao, icon, color, extra_fields, order_num, controle_pendencias, demanda_secretaria_id, created_at, updated_at)
select 'mulher-sala-lilas', 'SALA LILÁS', 'Notificações compulsórias (SINAN) e encaminhamentos às secretarias', '', '🟣', '#7C3AED',
       jsonb_build_object('modulo', 'atendimentos', 'sala_lilas', 1, 'items_view_mode', 'list', 'subitems_view_mode', 'list', 'show_table', 0),
       coalesce(a.order_num, 0) + 2, 0, a.demanda_secretaria_id, now(), now()
  from public.atividades a
 where a.id = '7665247b-610b-41d8-94cd-5b0f9c89155a'
   and not exists (select 1 from public.atividades where id = 'mulher-sala-lilas');

-- 2) quem pode ver e mexer: administradores ou quem tem acesso ao grupo SALA LILÁS
create or replace function public.pms_sala_lilas_pode() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pms_user_is_admin() or exists (
    select 1 from public.atividades a
     where public.pms_jsonobj(a.extra_fields)->>'sala_lilas' = '1'
       and a.id = any(public.pms_my_group_ids()));
$$;

-- 3) e-mails de cada secretaria que recebe encaminhamentos
create table if not exists public.sala_lilas_destinos (
  secretaria_id text primary key references public.secretarias(id) on delete cascade,
  emails text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by text default auth.uid()::text,
  updated_by_name text
);
alter table public.sala_lilas_destinos enable row level security;
drop policy if exists sala_lilas_destinos_ler on public.sala_lilas_destinos;
create policy sala_lilas_destinos_ler on public.sala_lilas_destinos for select to authenticated using ((select public.pms_sala_lilas_pode()));
drop policy if exists sala_lilas_destinos_incluir on public.sala_lilas_destinos;
create policy sala_lilas_destinos_incluir on public.sala_lilas_destinos for insert to authenticated with check ((select public.pms_sala_lilas_pode()));
drop policy if exists sala_lilas_destinos_alterar on public.sala_lilas_destinos;
create policy sala_lilas_destinos_alterar on public.sala_lilas_destinos for update to authenticated using ((select public.pms_sala_lilas_pode())) with check ((select public.pms_sala_lilas_pode()));
drop policy if exists sala_lilas_destinos_apagar on public.sala_lilas_destinos;
create policy sala_lilas_destinos_apagar on public.sala_lilas_destinos for delete to authenticated using ((select public.pms_sala_lilas_pode()));

-- 4) chave geral do envio automático (uma linha só)
create table if not exists public.sala_lilas_config (
  id integer primary key default 1 check (id = 1),
  envio_auto boolean not null default false,
  contato_retorno text not null default 'Secretaria da Mulher de Sertânia',
  updated_at timestamptz not null default now(),
  updated_by_name text
);
insert into public.sala_lilas_config (id) values (1) on conflict (id) do nothing;
alter table public.sala_lilas_config enable row level security;
drop policy if exists sala_lilas_config_ler on public.sala_lilas_config;
create policy sala_lilas_config_ler on public.sala_lilas_config for select to authenticated using ((select public.pms_sala_lilas_pode()));
drop policy if exists sala_lilas_config_alterar on public.sala_lilas_config;
create policy sala_lilas_config_alterar on public.sala_lilas_config for update to authenticated using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));

-- 5) fila/histórico dos avisos por e-mail (um por encaminhamento); escrita só pelas funções abaixo
create table if not exists public.sala_lilas_envios (
  id uuid primary key default gen_random_uuid(),
  encaminhamento_id text not null unique,
  notificacao_id text,
  secretaria_id text,
  secretaria_nome text,
  protocolo text not null,
  servico text,
  emails text[] not null default '{}',
  situacao text not null default 'registrado' check (situacao in ('registrado', 'pendente', 'enviando', 'enviado', 'falhou', 'sem_email')),
  tentativas integer not null default 0,
  erro text,
  enviado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text default auth.uid()::text,
  created_by_name text
);
create index if not exists sala_lilas_envios_pend on public.sala_lilas_envios (situacao) where situacao = 'pendente';
alter table public.sala_lilas_envios enable row level security;
drop policy if exists sala_lilas_envios_ler on public.sala_lilas_envios;
create policy sala_lilas_envios_ler on public.sala_lilas_envios for select to authenticated using ((select public.pms_sala_lilas_pode()));

revoke all on public.sala_lilas_destinos, public.sala_lilas_config, public.sala_lilas_envios from anon, public;
grant select, insert, update, delete on public.sala_lilas_destinos to authenticated;
grant select, update on public.sala_lilas_config to authenticated;
grant select on public.sala_lilas_envios to authenticated;
grant all on public.sala_lilas_destinos, public.sala_lilas_config, public.sala_lilas_envios to service_role;

-- 6) registra (ou atualiza) o aviso de um encaminhamento. Com o envio automático desligado fica "registrado";
--    ligado vira "pendente" e o cron manda. Sem e-mail cadastrado para a secretaria fica "sem_email".
create or replace function public.pms_sala_lilas_registrar_envio(p_sub text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; e jsonb; sec_id text; sec_nome text; mails text[]; auto boolean; sit text; atual record; nome text;
begin
  if not public.pms_sala_lilas_pode() then raise exception 'sem acesso à Sala Lilás'; end if;
  select x.id::text as id, x.item_id::text as item_id, x.atividade_id::text as atividade_id, x.extra_fields
    into s from public.subitems x where x.id::text = p_sub;
  if s.id is null then raise exception 'encaminhamento não encontrado'; end if;
  if not exists (select 1 from public.atividades a where a.id = s.atividade_id and public.pms_jsonobj(a.extra_fields)->>'sala_lilas' = '1') then
    raise exception 'este registro não é da Sala Lilás';
  end if;
  e := public.pms_jsonobj(s.extra_fields);
  sec_id := nullif(e->>'_sl_secretaria_id', '');
  select sc.name into sec_nome from public.secretarias sc where sc.id = sec_id;
  sec_nome := coalesce(sec_nome, nullif(e->>'Secretaria de destino', ''), 'Secretaria');
  select coalesce(d.emails, '{}') into mails from public.sala_lilas_destinos d where d.secretaria_id = sec_id;
  mails := coalesce(mails, '{}');
  select c.envio_auto into auto from public.sala_lilas_config c where c.id = 1;
  select u.display_name into nome from public.users u where u.id = (select auth.uid())::text;
  select * into atual from public.sala_lilas_envios v where v.encaminhamento_id = s.id;
  if atual.situacao = 'enviado' then return jsonb_build_object('ok', true, 'situacao', 'enviado', 'protocolo', atual.protocolo); end if;
  sit := case when cardinality(mails) = 0 then 'sem_email' when coalesce(auto, false) then 'pendente' else 'registrado' end;
  insert into public.sala_lilas_envios as v (encaminhamento_id, notificacao_id, secretaria_id, secretaria_nome, protocolo, servico, emails, situacao, created_by_name)
  values (s.id, s.item_id, sec_id, sec_nome,
          'SL-' || to_char(now() at time zone 'America/Recife', 'YYMMDD') || '-' || upper(substr(md5(s.id), 1, 4)),
          nullif(e->>'Serviço solicitado', ''), mails, sit, nome)
  on conflict (encaminhamento_id) do update
     set secretaria_id = excluded.secretaria_id, secretaria_nome = excluded.secretaria_nome, servico = excluded.servico,
         emails = excluded.emails, situacao = excluded.situacao, erro = null, updated_at = now();
  select * into atual from public.sala_lilas_envios v where v.encaminhamento_id = s.id;
  return jsonb_build_object('ok', true, 'situacao', atual.situacao, 'protocolo', atual.protocolo, 'emails', to_jsonb(atual.emails));
end $$;
revoke all on function public.pms_sala_lilas_registrar_envio(text) from public, anon;
grant execute on function public.pms_sala_lilas_registrar_envio(text) to authenticated, service_role;
revoke all on function public.pms_sala_lilas_pode() from public, anon;
grant execute on function public.pms_sala_lilas_pode() to authenticated, service_role;

-- 7) cron: a cada minuto, só chama a função de e-mail quando o envio automático está LIGADO e há pendentes
create or replace function public.pms_sala_lilas_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.sala_lilas_config c where c.id = 1 and c.envio_auto)
     and exists (select 1 from public.sala_lilas_envios v where v.situacao = 'pendente') then
    perform net.http_post(
      url := 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/sala-lilas-email',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'whatsapp_cron_secret')),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 60000);
  end if;
end $$;
revoke all on function public.pms_sala_lilas_tick() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'sala-lilas-email') then perform cron.unschedule('sala-lilas-email'); end if;
  perform cron.schedule('sala-lilas-email', '* * * * *', 'select public.pms_sala_lilas_tick()');
end $$;
