// Relatórios pelo bot do Telegram: leitura do pedido escrito, permissões e texto do relatório.
// Roda com o Node 22 (lê os .ts da função direto, sem compilar).
import assert from 'node:assert/strict';
import {periodo, lerPeriodo, lerDatas, lerFormato, lerFiltros, acharAlvo, noPeriodo, limitesUtc} from '../supabase/functions/telegram-bot/periodo.ts';
import {gruposPermitidos, acesso, montar, texto, nomeArquivo, frase, semFone, EXTINTORES_ID, entender, localDoPedido} from '../supabase/functions/telegram-bot/relatorio.ts';
import {gerarPdf} from '../supabase/functions/telegram-bot/pdf.ts';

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
// períodos escritos do jeito real
const per = t => { const p = lerPeriodo(t, NOW); return p && [p.from, p.to]; };
assert.deepEqual(per('saneamento semana passada'), ['2026-11-30', '2026-12-06']);
assert.deepEqual(per('esta semana'), ['2026-12-07', '2026-12-12']);
assert.deepEqual(per('postes do dia 5 ao 10'), ['2026-12-05', '2026-12-10']);
assert.deepEqual(per('de 5 a 10 de outubro'), ['2026-10-05', '2026-10-10']);
assert.deepEqual(per('de 1 a 15/11'), ['2026-11-01', '2026-11-15']);
assert.deepEqual(per('desde 01/11'), ['2026-11-01', '2026-12-12']);
assert.deepEqual(per('dezembro de 2025'), ['2025-12-01', '2025-12-31']);
assert.deepEqual(per('contas 12/2025'), ['2025-12-01', '2025-12-31']);
assert.deepEqual(per('Novembro/2026'), ['2026-11-01', '2026-11-30']);
assert.deepEqual(per('cisternas 2025'), ['2025-01-01', '2025-12-31']);
assert.deepEqual(per('ano passado'), ['2025-01-01', '2025-12-31']);
assert.deepEqual(per('ultimos 15 dias'), ['2026-11-28', '2026-12-12']);
assert.deepEqual(per('anteontem'), ['2026-12-10', '2026-12-10']);
assert.deepEqual(per('do mes 11'), ['2026-11-01', '2026-11-30']);
assert.equal(periodo('a:2025', NOW).label, 'Ano de 2025');
assert.equal(noPeriodo(periodo('semp', NOW)), 'na semana passada');
assert.equal(lerFormato('por escrito'), 't');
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
assert.deepEqual(acharAlvo('sanemento novembro', grupos, secs).grupos.map(g => g.id), ['g1']); // erro de digitação
assert.deepEqual(acharAlvo('iluminacao publica', grupos, secs).grupos.map(g => g.id), ['g2']); // apelido
assert.deepEqual(acharAlvo('pipa defesa civil', grupos, secs).grupos.map(g => g.id), ['g4']); // espaço + secretaria
assert.equal(acharAlvo('infra', grupos, secs).secretaria?.id, 's1');
{
  // Sala Lilás (Secretaria da Mulher): o PEPE acha o grupo pelo nome e o trata como dado da Mulher
  const GS = [{id: 'sl', name: 'SALA LILÁS', secId: 'sm', secName: 'SECRETARIA DA MULHER', modulo: 'atendimentos', tipo: 'itens', mulher: true},
    {id: 'mc', name: 'MULHERES CADASTRADAS', secId: 'sm', secName: 'SECRETARIA DA MULHER', modulo: 'atendimentos', tipo: 'itens', mulher: true}];
  for (const t of ['sala lilás', 'notificações da sala lilás', 'encaminhamentos da sala lilas']) assert.equal(entender(t, GS, false, NOW).sel.grp, 'sl', t);
  assert.equal(entender('sala lilás em pdf', GS, false, NOW).fmt, 'p');
}
{
  const G = [
    {id: 'g1', name: 'SANEAMENTO BÁSICO', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
    {id: 'g2', name: 'POSTES', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
    {id: 'c1', name: 'CONTAS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'},
    {id: 'm1', name: 'CONTROLE DE MULTAS', secId: 'mod:frota', secName: 'Frota e Veículos', modulo: 'frota', tipo: 'itens'},
  ];
  let e = entender('visão geral de novembro em pdf', G, false, NOW);
  assert.deepEqual([e.acao, e.sel.sec, e.sel.per, e.fmt], ['pronto', '*', 'm:2026-11', 'p']);
  e = entender('saneamento so pendentes semana passada', G, false, NOW);
  assert.deepEqual([e.sel.grp, e.sel.per, e.sel.f.sit], ['g1', 'semp', 'pend']);
  e = entender('multas', G, false, NOW);
  assert.equal(e.sel.grp, 'm1');
  e = entender('contas de agua vencidas', G, false, NOW);
  assert.deepEqual([e.sel.sec, e.sel.f.tipo, e.sel.f.sit], ['mod:contas', 'Água', 'late']);
  e = entender('relatório das contas pagas e a pagar de Henrique Dias', G, false, NOW);
  assert.deepEqual([e.acao, e.sel.per, e.sel.f?.sit, e.sel.f?.busca], ['pronto', 'tudo', undefined, 'henrique dias']);
  assert.equal(entender('e o mes passado?', G, true, NOW).acao, 'continuar');
  assert.equal(entender('cemiterios', G, false, NOW).acao, 'nao_achei');
  // contas: tipo + local, "a pagar" sem período = todas em aberto, seguros sem tipo
  const GC = [...G, {id: 's9', name: 'SEGUROS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'}];
  e = entender('Eu quero relatório PDF das contas de água de Henrique Dias', GC, false, NOW);
  assert.deepEqual([e.acao, e.sel.grp, e.sel.f.tipo, e.sel.f.busca, e.fmt], ['pronto', 'c1', 'Água', 'henrique dias', 'p']);
  e = entender('Contas a pagar', GC, false, NOW);
  assert.deepEqual([e.sel.sec, e.sel.grp, e.sel.f.sit, e.sel.per], ['mod:contas', '*', 'pend', 'tudo']);
  // "seguros vencidos" = a vigência das apólices (os veículos sem cobertura), não as faturas (15/12/2026)
  e = entender('seguros vencidos', GC, false, NOW);
  assert.deepEqual([e.acao, e.sel.grp, e.sel.per, e.sel.f.vig, e.sel.f.sit], ['pronto', 's9', 'tudo', 'venc', undefined]);
  e = entender('PDF dos seguros vencidos', GC, false, NOW);
  assert.deepEqual([e.sel.grp, e.sel.f.vig, e.fmt], ['s9', 'venc', 'p']);
  assert.equal(entender('seguros a vencer', GC, false, NOW).sel.f.vig, 'avencer');
  assert.equal(entender('seguro da frota', GC, false, NOW).sel.f.vig, 'todos');
  assert.equal(entender('apólices vencidas', GC, false, NOW).sel.f.vig, 'venc');
  // faturas do seguro continuam sendo contas
  e = entender('contas de seguro pagas', GC, false, NOW);
  assert.deepEqual([e.sel.grp, e.sel.f.vig, e.sel.f.sit], ['s9', undefined, 'done']);
  assert.equal(localDoPedido('contas de agua de henrique dias a pagar pdf'), 'henrique dias');
  // sem acesso ao módulo: o bot avisa em vez de procurar nos espaços de Demandas
  const SO_DEMANDAS = G.filter(g => g.secId === 's1');
  assert.deepEqual(entender('contas de agua de henrique dias', SO_DEMANDAS, false, NOW), {acao: 'sem_acesso', modulo: 'contas'});
  assert.deepEqual(entender('multas deste mes', SO_DEMANDAS, false, NOW), {acao: 'sem_acesso', modulo: 'frota'});
}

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
    {id: 'gf', name: 'VEÍCULOS', demanda_secretaria_id: null, extra_fields: {}},
    {id: 'gk', name: 'CONTROLE DE CONTAS', demanda_secretaria_id: null, extra_fields: {}},
  ],
  contas: [
    {id: 'c1', atividade_id: 'gk', valor: 100.5, extra_fields: JSON.stringify(JSON.stringify({tipo: 'Luz', item_id: 'L1', mes_ano: '11/2026', data_vencimento: '2026-11-20', pago: true, data_pagamento: '2026-11-18'}))},
    {id: 'c2', atividade_id: 'gk', valor: 50, extra_fields: {tipo: 'Água', item_id: 'L1', subitem_id: 'U1', mes_ano: '11/2026', data_vencimento: '2026-12-01', pago: false}},
    {id: 'c3', atividade_id: 'gk', valor: 70, extra_fields: {tipo: 'Luz', item_id: 'L2', mes_ano: '10/2026', data_vencimento: '2026-10-10', pago: false}},
  ],
  extintores: [
    {id: 'e1', inventory_code: 'EX-01', local_nome: 'Escola A', tipo_extintor: 'PQS', capacidade: 4, unidade_capacidade: 'kg', data_vencimento: '2027-05-01', status: 'ativo', aba_id: 'a1'},
    {id: 'e2', inventory_code: 'EX-02', placa: 'ABC1D23', veiculo_modelo: 'Gol', data_vencimento: '2027-01-01', status: 'necessita_recarga', aba_id: 'a2'},
  ],
  extintor_abas: [{id: 'a1', nome: 'Prédios'}, {id: 'a2', nome: 'Veículos'}],
  subitems: [{id: 'U1', item_id: 'i1', description: 'Trecho 1', status: 'pendente', concluded: 0, order_num: 1}],
  field_templates: [
    {atividade_id: 'g1', field_name: 'BAIRRO', order_num: 1},
    {atividade_id: 'g1', field_name: 'TELEFONE DE CONTATO', order_num: 2},
  ],
  items: [
    {id: 'i1', atividade_id: 'g1', description: 'Rua A <esgoto>', status: 'pendente', concluded: 0, deadline_date: '2026-11-20', created_at: '2026-11-05T12:00:00Z', created_by_name: 'MARIA', updated_at: '2026-11-07T15:00:00Z', updated_by_name: 'JOSE', extra_fields: {BAIRRO: 'Centro', 'TELEFONE DE CONTATO': '87999990000'}},
    {id: 'i2', atividade_id: 'g1', description: 'Rua B', status: 'concluido', concluded: 1, conclusion_date: '2026-11-10', created_at: '2026-11-08T12:00:00Z', extra_fields: {BAIRRO: 'Alto'}},
    {id: 'i3', atividade_id: 'g1', description: 'Rua C', status: 'pendente', concluded: 0, created_at: '2026-10-08T12:00:00Z', extra_fields: {}},
    {id: 'L1', atividade_id: 'gk', description: 'Escola Municipal', created_at: '2026-01-01T12:00:00Z', concluded: 0},
    {id: 'L2', atividade_id: 'gk', description: 'Posto de Saúde', created_at: '2026-01-01T12:00:00Z', concluded: 0},
    {id: 'f1', atividade_id: 'gf', description: 'Revisão do Gol', responsaveis: 'JUNIOR 87 9 9618 6025', status: 'pendente', concluded: 0, created_at: '2026-11-03T12:00:00Z', extra_fields: {PLACA: 'ABC1D23'}},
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
    range(a, z) { rows = rows.slice(a, z + 1); return b; },
    maybeSingle() { return Promise.resolve({data: rows[0] || null, error: null}); },
    then(res) { const r = rows.slice(0, lim); return res(head ? {count: r.length, data: null} : {data: r}); },
  };
  return b;
}, async rpc(fn, args) {
  if (fn === 'pms_bot_grupos') return {data: args.p_user === 'u-admin' ? [{id: 'g1', modulo: 'atendimentos'}, {id: 'gf', modulo: 'frota'}, {id: 'gk', modulo: 'contas'}, {id: 'gm', modulo: 'atendimentos'}, {id: 'gc', modulo: 'cadastros'}] : [{id: 'g4', modulo: 'atendimentos'}]};
  if (fn === 'pms_bot_module_allows') return {data: args.p_user === 'u-admin'};
  return {data: null, error: {message: 'rpc desconhecida'}};
}};

