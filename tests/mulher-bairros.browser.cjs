// 📍 BAIRRO OU DISTRITO + CUIDADO POR BAIRRO (Secretaria da Mulher, 23/12/2026): campo com lista e busca obrigatório na janela
// de lançamento de qualquer grupo da Mulher (grafia padronizada, herda o bairro do item de cima), cartão na Casa Lilás,
// página com constelação, ranking, filtros, lista do bairro, "Completar bairros", PDF com filtros e contraste. Dados fictícios.
// Uso: python3 -m http.server 8090 e  NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/mulher-bairros.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString(), hoje = now.slice(0, 10);
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
const audit = async (page, sel, nome) => assert.deepEqual(await page.evaluate(s => window.__contrastAudit(document.querySelector(s)), sel), [], 'contraste ' + nome);
const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) e = JSON.parse(e); return e || {}; };
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [row({id: 'smu', name: 'SECRETARIA DA MULHER'})],
    atividades: [
      row({id: 'cad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'smu', extra_fields: {modulo: 'atendimentos', mulher_cadastro: 1}}),
      row({id: 'pal', name: 'PALESTRAS E RODAS DE CONVERSA', demanda_secretaria_id: 'smu', extra_fields: JSON.stringify({modulo: 'atendimentos', items_view_mode: 'list'})}),
    ],
    items: [
      row({id: 'w1', atividade_id: 'cad', description: 'PESSOA FICTÍCIA UM', extra_fields: {'Bairro / localidade': 'Centro'}}),
      row({id: 'w2', atividade_id: 'cad', description: 'PESSOA FICTÍCIA DOIS', extra_fields: {'Bairro / localidade': 'Distrito de Henrique Dias, Centro'}}),
      row({id: 'w3', atividade_id: 'cad', description: 'PESSOA FICTÍCIA TRÊS', extra_fields: {Endereço: 'Rua do Comércio, s/n, Povoado Moderna'}}),
      row({id: 'p1', atividade_id: 'pal', description: 'RODA DE CONVERSA TESTE', extra_fields: {'Bairro / localidade': 'cohab'}}),
    ],
    subitems: [
      row({id: 'o1', atividade_id: 'cad', item_id: 'w2', parent_id: 'w2', parent_type: 'item', description: 'Acolhimento', extra_fields: {Data: hoje}}),
      row({id: 'o2', atividade_id: 'cad', item_id: 'w1', parent_id: 'w1', parent_type: 'item', description: 'Atendimento', extra_fields: {Data: hoje}}),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);

  // 1) janela genérica de lançamento (grupo PALESTRAS): o campo vem no topo e é obrigatório
  await page.evaluate(() => window.openItemModal(null, 'pal', false, null));
  await page.waitForSelector('#it-bairro');
  await page.fill('#it-name', 'OFICINA DE TESTE');
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.S.items.some(i => i.description === 'OFICINA DE TESTE')), false, 'sem bairro não salva');
  assert.equal(await page.getAttribute('#it-bairro', 'aria-invalid'), 'true');
  // lista com busca: digitar "henri" mostra Henrique Dias no grupo dos distritos
  await page.click('#it-bairro');
  await page.fill('#it-bairro', 'henri');
  await page.waitForSelector('.mb-pop:not([hidden]) li[data-i]');
  assert.match(await txt(page, '.mb-pop'), /Distritos.*Henrique Dias/);
  await audit(page, '.mb-pop', 'lista de bairros');
  await page.click('.mb-pop li[data-i]:has-text("Henrique Dias")');
  assert.equal(await page.inputValue('#it-bairro'), 'Henrique Dias');
  await audit(page, '#modal-ov', 'janela com o bairro');
  await page.screenshot({path: os.tmpdir() + `/mulher-bairros-campo-${W}.png`});
  await page.click('#modal-ov .modal-actions .btn-save');
  await page.waitForFunction(() => window.S.items.some(i => i.description === 'OFICINA DE TESTE'));
  const of = await page.evaluate(() => window.S.items.find(i => i.description === 'OFICINA DE TESTE'));
  assert.equal(ef(of)['Bairro / localidade'], 'Henrique Dias');
  // grafia padronizada ao sair do campo
  await page.evaluate(() => window.openItemModal(null, 'pal', false, null));
  await page.waitForSelector('#it-bairro');
  await page.fill('#it-bairro', 'vila do ferro velho'); await page.locator('#it-name').focus(); await page.waitForTimeout(250);
  assert.equal(await page.inputValue('#it-bairro'), 'Vila Ferro Velho');
  await page.evaluate(() => window.closeModal());
  // subitem herda o bairro do item de cima
  await page.evaluate(() => window.openItemModal(null, 'pal', true, 'p1'));
  await page.waitForSelector('#it-bairro');
  assert.equal(await page.inputValue('#it-bairro'), 'Vila da COHAB');
  await page.evaluate(() => window.closeModal());

  // 2) Casa Lilás: cartão do cuidado por bairro
  await page.evaluate(() => window.renderMulherHome('smu'));
  await page.waitForSelector('.mb-card');
  assert.match(await txt(page, '.mb-card'), /Cuidado por bairro.*Henrique Dias.*3.*Centro.*2/);
  assert.match(await txt(page, '.mb-card'), /1 sem bairro/);

  // 3) página: frase, filtros aplicados, constelação, ranking, contraste
  await page.click('.mb-card .mb-btn.is-main');
  await page.waitForSelector('.mb-hero');
  assert.match(await txt(page, '.mb-hero'), /Cuidado por bairro.*7 lançamentos em 3 lugares · Henrique Dias concentra 3/);
  assert.match(await txt(page, '.mb-filtros-ap'), /Filtros aplicados: Período: Todas as datas · Região: todas · Tipo de lançamento: todos/);
  assert.equal(await page.locator('.mb-bolha').count(), 3);
  assert.match(await txt(page, '.mb-rk'), /Henrique Dias.*distrito.*3.*Centro.*2.*Vila da COHAB.*1/);
  await audit(page, '#content', 'página do cuidado por bairro');
  const largura = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  assert.ok(largura, 'nada sai da tela no celular');
  await page.screenshot({path: os.tmpdir() + `/mulher-bairros-pagina-${W}.png`, fullPage: true});
  // filtro por região e por tipo
  await page.click('.mb-chips button:has-text("Distritos")');
  assert.match(await txt(page, '.mb-filtros-ap'), /Região: Distritos/);
  assert.equal(await page.locator('.mb-bolha').count(), 1);
  await page.click('.mb-chips button:has-text("Todas as regiões")');
  await page.click('.mb-chips button:has-text("Ocorrências")');
  assert.match(await txt(page, '.mb-hero'), /2 lançamentos/);
  await page.click('.mb-chips button:has-text("Todos os tipos")');
  // tocar num lugar abre a lista dele
  await page.click('.mb-rk button:has-text("Henrique Dias")');
  await page.waitForSelector('#mb-sel');
  assert.match(await txt(page, '#mb-sel'), /Henrique Dias.*3 lançamentos.*Acolhimento.*bairro da ficha/);
  // PDF com os filtros aplicados
  if (await page.evaluate(() => !!window.jspdf?.jsPDF)) {
    await page.evaluate(() => { window.__pdfs = []; window.jspdf.jsPDF.API.save = function (name) { window.__pdfs.push({name, pages: this.getNumberOfPages()}); }; });
    await page.click('#mb-sel .mb-btn:has-text("PDF")');
    await page.waitForFunction(() => window.__pdfs.length === 1);
    assert.match((await page.evaluate(() => window.__pdfs))[0].name, /^MULHER-BAIRRO-HENRIQUE-DIAS-/);
  }
  // 4) completar bairros: sugestão pelo endereço e salvar
  await page.click('.mb-sel .mb-btn:has-text("Fechar")');
  await page.waitForSelector('#mb-completar');
  assert.match(await txt(page, '#mb-completar'), /Completar bairros.*1 lançamento sem bairro.*PESSOA FICTÍCIA TRÊS/);
  await page.click('#mb-completar .mb-sug');
  assert.equal(await page.inputValue('#mbc-w3'), 'Moderna');
  await audit(page, '#mb-completar', 'completar bairros');
  await page.click('#mb-completar .mb-cp-ok');
  await page.waitForFunction(() => { const i = window.S.items.find(x => x.id === 'w3'); let e = i?.extra_fields; if (typeof e === 'string') e = JSON.parse(e); return e?.['Bairro / localidade'] === 'Moderna'; });
  await page.waitForFunction(() => !document.getElementById('mb-completar'));
  assert.match(await txt(page, '.mb-hero'), /Todos os lançamentos têm bairro/);

  // 5) Pepe do site: "mulheres do bairro Centro"
  const p = await page.evaluate(() => window.mbPepeLer('mulheres do bairro Centro em pdf'));
  assert.deepEqual(p, {bairro: 'Centro', pdf: true, completar: false});
  const d = await page.evaluate(() => { const r = window.mbPepeDados({bairro: 'Centro'}); return {n: r.lista.length, f: r.filtros}; });
  assert.equal(d.n, 2); assert.match(d.f.join(' · '), /Bairro: Centro/);

  assert.deepEqual(errors, [], 'sem erros na página');
  await browser.close();
  console.log(`mulher-bairros (${W}px): ok`);
})().catch(e => { console.error(e); process.exit(1); });
