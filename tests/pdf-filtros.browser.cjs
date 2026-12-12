// Janela "Relatório em PDF": tema claro, filtros de período e "só onde", total ao vivo,
// a linha "Filtro:" no PDF e o relatório agrupado por campo (resumo + Página X de Y).
// Uso: python3 -m http.server 8090 (na raiz) e NODE_PATH=$(npm root -g) W=390 node tests/pdf-filtros.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), {execFileSync} = require('child_process');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const item = (id, name, day, loc, extra = {}) => ({id, atividade_id: 'pipa', description: name, order_num: Number(id.slice(1)), concluded: 0, status: 'pendente', start_date: day, responsaveis: 'JOÃO', extra_fields: {Localidade: loc}, created_at: now, updated_at: now, ...extra});
const sub = (id, itemId, name, day, extra = {}) => ({id, item_id: itemId, parent_type: 'item', parent_id: itemId, description: name, order_num: Number(id.slice(1)), concluded: 0, status: 'pendente', start_date: day, extra_fields: {}, created_at: now, updated_at: now, ...extra});
const seed = {
  atividades: [{id: 'pipa', name: 'CARRO PIPA', order_num: 1, icon: '🚚', extra_fields: {}, created_at: now, updated_at: now}],
  field_templates: [{id: 'f1', atividade_id: 'pipa', scope: 'item', field_name: 'Localidade', field_type: 'text', order_num: 0}],
  items: [
    item('p1', 'CISTERNA DA ESCOLA', '2026-11-05', 'SEDE'),
    item('p2', 'SÍTIO BOA VISTA', '2026-11-18', 'Rio da Barra'),
    item('p3', 'POSTO DE SAÚDE', '2026-10-02', 'SEDE', {concluded: 1, status: 'concluido', conclusion_date: '2026-10-10'}),
    item('p4', 'CRECHE MUNICIPAL', '2026-09-12', 'Algodões'),
  ],
  subitems: [sub('s1', 'p4', 'ENTREGA 10 MIL LITROS', '2026-11-09')],
};

async function capturePdf(page, run) {
  await page.evaluate(() => { window.__pdf = null; window.jspdf.jsPDF.API.save = function (name) { window.__pdf = {name, b64: this.output('datauristring').split(',')[1]}; }; });
  await run();
  await page.waitForFunction(() => window.__pdf, null, {timeout: 20000});
  const {name, b64} = await page.evaluate(() => window.__pdf);
  const file = os.tmpdir() + '/filtros-' + Date.now() + '.pdf';
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return {name, text: execFileSync('pdftotext', ['-layout', file, '-']).toString()};
}
const setDates = (page, de, ate) => page.evaluate(([de, ate]) => {
  for (const [sel, v] of [['.pdf-filt-de', de], ['.pdf-filt-ate', ate]]) {
    const el = document.querySelector('#popt-pick ' + sel + ':not(.dbr-text)'); el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true}));
  }
}, [de, ate]);

