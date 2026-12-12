-- Alcance por pessoa: quando há secretarias ou grupos marcados, são eles que decidem (mesmo com
-- escopo 'todos'), igual ao filtro dos relatórios do bot. Sem nada marcado vale o escopo antigo.
-- Também trata lançamentos sem data de criação como "não novos" no resumo.
create or replace function public.pms_aviso_no_alcance(p_recipient uuid, p_secretaria text, p_grupo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select case
      when cardinality(r.secretaria_ids) > 0 or cardinality(r.grupo_ids) > 0 then
        (p_secretaria is not null and p_secretaria = any (r.secretaria_ids)) or (p_grupo is not null and p_grupo = any (r.grupo_ids))
      else r.escopo = 'todos' or r.escopo_id in (p_secretaria, p_grupo) end
    from public.whatsapp_recipients r where r.id = p_recipient), false);
$$;
revoke all on function public.pms_aviso_no_alcance(uuid, text, text) from public, anon, authenticated;
grant execute on function public.pms_aviso_no_alcance(uuid, text, text) to service_role;
create or replace function public.pms_resumo_registros(p_inicio timestamptz, p_fim timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as (
    select 'items'::text t, i.id, i.description d, i.atividade_id g, i.secretaria_id s_own, i.concluded, i.created_at,
           i.created_by_name, i.updated_by_name from public.items i
    union all
    select 'subitems', s.id, s.description, coalesce(s.atividade_id, i.atividade_id), coalesce(s.secretaria_id, i.secretaria_id), s.concluded, s.created_at,
           s.created_by_name, s.updated_by_name from public.subitems s left join public.items i on i.id = s.item_id
  ),
  ev as (
    select o.tabela t, o.registro_id id, bool_or(coalesce(o.antes->>'concluded', '0') <> '1') estava_aberto,
           (array_agg(o.autor order by o.id desc))[1] autor
    from public.whatsapp_outbox o
    where o.created_at >= p_inicio and o.created_at < p_fim and o.operacao = 'update'
      and coalesce(o.detalhe, '') <> 'Sem mudança relevante.'
    group by 1, 2
  ),
  mov as (
    select b.*, coalesce(b.created_at >= p_inicio and b.created_at < p_fim, false) novo, ev.estava_aberto, ev.autor ev_autor, ev.id is not null tem_ev
    from base b left join ev on ev.t = b.t and ev.id = b.id
    where (b.created_at >= p_inicio and b.created_at < p_fim) or ev.id is not null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      't', m.t, 'id', m.id, 'd', left(coalesce(m.d, ''), 140), 'g', m.g, 'gn', a.name,
      's', coalesce(m.s_own, a.demanda_secretaria_id), 'sn', sec.name,
      'm', case when a.id is null then null else public.pms_group_module(a.name, a.description, a.extra_fields, a.controle_estoque, a.controle_contas, a.controle_distribuicao) end,
      'novo', m.novo,
      'atualizado', (not m.novo and m.tem_ev),
      'concluido', coalesce(m.concluded, 0) = 1 and (m.novo or coalesce(m.estava_aberto, false)),
      'autor', case when m.novo then coalesce(m.created_by_name, m.updated_by_name) else coalesce(m.ev_autor, m.updated_by_name) end,
      'em', m.created_at) order by m.created_at desc), '[]'::jsonb)
  from mov m
  left join public.atividades a on a.id = m.g
  left join public.secretarias sec on sec.id = coalesce(m.s_own, a.demanda_secretaria_id);
$$;
