// Controle de Contas › 🗃️ Fichas dos locais: abre pela tela simples, filtra, gera o PDF e o Pepe responde.
// Uso: python3 -m http.server 8090 e NODE_PATH=... LIBS=/caminho/node_modules/ W=390 node tests/fichas-locais.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 1366), now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
(async () => {
  const browser = await chromium.launch();
  const seed = {
    atividades: [row({id: 'ccx', name: 'CONTROLE DE CONTAS', controle_contas: 1}), row({id: 'cad-predios-locais-publicos', name: 'PRÉDIOS E LOCAIS PÚBLICOS', extra_fields: {modulo: 'cadastros'}})],
    items: [row({id: 'c1', atividade_id: 'ccx', description: 'SECRETARIAS'}), row({id: 'k1', atividade_id: 'cad-predios-locais-publicos', description: 'MERCADO PÚBLICO MUNICIPAL', extra_fields: {contas_local_id: 'l1', 'Campo novo': 'veio do cadastro'}})],
    subitems: [row({id: 'l1', item_id: 'c1', atividade_id: 'ccx', parent_type: 'item', description: 'MERCADO', extra_fields: {cadastro_id: 'k1', 'Unidade Vinculada': 'AGRICULTURA', 'Número Do Relógio Da Neoenergia': '3192184761', 'Hidrômetro': 'A24L685850'}}),
      row({id: 'l2', item_id: 'c1', atividade_id: 'ccx', parent_type: 'item', description: 'SAMU', extra_fields: {'Unidade Vinculada': 'SAÚDE'}})],
    contas: [row({id: 'k', atividade_id: 'ccx', valor: 10, extra_fields: {subitem_id: 'l1', item_id: 'c1', tipo: 'Luz', mes_ano: '12/2026', pago: true}})],
  };
  const {page, errors: erros} = await boot(browser, {width: W, seed});
  await page.evaluate(() => window.openActivity('ccx'));
  await page.click('.cs-porta[data-cs="fichas"]');
  await page.waitForSelector('.ccfi-card');
  assert.equal(await page.locator('.ccfi-card').count(), 2);
  const mercado = await page.locator('.ccfi-card', {hasText: 'MERCADO PÚBLICO MUNICIPAL'}).textContent();
  assert.match(mercado, /3192184761[\s\S]*A24L685850[\s\S]*veio do cadastro/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nada passa da largura da tela');
  if (process.env.SHOT) await page.screenshot({path: process.env.SHOT, fullPage: true});
  await page.locator('.ccfi select').first().selectOption('sem-celpe');
  assert.equal(await page.locator('.ccfi-card').count(), 1);
  assert.match(await page.locator('.ccfi-card').textContent(), /SAMU[\s\S]*não informado/);
  await page.locator('.ccfi select').first().selectOption('');
  const pdf = await page.evaluate(async () => { const c = await window.ajudaRelatorio.capturarCom(() => window.ccFichasPdf('ccx')); return c && {name: c.name, size: c.blob.size}; });
  assert.match(pdf.name, /^FICHAS-DOS-LOCAIS-\d\d-\d\d-\d{4}\.pdf$/); assert.ok(pdf.size > 4000);
  const r = await page.evaluate(() => ({um: window.ajudaRelatorio.responder('qual o relógio do mercado público').html, pdf: !!window.ajudaRelatorio.responder('PDF das fichas dos locais').after, contas: window.ajudaRelatorio.entender('relatório das contas de luz').contas}));
  const todas = await page.evaluate(() => window.ajudaRelatorio.responder('eu quero todas as informações cadastradas do mercado público')?.html || '');
  assert.match(todas, /3192184761[\s\S]*A24L685850[\s\S]*veio do cadastro/);
  // conversa de verdade com o Pepe, com saudação no começo e erro de digitação
  const papo = await page.evaluate(() => window.ajudaRelatorio.responder('Bom dia Pepe me dê aí todas as informações do mercdo público')?.html || '');
  assert.match(papo, /3192184761[\s\S]*Contas · 1 conta/);
  // na conversa do robô, com saudação e rodeio: não responde só "bom dia"
  const conversa = await page.evaluate(async () => { const a = window.ajudaRobo; a.abrir?.() ?? a.open?.(); await new Promise(r => setTimeout(r, 500)); const i = document.querySelector('.ajr-ask input, .ajr-ask textarea'); if (!i) return 'sem caixa'; i.value = 'Bom dia Pepe, tem como você me dar aí todas as informações do mercado público?'; i.dispatchEvent(new Event('input', {bubbles: true})); i.closest('form').requestSubmit(); await new Promise(r => setTimeout(r, 1500)); return document.querySelector('.ajr-chat')?.textContent || ''; });
  assert.match(conversa, /3192184761/, conversa.slice(-400));
  assert.match(r.um, /3192184761/); assert.ok(r.pdf); assert.ok(r.contas, 'contas seguem como antes');
  assert.deepEqual(erros, []);
  await browser.close(); console.log('fichas-locais navegador ok', W);
})().catch(e => { console.error(e); process.exit(1); });