const todos = await gruposPermitidos(db, {escopo: 'todos'});
assert.deepEqual(todos.map(g => g.id).sort(), ['g1', 'g2', 'g4'], 'Mulher e cadastros ficam de fora');
const soInfra = await gruposPermitidos(db, {escopo: 'secretaria', escopo_id: 's1'});
assert.deepEqual(soInfra.map(g => g.id).sort(), ['g1', 'g2']);
const soPipa = await gruposPermitidos(db, {escopo: 'grupo', escopo_id: 'g4'});
assert.deepEqual(soPipa.map(g => g.id), ['g4']);
assert.deepEqual(await gruposPermitidos(db, {escopo: 'grupo', escopo_id: 'gm'}), [], 'nem com permissão direta');
const escolhidos = await gruposPermitidos(db, {escopo: 'todos', secretaria_ids: ['s2'], grupo_ids: ['g2']});
assert.deepEqual(escolhidos.map(g => g.id).sort(), ['g2', 'g4'], 'secretarias/espaços escolhidos decidem (mesma regra dos avisos)');
const listaDecide = await gruposPermitidos(db, {escopo: 'secretaria', escopo_id: 's1', secretaria_ids: ['s2']});
assert.deepEqual(listaDecide.map(g => g.id), ['g4'], 'com lista, vale a lista (igual a noAlcance)');

