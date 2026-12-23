-- ── SALA LILÁS: excluir lançamentos (23/12/2026, pedido do Ricardo) ──
-- Notificações e encaminhamentos excluídos vão para a lixeira do sistema (trash_items) e podem ser restaurados.
-- Ao excluir um encaminhamento, o aviso de e-mail que ainda não saiu é CANCELADO (não sai e-mail de algo excluído);
-- o histórico do que já foi enviado fica. Se o encaminhamento for restaurado da lixeira, o aviso volta para a fila.
alter table public.sala_lilas_envios drop constraint if exists sala_lilas_envios_situacao_check;
alter table public.sala_lilas_envios add constraint sala_lilas_envios_situacao_check
  check (situacao in ('registrado', 'pendente', 'enviando', 'enviado', 'falhou', 'sem_email', 'cancelado'));

create or replace function public.pms_sala_lilas_sub_excluido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.sala_lilas_envios v set situacao = 'cancelado', updated_at = now()
   where v.encaminhamento_id = old.id::text and v.situacao <> 'enviado';
  return old;
end $$;
drop trigger if exists sala_lilas_sub_excluido on public.subitems;
create trigger sala_lilas_sub_excluido after delete on public.subitems
  for each row execute function public.pms_sala_lilas_sub_excluido();

create or replace function public.pms_sala_lilas_sub_restaurado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare auto boolean;
begin
  if exists (select 1 from public.sala_lilas_envios v where v.encaminhamento_id = new.id::text and v.situacao = 'cancelado') then
    select c.envio_auto into auto from public.sala_lilas_config c where c.id = 1;
    update public.sala_lilas_envios v
       set emails = coalesce((select d.emails from public.sala_lilas_destinos d where d.secretaria_id = v.secretaria_id), '{}'),
           updated_at = now()
     where v.encaminhamento_id = new.id::text;
    update public.sala_lilas_envios v
       set situacao = case when cardinality(v.emails) = 0 then 'sem_email' when coalesce(auto, false) then 'pendente' else 'registrado' end
     where v.encaminhamento_id = new.id::text and v.situacao = 'cancelado';
  end if;
  return new;
end $$;
drop trigger if exists sala_lilas_sub_restaurado on public.subitems;
create trigger sala_lilas_sub_restaurado after insert on public.subitems
  for each row execute function public.pms_sala_lilas_sub_restaurado();

revoke all on function public.pms_sala_lilas_sub_excluido() from public, anon, authenticated;
revoke all on function public.pms_sala_lilas_sub_restaurado() from public, anon, authenticated;
