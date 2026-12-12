-- Resumos diário, semanal e mensal no Telegram, por pessoa.
-- Cada destinatário escolhe como recebe (modo): 'cada' = um aviso a cada lançamento (como antes),
-- 'resumo' = só os resumos, 'ambos' = os dois. Também escolhe quais resumos quer e o alcance:
-- todas as secretarias ou só as secretarias/grupos marcados (secretaria_ids / grupo_ids).
-- Os horários ficam em aviso_resumos_config (uma linha, editada no painel 🔔 Avisos).
-- A cada 5 minutos o pg_cron confere, só no banco, se algum resumo venceu; a função
-- avisos-resumos só é chamada quando há resumo para mandar.
-- Nada existente é apagado: só colunas e tabelas novas; quem já recebe continua igual ('cada').

alter table public.whatsapp_recipients
  add column if not exists modo text not null default 'cada',
  add column if not exists resumo_diario boolean not null default true,
  add column if not exists resumo_semanal boolean not null default true,
  add column if not exists resumo_mensal boolean not null default true,
  add column if not exists secretaria_ids text[] not null default '{}',
  add column if not exists grupo_ids text[] not null default '{}';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'whatsapp_recipients_modo_check') then
    alter table public.whatsapp_recipients add constraint whatsapp_recipients_modo_check check (modo in ('cada', 'resumo', 'ambos'));
  end if;
end $$;

-- O alcance antigo (uma secretaria ou um grupo) passa também para as listas novas.
update public.whatsapp_recipients set secretaria_ids = array[escopo_id]
  where escopo = 'secretaria' and escopo_id is not null and secretaria_ids = '{}';
update public.whatsapp_recipients set grupo_ids = array[escopo_id]
  where escopo = 'grupo' and escopo_id is not null and grupo_ids = '{}';

grant select (modo, resumo_diario, resumo_semanal, resumo_mensal, secretaria_ids, grupo_ids) on public.whatsapp_recipients to authenticated;
grant insert (modo, resumo_diario, resumo_semanal, resumo_mensal, secretaria_ids, grupo_ids) on public.whatsapp_recipients to authenticated;
grant update (modo, resumo_diario, resumo_semanal, resumo_mensal, secretaria_ids, grupo_ids) on public.whatsapp_recipients to authenticated;

-- Um lançamento (secretaria + grupo) está no alcance do destinatário? Reaproveitável por outras funções
-- (ex.: relatórios pedidos pelo bot). Vazio nas duas listas e escopo diferente de 'todos' = alcance antigo.
create or replace function public.pms_aviso_no_alcance(p_recipient uuid, p_secretaria text, p_grupo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.escopo = 'todos'
      or (p_secretaria is not null and p_secretaria = any (r.secretaria_ids))
      or (p_grupo is not null and p_grupo = any (r.grupo_ids))
      or (cardinality(r.secretaria_ids) = 0 and cardinality(r.grupo_ids) = 0 and r.escopo_id in (p_secretaria, p_grupo))
    from public.whatsapp_recipients r where r.id = p_recipient), false);
$$;
revoke all on function public.pms_aviso_no_alcance(uuid, text, text) from public, anon, authenticated;
grant execute on function public.pms_aviso_no_alcance(uuid, text, text) to service_role;

-- Horários (fuso de Recife). semanal_dia: 0 = domingo … 5 = sexta … 6 = sábado. Mensal = último dia do mês.
create table if not exists public.aviso_resumos_config (
  id smallint primary key default 1 check (id = 1),
  diario_ativo boolean not null default true,
  diario_hora time not null default '18:00',
  semanal_ativo boolean not null default true,
  semanal_dia smallint not null default 5 check (semanal_dia between 0 and 6),
  semanal_hora time not null default '17:00',
  mensal_ativo boolean not null default true,
  mensal_hora time not null default '17:00',
  enviar_sem_movimento boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.aviso_resumos_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.aviso_resumos_execucoes (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('diario', 'semanal', 'mensal')),
  periodo text not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  criado_em timestamptz not null default now(),
  enviados integer not null default 0,
  falhas integer not null default 0,
  unique (tipo, periodo)
);

alter table public.aviso_resumos_config enable row level security;
alter table public.aviso_resumos_execucoes enable row level security;
drop policy if exists aviso_resumos_config_admin on public.aviso_resumos_config;
create policy aviso_resumos_config_admin on public.aviso_resumos_config for all to authenticated
  using ((select public.pms_user_is_admin())) with check ((select public.pms_user_is_admin()));
drop policy if exists aviso_resumos_execucoes_admin on public.aviso_resumos_execucoes;
create policy aviso_resumos_execucoes_admin on public.aviso_resumos_execucoes for select to authenticated
  using ((select public.pms_user_is_admin()));
