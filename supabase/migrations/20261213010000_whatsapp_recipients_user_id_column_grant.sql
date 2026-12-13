-- O painel Avisos Telegram lê e grava o login do site de cada destinatário.
-- A tabela usa permissões por coluna; faltava a coluna user_id. A política whatsapp_recipients_admin (só administrador) continua valendo.
grant select (user_id), insert (user_id), update (user_id) on public.whatsapp_recipients to authenticated;
