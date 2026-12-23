// 🗣️ ATENDIMENTOS DA SECRETARIA DA MULHER · tela própria: o grupo ATENDIMENTOS abre os três cards (Psicoterapia,
// Orientação jurídica, Acompanhamento social) e não a lista genérica; "＋ Registrar" já vem com o tipo; a mulher é escolhida
// pela lista buscável; bairro/distrito obrigatório (vem da ficha dela e reaproveita o nome já usado); 📍 por bairro filtra;
// ver, modo clássico, PDF com filtros e contraste. Dados fictícios.
// Uso: python3 -m http.server 8090 e  NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/mulher-atendimentos-tela.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const hoje = (() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
const audit = async (page, sel, nome) => assert.deepEqual(await page.evaluate(s => window.__contrastAudit(document.querySelector(s)), sel), [], 'contraste ' + nome);
const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) e = JSON.parse(e); return e || {}; };
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [{id: 'sec-mu', name: 'SECRETARIA DA MULHER', updated_at: now}],
    atividades: [
      row({id: 'mu-cad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'sec-mu', extra_fields: {modulo: 'atendimentos', mulher_cadastro: 1}}),
      // como no banco: extra_fields do grupo gravado como texto JSON e sem a marca (o nome basta)
      row({id: 'mu-at', name: 'ATENDIMENTOS', demanda_secretaria_id: 'sec-mu', extra_fields: JSON.stringify({modulo: 'atendimentos', assunto: 'FICHAS DE ANAMNESE'})}),
    ],
    items: [
      row({id: 'mw1', atividade_id: 'mu-cad', description: 'FULANA DAS FLORES TESTE', extra_fields: {'Data de nascimento': '1990-05-10', CPF: '111.222.333-44', 'Bairro / localidade': 'CENTRO', mulher_token: 'TOKEN-1'}}),
      row({id: 'mw2', atividade_id: 'mu-cad', description: 'BELTRANA DO EXEMPLO', extra_fields: {'Data de nascimento': '1985-12-01', CPF: '555.666.777-88', mulher_token: 'TOKEN-2'}}),
      row({id: 'a1', atividade_id: 'mu-at', description: 'CICLANA DE TESTE', start_date: '2026-12-10', concluded: 1, observacao: 'Primeira escuta.',
        extra_fields: {_mulher_id: 'mw9', 'Tipo de atendimento': 'Psicoterapia', 'Bairro / localidade': 'RIO DA BARRA'}}),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  const atend = () => page.evaluate(() => window.S.items.filter(i => i.atividade_id === 'mu-at'));
  await page.evaluate(() => window.openActivity('mu-at'));
  await page.waitForSelector('.mat-hero');
  assert.equal(await page.locator('#content .group-cmdbar').count(), 0, 'não mostra a lista genérica de itens');
  assert.match(await txt(page, '.mat-hero'), /Atendimentos/);
  assert.equal(await page.locator('.mat-porta').count(), 3, 'três cards');
  assert.match(await txt(page, '.mat-portas'), /Psicoterapia.*1.*Orientação jurídica.*0.*Acompanhamento social.*0/);
  assert.match(await txt(page, '.mat-card'), /DEZ.*10.*Psicoterapia.*CICLANA DE TESTE.*Primeira escuta.*RIO DA BARRA/i);
  await audit(page, '#content', 'tela de atendimentos');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'nada vaza para o lado');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-tela-${W}.png`, fullPage: true});

  // ＋ Registrar orientação jurídica: tipo já marcado, mulher pela lista, bairro vem da ficha dela
  await page.click('.mat-porta.mat-juridica .mat-porta-novo');
  await page.waitForSelector('.mat-form #ma-busca');
  assert.equal(await page.evaluate(() => document.querySelector('input[name="mat-tipo"]:checked')?.value), 'juridica');
  assert.equal(await page.inputValue('#mat-data'), hoje);
  await page.fill('#ma-busca', '111.222');
  await page.waitForTimeout(80);
  await page.press('#ma-busca', 'Enter');
  await page.waitForSelector('#ma-escolhida:not([hidden])');
  await page.waitForFunction(() => /^centro$/i.test(document.getElementById('mat-bairro').value));
  await page.fill('#mat-obs', 'Orientação sobre medida protetiva.');
  await audit(page, '#modal-ov', 'formulário');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-tela-form-${W}.png`});
  await page.click('#mat-salvar');
  await page.waitForFunction(() => window.S.items.filter(i => i.atividade_id === 'mu-at').length === 2);
  const j = (await atend()).find(i => i.description === 'FULANA DAS FLORES TESTE');
  assert.equal(ef(j)['Tipo de atendimento'], 'Orientação jurídica');
  assert.match(ef(j)['Bairro / localidade'], /^centro$/i);
  assert.equal(ef(j)._mulher_id, 'mw1');
  assert.equal(Number(j.concluded), 1);
  assert.equal(j.start_date, hoje);
  await page.waitForSelector('.mat-card.mat-juridica');

  // bairro é obrigatório; "centro" escrito de outro jeito vira o CENTRO que já existe
  await page.click('.mat-porta.mat-psicoterapia .mat-porta-novo');
  await page.waitForSelector('.mat-form #ma-busca');
  await page.fill('#ma-busca', 'beltrana');
  await page.waitForTimeout(80);
  await page.press('#ma-busca', 'Enter');
  await page.waitForSelector('#ma-escolhida:not([hidden])');
  assert.equal(await page.inputValue('#mat-bairro'), '', 'ficha dela não tem bairro');
  await page.click('#mat-salvar');
  await page.waitForTimeout(300);
  assert.equal((await atend()).length, 2, 'sem bairro não salva');
  await page.fill('#mat-bairro', '  centro ');
  await page.press('#mat-bairro', 'Escape'); // fecha a lista de bairros antes de salvar
  await page.click('#mat-salvar');
  await page.waitForFunction(() => window.S.items.filter(i => i.atividade_id === 'mu-at').length === 3);
  const b = (await atend()).find(i => i.description === 'BELTRANA DO EXEMPLO');
  assert.match(ef(b)['Bairro / localidade'], /^centro$/i, 'mesma grafia do lugar');
  assert.equal(ef(b)['Tipo de atendimento'], 'Psicoterapia');
  assert.match(ef(await page.evaluate(() => window.S.items.find(i => i.id === 'mw2')))['Bairro / localidade'], /^centro$/i, 'ficha sem bairro ganha o bairro');

  // 📍 por bairro e cards como filtro
  await page.waitForSelector('.mat-bairros');
  assert.match(await txt(page, '.mat-bairros'), /centro\s*2.*rio da barra\s*1/i);
  await page.click('.mat-bairros .mat-bairro >> nth=0');
  await page.waitForFunction(() => document.querySelectorAll('.mat-card').length === 2);
  await page.click('.mat-porta.mat-psicoterapia .mat-porta-main');
  await page.waitForFunction(() => document.querySelectorAll('.mat-card').length === 1);
  assert.match(await txt(page, '.mat-card'), /BELTRANA DO EXEMPLO/);
  await audit(page, '#content', 'filtros ligados');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-tela-filtros-${W}.png`, fullPage: true});

  // PDF com os filtros aplicados (o "Relatório de demandas" do site)
  if (process.env.LIBS) {
    await page.evaluate(() => { window.__pdfs = []; window.jspdf.jsPDF.API.save = function (name) { window.__pdfs.push({name, pages: this.getNumberOfPages()}); }; });
    await page.click('.mat-pdf');
    await page.waitForFunction(() => window.__pdfs.length === 1, null, {timeout: 15000});
    assert.match((await page.evaluate(() => window.__pdfs))[0].name, /ATENDIMENTOS/);
  }
  await page.click('.mat-pulso button');
  await page.waitForFunction(() => document.querySelectorAll('.mat-card').length === 3);

  // ver um atendimento
  await page.click('.mat-card.mat-juridica .mat-card-main');
  await page.waitForSelector('.mat-ver');
  assert.match(await txt(page, '.mat-ver'), /Orientação jurídica.*FULANA DAS FLORES TESTE.*centro.*medida protetiva/i);
  await audit(page, '#modal-ov', 'ver atendimento');
  await page.evaluate(() => window.closeModal());

  // modo clássico uma vez; ao abrir de novo, volta a tela própria
  await page.evaluate(() => window.maClassico('mu-at'));
  await page.waitForSelector('#content .group-cmdbar');
  await page.evaluate(() => window.openActivity('mu-at'));
  await page.waitForSelector('.mat-hero');
  // o PEPE do site abre já no card pedido
  assert.equal(await page.evaluate(() => window.maAbrir({tipo: 'juridica'})), true);
  await page.waitForSelector('.mat-porta.mat-juridica.on');
  assert.equal(await page.locator('.mat-card').count(), 1);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`mulher-atendimentos-tela (${W}): ok`);
})().catch(e => { console.error(e); process.exit(1); });
