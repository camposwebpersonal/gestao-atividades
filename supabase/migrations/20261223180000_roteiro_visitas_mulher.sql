-- 🗺️ Roteiro de visitas da semana da Secretaria da Mulher (Ricardo, 23/12/2026): toda segunda o PEPE manda pelo Telegram
-- o PDF com as mulheres acompanhadas a visitar na semana (zona urbana e zona rural, até 10 cada). Só recebe quem está no
-- painel Avisos do Telegram com o roteiro ligado e cujo login do site tem acesso à Secretaria da Mulher (o bot confere).
alter table public.whatsapp_recipients add column if not exists roteiro_visitas boolean not null default false;
comment on column public.whatsapp_recipients.roteiro_visitas is 'Recebe toda segunda o roteiro de visitas da semana da Secretaria da Mulher (PDF sigiloso; o bot confere o acesso do login).';

-- Toda segunda às 7h de Recife (10h UTC). A função manda uma vez por pessoa por semana (pms_bot_alertas).
select cron.unschedule('roteiro-visitas-mulher') where exists (select 1 from cron.job where jobname = 'roteiro-visitas-mulher');
select cron.schedule('roteiro-visitas-mulher', '0 10 * * 1',
  $c$select net.http_post(url := 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/telegram-bot?roteiro=1', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 120000)$c$);