// ---- Telegram ligado ao login do site: o mesmo acesso do site, menos o que é protegido
const adm = await acesso(db, {user_id: 'u-admin', escopo: 'grupo', escopo_id: 'g4'});
assert.deepEqual(adm.map(g => g.id).sort(), [EXTINTORES_ID, 'g1', 'gf', 'gk', 'gm'].sort(), 'site decide; Mulher sai para quem tem acesso no site; cadastros continuam fora');
assert.equal(adm.find(g => g.id === 'gk').tipo, 'contas');
assert.equal(adm.find(g => g.id === 'gf').secId, 'mod:frota');
const comum = await acesso(db, {user_id: 'u-comum', escopo: 'todos'});
assert.deepEqual(comum.map(g => g.id), ['g4'], 'login ligado: o alcance dos avisos não amplia o acesso do site');
assert.ok(!comum.some(g => g.id === 'gm'), 'login sem acesso à Secretaria da Mulher no site: não vê pelo bot');

// ---- filtros escritos
assert.deepEqual(lerFiltros('saneamento novembro só pendentes pdf').f, {sit: 'pend'});
// as duas situações juntas = todas (Ricardo pediu "contas pagas e a pagar de Henrique Dias", 14/12/2026)
for (const t of ['contas pagas e a pagar de henrique dias', 'pendentes e concluídos da infraestrutura', 'a pagar e pagas', 'concluídos e não concluídos']) assert.equal(lerFiltros(t).f.sit, undefined, t);
for (const [t, s] of [['contas a pagar', 'pend'], ['contas não pagas', 'pend'], ['contas pagas', 'done'], ['não concluídos', 'pend'], ['contas vencidas', 'late']]) assert.equal(lerFiltros(t).f.sit, s, t);
assert.equal(lerFiltros('obras responsável nego em dezembro').f.resp, 'nego');
assert.equal(lerFiltros('iluminação bairro centro este mês').f.busca, 'centro');
assert.deepEqual(lerFiltros('contas de energia vencidas').f, {sit: 'late', tipo: 'Luz'});
assert.deepEqual(lerFiltros('saneamento "sitio novo" completo').f, {busca: 'sitio novo', subs: true, obs: true, aud: true});
assert.equal(lerFiltros('frota este ano quem criou').f.aud, true);
assert.equal(lerFiltros('saneamento última edição').f.aud, true);
assert.equal(semFone('JUNIOR CESAR 87 9 9618 6025'), 'JUNIOR CESAR');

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