(async () => {
  const browser = await chromium.launch();
  const {page, errors} = await boot(browser, {seed});
  await page.waitForFunction(() => window.jspdf?.jsPDF?.API?.autoTable && window.gerarPdfRelatorio && window.pdfPicker, null, {timeout: 15000});
  await page.evaluate(() => localStorage.clear());

  // Janela clara, com o nome do grupo e o total ao vivo.
  await page.evaluate(() => window.abrirPdfOpts('pipa'));
  await page.waitForSelector('#popt-pick .pdf-filt-chips');
  assert.match(await page.textContent('#popt-title'), /CARRO PIPA/);
  assert.match(await page.textContent('#popt-pick .pdf-pick-total'), /Vão entrar 4 lançamentos e 1 subitem/);
  assert.match(await page.textContent('#popt-sum'), /4 lançamentos e 1 subitem no PDF/);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#pdf-opts-overlay .popt-card'))), [], 'janela legível');
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('#pdf-opts-overlay .popt-card')).backgroundColor);
  assert.equal(bg, 'rgb(255, 255, 255)', 'fundo claro');
  await page.screenshot({path: os.tmpdir() + `/pdf-filtros-${W}.png`});

  // Período: novembro (pela data do lançamento). O item de setembro entra por causa da entrega de novembro.
  await page.check('#popt-pick .pdf-filt-chips input[value="datas"]');
  assert.equal(await page.isVisible('#popt-pick .pdf-filt-datas'), true);
  await setDates(page, '2026-11-01', '2026-11-30');
  assert.match(await page.textContent('#popt-pick .pdf-pick-total'), /Vão entrar 3 lançamentos e 1 subitem/);
  assert.match(await page.textContent('#popt-pick .pdf-pick-scope'), /Todos\s*3.*Só em andamento\s*3.*Só concluídos\s*0/s, 'situação conta só o que está no período');
  let pdf = await capturePdf(page, () => page.evaluate(() => window.confirmarGerarPdf()));
  assert.match(pdf.text, /Filtro:\s*Período: novembro de 2026 \(pela data/, "mês inteiro vira o nome do mês");
  assert.match(pdf.text, /CISTERNA DA ESCOLA/); assert.match(pdf.text, /CRECHE MUNICIPAL/);
  assert.doesNotMatch(pdf.text, /POSTO DE SAÚDE/);
  assert.match(pdf.name, /NOV-2026/, 'período no nome do arquivo');

  // Lembra o período; "Só onde Localidade = SEDE" junto com o período.
  await page.evaluate(() => window.abrirPdfOpts('pipa'));
  await page.waitForSelector('#popt-pick .pdf-filt-campo');
  assert.equal(await page.isChecked('#popt-pick .pdf-filt-chips input[value="datas"]'), true, 'lembra a última escolha');
  await page.selectOption('#popt-pick .pdf-filt-campo', 'ef:Localidade');
  assert.match(await page.textContent('#popt-pick .pdf-filt-valor'), /SEDE \(2\)/);
  await page.selectOption('#popt-pick .pdf-filt-valor', 'SEDE');
  assert.match(await page.textContent('#popt-pick .pdf-pick-total'), /Vão entrar 1 lançamento(?!s)/);
  pdf = await capturePdf(page, () => page.evaluate(() => window.confirmarGerarPdf()));
  assert.match(pdf.text, /Localidade: SEDE/);
  assert.match(pdf.text, /CISTERNA DA ESCOLA/); assert.doesNotMatch(pdf.text, /SÍTIO BOA VISTA/);

  // Nada entra: avisa e não gera.
  await page.evaluate(() => window.abrirPdfOpts('pipa'));
  await page.waitForSelector('#popt-pick .pdf-filt-campo');
  await setDates(page, '2025-01-01', '2025-01-31');
  assert.match(await page.textContent('#popt-pick .pdf-pick-total'), /Nenhum lançamento entra/);
  await page.evaluate(() => { window.__gerou = false; const g = window.gerarPdf; window.gerarPdf = (...a) => { window.__gerou = true; return g(...a); }; window.confirmarGerarPdf(); });
  assert.equal(await page.evaluate(() => window.__gerou), false, 'não gera PDF vazio');
  assert.equal(await page.isVisible('#pdf-opts-overlay'), true, 'a janela continua aberta');

  // Relatório agrupado por campo: resumo primeiro, página X de Y, respeita o filtro.
  await page.check('#popt-pick .pdf-filt-chips input[value="tudo"]');
  await page.check('#pdf-opts-overlay input[name="popt-type"][value="agrupado"]');
  assert.equal(await page.isVisible('#popt-field'), true);
  assert.equal(await page.isVisible('#popt-layout'), false, 'esconde o que não vale para o agrupado');
  assert.match(await page.textContent('#popt-go'), /agrupado/);
  await page.selectOption('#popt-field', 'Localidade');
  pdf = await capturePdf(page, () => page.evaluate(() => window.confirmarGerar()));
  assert.match(pdf.text, /4 lançamentos em 3 valores de Localidade/);
  assert.match(pdf.text, /Resumo por Localidade/);
  assert.match(pdf.text, /SEDE\s+2\s+50%/);
  assert.match(pdf.text, /Página 1 de \d/);
  assert.match(pdf.name, /POR-LOCALIDADE/);
  const resumo = pdf.text.indexOf('Resumo por Localidade'), detalhe = pdf.text.indexOf('CISTERNA DA ESCOLA');
  assert.ok(resumo >= 0 && resumo < detalhe, 'resumo antes do detalhe');

  // Agrupado por situação, só concluídos.
  await page.evaluate(() => window.abrirPdfOpts('pipa'));
  await page.waitForSelector('#popt-field');
  assert.equal(await page.isChecked('#pdf-opts-overlay input[name="popt-type"][value="agrupado"]'), true, 'lembra o tipo');
  await page.check('#popt-pick input[value="concluidos"]');
  await page.selectOption('#popt-field', '__situacao');
  pdf = await capturePdf(page, () => page.evaluate(() => window.confirmarGerar()));
  assert.match(pdf.text, /1 lançamento em 1 valor de Situação/);
  assert.match(pdf.text, /POSTO DE SAÚDE/); assert.doesNotMatch(pdf.text, /CISTERNA DA ESCOLA/);
  assert.match(pdf.text, /Só concluídos/);

  await browser.close();
  assert.deepEqual(errors, [], 'erros de JavaScript: ' + errors.join(' | '));
  console.log(`pdf-filtros (${W}px): ok`);
})().catch(e => { console.error(e); process.exit(1); });
