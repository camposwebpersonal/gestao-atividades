// Página de entrada própria da SECRETARIA DA MULHER (não é a grade genérica): saudação, gestos
// (Acolher uma mulher, Registrar ocorrência, Todas as fichas), busca instantânea de fichas, pulso do cuidado,
// agenda de retornos, últimas ocorrências, mosaico dos espaços (grupos), rede de apoio com telefones (180/190 +
// levantamento) e modo clássico a um toque. Nada sai do card de 360 a 1920 px; contraste AA.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone});
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const BASE = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear();
const txt = async (page, sel) => (await page.textContent(sel)).replace(/\s+/g, ' ');
(async () => {
  const browser = await chromium.launch();
  const at = {modulo: 'atendimentos'};
  const seed = {
    secretarias: [row({id: 'sec-mulher', name: 'SECRETARIA DA MULHER', demandas_ativa: true})],
    atividades: [
      row({id: 'mh-cad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'sec-mulher', extra_fields: {...at, mulher_cadastro: 1}}),
      row({id: 'mh-lev', name: 'LEVANTAMENTO DA REDE DE ENFRENTAMENTO', demanda_secretaria_id: 'sec-mulher', order_num: 1, extra_fields: {...at, mulher_levantamento: 1}}),
      row({id: 'mh-pat', name: 'PATRULHA MARIA DA PENHA-MULHERES ACOMPANHADAS', demanda_secretaria_id: 'sec-mulher', order_num: 2, extra_fields: at}),
      row({id: 'mh-cur', name: 'CURSOS', demanda_secretaria_id: 'sec-mulher', order_num: 3, extra_fields: at})],
    items: [
      row({id: 'hw1', atividade_id: 'mh-cad', description: 'MARIA DAS DORES SILVA', extra_fields: {'Bairro / localidade': 'COHAB', 'Situação do acompanhamento': 'Em acompanhamento', 'Medida protetiva': 'Concedida', CPF: '111.222.333-44'}}),
      row({id: 'hw2', atividade_id: 'mh-cad', description: 'JOANA PEREIRA LIMA', extra_fields: {'Bairro / localidade': 'CENTRO', 'Situação do acompanhamento': 'Em acompanhamento'}}),
      row({id: 'hlev', atividade_id: 'mh-lev', description: 'Levantamento', extra_fields: {levantamento: {data: day(-5), municipio: 'Sertânia', redes: {assistencia: [{tipo: 'CREAS', existe: 'SIM', nome: 'CREAS SERTÂNIA', telefone: '(87) 3841-1111'}], seguranca: [{tipo: 'DEAM', existe: 'NÃO'}]}}}}),
      row({id: 'hcur', atividade_id: 'mh-cur', description: 'Curso de costura'})],
    // 🎯 plano anual do "ano que vem" (de outubro em diante, o próximo ano): card grande com um subcard por ano
    planos: [{id: 'pl-m', ano: BASE, secretaria_id: 'sec-mulher', titulo: `Plano Anual de Trabalho ${BASE}`, lema: 'Mulheres, direitos e cidadania'}],
    plano_itens: [
      {id: 'pi1', plano_id: 'pl-m', secretaria_id: 'sec-mulher', secao: 'Calendário anual de ações', codigo: '3.1', titulo: 'Janeiro Branco', mes: 1, status: 'executado', ordem: 1, parceiras: []},
      {id: 'pi2', plano_id: 'pl-m', secretaria_id: 'sec-mulher', secao: 'Calendário anual de ações', codigo: '3.2', titulo: 'Março Lilás', mes: 3, status: 'planejamento', ordem: 2, parceiras: []}],
    plano_responsaveis: [],
    subitems: [
      row({id: 'ho1', atividade_id: 'mh-cad', item_id: 'hw1', parent_type: 'item', description: 'Atendimento psicossocial', extra_fields: {Data: day(-2), Tipo: 'Atendimento', 'Próximo retorno': day(3)}}),
      row({id: 'ho2', atividade_id: 'mh-cad', item_id: 'hw2', parent_type: 'item', description: 'Acolhimento inicial', extra_fields: {Data: day(-10), Tipo: 'Acolhimento', 'Próximo retorno': day(-1), _urgente_conferir: true}})],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => window.openDemandSecretaria('sec-mulher'));
  await page.waitForSelector('.mh');
  assert.equal(await page.locator('.demand-shell').count(), 0, 'não usa a grade genérica');
  assert.match(await txt(page, '.mh-hero'), /(Bom dia|Boa tarde|Boa noite).*1 retorno passou da data.*Acolher uma mulher.*Registrar ocorrência.*Todas as fichas.*2 cadastradas/);
  assert.match(await txt(page, '.mh-pulso'), /2 ?em acompanhamento.*1 ?com medida protetiva.*2 ?ocorrências em 30 dias.*1 ?retornos nesta semana/);
  assert.deepEqual(await page.$$eval('.mh-agenda li', l => l.map(x => x.className.trim())), ['is-late', ''], 'atrasado primeiro, em âmbar');
  assert.match(await txt(page, '.mh-agenda'), /há \d+ d.*JOANA PEREIRA LIMA.*em \d+ d.*MARIA DAS DORES SILVA/);
  assert.equal(await page.locator('.mh-espaco').count(), 4);
  assert.equal(await page.locator('.mh-espaco.is-big').count(), 2);
  // 🎯 Plano anual: card grande no topo do mosaico, com um subcard por ano; o ano sem plano aparece claro
  await page.waitForSelector('.mh-mosaico > .pa-card .pa-ano');
  assert.equal(await page.evaluate(() => document.querySelector('.mh-mosaico').firstElementChild.classList.contains('pa-card')), true, 'card do plano é o primeiro do mosaico');
  assert.match(await txt(page, '.pa-card'), new RegExp(`Plano anual.*${BASE}.*2 itens · 1 executado.*${BASE + 1}.*Ainda sem plano`));
  assert.equal(await page.locator(`.pa-card button.pa-ano:has-text("${BASE}")`).count(), 1);
  assert.equal(await page.locator('.pa-card .pa-ano.is-vazio').count(), 1);
  assert.equal(await page.locator('.mh-rodape button:has-text("Plano anual")').count(), 0, 'botão pequeno do rodapé saiu');
  const cw = await page.evaluate(() => [document.querySelector('.pa-card').getBoundingClientRect().width, document.querySelector('.mh-mosaico').getBoundingClientRect().width]);
  assert.ok(Math.abs(cw[0] - cw[1]) < 2, 'card do plano ocupa a linha toda');
  assert.deepEqual(await page.$$eval('.mh-contato[href]', a => a.map(x => x.getAttribute('href'))), ['tel:180', 'tel:190', 'tel:197', 'tel:08002818187', 'tel:8738411111']);
  // 🚨 e-mail urgente a conferir: aviso vermelho na Casa Lilás e caixa no topo da ficha
  assert.match(await txt(page, '.mh-urgentes'), /E-mail urgente para conferir.*JOANA PEREIRA LIMA/);
  await page.click('.mh-urg-lista button');
  await page.waitForSelector('.mu-urg-box');
  assert.match(await txt(page, '.mu-urg-box'), /Urgente, a conferir.*Conferido/);
  assert.match(await txt(page, '.mu-tl'), /a conferir/);
  await page.evaluate(() => window.closeModal());
  // busca instantânea de fichas
  await page.fill('#mh-busca', '111.222');
  await page.waitForSelector('#mh-find-res button');
  assert.match(await txt(page, '#mh-find-res'), /MARIA DAS DORES SILVA/);
  await page.click('#mh-find-res button');
  await page.waitForSelector('.mu-ficha');
  await page.evaluate(() => window.closeModal());
  await page.fill('#mh-busca', '');
  // ocorrência rápida
  await page.click('.mh-gesto:has-text("Registrar ocorrência")');
  await page.fill('#mh-pick-q', 'joana');
  await page.click('#mh-pick-list button');
  await page.waitForSelector('#mo-tit');
  assert.match(await page.textContent('.mu-for'), /JOANA PEREIRA LIMA/);
  await page.evaluate(() => window.closeModal());
  // nada sai do card + contraste
  for (const width of [360, 390, 768, 1280, 1920]) {
    await page.setViewportSize({width, height: 900}); await page.waitForTimeout(250);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.mh-gesto,.mh-bolha,.mh-espaco,.mh-contato,.mh-agenda button,.pa-ano,.pa-card-top')].flatMap(c => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('b,small,em')].filter(e => { const q = e.getBoundingClientRect(); return q.width && (q.right > r.right + .5 || e.scrollWidth > e.clientWidth + 1); }).map(e => e.textContent.slice(0, 30)); }));
    assert.deepEqual(bad, [], 'vazou em ' + width);
  }
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.getElementById('content'))), []);
  await page.screenshot({path: os.tmpdir() + `/mulher-home-${W}.png`, fullPage: true});
  // modo clássico e volta
  await page.click('.mh-rodape button:has-text("modo clássico")');
  await page.waitForSelector('.demand-shell .mh-voltar');
  await page.click('.mh-voltar');
  await page.waitForSelector('.mh');
  // toque no ano abre o plano daquele ano; o caminho passa pela secretaria e Voltar volta para ela
  await page.waitForSelector(`.pa-card button.pa-ano:has-text("${BASE}")`);
  await page.click(`.pa-card button.pa-ano:has-text("${BASE}")`);
  await page.waitForSelector('.pa-page .pa-hero');
  assert.match(await txt(page, '.pa-hero'), new RegExp(`Plano anual ${BASE} · SECRETARIA DA MULHER.*Plano Anual de Trabalho ${BASE}`));
  assert.match(await txt(page, '.pa-faixa-anos'), new RegExp(`Anos do plano.*${BASE}.*Aberto.*${BASE + 1}.*Ainda sem plano`));
  await page.waitForSelector('.nav-trail');
  assert.match(await txt(page, '.nav-trail'), new RegExp(`Visão geral.*SECRETARIA DA MULHER.*Plano anual ${BASE}`));
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.getElementById('content'))), []);
  await page.screenshot({path: os.tmpdir() + `/plano-anual-${W}.png`, fullPage: true});
  await page.setViewportSize({width: 360, height: 800}); await page.waitForTimeout(250);
  await page.screenshot({path: os.tmpdir() + '/plano-anual-360.png', fullPage: true});
  { const b = await page.screenshot({type: 'jpeg', quality: 55}); console.log('SHOT plano-pagina-360 ' + b.toString('base64')); } // TEMP
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(150);
  await page.click('.nav-trail-back');
  await page.waitForSelector('.mh .pa-card');
  for (const w of [360, 390]) { await page.setViewportSize({width: w, height: 800}); await page.waitForTimeout(300); const b = await page.locator('.mh-espacos').screenshot({type: 'jpeg', quality: 55}); console.log(`SHOT casa-${w} ` + b.toString('base64')); } // TEMP
  await page.setViewportSize({width: W, height: 900});
  assert.deepEqual(errors.filter(e => !/favicon|net::/.test(e)), []);
  console.log(`ok - entrada da Secretaria da Mulher (${W}px)`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