// filtros no relatório de lançamentos
const g1 = todos.filter(g => g.id === 'g1');
const so = await montar(db, g1, periodo('mesp', NOW), NOW, {sit: 'pend', subs: true});
assert.equal(so.total, 1);
assert.match(so.filtros, /aguardam/);
assert.ok(so.linhas[0].subs.some(d => /Trecho 1/.test(d.nome)), 'subitens embaixo do lançamento, cada um na sua linha');
assert.equal((await montar(db, g1, periodo('mesp', NOW), NOW, {busca: 'alto'})).total, 1, 'busca nos campos (bairro)');
assert.equal((await montar(db, g1, periodo('tudo', NOW), NOW, {busca: '8799999'})).total, 0, 'telefone não serve de busca');
// campo do formulário e quem criou/editou
const porCampo = await montar(db, g1, periodo('tudo', NOW), NOW, {campo: 'BAIRRO', valor: 'centro', aud: true});
assert.deepEqual(porCampo.linhas.map(l => l.id), ['i1'], 'filtro por campo do formulário');
assert.match(porCampo.filtros, /BAIRRO: “centro”.*quem criou e editou/);
assert.ok(porCampo.linhas[0].detalhes.some(d => /Criado por MARIA em 05\/11\/2026 · Última edição por JOSE em 07\/11\/2026/.test(d)));
assert.equal((await montar(db, g1, periodo('tudo', NOW), NOW, {campo: 'BAIRRO', valor: 'norte'})).total, 0);
const frota = await montar(db, adm.filter(g => g.id === 'gf'), periodo('mesp', NOW), NOW);
assert.equal(frota.linhas[0].responsavel, 'JUNIOR', 'telefone sai do responsável');
assert.doesNotMatch(texto(frota, 'R'), /9618/);

