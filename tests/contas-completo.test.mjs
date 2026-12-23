// 📊 Relatório completo de contas (js/contas-completo.js): dados, leitura do pedido e o Pepe do Telegram.
import assert from 'node:assert/strict';
import '../js/contas-completo.js';
import {entender, frase} from '../supabase/functions/telegram-bot/relatorio.ts';
const CC = globalThis.__contasCompleto;

const secs = [{id: 'gc', name: 'CONTROLE DE CONTAS'}, {id: 'gs', name: 'SEGUROS'}];
const items = [{id: 'cE', atividade_id: 'gc', description: 'ESCOLAS'}, {id: 'cS', atividade_id: 'gc', description: 'SECRETARIAS'}, {id: 'cF', atividade_id: 'gs', description: 'FROTA EDUCAÇÃO - MAPFRE'},
  {id: 'k1', atividade_id: 'cad', description: 'ESCOLA MUNICIPAL PRESIDENTE VARGAS', extra_fields: {'Unidade Vinculada': 'EDUCAÇÃO', 'Conta Contrato': '22143'}},
  {id: 'k2', atividade_id: 'cad', description: 'USF HENRIQUE DIAS', extra_fields: {'Unidade Vinculada': 'SAÚDE', 'Distrito / Povoado / Sitio / Vila': 'HENRIQUE DIAS'}}];
const subitems = [
  {id: 'l1', item_id: 'cE', parent_type: 'item', description: 'antigo', extra_fields: {cadastro_id: 'k1', 'Número Do Relógio Da Neoenergia': 'A20N1'}},
  {id: 'l2', item_id: 'cS', parent_type: 'item', description: 'USF H DIAS', extra_fields: {cadastro_id: 'k2'}},
  {id: 'l3', item_id: 'cS', parent_type: 'item', description: 'ILUMINAÇÃO PÚBLICA', extra_fields: {agrupador: true, 'Unidade Vinculada': 'INFRAESTRUTURA'}},
  {id: 'l4', item_id: 'cS', parent_type: 'item', description: 'PRAÇA SEM CONTA', extra_fields: {'Unidade Vinculada': 'INFRAESTRUTURA'}},
  {id: 'l5', item_id: 'cE', parent_type: 'item', description: 'CRECHE SEM SECRETARIA', extra_fields: {}},
  {id: 'v1', item_id: 'cF', parent_type: 'item', description: 'ÔNIBUS', extra_fields: {}}];
const c = (id, sub, mes, tipo, valor, pago, venc, extra = {}) => ({id, atividade_id: sub === 'v1' ? 'gs' : 'gc', valor, extra_fields: {subitem_id: sub, mes_ano: mes, tipo, pago, data_vencimento: venc, ...extra}});
const contas = [
  c('a', 'l1', '01/2026', 'Luz', 100, true, '2026-01-20'), c('b', 'l1', '01/2026', 'Luz', 50.5, false, '2026-02-10'), c('b2', 'l1', '02/2026', 'Água', 30, true, '2026-02-20'),
  c('d', 'l2', '11/2026', 'Água', 20, false, '2026-12-28'), c('e', 'l3', '03/2026', 'Luz', 1000, true, '2026-03-30'), c('f', 'l1', '05/2025', 'Luz', 999, true, '2025-05-20'),
  c('g', 'v1', '01/2026', 'Seguro', 5000, false, '2026-01-01'),
  // registro gravado como texto (como no banco antigo): também conta
  {id: 'h', atividade_id: 'gc', valor: 12, extra_fields: JSON.stringify({subitem_id: 'l5', mes_ano: '12/2026', tipo: 'Internet', pago: true})},
];
// tudo que o financeiro paga (Ricardo, 23/12/2026): sem gids, o Controle de contas junta as parcelas dos SEGUROS
{ const dt = CC.dados({secs, items, subitems, contas, hoje: '2026-12-23'});
  assert.equal(dt.tot.qtd, 7, 'com as parcelas dos SEGUROS juntas');
  assert.deepEqual(CC.escopo(secs, 'gc'), ['gc', 'gs'], 'o Controle de contas inclui o grupo SEGUROS');
  assert.deepEqual(CC.escopo(secs, 'gs'), ['gs'], 'a tela dos SEGUROS continua só com os seguros');
  const onibus = dt.secs.flatMap(g => g.predios.map(p => [g.nome, p.nome])).find(x => x[1] === 'ÔNIBUS');
  assert.deepEqual(onibus, ['EDUCAÇÃO', 'ÔNIBUS'], 'veículo do seguro vai para a secretaria do nome do grupo ("FROTA EDUCAÇÃO - MAPFRE")');
  assert.equal(CC.predioDe({id: 'x', description: 'MOBI - SNO2F48', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}, {description: 'MULTAS DE TRÂNSITO (FROTA)'}, null).sec, 'SAÚDE', 'multa espelhada: secretaria da multa');
  assert.ok(dt.porTipo.some(x => x.tipo === 'Seguro'), 'tipo de conta Seguro no resumo'); }
