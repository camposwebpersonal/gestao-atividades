// PEPE: diário de bordo do veículo da Secretaria da Mulher (visitas domiciliares, viagens, cedência) pelo Telegram e pelo
// Pepe do site: entender o pedido, separar as saídas por tipo e período, km rodados e o texto. Os dados são de mentira.
import assert from 'node:assert/strict';
import {pedeVeiculo, lerPedidoVeiculo, ehGrupoVeiculo, saidasVeiculo, filtrosVeiculo, textoVeiculo, cbVeiculo, lerCbVeiculo, textoAgendaVisitas, roteiroVeiculo, textoRoteiro, filtrosRoteiro} from '../supabase/functions/telegram-bot/veiculo.ts';
import {perguntaDeTela} from '../supabase/functions/telegram-bot/telas.ts';
import {kmNum, kmRodados, resumoVm, fraseVm, dataVm, tipoVm, roteiroVisitasVm, semanaVm, zonaVm} from '../js/veiculo-mulher-dados.js';
import {pedeVeiculo as pedeVeiculoSite} from '../js/bot-periodo.js';

const NOW = Date.parse('2026-12-23T15:00:00Z');
for (const t of ['visitas domiciliares do veículo da mulher', 'viagens da secmulher de dezembro', 'cedências do carro da mulher em pdf', 'km rodados do veículo da mulher este mês', 'diário de bordo em pdf', 'veiculo secmulher', 'viagens da mulher'])
  { assert.equal(pedeVeiculo(t), true, t); assert.equal(pedeVeiculoSite(t), true, 'site: ' + t); }
for (const t of ['visitas domiciliares de dezembro', 'viagens do carro da saúde', 'plano da mulher executados', 'saneamento novembro pdf', 'cedência de servidor da educação', 'atendimentos da mulher'])
  assert.equal(pedeVeiculo(t), false, t);

assert.deepEqual(lerPedidoVeiculo('viagens da secmulher de dezembro em pdf', NOW), {tipo: 'viagem', per: 'm:2026-12', pdf: true});
assert.deepEqual(lerPedidoVeiculo('visitas domiciliares do veículo da mulher', NOW), {tipo: 'visita', per: 'tudo', pdf: false});
assert.equal(lerPedidoVeiculo('cedências do carro da mulher mês passado', NOW).tipo, 'cedencia');
assert.equal(lerPedidoVeiculo('cedências do carro da mulher mês passado', NOW).per, 'mesp');
assert.equal(lerPedidoVeiculo('diário de bordo', NOW).tipo, null);

assert.equal(ehGrupoVeiculo({name: 'VEÍCULO SECMULHER', extra_fields: '{"modulo":"atendimentos"}'}), true);
assert.equal(ehGrupoVeiculo({name: 'Diário', extra_fields: {veiculo_mulher: 1}}), true);
assert.equal(ehGrupoVeiculo({name: 'VEÍCULO DA MULHER', extra_fields: {modulo: 'frota'}}), false);

assert.equal(kmNum('12.345'), 12345); assert.equal(kmNum('12345,5'), 12345.5); assert.equal(kmNum(''), null); assert.equal(kmNum('km'), null);

