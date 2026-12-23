// 🌺 AÇÕES E EVENTOS da Secretaria da Mulher de Pernambuco: o grupo abre a agenda (e não a tela genérica de itens e subitens):
// destaque do próximo evento com contagem regressiva, linha do tempo por mês com os "ingressos", abas, 📍 por bairro, busca,
// formulário (título e bairro obrigatórios, parceiros sugeridos), 🚐 adicionar o veículo (viagem no diário de bordo, ligada ao
// evento), .ics, modo clássico, PDF com filtros e contraste. Dados fictícios.
// Uso: python3 -m http.server 8090 e  NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/acoes-mulher.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
const audit = async (page, sel, nome) => assert.deepEqual(await page.evaluate(s => window.__contrastAudit(document.querySelector(s)), sel), [], 'contraste ' + nome);
const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) e = JSON.parse(e); return e || {}; };
const dia = n => { const d = new Date(Date.now() - 3 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [row({id: 'smu', name: 'SECRETARIA DA MULHER'})],
    atividades: [
      // como no banco: extra_fields do grupo gravado como texto JSON e sem a marca (o nome basta)
      row({id: 'ae', name: 'SECRETARIA DA MULHER DE PERNAMBUCO - AÇÕES E EVENTOS', demanda_secretaria_id: 'smu', extra_fields: JSON.stringify({modulo: 'atendimentos', items_view_mode: 'list'})}),
      row({id: 'vm', name: 'VEÍCULO SECMULHER', demanda_secretaria_id: 'smu', extra_fields: JSON.stringify({modulo: 'atendimentos'})}),
    ],
    items: [
      row({id: 'e1', atividade_id: 'ae', description: 'ENTREGA DE TESTE NA CAPITAL', observacao: 'Convite de teste anexado.', order_num: 2,
        extra_fields: {Data: dia(5), Hora: '16:00', Local: 'Palácio de Teste, Recife/PE', 'Bairro / localidade': 'Recife', Finalidade: 'Solenidade de teste', 'Público-alvo': 'Gestoras municipais', Parceiros: 'Governo de Teste / Secretaria de Teste'}}),
      row({id: 'e2', atividade_id: 'ae', description: 'FORMAÇÃO DE TESTE', observacao: 'Formação para as forças de teste', order_num: 1, extra_fields: JSON.stringify({Finalidade: 'Formação para as forças de teste'})}),
      row({id: 'e3', atividade_id: 'ae', description: 'RODA DE CONVERSA ANTIGA', order_num: 3, extra_fields: {Data: dia(-20), Hora: '09:30', Local: 'Praça de Teste', Bairro: 'Centro', Parceiros: 'CRAS de Teste'}}),
      row({id: 'iv', atividade_id: 'vm', description: 'VIAGENS', order_num: 1005}),
    ],
    subitems: [],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => window.openActivity('ae'));
  await page.waitForSelector('.ae-hero');
  assert.equal(await page.locator('#content .group-cmdbar').count(), 0, 'não mostra a tela genérica de itens/subitens');
  assert.match(await txt(page, '.ae-hero'), /Ações e eventos.*3 ações e eventos: 1 próximo, 1 sem data definida e 1 já aconteceu\. O próximo é ENTREGA DE TESTE NA CAPITAL, em 5 dias/);
  assert.match(await txt(page, '.ae-prox'), /faltam\s*5\s*dias.*ENTREGA DE TESTE NA CAPITAL.*às 16h.*Palácio de Teste.*Ver no mapa.*Adicionar o veículo/);
  assert.match(await txt(page, '.ae-tabs'), /Próximos 2.*Já aconteceram 1.*Todos 3/);
  assert.equal(await page.locator('.ae-card').count(), 2, 'aba Próximos: o próximo e o sem data');
  assert.match(await txt(page, '.ae-linha'), /ENTREGA DE TESTE NA CAPITAL.*em 5 dias.*16h.*Palácio de Teste.*Solenidade de teste.*Gestoras municipais.*Governo de Teste.*Secretaria de Teste.*Data a definir.*FORMAÇÃO DE TESTE.*data a definir/);
  assert.match(await txt(page, '.ae-bairros'), /Por bairro.*Todos 2.*Recife 1.*Sem bairro 1/);
  await audit(page, '#content', 'agenda');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'nada vaza para o lado');
  await page.screenshot({path: os.tmpdir() + `/mulher-acoes-${W}.png`, fullPage: true});

  // abas, bairro e busca
  await page.click('.ae-tab-feitos');
  assert.equal(await page.locator('.ae-card').count(), 1);
  assert.match(await txt(page, '.ae-card'), /RODA DE CONVERSA ANTIGA.*Realizado/);
  await page.click('.ae-tab-tudo');
  await page.click('.ae-bairros button:has-text("Centro")');
  assert.equal(await page.locator('.ae-card').count(), 1);
  await page.click('.ae-bairros button:has-text("Todos")');
  await page.fill('#ae-busca', 'gestoras');
  await page.waitForFunction(() => document.querySelectorAll('.ae-card').length === 1);
  await page.click('.ae-limpar');
  await page.waitForFunction(() => document.querySelectorAll('.ae-card').length === 3);

  // novo evento: título e bairro obrigatórios, parceiro sugerido com um toque
  await page.click('.ae-novo');
  await page.waitForSelector('.ae-form');
  await page.fill('#ae-titulo', 'PALESTRA FICTÍCIA DE TESTE');
  await page.fill('#ae-data', dia(10));
  await page.fill('#ae-hora', '19:00');
  await page.fill('#ae-local', 'Auditório de Teste');
  await page.click('.ae-sug button:has-text("CRAS de Teste")');
  await page.fill('#ae-publico-alvo', 'Mulheres da comunidade');
  await audit(page, '#modal-ov', 'formulário do evento');
  await page.screenshot({path: os.tmpdir() + `/mulher-acoes-form-${W}.png`, fullPage: false});
  await page.click('#ae-salvar');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'ae-bairro-localidade', 'sem bairro não salva');
  await page.fill('#ae-bairro-localidade', 'Moderna');
  await page.click('#ae-salvar');
  await page.waitForFunction(() => window.S.items.some(i => i.description === 'PALESTRA FICTÍCIA DE TESTE'));
  const novo = await page.evaluate(() => window.S.items.find(i => i.description === 'PALESTRA FICTÍCIA DE TESTE'));
  const e = ef(novo);
  assert.equal(novo.atividade_id, 'ae');
  assert.equal(e['Bairro / localidade'], 'Moderna'); assert.equal(e.Hora, '19:00'); assert.equal(e.Parceiros, 'CRAS de Teste'); assert.equal(e['Público-alvo'], 'Mulheres da comunidade');
  await page.waitForFunction(() => document.querySelectorAll('.ae-card').length === 4);

  // ver o evento e 🚐 adicionar o veículo: a viagem entra no diário de bordo, ligada ao evento
  await page.click('.ae-prox .is-forte');
  await page.waitForSelector('.ae-ver');
  assert.match(await txt(page, '.ae-ver'), /ENTREGA DE TESTE NA CAPITAL.*Bairro.*Recife.*Parceiros.*Governo de Teste, Secretaria de Teste.*Outras informações.*Convite de teste/);
  await audit(page, '#modal-ov', 'ver evento');
  await page.click('.ae-ver-acoes .is-veiculo');
  // o diário de bordo do veículo abre a viagem já preenchida com o evento (motorista e km ficam para o dia)
  await page.waitForSelector('.vm-form');
  assert.match(await txt(page, '.vm-form'), /ENTREGA DE TESTE NA CAPITAL/);
  await page.click('#vm-salvar');
  await page.waitForFunction(() => window.S.subitems.some(s => s.atividade_id === 'vm'));
  const via = await page.evaluate(() => window.S.subitems.find(s => s.atividade_id === 'vm'));
  const v = ef(via);
  assert.equal(via.item_id, 'iv', 'fica na seção VIAGENS do veículo');
  assert.deepEqual([v._vm_tipo, v._vm_evento_id, v['Data da viagem']], ['viagem', 'e1', dia(5)]);
  assert.equal(v['Nome do motorista'], undefined, 'motorista fica para o dia');
  // de volta à agenda: o evento mostra a viagem marcada
  await page.evaluate(() => { window.closeModal?.(); window.openActivity('ae'); });
  await page.waitForSelector('.ae-hero');
  assert.match(await txt(page, '.ae-prox'), /Viagem marcada/);
  await page.click('.ae-prox .is-forte');
  await page.waitForSelector('.ae-viagem');
  assert.match(await txt(page, '.ae-viagem'), /Veículo da Secretaria da Mulher.*preencher no dia/);
  await page.evaluate(() => window.closeModal());

  // modo clássico uma vez; ao abrir de novo, volta a agenda
  await page.evaluate(() => window.aeClassico('ae'));
  await page.waitForSelector('#content .group-cmdbar');
  await page.evaluate(() => window.openActivity('ae'));
  await page.waitForSelector('.ae-hero');
  assert.match(await txt(page, '.ae-card.is-proximo'), /veículo marcado/);

  if (process.env.LIBS) {
    await page.evaluate(() => { window.__pdfs = []; window.jspdf.jsPDF.API.save = function (name) { window.__pdfs.push({name, pages: this.getNumberOfPages()}); }; });
    await page.click('.ae-pdf');
    await page.waitForFunction(() => window.__pdfs.length === 1);
    const pdfs = await page.evaluate(() => window.__pdfs);
    assert.match(pdfs[0].name, /^ACOES-E-EVENTOS-MULHER-PE-/);
  }
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`acoes-mulher (${W}): ok`);
})().catch(e => { console.error(e); process.exit(1); });
