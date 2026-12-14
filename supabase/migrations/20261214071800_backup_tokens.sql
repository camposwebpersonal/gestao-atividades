-- Backup semanal (GitHub Actions → Dropbox): senha de uso único para baixar os arquivos dos
-- buckets PRIVADOS (ex.: anexos). O fluxo, que já tem acesso ao banco, grava aqui só o hash de
-- uma senha aleatória e chama a Edge Function backup-arquivos com ela; a função confere e apaga
-- a senha (vale 15 minutos, uma vez) e devolve links assinados de curta duração.
create table if not exists public.backup_tokens (
  token_hash text primary key,
  created_at timestamptz not null default now()
);
alter table public.backup_tokens enable row level security;
revoke all on public.backup_tokens from anon, authenticated;

create or replace function public.backup_consume_token(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare ok boolean;
begin
  delete from public.backup_tokens where created_at < now() - interval '1 day';
  delete from public.backup_tokens
   where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
     and created_at > now() - interval '15 minutes'
  returning true into ok;
  return coalesce(ok, false);
end;
$$;

create or replace function public.backup_private_objects()
returns table (bucket_id text, name text)
language sql
security definer
set search_path = ''
stable
as $$
  select o.bucket_id, o.name
    from storage.objects o
    join storage.buckets b on b.id = o.bucket_id
   where not b.public and o.name is not null
   order by 1, 2;
$$;

revoke all on function public.backup_consume_token(text) from public, anon, authenticated;
revoke all on function public.backup_private_objects() from public, anon, authenticated;
grant execute on function public.backup_consume_token(text) to service_role;
grant execute on function public.backup_private_objects() to service_role;