const itens = [{id: 'i1', description: 'VISITAS DOMICILIARES'}, {id: 'i2', description: 'VIAGENS'}, {id: 'i3', description: 'CEDÊNCIA'}];
const subs = [
  {id: 's1', item_id: 'i1', created_at: '2026-12-10T12:00:00Z', extra_fields: {_vm_tipo: 'visita', 'Data da visita': '2026-12-10', Nome: 'PESSOA TESTE UM', 'Quem fez a visita': ['Psicóloga', 'Assistente social'], 'Nome do motorista': 'Motorista Teste', 'KM inicial': '1000', 'KM final': '1032'}},
  {id: 's2', item_id: 'i2', created_at: '2026-12-15T12:00:00Z', extra_fields: JSON.stringify({'Data da viagem': '2026-12-15', Destino: 'Recife', 'Finalidade da viagem': 'Capacitação', 'KM inicial': '1032', 'KM final': '1.692'})},
  {id: 's3', item_id: 'i3', created_at: '2026-11-20T12:00:00Z', extra_fields: {_vm_tipo: 'cedencia', 'Data da cedência': '2026-11-20', Solicitante: 'Secretaria de Teste', 'KM inicial': '900'}},
  {id: 's4', item_id: 'outro', created_at: '2026-12-01T12:00:00Z', extra_fields: {_vm_tipo: 'viagem', Destino: 'Fora do grupo'}},
];
assert.equal(tipoVm(subs[1], 'VIAGENS'), 'viagem', 'sem a marca, o tipo vem da seção');
assert.equal(kmRodados(subs[1]), 660);
assert.equal(dataVm(subs[0]), '2026-12-10');
const todas = saidasVeiculo(itens, subs, {tipo: null, per: 'tudo', pdf: false}, NOW);
assert.deepEqual(todas.map(s => s.id), ['s2', 's1', 's3'], 'mais nova primeiro e só as do grupo');
const dez = saidasVeiculo(itens, subs, {tipo: null, per: 'm:2026-12', pdf: false}, NOW);
assert.deepEqual(dez.map(s => s.id), ['s2', 's1'], 'período pela data da saída');
assert.deepEqual(saidasVeiculo(itens, subs, {tipo: 'cedencia', per: 'tudo', pdf: false}, NOW).map(s => s.id), ['s3']);
const r = resumoVm(todas);
assert.deepEqual([r.visita, r.viagem, r.cedencia, r.km, r.semKm], [1, 1, 1, 692, 1]);
assert.match(fraseVm(r), /1 visita domiciliar, 1 viagem e 1 cedência, com 692 km rodados\. A maior saída foi de 660 km \(viagem: Recife\)\. 1 saída está sem km/);
const txt = textoVeiculo(dez, {tipo: null, per: 'm:2026-12', pdf: false}, NOW);
assert.match(txt, /Tipo: todos · Período: Dezembro de 2026/);
assert.match(txt, /🛣️ 15\/12 · <b>Recife<\/b> · 660 km · Capacitação/);
assert.match(txt, /🏠 10\/12 · <b>PESSOA TESTE UM<\/b> · 32 km · Psicóloga, Assistente social · 🧑‍✈️ Motorista Teste/);
assert.deepEqual(filtrosVeiculo({tipo: 'visita', per: 'tudo', pdf: false}, NOW), ['Tipo: Visitas domiciliares', 'Período: todas as datas']);
assert.match(textoVeiculo([], {tipo: 'visita', per: 'mes', pdf: false}, NOW), /Nenhuma saída do veículo neste recorte/);

const cb = cbVeiculo('viagem', true, 'r:2026-12-01:2026-12-15');
assert.ok(cb.length <= 64);
assert.deepEqual(lerCbVeiculo(cb), {tipo: 'viagem', pdf: true, per: 'r:2026-12-01:2026-12-15'});
assert.deepEqual(lerCbVeiculo('vm:*:t:tudo'), {tipo: null, pdf: false, per: 'tudo'});
assert.equal(lerCbVeiculo('vm:x:t:lixo').per, 'tudo');