// contas
const contas = await montar(db, adm.filter(g => g.id === 'gk'), periodo('mesp', NOW), NOW);
assert.equal(contas.tipo, 'contas');
assert.equal(contas.total, 2, 'mês de referência 11/2026');
assert.equal(contas.concluidos, 1);
assert.ok(contas.extras.some(e => /150,50/.test(e)), 'valor total');
assert.ok(contas.linhas.some(l => /Escola Municipal · Trecho 1/.test(l.nome)));
assert.match(frase(contas), /2 contas no período: 1 paga, 1 vencida\. Valor total R\$ 150,50/);
const vencidas = await montar(db, adm.filter(g => g.id === 'gk'), periodo('tudo', NOW), NOW, {sit: 'late', tipo: 'Luz'});
assert.deepEqual(vencidas.linhas.map(l => l.id), ['c3']);

// extintores
const ext = await montar(db, adm.filter(g => g.id === EXTINTORES_ID), periodo('tudo', NOW), NOW);
assert.equal(ext.total, 2);
assert.equal(ext.atrasados, 1);
assert.ok(ext.semResponsavel && ext.semPeriodo);
assert.match(texto(ext, 'R'), /Precisa de recarga/);

// seguros: a vigência de cada veículo (Ricardo, 15/12/2026: "PDF de todos os seguros vencidos")
tables.items.push({id: 'ap1', atividade_id: 'gs', description: 'FROTA EDUCAÇÃO - MAPFRE'}, {id: 'ap2', atividade_id: 'gs', description: 'FROTA MUNICÍPIO - PORTO SEGURO'});
tables.subitems = [...(tables.subitems || []),
  {id: 'v1', item_id: 'ap1', parent_type: 'item', description: 'VOLARE - SOE4E29', extra_fields: {Placa: 'SOE4E29', 'Apólice': '2143', Seguradora: 'MAPFRE', 'Vigência': '29/07/2025 a 29/07/2026'}},
  {id: 'v2', item_id: 'ap1', parent_type: 'item', description: 'GOL - QYH3I40', extra_fields: {Placa: 'QYH3I40', Seguradora: 'MAPFRE', 'Vigência': '26/11/2025 a 29/07/2026'}},
  {id: 'v3', item_id: 'ap2', parent_type: 'item', description: 'POLO - UHX0A64', extra_fields: {Placa: 'UHX0A64', Seguradora: 'PORTO SEGURO', 'Vigência': '01/07/2026 a 01/07/2027'}}];
const GS = [{id: 'gs', name: 'SEGUROS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'}];
const segV = await montar(db, GS, periodo('tudo', NOW), NOW, {vig: 'venc', dias: 30, termos: []});
assert.deepEqual([segV.total, segV.atrasados, segV.titulo], [2, 2, 'Seguros vencidos']);
assert.match(frase(segV), /2 veículos estão com o seguro vencido, em 1 apólice/);
assert.match(segV.filtros, /Situação da vigência: Vencidos/);
assert.ok(segV.seg && segV.seg.lista.length === 2);
assert.match(texto(segV, 'R'), /SOE4E29/);
const segT = await montar(db, GS, periodo('tudo', NOW), NOW, {vig: 'todos', dias: 30, termos: []});
assert.match(frase(segT), /3 veículos em 2 apólices: 2 vencidos, 0 a vencer em 30 dias e 1 em dia/);
const segB = await montar(db, GS, periodo('tudo', NOW), NOW, {vig: 'venc', dias: 30, termos: ['xyzw']});
assert.match(segB.resumo, /Não achei “xyzw”/);

