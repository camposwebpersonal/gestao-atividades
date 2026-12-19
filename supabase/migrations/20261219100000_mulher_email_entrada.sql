-- ── 📥 E-MAIL URGENTE DA SECRETARIA DA MULHER VIRA FICHA NA HORA (Ricardo, 19/12/2026: "Monta essa automação") ──
-- Um Google Apps Script na própria conta mulher@sertania.pe.gov.br olha a caixa de entrada a cada 5 minutos e manda
-- cada e-mail novo para a função mulher-email-entrada. A função decide se é caso da Secretaria (Delegacia, TJPE,
-- Ministério Público, hospital, CREAS/CRAS, Disque Denúncia…) e grava aqui, numa transação só:
--   • mulher já tem ficha e o e-mail traz o CPF dela (ou o nome completo igual) → ocorrência nova na ficha dela;
--   • não dá para saber quem é → ficha nova "A CONFERIR" no topo de MULHERES CADASTRADAS.
-- As duas ficam marcadas com extra_fields._urgente_conferir = true (selo 🚨 no site) até a equipe tocar em ✔ Conferido.
-- Os PDFs e imagens do e-mail vão para o cofre privado `anexos`, ligados à ocorrência.
-- Nada de dado da vítima nos registros técnicos abaixo: só o id da mensagem, a origem e o que foi criado.

create table if not exists public.mulher_email_config (
  id int primary key default 1 check (id = 1),
  conta text not null default 'mulher@sertania.pe.gov.br',
  segredo_hash text,                       -- sha256 do segredo que o script gerou sozinho (o segredo nunca sai do script)
  registrado_em timestamptz,
  ultimo_contato timestamptz,
  ligado boolean not null default true     -- chave para pausar sem mexer no script
);
insert into public.mulher_email_config (id) values (1) on conflict (id) do nothing;
alter table public.mulher_email_config enable row level security;   -- só a função (service_role) lê e escreve

create table if not exists public.mulher_email_entrada (
  msg_id text primary key,                 -- id da mensagem no Gmail: a chave que impede lançar duas vezes
  recebido_em timestamptz,
  origem text,                             -- Delegacia, TJPE, Ministério Público, Hospital, CREAS, CRAS, Disque Denúncia…
  situacao text not null check (situacao in ('ficha_nova', 'ocorrencia', 'ignorado')),
  item_id text,
  subitem_id text,
  anexos int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.mulher_email_entrada enable row level security;
create index if not exists mulher_email_entrada_criado on public.mulher_email_entrada (created_at desc);

-- grava a ficha/ocorrência numa transação; chamada só pela função (service_role)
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
    update public.items set extra_fields = coalesce(extra_fields, '{}'::jsonb) || '{"_urgente_conferir": true}'::jsonb where id = alvo;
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

-- situação da automação para a tela (sem dado de ninguém): só para quem vê o grupo MULHERES CADASTRADAS
create or replace function public.pms_mulher_email_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when '7665247b-610b-41d8-94cd-5b0f9c89155a' = any(public.pms_my_group_ids()) then
    (select jsonb_build_object('ligado', c.ligado and c.segredo_hash is not null, 'registrado_em', c.registrado_em, 'ultimo_contato', c.ultimo_contato,
       'ultimo_caso', (select max(e.created_at) from public.mulher_email_entrada e where e.situacao <> 'ignorado'))
       from public.mulher_email_config c where c.id = 1)
  end;
$$;
revoke all on function public.pms_mulher_email_status() from public, anon;
grant execute on function public.pms_mulher_email_status() to authenticated;