revoke all on public.aviso_resumos_config, public.aviso_resumos_execucoes from anon, authenticated;
grant select, update on public.aviso_resumos_config to authenticated;
grant select on public.aviso_resumos_execucoes to authenticated;

-- Quais resumos venceram agora e ainda não saíram (e têm alguém para receber).
create or replace function public.pms_resumos_pendentes() returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.aviso_resumos_config;
  agora timestamp := now() at time zone 'America/Recife';
  hoje date := (now() at time zone 'America/Recife')::date;
  v_out text[] := array[]::text[];
begin
  select * into c from public.aviso_resumos_config where id = 1;
  if not found then return v_out; end if;
  if c.diario_ativo and agora::time >= c.diario_hora
     and not exists (select 1 from public.aviso_resumos_execucoes e where e.tipo = 'diario' and e.periodo = hoje::text)
     and exists (select 1 from public.whatsapp_recipients r where r.ativo and r.modo in ('resumo', 'ambos') and r.resumo_diario) then
    v_out := array_append(v_out, 'diario');
  end if;
  if c.semanal_ativo and extract(dow from hoje) = c.semanal_dia and agora::time >= c.semanal_hora
     and not exists (select 1 from public.aviso_resumos_execucoes e where e.tipo = 'semanal' and e.periodo = hoje::text)
     and exists (select 1 from public.whatsapp_recipients r where r.ativo and r.modo in ('resumo', 'ambos') and r.resumo_semanal) then
    v_out := array_append(v_out, 'semanal');
  end if;
  if c.mensal_ativo and extract(day from hoje + 1) = 1 and agora::time >= c.mensal_hora
     and not exists (select 1 from public.aviso_resumos_execucoes e where e.tipo = 'mensal' and e.periodo = to_char(hoje, 'YYYY-MM'))
     and exists (select 1 from public.whatsapp_recipients r where r.ativo and r.modo in ('resumo', 'ambos') and r.resumo_mensal) then
    v_out := array_append(v_out, 'mensal');
  end if;
  return v_out;
end $$;

-- Período coberto por um resumo: desde o resumo anterior do mesmo tipo (nada fica de fora entre um
-- envio e outro) ou, sem anterior recente, desde o início natural (dia, últimos 7 dias, mês).
-- p_reservar = true marca o período como enviado (só se estiver vencido); devolve null se já foi.
create or replace function public.pms_resumo_janela(p_tipo text, p_reservar boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  tz constant text := 'America/Recife';
  hoje date := (now() at time zone tz)::date;
  v_periodo text := case p_tipo when 'mensal' then to_char(hoje, 'YYYY-MM') else hoje::text end;
  v_natural timestamptz := case p_tipo
    when 'diario' then hoje::timestamp at time zone tz
    when 'semanal' then (hoje - 6)::timestamp at time zone tz
    when 'mensal' then date_trunc('month', hoje)::timestamp at time zone tz end;
  limite interval := case p_tipo when 'diario' then interval '36 hours' when 'semanal' then interval '8 days' else interval '32 days' end;
  anterior timestamptz;
  ini timestamptz;
  novo_id bigint;
begin
  if v_natural is null then raise exception 'tipo de resumo inválido'; end if;
  select max(e.fim) into anterior from public.aviso_resumos_execucoes e where e.tipo = p_tipo and e.periodo <> v_periodo;
  ini := case when anterior is not null and anterior > now() - limite then anterior else v_natural end;
  if p_reservar then
    if not (p_tipo = any (public.pms_resumos_pendentes())) then return null; end if;
    insert into public.aviso_resumos_execucoes (tipo, periodo, inicio, fim) values (p_tipo, v_periodo, ini, now())
      on conflict (tipo, periodo) do nothing returning id into novo_id;
    if novo_id is null then return null; end if;
  end if;
  return jsonb_build_object('id', novo_id, 'tipo', p_tipo, 'periodo', v_periodo, 'inicio', ini, 'fim', now(),
    'anterior_inicio', ini - (now() - ini));
end $$;

-- Lançamentos com movimento no período: novos (criados), atualizados (mudança visível registrada na
-- fila de avisos) e concluídos. Uma linha por lançamento, já com secretaria, grupo e área.
create or replace function public.pms_resumo_registros(p_inicio timestamptz, p_fim timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as (
    select 'items'::text t, i.id, i.description d, i.atividade_id g, i.secretaria_id s_own, i.concluded, i.created_at,
           i.created_by_name, i.updated_by_name from public.items i
    union all
    select 'subitems', s.id, s.description, coalesce(s.atividade_id, i.atividade_id), coalesce(s.secretaria_id, i.secretaria_id), s.concluded, s.created_at,
           s.created_by_name, s.updated_by_name from public.subitems s left join public.items i on i.id = s.item_id
  ),
  ev as (
    select o.tabela t, o.registro_id id, bool_or(coalesce(o.antes->>'concluded', '0') <> '1') estava_aberto,
           (array_agg(o.autor order by o.id desc))[1] autor
    from public.whatsapp_outbox o
    where o.created_at >= p_inicio and o.created_at < p_fim and o.operacao = 'update'
      and coalesce(o.detalhe, '') <> 'Sem mudança relevante.'
    group by 1, 2
  ),
  mov as (
    select b.*, (b.created_at >= p_inicio and b.created_at < p_fim) novo, ev.estava_aberto, ev.autor ev_autor, ev.id is not null tem_ev
    from base b left join ev on ev.t = b.t and ev.id = b.id
    where (b.created_at >= p_inicio and b.created_at < p_fim) or ev.id is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      't', m.t, 'id', m.id, 'd', left(coalesce(m.d, ''), 140), 'g', m.g, 'gn', a.name,
      's', coalesce(m.s_own, a.demanda_secretaria_id), 'sn', sec.name,
      'm', case when a.id is null then null else public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao) end,
      'novo', m.novo,
      'atualizado', (not m.novo and m.tem_ev),
      'concluido', coalesce(m.concluded, 0) = 1 and (m.novo or coalesce(m.estava_aberto, false)),
      'autor', case when m.novo then coalesce(m.created_by_name, m.updated_by_name) else coalesce(m.ev_autor, m.updated_by_name) end,
      'em', m.created_at) order by m.created_at desc), '[]'::jsonb)
  from mov m
  left join public.atividades a on a.id = m.g
  left join public.secretarias sec on sec.id = coalesce(m.s_own, a.demanda_secretaria_id);
