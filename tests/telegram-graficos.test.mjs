// Relatórios em gráficos pelo bot do Telegram: entende o pedido escrito, monta os números com o acesso de quem pede e gera o PDF.
// Roda com o Node 22 (lê os .ts da função direto). Com GRAFICOS_PDF=pasta, grava os PDFs para olhar.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {ehPedidoGrafico, lerGrafico, montarGrafico, fraseGrafico, legendaGrafico, nomeArquivoGrafico} from '../supabase/functions/telegram-bot/grafico.ts';
import {gerarPdfGrafico, textoSobre} from '../supabase/functions/telegram-bot/grafico-pdf.ts';
import {EXTINTORES_ID} from '../supabase/functions/telegram-bot/relatorio.ts';

const NOW = Date.parse('2026-12-13T13:00:00Z');

// ---- é pedido de gráfico?
const sim = [
  'Eu quero um relatório de gráficos com barras das quantidades de lançamentos de cada secretaria',
  'o gráfico de pizza do percentual de demandas atendidas e pendentes da secretaria de saúde',
  'Eu quero uma tabela com os quantitativos dos extintores de incêndio de cada lugar com os extintores em dia e os vencidos e os que merecem atenção',
  'colunas mês a mês do saneamento em 2026', 'ranking dos responsáveis de postes', 'percentual de concluídos do saneamento em pdf',
];
for (const t of sim) assert.ok(ehPedidoGrafico(t), t);
const nao = ['saneamento novembro pdf', 'quantos pendentes tem em postes?', 'abrir demanda na Barra do Juá', '/relatorio', 'contas de água vencidas'];
for (const t of nao) assert.ok(!ehPedidoGrafico(t), t);

// ---- leitura do pedido
let g = lerGrafico(sim[0]);
assert.deepEqual([g.formas, g.dim], [['barras'], 'secretaria']);
g = lerGrafico(sim[1]);
assert.deepEqual([g.formas, g.dim, g.duas, g.rot.done, g.so], [['pizza'], null, true, 'Atendidas', false]);
assert.match(g.resto, /saude/);
g = lerGrafico(sim[2]);
assert.deepEqual([g.formas, g.dim, g.rot.atencao], [['tabela'], 'local', 'Merecem atenção']);
assert.match(g.resto, /extintores/);
assert.equal(lerGrafico('barras por bairro do saneamento').dim, 'campo');
assert.equal(lerGrafico('barras por bairro do saneamento').campo, 'bairro');
assert.equal(lerGrafico('gráfico de colunas mês a mês').dim, 'mes');
assert.equal(lerGrafico('pizza só dos pendentes por espaço').so, true);
assert.ok(lerGrafico('gráfico do valor das contas por tipo').valor);

