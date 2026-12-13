// 📎 Anexos em qualquer lançamento: peças puras (tipo do arquivo, caminho no cofre, sugestões de contas do mesmo
// arquivo), a ligação com as telas e a garantia de que o pacote de PDF do bot (js/contas-facil.js) não precisou mudar.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function carregar(){
  const noop = () => {};
  const document = {readyState: 'complete', body: null, addEventListener: noop, removeEventListener: noop, querySelectorAll: () => [], getElementById: () => null};
  const ctx = {console, document, setTimeout, clearTimeout, crypto: globalThis.crypto, S: {contas: [], subitems: [], items: []}};
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/anexos.js'), 'utf8'), ctx, {filename: 'anexos.js'});
  return ctx;
}
const P = carregar().anexosPuras;

test('aceita PDF e imagens; recusa o resto', () => {
  assert.equal(P.tipoArquivo('application/pdf', 'x.pdf'), 'pdf');
  assert.equal(P.tipoArquivo('', 'FATURA.PDF'), 'pdf');
  assert.equal(P.tipoArquivo('image/jpeg', 'foto.jpg'), 'imagem');
  assert.equal(P.tipoArquivo('image/png'), 'imagem');
  assert.equal(P.tipoArquivo('image/heic', 'IMG_1.HEIC'), 'imagem-outra');
  assert.equal(P.tipoArquivo('application/zip', 'x.zip'), '');
  assert.equal(P.tipoArquivo('text/html', 'x.html'), '');
});

test('caminho no cofre começa pela pasta do espaço de contas (é o que a segurança do banco confere)', () => {
  const c = P.caminho('s6QSk44CqxBnHFsT02Z2', 'application/pdf', new Date('2026-12-13T10:00:00Z'), 'abc');
  assert.equal(c, 's6QSk44CqxBnHFsT02Z2/2026/12/abc.pdf');
  assert.equal(P.caminho('s', 'image/jpeg', new Date('2026-01-02T00:00:00Z'), 'z'), 's/2026/01/z.jpg');
  assert.equal(P.caminho('../etc', 'image/png', new Date('2026-01-02T00:00:00Z'), 'z'), 'etc/2026/01/z.png', 'sem truques de pasta');
  assert.throws(() => P.caminho('', 'application/pdf'));
});

test('nome do arquivo fica limpo e nunca vazio', () => {
  assert.equal(P.nomeLimpo('fatura<SISAR>/dez.pdf', 'application/pdf'), 'fatura SISAR  dez.pdf'.replace(/\s+/g, ' '));
  assert.equal(P.nomeLimpo('', 'application/pdf'), 'anexo.pdf');
  assert.equal(P.nomeLimpo('   ', 'image/jpeg'), 'anexo.jpg');
  assert.ok(P.nomeLimpo('a'.repeat(300), 'application/pdf').length <= 120);
});

test('tamanho em texto', () => {
  assert.equal(P.tamanhoTxt(500), '500 B');
  assert.equal(P.tamanhoTxt(2048), '2 KB');
  assert.equal(P.tamanhoTxt(3.5 * 1024 * 1024), '3,5 MB');
});

test('sugere as contas que provavelmente estão no mesmo PDF (fatura agrupada)', () => {
  const base = {id: 'k1', atividade_id: 's', fornecedor: 'SISAR', mes_ano: '11/2026', data_vencimento: '2026-12-10', tipo: 'Água', subitem_id: 'l1', created_at: '2026-12-10T19:13:00Z'};
  const contas = [base,
    {id: 'k2', atividade_id: 's', fornecedor: 'Sisar', mes_ano: '11/2026', data_vencimento: '2026-12-10', tipo: 'Água', subitem_id: 'l2', created_at: '2026-12-10T19:14:00Z'},
    {id: 'k3', atividade_id: 's', fornecedor: 'SISAR', mes_ano: '11/2026', tipo: 'Água', subitem_id: 'l3'},
    {id: 'k4', atividade_id: 's', fornecedor: 'NEOENERGIA', mes_ano: '11/2026', tipo: 'Luz', subitem_id: 'l4'},
    {id: 'k5', atividade_id: 'outro', fornecedor: 'SISAR', mes_ano: '11/2026', data_vencimento: '2026-12-10', tipo: 'Água'},
    {id: 'k6', atividade_id: 's', fornecedor: 'SISAR', mes_ano: '10/2026', tipo: 'Água', subitem_id: 'l5'}];
  const ids = Array.from(P.sugerirContas(base, contas), c => c.id);
  assert.deepEqual(ids, ['k2', 'k3']);
  assert.deepEqual(Array.from(P.sugerirContas(base, contas, new Set(['k2'])), c => c.id), ['k3'], 'as já ligadas saem da lista');
  assert.equal(P.sugerirContas(null, contas).length, 0);
});

test('o código de PDF que o bot do Telegram empacota (js/contas-facil.js) não depende do comprovante', () => {
  const facil = fs.readFileSync(path.join(__dirname, '../js/contas-facil.js'), 'utf8');
  assert.doesNotMatch(facil, /cca[A-Z]/, 'a integração fica em js/anexos.js');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.ok(html.indexOf('js/anexos.js') > html.indexOf('js/contas-facil.js'), 'carrega depois do formulário que ele estende');
  const sw = fs.readFileSync(path.join(__dirname, '../sw.js'), 'utf8');
  assert.match(sw, /'js\/anexos\.js'/);
  assert.match(sw, /'css\/anexos\.css'/);
});

test('cofre é privado e a segurança exige a pasta do espaço do lançamento', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261213110000_anexos_gerais.sql'), 'utf8');
  assert.match(sql, /'anexos',\s*'anexos',\s*false/);
  assert.equal((sql.match(/storage\.foldername\(name\)\)\[1\] = ANY \(\(SELECT public\.pms_my_group_ids\(\)\)/g) || []).length, 3, 'ler, enviar e apagar exigem a pasta do espaço');
  assert.match(sql, /anexo_espaco_do_lancamento\(entidade, entidade_id\)/, 'só liga arquivo a lançamento do mesmo espaço');
  assert.match(sql, /entidade IN \('conta','item','subitem'\)/);
  assert.doesNotMatch(sql, /to anon/i);
});

test('o botão 📎 aparece em contas, itens e subitens, e o formulário de item ganha o passo de anexo', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.equal((html.match(/window\.anexoSlot\('subitem'/g) || []).length, 2);
  assert.equal((html.match(/window\.anexoSlot\('item'/g) || []).length, 1);
  assert.match(html, /class="img-section"/, 'o passo de anexo entra logo depois das imagens do item');
  const ctx = carregar();
  assert.match(ctx.anexoSlot('item', 'a"b'), /data-ent="item" data-cca="a&quot;b"/);
  assert.match(ctx.ccaSlot('k1'), /data-ent="conta" data-cca="k1"/);
  for (const f of ['enviar', 'link', 'apagar']) assert.equal(typeof ctx.anexosCofre[f], 'function', 'todo acesso ao armazenamento passa pelo cofre');
});