const base = {secs, items, subitems, contas, gids: ['gc'], hoje: '2026-12-23'};
let d = CC.dados(base);
assert.equal(d.ano, '2026', 'abre no ano de hoje');
assert.deepEqual(d.anos, ['2026', '2025']);
assert.equal(d.tot.qtd, 6, 'só o ano escolhido e só o grupo pedido (gids)');
assert.equal(d.tot.total, 1212.5);
assert.deepEqual([d.tot.pago, d.tot.apagar, d.tot.vencido, d.tot.qVenc], [1142, 20, 50.5, 1]);
// secretaria = "Unidade Vinculada" do cadastro (ou do registro); sem ela, a categoria; nome do cadastro vale
assert.deepEqual(d.secs.map(g => [g.n, g.nome, g.qtd]), [[1, 'EDUCAÇÃO', 3], [2, 'ESCOLAS', 1], [3, 'INFRAESTRUTURA', 1], [4, 'SAÚDE', 1]]);
const edu = d.secs[0], vargas = edu.predios[0];
assert.equal(vargas.nome, 'ESCOLA MUNICIPAL PRESIDENTE VARGAS');
assert.deepEqual([vargas.contrato, vargas.relogio], ['22143', 'A20N1']);
assert.deepEqual(vargas.tipos.map(t => t.tipo), ['Luz', 'Água'], 'tipos na ordem de sempre');
const luzJan = vargas.tipos[0].meses[0];
assert.deepEqual([luzJan.v, luzJan.sit, luzJan.qtd], [150.5, 'vencida', 2], 'duas contas no mês: soma e a pior situação');
assert.equal(vargas.tipos[0].meses[1], null);
assert.equal(d.secs.find(g => g.nome === 'INFRAESTRUTURA').semConta.join(), 'PRAÇA SEM CONTA');
assert.ok(d.secs.find(g => g.nome === 'INFRAESTRUTURA').predios[0].resumo, 'registro-resumo (sem cadastro) marcado');
assert.equal(d.porMes[0].total, 150.5); assert.equal(d.porMes[2].total, 1000);
assert.equal(d.mesMaior.mes, 2);
assert.deepEqual(d.pendentes.map(x => [x.predio, x.sit]), [['ESCOLA MUNICIPAL PRESIDENTE VARGAS', 'vencida'], ['USF HENRIQUE DIAS', 'apagar']], 'agrupadas por secretaria › prédio');
assert.equal(d.pendentes[0].dias, 316);
assert.equal(d.top.find(x => x.pos === 1).nome, 'ILUMINAÇÃO PÚBLICA', '1º lugar no gasto');
assert.deepEqual(d.top.map(x => x.sec), [...d.top.map(x => x.sec)].sort((a, b) => a.localeCompare(b, 'pt-BR')), 'os que mais gastaram vêm agrupados por secretaria');
assert.match(CC.filtrosTxt(d), /^Ano: 2026 · Secretaria: Todas · Local: Todos · Tipo de conta: Todos · Situação: Pagas e a pagar · Posição em 23\/12\/2026$/);
assert.equal(CC.situacao(d).mood, 'alert');
// filtros
d = CC.dados({...base, ano: '2025'}); assert.equal(d.tot.total, 999);
d = CC.dados({...base, sit: 'pago'}); assert.equal(d.tot.qtd, 4); assert.ok(!d.pendentes.length);
d = CC.dados({...base, sit: 'apagar'}); assert.equal(d.tot.qtd, 2);
d = CC.dados({...base, sit: 'vencida'}); assert.equal(d.tot.qtd, 1);
d = CC.dados({...base, tipo: 'agua'}); assert.deepEqual([d.tipo, d.tot.qtd], ['Água', 2]);
d = CC.dados({...base, secBusca: 'saude'}); assert.deepEqual([d.sec, d.tot.qtd, d.secs.length], ['SAÚDE', 1, 1]);
d = CC.dados({...base, secBusca: 'henrique dias'}); assert.deepEqual([d.sec, d.busca, d.tot.qtd], ['', 'henrique dias', 1], 'não é secretaria: vira o prédio/lugar');
d = CC.dados({...base, secBusca: 'xyzzy'}); assert.equal(d.secNaoAchada, 'xyzzy'); assert.equal(d.tot.qtd, 6);
d = CC.dados({...base, ano: '2024'}); assert.ok(d.vazio); assert.equal(CC.situacao(d).mood, 'calm');
assert.equal(CC.nomeArquivo(CC.dados({...base, secBusca: 'saude', sit: 'apagar'})), 'RELATORIO-COMPLETO-DE-CONTAS-2026-SAUDE-A-PAGAR.pdf');

