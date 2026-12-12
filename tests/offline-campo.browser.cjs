// Uso em campo sem internet: depois do 1º acesso o site abre sem rede, os lançamentos ficam
// guardados no aparelho (com aviso calmo) e vão sozinhos quando a internet volta, sem duplicar.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) node tests/offline-campo.browser.cjs
const {chromium} = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE || 'http://127.0.0.1:8090', FAKE = __dirname + '/contrast/fake-supabase.js';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, serviceWorkers: 'allow'});
  // context.route também pega o que o service worker busca
  let semRedeDeVerdade = false; // "lie-fi": o aparelho diz online, mas nada responde
  await ctx.route('**/*', route => {
    const url = route.request().url();
    if (semRedeDeVerdade && !url.startsWith('data:') && !url.startsWith('blob:')) return route.abort('internetdisconnected');
    if (url.includes('/js/vendor/supabase-js.mjs')) return route.fulfill({contentType: 'application/javascript', path: FAKE});
    if (url.startsWith(BASE) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.fulfill({status: 204, body: ''});
  });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  // guarda todo aviso vermelho que aparecer na tela
  await page.addInitScript(() => {
    window.__avisosVermelhos = [];
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('toast-item') && n.classList.contains('error')) window.__avisosVermelhos.push(n.textContent); })))
      .observe(document, {childList: true, subtree: true});
  });
  const vermelhos = () => page.evaluate(() => window.__avisosVermelhos || []);
  page.on('dialog', d => d.dismiss().catch(() => {}));
  const ready = () => page.waitForFunction(() => window.S?.user && document.querySelector('#content')?.children.length, null, {timeout: 30000});
  const texto = sel => page.evaluate(s => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' '), sel);
  const guardados = () => page.evaluate(async () => (await window.listarGuardadosOffline()).length);

  await page.goto(BASE + '/index.html'); await ready();
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => !!r?.active), null, {timeout: 60000});
  let arquivos = 0;
  for (let i = 0; i < 90 && arquivos <= 60; i++) {
    arquivos = await page.evaluate(async () => (await (await caches.open('gestao-pms-arquivos')).keys()).length);
    if (arquivos <= 60) await page.waitForTimeout(1000);
  }
  assert(arquivos > 60, 'o site inteiro deveria ficar guardado no aparelho no 1º acesso, guardou ' + arquivos);
  await page.reload(); await ready();

  await ctx.setOffline(true);
  await page.reload(); await ready();
  await page.waitForFunction(() => /sem internet/i.test(document.querySelector('#oa-aviso')?.innerText || ''), null, {timeout: 8000}).catch(() => {});
  assert.match(await texto('#oa-aviso'), /sem internet/i, 'aviso calmo de sem internet');
  // o erro exato que o celular (Brave/Chrome Android) mostrava quando a atualização do service worker falha sem rede
  await page.evaluate(() => { setTimeout(() => Promise.reject(new TypeError("Failed to update a ServiceWorker for scope ('/') with script ('/sw.js?v=1'): An unknown error occurred when fetching the script.")), 0); });
  await page.waitForTimeout(3500); // dá tempo da tentativa de atualizar o service worker falhar
  assert.deepStrictEqual(await vermelhos(), [], 'sem aviso vermelho no modo sem internet');
  assert.match(await texto('#offline-chip'), /Sem internet/, 'o selo do topo diz Sem internet');
  const v = await page.evaluate(() => [...document.scripts].map(s => s.textContent.match(/supabase_compat\.js\?v=[a-f0-9]+/)).find(Boolean)?.[0]);
  const antes = await guardados();
  const id = await page.evaluate(async v => {
    const m = await import('./' + v);
    const ref = await m.addDoc(m.collection(m.getFirestore(), 'items'), {atividade_id: 'a1', description: 'LANÇADO NO CAMPO', status: 'pendente', concluded: 0, order_num: 9, extra_fields: {}});
    return ref.id;
  }, v);
  assert.strictEqual(await guardados(), antes + 1, 'o lançamento sem internet fica guardado');
  await page.waitForTimeout(500);
  assert.match(await texto('#offline-chip'), new RegExp('Sem internet · ' + (antes + 1)));
  const chip = await page.$eval('#offline-chip', el => el.scrollWidth <= el.clientWidth + 1);
  assert(chip, 'o indicador do topo cabe sem cortar no celular');
  await page.click('#offline-chip');
  await page.waitForFunction(() => /LANÇADO NO CAMPO/.test(document.querySelector('#oa-lista')?.innerText || ''), null, {timeout: 8000}).catch(() => {});
  assert.match(await texto('#oa-lista'), /LANÇADO NO CAMPO/, 'a lista mostra o que está guardado');
  await page.evaluate(() => document.querySelector('#oa-lista')?.remove());

  await page.reload(); await ready(); // fechar e reabrir sem internet não perde nada
  assert.strictEqual(await guardados(), antes + 1, 'continua guardado depois de reabrir');

  await ctx.setOffline(false);
  await page.waitForFunction(() => window.listarGuardadosOffline().then(l => l.length === 0), null, {timeout: 30000, polling: 500});
  await page.waitForFunction(() => /Pronto/.test(document.querySelector('#oa-aviso')?.innerText || ''), null, {timeout: 8000}).catch(() => {});
  assert.match(await texto('#oa-aviso'), /Pronto/, 'aviso de que tudo foi enviado');
  const copias = await page.evaluate(id => globalThis.__fakeDb.items.filter(i => i.id === id).length, id);
  assert.strictEqual(copias, 1, 'chega ao banco uma vez só');
  assert.match(await texto('#offline-chip'), /Online/);

  // Wi-Fi sem internet / sinal que some: o aparelho diz online, mas nada responde.
  semRedeDeVerdade = true;
  await page.reload({waitUntil: 'commit'}); await ready();
  await page.waitForFunction(() => /Sem internet/.test(document.querySelector('#offline-chip')?.innerText || ''), null, {timeout: 20000}).catch(() => {});
  assert.match(await texto('#offline-chip'), /Sem internet/, 'selo coerente quando o aparelho diz online mas não há internet');
  assert.deepStrictEqual(await vermelhos(), [], 'sem aviso vermelho com a internet caindo');
  semRedeDeVerdade = false;
  await page.waitForFunction(() => /Online/.test(document.querySelector('#offline-chip')?.innerText || ''), null, {timeout: 35000}).catch(() => {});
  assert.match(await texto('#offline-chip'), /Online/, 'selo volta para Online sozinho quando a internet volta');
  assert.deepStrictEqual(errors.filter(e => !e.includes("('/sw.js?v=1')")), [], 'sem erros de JavaScript');
  console.log('OK offline-campo: abriu sem internet sem erro vermelho, guardou, enviou sozinho, sem duplicar, selo coerente');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