$$;

-- Situação atual: lançamentos abertos com prazo vencido, somados por secretaria e grupo.
create or replace function public.pms_resumo_atrasados() returns jsonb
language sql stable security definer set search_path = '' as $$
  with x as (
    select i.atividade_id g, i.secretaria_id s_own from public.items i
     where i.deadline_date < now() and coalesce(i.concluded, 0) <> 1
    union all
    select coalesce(s.atividade_id, i.atividade_id), coalesce(s.secretaria_id, i.secretaria_id)
      from public.subitems s left join public.items i on i.id = s.item_id
     where s.deadline_date < now() and coalesce(s.concluded, 0) <> 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('g', q.g, 's', q.s, 'n', q.n)), '[]'::jsonb) from (
    select x.g, coalesce(x.s_own, a.demanda_secretaria_id) s, count(*) n
      from x left join public.atividades a on a.id = x.g group by 1, 2) q;
$$;

-- Quantos lançamentos novos houve num período (para comparar com o período anterior).
create or replace function public.pms_resumo_novos(p_inicio timestamptz, p_fim timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with x as (
    select i.atividade_id g, i.secretaria_id s_own from public.items i where i.created_at >= p_inicio and i.created_at < p_fim
    union all
    select coalesce(s.atividade_id, i.atividade_id), coalesce(s.secretaria_id, i.secretaria_id)
      from public.subitems s left join public.items i on i.id = s.item_id where s.created_at >= p_inicio and s.created_at < p_fim
  )
  select coalesce(jsonb_agg(jsonb_build_object('g', q.g, 's', q.s, 'n', q.n)), '[]'::jsonb) from (
    select x.g, coalesce(x.s_own, a.demanda_secretaria_id) s, count(*) n
      from x left join public.atividades a on a.id = x.g group by 1, 2) q;
$$;

revoke all on function public.pms_resumos_pendentes() from public, anon, authenticated;
revoke all on function public.pms_resumo_janela(text, boolean) from public, anon, authenticated;
revoke all on function public.pms_resumo_registros(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.pms_resumo_atrasados() from public, anon, authenticated;
revoke all on function public.pms_resumo_novos(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.pms_resumos_pendentes(), public.pms_resumo_janela(text, boolean),
  public.pms_resumo_registros(timestamptz, timestamptz), public.pms_resumo_atrasados(),
  public.pms_resumo_novos(timestamptz, timestamptz) to service_role;

-- A cada 5 minutos: só chama a função quando algum resumo venceu (consulta leve no banco).
create or replace function public.pms_resumos_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(public.pms_resumos_pendentes()) > 0 then
    perform net.http_post(
      url := 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/avisos-resumos',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'whatsapp_cron_secret')),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 120000);
  end if;
end $$;
revoke all on function public.pms_resumos_tick() from public, anon, authenticated;

select cron.unschedule('avisos-resumos') where exists (select 1 from cron.job where jobname = 'avisos-resumos');
select cron.schedule('avisos-resumos', '*/5 * * * *', 'select public.pms_resumos_tick()');
