// Controle de contas fácil: peças puras (valor, mês, sugestões, lote, busca) e a aba "🔎 Procurar contas".
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function app(){
  const filters = {}; let html = '';
  const S = {isAdmin: true, secs: [{id: 's', name: 'Contas'}],
    items: [{id: 'a', atividade_id: 's', description: 'UNIDADES DE SAÚDE'}, {id: 'b', atividade_id: 's', description: 'ESCOLAS'}],
    subitems: [
      {id: 'l1', item_id: 'a', atividade_id: 's', description: 'HOSPITAL MUNICIPAL', extra_fields: {'CONTA CONTRATO': '7012345', 'UNIDADE VINCULADA': 'SAÚDE'}},
      {id: 'l2', item_id: 'b', atividade_id: 's', description: 'ESCOLA PRESIDENTE VARGAS', extra_fields: {'Unidade Vinculada': 'EDUCAÇÃO'}},
      {id: 'l3', item_id: 'b', atividade_id: 's', description: 'ESCOLA SÃO JOSÉ', extra_fields: {}}],
    contas: [
      {id: 'c1', atividade_id: 's', item_id: 'a', subitem_id: 'l1', tipo: 'Luz', mes_ano: '10/2026', valor: 1200, pago: true, data_vencimento: '2026-11-28', data_pagamento: '2026-11-20'},
      {id: 'c2', atividade_id: 's', item_id: 'a', subitem_id: 'l1', tipo: 'Luz', mes_ano: '11/2026', valor: 1300.5, pago: false, data_vencimento: '2026-12-28', numero_fatura: 'NF-22143'},
      {id: 'c3', atividade_id: 's', item_id: 'a', subitem_id: 'l1', tipo: 'Água', mes_ano: '11/2026', valor: 80, pago: false, data_vencimento: '2020-01-05'},
      {id: 'c4', atividade_id: 's', item_id: 'b', subitem_id: 'l2', tipo: 'Água', mes_ano: '11/2026', valor: 15.15, pago: true, observacao: 'paga no caixa'}]};
  const ctx = {console, S, scrollTo: () => {}, scrollY: 0, curSecId: 's', setTimeout, clearTimeout, requestAnimationFrame: f => f(), localStorage: {getItem: () => null, setItem: () => {}},
    document: {getElementById: id => filters[id] || null, querySelectorAll: () => [], querySelector: () => null}, setC: h => html = h};
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['../js/controle-contas.js', '../js/contas-facil.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, {filename: f});
  return {ctx, S, filters, html: () => html, F: ctx.ccFacil};
}

test('valor do jeito brasileiro vira número', () => {
  const {F} = app();
  assert.equal(F.parseValor('1.234,56'), 1234.56);
  assert.equal(F.parseValor('R$ 15,15'), 15.15);
  assert.equal(F.parseValor('1234.56'), 1234.56);
  assert.equal(F.parseValor('1.500'), 1500);
  assert.equal(F.parseValor('80'), 80);
  assert.ok(Number.isNaN(F.parseValor('')));
});

test('mês aceita várias formas e sempre guarda MM/AAAA', () => {
  const {F} = app();
  for (const [inp, out] of [['12/2026', '12/2026'], ['122026', '12/2026'], ['2026-12', '12/2026'], ['dez/2026', '12/2026'], ['dezembro de 2026', '12/2026'], ['dez 26', '12/2026'], ['1/26', '01/2026'], ['Março 2027', '03/2027'], ['13/2026', ''], ['abc', '']]) assert.equal(F.parseMesAno(inp), out, inp);
  assert.equal(F.mesExtenso('03/2027'), 'Março de 2027');
  assert.equal(F.somarMes('12/2026', 1), '01/2027');
  assert.equal(F.parseData('28/12/2026'), '2026-12-28');
  assert.equal(F.parseData('31/02/2026'), '');
});

test('sugestão usa o histórico: tipo comum, próximo mês, dia de vencimento e valores', () => {
  const {F, S} = app();
  const sug = F.sugestao(S.contas.filter(c => c.subitem_id === 'l1'), '');
  assert.equal(sug.tipo, 'Luz');
  assert.equal(sug.mes, '12/2026');
  assert.equal(sug.diaVenc, '28');
  assert.equal(sug.ultimoValor, 1300.5);
  assert.equal(F.vencimentoSugerido('12/2026', sug), '2027-01-28'); // vence no mês seguinte, como de costume
  assert.ok(F.valorEstranho(9000, sug.media));
  assert.ok(!F.valorEstranho(1250, sug.media));
});

test('aviso de conta repetida (mesmo local, tipo e mês)', () => {
  const {F, S} = app();
  assert.equal(F.duplicadas(S.contas, 'l1', 'Luz', '11/2026').length, 1);
  assert.equal(F.duplicadas(S.contas, 'l1', 'Luz', '11/2026', 'c2').length, 0);
  assert.equal(F.duplicadas(S.contas, 'l1', 'Luz', '12/2026').length, 0);
});

test('várias de uma vez: lê linhas coladas da planilha e acha o local', () => {
  const {F, S} = app();
  const rows = F.parseLote('LOCAL\tTIPO\tMÊS\tVALOR\nHospital municipal\tLuz\t12/2026\t1.234,56\t28/01/2027\tpago\nescola vargas;Água;12/2026;15,15\nLUGAR QUE NÃO EXISTE\tLuz\t12/2026\t10', S.subitems, {});
  assert.equal(rows.length, 3);
  assert.equal(rows[0].local.id, 'l1'); assert.equal(rows[0].tipo, 'Luz'); assert.equal(rows[0].mes, '12/2026'); assert.equal(rows[0].valor, 1234.56); assert.equal(rows[0].venc, '2027-01-28'); assert.equal(rows[0].pago, true);
  assert.equal(rows[1].local.id, 'l2'); assert.equal(rows[1].valor, 15.15); assert.equal(rows[1].problemas.length, 0);
  assert.equal(rows[2].local, null); assert.match(rows[2].problemas.join(), /local não encontrado/);
  assert.equal(F.acharLocal('7012345', S.subitems).id, 'l1'); // pela conta contrato
});

test('aba Procurar: acha por fatura, conta contrato, valor e mês, com totais', () => {
  const a = app();
  a.ctx.ccSetModo('s', 'procurar');
  const painel = () => a.html().split('cc-procurar-panel').at(-1).split('cc-cadastro-panel')[0];
  assert.match(a.html(), /🔎 Procurar contas/);
  assert.match(painel(), /4 contas encontradas/);
  assert.match(painel(), /data-conta="c3"[^]*Vencida há/);
  for (const [q, achou, nao] of [['22143', 'c2', 'c1'], ['7012345 agua', 'c3', 'c2'], ['15,15', 'c4', 'c1'], ['out 2026', 'c1', 'c2'], ['escola', 'c4', 'c1'], ['caixa', 'c4', 'c2']]) {
    a.filters['cc-busca'] = {value: q}; a.ctx.renderControleContas('s');
    assert.match(painel(), new RegExp(`data-conta="${achou}"`), q);
    assert.doesNotMatch(painel(), new RegExp(`data-conta="${nao}"`), q);
  }
  a.filters['cc-busca'].value = '';
  a.ctx.ccProcurarSituacao('s', 'vencida');
  assert.match(painel(), /1 conta encontrada/); assert.match(painel(), /data-conta="c3"/); assert.doesNotMatch(painel(), /data-conta="c2"/);
  a.ctx.ccProcurarSituacao('s', ''); a.ctx.ccProcurarSecretaria('s', 'EDUCAÇÃO');
  assert.match(painel(), /data-conta="c4"/); assert.doesNotMatch(painel(), /data-conta="c1"/);
  assert.match(a.html(), /Limpar filtros/);
  a.ctx.ccLimparFiltros('s');
  assert.match(painel(), /4 contas encontradas/);
});

test('visão geral oferece a porta Procurar e o topo tem ＋ Lançar conta', () => {
  const a = app(); a.ctx.renderControleContas('s');
  assert.match(a.html(), /Procurar uma conta/);
  assert.match(a.html(), /＋ Lançar conta/);
  assert.equal((a.html().match(/class="ccn-door /g) || []).length, 5);
});