// contratos da Licitação: a vigência de cada contrato, por secretaria
tables.items.push({id: 'l25', atividade_id: 'gl', description: '2025'});
tables.subitems.push({id: 'ps', item_id: 'l25', parent_type: 'item', description: 'SEC. SAÚDE'},
  {id: 'k1', item_id: 'l25', parent_id: 'ps', parent_type: 'subitem', description: 'Materiais ambulatoriais', extra_fields: {vigencia: '12/06/2026', contrato: '049/2025', fornecedor_numero: 'BR Distribuição Ltda, inscrita no CNPJ sob o nº 1'}},
  {id: 'k2', item_id: 'l25', parent_id: 'ps', parent_type: 'subitem', description: 'Oxigênio', extra_fields: {vigencia: '05/08/2027'}},
  {id: 'k3', item_id: 'l25', parent_id: 'ps', parent_type: 'subitem', description: 'Pregão', extra_fields: {vigencia: 'Revogado'}});
const GL = [{id: 'gl', name: 'LICITAÇÃO', secId: 'sa', secName: 'ADMINISTRAÇÃO', modulo: 'atendimentos', tipo: 'itens'}];
let ec = entender('contratos vencidos', GL, false, NOW);
assert.deepEqual([ec.acao, ec.sel.grp, ec.sel.f.vig, ec.sel.f.contratos], ['pronto', 'gl', 'venc', true]);
ec = entender('PDF das licitações a vencer nos próximos 60 dias', GL, false, NOW);
assert.deepEqual([ec.sel.f.vig, ec.sel.f.dias, ec.fmt], ['avencer', 60, 'p']);
const ctV = await montar(db, GL, periodo('tudo', NOW), NOW, ec.sel.f.vig && {vig: 'venc', dias: 30, termos: [], contratos: true});
assert.equal(frase(ctV), '1 contrato está vencido, em 1 secretaria.');
assert.match(texto(ctV, 'R'), /Contrato 049\/2025/);
assert.equal(ctV.seg.tipo, 'contratos');

// multas: o prazo de cada multa em aberto no Controle de Multas (vencimento ou, sem ele, o prazo de defesa)
tables.items.push(
  {id: 'mu1', atividade_id: 'gm', description: 'SNM6G64', extra_fields: {Placa: 'SNM6G64', 'Veículo': 'FIAT CRONOS', Secretaria: 'SAÚDE', 'Situação': 'Em aberto', Valor: '130,16', Vencimento: '2026-12-01', 'Infração': 'Velocidade'}},
  {id: 'mu2', atividade_id: 'gm', description: 'RZG6F82', extra_fields: {Placa: 'RZG6F82', Secretaria: 'SAÚDE', 'Situação': 'Em aberto', Vencimento: '', 'Observações': 'Notificação de autuação · PRAZO DE DEFESA/IDENTIFICAÇÃO DO CONDUTOR 22/12/2026 · x'}},
  {id: 'mu3', atividade_id: 'gm', description: 'PGT0063', extra_fields: {Placa: 'PGT0063', Secretaria: 'AGRICULTURA', 'Situação': 'Em aberto', Valor: '1467,35', Vencimento: '2027-03-10'}},
  {id: 'mu4', atividade_id: 'gm', description: 'PDR8887', concluded: 1, extra_fields: {Placa: 'PDR8887', Secretaria: 'GABINETE', 'Situação': 'Paga', Vencimento: '2026-11-07'}});