// ---- dados de mentira
const G = [
  {id: 'g1', name: 'SANEAMENTO BÁSICO', secId: 's1', secName: 'SECRETARIA DE INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g2', name: 'POSTES', secId: 's1', secName: 'SECRETARIA DE INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g3', name: 'CONSULTAS', secId: 's2', secName: 'SECRETARIA DE SAÚDE', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g4', name: 'ÁGUA DE PIPA', secId: 's3', secName: 'DEFESA CIVIL', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'gk', name: 'CONTROLE DE CONTAS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'},
  {id: EXTINTORES_ID, name: 'EXTINTORES', secId: 'mod:extintores', secName: 'Controle de Extintores', modulo: 'extintores', tipo: 'extintores'},
];
const items = [];
let n = 0;
const add = (atividade_id, k, sit, extra = {}) => { for (let i = 0; i < k; i++) items.push({id: 'i' + ++n, atividade_id, status: sit === 'done' ? 'concluido' : 'pendente', concluded: sit === 'done' ? 1 : 0, deadline_date: sit === 'late' ? '2026-11-01' : sit === 'pend' ? '2027-01-10' : null, created_at: `2026-${String(1 + (n % 11)).padStart(2, '0')}-10T12:00:00Z`, responsaveis: n % 2 ? 'JOÃO 87 99999 0000' : 'MARIA', extra_fields: {BAIRRO: n % 3 ? 'Centro' : 'Alto', TELEFONE: '87999990000', ...extra}}); };
add('g1', 30, 'done'); add('g1', 8, 'pend'); add('g1', 4, 'late');
add('g2', 12, 'done'); add('g2', 3, 'late');
add('g3', 20, 'done'); add('g3', 10, 'pend'); add('g3', 5, 'late');
add('g4', 7, 'done');
const tables = {
  items,
  field_templates: [{atividade_id: 'g1', field_name: 'BAIRRO'}, {atividade_id: 'g1', field_name: 'TELEFONE'}],
  extintores: [
    ...['Escola Rural Sítio Novo', 'Escola Rural Sítio Novo', 'Escola Rural Sítio Novo', 'Escola Rural Caroá'].map((l, i) => ({id: 'e' + i, categoria: 'educacao_rural', local_nome: l, status: i === 0 ? 'ativo' : 'necessita_recarga', data_vencimento: '2027-06-01'})),
    {id: 'e8', categoria: 'educacao_sede', local_nome: 'Escola Municipal Centro', status: 'vencido', data_vencimento: '2026-10-01'},
    {id: 'e9', categoria: 'educacao_sede', local_nome: 'Escola Municipal Centro', status: 'atencao', data_vencimento: '2027-01-05'},
    {id: 'e10', categoria: 'educacao_sede', local_nome: 'Creche Pingo de Gente', status: 'ativo', data_vencimento: '2027-08-01'},
    {id: 'e11', categoria: 'transporte', local_nome: 'Ônibus', placa: 'ABC1D23', veiculo_modelo: 'Ônibus escolar 12', status: 'ativo', data_vencimento: '2026-12-01'},
  ],
  contas: [
    {id: 'c1', atividade_id: 'gk', valor: 100.5, extra_fields: {tipo: 'Luz', item_id: 'L1', mes_ano: '11/2026', data_vencimento: '2026-11-20', pago: true}},
    {id: 'c2', atividade_id: 'gk', valor: 50, extra_fields: {tipo: 'Água', item_id: 'L1', mes_ano: '11/2026', data_vencimento: '2026-12-20', pago: false}},
    {id: 'c3', atividade_id: 'gk', valor: 70, extra_fields: {tipo: 'Luz', item_id: 'L2', mes_ano: '10/2026', data_vencimento: '2026-10-10', pago: false}},
  ],
  subitems: [],
};
tables.items.push({id: 'L1', atividade_id: 'zz', description: 'Escola Municipal'}, {id: 'L2', atividade_id: 'zz', description: 'Posto de Saúde'});
const db = {from(t) {
  let rows = [...(tables[t] || [])], lim = 1e9;
  const b = {
    select() { return b; },
    in(k, v) { rows = rows.filter(r => v.includes(r[k])); return b; },
    eq(k, v) { rows = rows.filter(r => String(r[k]) === String(v)); return b; },
    gte(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) >= new Date(v)); return b; },
    lt(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) < new Date(v)); return b; },
    lte(k, v) { rows = rows.filter(r => r[k] && new Date(r[k]) <= new Date(v)); return b; },
    order() { return b; },
    limit(x) { lim = x; return b; },
    range(a, z) { rows = rows.slice(a, z + 1); return b; },
    then(res) { return res({data: rows.slice(0, lim)}); },
  };
  return b;
}};

const {jsPDF} = await import('jspdf').catch(() => ({}));
const pasta = process.env.GRAFICOS_PDF;
const pdf = (d, nome) => { if (!jsPDF) return; const b = gerarPdfGrafico(jsPDF, d, 'Ricardo'); assert.ok(b.length > 3000, nome); if (pasta) writeFileSync(`${pasta}/${nome}.pdf`, b); };

// 1) barras de cada secretaria (todas que a pessoa vê; contas e extintores não entram)
let r = await montarGrafico(db, G, sim[0], NOW);
assert.ok(r.ok);
let dd = r.dados;
assert.equal(dd.dim, 'secretaria');
assert.deepEqual(dd.cats.map(c => [c.nome, c.total]), [['INFRAESTRUTURA', 57], ['SAÚDE', 35], ['DEFESA CIVIL', 7]]);
assert.equal(dd.total, 99);
assert.deepEqual(dd.formas, ['barras', 'tabela']);
assert.deepEqual(dd.series.map(s => s.label), ['Concluídos', 'Aguardando', 'Atrasados']);
assert.match(fraseGrafico(dd), /99 lançamentos no total: 69 concluídos \(69,7%\)/);
pdf(dd, '1-barras-secretarias');

