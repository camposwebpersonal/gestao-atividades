// Necessidades especiais (js/pipa-necessidades.js): pergunta no formulário, selo no card, fichinha/filtro no topo,
// ligado por padrão no grupo de pipa e opcional (⚙️ Mais) em qualquer outro grupo.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) W=390 node tests/pipa-necessidades.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);

(async () => {
  const browser = await chromium.launch();
  const {page, errors} = await boot(browser, {width: W});
  page.setDefaultTimeout(9000);

  // ── grupo de pipa (Gabinete): pergunta já vem ligada ──
  await page.evaluate(() => window.openActivity('a2'));
  await page.evaluate(() => window.openItemModal(null, 'a2'));
  await page.waitForSelector('#it-nec-box');
  assert.match(await page.textContent('#it-nec-box'), /Existe alguma necessidade especial\?/);
  assert.match(await page.textContent('#it-nec-box'), /PESSOA ACAMADA[\s\S]*IDOSO[\s\S]*OUTROS \(ESPECIFICAR\)/);
  assert.equal(await page.isChecked('#it-nec-none'), true);
  await page.fill('#it-name', 'SÍTIO CARAÍBAS — DONA MARIA');
  await page.locator('input[name="it-nec-opt"][value="acamado"]').check();
  assert.equal(await page.isChecked('#it-nec-none'), false);
  await page.locator('input[name="it-nec-opt"][value="outros"]').check();
  assert.equal(await page.isVisible('#it-nec-other'), true);
  // "Outros" sem descrição não salva
  await page.evaluate(() => document.querySelector('.btn-save').click());
  await page.waitForTimeout(300);
  assert.ok(await page.isVisible('#it-nec-box'), 'deveria continuar no formulário');
  await page.fill('#it-nec-other', 'cadeirante');
  assert.match(await page.textContent('#it-nec-preview'), /PESSOA ACAMADA · ✍️ CADEIRANTE/);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#it-nec-box'))), []);
  await page.locator('#it-nec-box').screenshot({path: os.tmpdir() + `/necessidades-form-${W}.png`});
  await page.evaluate(() => document.querySelector('.btn-save').click());
  await page.waitForFunction(() => window.S.items.some(i => i.description === 'SÍTIO CARAÍBAS — DONA MARIA'));
  const saved = await page.evaluate(() => { const r = window.S.items.find(i => i.description === 'SÍTIO CARAÍBAS — DONA MARIA'); const e = typeof r.extra_fields === 'string' ? JSON.parse(r.extra_fields) : r.extra_fields; return [e.pipa_necessidades, e.pipa_necessidade_outros]; });
  assert.deepEqual(saved, [['acamado', 'outros'], 'cadeirante']);

  // selo no card + fichinha no topo + filtro
  await page.evaluate(() => window.openActivity('a2'));
  await page.waitForSelector('.pipa-needs-badge');
  assert.match(await page.textContent('.pipa-needs-badge'), /NECESSIDADE ESPECIAL[\s\S]*PESSOA ACAMADA[\s\S]*CADEIRANTE/);
  await page.waitForSelector('.pipa-needs-chip');
  assert.match(await page.textContent('.pipa-needs-chip'), /1[\s\S]*com necessidade especial/);
  const before = await page.locator('.pipa-needs-host:visible').count();
  assert.ok(before > 1, 'grupo deveria ter mais de um lançamento visível');
  await page.click('.pipa-needs-chip');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.pipa-needs-host:visible').count(), 1);
  await page.click('.pipa-needs-chip');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.has-pipa-needs'))), []);
  await page.locator('.has-pipa-needs').first().screenshot({path: os.tmpdir() + `/necessidades-card-${W}.png`});

  // PDF/tela: campo legível
  assert.deepEqual(await page.evaluate(async () => (await import('./js/record-fields.js')).controlFields(window.S.items.find(i => i.description === 'SÍTIO CARAÍBAS — DONA MARIA'), {}).map(f => f.label + ': ' + f.value)), ['Necessidade especial: PESSOA ACAMADA, CADEIRANTE']);

  // ── outro grupo: desligado até ligar no ⚙️ Mais ──
  await page.evaluate(() => window.openItemModal('i1', 'a1'));
  await page.waitForSelector('#it-name');
  assert.equal(await page.locator('#it-nec-box').count(), 0);
  await page.evaluate(() => window.closeModal?.());
  await page.evaluate(() => window.openActivity('a1'));
  await page.evaluate(() => window.alternarNecessidadesEspeciais('a1'));
  await page.waitForFunction(() => window.pipaNeeds.groupHasNeeds(window.S.secs.find(s => s.id === 'a1')));
  await page.evaluate(() => window.openItemModal('i1', 'a1'));
  await page.waitForSelector('#it-nec-box');

  assert.deepEqual(errors.filter(e => !/favicon|leaflet|jspdf/i.test(e)), []);
  console.log(`pipa-necessidades ok (${W}px)`);
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
