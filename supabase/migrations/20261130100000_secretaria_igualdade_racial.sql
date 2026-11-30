-- SECRETARIA DE IGUALDADE RACIAL (30/11/2026): nova secretaria com Controle de Demandas ativo.
-- O card aparece sozinho na Visão geral (renderModulos lista secretarias com demandas_ativa) e ganha o mundo
-- "✊🏾 Raízes da Igualdade" em js/universo.js. Idempotente: não duplica se já existir com o mesmo nome.
insert into public.secretarias (id, name, demandas_ativa, created_at, updated_at)
select gen_random_uuid()::text, 'IGUALDADE RACIAL', true, now(), now()
 where not exists (select 1 from public.secretarias where upper(trim(name)) in ('IGUALDADE RACIAL', 'SECRETARIA DE IGUALDADE RACIAL'));
update public.secretarias set demandas_ativa = true where upper(trim(name)) = 'IGUALDADE RACIAL' and not demandas_ativa;
