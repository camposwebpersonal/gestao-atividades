// Unidade: necessidades especiais (js/pipa-necessidades.js) e campo no PDF (record-fields.controlFields).
import assert from 'node:assert/strict';
import {recordNeeds, needsBadgeHtml, groupHasNeeds, applyNeedsToExtra} from '../js/pipa-necessidades.js';
import {controlFields} from '../js/record-fields.js';

assert.equal(groupHasNeeds({name: 'SOLICITAÇÃO DE ÁGUA DE PIPA', extra_fields: {}}), true);
assert.equal(groupHasNeeds({name: 'CADASTRO RESERVA DE SOLICITAÇÃO DE ÁGUA DE PIPA', extra_fields: {refill_control: false}}), true);
assert.equal(groupHasNeeds({name: 'SOLICITAÇÃO DE ÁGUA DE PIPA', extra_fields: {necessidades_especiais: false}}), false);
assert.equal(groupHasNeeds({name: 'MANUTENÇÃO DE UBS', extra_fields: {}}), false);
assert.equal(groupHasNeeds({name: 'MANUTENÇÃO DE UBS', extra_fields: '{"necessidades_especiais":true}'}), true);

const rec = {extra_fields: {pipa_necessidades: ['acamado', 'idoso', 'outros'], pipa_necessidade_outros: 'cadeirante'}};
assert.equal(recordNeeds(rec).text, 'PESSOA ACAMADA · IDOSO · CADEIRANTE');
assert.match(needsBadgeHtml(rec), /NECESSIDADE ESPECIAL/);
assert.equal(needsBadgeHtml({extra_fields: {}}), '');
assert.deepEqual(controlFields(rec, {}).map(f => f.value), ['PESSOA ACAMADA, IDOSO, CADEIRANTE']);

const ef = {pipa_necessidades: ['idoso'], x: 1};
applyNeedsToExtra(ef, {keys: [], outros: ''});
assert.deepEqual(ef, {x: 1});
console.log('pipa-necessidades.test ok');
