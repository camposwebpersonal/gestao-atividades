// Intérprete do Pepe (js/pepe-palavras.js): o jeito de falar vira o comando certo, sem estragar nomes nem lançamentos.
import assert from 'node:assert/strict';
import '../js/pepe-palavras.js';
import {entender} from '../supabase/functions/telegram-bot/relatorio.ts';
import {limparPergunta, ehPergunta} from '../supabase/functions/telegram-bot/pergunta.ts';
const I = globalThis.__pepePalavras.interpretar;
const g = (id, name, modulo, tipo, secId, secName) => ({id, name, modulo, tipo, secId: secId || 'mod:' + modulo, secName: secName || modulo});
const G = [g('ct', 'CONTROLE DE CONTAS', 'contas', 'contas'), g('sg', 'SEGUROS', 'contas', 'contas'), g('san', 'SOLICITAÇÕES DE SANEAMENTO BÁSICO', 'atendimentos', 'itens', 's1', 'INFRAESTRUTURA'), g('pod', 'PODAÇÃO', 'atendimentos', 'itens', 's1', 'INFRAESTRUTURA'),
  g('mul', 'CONTROLE DE MULTAS', 'frota', 'itens'), g('lic', 'LICITAÇÃO', 'atendimentos', 'itens', 's2', 'ADMINISTRAÇÃO'), g('@extintores', 'Extintores', 'extintores', 'extintores')];
const NOW = Date.parse('2026-12-17T15:00:00Z');
const ler = t => { const e = JSON.parse(JSON.stringify(entender(ehPergunta(t) ? limparPergunta(t) || t : t, G, false, NOW))); for (const o of [e, e.sel]) if (o?.f) { delete o.f.pedido; if (!Object.keys(o.f).length) delete o.f; } return e; };
for (const [fala, comando] of [
  ['Bom dia Pepe, tem como você me mandar o relatório das contas de luz que falta pagar pra imprimir?', 'relatorio das contas de luz a pagar em pdf'],
  ['oi pepe me dê aí o relatoro do saneamento', 'relatorio do saneamento'], ['pepe quais contas da celpe a gente tá devendo', 'contas de luz a pagar'],
  ['quanto a gente gastou com água em novembro?', 'quanto deu a conta de agua em novembro'], ['me faz um apanhado do saneamento desse mês', 'relatorio do saneamento desse mes'],
  ['boa tarde, queria que você me passasse os seguros vensidos em arquivo', 'seguros vencidos em pdf'], ['tira um relatório dos extintores vencidos', 'relatorio dos extintores vencidos'],
  ['eu preciso das contas da compesa pagas em outubro', 'contas de agua pagas em outubro'], ['me mostra aí os pedidos de saneamento que não foram resolvidos', 'pedidos de saneamento pendentes'],
  ['tem como ver os contratos vencidos?', 'contratos vencidos'], ['oi, tudo bem? me manda as multas vencidas', 'multas vencidas'],
  ['sera que da pra vc gerar o pdf das fichas dos locais', 'pdf das fichas dos locais'], ['monta um demonstrativo do saneamento de novembro', 'relatorio do saneamento de novembro']]) {
  assert.notEqual(ler(comando).acao, 'nao_achei', comando);
  assert.deepEqual(ler(I(fala)), ler(comando), `${fala} → ${I(fala)}`);
}
// nada a traduzir: a frase fica exatamente como veio
for (const t of ['bom dia', 'Bom dia Pepe', 'obrigado', 'menu', 'Boa Vista', 'João da Silva', 'como gerar o pdf', 'onde fica a auditoria?', 'e o mês passado?', '/relatorio saneamento', 'SOLICITAÇÃO DE ÁGUA DE PIPA - AGRICULTURA',
  'SEMINÁRIO - VAMOS FALAR DE NÓS', 'CONTROLE DE EMPREGOS / VEREADORES', 'quantos usuários tem o site?', 'prédios que falta hidrômetro', '']) assert.equal(I(t), t);
for (const t of ['Bom dia Pepe, me manda o relatório do saneamento', 'quanto a gente gastou com água em novembro?']) assert.equal(I(I(t)), I(t), 'interpretar duas vezes dá no mesmo');
console.log('pepe-palavras: ok');
