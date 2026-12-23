// Controle de Contas › "📊 Relatório completo": resumo no topo (secretaria, tipo, mês a mês, a pagar, maiores gastos) e o
// detalhe SECRETARIA › PRÉDIO › tipo × 12 meses; abre no ano atual; filtros; nada sai da tela no celular; PDF com o timbre.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/contas-completo.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os');
const {execFileSync} = require('child_process');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 1366);
const ANO = new Date().getFullYear(), ANT = ANO - 1;
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const conta = (id, local, mes, ano, tipo, valor, pago, venc) => row({id, atividade_id: 'ccx', nome: tipo, valor, extra_fields: {subitem_id: local, item_id: 'x', tipo, mes_ano: `${mes}/${ano}`, pago, data_vencimento: venc}});

(async () => {
  const browser = await chromium.launch();
  const seed = {
    atividades: [row({id: 'ccx', name: 'CONTROLE DE CONTAS', controle_contas: 1, extra_fields: {}}),
      row({id: '221b896f-9012-4c97-80b9-0bd5cd294c86', name: 'EQUIPAMENTOS DA EDUCAÇÃO', extra_fields: {modulo: 'cadastros'}})],
    items: [row({id: 'cat-esc', atividade_id: 'ccx', description: 'ESCOLAS'}), row({id: 'cat-sec', atividade_id: 'ccx', description: 'SECRETARIAS', order_num: 1}),
      row({id: 'cad1', atividade_id: '221b896f-9012-4c97-80b9-0bd5cd294c86', description: 'ESCOLA MUNICIPAL PRESIDENTE VARGAS COM UM NOME BEM COMPRIDO', extra_fields: {contas_local_id: 'l1', 'Unidade Vinculada': 'EDUCAÇÃO', 'Conta Contrato': '22143'}})],
    subitems: [
      row({id: 'l1', item_id: 'cat-esc', atividade_id: 'ccx', parent_type: 'item', description: 'ESCOLA VARGAS', extra_fields: {cadastro_id: 'cad1', 'Número Do Relógio Da Neoenergia': 'A20N169698'}}),
      row({id: 'l2', item_id: 'cat-sec', atividade_id: 'ccx', parent_type: 'item', description: 'USF HENRIQUE DIAS', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}),
      row({id: 'l3', item_id: 'cat-sec', atividade_id: 'ccx', parent_type: 'item', description: 'PRAÇA SEM CONTA', extra_fields: {'Unidade Vinculada': 'INFRAESTRUTURA'}}),
      row({id: 'l4', item_id: 'cat-sec', atividade_id: 'ccx', parent_type: 'item', description: 'USF MÁRIO MELO', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}),
    ],
    contas: [
      conta('k1', 'l1', '01', ANO, 'Luz', 1234567.89, true, `${ANO}-01-20`), conta('k2', 'l1', '02', ANO, 'Luz', 549.38, false, `${ANT}-12-01`),
      conta('k3', 'l1', '03', ANO, 'Água', 80, true, `${ANO}-03-20`), conta('k4', 'l2', '12', ANO, 'Internet', 79.9, false, `${ANO + 1}-01-10`),
      conta('k5', 'l2', '05', ANT, 'Água', 999, true, `${ANT}-05-20`),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed, tz: 'America/Recife'});
  page.setDefaultTimeout(9000);
  // porta na tela simples (topo) leva ao relatório completo
  await page.evaluate(() => window.abrirControleContas('ccx'));
  await page.waitForSelector('.cs-rel-completo');
  await page.click('.cs-rel-completo');
  await page.waitForSelector('.cmp .cmp-det');
  const txt = await page.textContent('.cmp');
  assert.match(txt, new RegExp(`Relatório completo · Ano ${ANO}`), 'abre no ano atual');
  assert.match(txt, /Filtros aplicados:\s*Ano:\s*\d{4} · Secretaria:\s*Todas · Local:\s*Todos · Tipo de conta:\s*Todos · Situação:\s*Pagas e a pagar/);
  for (const piece of ['Resumo por tipo de conta', 'Por secretaria', 'Tipos de conta', 'Mês a mês', 'A pagar e vencidas', 'Detalhe: secretaria › prédio › tipo de conta', 'TOTAL GERAL', 'EDUCAÇÃO', 'SAÚDE', 'R$ 1.234.567,89', 'PRAÇA SEM CONTA'])
    assert.ok(txt.includes(piece), 'faltou na tela: ' + piece);
  assert.ok(!txt.includes('999,00'), 'conta do ano anterior fica de fora');
  assert.deepEqual(await page.$$eval('.cmp-det-nome b', b => b.map(x => x.textContent)), ['EDUCAÇÃO', 'SAÚDE']);
  // nada sai da tela no celular: a página não rola de lado (as tabelas largas rolam dentro da própria caixa)
  const largura = await page.evaluate(() => ({doc: document.documentElement.scrollWidth, vw: innerWidth}));
  assert.ok(largura.doc <= largura.vw + 1, `a página rolou de lado: ${largura.doc} > ${largura.vw}`);
  // toque na secretaria do resumo abre o detalhe dela
  await page.locator('.cmp-click', {hasText: 'EDUCAÇÃO'}).click();
  await page.waitForFunction(() => document.getElementById('cmp-sec-1')?.open);
  const mat = await page.locator('#cmp-sec-1 .cmp-mat').textContent();
  assert.match(mat, /ESCOLA MUNICIPAL PRESIDENTE VARGAS COM UM NOME BEM COMPRIDO/);
  assert.match(mat, /CC 22143/); assert.match(mat, /Relógio A20N169698/);
  assert.equal(await page.locator('#cmp-sec-1 td.is-vencida').count(), 1, 'fevereiro vencido em vermelho');
  // nome do prédio nunca espremido
  const nomeW = await page.$eval('#cmp-sec-1 th.cmp-predio b', b => b.getBoundingClientRect().width);
  assert.ok(nomeW >= 150, 'nome do prédio espremido: ' + nomeW);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.cmp'))), []);
  await page.screenshot({path: os.tmpdir() + `/cmp-${W}.png`, fullPage: true});
  // filtros do topo (iguais em todas as abas): ano anterior, situação, mês, secretaria e grupo de unidades
  assert.equal(await page.inputValue('#cc-filtro-ano'), String(ANO), 'ano atual por padrão');
  assert.ok(await page.isVisible('.ccn-pdf-top'), 'PDF no topo');
  await page.selectOption('#cc-filtro-ano', String(ANT));
  await page.waitForFunction(a => document.querySelector('.cmp')?.textContent.includes(`Relatório completo · Ano ${a}`), ANT);
  assert.ok((await page.textContent('.cmp')).includes('999,00'));
  await page.selectOption('#cc-filtro-ano', String(ANO));
  await page.waitForFunction(a => document.querySelector('.cmp')?.textContent.includes(`Relatório completo · Ano ${a}`), ANO);
  await page.selectOption('#cc-filtro-pago', 'vencida');
  await page.waitForFunction(() => /Situação:\s*Só as vencidas/.test(document.querySelector('.cmp-aplicados')?.textContent || ''));
  assert.equal(await page.locator('.cmp-det').count(), 1);
  await page.selectOption('#cc-filtro-pago', '');
  await page.selectOption('#cc-filtro-mes', '1');
  await page.waitForFunction(() => /Mês:\s*Janeiro/.test(document.querySelector('.cmp-aplicados')?.textContent || ''));
  assert.ok(!(await page.textContent('.cmp')).includes('549,38'), 'fevereiro fica de fora com o mês de janeiro');
  await page.selectOption('#cc-filtro-mes', '');
  // grupo de unidades: escolher "USF" mostra todas as USF, cada uma separada com seus tipos de conta
  const grupos = await page.$$eval('#cc-filtro-local optgroup:first-child option', o => o.map(x => x.value + '|' + x.textContent));
  assert.ok(grupos.some(g => g.startsWith('f:USF|')), 'grupo das USF no filtro: ' + grupos.join(' ; '));
  await page.selectOption('#cc-filtro-local', 'f:USF');
  await page.waitForFunction(() => /Local:\s*USF \(todas as 2 unidades\)/.test(document.querySelector('.cmp-aplicados')?.textContent || ''));
  const usf = await page.textContent('.cmp');
  assert.match(usf, /USF: as 2 unidades, cada uma separada/);
  assert.ok(usf.includes('USF HENRIQUE DIAS') && usf.includes('USF MÁRIO MELO') && usf.includes('Internet'), 'cada USF com seus tipos');
  assert.ok(!usf.includes('PRESIDENTE VARGAS'), 'só as USF');
  await page.click('.ccn-clear');
  await page.waitForFunction(() => /Local:\s*Todos/.test(document.querySelector('.cmp-aplicados')?.textContent || ''));
  // PDF (o mais importante): timbre, filtros, resumo e detalhe
  if (process.env.LIBS) {
    await page.waitForSelector('.cmp-pdf');
    await page.evaluate(() => { window.__pdf = null; window.jspdf.jsPDF.API.save = function (name) { window.__pdf = {name, b64: this.output('datauristring').split(',')[1]}; }; });
    await page.click('.cmp-pdf');
    await page.waitForFunction(() => window.__pdf, null, {timeout: 20000});
    const {b64, name} = await page.evaluate(() => window.__pdf);
    const file = os.tmpdir() + '/cmp-' + W + '.pdf'; fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    const text = execFileSync('pdftotext', ['-layout', file, '-']).toString();
    assert.equal(name, `RELATORIO-COMPLETO-DE-CONTAS-${ANO}.pdf`);
    for (const piece of ['PREFEITURA MUNICIPAL DE SERTÂNIA', `RELATÓRIO COMPLETO DE CONTAS · ANO ${ANO}`, 'Filtros aplicados: Ano:', 'Resumo por tipo de conta', 'Tipos de conta', 'Por secretaria', 'Mês a mês', 'A pagar e vencidas', 'Vencida há',
      'Detalhe: secretaria', `SECRETARIA: EDUCAÇÃO · ANO ${ANO}`, 'CC 22143', '1.234.567,89', 'TOTAL GERAL', 'PRAÇA SEM CONTA', 'Página 1 de'])
      assert.ok(text.includes(piece), 'faltou no PDF: ' + piece);
  }
  assert.deepEqual(errors.filter(e => !/favicon|net::/.test(e)), []);
  console.log(`ok - relatório completo de contas + PDF (${W}px)`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
