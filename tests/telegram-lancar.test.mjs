// Lançamentos pelo bot do Telegram: o pedido escrito vira cada campo no lugar certo.
// Roda com o Node 22 (lê os .ts da função direto, sem compilar).
import assert from 'node:assert/strict';
import {ehPedidoDeLancamento, formulario, lerLancamento, acharEspaco, cabecaDoPedido, registro, geoDoTelegram, lerData, tituloSingular, linhasFicha} from '../supabase/functions/telegram-bot/lancar.ts';

const NOW = Date.parse('2026-12-13T12:00:00Z');
const QUEBRA = {id: 'q', name: 'QUEBRA MOLAS', extra_fields: {modulo: 'atendimentos'}};
const BARREIROS = {id: 'b', name: 'BARREIROS', extra_fields: JSON.stringify({modulo: 'atendimentos'})};
const tB = ['DATA DA EXECUÇÃO:date', 'HORAS TRABALHADAS:number', 'TELEFONE:text', 'ENDEREÇO:text', 'PONTO DE REFERÊNCIA:text', 'TIPO DE EQUIPAMENTO:text', 'TEM DESMATAMENTO?:checkboxes:Sim|Não', 'CONCLUÍDO:checkboxes:Sim|Não']
  .map((s, i) => { const [n, t, o] = s.split(':'); return {field_name: n, field_type: t, options: o ? o.split('|') : null, scope: 'item', order_num: i}; });
const SANEAMENTO = {id: 's', name: 'SANEAMENTO', extra_fields: {modulo: 'atendimentos'}};
const tS = [{field_name: 'ESGOTO', field_type: 'combobox', options: ['Desobstrução', 'Ligação nova', 'Vazamento'], scope: 'item'}, {field_name: 'NOME DO SOLICITANTE', field_type: 'text', scope: 'item'}, {field_name: 'CONTATO', field_type: 'text', scope: 'item'}, {field_name: 'ENDEREÇO', field_type: 'text', scope: 'item'}, {field_name: 'BAIRRO/LOCALIDADE', field_type: 'text', scope: 'item'}, {field_name: 'PONTO DE REFERÊNCIA', field_type: 'text', scope: 'item'}, {field_name: 'PONTO DE REFERÊNCIA', field_type: 'text', scope: 'subitem'}];

// ---- é pedido de lançamento?
for (const t of ['cadastre no lançamento de solicitação de quebra molas para a rua treze de maio', 'Lançar pedido de barreiro para Maria', 'registre mais um pedido de saneamento', 'Nova solicitação de saneamento na rua A', '/lancar barreiros', 'por favor cadastre um barreiro', 'mais um pedido de barreiro pro Zé']) assert.ok(ehPedidoDeLancamento(t), t);
for (const t of ['relatório de saneamento de novembro', 'quantos barreiros em dezembro', 'saneamento pdf', 'oi', 'me manda o relatório dos pedidos cadastrados']) assert.ok(!ehPedidoDeLancamento(t), t);

// ---- exemplo 1 do Ricardo
const fq = formulario(QUEBRA, []);
const t1 = 'cadastre no lançamento de solicitação de quebra molas para a rua treze de maio, ao lado do espetinho dos amigos, solicitado por fulano';
const e = acharEspaco(cabecaDoPedido(t1, fq), [{id: 'q', name: 'QUEBRA MOLAS', secId: '1', secName: 'SEGURANÇA'}, {id: 'b', name: 'BARREIROS', secId: '2', secName: 'AGRICULTURA'}, {id: 's', name: 'SANEAMENTO', secId: '3', secName: 'INFRAESTRUTURA'}]);
assert.equal(e.um?.id, 'q');
const l1 = lerLancamento(t1, fq, {now: NOW, nomeGrupo: 'QUEBRA MOLAS'});
assert.equal(l1.valores.solicitante, 'Fulano');
assert.equal(l1.valores.description, 'Fulano');
assert.match(String(l1.valores.observacao), /Rua treze de maio/);
assert.match(String(l1.valores.observacao), /Ao lado do espetinho dos amigos/);

// ---- exemplo 2 do Ricardo
const fb = formulario(BARREIROS, tB);
const t2 = 'cadastre no lançamento de Barreiros mais um pedido de Barreiro para Maria da Silva no sítio Pinheiro e no endereço Estrada do Pinheiro, 120 e o telefone da pessoa é 87 99999-1234 e o responsável por essa solicitação é Antônio e o solicitante é José Ferreira';
assert.equal(acharEspaco(cabecaDoPedido(t2, fb), [{id: 'b', name: 'BARREIROS', secId: '2', secName: 'AGRICULTURA'}, {id: 'c', name: 'CADASTRO RESERVA DE BARREIROS', secId: '2', secName: 'AGRICULTURA'}, {id: 'q', name: 'QUEBRA MOLAS', secId: '1', secName: 'SEGURANÇA'}]).um?.id, 'b');
const l2 = lerLancamento(t2, fb, {now: NOW, nomeGrupo: 'BARREIROS'});
const v = l2.valores;
assert.equal(v.description, 'Maria da Silva');
assert.equal(v['ef:TELEFONE'], '87 99999-1234');
assert.equal(v.responsaveis, 'Antônio');
assert.equal(v.solicitante, 'José Ferreira');
assert.match(String(v['ef:ENDEREÇO']), /Sítio Pinheiro/);
assert.match(String(v['ef:ENDEREÇO']), /Estrada do Pinheiro, 120/);

// ---- saneamento: campo próprio de solicitante e opção do formulário
const fs = formulario(SANEAMENTO, tS);
assert.equal(fs.filter(c => c.rotulo === 'PONTO DE REFERÊNCIA').length, 1);
const l3 = lerLancamento('lance em saneamento: esgoto desobstrução, rua das flores 45, bairro Centro, perto da igreja matriz, contato 81988887777, quem pediu foi dona Ana. urgente', fs, {now: NOW, nomeGrupo: 'SANEAMENTO'});
assert.equal(l3.valores['ef:ESGOTO'], 'Desobstrução');
assert.equal(l3.valores['ef:CONTATO'], '81988887777');
assert.equal(l3.valores['ef:BAIRRO/LOCALIDADE'], 'Centro');
assert.match(String(l3.valores['ef:ENDEREÇO']), /^Rua das flores 45/);
assert.match(String(l3.valores['ef:PONTO DE REFERÊNCIA']), /Perto da igreja matriz/);
assert.match(String(l3.valores['ef:NOME DO SOLICITANTE']), /Ana/);
assert.equal(l3.valores.urgencia, 'vermelho');

// ---- datas, registro, geolocalização
assert.equal(lerData('amanhã', NOW), '2026-12-14');
assert.equal(lerData('20/12', NOW), '2026-12-20');
assert.equal(tituloSingular('BARREIROS'), 'Barreiro');
const r = registro(BARREIROS, fb, v, {hoje: '2026-12-13', ordem: 57, geo: geoDoTelegram({latitude: -8.4, longitude: -35.2}, NOW)});
assert.equal(r.atividade_id, 'b');
assert.equal(r.extra_fields.TELEFONE, '87 99999-1234');
assert.equal(r.extra_fields.solicitante, 'José Ferreira');
assert.equal(r.extra_fields.origem, 'telegram');
assert.equal(r.extra_fields.geo_location.maps_url, 'https://www.google.com/maps?q=-8.400000,-35.200000');
assert.equal(r.responsaveis, 'ANTÔNIO');
assert.ok(linhasFicha(fb, v).some(x => x.includes('TELEFONE')));
console.log('telegram-lancar: ok');
