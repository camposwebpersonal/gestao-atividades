// Relatório agrupado por campo: valores, grupos e ordem (js/report-agrupado.js).
import assert from 'node:assert/strict';
import {groupValues, buildGroups} from '../js/report-agrupado.js';

const hoje = new Date(2026, 11, 12, 10);
const recs = [
  {id: 'a', start_date: '2026-11-03', extra_fields: {Localidade: 'SEDE'}, responsaveis: 'Ana, Beto'},
  {id: 'b', start_date: '2026-11-20', extra_fields: {Localidade: 'sede'}, deadline_date: '2026-12-01'},
  {id: 'c', start_date: '2026-10-05', extra_fields: {Localidade: 'Rio da Barra'}, status: 'concluido', conclusion_date: '2026-10-09'},
  {id: 'd', start_date: '2026-12-01', extra_fields: {}},
];
assert.deepEqual(groupValues(recs[0], 'Localidade'), ['SEDE']);
assert.deepEqual(groupValues(recs[0], 'responsaveis'), ['Ana', 'Beto']);
assert.deepEqual(groupValues(recs[0], '__mes'), ['novembro de 2026']);
assert.deepEqual(groupValues(recs[1], '__situacao', {hoje}), ['Atrasado']);
assert.deepEqual(groupValues({id: 's', secretaria_id: 7}, 'secretaria_id', {secretarias: [{id: 7, name: 'Saúde'}]}), ['Saúde']);

const g = buildGroups(recs, 'Localidade');
assert.deepEqual(g.map(x => [x.value, x.recs.length]), [['SEDE', 2], ['Rio da Barra', 1], ['(Não informado)', 1]], 'mais comum primeiro, sem valor no fim, sem diferença de maiúsculas');
const m = buildGroups(recs, '__mes');
assert.deepEqual(m.map(x => x.value), ['outubro de 2026', 'novembro de 2026', 'dezembro de 2026'], 'meses em ordem de data');
const r = buildGroups(recs, 'responsaveis');
assert.deepEqual(r.map(x => x.value), ['Ana', 'Beto', '(Não informado)']);
console.log('report-agrupado: ok');
