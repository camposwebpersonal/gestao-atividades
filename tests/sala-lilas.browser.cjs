// SALA LILÁS (Secretaria da Mulher): notificação compulsória em 7 passos (modelo SINAN), conferir, encaminhar para
// uma secretaria (registra o aviso de e-mail), cadastro de e-mails por secretaria, PDFs e contraste.
// Uso: python3 -m http.server 8090 e  NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/sala-lilas.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
const audit = async (page, sel, nome) => assert.deepEqual(await page.evaluate(s => window.__contrastAudit(document.querySelector(s)), sel), [], 'contraste ' + nome);
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [row({id: 'a827', name: 'SECRETARIA DA MULHER'})],
    atividades: [row({id: 'sl', name: 'SALA LILÁS', extra_fields: {modulo: 'atendimentos', sala_lilas: 1}})],
    items: [row({id: 'n1', atividade_id: 'sl', description: 'ANA MARIA DA SILVA', extra_fields: {'Data da notificação': now.slice(0, 10), 'Data de nascimento': '1995-03-02', 'Tipo de violência': ['Física', 'Psicológica / moral'], 'Chegou acompanhada por': 'Polícia Militar', 'Situação da notificação': 'Registrada'}})],
    sala_lilas_config: [{id: 1, envio_auto: false, contato_retorno: 'Secretaria da Mulher de Sertânia'}],
    sala_lilas_destinos: [{id: 'sec1', secretaria_id: 'sec1', emails: ['saude@sertania.pe.gov.br']}],
    sala_lilas_envios: [{id: 'v0', encaminhamento_id: 'x0', secretaria_id: 'sec2', secretaria_nome: 'SECRETARIA DE AGRICULTURA', protocolo: 'SL-261215-AAAA', situacao: 'sem_email', emails: [], created_at: now}],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => { globalThis.__fakeRpc = {pms_sala_lilas_smtp_ok: () => false, pms_sala_lilas_registrar_envio: a => (window.__rpc = a, {ok: true, situacao: 'registrado', protocolo: 'SL-261215-ABCD'})}; });
  await page.evaluate(() => window.openActivity('sl'));
  await page.waitForSelector('.sl-hero');
  assert.match(await txt(page, '.sl-hero'), /Sala Lilás.*1 notificação compulsória.*1 a conferir/);
  assert.match(await txt(page, '.sl-hero'), /Envio automático de e-mails desligado/);
  assert.match(await txt(page, '.sl-row'), /ANA MARIA DA SILVA.*Física.*Polícia Militar.*Registrada.*sem nº SINAN/);
  await audit(page, '#content', 'lista');
  await page.screenshot({path: os.tmpdir() + `/sala-lilas-lista-${W}.png`, fullPage: true});

  // nova notificação: 7 passos, um por vez, condicionais de múltipla escolha
  await page.click('.sl-hero .mu-cta');
  await page.waitForSelector('.sl-form');
  assert.equal(await page.locator('.sl-step').count(), 7);
  assert.equal(await page.locator('.sl-step:visible').count(), 1, 'um passo por vez');
  await page.click('[data-mk="Chegou acompanhada por"] label:has-text("Guarda Municipal")');
  await page.fill('#sl-nome-de-quem-acompanhou', 'GM Souza');
  await audit(page, '#modal-ov', 'passo 1');
  await page.click('#sl-prox');
  await page.fill('#sl-nome', 'BEATRIZ SOUZA');
  await page.click('.sl-passos button:nth-child(4)');
  assert.ok(await page.locator('[data-se="Tipo de violência"]').first().isHidden(), 'violência sexual escondida');
  await page.click('[data-mk="Tipo de violência"] label:has-text("Sexual")');
  assert.ok(await page.locator('[data-se="Tipo de violência"]').first().isVisible(), 'violência sexual aparece com Sexual marcado');
  await page.click('[data-mk="Violência sexual"] label:has-text("Estupro")');
  await audit(page, '#modal-ov', 'passo violência');
  await page.screenshot({path: os.tmpdir() + `/sala-lilas-ficha-${W}.png`, fullPage: false});
  // 📍 bairro ou distrito obrigatório: sem ele não salva e a ficha vai para o passo da residência
  await page.click('#sl-salvar'); await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.S.items.some(i => i.description === 'BEATRIZ SOUZA')), false, 'sem bairro não salva');
  assert.ok(await page.locator('[data-mk="Bairro / localidade"]').isVisible(), 'abre o passo do bairro');
  await page.fill('[data-mk="Bairro / localidade"]', 'Rio da Barra');
  await page.click('#sl-salvar');
  await page.waitForFunction(() => window.S.items.some(i => i.description === 'BEATRIZ SOUZA'));
  const b = await page.evaluate(() => { const i = window.S.items.find(x => x.description === 'BEATRIZ SOUZA'); const e = typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : i.extra_fields; return e; });
  assert.equal(b['Chegou acompanhada por'], 'Guarda Municipal');
  assert.deepEqual(b['Violência sexual'], ['Estupro']);
  assert.equal(b['Situação da notificação'], 'Registrada');
  await page.waitForSelector('.sl-ver');
  await audit(page, '#modal-ov', 'ver ficha');

  // conferir e encaminhar
  const bid = await page.evaluate(() => window.S.items.find(x => x.description === 'BEATRIZ SOUZA').id);
  await page.click('.sl-ver-acoes button:has-text("conferida")');
  await page.waitForFunction(id => { const i = window.S.items.find(x => x.id === id); const e = typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : i.extra_fields; return e['Situação da notificação'] === 'Conferida'; }, bid);
  await page.waitForSelector('.sl-ver-acoes button:has-text("Encaminhar")');
  await page.click('.sl-ver-acoes button:has-text("Encaminhar")');
  await page.waitForSelector('.sl-enc-form');
  await page.selectOption('#sl-dest', 'sec1');
  await page.click('[data-mk="Serviço solicitado"] label:has-text("Atendimento de saúde")');
  await audit(page, '#modal-ov', 'encaminhar');
  await page.click('#sl-enc-salvar');
  await page.waitForFunction(() => window.__rpc);
  const sub = await page.evaluate(() => window.S.subitems.find(s => String(s.id) === String(window.__rpc.p_sub)));
  const se = typeof sub.extra_fields === 'string' ? JSON.parse(sub.extra_fields) : sub.extra_fields;
  assert.equal(se._sl_secretaria_id, 'sec1'); assert.equal(se['Serviço solicitado'], 'Atendimento de saúde');
  await page.waitForFunction(id => { const i = window.S.items.find(x => x.id === id); const e = typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : i.extra_fields; return e['Situação da notificação'] === 'Encaminhada'; }, bid);

  // aba de e-mails
  await page.evaluate(() => window.closeModal());
  await page.evaluate(() => window.slAba('sl', 'mail'));
  await page.waitForSelector('.sl-mails');
  assert.equal(await page.inputValue('.sl-mails input[data-sec="sec1"]'), 'saude@sertania.pe.gov.br');
  assert.match(await txt(page, '.sl-box'), /Envio automático desligado/);
  assert.match(await txt(page, '.sl-mail-row:has(input[data-sec="sec2"])'), /1 aviso esperando este e-mail/);
  assert.equal(await page.locator('.sl-auto.is-warn').count(), 0, 'sem aviso de remetente com o envio desligado');
  await page.evaluate(() => { window.__fakeDb.sala_lilas_config[0].envio_auto = true; });
  await page.fill('.sl-mails input[data-sec="sec2"]', 'agricultura@sertania.pe.gov.br');
  await page.click('.sl-box .mu-foot button');
  await page.waitForFunction(() => document.querySelector('.sl-mails input[data-sec="sec2"]')?.value === 'agricultura@sertania.pe.gov.br');
  assert.match(await txt(page, '.sl-box'), /Envio automático ligado.*sai sozinho quando você cadastrar/);
  assert.match(await txt(page, '.sl-auto.is-warn'), /Falta configurar o e-mail que envia os avisos/);
  await audit(page, '#content', 'e-mails');
  await page.screenshot({path: os.tmpdir() + `/sala-lilas-emails-${W}.png`, fullPage: true});
  await page.evaluate(() => window.slAba('sl', 'enc'));
  await page.waitForSelector('.sl-filtros');
  await audit(page, '#content', 'encaminhamentos');

  // PDFs
  if (process.env.LIBS) {
    await page.evaluate(() => { window.__pdfs = []; window.jspdf.jsPDF.API.save = function (name) { window.__pdfs.push({name, pages: this.getNumberOfPages()}); }; });
    await page.evaluate(id => window.slPdfFicha('sl', id), bid);
    await page.evaluate(() => { window.slAba('sl', 'not'); return window.slPdfLista('sl'); });
    const pdfs = await page.evaluate(() => window.__pdfs);
    assert.equal(pdfs.length, 2); assert.match(pdfs[0].name, /^NOTIFICACAO-BEATRIZ-SOUZA-/); assert.match(pdfs[1].name, /^SALA-LILAS-NOTIFICACOES-/);
  }
  // excluir: encaminhamento (pela aba) e notificação (pela lista), sempre com confirmação e indo para a lixeira
  await page.evaluate(() => { window.__confirms = []; window.confirm = m => (window.__confirms.push(m), true); window.closeModal?.(); window.slAba('sl', 'enc'); });
  await page.waitForSelector('.sl-filtros');
  assert.equal(await page.locator('.mu-list .sl-row .sl-del').count(), 1, 'cada encaminhamento tem 🗑️ Excluir');
  await audit(page, '#content', 'encaminhamentos com excluir');
  await page.click('.mu-list .sl-row .sl-del');
  await page.waitForFunction(id => !window.S.subitems.some(s => String(s.id) === String(id)), sub.id);
  assert.match(await page.evaluate(() => window.__confirms.at(-1)), /Excluir o encaminhamento para SECRETARIA DE SAÚDE\?[\s\S]*lixeira/);
  await page.waitForFunction(id => { const i = window.S.items.find(x => x.id === id); const e = typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : i.extra_fields; return e['Situação da notificação'] === 'Conferida'; }, bid);
  assert.ok(await page.evaluate(id => (window.__fakeDb.trash_items || []).some(t => t.source_id === id), sub.id), 'encaminhamento foi para a lixeira');
  await page.evaluate(() => window.slAba('sl', 'not'));
  await page.waitForSelector('.sl-row[data-id="n1"] .sl-del');
  assert.equal(await page.locator('.mu-list .sl-row .sl-del').count(), 2, 'cada notificação tem 🗑️ Excluir');
  await audit(page, '#content', 'notificações com excluir');
  await page.screenshot({path: os.tmpdir() + `/sala-lilas-excluir-${W}.png`, fullPage: true});
  await page.click('.sl-row[data-id="n1"] .sl-del');
  await page.waitForFunction(() => !window.S.items.some(i => i.id === 'n1'));
  assert.match(await page.evaluate(() => window.__confirms.at(-1)), /Excluir a notificação de ANA MARIA DA SILVA\?/);
  await page.waitForFunction(() => document.querySelectorAll('.mu-list .sl-row').length === 1);
  // dentro da ficha também tem o botão
  await page.evaluate(id => window.slVer('sl', id), bid);
  await page.waitForSelector('.sl-ver-acoes .sl-btn-del');
  await audit(page, '#modal-ov', 'ficha com excluir');
  await page.click('.sl-ver-acoes .sl-btn-del');
  await page.waitForFunction(id => !window.S.items.some(i => i.id === id), bid);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`sala-lilas (${W}): ok`);
})().catch(e => { console.error(e); process.exit(1); });
