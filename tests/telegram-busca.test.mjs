// Busca em tudo do PEPE no Telegram: "João" acha lançamento pelo campo, sem acento, só nos espaços do login, sem telefone.
import assert from 'node:assert/strict';
import {achar, termos, textoBusca, campos} from '../supabase/functions/telegram-bot/busca.ts';
const G = [
  {id: 'g1', name: 'MANUTENÇÃO DE ESTRADAS', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g2', name: 'POSTES', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
];
const itens = [
  {id: 'i1', atividade_id: 'g1', description: 'ESTRADA DO SÍTIO RIACHO', status: 'pendente', concluded: 0, extra_fields: {solicitante: 'João Batista (87) 99999-1234', telefone: '87 98888-7777'}},
  {id: 'i2', atividade_id: 'g2', description: 'POSTE APAGADO RUA JOAO PESSOA', status: 'concluido', concluded: 1, extra_fields: {}},
  {id: 'i3', atividade_id: 'gX', description: 'JOÃO DE OUTRO ESPAÇO', concluded: 0, extra_fields: {}},
  {id: 'i4', atividade_id: 'g2', description: 'POSTE NA PRAÇA', concluded: 0, extra_fields: {cpf: 'joao 123'}},
];
const subs = [{id: 's1', item_id: 'i1', atividade_id: 'g1', description: 'Visita do João', concluded: 0, extra_fields: {}}];
assert.deepEqual(termos('procura o João da Silva'), ['joao', 'silva']);
const b = achar('joão', G, itens, subs);
assert.deepEqual(b.lancamentos.map(a => a.id).sort(), ['i1', 'i2', 's1'], 'acha em campo, no nome e no subitem; não acha fora do acesso nem em campo sensível');
const i1 = b.lancamentos.find(a => a.id === 'i1');
assert.equal(i1.campo, 'Solicitante');
assert.match(i1.trecho, /<b>João<\/b> Batista/);
assert.doesNotMatch(i1.trecho, /9999/, 'telefone fora do trecho');
assert.ok(!campos(itens[0]).some(c => /9888/.test(c.valor)), 'campo telefone fora');
assert.equal(b.lancamentos[0].concluido, false, 'pendentes primeiro');
assert.equal(achar('estradas', G, itens, subs).espacos[0].id, 'g1');
assert.equal(achar('xyzabc', G, itens, subs).total, 0);
assert.equal(achar('de', G, itens, subs).total, 0, 'palavra vazia não busca');
const txt = textoBusca(b, G, 'https://exemplo');
assert.match(txt, /aparece em 3 lançamentos/);
assert.match(txt, /<i>Solicitante:<\/i> <b>João<\/b> Batista/);
assert.match(txt, /MANUTENÇÃO DE ESTRADAS › ESTRADA DO SÍTIO RIACHO/);
assert.doesNotMatch(txt, /9999|98888|OUTRO ESPAÇO/);
console.log('telegram-busca: ok');
