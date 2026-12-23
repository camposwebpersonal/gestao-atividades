-- E-mail urgente da Mulher (23/12/2026): a ficha que já existe guarda extra_fields como texto JSON (jsonb string),
-- como o site grava. Juntar '{"_urgente_conferir": true}' direto num jsonb string vira lista e estraga a ficha:
-- normaliza para objeto antes de juntar. (No site, ✔ Conferido grava _urgente_conferir = false, porque o updateDoc
-- junta o extra_fields com o que já está no banco e uma chave apagada voltaria.)
create or replace function public.pms_mulher_email_gravar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  grupo constant text := '7665247b-610b-41d8-94cd-5b0f9c89155a';   -- MULHERES CADASTRADAS
  sec constant text := 'a827ee81-d49a-435e-83ac-ee87ad39dbf6';     -- SECRETARIA DA MULHER
  ja public.mulher_email_entrada;
  alvo text := nullif(p->>'item_id', '');
  novo boolean := false;
  sid text;
  ord int;
  hex text;
begin
  if coalesce(p->>'msg_id', '') !~ '^[0-9a-f]{8,40}$' then raise exception 'msg_id inválido'; end if;
  perform set_config('pms.actor_name', '📥 E-mail mulher@ (automático)', true);
  if coalesce((p->>'teste')::boolean, false) then perform set_config('pms.whatsapp_off', 'on', true); end if;

  select * into ja from public.mulher_email_entrada where msg_id = p->>'msg_id' for update;
  if found then return jsonb_build_object('ja_existia', true, 'situacao', ja.situacao, 'item_id', ja.item_id, 'subitem_id', ja.subitem_id); end if;
  -- e-mail que a rotina antiga já lançou (link #all/<id> na ocorrência): não duplica
  select s.id, s.item_id into sid, alvo from public.subitems s
   where s.atividade_id = grupo and s.observacao like '%#all/' || (p->>'msg_id') || '%' limit 1;
  if sid is not null then
    insert into public.mulher_email_entrada (msg_id, recebido_em, origem, situacao, item_id, subitem_id)
    values (p->>'msg_id', (p->>'recebido_em')::timestamptz, p->>'origem', 'ocorrencia', alvo, sid);
    return jsonb_build_object('ja_existia', true, 'situacao', 'ocorrencia', 'item_id', alvo, 'subitem_id', sid);
  end if;
  alvo := nullif(p->>'item_id', '');

  if coalesce((p->>'relevante')::boolean, false) is false then
    insert into public.mulher_email_entrada (msg_id, recebido_em, origem, situacao) values (p->>'msg_id', (p->>'recebido_em')::timestamptz, p->>'origem', 'ignorado');
    return jsonb_build_object('situacao', 'ignorado');
  end if;

  if alvo is not null and not exists (select 1 from public.items where id = alvo and atividade_id = grupo) then alvo := null; end if;
  if alvo is null then
    novo := true;
    alvo := 'mu' || encode(extensions.gen_random_bytes(8), 'hex');
    select coalesce(min(order_num), 0) - 1 into ord from public.items where atividade_id = grupo;   -- vai para o topo
    insert into public.items (id, atividade_id, secretaria_id, description, status, concluded, item_icon, item_color, order_num, auto_concluded, extra_fields, observacao)
    values (alvo, grupo, sec, p->>'titulo_ficha', 'pendente', 0, '🚨', '#b91c1c', ord, false,
      jsonb_build_object('Situação do acompanhamento', 'Encaminhada',
        'mulher_token', translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_'),
        '_urgente_conferir', true, '_email_auto', true),
      'Ficha criada sozinha a partir de um e-mail urgente recebido em mulher@sertania.pe.gov.br. Conferir quem é a mulher: se ela já tem ficha, toque em "🔗 Juntar à ficha dela"; se não, complete esta ficha em ✏️ Editar ficha.');
  else
    -- o site grava extra_fields como texto JSON (jsonb string): normaliza antes de juntar, senão vira lista
    update public.items set extra_fields = (case jsonb_typeof(extra_fields) when 'object' then extra_fields
        when 'string' then coalesce((extra_fields #>> '{}')::jsonb, '{}'::jsonb) else '{}'::jsonb end) || '{"_urgente_conferir": true}'::jsonb
     where id = alvo;
  end if;

  hex := encode(extensions.gen_random_bytes(8), 'hex');
  select coalesce(max(order_num), -1) + 1 into ord from public.subitems where item_id = alvo;
  insert into public.subitems (id, atividade_id, secretaria_id, item_id, parent_id, parent_type, description, status, concluded, order_num, extra_fields, observacao)
  values ('mo' || hex, grupo, sec, alvo, alvo, 'item', p->>'titulo_ocorrencia', 'pendente', 0, ord,
    jsonb_build_object('Data', p->>'data', 'Tipo', p->>'tipo', '_urgente_conferir', true, '_email_msg_id', p->>'msg_id', '_email_origem', p->>'origem'),
    p->>'relato');

  insert into public.mulher_email_entrada (msg_id, recebido_em, origem, situacao, item_id, subitem_id)
  values (p->>'msg_id', (p->>'recebido_em')::timestamptz, p->>'origem', case when novo then 'ficha_nova' else 'ocorrencia' end, alvo, 'mo' || hex);
  return jsonb_build_object('situacao', case when novo then 'ficha_nova' else 'ocorrencia' end, 'item_id', alvo, 'subitem_id', 'mo' || hex);
end $$;
revoke all on function public.pms_mulher_email_gravar(jsonb) from public, anon, authenticated;
grant execute on function public.pms_mulher_email_gravar(jsonb) to service_role;

