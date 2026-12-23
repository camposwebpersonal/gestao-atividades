// 📍 Bairro ou distrito na Secretaria da Mulher (Ricardo, 23/12/2026): a lista oficial, a grafia padronizada, o bairro de
// cada lançamento (a ocorrência herda o da ficha), o agrupamento por bairro e o pedido do PEPE (site e Telegram).
// Dados de mentira.
import assert from 'node:assert/strict';
import {canonBairro, bairroPeloEndereco, bairroDe, opcoesBairro, lancamentosMulher, filtrarB, agruparB, fraseB, lerPedidoBairros, LUGARES} from '../js/mulher-bairros-dados.js';
import {pedeBairrosMulher, lerPedidoBairrosTg, lancamentosDoPedido, filtrosBairros, textoBairros, cbBairros, lerCbBairros} from '../supabase/functions/telegram-bot/bairros.ts';
import {pedeVeiculo} from '../supabase/functions/telegram-bot/veiculo.ts';

// grafia padronizada
const c = t => canonBairro(t)?.nome;
assert.equal(c('centro'), 'Centro');
assert.equal(c('cohab'), 'Vila da COHAB');
assert.equal(c('Vila do Ferro Velho'), 'Vila Ferro Velho');
assert.equal(c('Distrito de Henrique Dias, Centro'), 'Henrique Dias', 'o distrito vale mais que o "Centro" do distrito');
assert.equal(c('Alto Rio Branco, Centro'), 'Alto do Rio Branco');
assert.equal(c('Arcilon Alves Freire, Vila da Caixa'), 'Vila da Caixa');
assert.equal(c('Albuquerque'), 'Albuquerque Né');
assert.equal(c('Sítio Caldeirão'), 'Zona rural');
assert.deepEqual(canonBairro('Centro (Triunfo)'), {nome: 'Triunfo', tipo: 'fora', lista: true}, 'cidade de fora fica com o nome da cidade');
assert.equal(c('recife'), 'Recife');
assert.equal(canonBairro('Distrito de Caroalina').tipo, 'povoado');
assert.equal(canonBairro('Rio da Barra').tipo, 'distrito');
assert.deepEqual(canonBairro('vila são josé'), {nome: 'Vila São José', tipo: 'outro', lista: false}, 'lugar novo fica com letras certinhas');
assert.equal(canonBairro(''), null);
// os 4 distritos do IBGE estão na lista
for (const d of ['Albuquerque Né', 'Algodões', 'Henrique Dias', 'Rio da Barra']) assert.equal(LUGARES.find(l => l.nome === d)?.tipo, 'distrito', d);

// pistas no endereço (só quando dá certeza)
assert.equal(bairroPeloEndereco('Rua do Comércio, s/n, Povoado Moderna')?.nome, 'Moderna');
assert.equal(bairroPeloEndereco('Sítio Cerecé')?.nome, 'Zona rural');
assert.equal(bairroPeloEndereco('Rua Cruzeiro do Nordeste (Rua 1), 53'), null, 'nome de rua não é o povoado');
assert.equal(bairroPeloEndereco('Rua Terezinha Laete, 36 (Mário Melo)')?.nome, 'Mário Melo');
assert.equal(bairroPeloEndereco('Rua da Feira, 10'), null);

// opções: oficiais + nomes novos já usados, sem repetir, a cidade primeiro com o Centro no topo
const ops = opcoesBairro(['centro', 'Vila São José', 'vila são josé']);
assert.equal(ops[0].nome, 'Centro');
assert.equal(ops.filter(o => o.nome === 'Vila São José').length, 1);
assert.equal(ops.filter(o => o.nome === 'Centro').length, 1);

