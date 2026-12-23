// PEPE: agenda de Ações e eventos com a Secretaria da Mulher de Pernambuco pelo Telegram e pelo Pepe do site: entender o
// pedido, separar próximos/já aconteceram/sem data, período, bairros, frase e texto. Os dados são de mentira.
import assert from 'node:assert/strict';
import {pedeAcoes, lerPedidoAcoes, ehGrupoAcoes, eventosAcoes, filtrosAcoes, textoAcoes, cbAcoes, lerCbAcoes} from '../supabase/functions/telegram-bot/acoes.ts';
import {pedeVeiculo} from '../supabase/functions/telegram-bot/veiculo.ts';
import {perguntaDeTela} from '../supabase/functions/telegram-bot/telas.ts';
import {situacaoEv, quandoEv, horaEv, horaBrEv, parceirosEv, porBairroEv, resumoEv, fraseEv, icsEv, bairroEv, ordenarEv} from '../js/acoes-mulher-dados.js';
import {pedeAcoes as pedeAcoesSite} from '../js/bot-periodo.js';

const NOW = Date.parse('2026-12-23T15:00:00Z');
for (const t of ['próximos eventos da mulher', 'ações e eventos da mulher em pdf', 'agenda da mulher de dezembro', 'eventos da secmulher pe', 'convites da secretaria da mulher', 'secretaria da mulher de pernambuco'])
  { assert.equal(pedeAcoes(t), true, t); assert.equal(pedeAcoesSite(t), true, 'site: ' + t); }
for (const t of ['viagens da mulher', 'visitas domiciliares do veículo da mulher', 'atendimentos da mulher', 'eventos da cultura', 'plano da mulher executados', 'saneamento novembro pdf'])
  assert.equal(pedeAcoes(t), false, t);
assert.equal(pedeVeiculo('próximos eventos da mulher'), false, 'não confunde com o diário de bordo');

assert.deepEqual(lerPedidoAcoes('ações e eventos da mulher em pdf', NOW), {aba: 'prox', per: 'tudo', pdf: true});
assert.deepEqual(lerPedidoAcoes('eventos da mulher que já aconteceram', NOW), {aba: 'feitos', per: 'tudo', pdf: false});
assert.deepEqual(lerPedidoAcoes('agenda da mulher de dezembro', NOW), {aba: 'tudo', per: 'm:2026-12', pdf: false});

assert.equal(ehGrupoAcoes({name: 'SECRETARIA DA MULHER DE PERNAMBUCO-AÇÕES', extra_fields: '{"modulo":"atendimentos"}'}), true);
assert.equal(ehGrupoAcoes({name: 'Agenda', extra_fields: {acoes_eventos_mulher: 1}}), true);
assert.equal(ehGrupoAcoes({name: 'MULHERES CADASTRADAS', extra_fields: {}}), false);

