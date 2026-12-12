// Filtros dos relatórios: período (por data do lançamento, conclusão ou prazo) e campo = valor.
import assert from 'node:assert/strict';
import {periodRange, applyFilters, filtersLabel, filtersSlug, fieldOptions, recordDay, dayOf, filtersActive} from '../js/report-filters.js';

const hoje = new Date(2026, 11, 12, 15, 0); // 12/12/2026

// Períodos prontos
assert.deepEqual(periodRange('mes', {}, hoje), {from: '2026-12-01', to: '2026-12-31'});
assert.deepEqual(periodRange('mes-passado', {}, hoje), {from: '2026-11-01', to: '2026-11-30'});
assert.deepEqual(periodRange('30d', {}, hoje), {from: '2026-11-13', to: '2026-12-12'});
assert.deepEqual(periodRange('ano', {}, hoje), {from: '2026-01-01', to: '2026-12-31'});
assert.equal(periodRange('tudo', {}, hoje), null);
assert.equal(periodRange('datas', {}, hoje), null, 'sem datas = sem filtro');
assert.deepEqual(periodRange('datas', {de: '2026-11-30', ate: '2026-11-01'}, hoje), {from: '2026-11-01', to: '2026-11-30'}, 'datas trocadas são corrigidas');
assert.deepEqual(periodRange('datas', {de: '2026-11-10'}, hoje), {from: '2026-11-10', to: null});
// Janeiro: "mês passado" é dezembro do ano anterior
assert.deepEqual(periodRange('mes-passado', {}, new Date(2027, 0, 5)), {from: '2026-12-01', to: '2026-12-31'});

// Dias: data de calendário vale pelo dia escrito (nunca volta um dia por fuso)
assert.equal(dayOf('2026-11-05'), '2026-11-05');
assert.equal(dayOf('2026-11-05T12:00:00'), '2026-11-05');
assert.equal(dayOf('2026-11-05T00:00:00+00:00'), '2026-11-05');
assert.equal(dayOf(''), '');
assert.equal(recordDay({start_date: null, created_at: '2026-11-07T15:00:00'}), '2026-11-07', 'sem data de lançamento usa a criação');
assert.equal(recordDay({conclusion_date: '2026-11-20T12:00:00'}, 'conclusao'), '2026-11-20');
assert.equal(recordDay({deadline_date: '2026-12-01'}, 'prazo'), '2026-12-01');

// Pipa: o local (item) é antigo; as entregas (subitens) têm data própria.
const items = [
  {id: 'a', description: 'SÍTIO A', start_date: '2025-03-01', extra_fields: {Localidade: 'ZONA RURAL'}},
  {id: 'b', description: 'SÍTIO B', start_date: '2026-11-10', extra_fields: {localidade: 'zona rural'}},
  {id: 'c', description: 'CENTRO', start_date: '2026-10-02', extra_fields: {Localidade: 'SEDE'}, conclusion_date: '2026-11-03'},
  {id: 'd', description: 'SEM DATA', start_date: null, created_at: null, extra_fields: {Localidade: 'SEDE'}},
];
const subs = [
  {id: 'a1', item_id: 'a', start_date: '2026-11-05', extra_fields: {Status: 'SAIU'}},
  {id: 'a2', item_id: 'a', start_date: '2026-10-05', extra_fields: {Status: 'ENTREGUE'}},
  {id: 'b1', item_id: 'b', start_date: null, extra_fields: {Status: 'SAIU'}},
  {id: 'c1', item_id: 'c', start_date: '2026-09-01', extra_fields: {}},
];
const ids = r => r.map(x => x.id);

let r = applyFilters(items, subs, {periodo: 'mes-passado', base: 'lancamento'}, hoje);
assert.deepEqual(ids(r.items), ['a', 'b'], 'item antigo entra por causa da entrega de novembro');
assert.deepEqual(ids(r.subitems), ['a1', 'b1'], 'só a entrega de novembro; subitem sem data herda do pai');

r = applyFilters(items, subs, {periodo: 'mes-passado', base: 'conclusao'}, hoje);
assert.deepEqual(ids(r.items), ['c'], 'concluído em novembro');
assert.deepEqual(ids(r.subitems), ['c1'], 'subitem sem data de conclusão herda do pai concluído em novembro');

// Campo = valor (sem diferença de maiúsculas/acentos; grafias do nome do campo unificadas)
r = applyFilters(items, subs, {campo: 'ef:Localidade', valor: 'Zona Rural'}, hoje);
assert.deepEqual(ids(r.items), ['a', 'b']);
assert.deepEqual(ids(r.subitems), ['a1', 'a2', 'b1'], 'subitens sem o campo herdam do item');
r = applyFilters(items, subs, {campo: 'ef:Status', valor: 'SAIU'}, hoje);
assert.deepEqual(ids(r.items), ['a', 'b'], 'item entra quando um subitem tem o valor');
assert.deepEqual(ids(r.subitems), ['a1', 'b1']);
// Período + campo juntos
r = applyFilters(items, subs, {periodo: 'datas', de: '2026-11-01', ate: '2026-11-30', campo: 'ef:Status', valor: 'saiu'}, hoje);
assert.deepEqual(ids(r.subitems), ['a1', 'b1']);
// Sem filtro: devolve tudo igual
r = applyFilters(items, subs, {periodo: 'tudo'}, hoje);
assert.equal(r.items.length, 4); assert.equal(r.subitems.length, 4);
assert.equal(filtersActive({periodo: 'tudo'}), false);
assert.equal(filtersActive({campo: 'ef:Status'}), false, 'campo sem valor não filtra');
assert.equal(filtersActive({periodo: 'mes'}), true);

// Opções de valores (mais usados primeiro, grafias unificadas)
assert.deepEqual(fieldOptions(items, 'ef:Localidade'), [{value: 'SEDE', n: 2}, {value: 'ZONA RURAL', n: 2}].sort((a, b) => a.value.localeCompare(b.value)));
assert.deepEqual(fieldOptions([{responsaveis: 'ANA'}, {responsaveis: 'ana'}, {responsaveis: 'BIA'}], 'responsaveis'), [{value: 'ANA', n: 2}, {value: 'BIA', n: 1}]);

// Frases e nome do arquivo
assert.equal(filtersLabel({periodo: 'mes-passado', base: 'lancamento'}, {baseName: 'Data da solicitação'}, hoje), 'Período: novembro de 2026 (pela data da solicitação)');
assert.equal(filtersLabel({periodo: 'datas', de: '2026-11-01', ate: '2026-11-15', campo: 'ef:Localidade', valor: 'SEDE'}, {fieldName: 'Localidade'}, hoje), 'Período: 01/11/2026 a 15/11/2026 · Localidade: SEDE');
assert.equal(filtersLabel({periodo: 'ano'}, {}, hoje), 'Período: ano de 2026');
assert.equal(filtersLabel({periodo: 'datas', de: '2026-11-10'}, {}, hoje), 'Período: a partir de 10/11/2026');
assert.equal(filtersLabel({}, {}, hoje), '');
assert.equal(filtersSlug({periodo: 'mes-passado'}, hoje), 'NOV-2026');
assert.equal(filtersSlug({periodo: 'ano'}, hoje), '2026');
assert.equal(filtersSlug({periodo: 'datas', de: '2026-11-01', ate: '2026-11-15'}, hoje), '01-11-2026-A-15-11-2026');
assert.equal(filtersSlug({periodo: 'tudo'}, hoje), '');

console.log('report-filters: ok');
