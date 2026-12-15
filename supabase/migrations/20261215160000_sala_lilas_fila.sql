-- ── SALA LILÁS: fila automática sem perder nada (15/12/2026, Ricardo disse sim ao envio automático) ──
-- • Encaminhamento para secretaria ainda sem e-mail fica "sem_email" (esperando). Quando alguém cadastra
--   ou corrige os e-mails dessa secretaria na aba ✉️, os avisos dela entram na fila sozinhos.
-- • Ao ligar o envio automático, o que estava só "registrado" (e tem e-mail) entra na fila.
-- • O cron só chama a função de e-mail quando há fila, o envio está ligado e o e-mail remetente do site
--   (Usuários e acessos › ✉️ E-mail) está configurado; até lá os avisos esperam, sem se perder.

create or replace function public.pms_sala_lilas_destino_mudou() returns trigger
language plpgsql security definer set search_path = '' as $$
declare auto boolean;
begin
  select c.envio_auto into auto from public.sala_lilas_config c where c.id = 1;
  update public.sala_lilas_envios v
     set emails = new.emails,
         situacao = case when cardinality(new.emails) = 0 then 'sem_email' when coalesce(auto, false) then 'pendente' else 'registrado' end,
         tentativas = case when v.situacao = 'falhou' then 0 else v.tentativas end,
         erro = null, updated_at = now()
   where v.secretaria_id = new.secretaria_id
     and v.situacao in ('sem_email', 'registrado', 'pendente', 'falhou');
  return new;
end $$;
drop trigger if exists sala_lilas_destino_mudou on public.sala_lilas_destinos;
create trigger sala_lilas_destino_mudou after insert or update of emails on public.sala_lilas_destinos
  for each row execute function public.pms_sala_lilas_destino_mudou();

create or replace function public.pms_sala_lilas_destino_apagado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.sala_lilas_envios v set emails = '{}', situacao = 'sem_email', updated_at = now()
   where v.secretaria_id = old.secretaria_id and v.situacao in ('registrado', 'pendente', 'falhou');
  return old;
end $$;
drop trigger if exists sala_lilas_destino_apagado on public.sala_lilas_destinos;
create trigger sala_lilas_destino_apagado after delete on public.sala_lilas_destinos
  for each row execute function public.pms_sala_lilas_destino_apagado();

create or replace function public.pms_sala_lilas_config_mudou() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.envio_auto and not coalesce(old.envio_auto, false) then
    update public.sala_lilas_envios v set situacao = 'pendente', updated_at = now()
     where v.situacao = 'registrado' and cardinality(v.emails) > 0;
  elsif not new.envio_auto and coalesce(old.envio_auto, false) then
    update public.sala_lilas_envios v set situacao = 'registrado', updated_at = now() where v.situacao = 'pendente';
  end if;
  return new;
end $$;
drop trigger if exists sala_lilas_config_mudou on public.sala_lilas_config;
create trigger sala_lilas_config_mudou after update of envio_auto on public.sala_lilas_config
  for each row execute function public.pms_sala_lilas_config_mudou();

revoke all on function public.pms_sala_lilas_destino_mudou() from public, anon, authenticated;
revoke all on function public.pms_sala_lilas_destino_apagado() from public, anon, authenticated;
revoke all on function public.pms_sala_lilas_config_mudou() from public, anon, authenticated;

-- e-mail remetente do site configurado? (a tela avisa quando falta; não revela nada da conta)
create or replace function public.pms_sala_lilas_smtp_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.pms_sala_lilas_pode() and exists (
    select 1 from public.mail_settings m where m.id = 1 and coalesce(m.smtp_user, '') <> '')
    and exists (select 1 from vault.secrets s where s.name = 'smtp_password');
$$;
revoke all on function public.pms_sala_lilas_smtp_ok() from public, anon;
grant execute on function public.pms_sala_lilas_smtp_ok() to authenticated, service_role;

create or replace function public.pms_sala_lilas_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.sala_lilas_config c where c.id = 1 and c.envio_auto)
     and exists (select 1 from public.sala_lilas_envios v where v.situacao = 'pendente')
     and exists (select 1 from public.mail_settings m where m.id = 1 and coalesce(m.smtp_user, '') <> '') then
    perform net.http_post(
      url := 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/sala-lilas-email',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'whatsapp_cron_secret')),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 60000);
  end if;
end $$;
revoke all on function public.pms_sala_lilas_tick() from public, anon, authenticated;