// leitura do pedido
const L = t => CC.lerPedido(t, '2026-12-23');
assert.deepEqual(L('relatório completo das contas'), {ano: '', tipo: '', sit: '', pdf: false, secBusca: ''});
assert.deepEqual(L('Pepe me manda o relatório completo das contas pagas e a pagar de 2025 em PDF'), {ano: '2025', tipo: '', sit: '', pdf: true, secBusca: ''});
assert.equal(L('relatório geral das contas de luz da saúde').tipo, 'Luz');
assert.equal(L('relatório geral das contas de luz da saúde').secBusca, 'saude');
assert.equal(L('relatório completo das contas a pagar').sit, 'apagar');
assert.equal(L('relatório completo das contas vencidas').sit, 'vencida');
assert.equal(L('relatório anual das contas do ano passado').ano, '2025');
assert.equal(L('contas por secretaria').ano, '');
assert.ok(L('todas as contas pagas e a pagar'), 'sem lugar: o completo');
for (const t of ['relatório das contas pagas e a pagar de Henrique Dias', 'contas de luz vencidas', 'relógios da Celpe', 'fichas dos locais', 'relatório completo de saneamento',
  'como faço o relatório completo das contas', 'seguros vencidos', 'relatório completo das multas']) assert.equal(L(t), null, t);

// Pepe do Telegram: vai direto para o relatório completo, com texto e PDF
const G = [{id: 'gc', name: 'CONTROLE DE CONTAS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'},
  {id: 'gs', name: 'SEGUROS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'}];
const NOW = Date.parse('2026-12-23T12:00:00Z');
let e = entender('relatório completo das contas', G, false, NOW);
assert.deepEqual([e.acao, e.sel.grp, e.sel.per, e.fmt, !!e.sel.f.completo], ['pronto', '*', 'tudo', 'a', true], 'contas + seguros juntos');
e = entender('relatório completo das contas de 2025 só em pdf', G, false, NOW);
assert.deepEqual([e.fmt, e.sel.f.completo.ano], ['p', '2025']);
e = entender('relatório das contas pagas e a pagar de Henrique Dias', G, false, NOW);
assert.equal(e.sel.f?.completo, undefined, 'lugar dito sem "completo": relatório de contas de sempre');
assert.equal(frase({completo: {}, resumo: 'X'}), 'X');
// ── pedido do Ricardo (23/12/2026): mês, intervalo de datas, local e grupos de unidades (ex.: todas as USF) ──
assert.deepEqual(CC.familias([{id: 1, nome: 'USF NOVA SERTÂNIA'}, {id: 2, nome: 'USF MÁRIO MELO'}, {id: 3, nome: 'POSTO DE SAÚDE DE MODERNA'}, {id: 4, nome: 'POSTO DE SAÚDE DE X'}, {id: 5, nome: 'CAPS'}]).map(g => [g.rot, g.ids.length]),
  [['POSTO DE SAÚDE', 2], ['USF', 2]], 'grupo = primeira palavra repetida; palavra genérica leva a seguinte junto');
