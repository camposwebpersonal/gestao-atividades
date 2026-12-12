// Relatórios pelo bot do Telegram: leitura do pedido escrito, permissões e texto do relatório.
// Roda com o Node 22 (lê os .ts da função direto, sem compilar).
import assert from 'node:assert/strict';
import {periodo, lerPeriodo, lerDatas, lerFormato, acharAlvo, noPeriodo, limitesUtc} from '../supabase/functions/telegram-bot/periodo.ts';
import {gruposPermitidos, montar, texto, nomeArquivo, frase} from '../supabase/functions/telegram-bot/relatorio.ts';

const NOW = Date.parse('2026-12-12T10:00:00Z'); // 07:00 em Recife

// ---- períodos
assert.equal(periodo('mesp', NOW).from, '2026-11-01');
assert.equal(periodo('mesp', NOW).to, '2026-11-30');
assert.equal(periodo('hoje', NOW).from, '2026-12-12');
assert.equal(lerPeriodo('saneamento novembro pdf', NOW).from, '2026-11-01');
assert.equal(lerPeriodo('postes de janeiro', NOW).from, '2026-01-01'); // mês sem ano = o mais recente
const d = lerDatas('saneamento 01/11/2026 a 15/11/2026', NOW);
assert.deepEqual([d.from, d.to], ['2026-11-01', '2026-11-15']);
assert.equal(lerFormato('relatório em pdf'), 'p');
assert.equal(lerFormato('texto e pdf'), 'a');
assert.equal(lerFormato('saneamento'), null);
assert.equal(noPeriodo(periodo('hoje', NOW)), 'hoje');
const lim = limitesUtc(periodo('hoje', NOW));
assert.equal(lim.desde, '2026-12-12T03:00:00.000Z'); // meia-noite em Recife

// ---- quem pede o quê
const secs = [{id: 's1', name: 'INFRAESTRUTURA'}, {id: 's2', name: 'DEFESA CIVIL'}, {id: 's3', name: 'SECRETARIA DA MULHER'}];
const grupos = [
  {id: 'g1', name: 'SANEAMENTO BÁSICO', secId: 's1'}, {id: 'g2', name: 'POSTES', secId: 's1'},
  {id: 'g3', name: 'DEMANDAS PARA A INFRAESTRUTURA', secId: 's2'}, {id: 'g4', name: 'ÁGUA DE PIPA', secId: 's2'},
];
let a = acharAlvo('saneamento novembro pdf', grupos, secs);
assert.deepEqual(a.grupos.map(g => g.id), ['g1']);
a = acharAlvo('infraestrutura mes passado', grupos, secs);
assert.equal(a.secretaria?.id, 's1');

// ---- banco de mentira
const tables = {
  secretarias: secs,
  atividades: [
    {id: 'g1', name: 'SANEAMENTO BÁSICO', demanda_secretaria_id: 's1', extra_fields: {}},
    {id: 'g2', name: 'POSTES', demanda_secretaria_id: 's1', extra_fields: '{}'},
    {id: 'g4', name: 'ÁGUA DE PIPA', demanda_secretaria_id: 's2', extra_fields: {}},
    {id: 'gm', name: 'ATENDIMENTOS', demanda_secretaria_id: 's3', extra_fields: {}},
    {id: 'cad-x', name: 'CADASTRO', demanda_secretaria_id: 's1', extra_fields: {}},
    {id: 'gc', name: 'CADASTRO PIPA', demanda_secretaria_id: 's2', extra_fields: {modulo: 'cadastros'}},
  ],
  field_templates: [
    {atividade_id: 'g1', field_name: 'BAIRRO', order_num: 1},
    {atividade_id: 'g1', field_name: 'TELEFONE DE CONTATO', order_num: 2},
  ],
  items: [
    {id: 'i1', atividade_id: 'g1', description: 'Rua A <esgoto>', status: 'pendente', concluded: 0, deadline_date: '2026-11-20', created_at: '2026-11-05T12:00:00Z', extra_fields: {BAIRRO: 'Centro', 'TELEFONE DE CONTATO': '87999990000'}},
    {id: 'i2', atividade_id: 'g1', description: 'Rua B', status: 'concluido', concluded: 1, conclusion_date: '2026-11-10', created_at: '2026-11-08T12:00:00Z', extra_fields: {BAIRRO: 'Alto'}},
    {id: 'i3', atividade_id: 'g1', description: 'Rua C', status: 'pendente', concluded: 0, created_at: '2026-10-08T12:00:00Z', extra_fields: {}},
  ],
};
const db = {from(t) {
  let rows = [...(tables[t] || [])], head = false, lim = 1e9;
  const b = {
    select(_c, o) { head = !!o?.head; return b; },
    in(k, v) { rows = rows.filter(r => v.includes(r[k])); return b; },
    eq(k, v) { rows = rows.filter(r => String(r[k]) === String(v)); return b; },
    not(k) { rows = rows.filter(r => r[k] != null); return b; },
    gte(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) >= new Date(v)); return b; },
    lt(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) < new Date(v)); return b; },
    lte(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) <= new Date(v)); return b; },
    order(k, o) { const s = o?.ascending === false ? -1 : 1; rows.sort((x, y) => (x[k] > y[k] ? 1 : -1) * s); return b; },
    limit(n) { lim = n; return b; },
    then(res) { const r = rows.slice(0, lim); return res(head ? {count: r.length, data: null} : {data: r}); },
  };
  return b;
}};

const todos = await gruposPermitidos(db, {escopo: 'todos'});
assert.deepEqual(todos.map(g => g.id).sort(), ['g1', 'g2', 'g4'], 'Mulher e cadastros ficam de fora');
const soInfra = await gruposPermitidos(db, {escopo: 'secretaria', escopo_id: 's1'});
assert.deepEqual(soInfra.map(g => g.id).sort(), ['g1', 'g2']);
const soPipa = await gruposPermitidos(db, {escopo: 'grupo', escopo_id: 'g4'});
assert.deepEqual(soPipa.map(g => g.id), ['g4']);
assert.deepEqual(await gruposPermitidos(db, {escopo: 'grupo', escopo_id: 'gm'}), [], 'nem com permissão direta');
const escolhidos = await gruposPermitidos(db, {escopo: 'todos', secretaria_ids: ['s2'], grupo_ids: ['g2']});
assert.deepEqual(escolhidos.map(g => g.id).sort(), ['g2', 'g4'], 'filtro por secretaria/espaço só estreita');
const fora = await gruposPermitidos(db, {escopo: 'secretaria', escopo_id: 's1', secretaria_ids: ['s2']});
assert.deepEqual(fora, [], 'a lista nunca amplia o escopo');

const r = await montar(db, todos.filter(g => g.id === 'g1'), periodo('mesp', NOW), NOW);
assert.equal(r.total, 2);
assert.equal(r.concluidos, 1);
assert.equal(r.atrasados, 1);
assert.ok(r.colunas.includes('BAIRRO'));
assert.ok(!r.colunas.some(c => /TELEFONE/.test(c)), 'contato não sai');
const t = texto(r, 'Ricardo');
assert.ok(t.length < 4000);
assert.ok(t.includes('&lt;esgoto&gt;'), 'texto escapado para o HTML do Telegram');
assert.ok(!t.includes('87999990000'));
assert.match(frase(r), /prazo vencido/);
assert.match(nomeArquivo(r), /^Relatorio_.+\.pdf$/);
console.log('telegram-relatorios: ok');
