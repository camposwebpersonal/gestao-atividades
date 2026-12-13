import assert from 'node:assert/strict';
import {ehPergunta, limparPergunta, perguntaGeral, pedeUsuarios, respostaCurta, textoNaoEntendi, textoUsuarios, exemplos} from '../supabase/functions/telegram-bot/pergunta.ts';
import {entender, ROT_ITENS} from '../supabase/functions/telegram-bot/relatorio.ts';
import {pedeEspaco} from '../supabase/functions/telegram-bot/armazenamento.ts';
import {ehPedidoDeLancamento} from '../supabase/functions/telegram-bot/lancar.ts';
const NOW = Date.parse('2026-12-13T12:00:00Z');
const G = [
  {id: 'g1', name: 'SANEAMENTO BÁSICO', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g2', name: 'POSTES', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'gm', name: 'MULHERES CADASTRADAS', secId: 's3', secName: 'SECRETARIA DA MULHER', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'c1', name: 'CONTAS', secId: 'mod:contas', secName: 'Controle de Contas', modulo: 'contas', tipo: 'contas'},
  {id: 'm1', name: 'CONTROLE DE MULTAS', secId: 'mod:frota', secName: 'Frota e Veículos', modulo: 'frota', tipo: 'itens'},
];
// é pergunta?
for (const t of ['quantos pendentes no saneamento?', 'Quanto deu a conta de luz em novembro', 'o que está atrasado', 'tem algum poste pendente?', 'como está a frota', 'me diz quantas multas', 'quantos usuários tem o site?'])
  assert.ok(ehPergunta(t), t);
for (const t of ['saneamento novembro pdf', 'manda as fotos', '/relatorio', 'extintores', 'cadastrar poste queimado na rua A'])
  assert.ok(!ehPergunta(t), t);
assert.ok(!ehPedidoDeLancamento('quantos pendentes no saneamento?'), 'pergunta não vira lançamento');
// pergunta → mesmo entendimento dos pedidos escritos, sem as palavras de pergunta
const sel = t => entender(limparPergunta(t), G, false, NOW);
let e = sel('quantos pendentes no saneamento?');
assert.deepEqual([e.acao, e.sel.grp, e.sel.f?.sit], ['pronto', 'g1', 'pend']);
e = sel('quanto deu a conta de luz em novembro?');
assert.deepEqual([e.acao, e.sel.sec, e.sel.f?.tipo, e.sel.per], ['pronto', 'mod:contas', 'Luz', 'm:2026-11']);
e = sel('quantas contas de água vencidas?');
assert.deepEqual([e.sel.sec, e.sel.f.sit], ['mod:contas', 'late']);
e = sel('como está a secretaria da mulher?');
assert.equal(e.acao, 'pronto'); assert.equal(e.sel.sec, 's3');
e = sel('quantas mulheres cadastradas tem?');
assert.equal(e.sel.grp, 'gm');
e = sel('me conta quantos postes pendentes');
assert.deepEqual([e.sel.grp, e.sel.f?.sit], ['g2', 'pend']);
assert.equal(sel('o que está atrasado?').acao, 'nao_achei'); assert.ok(perguntaGeral('o que está atrasado?'));
assert.ok(!perguntaGeral('qual a capital da frança?'));
assert.ok(pedeUsuarios('quantos usuários tem o site?')); assert.ok(pedeUsuarios('quem tem acesso ao site')); assert.ok(!pedeUsuarios('quantos pendentes'));
assert.ok(!pedeEspaco('quantos pendentes no saneamento?'));
// resposta curta: primeira linha sem nome de pessoa; números por espaço
const r = {tipo: 'itens', rot: ROT_ITENS, titulo: 'Todas as secretarias', periodo: {label: 'Todo o período', code: 'tudo'}, umGrupo: false, filtros: 'Só os atrasados',
  total: 5, concluidos: 1, aguardando: 4, atrasados: 2, andamento: 0, antigosConcluidos: 0, resumo: '', linhas: [{nome: 'Maria da Silva'}],
  grupos: [{id: 'g1', name: 'SANEAMENTO BÁSICO', total: 3, concluidos: 1, aguardando: 2, atrasados: 1}, {id: 'g2', name: 'POSTES', total: 2, concluidos: 0, aguardando: 2, atrasados: 1}]};
const txt = respostaCurta(r, 'Situação de agora');
assert.equal(txt.split('\n')[0], '💬 <b>Todas as secretarias</b>');
assert.ok(!txt.includes('Maria')); assert.match(txt, /SANEAMENTO BÁSICO: 3 no total, 1 aguardando, 1 atrasados/); assert.match(txt, /Ver a lista/);
// não entendi: exemplos com as áreas da pessoa
const ne = textoNaoEntendi(G, false, true);
assert.match(ne, /saneamento básico/); assert.match(ne, /conta de luz/); assert.match(ne, /\/vincular/); assert.ok(!ne.includes('espaço o site'));
assert.ok(exemplos(G, true).some(x => x.includes('usuários')));
assert.ok(exemplos([], false).length === 0);
const tu = textoUsuarios([{nome: 'RCAMPOS', admin: true}, {nome: 'Ana', admin: false}], 'https://x');
assert.equal(tu.split('\n')[0], '👥 <b>Usuários do site</b>'); assert.match(tu, /2 logins no total, 1 administrador/);
console.log('telegram-perguntas ok');
{
  const {legenda} = await import('../supabase/functions/telegram-bot/anexos.ts');
  const linha = {id: 'i1', grupo: 'MULHERES CADASTRADAS', nome: 'Maria da Silva', criado: '01/12/2026', situacao: 'Aguardando', tom: 'pending', campos: []};
  const rm = {tipo: 'itens', rot: ROT_ITENS, titulo: 'MULHERES CADASTRADAS', secretaria: 'SECRETARIA DA MULHER'};
  const l1 = legenda({linhas: [linha], anexos: [{kind: 'img'}]}, 1, rm).split('\n')[0];
  assert.ok(!l1.includes('Maria'), 'Mulher: primeira linha do anexo sem nome');
  const ro = {tipo: 'itens', rot: ROT_ITENS, titulo: 'POSTES', secretaria: 'INFRAESTRUTURA'};
  assert.match(legenda({linhas: [{...linha, grupo: 'POSTES', nome: 'Poste rua A'}], anexos: [{kind: 'img'}]}, 1, ro).split('\n')[0], /Poste rua A/);
  console.log('telegram-perguntas anexos ok');
}
