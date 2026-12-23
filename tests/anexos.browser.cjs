// 📎 Anexos em qualquer lançamento (pedido do Ricardo, 13/12/2026): botão nas listas de contas, visualizador, "usar em
// outros lançamentos" (fatura agrupada = 1 arquivo, várias ligações), tirar de um lançamento, anexar no formulário de
// conta e no formulário ✏️ de item ao salvar.
// Confere também contraste AA e que nada vaza de 360 a 1920px.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) W=390 node tests/anexos.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 1366);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const conta = (id, local, tipo, mes, valor, extra = {}) => row({id, atividade_id: 'ccx', nome: tipo, valor, extra_fields: {subitem_id: local, item_id: 'cat', tipo, mes_ano: mes, pago: false, data_vencimento: '2026-12-28', data_pagamento: '', ...extra}});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
(async () => {
  const browser = await chromium.launch();
  const seed = {
    atividades: [row({id: 'ccx', name: 'CONTROLE DE CONTAS', controle_contas: 1})],
    items: [row({id: 'cat', atividade_id: 'ccx', description: 'ESCOLAS'})],
    subitems: [
      row({id: 'l1', item_id: 'cat', atividade_id: 'ccx', parent_type: 'item', description: 'ESCOLA MUNICIPAL PRESIDENTE GETÚLIO DORNELES VARGAS'}),
      row({id: 'l2', item_id: 'cat', atividade_id: 'ccx', parent_type: 'item', description: 'POSTO DE SAÚDE DO DISTRITO DE ALBUQUERQUE NÉ'}),
    ],
    contas: [
      conta('k1', 'l1', 'Água', '10/2026', 41.2, {fornecedor: 'SISAR'}),
      conta('k2', 'l1', 'Água', '11/2026', 43.9, {fornecedor: 'SISAR', numero_fatura: 'NF-5501'}),
      conta('k3', 'l2', 'Água', '11/2026', 15.15, {fornecedor: 'SISAR', numero_fatura: 'NF-5502'}),
    ],
    anexos: [row({id: 'f1', atividade_id: 'ccx', path: 'ccx/2026/12/f1.pdf', nome: 'Aviso de débito SISAR novembro de 2026 com todas as contas.pdf', mime: 'application/pdf', tamanho: 254000, sha256: 'aa', created_by_name: 'Ricardo Campos'})],
    anexo_links: [row({entidade: 'conta', entidade_id: 'k2', anexo_id: 'f1', pagina: 1}), row({entidade: 'conta', entidade_id: 'k3', anexo_id: 'f1', pagina: 2})],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => { window.renderControleContas('ccx'); window.ccSetModo('ccx', 'procurar'); });
  await page.waitForSelector('.ccf-row[data-conta="k2"] .cca-ver');
  await page.waitForSelector('.ccf-row[data-conta="k3"] .cca-ver');
  assert.equal(await page.locator('.ccf-row[data-conta="k1"] .cca-ver').count(), 0, 'conta sem arquivo não ganha botão');
  // fatura × comprovante de pagamento (14/12): o aviso de débito é fatura, pelo nome do arquivo
  assert.match(await page.textContent('.ccf-row[data-conta="k2"] .cca-ver'), /Fatura/);
  assert.equal(await page.locator('.ccf-row[data-conta="k2"] .cca-ver-comprovante').count(), 0);

  // visualizador
  await page.click('.ccf-row[data-conta="k2"] .cca-ver');
  await page.waitForSelector('#cca-ov .cca-box');
  await page.waitForSelector(W < 900 ? '.cca-pdfcard' : '.cca-frame');
  assert.match(await page.textContent('#cca-ttl'), /Fatura da conta/);
  const info = (await page.textContent('#cca-info')).replace(/\s+/g, ' ');
  assert.match(info, /página 1/);
  assert.match(info, /mais 1 lançamento/, 'mostra que o mesmo arquivo serve a outra conta');
  await page.click('.cca-outras');
  assert.match(await page.textContent('#cca-links'), /POSTO DE SAÚDE/);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.cca-box'))), []);
  for (const width of [360, 390, 768, 1366, 1920]) {
    await page.setViewportSize({width, height: 860}); await page.waitForTimeout(150);
    const bad = await page.evaluate(() => { const box = document.querySelector('.cca-box').getBoundingClientRect(); return [...document.querySelectorAll('.cca-box button,.cca-box b,.cca-box small,.cca-box span')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > box.right + 1 || r.left < box.left - 1); }).map(el => el.textContent.trim().slice(0, 40)); });
    assert.deepEqual(bad, [], `vazou em ${width}px`);
  }
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(150);
  await page.screenshot({path: os.tmpdir() + `/anexos-ver-${W}.png`});

  // 🔗 usar o mesmo arquivo em outra conta (sem enviar de novo)
  await page.click('.cca-acts >> text=Usar em outros lançamentos');
  await page.fill('#cca-busca', '10/2026');
  await page.waitForSelector('#cca-res input[value="conta:k1"]');
  await page.check('#cca-res input[value="conta:k1"]');
  assert.match(await page.textContent('#cca-ligar'), /Ligar a 1 marcado/);
  await page.click('#cca-ligar');
  await page.waitForFunction(() => window.__fakeDb.anexo_links.some(l => l.entidade === 'conta' && l.entidade_id === 'k1' && l.anexo_id === 'f1'));
  await page.waitForSelector('.ccf-row[data-conta="k1"] .cca-ver');
  assert.equal(await page.evaluate(() => (window.__fakeUploads || []).length), 0, 'nada foi enviado de novo');

  // ✂️ tirar desta conta: o arquivo continua nas outras
  await page.evaluate(() => { window.confirm = () => true; window.ccaFechar(); window.ccaVer('k1'); });
  await page.waitForSelector('.cca-b-tirar');
  await page.click('.cca-b-tirar');
  await page.waitForFunction(() => !window.__fakeDb.anexo_links.some(l => l.entidade_id === 'k1'));
  await page.waitForSelector('#cca-ov', {state: 'detached'});
  await page.waitForFunction(() => !document.querySelector('.ccf-row[data-conta="k1"] .cca-ver'));
  assert.equal(await page.evaluate(() => (window.__fakeRemoved || []).length), 0, 'arquivo ainda usado não sai do cofre');

  // 📎 no formulário ✏️ Editar: escolhe um PDF, marca a página e ele sobe ao salvar
  await page.click('.ccf-row[data-conta="k1"] .ccf-edit');
  await page.waitForSelector('#cca-step');
  await page.setInputFiles('.cca-pick label:first-child input[type=file]', {name: 'conta-agua-outubro.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([PDF, Buffer.from('% outubro\n')])});
  await page.waitForSelector('.cca-pend >> text=conta-agua-outubro.pdf');
  await page.fill('#cca-pg', '3');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov .modal-box'))), []);
  await page.screenshot({path: os.tmpdir() + `/anexos-form-${W}.png`, fullPage: true});
  await page.click('.ccf-save');
  await page.waitForFunction(() => window.__fakeDb.anexo_links.some(l => l.entidade_id === 'k1' && Number(l.pagina) === 3), null, {timeout: 25000}); // subir o arquivo e ligar pode demorar no GitHub (falhou por tempo em 23/12/2026)
  const up = await page.evaluate(() => window.__fakeUploads);
  assert.equal(up.length, 1);
  assert.equal(up[0].bucket, 'anexos');
  assert.match(up[0].path, /^ccx\/\d{4}\/\d{2}\/[\w-]+\.pdf$/, 'vai para a pasta do espaço de contas');
  await page.waitForSelector('.ccf-row[data-conta="k1"] .cca-ver');

  // ＋ Lançar conta nova com PDF
  await page.click('.ccf-new-top');
  await page.waitForSelector('#cca-step');
  await page.fill('#ccf-local-q', 'posto');
  await page.waitForSelector('.ccf-opt');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#ccf-local-card:not([hidden])');
  await page.fill('#ccf-mes', '12/2026'); await page.locator('#ccf-mes').blur();
  await page.fill('#ccf-valor', '16,40'); await page.locator('#ccf-valor').blur();
  await page.setInputFiles('.cca-pick label:first-child input[type=file]', {name: 'fatura-dezembro.pdf', mimeType: 'application/pdf', buffer: PDF});
  await page.waitForSelector('.cca-pend >> text=fatura-dezembro.pdf');
  await page.click('.ccf-save');
  await page.waitForFunction(() => { const c = window.S.contas.find(x => x.subitem_id === 'l2' && x.mes_ano === '12/2026'); return c && window.__fakeDb.anexo_links.some(l => l.entidade === 'conta' && l.entidade_id === c.id); }, null, {timeout: 25000});
  assert.equal(await page.evaluate(() => window.__fakeUploads.length), 2);
  assert.match(await page.evaluate(() => window.__fakeUploads[1].path), /\.pdf$/);

  // 📎 no formulário ✏️ de um item (qualquer lançamento do site): a foto sobe ao salvar e fica ligada ao item
  await page.evaluate(() => { window.closeModal?.(); window.openItemModal('cat', 'ccx', false, null); });
  await page.waitForSelector('#modal-body .img-section + #cca-step');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#cca-step'))), []);
  await page.setInputFiles('#cca-step .cca-pick label:first-child input[type=file]', {name: 'foto-da-obra.png', mimeType: 'image/png', buffer: PNG});
  await page.waitForSelector('.cca-pend >> text=foto-da-obra.png');
  await page.click('#modal-body .modal-actions .btn-save');
  await page.waitForFunction(() => window.__fakeDb.anexo_links.some(l => l.entidade === 'item' && l.entidade_id === 'cat'));
  assert.equal(await page.evaluate(() => window.__fakeUploads.length), 3);

  // 📷 foto do campo no formulário ✏️ do local (ex.: Número do Relógio): fica ligada ao campo, ao lado dele
  await page.evaluate(() => { window.closeModal?.(); window.ccOpenLocalModal('l2', 'cat'); });
  const linhaRel = '.cc-dynamic-field:has(input.cc-field-key[value="Número do Relógio"])';
  await page.waitForSelector(`${linhaRel} .cca-campo-b`);
  await page.setInputFiles(`${linhaRel} .cca-campo-b:first-of-type input[type=file]`, {name: 'relogio.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.from('relogio')])});
  await page.waitForFunction(() => window.__fakeDb.anexo_links.some(l => l.entidade === 'subitem' && l.entidade_id === 'l2#NUMERODORELOGIO'));
  await page.waitForSelector(`${linhaRel} .cca-mini img`);
  assert.equal(await page.locator('.cc-dynamic-field .cca-mini').count(), 1, 'a foto aparece só no campo dela');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov .modal-box'))), []);
  await page.screenshot({path: os.tmpdir() + `/anexos-campo-${W}.png`});

  assert.deepEqual(errors.filter(e => !/favicon|net::/.test(e)), []);
  await browser.close();
  console.log(`anexos (${W}px): ok`);
})().catch(e => { console.error(e); process.exit(1); });
