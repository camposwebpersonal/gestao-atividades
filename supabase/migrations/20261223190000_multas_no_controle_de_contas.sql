-- Multas de trânsito no Controle de contas (pedido do Ricardo, 23/12/2026: "tem que aparecer tudo no controle de contas,
-- tudo que for de pagar para o setor financeiro"). Cada multa do grupo com controle_multas = 1 ganha um espelho no
-- Controle de contas: grupo "MULTAS DE TRÂNSITO (FROTA)", um local por veículo (com a secretaria da multa em
-- "Unidade Vinculada") e uma conta do tipo "Multa". Quem manda é a multa: mudou a multa, o espelho acompanha;
-- cancelada ou apagada, o espelho sai. Marcar a conta como paga (ou desfazer) no Controle de contas atualiza a multa.

create or replace function public.pms_jsonb_obj(v jsonb) returns jsonb language sql immutable as $$
  select case jsonb_typeof(v) when 'object' then v when 'string' then coalesce((v #>> '{}')::jsonb, '{}'::jsonb) else '{}'::jsonb end
$$;

create or replace function public.pms_num_br(t text) returns numeric language sql immutable as $$
  select coalesce(nullif(regexp_replace(case when coalesce(t, '') like '%,%' then replace(replace(t, '.', ''), ',', '.') else coalesce(t, '') end, '[^0-9.]', '', 'g'), '')::numeric, 0)
$$;

create or replace function public.pms_cc_id() returns text language sql stable as $$
  select id from public.atividades where upper(name) = 'CONTROLE DE CONTAS' order by created_at nulls last, id limit 1
$$;

create or replace function public.pms_cc_multa_espelho(p_id text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r public.items%rowtype; e jsonb; cc text := public.pms_cc_id(); cat text := 'cc-multas-transito';
  placa text; veic text; sec text; sit text; loc text; v numeric; vp numeric; pago boolean; dt text; mes text; auto text; orgao text;
begin
  perform set_config('pms.whatsapp_off', 'on', true);
  select * into r from public.items where id = p_id;
  if not found or cc is null or not exists (select 1 from public.atividades a where a.id = r.atividade_id and public.pms_jsonb_obj(a.extra_fields)->>'controle_multas' in ('1', 'true')) then
    delete from public.contas where id = 'multa-' || p_id; return;
  end if;
  e := public.pms_jsonb_obj(r.extra_fields);
  sit := coalesce(nullif(e->>'Situação', ''), 'Em aberto');
  if sit = 'Cancelada' then delete from public.contas where id = 'multa-' || p_id; return; end if;
  placa := upper(regexp_replace(coalesce(e->>'Placa', ''), '[^A-Za-z0-9]', '', 'g')); if placa = '' then placa := 'SEM PLACA'; end if;
  veic := upper(coalesce(nullif(trim(e->>'Veículo'), ''), 'VEÍCULO'));
  sec := upper(coalesce(nullif(trim(e->>'Secretaria'), ''), 'SEM SECRETARIA'));
  auto := coalesce(nullif(trim(e->>'Auto de infração'), ''), ''); orgao := coalesce(nullif(trim(e->>'Órgão autuador'), ''), '');
  insert into public.items (id, atividade_id, description, item_icon, item_color, order_num, extra_fields)
    values (cat, cc, 'MULTAS DE TRÂNSITO (FROTA)', '🚨', '#B91C1C', 900, jsonb_build_object('origem', 'multas', 'observacao', 'Espelho automático das multas do Controle de multas'))
    on conflict (id) do nothing;
  loc := 'cc-multa-veic-' || lower(regexp_replace(placa, '\s+', '-', 'g'));
  insert into public.subitems (id, atividade_id, item_id, parent_type, description, extra_fields)
    values (loc, cc, cat, 'item', veic || ' - ' || placa, jsonb_build_object('Unidade Vinculada', sec, 'PLACA', placa, 'origem', 'multas', 'veiculo_cadastro', coalesce(e->>'cadastro_id', '')))
    on conflict (id) do update set extra_fields = public.pms_jsonb_obj(subitems.extra_fields) || jsonb_build_object('Unidade Vinculada', sec, 'PLACA', placa),
      description = excluded.description
    where public.pms_jsonb_obj(subitems.extra_fields)->>'Unidade Vinculada' is distinct from sec or subitems.description is distinct from excluded.description;
  v := public.pms_num_br(e->>'Valor'); vp := public.pms_num_br(e->>'Valor pago'); pago := sit = 'Paga';
  dt := coalesce(nullif(e->>'Data da ocorrência', ''), nullif(e->>'Vencimento', ''), to_char(coalesce(r.created_at, now()), 'YYYY-MM-DD'));
  mes := case when dt ~ '^\d{4}-\d{2}-\d{2}' then substr(dt, 6, 2) || '/' || substr(dt, 1, 4) else to_char(now(), 'MM/YYYY') end;
  insert into public.contas (id, atividade_id, nome, valor, extra_fields) values ('multa-' || p_id, cc, trim('Multa ' || auto), case when pago and vp > 0 then vp else v end,
    jsonb_build_object('subitem_id', loc, 'item_id', cat, 'tipo', 'Multa', 'mes_ano', mes,
      'data_vencimento', coalesce(e->>'Vencimento', ''), 'data_pagamento', coalesce(e->>'Data do pagamento', ''), 'pago', pago,
      'numero_fatura', auto, 'fornecedor', orgao, 'leitura_relogio', '', 'consumo_kwh', '',
      'observacao', concat_ws(' · ', nullif('Auto de infração ' || auto, 'Auto de infração '), nullif(orgao, ''), nullif(e->>'Infração', ''), 'Situação: ' || sit,
        case when v = 0 then 'valor ainda não informado na notificação' end, case when pago and vp > 0 and vp <> v then 'valor da multa ' || replace(to_char(v, 'FM999999990.00'), '.', ',') end),
      'origem', 'multa', 'origem_id', p_id, 'placa', placa, 'situacao_multa', sit))
    on conflict (id) do update set valor = excluded.valor, atividade_id = excluded.atividade_id, nome = excluded.nome,
      extra_fields = public.pms_jsonb_obj(contas.extra_fields) || excluded.extra_fields;
end $$;

create or replace function public.pms_cc_multa_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if pg_trigger_depth() > 1 then return null; end if; -- veio do espelho (conta marcada paga): não volta
  if tg_op = 'DELETE' then delete from public.contas where id = 'multa-' || old.id; return null; end if;
  if tg_op = 'UPDATE' and new.atividade_id is distinct from old.atividade_id then delete from public.contas where id = 'multa-' || old.id; end if;
  if exists (select 1 from public.atividades a where a.id = new.atividade_id and public.pms_jsonb_obj(a.extra_fields)->>'controle_multas' in ('1', 'true')) then
    perform public.pms_cc_multa_espelho(new.id);
  end if;
  return null;
exception when others then
  raise warning 'espelho da multa % no Controle de contas: %', coalesce(new.id, old.id), sqlerrm; return null;
end $$;

drop trigger if exists pms_cc_multa_espelho on public.items;
create trigger pms_cc_multa_espelho after insert or update or delete on public.items
  for each row execute function public.pms_cc_multa_trg();

-- conta-espelho marcada como paga (ou desfeita) no Controle de contas → a multa acompanha
create or replace function public.pms_cc_multa_volta() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare e jsonb := public.pms_jsonb_obj(new.extra_fields); o jsonb := public.pms_jsonb_obj(old.extra_fields); pago boolean; mid text; m jsonb; sit text;
begin
  if pg_trigger_depth() > 1 or new.id not like 'multa-%' or e->>'origem' is distinct from 'multa' then return null; end if;
  pago := coalesce(e->>'pago', 'false') in ('true', '1');
  if pago = (coalesce(o->>'pago', 'false') in ('true', '1')) and coalesce(e->>'data_pagamento', '') = coalesce(o->>'data_pagamento', '') and new.valor is not distinct from old.valor then return null; end if;
  mid := e->>'origem_id'; select public.pms_jsonb_obj(extra_fields) into m from public.items where id = mid; if m is null then return null; end if;
  sit := coalesce(nullif(m->>'Situação', ''), 'Em aberto');
  perform set_config('pms.whatsapp_off', 'on', true);
  update public.items set
    extra_fields = m || jsonb_build_object('Situação', case when pago then 'Paga' when sit = 'Paga' then 'Em aberto' else sit end,
      'Data do pagamento', case when pago then coalesce(nullif(e->>'data_pagamento', ''), to_char(now() at time zone 'America/Recife', 'YYYY-MM-DD')) else '' end,
      'Valor pago', case when pago then replace(to_char(coalesce(new.valor, 0), 'FM999999990.00'), '.', ',') else '' end),
    status = case when pago then 'concluido' else 'pendente' end, concluded = case when pago then 1 else 0 end
  where id = mid;
  return null;
exception when others then
  raise warning 'multa da conta %: %', new.id, sqlerrm; return null;
end $$;

drop trigger if exists pms_cc_multa_volta on public.contas;
create trigger pms_cc_multa_volta after update on public.contas
  for each row execute function public.pms_cc_multa_volta();

-- espelha as multas que já existem
do $$ declare x record; begin
  for x in select i.id from public.items i join public.atividades a on a.id = i.atividade_id where public.pms_jsonb_obj(a.extra_fields)->>'controle_multas' in ('1', 'true') loop
    perform public.pms_cc_multa_espelho(x.id);
  end loop;
end $$;