// lançamentos: a ocorrência herda o bairro da ficha; seções do veículo e o levantamento da rede não contam
const grupos = [
  {id: 'cad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'smu', extra_fields: {mulher_cadastro: 1}},
  {id: 'at', name: 'ATENDIMENTOS', demanda_secretaria_id: 'smu', extra_fields: '{"modulo":"atendimentos"}'},
  {id: 'vm', name: 'VEÍCULO SECMULHER', demanda_secretaria_id: 'smu', extra_fields: {}},
  {id: 'lev', name: 'LEVANTAMENTO DA REDE', demanda_secretaria_id: 'smu', extra_fields: {mulher_levantamento: 1}},
  {id: 'out', name: 'OUTRA', demanda_secretaria_id: 'saude', extra_fields: {}},
];
const items = [
  {id: 'm1', atividade_id: 'cad', description: 'PESSOA UM', extra_fields: {'Bairro / localidade': 'centro'}, created_at: '2026-12-01T10:00:00Z'},
  {id: 'm2', atividade_id: 'cad', description: 'PESSOA DOIS', extra_fields: {'Bairro / localidade': 'Distrito de Henrique Dias'}, created_at: '2026-11-01T10:00:00Z'},
  {id: 'm3', atividade_id: 'cad', description: 'PESSOA TRÊS', extra_fields: {}, created_at: '2026-12-05T10:00:00Z'},
  {id: 'a1', atividade_id: 'at', description: 'PESSOA UM', extra_fields: {_mulher_id: 'm1'}, created_at: '2026-12-10T10:00:00Z'},
  {id: 'vs', atividade_id: 'vm', description: 'VISITAS DOMICILIARES', extra_fields: {}},
  {id: 'lv', atividade_id: 'lev', description: 'LEVANTAMENTO 2026', extra_fields: {}},
  {id: 'x', atividade_id: 'out', description: 'NÃO É DA MULHER', extra_fields: {'Bairro / localidade': 'Centro'}},
];
const subitems = [
  {id: 'o1', item_id: 'm2', description: 'Acolhimento', extra_fields: {Data: '2026-12-12'}},
  {id: 'v1', item_id: 'vs', description: 'PESSOA UM', extra_fields: {_vm_tipo: 'visita', 'Data da visita': '2026-12-20', 'Bairro / localidade': 'Vila da COHAB'}},
];
const lista = lancamentosMulher({grupos, items, subitems}, 'smu');
assert.deepEqual(lista.map(l => l.id).sort(), ['a1', 'm1', 'm2', 'm3', 'o1', 'v1']);
const de = id => lista.find(l => l.id === id);
assert.deepEqual(de('o1').bairro, {nome: 'Henrique Dias', tipo: 'distrito', lista: true, herdado: true});
assert.equal(de('a1').bairro.nome, 'Centro', 'o atendimento herda o bairro da ficha da mulher');
assert.equal(de('m3').bairro, null);
assert.equal(de('o1').cat, 'Ocorrências');
assert.equal(de('v1').cat, 'Visitas do veículo');
assert.equal(de('o1').data, '2026-12-12');
assert.equal(bairroDe({extra_fields: {Bairro: 'cohab'}}).nome, 'Vila da COHAB', 'aceita o nome antigo do campo');

const r = agruparB(lista);
assert.equal(r.total, 6); assert.equal(r.sem, 1); assert.equal(r.lugares, 3);
assert.deepEqual(r.bairros[0], {nome: 'Centro', tipo: 'bairro', total: 2, cats: {'Mulheres cadastradas': 1, Atendimentos: 1}, mulheres: 1, ultimo: '2026-12-10'});
assert.equal(r.porTipo.distrito, 2);
assert.match(fraseB(r), /^6 lançamentos em 3 lugares · Centro concentra 2 \(40%\) · 3 na cidade e 2 nos distritos.*Falta o bairro em 1 lançamento/);
assert.deepEqual(filtrarB(lista, {from: '2026-12-01', to: '2026-12-31'}).map(l => l.id).sort(), ['a1', 'm1', 'm3', 'o1', 'v1']);
assert.deepEqual(filtrarB(lista, {bairro: 'henrique dias'}).map(l => l.id).sort(), ['m2', 'o1']);
assert.deepEqual(filtrarB(lista, {bairro: '∅'}).map(l => l.id), ['m3']);
assert.deepEqual(filtrarB(lista, {tipos: ['distrito']}).map(l => l.id).sort(), ['m2', 'o1']);

// pedido em frase livre (o mesmo no site e no Telegram)
for (const t of ['atendimentos da mulher por bairro', 'mapa do cuidado em pdf', 'mulheres do bairro Centro', 'PDF da mulher por distrito', 'lançamentos da secmulher em Henrique Dias este ano'])
  assert.ok(lerPedidoBairros(t) && pedeBairrosMulher(t), t);
for (const t of ['relatório das contas por bairro', 'como faço o cuidado por bairro', 'visitas domiciliares do veículo da mulher', 'plano da mulher executados', 'bairro Centro da saúde'])
  assert.equal(lerPedidoBairros(t), null, t);
assert.equal(lerPedidoBairros('fichas das mulheres da Vila da COHAB').bairro, 'Vila da COHAB');
assert.equal(lerPedidoBairros('lançamentos da mulher sem bairro').completar, true);
// o diário de bordo do veículo continua com o veículo (vem antes no Telegram)
assert.equal(pedeVeiculo('visitas domiciliares do veículo da mulher'), true);

const NOW = Date.parse('2026-12-23T15:00:00Z');
assert.deepEqual(lerPedidoBairrosTg('mulheres do bairro Centro este ano em pdf', NOW), {bairro: 'Centro', per: 'ano', pdf: true, completar: false});
const ped = {bairro: '', per: 'mes', pdf: false};
const {lista: dez} = lancamentosDoPedido({grupos, items, subitems}, 'smu', ped, NOW);
assert.equal(dez.length, 5);
assert.deepEqual(filtrosBairros(ped, NOW).slice(1), ['Região: todas', 'Tipo de lançamento: todos']);
const txt = textoBairros(dez, ped, NOW);
assert.match(txt, /cuidado por bairro/); assert.match(txt, /1\. 🏙️ <b>Centro<\/b>: 2/); assert.doesNotMatch(txt, /<script/);
assert.match(textoBairros(dez, {...ped, bairro: 'Centro'}, NOW), /PESSOA UM/);
// botões do Telegram: até 64 caracteres e ida e volta
const cb = cbBairros('Vila da COHAB', true, 'ano');
assert.ok(cb.length <= 64); assert.deepEqual(lerCbBairros(cb), {pdf: true, per: 'ano', bairro: 'Vila da COHAB'});
assert.deepEqual(lerCbBairros(cbBairros('', false, 'tudo')), {pdf: false, per: 'tudo', bairro: ''});
assert.equal(lerCbBairros('mb:x'), null);
console.log('mulher-bairros: ok');