// 2) pizza atendidas x pendentes de uma secretaria
r = await montarGrafico(db, G, sim[1], NOW);
dd = r.dados;
assert.equal(dd.escopo, 'SECRETARIA DE SAÚDE');
assert.equal(dd.dim, 'situacao');
assert.deepEqual(dd.series.map(s => s.label), ['Atendidas', 'Pendentes']);
assert.deepEqual(dd.somaSeries, [20, 15], 'pendentes inclui as atrasadas');
assert.deepEqual(dd.formas, ['pizza', 'tabela']);
assert.match(legendaGrafico(dd), /35 demandas no total: 20 atendidas \(57,1%\) e 15 pendentes \(42,9%\)/);
pdf(dd, '2-pizza-saude');

// 3) tabela dos extintores de cada lugar, com subtotais por grupo e total geral
r = await montarGrafico(db, G, sim[2] + ' eu quero os quantitativos e as quantidades totais', NOW);
dd = r.dados;
assert.equal(dd.dim, 'local');
assert.deepEqual(dd.formas, ['tabela']);
assert.deepEqual(dd.series.map(s => s.label), ['Em dia', 'Merecem atenção', 'Vencidos', 'Para recarga']);
assert.deepEqual(dd.somaSeries, [2, 1, 2, 3], 'ônibus com data passada conta como vencido');
assert.equal(dd.total, 8);
assert.deepEqual(dd.cats.map(c => [c.pai, c.nome, c.total]), [
  ['Educação · zona rural', 'Escola Rural Sítio Novo', 3], ['Educação · zona rural', 'Escola Rural Caroá', 1],
  ['Educação · sede', 'Escola Municipal Centro', 2], ['Educação · sede', 'Creche Pingo de Gente', 1],
  ['Transporte', 'Ônibus · ABC1D23', 1]]);
pdf(dd, '3-tabela-extintores');
// sem acesso aos extintores: não mostra nada
assert.deepEqual(await montarGrafico(db, G.filter(x => x.id !== EXTINTORES_ID), sim[2], NOW), {ok: false, motivo: 'sem_acesso', modulo: 'extintores'});

// outros jeitos de pedir
dd = (await montarGrafico(db, G, 'gráfico de colunas mês a mês do saneamento', NOW)).dados;
assert.equal(dd.dim, 'mes'); assert.deepEqual(dd.formas, ['colunas', 'tabela']); assert.match(dd.cats[0].nome, /^[a-z]{3}\/26$/);
pdf(dd, '4-colunas-saneamento');
dd = (await montarGrafico(db, G, 'barras por bairro do saneamento', NOW)).dados;
assert.equal(dd.dimLabel, 'bairro'); assert.deepEqual(dd.cats.map(c => c.nome).sort(), ['ALTO', 'CENTRO']);
dd = (await montarGrafico(db, G, 'pizza da infraestrutura por espaço', NOW)).dados;
assert.deepEqual(dd.cats.map(c => c.nome), ['SANEAMENTO BÁSICO', 'POSTES']);
pdf(dd, '5-pizza-espacos');
dd = (await montarGrafico(db, G, 'gráfico do valor das contas por tipo', NOW)).dados;
assert.ok(dd.valor); assert.equal(dd.valorTotal, 220.5); assert.deepEqual(dd.cats.map(c => c.nome), ['Luz', 'Água']);
pdf(dd, '6-contas-valor');
assert.ok(!(await montarGrafico(db, G.filter(x => x.tipo !== 'itens'), 'barras de cada secretaria', NOW)).ok);
assert.match(nomeArquivoGrafico(dd), /^Grafico_.*\.pdf$/);

// texto sempre legível sobre as cores (branco no escuro, escuro no claro)
assert.deepEqual(textoSobre([30, 128, 84]), [255, 255, 255]);
assert.notDeepEqual(textoSobre([230, 165, 50]), [255, 255, 255]);
console.log('telegram-graficos: ok');
