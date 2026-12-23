// SECRETARIA DA MULHER › ATENDIMENTOS: 1º campo = lista buscável das mulheres acompanhadas (nome, CPF, nascimento);
// "＋ Cadastrar nova mulher" cria a ficha em MULHERES CADASTRADAS e liga o atendimento a ela; a lista de
// Atendimentos mostra só os atendimentos lançados ali. Dados fictícios.
// Uso: NODE_PATH=$(npm root -g) W=390 node tests/mulher-atendimentos.browser.cjs   (e W=1366)
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [{id: 'sec-mu', name: 'SECRETARIA DA MULHER', updated_at: now}],
    atividades: [
      row({id: 'mu-cad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'sec-mu', extra_fields: {modulo: 'atendimentos', mulher_cadastro: 1}}),
      // como no banco: extra_fields gravado como texto JSON
      row({id: 'mu-at', name: 'ATENDIMENTOS', demanda_secretaria_id: 'sec-mu', extra_fields: JSON.stringify({modulo: 'atendimentos', assunto: 'FICHAS DE ANAMNESE'})}),
    ],
    items: [
      row({id: 'mw1', atividade_id: 'mu-cad', description: 'FULANA DAS FLORES TESTE', extra_fields: {'Data de nascimento': '1990-05-10', CPF: '111.222.333-44', 'Bairro / localidade': 'CENTRO', mulher_token: 'TOKEN-1'}}),
      row({id: 'mw2', atividade_id: 'mu-cad', description: 'BELTRANA DO EXEMPLO', extra_fields: {'Data de nascimento': '1985-12-01', CPF: '555.666.777-88', mulher_token: 'TOKEN-2'}}),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  const cadCount = () => page.evaluate(() => window.S.items.filter(i => i.atividade_id === 'mu-cad').length);
  const atend = () => page.evaluate(() => window.S.items.filter(i => i.atividade_id === 'mu-at').map(i => { let e = i.extra_fields; try { e = typeof e === 'string' ? JSON.parse(e) : e; } catch { e = {}; } return {d: i.description, m: e?._mulher_id || i._mulher_id || ''}; }));

  assert.equal(await page.evaluate(() => window.isMulherAtendGroup(window.S.secs.find(s => s.id === 'mu-at'))), true, 'ATENDIMENTOS reconhecido');
  assert.equal(await page.evaluate(() => window.isMulherAtendGroup(window.S.secs.find(s => s.id === 'mu-cad'))), false);
  assert.equal(await page.evaluate(() => window.isMulherAtendGroup(window.S.secs.find(s => s.id === 'a1'))), false, 'outros grupos ficam como estão');

  // a lista de Atendimentos não mostra as fichas
  await page.evaluate(() => window.openActivity('mu-at'));
  await page.waitForTimeout(400);
  assert.doesNotMatch(await txt(page, '#content'), /FULANA|BELTRANA/, 'fichas não aparecem em Atendimentos');

  // novo atendimento: a lista da mulher é o 1º campo; o Nome fica escondido
  const abrir = async () => { await page.evaluate(() => window.openItemModal(null, 'mu-at', false, null)); await page.waitForSelector('#ma-busca'); };
  await abrir();
  assert.equal(await page.evaluate(() => document.querySelector('#modal-ov .form-grid').firstElementChild.id), 'ma');
  assert.ok(await page.locator('#it-name').isHidden(), 'campo Nome escondido');
  const busca = async q => { await page.fill('#ma-busca', q); await page.waitForTimeout(80); return (await page.locator('#ma-lista .ma-op:not(.is-nova) b').allTextContents()).map(s => s.trim()); };
  await page.click('#ma-busca');
  assert.deepEqual(await busca(''), ['BELTRANA DO EXEMPLO', 'FULANA DAS FLORES TESTE'], 'lista completa, em ordem');
  assert.deepEqual(await busca('flores fulana'), ['FULANA DAS FLORES TESTE'], 'nome em qualquer ordem');
  assert.deepEqual(await busca('beltrâna'), ['BELTRANA DO EXEMPLO'], 'sem acento');
  assert.deepEqual(await busca('11122233344'), ['FULANA DAS FLORES TESTE'], 'CPF só números');
  assert.deepEqual(await busca('666.777'), ['BELTRANA DO EXEMPLO'], 'pedaço do CPF');
  assert.deepEqual(await busca('10/05/1990'), ['FULANA DAS FLORES TESTE'], 'data de nascimento');
  assert.deepEqual(await busca('01/12'), ['BELTRANA DO EXEMPLO'], 'dia e mês');
  assert.deepEqual(await busca('ninguem assim'), []);
  assert.match(await txt(page, '#ma-lista'), /Nenhuma mulher encontrada.*Cadastrar nova mulher: “NINGUEM ASSIM”/);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov'))), [], 'contraste lista');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-lista-${W}.png`});

  // salvar sem escolher: avisa e não grava
  await busca('');
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForTimeout(300);
  assert.equal((await atend()).length, 0, 'sem mulher escolhida não salva');

  // escolher pelo teclado (CPF + Enter) e salvar
  await busca('111.222');
  await page.press('#ma-busca', 'Enter');
  await page.waitForSelector('#ma-escolhida:not([hidden])');
  assert.match(await txt(page, '#ma-escolhida'), /FULANA DAS FLORES TESTE.*nasc\. 10\/05\/1990.*•••\.•••\.333-44/);
  assert.equal(await page.inputValue('#it-name'), 'FULANA DAS FLORES TESTE');
  await page.fill('#it-obs', 'Escuta inicial.');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov'))), [], 'contraste escolhida');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-escolhida-${W}.png`});
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForFunction(() => window.S.items.some(i => i.atividade_id === 'mu-at'));
  assert.deepEqual(await atend(), [{d: 'FULANA DAS FLORES TESTE', m: 'mw1'}]);
  assert.equal(await cadCount(), 2, 'nenhuma ficha nova');

  // editar: volta com a mulher escolhida
  const aid = await page.evaluate(() => window.S.items.find(i => i.atividade_id === 'mu-at').id);
  await page.evaluate(id => window.openItemModal(id, 'mu-at', false, null), aid);
  await page.waitForSelector('#ma-escolhida:not([hidden])');
  assert.match(await txt(page, '#ma-escolhida'), /FULANA DAS FLORES TESTE/);
  await page.evaluate(() => window.closeModal());

  // nova mulher pela própria lista: CPF repetido avisa; ficha nova vai para Mulheres cadastradas
  await abrir();
  await busca('Sicrana Nova Teste');
  await page.click('#ma-lista .ma-op.is-nova');
  await page.waitForSelector('#ma-nova:not([hidden])');
  assert.equal(await page.inputValue('#ma-n-nome'), 'SICRANA NOVA TESTE');
  await page.fill('#ma-n-cpf', '55566677788'); await page.locator('#ma-n-cpf').blur();
  await page.waitForSelector('#ma-repetida:not([hidden])');
  assert.match(await txt(page, '#ma-repetida'), /BELTRANA DO EXEMPLO/);
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForTimeout(300);
  assert.equal(await cadCount(), 2, 'CPF repetido não cria ficha');
  await page.fill('#ma-n-cpf', '99988877766'); await page.locator('#ma-n-cpf').blur();
  assert.equal(await page.inputValue('#ma-n-cpf'), '999.888.777-66');
  await page.fill('#ma-n-nasc', '2000-01-31');
  await page.fill('#ma-n-tel', '87 90000-0000');
  await page.fill('#it-bairro', 'Henrique Dias'); // 📍 bairro ou distrito obrigatório (vai também para a ficha nova)
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov'))), [], 'contraste nova');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-nova-${W}.png`});
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForFunction(() => window.S.items.filter(i => i.atividade_id === 'mu-at').length === 2);
  assert.equal(await cadCount(), 3, 'ficha nova em Mulheres cadastradas');
  assert.equal(await page.evaluate(() => { const ids = window.S.items.map(i => i.id); return ids.length - new Set(ids).size; }), 0, 'a mesma ficha apareceu duas vezes na lista');
  const nova = await page.evaluate(() => { const i = window.S.items.find(x => x.description === 'SICRANA NOVA TESTE' && x.atividade_id === 'mu-cad'); const e = typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : i.extra_fields || {}; return {id: i.id, cpf: e.CPF || i.CPF, nasc: e['Data de nascimento'] || i['Data de nascimento'], tok: e.mulher_token || i.mulher_token}; });
  assert.equal(nova.cpf, '999.888.777-66'); assert.equal(nova.nasc, '2000-01-31'); assert.ok(String(nova.tok).length >= 30, 'token do QR');
  assert.ok((await atend()).some(a => a.d === 'SICRANA NOVA TESTE' && a.m === nova.id), 'atendimento ligado à ficha nova');

  // Atendimentos mostra só os 2 atendimentos (nenhuma ficha); a ficha mostra os atendimentos dela
  await page.evaluate(() => window.openActivity('mu-at'));
  await page.waitForTimeout(400);
  const c = await txt(page, '#content');
  assert.doesNotMatch(c, /BELTRANA/, 'ficha sem atendimento não aparece');
  assert.match(c, /FULANA DAS FLORES TESTE/); assert.match(c, /SICRANA NOVA TESTE/);
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-grupo-${W}.png`, fullPage: true});
  await page.evaluate(() => window.mulherVer('mu-cad', 'mw1'));
  await page.waitForSelector('.ma-ficha-lista');
  assert.match(await txt(page, '.mu-ficha'), /Atendimentos 1.*Escuta inicial/);
  assert.deepEqual(errors, []);
  console.log(`mulher-atendimentos ${W}: ok`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