const itens = [
  {id: 'e1', description: 'EVENTO TESTE DA CAPITAL', created_at: '2026-12-19T12:00:00Z', extra_fields: {Data: '2026-12-28', Hora: '16:00', Local: 'Palácio de Teste, Recife/PE', 'Bairro / localidade': 'Recife', Finalidade: 'Entrega de teste', 'Público-alvo': 'Gestoras', Parceiros: 'Governo de Teste / Secretaria de Teste'}},
  {id: 'e2', description: 'FORMAÇÃO SEM DATA', created_at: '2026-11-27T12:00:00Z', extra_fields: JSON.stringify({Finalidade: 'Formação de teste', BAIRRO: 'Centro'})},
  {id: 'e3', description: 'RODA DE CONVERSA PASSADA', created_at: '2026-12-01T12:00:00Z', extra_fields: {Data: '05/12/2026', Hora: '9h30', Bairro: 'Albuquerque Né'}},
  {id: 'e4', description: 'PALESTRA HOJE', created_at: '2026-12-02T12:00:00Z', extra_fields: {Data: '2026-12-23', Hora: '19h'}},
];
assert.equal(situacaoEv(itens[0], NOW).s, 'proximo'); assert.equal(quandoEv(itens[0], NOW), 'em 5 dias');
assert.equal(situacaoEv(itens[1], NOW).s, 'semdata'); assert.equal(bairroEv(itens[1]), 'Centro', 'aceita BAIRRO maiúsculo');
assert.equal(situacaoEv(itens[2], NOW).s, 'passado'); assert.equal(horaEv(itens[2]), '09:30'); assert.equal(horaBrEv(itens[2]), '9h30');
assert.equal(situacaoEv(itens[3], NOW).s, 'hoje'); assert.equal(horaBrEv(itens[3]), '19h');
assert.deepEqual(parceirosEv(itens[0]), ['Governo de Teste', 'Secretaria de Teste']);
assert.deepEqual(ordenarEv(itens, NOW).map(e => e.id), ['e4', 'e1', 'e2', 'e3'], 'hoje, próximos, sem data, já aconteceram');
assert.deepEqual(porBairroEv(itens).map(b => b.bairro), ['Albuquerque Né', 'Centro', 'Recife', 'Sem bairro informado']);
const r = resumoEv(itens, NOW);
assert.deepEqual([r.hoje, r.proximo, r.semdata, r.passado, r.prox.id], [1, 1, 1, 1, 'e4']);
assert.match(fraseEv(r, NOW), /^4 ações e eventos: 1 acontece hoje, 1 próximo, 1 sem data definida e 1 já aconteceu\. O próximo é PALESTRA HOJE, hoje às 19h\.$/);
assert.match(fraseEv(resumoEv([itens[0]], NOW), NOW), /O próximo é EVENTO TESTE DA CAPITAL, em 5 dias \(segunda-feira, 28\/12\/2026\) às 16h, em Palácio de Teste, Recife\/PE\./);
assert.match(icsEv(itens[0]), /DTSTART;TZID=America\/Recife:20261228T160000[\s\S]*SUMMARY:EVENTO TESTE DA CAPITAL[\s\S]*TRIGGER:-P1D/);
assert.equal(icsEv(itens[1]), '', 'sem data não vai para a agenda');

assert.deepEqual(eventosAcoes(itens, {aba: 'prox', per: 'tudo', pdf: false}, NOW).map(e => e.id), ['e4', 'e1', 'e2']);
assert.deepEqual(eventosAcoes(itens, {aba: 'feitos', per: 'tudo', pdf: false}, NOW).map(e => e.id), ['e3']);
assert.deepEqual(eventosAcoes(itens, {aba: 'tudo', per: 'm:2026-12', pdf: false}, NOW).map(e => e.id), ['e4', 'e1', 'e3'], 'período só pega quem tem data');
assert.deepEqual(filtrosAcoes({aba: 'prox', per: 'tudo', pdf: false}, NOW), ['Situação: próximos', 'Período: todas as datas']);
const txt = textoAcoes(eventosAcoes(itens, {aba: 'prox', per: 'tudo', pdf: false}, NOW), {aba: 'prox', per: 'tudo', pdf: false}, NOW);
assert.match(txt, /🏘️ <b>Recife<\/b> \(1\)\n🌺 28\/12 16h · <b>EVENTO TESTE DA CAPITAL<\/b> · ⏰ em 5 dias · 📍 Palácio de Teste, Recife\/PE · 🤝 Governo de Teste, Secretaria de Teste/);
assert.match(txt, /🏘️ <b>Sem bairro informado<\/b> \(1\)\n🌺 23\/12 19h · <b>PALESTRA HOJE<\/b> · 🌟 hoje/);
assert.match(textoAcoes([], {aba: 'feitos', per: 'mes', pdf: false}, NOW), /Nenhuma ação ou evento neste recorte/);

const cb = cbAcoes('feitos', true, 'r:2026-12-01:2026-12-15');
assert.ok(cb.length <= 64);
assert.deepEqual(lerCbAcoes(cb), {aba: 'feitos', pdf: true, per: 'r:2026-12-01:2026-12-15'});
assert.equal(lerCbAcoes('ae:x:t:tudo'), null);

assert.equal(perguntaDeTela('onde fica a agenda de ações e eventos da mulher de pernambuco?')?.id, 'acoesmulher');
console.log('telegram-acoes: ok');
