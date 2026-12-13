// Anexos dos lançamentos pelo bot do Telegram: leitura do pedido, remessas e legendas.
import assert from 'node:assert/strict';
import {lerPedidoAnexo, pedeAnexo, filtrar, remessa, legenda, textoEscolha, ordem} from '../supabase/functions/telegram-bot/anexos.ts';

// pedido escrito
assert.equal(pedeAnexo('manda as fotos'), true);
assert.equal(pedeAnexo('saneamento novembro pdf'), false); // relatório em PDF não é pedido de anexo
assert.equal(lerPedidoAnexo('manda as fotos').tipo, 'i');
assert.equal(lerPedidoAnexo('quero os pdfs anexados').tipo, 'a');
assert.equal(lerPedidoAnexo('só os pdf das fotos').tipo, 'a');
assert.equal(lerPedidoAnexo('imagens').tipo, 'i');
assert.equal(lerPedidoAnexo('comprovantes das contas de água').tipo, 'a');
assert.match(lerPedidoAnexo('fotos de saneamento novembro').resto, /saneamento novembro/);
assert.doesNotMatch(lerPedidoAnexo('fotos de saneamento novembro').resto, /fotos/);

// remessas: não parte um lançamento no meio
const img = id => ({id, kind: 'img', url: 'https://i.ibb.co/x.jpg', nome: 'f', mime: 'image/jpeg'});
const pdf = id => ({id, kind: 'pdf', url: 'https://i.ibb.co/x.pdf', nome: 'a.pdf', mime: 'application/pdf'});
const L = (id, extra = {}) => ({id, grupo: 'G', nome: 'Rua ' + id, criado: '01/12/2026', situacao: 'Pendente', tom: 'pending', concluido: false, prazo: '', responsavel: '', campos: [], ...extra});
const pac = (id, n, k = img) => ({chave: id, linhas: [L(id)], anexos: Array.from({length: n}, (_, i) => k(id + i))});
const ps = [pac('a', 12), pac('b', 12), pac('c', 12)];
let rm = remessa(ps, 0, 30);
assert.equal(rm.pacotes.length, 2); assert.equal(rm.arquivos, 24); assert.equal(rm.proximo, 2);
rm = remessa(ps, 2, 30);
assert.equal(rm.proximo, null);
rm = remessa([pac('z', 40)], 0, 30); // um lançamento com mais que o limite
assert.equal(rm.arquivos, 30);

// filtrar por tipo
const lista = {pacotes: [{chave: 'm', linhas: [L('m')], anexos: [img('1'), pdf('2')]}, pac('n', 2)], imgs: 3, pdfs: 1};
assert.equal(filtrar(lista, 'p').length, 1);
assert.equal(filtrar(lista, 'i').length, 2);
assert.equal(filtrar(lista, 'a')[0].anexos.length, 2);

// legendas e textos
const R = {tipo: 'itens', rot: {criado: 'Aberto em'}, titulo: 'Saneamento', semPeriodo: false, periodo: {label: 'Novembro de 2026'}, linhas: [L('a'), L('b', {concluido: true, tom: 'done', situacao: 'Concluído em 03/12/2026'})]};
const cap = legenda({chave: 'a', linhas: [L('a')], anexos: [img('1'), img('2'), {...pdf('3'), mapa: 'https://maps.google.com/?q=1,2'}]}, 1, R);
assert.match(cap, /<b>1\. Rua a<\/b>/);
assert.match(cap, /⏳ Pendente · aberto em 01\/12\/2026/);
assert.match(cap, /2 imagens · 1 PDF/);
assert.match(cap, /Ver no mapa/);
const RC = {...R, tipo: 'contas'};
const capC = legenda({chave: 'f', linhas: [L('x', {campos: ['Água', '', 'R$ 10,00', '']}), L('y', {campos: ['Água', '', 'R$ 5,00', '']})], anexos: [pdf('f')]}, 2, RC);
assert.match(capC, /Comprovante de 2 contas/);
assert.match(textoEscolha(R, {pacotes: [], imgs: 0, pdfs: 0}), /Nenhum lançamento deste relatório tem foto ou PDF/);
assert.match(textoEscolha(R, lista), /Encontrei anexos em <b>2 lançamentos<\/b>/);
assert.deepEqual(ordem(R).map(l => l.id), ['a', 'b']);
console.log('telegram-anexos ok');
