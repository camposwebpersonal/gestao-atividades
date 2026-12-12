-- Avisos pelo bot do Telegram: cada destinatário ganha um código de ativação (link t.me/<bot>?start=<código>).
-- Quando a pessoa toca em Iniciar, a função whatsapp-notify guarda o chat_id do Telegram.
alter table public.whatsapp_recipients
  add column if not exists telegram_code text not null default encode(extensions.gen_random_bytes(12), 'hex'),
  add column if not exists telegram_chat_id text;
alter table public.whatsapp_recipients
  add column if not exists telegram_ok boolean generated always as (coalesce(length(trim(telegram_chat_id)), 0) > 0) stored;
create unique index if not exists whatsapp_recipients_telegram_code_idx on public.whatsapp_recipients (telegram_code);

-- O navegador (só administradores, pela RLS) vê o código e se já ativou; o chat_id fica só no servidor.
grant select (telegram_code, telegram_ok) on public.whatsapp_recipients to authenticated;