for (const t of ['quais mulheres têm visita vencida', 'próximas visitas domiciliares', 'visitas atrasadas das mulheres acompanhadas']) { assert.equal(pedeVeiculo(t), true, t); assert.equal(lerPedidoVeiculo(t, NOW).agenda, true, t); }
assert.equal(pedeVeiculo('próximas visitas da saúde'), false);
const ag = [
  {id: 'a1', item_id: 'i1', created_at: '2026-12-01T10:00:00Z', extra_fields: {_vm_tipo: 'visita', 'Data da visita': '2026-12-01', Nome: 'PESSOA A', _mulher_id: 'm1', 'Data da próxima visita': '2026-12-20'}},
  {id: 'a2', item_id: 'i1', created_at: '2026-12-02T10:00:00Z', extra_fields: {_vm_tipo: 'visita', 'Data da visita': '2026-12-02', Nome: 'PESSOA B', _mulher_id: 'm2', 'Data da próxima visita': '2026-12-26'}},
  {id: 'a3', item_id: 'i1', created_at: '2026-12-03T10:00:00Z', extra_fields: {_vm_tipo: 'visita', 'Data da visita': '2026-12-03', Nome: 'PESSOA C', _mulher_id: 'm3', 'Data da próxima visita': '2026-12-24'}},
];
const tAg = textoAgendaVisitas(ag, '2026-12-23', new Set(['m3']));
assert.match(tAg, /⚠️ 1 vencida\(s\) · ⏳ 1 em até 5 dias · ✅ 0 em dia/);
assert.match(tAg, /⚠️ <b>PESSOA A<\/b> · Visita vencida há 3 dias \(era 20\/12\/2026\)\n⏳ <b>PESSOA B<\/b> · Próxima visita em 26\/12\/2026 · faltam 3 dias/);
assert.doesNotMatch(tAg, /PESSOA C/, 'acompanhamento encerrado sai da agenda');
assert.deepEqual(lerCbVeiculo('vm:ag'), {tipo: 'visita', per: 'tudo', pdf: false, agenda: true});
assert.equal(perguntaDeTela('onde fica o diário de bordo do veículo da mulher?')?.id, 'veiculomulher');
// 🗺️ roteiro de visitas da semana (segunda a domingo), duas listas de até 10: zona urbana e zona rural
for (const t of ['roteiro de visitas da semana', 'roteiro das visitas', 'visitas da semana das mulheres']) { assert.equal(pedeVeiculo(t), true, t); assert.equal(pedeVeiculoSite(t), true, 'site: ' + t); assert.equal(lerPedidoVeiculo(t, NOW).roteiro, true, t); }
assert.equal(pedeVeiculo('roteiro de visitas aos poços'), false);
assert.deepEqual(lerCbVeiculo('vm:rt'), {tipo: 'visita', per: 'tudo', pdf: true, roteiro: true});
assert.deepEqual(semanaVm('2026-12-23'), {de: '2026-12-21', ate: '2026-12-27'});
assert.deepEqual(semanaVm('2026-12-28'), {de: '2026-12-28', ate: '2027-01-03'});
assert.equal(zonaVm('', 'Distrito de Caroalina'), 'rural'); assert.equal(zonaVm('', 'Sítio Caldeirão'), 'rural'); assert.equal(zonaVm('', 'Cruzeiro do Nordeste'), 'rural');
assert.equal(zonaVm('Urbana', 'Distrito de Henrique Dias'), 'urbana', 'o campo Zona da ficha manda'); assert.equal(zonaVm('', 'Centro'), 'urbana');
{
  const vz = (id, data, prox, mid, bairro = '') => ({id: 'rv' + id, _tipo: 'visita', created_at: data, extra_fields: {_vm_tipo: 'visita', 'Data da visita': data, 'Data da próxima visita': prox, _mulher_id: mid, Nome: 'SEM FICHA ' + id, 'Bairro / localidade': bairro}});
  const fz = (id, zona, bairro, extra = {}) => ({id, description: 'PESSOA ' + id.toUpperCase(), extra_fields: {Zona: zona, 'Bairro / localidade': bairro, Telefone: '(87) 90000-0000', 'Endereço': 'Rua de teste', 'Nº do processo': 'PROC-' + id, ...extra}});
  const fichas = [fz('a', 'Urbana', 'Centro'), fz('b', 'Rural', 'Distrito de Caroalina'), fz('c', '', 'Cruzeiro do Nordeste'), fz('e', 'Urbana', 'Centro', {'Situação do acompanhamento': 'Encerrado'}), fz('g', 'Urbana', 'COHAB')];
  const vis = [vz(1, '2026-12-10', '2026-12-20', 'a'), vz(2, '2026-12-15', '2026-12-26', 'b'), vz(3, '2026-12-01', '2027-01-10', 'c'), vz(4, '2026-12-01', '2026-12-22', 'e'), vz(5, '2026-12-01', '2026-12-24', '', 'Sítio Caldeirão')];
  const rt = roteiroVeiculo(vis, fichas, '2026-12-23');
  assert.deepEqual(rt.urbana.map(l => [l.nome, l.marcada]), [['PESSOA A', true], ['PESSOA G', false]], 'vencida primeiro; sem data completa o roteiro; encerrada fica fora');
  assert.deepEqual(rt.rural.map(l => l.nome), ['SEM FICHA 5', 'PESSOA B'], 'C tem visita só em janeiro');
  assert.equal(rt.urbana[0].processo, 'PROC-a'); assert.equal(rt.urbana[0].estado, 'vencida');
  const muitas = Array.from({length: 14}, (_, i) => fz('u' + i, 'Urbana', 'Bairro ' + (i % 3)));
  const rt2 = roteiroVisitasVm(muitas.map((f, i) => vz('m' + i, '2026-12-01', '2026-12-2' + (i % 7), f.id)), muitas, '2026-12-23');
  assert.equal(rt2.urbana.length, 10); assert.equal(rt2.foraUrbana, 4); assert.equal(rt2.rural.length, 0);
  const tx = textoRoteiro(rt);
  assert.match(tx, /Roteiro de visitas da semana/); assert.match(tx, /21\/12\/2026 a 27\/12\/2026/); assert.doesNotMatch(tx, /PROC-|Rua de teste/, 'no texto vão só nomes, bairro e data');
  assert.match(filtrosRoteiro(rt).join(' '), /Semana: 21\/12\/2026 a 27\/12\/2026/);
}
console.log('telegram-veiculo: ok');
