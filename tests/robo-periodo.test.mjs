// Relatórios no robozinho: js/bot-periodo.js acompanha o periodo.ts do bot, e js/ajuda-relatorio.js
// entende a frase, respeita o acesso do login e conta os pedidos como o site.
import assert from 'node:assert/strict';
import {gerar} from '../tools/robo-periodo.mjs';
import {readFileSync} from 'node:fs';

const gerado = readFileSync(new URL('../js/bot-periodo.js', import.meta.url), 'utf8');
assert.equal(gerado, gerar(), 'js/bot-periodo.js está velho: rode  node tools/robo-periodo.mjs');

const dia = n => new Date(Date.now() - n * 864e5).toISOString();
globalThis.window = globalThis;
globalThis.S = {
  secs: [{id: 'g1', name: 'MANUTENÇÃO DE ESTRADAS'}, {id: 'g2', name: 'QUEBRA MOLAS'}, {id: 'g3', name: 'POSTES / LUMINÁRIAS'}, {id: 'g9', name: 'GRUPO SECRETO'}],
  secretarias: [{id: 's1', name: 'SECRETARIA DE INFRAESTRUTURA'}, {id: 's2', name: 'SECRETARIA DE SEGURANÇA'}],
  items: [
    {id: 'a', atividade_id: 'g1', description: 'Estrada do Riacho', created_at: dia(30), deadline_date: dia(5).slice(0, 10), concluded: 0},
    {id: 'b', atividade_id: 'g1', description: 'Estrada Caroalina', created_at: dia(3), concluded: 1, conclusion_date: dia(1)},
    {id: 'c', atividade_id: 'g1', description: 'Ponte', created_at: dia(2), status: 'pendente', responsaveis: ['NEGO']},
    {id: 'd', atividade_id: 'g9', description: 'Não pode aparecer', created_at: dia(1)}
  ],
  subitems: []
};
// O que o login abre (no site vem de ajudaRobo._acesso()).
globalThis.ajudaRobo = {_acesso: () => ({grupos: [
  {id: 'g1', name: 'MANUTENÇÃO DE ESTRADAS', secId: 's1', secName: 'SECRETARIA DE INFRAESTRUTURA'},
  {id: 'g2', name: 'QUEBRA MOLAS', secId: 's2', secName: 'SECRETARIA DE SEGURANÇA'},
  {id: 'g3', name: 'POSTES / LUMINÁRIAS', secId: 's1', secName: 'SECRETARIA DE INFRAESTRUTURA'}],
  secretarias: [{id: 's1', name: 'SECRETARIA DE INFRAESTRUTURA'}, {id: 's2', name: 'SECRETARIA DE SEGURANÇA'}], atual: null, atualSec: null, contas: true})};

const R = await import('../js/ajuda-relatorio.js');

// Frases de relatório × frases de ajuda.
assert.equal(R.entender('como gerar o PDF'), null, '"como gerar o PDF" é dúvida, não relatório');
assert.equal(R.entender('solicitação de luminária'), null, 'pedido de lançamento não vira relatório');
assert.equal(R.entender('quebra molas'), null, 'só o nome do lugar leva ao lugar');
assert.deepEqual(R.entender('relatório de quebra molas').alvo, {grupos: ['g2'], tipo: 'grupo'});
assert.deepEqual(R.entender('relatório de luminárias deste mês').alvo, {grupos: ['g3'], tipo: 'grupo'});
assert.equal(R.entender('relatório de luminárias deste mês').per.code, 'mes');
const pend = R.entender('pendentes de estradas em novembro em pdf');
assert.equal(pend.f.sit, 'pend'); assert.equal(pend.fmt, 'p'); assert.match(pend.per.code, /^m:\d{4}-11$/);
assert.deepEqual(R.entender('relatório da secretaria de infraestrutura').alvo, {sec: 's1', tipo: 'sec'});
assert.equal(R.entender('relatório geral').alvo.tipo, 'geral');
assert.equal(R.entender('relatório').alvo, null, 'sem lugar: pergunta de onde');
assert.equal(R.entender('relatório de contas').contas, true);
assert.equal(R.entender('relatório do grupo secreto').alvo, null, 'grupo sem acesso não é encontrado');

// Respostas: resumo com números, pergunta "de qual lugar", sem grupo proibido.
assert.match(R.responder('relatório de estradas').html, /RELATÓRIO PRONTO[\s\S]*MANUTENÇÃO DE ESTRADAS[\s\S]*3 pedidos/);
assert.match(R.responder('relatório').html, /De qual lugar/);
assert.ok(!/GRUPO SECRETO/.test(R.responder('relatório geral').html), 'visão geral mostra grupo sem acesso');
assert.ok(typeof R.responder('pendentes de estradas em pdf').after === 'function', 'pedido com PDF não gera o PDF');

// Contagem igual à do site: concluído, aguardando, atrasado; filtros de situação e responsável.
const c = R.contar(['g1'], null, {});
assert.deepEqual([c.total, c.done, c.wait, c.late, c.pct], [3, 1, 2, 1, 33]);
assert.equal(R.contar(['g1'], null, {sit: 'late'}).total, 1);
assert.equal(R.contar(['g1'], null, {sit: 'done'}).total, 1);
assert.equal(R.contar(['g1'], null, {resp: 'nego'}).total, 1);
console.log('robo-periodo: ok');
