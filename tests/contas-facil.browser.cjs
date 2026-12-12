// Controle de contas fácil (pedido do Ricardo, 12/12/2026): "＋ Lançar conta" com sugestões pelo histórico
// e a aba "🔎 Procurar contas" (busca por tudo, fichas de situação, ações diretas). Confere o fluxo real,
// que nada vaza ou fica espremido de 360 a 1920px e o contraste AA (texto escuro em fundo claro).
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) W=390 node tests/contas-facil.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 1366);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const conta = (id, local, cat, tipo, mes, valor, pago, venc, extra = {}) => row({id, atividade_id: 'ccx', nome: tipo, valor, extra_fields: {subitem_id: local, item_id: cat, tipo, mes_ano: mes, pago, data_vencimento: venc, data_pagamento: pago ? venc : '', ...extra}});
(async () => {
  const browser = await chromium.launch();
  const seed = {
    atividades: [row({id: 'ccx', name: 'CONTROLE DE CONTAS', controle_contas: 1})],
    items: [row({id: 'cat-sau', atividade_id: 'ccx', description: 'UNIDADES DE SAÚDE'}), row({id: 'cat-esc', atividade_id: 'ccx', description: 'ESCOLAS', order_num: 1})],
    subitems: [
      row({id: 'l1', item_id: 'cat-sau', atividade_id: 'ccx', parent_type: 'item', description: 'HOSPITAL MARIA ALICE GOMES LAFAYETTE', extra_fields: {'CONTA CONTRATO': '7012345678', 'UNIDADE VINCULADA': 'SAÚDE'}}),
      row({id: 'l2', item_id: 'cat-esc', atividade_id: 'ccx', parent_type: 'item', description: 'ESCOLA MUNICIPAL PRESIDENTE GETÚLIO DORNELES VARGAS DO DISTRITO DE ALBUQUERQUE NÉ', extra_fields: {'UNIDADE VINCULADA': 'EDUCAÇÃO'}}),
    ],
    contas: [
      conta('k1', 'l1', 'cat-sau', 'Luz', '10/2026', 1853378.61, true, '2026-11-28'),
      conta('k2', 'l1', 'cat-sau', 'Luz', '11/2026', 1902330.45, false, '2026-12-28', {numero_fatura: 'NF-22143'}),
      conta('k3', 'l2', 'cat-esc', 'Água', '11/2026', 15.15, false, '2020-01-05', {fornecedor: 'SISAR', inscricao: '889900'}),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => { window.renderControleContas('ccx'); window.ccSetModo('ccx', 'procurar'); });
  await page.waitForSelector('.ccf-hero');
  assert.match(await page.textContent('.cc-workspace-tab.active'), /Procurar contas/);
  assert.match((await page.textContent('.ccf-hero')).replace(/\s+/g, ' '), /3 contas encontradas/);
  assert.equal(await page.locator('.ccf-row').count(), 3);
  assert.match(await page.textContent('.ccf-row[data-conta="k3"]'), /Vencida há/);
  // busca única: nº da fatura
  await page.fill('#cc-busca', '22143');
  await page.waitForFunction(() => document.querySelectorAll('.ccf-row').length === 1);
  assert.match(await page.textContent('.ccf-row'), /NF-22143/);
  // fichas de situação
  await page.evaluate(() => window.ccLimparFiltros('ccx'));
  await page.waitForFunction(() => document.querySelectorAll('.ccf-row').length === 3);
  await page.click('.ccf-chip.is-late');
  await page.waitForFunction(() => document.querySelectorAll('.ccf-row').length === 1);
  assert.match(await page.textContent('.ccf-row'), /ESCOLA/);
  await page.evaluate(() => window.ccLimparFiltros('ccx'));
  await page.waitForFunction(() => document.querySelectorAll('.ccf-row').length === 3);
  // nada vaza, nada espremido
  for (const width of [360, 390, 480, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({width, height: 900}); await page.waitForTimeout(200);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.ccf-row, .ccf-chip, .ccf-hero')].flatMap(card => {
      const c = card.getBoundingClientRect();
      return [...card.querySelectorAll('b,small,span,em,button')].filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false; const lh = parseFloat(getComputedStyle(el).lineHeight) || 18; return r.right > c.right + 1 || r.left < c.left - 1 || (el.textContent.trim().length > 12 && r.width < 70 && r.height > lh * 2.5); }).map(el => `${card.className}: "${el.textContent.trim().slice(0, 40)}"`);
    }));
    assert.deepEqual(bad, [], `vazou ou espremeu em ${width}px`);
  }
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.getElementById('content'))), []);
  await page.screenshot({path: os.tmpdir() + `/contas-facil-procurar-${W}.png`, fullPage: true});
  // ＋ Lançar conta: escolhe o local digitando, o resto vem sugerido pelo histórico
  await page.click('.ccf-new-top');
  await page.waitForSelector('.ccf-form');
  await page.fill('#ccf-local-q', 'hospital');
  await page.waitForSelector('.ccf-opt');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#ccf-local-card:not([hidden])');
  assert.equal(await page.getAttribute('.ccf-tipo.is-on', 'data-tipo'), 'Luz', 'tipo mais comum do local');
  assert.equal(await page.inputValue('#ccf-mes'), '12/2026', 'mês seguinte ao último · ' + JSON.stringify(await page.evaluate(() => ({estado: window.ccLancarEstado?.(), ativo: document.activeElement?.id, html: document.querySelector('.ccf-mesbox')?.outerHTML.slice(0, 300), erros: window.__errs})), null, 0) + ' · pageerrors: ' + JSON.stringify(errors));
  assert.match(await page.textContent('#ccf-mes-txt'), /Dezembro de 2026/);
  assert.match(await page.inputValue('#ccf-venc'), /^2027-01-28$/, 'vencimento no dia de costume');
  assert.match(await page.textContent('#ccf-ultima'), /NOV\/2026/);
  await page.fill('#ccf-valor', '1.950.000,10');
  await page.locator('#ccf-valor').blur();
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#modal-ov .modal-box'))), []);
  await page.screenshot({path: os.tmpdir() + `/contas-facil-form-${W}.png`, fullPage: true});
  // conta repetida avisa
  await page.fill('#ccf-mes', '11/2026'); await page.locator('#ccf-mes').blur();
  await page.waitForSelector('#ccf-alerta:not([hidden])');
  assert.match(await page.textContent('#ccf-alerta'), /Já existe/);
  await page.fill('#ccf-mes', '12/2026'); await page.locator('#ccf-mes').blur();
  await page.waitForSelector('#ccf-alerta', {state: 'hidden'});
  await page.click('.ccf-save');
  await page.waitForFunction(() => document.getElementById('modal-ov').style.display === 'none');
  await page.waitForFunction(() => window.S.contas.some(c => c.mes_ano === '12/2026' && c.subitem_id === 'l1' && Number(c.valor) === 1950000.1 && c.tipo === 'Luz'));
  await page.waitForFunction(() => document.querySelectorAll('.ccf-row').length === 4);
  // editar abre o mesmo formulário simples
  await page.click('.ccf-row[data-conta="k3"] .ccf-edit');
  await page.waitForSelector('.ccf-form');
  assert.equal(await page.inputValue('#ccf-valor'), '15,15');
  assert.equal(await page.inputValue('#ccf-fornecedor'), 'SISAR');
  await page.evaluate(() => window.closeModal());
  // várias de uma vez
  await page.click('.ccf-new-top');
  await page.click('.ccf-mode[data-modo="lote"]');
  await page.fill('#ccf-lote-txt', 'hospital maria alice\tÁgua\t12/2026\t80,00\nlugar inexistente\tLuz\t12/2026\t10');
  await page.waitForFunction(() => document.querySelectorAll('.ccf-lote-row').length === 2);
  assert.match(await page.textContent('#ccf-lote-ok'), /Lançar 1 conta/);
  await page.click('#ccf-lote-ok');
  await page.waitForFunction(() => window.S.contas.some(c => c.tipo === 'Água' && c.subitem_id === 'l1' && Number(c.valor) === 80));
  assert.deepEqual(errors.filter(e => !/favicon|net::/.test(e)), []);
  await browser.close();
  console.log(`contas-facil (${W}px): ok`);
})().catch(e => { console.error(e); process.exit(1); });
