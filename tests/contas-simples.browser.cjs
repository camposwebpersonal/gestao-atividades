// Controle de contas · tela simples (pedido do Ricardo, 13/12/2026): uma tela só, situação em uma frase,
// três números, uma busca, fichas, por local ou lista, página do local com a linha do ano, ficha da conta
// que sobe de baixo, e o item próprio "💰 Controle de contas" no menu principal que leva direto para ela.
// Confere o fluxo real, que nada vaza de 360 a 1920 px e o contraste AA.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) W=390 node tests/contas-simples.browser.cjs
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const now = new Date().toISOString();
const row = o => ({order_num: 0, created_at: now, updated_at: now, extra_fields: {}, ...o});
const hoje = new Date(new Date().toLocaleString('en-US', {timeZone: 'America/Recife'})), Y = hoje.getFullYear(), M = hoje.getMonth() + 1, pad = n => String(n).padStart(2, '0');
const mes = (d = 0) => { const n = Y * 12 + (M - 1) + d; return `${pad(n % 12 + 1)}/${Math.floor(n / 12)}`; };
const iso = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Recife'}); // o site conta os dias no horário de Recife
const conta = (id, local, cat, tipo, mesAno, valor, pago, venc, extra = {}) => row({id, atividade_id: 'ccx', nome: tipo, valor, extra_fields: {subitem_id: local, item_id: cat, tipo, mes_ano: mesAno, pago, data_vencimento: venc, data_pagamento: pago ? venc : '', ...extra}});
(async () => {
  const browser = await chromium.launch();
  const seed = {
    // SEGUROS agora mora em Frota e Veículos (14/12): não aparece mais como outro controle de contas
    atividades: [row({id: 'ccx', name: 'CONTROLE DE CONTAS', controle_contas: 1}), row({id: 'seg', name: 'CONTAS DO FUNDO DE SAÚDE', controle_contas: 1, order_num: 2}),
      row({id: 'sgf', name: 'SEGUROS', controle_contas: 1, order_num: 3, extra_fields: {modulo: 'frota'}})],
    items: [row({id: 'cat-sau', atividade_id: 'ccx', description: 'UNIDADES DE SAÚDE'}), row({id: 'cat-esc', atividade_id: 'ccx', description: 'ESCOLAS', order_num: 1}), row({id: 'cat-seg', atividade_id: 'seg', description: 'VEÍCULOS'})],
    subitems: [
      row({id: 'l1', item_id: 'cat-sau', atividade_id: 'ccx', parent_type: 'item', description: 'HOSPITAL MARIA ALICE GOMES LAFAYETTE', extra_fields: {'CONTA CONTRATO': '7012345678', 'ENDEREÇO': 'Rua da Matriz, 10'}}),
      row({id: 'l2', item_id: 'cat-esc', atividade_id: 'ccx', parent_type: 'item', description: 'ESCOLA MUNICIPAL PRESIDENTE GETÚLIO DORNELES VARGAS DO DISTRITO DE ALBUQUERQUE NÉ'}),
      row({id: 'l3', item_id: 'cat-seg', atividade_id: 'seg', parent_type: 'item', description: 'AMBULÂNCIA 01'}),
    ],
    contas: [
      conta('k1', 'l1', 'cat-sau', 'Luz', mes(-1), 1853378.61, true, iso(-20)),
      conta('k2', 'l1', 'cat-sau', 'Luz', mes(0), 1902330.45, false, iso(12), {numero_fatura: 'NF-22143'}),
      conta('k3', 'l2', 'cat-esc', 'Água', mes(0), 15.15, false, iso(-6), {fornecedor: 'COMPESA', inscricao: '889900'}),
      conta('k4', 'l2', 'cat-esc', 'Água', mes(-1), 14.9, true, iso(-30)),
      conta('k5', 'l1', 'cat-sau', 'Água', mes(0), 320.4, true, iso(-2)),
      row({id: 'k6', atividade_id: 'seg', nome: 'Seguro', valor: 900, extra_fields: {subitem_id: 'l3', item_id: 'cat-seg', tipo: 'Seguro', mes_ano: mes(0), pago: false, data_vencimento: iso(30)}}),
    ],
    anexos: [row({id: 'f1', atividade_id: 'ccx', path: 'ccx/2026/12/f1.pdf', nome: 'Fatura Neoenergia hospital.pdf', mime: 'application/pdf', tamanho: 120000, sha256: 'f1'}),
      row({id: 'f2', atividade_id: 'ccx', path: 'ccx/2026/12/f2.pdf', nome: 'Relação de empenhos pagos dezembro.pdf', mime: 'application/pdf', tamanho: 90000, sha256: 'f2'})],
    anexo_links: [row({entidade: 'conta', entidade_id: 'k2', anexo_id: 'f1'}), row({entidade: 'conta', entidade_id: 'k2', anexo_id: 'f2'})],
  };
  const {page, errors} = await boot(browser, {width: W, seed, tz: 'America/Recife'});
  page.setDefaultTimeout(9000);
  const txt = async sel => (await page.textContent(sel)).replace(/\s+/g, ' ');

  // item próprio no menu principal → abre direto a tela simples
  await page.waitForFunction(() => !document.getElementById('nav-contas')?.hidden);
  assert.match(await txt('#nav-contas'), /Controle de contas/);
  await page.evaluate(() => window.abrirControleContas());
  await page.waitForSelector('.cs .cs-hero');
  assert.match(page.url(), /#activity\/ccx/);
  assert.ok(await page.evaluate(() => document.getElementById('nav-contas').classList.contains('active')), 'menu marca o item');
  await page.screenshot({path: os.tmpdir() + `/contas-simples-topo-${W}.png`});
  // abre no ANO (pedido de 14/12), com a fileira de tipos e a de lugares sempre lá
  assert.ok(await page.locator('[data-cs="escopo"][data-v="ano"].is-on').count(), 'começa no Ano');
  assert.ok(await page.locator('.cs-chips[aria-label="Tipo de conta"]').count(), 'fileira de tipos sempre aparece');
  assert.ok(await page.locator('.cs-chips-reg').count(), 'fileira Onde fica');
  await page.click('[data-cs="escopo"][data-v="mes"]');
  await page.waitForSelector('[data-cs="escopo"][data-v="mes"].is-on');
  // abertura: a situação em uma frase (uma vencida)
  assert.match(await txt('.cs-titulo'), /1 conta vencida pede atenção/);
  assert.match(await txt('.cs-outros'), /FUNDO DE SAÚDE/, 'atalho para o outro controle de contas');
  assert.doesNotMatch(await txt('.cs-outros'), /SEGUROS/, 'Seguros foi para Frota e Veículos');
  // sem tela "pai": o caminho é Visão geral › Controle de contas, e a área "contas" abre direto esta tela
  assert.equal(await page.locator('.nav-trail ol > li').count(), 2, 'Voltar daqui leva à Visão geral');
  await page.evaluate(() => window.renderModulo('contas'));
  await page.waitForSelector('.cs .cs-hero');
  assert.doesNotMatch(page.url(), /#module\/contas/);
  assert.equal(await page.locator('#content .activity-card').count(), 0, 'nada da tela antiga com os grupos');
  // 📎 no local que tem conta com anexo
  await page.waitForSelector('.cs-local[data-v="l1"] .cs-clip', {state: 'attached'});
  assert.equal(await page.locator('.cs-local[data-v="l2"] .cs-clip').count(), 0);
  // números do mês atual
  assert.match(await txt('.cs-num.is-total'), /R\$ 1\.902\.666,00/);
  assert.match(await txt('.cs-num.is-paid'), /R\$ 320,40/);
  assert.match(await txt('.cs-nums .cs-num:nth-child(3)'), /1 vencida/);
  // por local: ONDE FICA (área urbana, distrito) → SECRETARIA → locais
  assert.equal(await page.locator('.cs-regiao').count(), 2);
  assert.match(await txt('.cs-regiao:nth-child(1) > summary'), /área urbana/i, 'a sede vem primeiro');
  const distrito = '.cs-regiao[data-cat="r:d:ALBUQUERQUE NE"]';
  assert.match(await txt(`${distrito} > summary`), /Albuquerque Né/);
  assert.match(await txt(`${distrito} .cs-setor-st`), /1 vencida/);
  assert.match(await txt(`${distrito} .cs-secr-cab`), /Educação/);
  assert.match(await txt('.cs-regiao.reg-urbana .cs-secr-cab'), /Saúde/);
  assert.equal(await page.locator('.cs-reg-ir').count(), 2, 'índice dos lugares');
  // escolher um lugar filtra a tela toda (números inclusive)
  await page.click('.cs-chip-reg:has-text("Albuquerque")');
  await page.waitForFunction(() => document.querySelectorAll('.cs-regiao').length === 1);
  assert.match(await txt('.cs-num.is-total'), /R\$ 15,15/);
  await page.click('[data-cs="regiao"][data-v=""]');
  await page.waitForFunction(() => document.querySelectorAll('.cs-regiao').length === 2);
  // ficha "Vencidas"
  await page.click('.cs-chip.is-late');
  await page.waitForFunction(() => document.querySelectorAll('.cs-local').length === 1);
  assert.match(await txt('.cs-local'), /ESCOLA/);
  // lista
  await page.click('[data-cs="ver"][data-v="lista"]');
  await page.waitForSelector('.cs-row');
  assert.equal(await page.locator('.cs-row').count(), 1);
  assert.match(await txt('.cs-row'), /Vencida há 6 dias/);
  await page.click('[data-cs="sit"][data-v=""].cs-chip');
  await page.waitForFunction(() => document.querySelectorAll('.cs-row').length === 3);
  // período: Tudo e as setas
  await page.click('[data-cs="escopo"][data-v="tudo"]');
  await page.waitForFunction(() => document.querySelectorAll('.cs-row').length === 5);
  await page.click('[data-cs="escopo"][data-v="mes"]');
  await page.click('[data-cs="passo"][data-v="-1"]');
  await page.waitForFunction(() => document.querySelectorAll('.cs-row').length === 2);
  assert.match(await txt('.cs-titulo'), /está em dia/);
  // busca procura em todos os meses (nº da fatura)
  await page.fill('#cs-q', '22143');
  await page.waitForFunction(() => document.querySelectorAll('.cs-row').length === 1);
  assert.match(await txt('.cs-busca-nota'), /todos os meses/);
  // ficha da conta: só o que está preenchido, ações
  await page.click('.cs-row');
  await page.waitForSelector('#cs-sheet.is-on');
  assert.match(await txt('#cs-sheet'), /NF-22143/);
  assert.doesNotMatch(await txt('#cs-sheet'), /—/, 'sem campos vazios mostrados como —');
  assert.ok(await page.locator('#cs-sheet [data-csx="pagar"]').count());
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('#cs-sheet .cs-sheet'))), []);
  await page.screenshot({path: os.tmpdir() + `/contas-simples-ficha-${W}.png`});
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cs-sheet'));
  await page.click('[data-cs="limpar-busca"]');
  await page.waitForFunction(() => !document.querySelector('.cs-busca-nota'));
  // página do local: linha do ano
  await page.click('[data-cs="ver"][data-v="local"]');
  await page.click('[data-cs="escopo"][data-v="tudo"]');
  await page.click('.cs-local[data-v="l1"]');
  await page.waitForSelector('.cs-pag .cs-ano');
  assert.match(await txt('.cs-titulo-local'), /HOSPITAL MARIA ALICE/);
  assert.match(await txt('.cs-dados'), /7012345678/);
  // 📷 foto/arquivo de cada campo do cadastro (pedido de 13/12): miniatura ao lado do campo, sem duplicar
  await page.click('.cs-dados > summary');
  const campoConta = '.cs-dado:has-text("7012345678")';
  await page.setInputFiles(`${campoConta} .cca-campo-b:first-of-type input[type=file]`, {name: 'relogio.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')});
  await page.waitForFunction(() => (window.__fakeDb.anexo_links || []).some(l => l.entidade === 'subitem' && l.entidade_id === 'l1#CONTACONTRATO'));
  await page.waitForSelector(`${campoConta} .cca-mini img[src^="data:image"]`);
  assert.equal(await page.locator('.cs-dado:has-text("Rua da Matriz") .cca-mini').count(), 0, 'a foto fica só no campo dela');
  await page.click(`${campoConta} .cca-mini`);
  await page.waitForSelector('#cca-ov .cca-img');
  assert.match(await txt('#cca-ov .cca-head'), /campo[\s\S]*Conta contrato/i);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.cca-box'))), []);
  await page.evaluate(() => window.anexoFechar());
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.cs-dados'))), []);
  for (const width of [360, 390]) {
    await page.setViewportSize({width, height: 860}); await page.waitForTimeout(150);
    const vaza = await page.evaluate(() => [...document.querySelectorAll('.cs-dado')].filter(d => { const p = d.parentElement.getBoundingClientRect(), r = d.getBoundingClientRect(); return r.right > p.right + 1 || d.scrollWidth > d.clientWidth + 1; }).length);
    assert.equal(vaza, 0, `campo com foto vazou em ${width}px`);
  }
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(150);
  assert.equal(await page.locator('.cs-ano-linha').count(), 2, 'uma linha por tipo (Água e Luz)');
  assert.ok(await page.locator('.cs-ano button.cs-bol.is-pendente').count() >= 1);
  await page.screenshot({path: os.tmpdir() + `/contas-simples-local-${W}.png`, fullPage: true});
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.getElementById('content'))), []);
  // Voltar do navegador sai do local e volta para todas as contas (não para outra tela)
  await page.goBack();
  await page.waitForSelector('.cs-setores');
  assert.equal(await page.locator('.cs-pag').count(), 0);
  // o Voltar azul da barra de cima faz o mesmo
  await page.click('.cs-local[data-v="l1"]');
  await page.waitForSelector('.cs-pag .cs-ano');
  assert.match(await txt('.nav-trail'), /HOSPITAL MARIA ALICE/);
  await page.click('.nav-trail-back');
  await page.waitForSelector('.cs-setores');
  assert.match(page.url(), /#activity\/ccx/);
  // fatura e comprovante: um botão para cada um na ficha da conta
  await page.click('[data-cs="ver"][data-v="lista"]');
  await page.fill('#cs-q', '22143');
  await page.waitForFunction(() => document.querySelectorAll('.cs-row').length === 1);
  await page.click('.cs-row');
  await page.waitForSelector('#cs-sheet .cca-ver-fatura');
  assert.match(await txt('#cs-sheet .cca-ver-comprovante'), /Comprovante/);
  await page.click('#cs-sheet .cca-ver-comprovante');
  await page.waitForSelector('#cca-ov .cca-tipos');
  assert.match(await txt('#cca-ttl'), /Comprovante de pagamento/);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.cca-box'))), []);
  await page.evaluate(() => window.anexoFechar());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('cs-sheet'));
  await page.click('[data-cs="limpar-busca"]');
  await page.click('[data-cs="ver"][data-v="local"]');
  // "Tela completa" ainda abre a visão antiga, com a aba para voltar
  await page.click('[data-cs="completa"]');
  await page.waitForSelector('.cc-workspace-tabs');
  await page.click('.cc-tab-inicio');
  await page.waitForSelector('.cs .cs-hero');
  // o outro controle (Seguros) pelo atalho
  await page.click('.cs-outros button[data-v="seg"]');
  await page.waitForFunction(() => document.querySelector('.cs')?.dataset.sec === 'seg');
  await page.evaluate(() => window.abrirControleContas());
  await page.waitForFunction(() => document.querySelector('.cs')?.dataset.sec === 'ccx');
  await page.click('[data-cs="escopo"][data-v="tudo"]');

  // nada vaza, nada espremido
  for (const width of [360, 390, 480, 768, 1024, 1366, 1920]) {
    await page.setViewportSize({width, height: 900}); await page.waitForTimeout(250);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.cs-num, .cs-local, .cs-row, .cs-chip, .cs-hero, .cs-setor > summary, .cs-secr-cab, .cs-reg-ir, .cs-porta, .cs-periodo')].filter(c => c.offsetParent).flatMap(card => {
      const c = card.getBoundingClientRect();
      return [...card.querySelectorAll('b,small,span,em,button,select')].filter(el => { const r = el.getBoundingClientRect(); if (!r.width) return false; const lh = parseFloat(getComputedStyle(el).lineHeight) || 18; return r.right > c.right + 1 || r.left < c.left - 1 || (el.matches('b.cs-num-val,b.cs-money') && el.scrollWidth > el.clientWidth + 1) || (el.textContent.trim().length > 12 && r.width < 60 && r.height > lh * 2.5); }).map(el => `${card.className}: "${el.textContent.trim().slice(0, 40)}"`);
    }));
    assert.deepEqual(bad, [], `vazou ou espremeu em ${width}px`);
    const larg = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(larg <= 1, `rolagem para o lado em ${width}px (${larg}px)`);
  }
  await page.setViewportSize({width: W, height: 900}); await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.getElementById('content'))), []);
  // balão do robô não cobre a tela
  assert.equal(await page.evaluate(() => { const b = document.querySelector('.ajr-fab-bubble'); return b ? getComputedStyle(b).display : 'none'; }), 'none');
  await page.screenshot({path: os.tmpdir() + `/contas-simples-${W}.png`, fullPage: true});
  assert.deepEqual(errors.filter(e => !/cdnjs|unpkg|Failed to load resource|net::/i.test(e)), []);
  console.log(`contas-simples (${W}px): ok`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