let dm = CC.dados({...base, mes: 1});
assert.equal(dm.tot.qtd, 2, 'só janeiro'); assert.ok(dm.filtros.some(f => f.rot === 'Mês' && f.val === 'Janeiro'));
dm = CC.dados({...base, de: '2026-02-01', ate: '2026-03-31'});
assert.deepEqual(dm.tot.qtd, 3, 'intervalo pelo vencimento (fev a mar)'); assert.ok(dm.filtros.some(f => f.rot === 'Período' && f.val === '01/02/2026 a 31/03/2026'));
dm = CC.dados({...base, local: 'l1'});
assert.deepEqual([dm.tot.qtd, dm.localRot], [3, 'ESCOLA MUNICIPAL PRESIDENTE VARGAS']);
const subs2 = [...subitems, {id: 'l6', item_id: 'cS', parent_type: 'item', description: 'USF MÁRIO MELO', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}];
dm = CC.dados({...base, subitems: subs2, local: 'f:USF'});
assert.equal(dm.grupo.rot, 'USF'); assert.deepEqual(dm.unidades.map(p => [p.nome, p.qtd, p.nomesTipos.join(',')]), [['USF HENRIQUE DIAS', 1, 'Água'], ['USF MÁRIO MELO', 0, '']], 'cada USF separada, com seus tipos');
assert.ok(dm.filtros.some(f => f.rot === 'Local' && f.val === 'USF (todas as 2 unidades)'));
assert.deepEqual(CC.dados(base).porTipo.map(x => [x.tipo, x.nPredios]), [['Luz', 2], ['Água', 2], ['Internet', 1]], 'resumo por tipo com o nº de prédios');
assert.deepEqual(CC.lerPedido('relatório completo das contas de março de 2026', '2026-12-23').mes, 3);
assert.equal(CC.lerPedido('relatório completo das contas da usf 13 de maio', '2026-12-23').mes, undefined, '"13 de maio" é nome de lugar');
// 💬 perguntas livres de valor (Ricardo, 23/12/2026) e relatório de qualquer período
{ const H = '2026-12-23';
  assert.deepEqual(CC.lerPergunta('Pepe me diga qual o valor do aluguel da casa da juventude?', H), {tipo: 'Aluguel', termos: ['casa', 'juventude']});
  assert.deepEqual(CC.lerPergunta('Pepe, qual o valor da luz do mês de agosto de 2026 do conselho tutelar de Sertânia?', H), {tipo: 'Luz', mes: 8, ano: '2026', termos: ['conselho', 'tutelar', 'sertania']});
  assert.equal(CC.lerPergunta('qual o relógio do mercado público', H), null, 'pergunta de ficha não é de valor');
  assert.equal(CC.lerPergunta('relatório completo das contas de luz', H), null, 'pedido de relatório não é pergunta de valor');
  const o = {secs, items, subitems, contas, hoje: H};
  let r = CC.responder(o, CC.lerPergunta('qual o valor da luz da escola presidente vargas?', H));
  assert.match(r.texto, /Luz de ESCOLA MUNICIPAL PRESIDENTE VARGAS \(EDUCAÇÃO\): a última lançada é de janeiro\/2026: R\$ 150,50 em 2 contas/, r.texto);
  r = CC.responder(o, CC.lerPergunta('quanto foi a água da usf henrique dias em novembro de 2026', H));
  assert.match(r.texto, /Água de USF HENRIQUE DIAS \(SAÚDE\) em novembro\/2026: R\$ 20,00, a pagar, vence em 28\/12\/2026/);
  r = CC.responder(o, CC.lerPergunta('qual o valor da luz da presidente vargas em maio de 2026', H));
  assert.match(r.texto, /não achei a de maio\/2026; a mais recente antes disso é de janeiro\/2026/);
  r = CC.responder(o, CC.lerPergunta('qual o valor do seguro do ônibus', H));
  assert.match(r.texto, /Seguro de ÔNIBUS \(EDUCAÇÃO\).*R\$ 5\.000,00, vencida em 01\/01\/2026, ainda não paga/, 'seguros entram nas perguntas');
  r = CC.responder(o, CC.lerPergunta('qual o valor da luz da educação em janeiro de 2026', H));
  assert.match(r.texto, /Luz da EDUCAÇÃO em janeiro\/2026: R\$ 150,50 em 2 contas de 1 local/, 'secretaria dita sozinha = total da secretaria');
  assert.equal(CC.responder(o, CC.lerPergunta('qual o valor da luz do castelo encantado', H)), null, 'lugar que não existe: segue para os outros caminhos');
  const pp = CC.lerPedido('pepe me dê o relatório dos dias 22 de Agosto a 14 de outubro de 2026 dos gastos de luz dá secretaria municipal de Saúde', H);
  assert.deepEqual([pp.de, pp.ate, pp.tipo, pp.ano], ['2026-08-22', '2026-10-14', 'Luz', '2026']);
  assert.deepEqual(CC.lerIntervalo(' contas de 01 09 2026 a 30 09 2026 ', H), {de: '2026-09-01', ate: '2026-09-30'});
  assert.deepEqual(CC.lerIntervalo(' de agosto a outubro de 2026 ', H), {de: '2026-08-01', ate: '2026-10-31'});
  const dp = CC.dados({...o, ...pp});
  assert.equal(dp.sec, 'SAÚDE'); assert.ok(dp.filtros.some(f => f.rot === 'Período' && f.val === '22/08/2026 a 14/10/2026'));
  assert.match(CC.situacao(dp).titulo, /de 22\/08\/2026 a 14\/10\/2026/);
  assert.match(CC.nomeArquivo(dp), /^RELATORIO-COMPLETO-DE-CONTAS-22-08-2026-A-14-10-2026-SAUDE-LUZ\.pdf$/);
  let e2 = entender('relatório de 22 de agosto a 14 de outubro de 2026 dos gastos de luz da secretaria de saúde em pdf', G, false, NOW);
  assert.deepEqual([e2.acao, e2.fmt, e2.sel.f.completo.de, e2.sel.f.completo.ate], ['pronto', 'p', '2026-08-22', '2026-10-14'], 'Telegram: período vai para o relatório completo'); }
console.log('contas-completo: ok');
