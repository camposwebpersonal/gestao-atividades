// Controle de Contas › filtros de tudo (js/contas-filtros.js), iguais em todas as abas (pedido do Ricardo, 23/12/2026):
// ano (abre no atual), mês, intervalo de datas, secretaria, local ou grupo de unidades (USF), tipo e situação.
const assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const Y = String(new Date().getFullYear());
const DOM = {};
const ctx = {console, Date, document: {getElementById: id => DOM[id] || null}};
ctx.window = ctx; ctx.globalThis = ctx;
ctx.S = {items: [{id: 'cat', atividade_id: 'cc', description: 'UNIDADES DE SAÚDE'}, {id: 'esc', atividade_id: 'cc', description: 'ESCOLAS'}],
  subitems: [{id: 'u1', item_id: 'cat', description: 'USF NOVA SERTÂNIA', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}, {id: 'u2', item_id: 'cat', description: 'USF MÁRIO MELO', extra_fields: {'Unidade Vinculada': 'SAÚDE'}},
    {id: 'e1', item_id: 'esc', description: 'ESCOLA VARGAS', extra_fields: {'Unidade Vinculada': 'EDUCAÇÃO'}}],
  contas: [{id: 'a', atividade_id: 'cc', subitem_id: 'u1', tipo: 'Luz', mes_ano: `01/${Y}`, valor: 10, pago: true, data_vencimento: `${Y}-01-20`},
    {id: 'b', atividade_id: 'cc', subitem_id: 'u2', tipo: 'Água', mes_ano: `03/${Y}`, valor: 20, pago: false, data_vencimento: `${Y}-03-20`},
    {id: 'c', atividade_id: 'cc', subitem_id: 'e1', tipo: 'Luz', mes_ano: `03/${Y}`, valor: 30, pago: false, data_vencimento: '2099-01-01'}]};
vm.createContext(ctx);
for (const f of ['js/contas-completo.js', 'js/contas-filtros.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx);
const F = ctx.ccFiltros;
let f = F.ler('cc');
assert.equal(f.ano, Y, 'abre no ano atual');
assert.equal(F.temFiltro('cc', f), false, 'o ano atual não conta como filtro');
const bar = F.campos('cc');
for (const id of ['cc-filtro-ano', 'cc-filtro-mes', 'cc-filtro-de', 'cc-filtro-ate', 'cc-filtro-sec', 'cc-filtro-local', 'cc-filtro-tipo', 'cc-filtro-pago']) assert.ok(bar.includes(`id="${id}"`), 'faltou na barra: ' + id);
assert.match(bar, /value="f:USF"[^>]*>USF · todas as 2 unidades/, 'grupo das USF no filtro do local');
assert.match(bar, /Filtros aplicados:.*Ano: <b>\d{4}<\/b>.*Local: <b>Todos<\/b>/);
// o que a barra mostra é o que vale (a tela lê os campos)
const set = v => { DOM['cc-filtros-bar'] = {dataset: {sec: 'cc'}}; for (const [k, id] of Object.entries({ano: 'cc-filtro-ano', mes: 'cc-filtro-mes', de: 'cc-filtro-de', ate: 'cc-filtro-ate', sec: 'cc-filtro-sec', local: 'cc-filtro-local', tipo: 'cc-filtro-tipo', pago: 'cc-filtro-pago', busca: 'cc-busca'})) DOM[id] = {value: v[k] ?? (k === 'ano' ? Y : '')}; };
const conta = id => ctx.S.contas.find(c => c.id === id), loc = id => ctx.S.subitems.find(l => l.id === id);
set({local: 'f:USF'}); let x = F.extra('cc');
assert.deepEqual(['u1', 'u2', 'e1'].map(id => x.local(loc(id))), [true, true, false], 'grupo USF = cada USF');
set({mes: '3'}); f = F.ler('cc');
assert.deepEqual(['a', 'b', 'c'].map(id => F.passa(f, conta(id), 'cc')), [false, true, true], 'mês de março');
set({ano: '', de: `${Y}-03-01`, ate: `${Y}-03-31`}); f = F.ler('cc');
assert.deepEqual(['a', 'b', 'c'].map(id => F.passa(f, conta(id), 'cc')), [false, true, false], 'intervalo pelo vencimento');
assert.match(F.aplicadosTxt('cc', f), new RegExp(`Período: 01/03/${Y} a 31/03/${Y}`));
set({pago: 'vencida'}); f = F.ler('cc');
assert.deepEqual(['a', 'b', 'c'].map(id => F.passa(f, conta(id), 'cc')), [false, Number(Y) * 10000 + 320 < Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')), false], 'só vencidas');
set({sec: 'EDUCAÇÃO', tipo: 'Luz'}); f = F.ler('cc'); x = F.extra('cc');
assert.deepEqual(['u1', 'e1'].map(id => x.local(loc(id))), [false, true]);
assert.match(F.aplicadosTxt('cc', f), /Secretaria: EDUCAÇÃO · Local: Todos · Tipo de conta: Luz/);
console.log('contas-filtros: ok');