const GM = [{id: 'gm', name: 'CONTROLE DE MULTAS', secId: 'mod:frota', secName: 'Frota', modulo: 'frota', tipo: 'itens'}];
let em = entender('multas vencidas', GM, false, NOW);
assert.deepEqual([em.acao, em.sel.grp, em.sel.f.vig, em.sel.f.multas], ['pronto', 'gm', 'venc', true]);
assert.equal(entender('PDF das multas a vencer da saúde', GM, false, NOW).sel.f.vig, 'avencer');
assert.notEqual(entender('multas pagas', GM, false, NOW).sel?.f?.multas, true, 'multas pagas seguem pelo espaço');
const muV = await montar(db, GM, periodo('tudo', NOW), NOW, {vig: 'venc', dias: 30, termos: [], multas: true});
assert.equal(muV.titulo, 'Multas vencidas');
assert.match(frase(muV), /^1 multa está vencida, em 1 secretaria/);
assert.match(muV.filtros, /Situação: Vencidas/);
const muT = await montar(db, GM, periodo('tudo', NOW), NOW, {vig: 'todos', dias: 30, termos: [], multas: true});
assert.match(frase(muT), /3 multas em aberto em 2 secretarias .*: 1 vencida, 1 a vencer em 30 dias e 1 no prazo/);
assert.ok(muT.seg.lista.some(x => x.placa === 'RZG6F82' && /defesa/.test(x.vig)), 'prazo de defesa vale quando não há vencimento');
assert.ok(!muT.seg.lista.some(x => x.placa === 'PDR8887'), 'paga fica de fora');

// Recebimento de Leite: litros, valor e produtores do período (mesmo cálculo da tela, js/leite-dados.js)
tables.atividades.push({id: 'glt', name: 'RECEBIMENTO DE LEITE', extra_fields: {controle_leite: 1, produtores_grupo: 'gpr', leite_precos: {'2026-12-1': 3.5}}});
tables.items.push({id: 'pr1', atividade_id: 'gpr', description: 'MARIA DA CABRA', extra_fields: {'Nº': 1}}, {id: 'pr2', atividade_id: 'gpr', description: 'JOÃO BODE', extra_fields: {'Nº': 2}},
  {id: 'pr3', atividade_id: 'gpr', description: 'ANA', extra_fields: {'Nº': 3}},
  {id: 'lt1', atividade_id: 'glt', description: 'Coleta', extra_fields: {Data: '2026-12-03', leite_entregas: {pr1: 12, pr2: 4}}},
  {id: 'lt2', atividade_id: 'glt', description: 'Coleta', extra_fields: {Data: '2026-12-10', 'Preço por litro': '4,00', leite_entregas: {pr1: 8}}},
  {id: 'lt3', atividade_id: 'glt', description: 'Coleta', extra_fields: {Data: '2026-11-25', leite_entregas: {pr2: 30}}});
const GLT = [{id: 'glt', name: 'RECEBIMENTO DE LEITE', secId: 'sec-cedoca', secName: 'CEDOCA', modulo: 'atendimentos', tipo: 'itens'}, {id: 'gdl', name: 'DISTRIBUIÇÃO DE LEITE', secId: 'mod:distribuicao', secName: 'Distribuição', modulo: 'distribuicao', tipo: 'itens'}];
em = entender('quanto leite recebemos nesta quinzena', GLT, false, NOW);
assert.deepEqual([em.acao, em.sel.grp, em.sel.f.leite.kind, em.sel.f.leite.anchor], ['pronto', 'glt', 'quinzena', '2026-12-12']);
assert.equal(entender('PDF do leite de novembro', GLT, false, NOW).sel.f.leite.kind, 'mes');
assert.notEqual(entender('relatório da distribuição de leite', GLT, false, NOW).sel?.f?.leite != null, true, 'distribuição de leite segue pelo espaço');
const lt = await montar(db, GLT.slice(0, 1), periodo('tudo', NOW), NOW, em.sel.f);
assert.equal(lt.titulo, 'Leite recebido · 1ª quinz. DEZ/2026');
assert.match(lt.resumo, /^24 L recebidos em 2 dias .*R\$\s?88,00 a pagar, 2 de 3 produtores entregaram/);
assert.deepEqual(lt.linhas.map(l => [l.nome, l.criado]), [['1 · MARIA DA CABRA', '20 L'], ['2 · JOÃO BODE', '4 L']]);
assert.ok(lt.leite && lt.leite.gid === 'glt', 'o PDF usa a tela do leite');
const ltNov = await montar(db, GLT.slice(0, 1), periodo('tudo', NOW), NOW, entender('leite de novembro', GLT, false, NOW).sel.f);
assert.match(ltNov.resumo, /^30 L recebidos em 1 dia/);

// PDF de cada tipo abre sem erro
const {jsPDF} = await import('jspdf').catch(() => ({}));
if (jsPDF) for (const rel of [so, contas, ext]) assert.ok(gerarPdf(jsPDF, rel, 'Teste').length > 2000);
console.log('telegram-relatorios: ok');
