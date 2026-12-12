-- Relatórios pelo bot do Telegram: quem recebe os avisos pode pedir ao bot um relatório (texto ou PDF).
-- Só acrescenta tabelas novas; nada existente é alterado ou apagado.

-- Conversa em andamento de cada chat (o que já foi escolhido: secretaria, espaço, período).
-- Usada só pela função telegram-bot (service_role); o navegador não lê nem grava.
create table if not exists public.telegram_bot_state (
  chat_id text primary key,
  recipient_id uuid references public.whatsapp_recipients(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.telegram_bot_state enable row level security;
revoke all on public.telegram_bot_state from anon, authenticated;

-- Registro de cada relatório pedido (quem pediu, o quê, quantos lançamentos, se deu certo).
create table if not exists public.telegram_relatorios_log (
  id bigint generated always as identity primary key,
  recipient_id uuid references public.whatsapp_recipients(id) on delete set null,
  nome text,
  titulo text,
  periodo text,
  formato text,
  linhas integer,
  status text not null default 'enviado',
  detalhe text,
  created_at timestamptz not null default now()
);
create index if not exists telegram_relatorios_log_created_idx on public.telegram_relatorios_log (created_at desc);
create index if not exists telegram_relatorios_log_recipient_idx on public.telegram_relatorios_log (recipient_id);
alter table public.telegram_relatorios_log enable row level security;
revoke all on public.telegram_relatorios_log from anon, authenticated;
create policy telegram_relatorios_log_admin on public.telegram_relatorios_log for select to authenticated
  using ((select public.pms_user_is_admin()));
grant select on public.telegram_relatorios_log to authenticated;
create index if not exists telegram_bot_state_recipient_idx on public.telegram_bot_state (recipient_id);
