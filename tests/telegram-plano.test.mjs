// PEPE: plano anual pelo Telegram (entender o pedido e montar o texto) e pedidos de faturas/boletos como anexos.
import assert from 'node:assert/strict';
import {pedePlano, lerPedidoPlano, acharPlano, textoAnoSemPlano, filtrarPlano, resumo, textoPlano, statusDeCod, atrasado} from '../supabase/functions/telegram-bot/plano.ts';
import {pedeAnexo, lerPedidoAnexo, textoEscolha} from '../supabase/functions/telegram-bot/anexos.ts';

for (const t of ['plano anual', 'Plano da mulher', 'plano 2027 executados', 'pdf completo do plano', 'plano de março', 'planejamento anual', 'plano']) assert.equal(pedePlano(t), true, t);
for (const t of ['quanto espaço o site usa no plano grátis?', 'saneamento novembro pdf', 'contas em planejamento']) assert.equal(pedePlano(t), false, t);

const p1 = lerPedidoPlano('plano da mulher executados em pdf', 12);
assert.deepEqual([p1.status, p1.fmt], ['executado', 'p']);
assert.equal(lerPedidoPlano('plano em execução', 12).status, 'execucao');
assert.equal(lerPedidoPlano('plano em planejamento', 12).status, 'planejamento');
assert.equal(lerPedidoPlano('planejamento anual', 12).status, null);
assert.equal(lerPedidoPlano('plano de março', 12).mes, 3);
assert.equal(lerPedidoPlano('plano deste mês', 5).mes, 5);
assert.equal(lerPedidoPlano('pdf completo do plano', 12).fmt, 'o');
assert.equal(lerPedidoPlano('relatório completo do plano em pdf', 12).fmt, 'd');
assert.equal(lerPedidoPlano('plano atrasados', 12).atrasados, true);
assert.equal(lerPedidoPlano('plano 2027', 12).ano, 2027);
assert.equal(statusDeCod('ok'), 'executado');
// ano sem plano: resposta clara, nunca o plano de outro ano em silêncio
{ const pls = [{id: 'm27', ano: 2027, secretaria_id: 'sm'}], nome = () => 'Secretaria da Mulher';
  assert.equal(textoAnoSemPlano(2027, pls, nome), null);
  assert.equal(textoAnoSemPlano(null, pls, nome), null);
  assert.match(textoAnoSemPlano(2028, pls, nome), /Plano anual 2028.*Ainda não há plano de 2028.*2027 · Secretaria da Mulher/s); }
assert.equal(statusDeCod('*'), null);

const planos = [{id: 'a', ano: 2027, secretaria_id: 's1'}, {id: 'b', ano: 2027, secretaria_id: 's2'}];
const nome = id => ({s1: 'Secretaria da Mulher', s2: 'Secretaria de Educação'})[id];
assert.equal(acharPlano('plano da mulher', planos, nome, null)?.id, 'a');
assert.equal(acharPlano('plano da educacao', planos, nome, null)?.id, 'b');
assert.equal(acharPlano('plano anual', planos, nome, null), null);
assert.equal(acharPlano('plano anual', planos.slice(0, 1), nome, null)?.id, 'a');

const itens = [
  {codigo: '1.1', titulo: 'Março Lilás', mes: 3, status: 'executado'},
  {codigo: '1.2', titulo: 'Outubro Rosa', mes: 10, status: 'execucao'},
  {codigo: '1.3', titulo: 'Reuniões', mes: null, periodo: 'Trimestral', status: 'planejamento'},
  {codigo: '1.4', titulo: 'Agosto Lilás', mes: 8, status: 'planejamento'},
];
assert.deepEqual(resumo(itens), {planejamento: 2, execucao: 1, executado: 1, total: 4, pct: 25});
const hoje = {ano: 2027, mes: 9};
assert.equal(atrasado(itens[3], 2027, hoje), true);
assert.equal(atrasado(itens[0], 2027, hoje), false);
assert.deepEqual(filtrarPlano(itens, lerPedidoPlano('plano atrasados', 9), 2027, hoje).map(i => i.codigo), ['1.4']);
const geral = textoPlano({ano: 2027, lema: 'Mulheres no centro'}, 'Secretaria da Mulher', itens, lerPedidoPlano('plano', 9), {ano: 2026, mes: 12}, ['Ana']);
assert.match(geral, /Plano anual 2027 · Secretaria da Mulher/);
assert.match(geral, /25%<\/b> executado/);
assert.match(geral, /Quem marca a situação: Ana/);
assert.match(geral, /Previstos para março de 2027/); // plano do ano que vem: o primeiro mês com itens
const exec = textoPlano({ano: 2027}, 'Secretaria da Mulher', itens, lerPedidoPlano('plano executados', 12), hoje, []);
assert.match(exec, /Executados<\/b>: 1 item/);
assert.match(exec, /1\.1<\/b> Março Lilás/);
assert.doesNotMatch(exec, /Outubro Rosa/);
assert.match(exec, /ainda não escolhido/);

// Faturas e boletos são pedidos de arquivo; relatório de faturas continua sendo relatório.
assert.equal(pedeAnexo('me dê as faturas de água desses lançamentos'), true);
assert.equal(pedeAnexo('boletos das contas de luz de novembro'), true);
assert.equal(pedeAnexo('relatório das faturas pagas'), false);
const pa = lerPedidoAnexo('me dê todas as faturas de água de henrique dias associadas a esses lançamentos caso existam');
assert.equal(pa.tipo, 'a');
assert.match(pa.resto, /agua/);
assert.match(pa.resto, /henrique dias/);
assert.doesNotMatch(pa.resto, /faturas|associad|lancamentos|existam/);

const R = {titulo: 'Contas de água', tipo: 'contas', periodo: {label: 'novembro'}, semPeriodo: false, linhas: [
  {id: 'c1', nome: 'Escola A', concluido: false, tom: 'pending', grupo: 'Contas'}, {id: 'c2', nome: 'Posto B', concluido: false, tom: 'pending', grupo: 'Contas'},
]};
const lista = {pacotes: [{linhas: [R.linhas[0]], anexos: [{kind: 'pdf'}]}], imgs: 0, pdfs: 1};
const esc1 = textoEscolha(R, lista);
assert.match(esc1, /Sem arquivo anexado \(1\):\n• Posto B/);
const RM = {...R, titulo: 'Secretaria da Mulher · cadastros'};
assert.match(textoEscolha(RM, lista), /1 conta sem arquivo anexado/);
assert.doesNotMatch(textoEscolha(RM, lista), /Posto B/);
console.log('telegram-plano ok');
