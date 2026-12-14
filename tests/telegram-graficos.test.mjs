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
// título com a palavra certa ("responsável", "lugar")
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

// ---- contas "por localidade e secretaria" (pedido do Ricardo, 14/12/2026): item = secretaria/setor, subitem = lugar
{
  const L = ['ESCOLA MUNICIPAL SÍTIO NOVO', 'ESCOLA RURAL CAROÁ', 'CRECHE PINGO', 'USF HENRIQUE DIAS', 'HOSPITAL MARIA ALICE', 'CRAS', 'ILUMINAÇÃO PÚBLICA', 'POÇOS DO MUNICÍPIO'];
  const S = {0: 'S1', 1: 'S1', 2: 'S1', 3: 'S2', 4: 'S2', 5: 'S3', 6: 'S4', 7: 'S4'};
  const contas2 = [];
  L.forEach((nome, i) => { for (let k = 0; k <= i; k++) contas2.push({id: `k${i}-${k}`, atividade_id: 'gk', valor: 100 * (i + 1), extra_fields: JSON.stringify({tipo: k % 2 ? 'Água' : 'Luz', item_id: S[i], subitem_id: 'U' + i, mes_ano: '11/2026', data_vencimento: '2026-11-20', pago: k % 3 !== 0})}); });
  const t2 = {...tables, contas: contas2, items: [{id: 'S1', description: 'ESCOLAS'}, {id: 'S2', description: 'UNIDADES DE SAÚDE'}, {id: 'S3', description: 'ASSISTÊNCIA SOCIAL'}, {id: 'S4', description: 'SECRETARIAS'}], subitems: L.map((d, i) => ({id: 'U' + i, description: d}))};
  const db2 = {from(t) { const b0 = db.from.call({}, t); return b0; }};
  const salva = {...tables}; Object.assign(tables, t2);
  const pedidos = [
    'Gráfico de barras dos custos de contas por localidade e secretaria',
    'Eu quero um gráfico de barras dos custos de contas por localidade e secretaria',
    'gráfico de barras do valor das contas por lugar e por secretaria',
    'barras dos gastos com contas por prédio e secretaria',
    'quero um gráfico com os custos das contas de cada localidade separado por secretaria',
  ];
  for (const ped of pedidos) {
    assert.ok(ehPedidoGrafico(ped), ped);
    const rr = await montarGrafico(db2, G, ped, NOW);
    assert.ok(rr.ok, ped);
    const d2 = rr.dados;
    assert.equal(d2.dim, 'local', ped);
    assert.ok(d2.valor, ped);
    assert.doesNotMatch(d2.titulo, /campo|Não informado/i, ped);
    assert.match(d2.titulo, /^Valor das contas por (localidade|lugar|predio|prédio) e secretaria$/, ped + ' → ' + d2.titulo);
    assert.ok(d2.cats.every(c => c.pai && c.pai !== 'Não informado' && c.nome !== 'Não informado'), ped);
    assert.deepEqual([...new Set(d2.cats.map(c => c.pai))], ['SECRETARIAS', 'UNIDADES DE SAÚDE', 'ASSISTÊNCIA SOCIAL', 'ESCOLAS'], ped);
    assert.equal(d2.total, 36); assert.equal(d2.valorTotal, contas2.reduce((a, c) => a + c.valor, 0));
    const sec = d2.cats.filter(c => c.pai === 'SECRETARIAS').map(c => [c.nome, c.valor]);
    assert.deepEqual(sec, [['POÇOS DO MUNICÍPIO', 6400], ['ILUMINAÇÃO PÚBLICA', 4900]], ped);
  }
  let d3 = (await montarGrafico(db2, G, pedidos[0], NOW)).dados;
  pdf(d3, '7-contas-localidade-secretaria');
  // só por secretaria: o setor do cadastro (não "CONTROLE DE CONTAS")
  d3 = (await montarGrafico(db2, G, 'gráfico de pizza do valor das contas por secretaria', NOW)).dados;
  assert.deepEqual(d3.cats.map(c => c.nome), ['SECRETARIAS', 'UNIDADES DE SAÚDE', 'ASSISTÊNCIA SOCIAL', 'ESCOLAS']);
  assert.match(d3.titulo, /por secretaria$/);
  d3 = (await montarGrafico(db2, G, 'barras dos custos das contas por localidade', NOW)).dados;
  assert.equal(d3.cats[0].nome, 'POÇOS DO MUNICÍPIO'); assert.match(d3.titulo, /por localidade$/); assert.ok(!d3.cats.some(c => c.pai));
  d3 = (await montarGrafico(db2, G, 'barras das contas por fornecedor', NOW)).dados;
  assert.equal(d3.dim, 'fornecedor');
  d3 = (await montarGrafico(db2, G, 'colunas do valor das contas mês a mês', NOW)).dados;
  assert.equal(d3.dim, 'mes');
  // gráfico de linha (pedido do Ricardo, 14/12/2026): evolução mês a mês
  for (const ped of ['gráfico de linha dos gastos com energia', 'gráfico em linha do valor das contas', 'curva dos gastos com contas de água', 'evolução em linha dos gastos com contas']) {
    assert.ok(ehPedidoGrafico(ped), ped);
    const r = await montarGrafico(db2, G, ped, NOW); assert.ok(r.ok, ped);
    assert.equal(r.dados.dim, 'mes', ped); assert.equal(r.dados.formas[0], 'linha', ped);
  }
  d3 = (await montarGrafico(db2, G, 'gráfico de linha dos gastos com energia', NOW)).dados;
  assert.ok(d3.valor); pdf(d3, '9-contas-linha');
  // ranking dos lugares: por lugar, pelo valor, mesmo sem "por"
  for (const ped of ['ranking dos lugares que mais gastam com água', 'gráfico dos prédios que mais gastam', 'quais locais gastam mais com luz em gráfico']) {
    assert.ok(ehPedidoGrafico(ped), ped);
    const r = await montarGrafico(db2, G, ped, NOW); assert.ok(r.ok, ped);
    assert.equal(r.dados.dim, 'local', ped + ' → ' + r.dados.dim); assert.ok(r.dados.valor, ped); assert.doesNotMatch(r.dados.titulo, /lugare|predio |locai/, r.dados.titulo);
  }
  // um tipo só ("contas de água"): separa por lugar, não por tipo (daria uma barra só)
  d3 = (await montarGrafico(db2, G, 'gráfico das contas de água', NOW)).dados;
  assert.equal(d3.dim, 'local');
  // agrupamento que não existe: pergunta em vez de entregar um gráfico errado
  const rq = await montarGrafico(db2, G, 'gráfico de barras das contas por vereador', NOW);
  assert.equal(rq.ok, false); assert.equal(rq.motivo, 'agrupamento'); assert.equal(rq.palavra, 'vereador'); assert.ok(rq.opcoes.includes('localidade'));
  // "por favor" não é agrupamento
  assert.ok((await montarGrafico(db2, G, 'gráfico de barras das contas por tipo por favor', NOW)).ok);
  Object.assign(tables, salva);
}
// leitura de dois agrupamentos
g = lerGrafico('barras por localidade e secretaria'); assert.deepEqual([g.dim, g.campo, g.dim2], ['campo', 'localidade', 'secretaria']);
g = lerGrafico('barras dos lançamentos por espaço e por responsável'); assert.deepEqual([g.dim, g.dim2], ['espaco', 'responsavel']);
g = lerGrafico('barras por secretaria e depois por mês'); assert.deepEqual([g.dim, g.dim2], ['secretaria', 'mes']);
g = lerGrafico('pizza por bairro'); assert.equal(g.dim2, null);
assert.doesNotMatch(lerGrafico('gráfico dos prédios que mais gastam').resto, /predios/);
// lançamentos por espaço e secretaria: blocos por secretaria
dd = (await montarGrafico(db, G, 'barras dos lançamentos por espaço e secretaria', NOW)).dados;
assert.equal(dd.dim, 'espaco'); assert.deepEqual([...new Set(dd.cats.map(c => c.pai))], ['INFRAESTRUTURA', 'SAÚDE', 'DEFESA CIVIL']);
pdf(dd, '8-espacos-por-secretaria');

// títulos com a palavra certa, com acento e no singular
for (const [ped, re] of [['barras dos lançamentos por responsável', /por responsável$/], ['barras dos lançamentos por responsavel', /por responsável$/], ['barras dos lançamentos por espaço', /por espaço$/], ['barras dos lançamentos por espacos', /por espaço$/]]) {
  const r = await montarGrafico(db, G, ped, NOW); assert.ok(r.ok, ped); assert.match(r.dados.titulo, re, ped + ' → ' + r.dados.titulo);
}
// texto sempre legível sobre as cores (branco no escuro, escuro no claro)
assert.deepEqual(textoSobre([30, 128, 84]), [255, 255, 255]);
assert.notDeepEqual(textoSobre([230, 165, 50]), [255, 255, 255]);
console.log('telegram-graficos: ok');
