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

// ── listar: fotos da galeria + cofre de anexos (item, subitem e um arquivo que serve dois lançamentos) ──
{
  const {listar, legendaArquivo} = await import('../supabase/functions/telegram-bot/anexos.ts');
  const T = {
    entity_images: [{id: 1, entity_id: 'i1', imgbb_url: 'https://i.ibb.co/a.jpg', title: 'Antes', order_num: 0, created_at: '2026-12-01', entity_type: 'item'}],
    anexo_links: [
      {entidade: 'item', entidade_id: 'i1', anexo_id: 'A', pagina: null},
      {entidade: 'subitem', entidade_id: 's2', anexo_id: 'B', pagina: 2},
      {entidade: 'item', entidade_id: 'i1', anexo_id: 'C', pagina: null}, {entidade: 'item', entidade_id: 'i2', anexo_id: 'C', pagina: null},
      {entidade: 'item', entidade_id: 'fora', anexo_id: 'D', pagina: null},
    ],
    subitems: [{id: 's2', item_id: 'i2', description: 'Troca do cano'}],
    anexos: [{id: 'A', path: 'g/2026/12/a.pdf', nome: 'Laudo.pdf', mime: 'application/pdf'}, {id: 'B', path: 'g/2026/12/b.jpg', nome: 'cano.jpg', mime: 'image/jpeg'},
      {id: 'C', path: 'g/2026/12/c.pdf', nome: 'Nota fiscal.pdf', mime: 'application/pdf'}, {id: 'D', path: 'x', nome: 'x.pdf', mime: 'application/pdf'}],
  };
  const db = {from(t) {
    const f = [];
    const q = {select: () => q, limit: () => q, eq: (c, v) => (f.push(r => r[c] === v), q), in: (c, vs) => (f.push(r => vs.includes(String(r[c]))), q),
      then: (ok) => ok({data: (T[t] || []).filter(r => f.every(fn => fn(r))), error: null})};
    return q;
  }};
  const r = {tipo: 'itens', rot: {criado: 'Aberto em'}, titulo: 'Água', semPeriodo: false, periodo: {label: 'Dezembro'},
    linhas: [L('i1'), L('i2', {concluido: true, tom: 'done', situacao: 'Concluído'})]};
  const l = await listar(db, r);
  assert.equal(l.imgs, 2); assert.equal(l.pdfs, 2); // a foto da galeria, a do subitem; o laudo e a nota (uma vez só)
  assert.deepEqual(l.pacotes.map(p => p.linhas.map(x => x.id).join('+')), ['i1', 'i1+i2', 'i2']);
  assert.ok(!l.pacotes.some(p => p.anexos.some(a => a.nome === 'x.pdf'))); // anexo de lançamento fora do relatório não sai
  const capS = legenda(l.pacotes[2], 3, r);
  assert.match(capS, /Inclui anexos de subitens: Troca do cano/);
  assert.match(legenda(l.pacotes[1], 2, r), /Anexo de 2 lançamentos/);
  assert.match(legendaArquivo(l.pacotes[2].anexos[0]), /Subitem: Troca do cano[\s\S]*Página 2/);
}

// ── aviso de espaço ──
{
  const A = await import('../supabase/functions/telegram-bot/armazenamento.ts');
  assert.equal(A.nivel(69.9), 0); assert.equal(A.nivel(70), 70); assert.equal(A.nivel(85), 80); assert.equal(A.nivel(99), 90);
  const agora = Date.parse('2026-12-13T12:00:00Z');
  assert.equal(A.deveAvisar(70, null, agora), true);
  assert.equal(A.deveAvisar(70, {nivel: 70, em: '2026-12-12T11:00:00Z'}, agora), false);
  assert.equal(A.deveAvisar(80, {nivel: 70, em: '2026-12-12T11:00:00Z'}, agora), true);
  assert.equal(A.deveAvisar(70, {nivel: 70, em: '2026-12-05T11:00:00Z'}, agora), true);
  assert.equal(A.deveAvisar(0, null, agora), false);
  const t = A.textoAlerta({arquivos: 0.75 * 1024 ** 3, banco: 100 * 1024 ** 2}, 'https://exemplo/');
  assert.match(t, /Espaço do site em 75%/); assert.match(t, /O espaço de arquivos do plano grátis passou/); assert.match(t, /Banco: <b>20%/);
}
console.log('telegram-anexos ok');
