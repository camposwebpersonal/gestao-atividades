// PDF do PEPE: nada de campo interno (VERBAS_LIST, SHOW_CONCLUSION_DATE…) e subitens em árvore embaixo de cada lançamento.
import assert from 'node:assert/strict';
import {campoInterno, arvoreSubitens} from '../supabase/functions/telegram-bot/relatorio.ts';

for (const k of ['verbas_list', 'show_conclusion_date', 'verba', 'origem_verba', 'documentacao', 'licitacao', 'old_id', 'cadastro_id', 'item_show_x', '_tmp', 'geo_location'])
  assert.equal(campoInterno(k), true, k + ' é interno');
for (const k of ['Bairro', 'LOCAL', 'solicitante', 'Placa']) assert.equal(campoInterno(k), false, k + ' aparece');

const ss = [
  {id: 'a', item_id: 'i1', parent_type: 'item', description: 'Montagem do palco', concluded: 1, conclusion_date: '2026-07-07', order_num: 1, responsaveis: 'CELINO (87) 99999-0000'},
  {id: 'b', item_id: 'i1', parent_type: 'item', description: 'Som e luz', concluded: 0, order_num: 2},
  {id: 'c', item_id: 'i1', parent_type: 'subitem', parent_id: 'a', description: 'Tablado', concluded: 1, conclusion_date: '2026-07-06', order_num: 1},
  {id: 'd', item_id: 'i2', parent_type: null, description: 'Banheiros', concluded: 0, order_num: 1},
];
const t = arvoreSubitens(ss, '2026-12-13');
const i1 = t.get('i1');
assert.equal(i1.length, 3);
assert.match(i1[0], /^• Montagem do palco — .* · Resp\.: CELINO$/);
assert.match(i1[1], /^ {4}– Tablado/, 'filho recuado logo abaixo do pai');
assert.match(i1[2], /^• Som e luz/);
assert.doesNotMatch(i1.join(' '), /9999/, 'sem telefone');
assert.equal(t.get('i2').length, 1);
console.log('telegram-pdf-campos-subitens ok');
