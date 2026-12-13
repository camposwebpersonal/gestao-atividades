-- Aviso no Telegram do Ricardo quando o espaço do plano grátis passa de 70% (só acrescenta; nada existente muda).
create table if not exists public.pms_bot_alertas (
  chave text primary key,
  nivel int not null default 0,
  enviado_em timestamptz not null default now()
);
alter table public.pms_bot_alertas enable row level security;
revoke all on table public.pms_bot_alertas from anon, authenticated;

-- Quanto ocupam os arquivos (todos os buckets) e o banco, em bytes.
create or replace function public.pms_armazenamento_uso()
returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object(
    'arquivos', coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o), 0),
    'banco', pg_database_size(current_database()));
$$;
revoke all on function public.pms_armazenamento_uso() from public, anon, authenticated;
grant execute on function public.pms_armazenamento_uso() to service_role;

-- Uma vez por dia, às 8h de Recife (11h UTC). A função só avisa quando passa de 70%.
select cron.unschedule('alerta-armazenamento') where exists (select 1 from cron.job where jobname = 'alerta-armazenamento');
select cron.schedule('alerta-armazenamento', '0 11 * * *',
  $c$select net.http_post(url := 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/telegram-bot?armazenamento=1', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 30000)$c$);
