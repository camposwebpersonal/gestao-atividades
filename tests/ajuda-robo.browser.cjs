// Robozinho "PRECISA DE AJUDA?": aparece em toda tela, cabe no celular/tablet/computador,
// abre a tela do assistente como um chat (boas-vindas + atalhos), responde com cartões bem destacados,
// entrega relatório no chat (resumo + PDF do próprio site), leva direto às telas, destaca botões e só mostra o que o usuário pode abrir.
// Uso: python3 -m http.server 8090 e NODE_PATH=$(npm root -g) W=390 node tests/ajuda-robo.browser.cjs  (W=768, W=1366)
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const {boot} = require('./contrast/run.cjs');
const W = Number(process.env.W || 390);
const SHOTS = process.env.SHOTS || os.tmpdir() + '/ajuda-robo';
fs.mkdirSync(SHOTS, {recursive: true});

// Espera as animações de entrada (a janela abre com um leve zoom) antes de medir; as que repetem sempre (o robô respirando) ficam de fora.
const settle = page => page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))).then(() => page.waitForTimeout(50));

async function noOverflow(page, where) {
  const r = await page.evaluate(() => {
    const win = document.querySelector('.ajr-win');
    return {doc: document.documentElement.scrollWidth - window.innerWidth, win: win && !win.closest('[hidden]') ? win.scrollWidth - win.clientWidth : 0};
  });
  assert.ok(r.doc <= 1, `${where}: página rola para o lado (${r.doc}px)`);
  assert.ok(r.win <= 1, `${where}: tela do assistente rola para o lado (${r.win}px)`);
}

(async () => {
  const browser = await chromium.launch();
  const agora = new Date().toISOString(), diasAtras = n => new Date(Date.now() - n * 864e5).toISOString();
  const seed = {atividades: [{id: 'g9', name: 'MANUTENÇÃO DE ESTRADAS', demanda_secretaria_id: 'sec2', order_num: 9, extra_fields: {modulo: 'atendimentos'}, created_at: agora, updated_at: agora}],
    items: [{id: 'e1', atividade_id: 'g9', description: 'ESTRADA DO SÍTIO RIACHO — BURACOS', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {solicitante: 'João Batista'}, created_at: diasAtras(20), updated_at: agora},
      {id: 'e2', atividade_id: 'g9', description: 'ESTRADA DA CAROALINA — PATROL', status: 'concluido', concluded: 1, conclusion_date: diasAtras(2), order_num: 1, extra_fields: {}, created_at: diasAtras(9), updated_at: agora}]};
  // Controle de Contas (grupo a3 do banco simulado): locais de Henrique Dias com contas pagas e a pagar.
  const conta = (id, sub, mes, valor, pago, tipo = 'Água') => ({id, nome: 'Conta', valor, atividade_id: 'a3', extra_fields: {subitem_id: sub, mes_ano: mes, tipo, pago, data_vencimento: '2026-' + mes.slice(0, 2) + '-10'}, created_at: agora, updated_at: agora});
  seed.items.push({id: 'ci1', atividade_id: 'a3', description: 'UNIDADES DE SAÚDE', status: 'pendente', concluded: 0, order_num: 5, extra_fields: {}, created_at: agora, updated_at: agora});
  seed.subitems = [['cl1', 'USF HENRIQUE DIAS'], ['cl2', 'CEMITÉRIO DE HENRIQUE DIAS'], ['cl3', 'USF CENTRO']].map(([id, d], i) => ({id, item_id: 'ci1', atividade_id: 'a3', parent_id: 'ci1', parent_type: 'item', description: d, status: 'pendente', concluded: 0, order_num: i, extra_fields: {'CONTA CONTRATO': '70' + i}, created_at: agora, updated_at: agora}));
  seed.contas = [conta('k1', 'cl1', '10/2026', 120.5, true), conta('k2', 'cl1', '11/2026', 130, false), conta('k3', 'cl2', '11/2026', 45.9, true, 'Luz'), conta('k4', 'cl3', '11/2026', 999, false)];
  // Perfuração de Poços (tela própria): 3 executadas e não pagas, 2 solicitadas, 2 pagas (pedido do Ricardo, 13/12/2026).
  seed.atividades.push({id: 'gp', name: 'Perfuração de Poços', demanda_secretaria_id: 'sec2', order_num: 10, extra_fields: {modulo: 'atendimentos', controle_pocos: 1}, created_at: agora, updated_at: agora});
  seed.items.push({id: 'pp1', atividade_id: 'gp', description: 'PERFURADORA SERTÃO', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {}, created_at: agora, updated_at: agora});
  [['e', 'executada', 'pendente'], ['e', 'executada', 'pendente'], ['e', 'executada', 'pendente'], ['s', 'solicitada', 'pendente'], ['s', 'solicitada', 'pendente'], ['p', 'executada', 'pago'], ['p', 'executada', 'pago']].forEach(([t, perf, pg], i) =>
    seed.subitems.push({id: 'pw' + i, item_id: 'pp1', atividade_id: 'gp', parent_id: 'pp1', parent_type: 'item', description: `SÍTIO ${t.toUpperCase()}${i}`, responsaveis: 'JOSÉ', start_date: '2026-10-1' + i, status: 'pendente', concluded: perf === 'executada' ? 1 : 0, order_num: i, extra_fields: {registro_tipo: 'poco', status_perfuracao: perf, status_pagamento: pg, valor: 0}, created_at: agora, updated_at: agora}));
  // Seguros (grupo do Controle de Contas): apólice = lançamento, veículo = subitem com "Vigência" (pedido do Ricardo, 15/12/2026).
  const dBR = n => { const d = new Date(Date.now() + n * 864e5); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
  seed.atividades.push({id: 'gseg', name: 'SEGUROS', demanda_secretaria_id: 'sec2', order_num: 11, controle_contas: 1, extra_fields: {controle_contas: 1}, created_at: agora, updated_at: agora});
  seed.items.push({id: 'ap1', atividade_id: 'gseg', description: 'FROTA EDUCAÇÃO - MAPFRE', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {}, created_at: agora, updated_at: agora},
    {id: 'ap2', atividade_id: 'gseg', description: 'FROTA SAÚDE - PORTO SEGURO', status: 'pendente', concluded: 0, order_num: 1, extra_fields: {}, created_at: agora, updated_at: agora});
  [['vs1', 'ap1', 'ÔNIBUS ESCOLAR - AAA1A11', 'AAA1A11', -400, -20], ['vs2', 'ap1', 'VAN ESCOLAR - BBB2B22', 'BBB2B22', -380, -5], ['vs3', 'ap2', 'AMBULÂNCIA - CCC3C33', 'CCC3C33', -350, 12], ['vs4', 'ap2', 'CARRO DA SAÚDE - DDD4D44', 'DDD4D44', -100, 200]]
    .forEach(([id, ap, d, placa, ini, fim], i) => seed.subitems.push({id, item_id: ap, atividade_id: 'gseg', parent_id: ap, parent_type: 'item', description: d, status: 'pendente', concluded: 0, order_num: i,
      extra_fields: {Placa: placa, 'Apólice': '21430002', Seguradora: ap === 'ap1' ? 'MAPFRE' : 'PORTO SEGURO', 'Vigência': `${dBR(ini)} a ${dBR(fim)}`}, created_at: agora, updated_at: agora}));
  // Contratos da Licitação: item do ano → subitem da secretaria → subitem do contrato com "vigencia" (data do fim).
  seed.atividades.push({id: 'glic', name: 'LICITAÇÃO', demanda_secretaria_id: 'sec2', order_num: 12, extra_fields: {}, created_at: agora, updated_at: agora});
  seed.items.push({id: 'l25', atividade_id: 'glic', description: '2025', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {}, created_at: agora, updated_at: agora});
  seed.subitems.push({id: 'lsa', item_id: 'l25', atividade_id: 'glic', parent_id: 'l25', parent_type: 'item', description: 'SEC. SAÚDE', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {}, created_at: agora, updated_at: agora});
  [['ct1', 'Aquisição de oxigênio medicinal', '049/2025', -30], ['ct2', 'Fornecimento de fraldas', '050/2025', 20], ['ct3', 'Material de limpeza', '051/2025', 300], ['ct4', 'Pregão revogado', '', null]]
    .forEach(([id, d, c, fim], i) => seed.subitems.push({id, item_id: 'l25', atividade_id: 'glic', parent_id: 'lsa', parent_type: 'subitem', description: d, status: 'pendente', concluded: 0, order_num: i + 1,
      extra_fields: {contrato: c, vigencia: fim === null ? 'Revogado' : dBR(fim), fornecedor_numero: 'Fornecedor ' + i + ' Ltda, inscrita no CNPJ 00'}, created_at: agora, updated_at: agora}));
  // Controle de Multas: cada lançamento é uma multa; prazo no "Vencimento" ou, sem ele, o prazo de defesa da observação.
  const isoD = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  seed.atividades.push({id: 'gmul', name: 'CONTROLE DE MULTAS', demanda_secretaria_id: 'sec2', order_num: 13, extra_fields: {modulo: 'frota', controle_multas: 1}, created_at: agora, updated_at: agora});
  [['mu1', 'SNM6G64', 'SAÚDE', 'Em aberto', isoD(-3), ''], ['mu2', 'RZG6F82', 'SAÚDE', 'Em aberto', '', `Notificação de autuação · PRAZO DE DEFESA ${dBR(6)}`], ['mu3', 'PGT0063', 'AGRICULTURA', 'Em aberto', isoD(80), ''], ['mu4', 'PDR8887', 'GABINETE', 'Paga', isoD(-9), '']]
    .forEach(([id, placa, sec, sit, venc, obs], i) => seed.items.push({id, atividade_id: 'gmul', description: `${placa} · multa`, status: sit === 'Paga' ? 'concluido' : 'pendente', concluded: sit === 'Paga' ? 1 : 0, order_num: i,
      extra_fields: {Placa: placa, 'Veículo': 'CARRO ' + placa, Secretaria: sec, 'Situação': sit, Valor: '130,16', Vencimento: venc, 'Infração': 'Velocidade até 20% acima', 'Órgão autuador': 'DER-PE', 'Observações': obs}, created_at: agora, updated_at: agora}));
  // Recebimento de leite (CEDOCA): o dia é um lançamento com os litros de cada produtor (15/12/2026).
  seed.atividades.push({id: 'gpr', name: 'PRODUTORES DE LEITE', demanda_secretaria_id: 'sec2', order_num: 14, extra_fields: {}, created_at: agora, updated_at: agora},
    {id: 'glt', name: 'RECEBIMENTO DE LEITE', demanda_secretaria_id: 'sec2', order_num: 15, extra_fields: {controle_leite: 1, produtores_grupo: 'gpr'}, created_at: agora, updated_at: agora});
  [['pr1', 'MARIA DA CABRA'], ['pr2', 'JOÃO BODE'], ['pr3', 'ANA DO SÍTIO']].forEach(([id, d], i) => seed.items.push({id, atividade_id: 'gpr', description: d, status: 'pendente', concluded: 0, order_num: i, extra_fields: {'Nº': i + 1}, created_at: agora, updated_at: agora}));
  seed.items.push({id: 'lt1', atividade_id: 'glt', description: 'Coleta', status: 'pendente', concluded: 0, order_num: 0, extra_fields: {Data: isoD(0), 'Preço por litro': '4,00', leite_entregas: {pr1: 10, pr2: 5}}, created_at: agora, updated_at: agora});
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(8000);

  // 1) O robô aparece, com a frase, dentro da tela e acima do rodapé.
  const fab = page.locator('.ajr-fab');
  await fab.waitFor({state: 'visible'});
  assert.equal((await page.locator('.ajr-fab-bubble').innerText()).trim(), 'PRECISA DE AJUDA?');
  const vp = page.viewportSize();
  const fb = await fab.boundingBox();
  assert.ok(fb.x >= 0 && fb.x + fb.width <= vp.width && fb.y >= 0, 'robô fora da tela');
  const footer = await page.locator('#app-footer').boundingBox();
  if (footer) assert.ok(fb.y + fb.height <= footer.y + 1, 'robô em cima do rodapé');
  assert.ok(fb.height >= 44, 'robô pequeno demais para o dedo');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-fab'))), []);
  await page.screenshot({path: `${SHOTS}/1-robo-${W}.png`});

  // 1b) Gorro de Papai Noel: liga sozinho de 1º/dez a 6/jan (horário do Recife) e some fora da época.
  const natal = await page.evaluate(() => ({
    nov30: window.pepeNatal(new Date('2026-12-01T02:30:00Z')), dez1: window.pepeNatal(new Date('2026-12-01T03:30:00Z')),
    jan6: window.pepeNatal(new Date('2027-01-06T23:00:00Z')), jan7: window.pepeNatal(new Date('2027-01-07T03:30:00Z')),
    hoje: window.pepeNatal(), gorroFab: !!document.querySelector('.ajr-fab .ajr-gorro')}));
  assert.deepEqual([natal.nov30, natal.dez1, natal.jan6, natal.jan7], [false, true, true, false], 'datas do gorro erradas');
  assert.equal(natal.gorroFab, natal.hoje, 'gorro do robô fora da época certa');

  // 2) Abre a tela própria do assistente, legível e sem rolar para o lado.
  await fab.click();
  const win = page.locator('.ajr-win');
  await win.waitFor({state: 'visible'});
  await settle(page);
  // Tela de chat: a primeira mensagem dá as boas-vindas, pergunta o que a pessoa deseja e oferece relatório.
  assert.equal((await page.locator('#ajr-title').innerText()).trim(), 'Pepe');
  const boasVindas = page.locator('.ajr-chat .ajr-msg').first();
  assert.match(await boasVindas.locator('h4').innerText(), /^(Bom dia|Boa tarde|Boa noite)/);
  assert.match(await boasVindas.innerText(), /Como posso ajudar\?[\s\S]*PDF/);
  // Pepe em tela cheia de chat (14/12/2026): a conversa é a tela principal; atalhos só na aba "⚡ Atalhos".
  assert.equal(await page.locator('.ajr-chat .ajr-quick, .ajr-chat .ajr-examples, .ajr-suggest').count(), 0, 'atalhos voltaram a aparecer na conversa');
  assert.equal(await page.locator('.ajr-tabs .ajr-tab').count(), 2, 'sem as abas Conversa e Atalhos');
  assert.equal(await page.locator('.ajr-tab[aria-selected="true"]').innerText(), '💬 Conversa');
  {
    const body = await page.locator('.ajr-body').boundingBox(), chatB = await page.locator('.ajr-chat').boundingBox(), askB = await page.locator('.ajr-ask').boundingBox();
    assert.ok(Math.abs(chatB.height - body.height) <= 2 && Math.abs(chatB.width - body.width) <= 2, 'a conversa não ocupa a tela do Pepe');
    assert.ok(askB.y + askB.height <= vp.height + 1, 'campo de escrever cortado embaixo');
  }
  await page.click('.ajr-tab[data-tab="atalhos"]');
  await page.locator('.ajr-menu').waitFor({state: 'visible'});
  assert.equal(await page.locator('.ajr-chat').isVisible(), false, 'a conversa ficou por baixo dos atalhos');
  assert.ok(await page.locator('.ajr-menu .ajr-quick .ajr-chip').count() >= 4, 'aba Atalhos sem as opções');
  assert.equal(await page.locator('.ajr-menu .ajr-chip', {hasText: 'Pedir um relatório'}).count(), 1);
  assert.ok(await page.locator('.ajr-menu .ajr-examples .ajr-ex').count() >= 2, 'aba Atalhos sem exemplos');
  {
    const ult = await page.locator('.ajr-menu .ajr-here-line').boundingBox(), menuB = await page.locator('.ajr-menu').boundingBox();
    assert.ok(ult.y >= menuB.y - 1, 'aba Atalhos mal posicionada');
  }
  await noOverflow(page, 'atalhos');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-win'))), []);
  await page.screenshot({path: `${SHOTS}/2b-atalhos-${W}.png`});
  await page.click('.ajr-tab[data-tab="chat"]');
  await page.locator('.ajr-chat').waitFor({state: 'visible'});
  // O link "Atalhos" da boas-vindas leva à aba.
  await boasVindas.locator('.ajr-link[data-tab="atalhos"]').click();
  await page.locator('.ajr-menu').waitFor({state: 'visible'});
  await page.click('.ajr-tab[data-tab="chat"]');
  const wb = await win.boundingBox();
  assert.ok(wb.width <= vp.width + 1 && wb.height <= vp.height + 1, 'assistente maior que a tela');
  if (W <= 640) assert.ok(wb.width >= vp.width - 1, 'no celular o assistente ocupa a tela inteira');
  assert.equal(await fab.evaluate(el => el.classList.contains('ajr-off')), true, 'robô continua por cima da tela do assistente');
  await noOverflow(page, 'abertura');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-win'))), []);
  await page.screenshot({path: `${SHOTS}/2-assistente-${W}.png`});

  // 3) Pergunta escrita do jeito da pessoa.
  await page.fill('.ajr-ask .ajr-campo', 'como gerar o relatório em pdf');
  await page.press('.ajr-ask .ajr-campo', 'Enter');
  await page.waitForFunction(() => /PDF/.test(document.querySelector('.ajr-chat .ajr-msg:not(.me):last-child h4')?.textContent || ''));
  await page.fill('.ajr-ask .ajr-campo', 'quero apagar um pedido');
  await page.press('.ajr-ask .ajr-campo', 'Enter');
  await page.waitForFunction(() => /excluir/i.test(document.querySelector('.ajr-chat .ajr-msg:not(.me):last-child h4')?.textContent || ''));
  await page.fill('.ajr-ask .ajr-campo', 'agricultura');
  await page.press('.ajr-ask .ajr-campo', 'Enter');
  await page.waitForFunction(() => /AGRICULTURA/.test(document.querySelector('.ajr-chat .ajr-msg:not(.me):last-child')?.textContent || ''));
  await settle(page);

  // 3b) Botão da setinha (como no celular): toda frase tem resposta, e a resposta aparece na tela.
  // Erro real de 12/12/2026: a conversa crescia para fora da tela e parecia que nada acontecia.
  const sendBtn = page.locator('.ajr-ask .send');
  const press = () => (W < 900 ? sendBtn.tap() : sendBtn.click());
  async function perguntaNoBotao(q, re) {
    const antes = await page.locator('.ajr-chat .ajr-msg').count();
    await page.fill('.ajr-ask .ajr-campo', q);
    await press();
    await page.waitForFunction(([n, src]) => {
      const ms = document.querySelectorAll('.ajr-chat .ajr-msg');
      const last = ms[ms.length - 1];
      return ms.length >= n + 2 && last && !last.querySelector('.ajr-typing') && new RegExp(src, 'i').test(last.textContent);
    }, [antes, re.source]);
    await page.waitForTimeout(500);
    const vis = await page.evaluate(() => {
      const chat = document.querySelector('.ajr-chat').getBoundingClientRect();
      const ms = document.querySelectorAll('.ajr-chat .ajr-msg');
      const r = ms[ms.length - 1].getBoundingClientRect();
      const top = Math.max(r.top, chat.top, 0), bottom = Math.min(r.bottom, chat.bottom, innerHeight);
      return {seen: bottom - top, chat: chat.height, vh: innerHeight};
    });
    assert.ok(vis.seen >= Math.min(60, vis.chat - 10), `resposta para "${q}" ficou fora da tela: ` + JSON.stringify(vis));
    assert.equal(await page.inputValue('.ajr-ask .ajr-campo'), '', 'a caixa de pergunta não foi limpa');
  }
  await perguntaNoBotao('solicitação de luminária', /Entendi|Achei|registrar/);
  await perguntaNoBotao('solicitação de estrada', /registrar/);
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child [data-create]', {hasText: 'ESTRADAS'}).count() >= 1, 'pedido sem o grupo para lançar');
  await perguntaNoBotao('xyzabc qualquer coisa', /Entendi/);
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-btn', {hasText: 'Procurar'}).count() >= 1, 'sem caminho quando não sabe responder');
  await perguntaNoBotao('obrigado', /Por nada/);
  await perguntaNoBotao('oi', /Que bom ter você/);
  // Resultado bem destacado: cartão com faixa colorida e botão "Abrir" cheio.
  await perguntaNoBotao('estradas', /Achei/);
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-res-head h4').count() === 1, 'resultado sem destaque');
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-hit [data-rel="grupo"]').count() >= 1, 'grupo encontrado sem "📊 Relatório"');
  await page.locator('.ajr-chat .ajr-msg:last-child .ajr-hit [data-rel="grupo"]').first().click();
  await page.locator('.ajr-chat .ajr-msg:last-child .ajr-rel').waitFor({timeout: 5000});
  assert.equal(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-rel .ajr-kpi').count(), 4, 'chip "📊 Relatório" não abriu o relatório do grupo');
  // Regra da busca (14/12/2026): a palavra faz parte do nome de um grupo ("estrada" → MANUTENÇÃO DE ESTRADAS),
  // então o grupo vem primeiro, antes dos lançamentos.
  await perguntaNoBotao('estrada', /Achei/);
  const heads = await page.locator('.ajr-chat .ajr-msg:last-child .ajr-found-h').allInnerTexts();
  assert.match(heads[0] || '', /Grupos e áreas com esse nome/, '"estrada": o grupo não veio primeiro: ' + JSON.stringify(heads));
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-place', {hasText: 'MANUTENÇÃO DE ESTRADAS'}).first().isVisible(), 'grupo sem destaque');
  // Pepe esperto (14/12/2026): erro de digitação procura a palavra certa e avisa "Você quis dizer".
  await perguntaNoBotao('estradaz', /Você quis dizer/);
  assert.match(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-didyou').innerText(), /estradas/i, '"estradaz" não virou "estradas"');
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-place', {hasText: 'MANUTENÇÃO DE ESTRADAS'}).count() >= 1, '"estradaz" não achou o grupo');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  // Qualquer palavra mostra na hora tudo onde ela aparece (13/12/2026): "João" está só num campo do lançamento.
  await perguntaNoBotao('João', /Achei/);
  const achado = page.locator('.ajr-chat .ajr-msg:last-child .ajr-found .ajr-place', {hasText: 'ESTRADA DO SÍTIO RIACHO'});
  assert.equal(await achado.count(), 1, '"João" não mostrou o lançamento onde aparece');
  assert.match(await achado.locator('.ajr-found-in').innerText(), /Solicitante:.*João/, 'não mostrou onde a palavra apareceu');
  assert.ok(await achado.locator('mark').count() >= 1, 'palavra sem destaque');
  assert.equal(await page.locator('.ajr-chat .ajr-msg:last-child', {hasText: 'Não achei uma área'}).count(), 0);
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  await page.screenshot({path: `${SHOTS}/busca-tudo-${W}.png`});
  // Palavras soltas em qualquer ordem, sem acento nem maiúscula, em TODAS as partes do site (13/12/2026):
  // a tela não tem "João … Neto", então o Pepe pergunta ao banco e mostra o que ele achou, o nome igual primeiro.
  await page.evaluate(() => { globalThis.__fakeRpc = {pms_busca_site: a => (a.p_termos.includes('nheto')
    ? {linhas: [], parecidas: {nheto: ['neto']}}
    : a.p_termos.includes('neto') && a.p_termos.includes('joao')
      ? {linhas: [{fonte: 'plano_itens', row: {id: 'pl1', descricao: 'Visita de João da Silva Ferreira Neto', _ano: 2027}},
          {fonte: 'efetivos_rh', row: {id: 'rh1', atividade_id: 'g9', nome: 'João da Silva Ferreira Neto'}},
          {fonte: 'contatos', row: {id: 'c1', nome: 'JOÃO NETO'}}], parecidas: {}}
      : {linhas: [], parecidas: {}})}; });
  for (const q of ['João Neto', 'joao neto', 'NETO JOAO']) {
    await perguntaNoBotao(q, /Achei/);
    const ult = page.locator('.ajr-chat .ajr-msg:last-child');
    assert.ok(await ult.locator('.ajr-place', {hasText: 'João da Silva Ferreira Neto'}).count() >= 1, `"${q}" não achou "João da Silva Ferreira Neto"`);
    assert.match(await ult.locator('.ajr-found-h').first().innerText(), /Contato/, `"${q}": o nome igual não veio primeiro`);
    assert.ok(await ult.locator('.ajr-found-h', {hasText: 'Plano anual'}).count() === 1, `"${q}": plano anual não entrou`);
  }
  await perguntaNoBotao('jhoao nheto', /Procurei em tudo/);
  assert.ok(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-chip', {hasText: 'neto'}).count() >= 1, 'sem sugestão de palavra parecida');
  assert.equal(await page.locator('.ajr-chat .ajr-msg:last-child', {hasText: 'Não consegui entender'}).count(), 0);
  await page.evaluate(() => { delete globalThis.__fakeRpc; });
  await page.fill('.ajr-ask .ajr-campo', '   ');
  await press();
  await page.locator('.ajr-ask-hint').waitFor({state: 'visible'});
  await page.fill('.ajr-ask .ajr-campo', 'a');
  await page.locator('.ajr-ask-hint').waitFor({state: 'detached'});
  await page.fill('.ajr-ask .ajr-campo', '');
  await settle(page);
  await noOverflow(page, 'conversa');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-win'))), []);
  await page.screenshot({path: `${SHOTS}/3-conversa-${W}.png`});

  // 3c) Relatório no chat: resumo visual na hora e o PDF do próprio site (com o timbre) entregue ali mesmo, sem baixar sozinho.
  let baixou = false;
  page.on('download', () => { baixou = true; });
  await perguntaNoBotao('relatório de manutenção de estradas', /RELATÓRIO PRONTO/);
  const rel = page.locator('.ajr-chat .ajr-msg:last-child .ajr-rel');
  assert.match(await rel.locator('h4').innerText(), /MANUTENÇÃO DE ESTRADAS/);
  assert.equal(await rel.locator('.ajr-kpi').count(), 4, 'relatório sem os números grandes');
  assert.match(await rel.locator('.ajr-rel-frase').innerText(), /2 pedidos/);
  await settle(page);
  await noOverflow(page, 'relatório');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  await page.screenshot({path: `${SHOTS}/3b-relatorio-${W}.png`});
  await perguntaNoBotao('pendentes de manutenção de estradas em pdf', /Preparando o PDF|PDF PRONTO/);
  await page.waitForFunction(() => /PDF PRONTO/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 15000});
  const arq = page.locator('.ajr-chat .ajr-msg:last-child .ajr-file');
  assert.match(await arq.innerText(), /\.pdf/i);
  const href = await page.locator('.ajr-chat .ajr-msg:last-child a.ajr-btn').first().getAttribute('href');
  assert.match(href || '', /^blob:/, 'PDF sem link para abrir');
  const tam = await page.evaluate(async u => (await (await fetch(u)).blob()).size, href);
  assert.ok(tam > 2000, 'PDF vazio: ' + tam);
  assert.equal(baixou, false, 'o PDF baixou sozinho em vez de aparecer no chat');
  assert.equal(await page.evaluate(() => typeof window.jspdf.jsPDF.API), 'object', 'gerador de PDF do site não voltou ao normal');
  await settle(page);
  await noOverflow(page, 'pdf no chat');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  await page.screenshot({path: `${SHOTS}/3c-pdf-${W}.png`});
  // Antes do PDF não aparece mais o quadro do relatório (14/12/2026): só o aviso do PDF, com o filtro aplicado.
  assert.doesNotMatch(await page.locator('.ajr-chat .ajr-msg:last-child').innerText(), /RELATÓRIO PRONTO/, 'o quadro do relatório voltou antes do PDF');
  assert.equal(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-kpi').count(), 0, 'números do relatório antes do PDF');
  // Teclado depois de um PDF: tocar de novo no campo deixa o campo à vista (sem a barra de senha/cartão do navegador).
  assert.equal(await page.locator('.ajr-ask .ajr-campo').evaluate(el => el.tagName), 'TEXTAREA', 'campo voltou a ser input (traz a barra de preenchimento do navegador)');
  await page.locator('.ajr-ask .ajr-campo').focus();
  await page.waitForTimeout(250);
  {
    const askB = await page.locator('.ajr-ask').boundingBox();
    assert.ok(askB && askB.y + askB.height <= vp.height + 1, 'campo de escrever fora da tela depois do PDF: ' + JSON.stringify(askB));
  }
  await page.locator('.ajr-ask .ajr-campo').evaluate(el => el.blur());
  // "👁️ Ver o PDF" abre em OUTRA ABA (pdf.html?id=…), com o PDF guardado no aparelho:
  // se o navegador reabrir a aba depois, o PDF continua lá (antes ficava uma aba "blob:" em branco).
  assert.equal(await page.locator('.ajr-chat a[target="_blank"]').count(), 0, 'link solto para aba "blob:"');
  const [aba] = await Promise.all([
    page.context().waitForEvent('page', {timeout: 15000}),
    page.locator('.ajr-chat .ajr-msg:last-child [data-rel="ver"]').click()
  ]);
  await aba.waitForLoadState('domcontentloaded');
  assert.match(aba.url(), /\/pdf\.html\?id=[a-z0-9]+$/, 'aba do PDF com endereço errado: ' + aba.url());
  await aba.setViewportSize(vp);
  await aba.waitForFunction(() => document.querySelectorAll('.pdfv-pages canvas').length >= 1, null, {timeout: 25000});
  const cv = await aba.locator('.pdfv-pages canvas').first().boundingBox();
  assert.ok(cv.width >= Math.min(260, vp.width - 40) && cv.x >= -1 && cv.x + cv.width <= vp.width + 1, 'página do PDF fora da tela: ' + JSON.stringify(cv));
  assert.match(await aba.locator('.pdfv-tit').innerText(), /\.pdf[\s\S]*página/i);
  assert.match(await aba.title(), /\.pdf/i, 'aba do PDF sem o nome do arquivo');
  assert.ok(await aba.locator('.pdfv-bar a[download]').count(), 'sem botão Baixar');
  assert.ok(await aba.locator('.pdfv [data-pdfv="site"]').count(), 'sem botão de voltar ao site');
  // Botões da barra com texto escrito e visíveis no celular (14/12/2026): Voltar, Baixar, Compartilhar.
  for (const [sel, txt] of [['.pdfv [data-pdfv="site"]', 'Voltar'], ['.pdfv-bar a[download]', 'Baixar']]) {
    const b = aba.locator(sel).first();
    assert.ok(await b.isVisible(), 'botão escondido: ' + txt);
    assert.match(await b.innerText(), new RegExp(txt), 'botão sem o texto ' + txt);
    const bb = await b.boundingBox();
    assert.ok(bb.height >= 44 && bb.x >= -1 && bb.x + bb.width <= vp.width + 1, 'botão ' + txt + ' fora da tela ou pequeno: ' + JSON.stringify(bb));
  }
  // Zoom de verdade (14/12/2026): botões − 100% + sempre à mostra; a página cresce e fica nítida.
  assert.ok(await aba.locator('.pdfv-lupa [data-pdfv="mais"]').isVisible(), 'sem o botão + de zoom');
  await aba.locator('.pdfv-lupa [data-pdfv="mais"]').click();
  await aba.locator('.pdfv-lupa [data-pdfv="mais"]').click();
  await aba.waitForFunction(() => /156%/.test(document.querySelector('.pdfv-lupa .pct').textContent), null, {timeout: 5000});
  const cv2 = await aba.locator('.pdfv-pages canvas').first().boundingBox();
  assert.ok(cv2.width > cv.width * 1.4, 'o zoom não aumentou a página: ' + JSON.stringify([cv, cv2]));
  await aba.waitForFunction(() => { const c = document.querySelector('.pdfv-pages canvas'); return c.width >= parseFloat(c.style.width) * Math.min(devicePixelRatio, 3) * .9; }, null, {timeout: 15000});
  assert.ok(await aba.evaluate(() => { const b = document.querySelector('.pdfv-pages'); return b.scrollWidth > b.clientWidth; }), 'com zoom não dá para arrastar para os lados');
  await aba.locator('.pdfv-lupa .pct').click();
  await aba.waitForFunction(() => /100%/.test(document.querySelector('.pdfv-lupa .pct').textContent), null, {timeout: 5000});
  assert.deepEqual(await aba.evaluate(() => window.__contrastAudit ? window.__contrastAudit(document.querySelector('.pdfv')) : []), []);
  await aba.screenshot({path: `${SHOTS}/3c2-ver-pdf-${W}.png`});
  // Reabrir a aba (como o navegador faz ao restaurar): o PDF aparece de novo.
  await aba.reload();
  await aba.waitForFunction(() => document.querySelectorAll('.pdfv-pages canvas').length >= 1, null, {timeout: 25000});
  // Endereço de um PDF que não existe mais: mensagem clara com volta ao site.
  // Voltar (14/12/2026): FECHA a aba do PDF e a pessoa cai na aba do site que já estava aberta.
  // Nunca abre o site de novo dentro da aba do PDF (ficavam duas abas do site).
  const semPdf = aba.url().replace(/id=[a-z0-9]+$/, 'id=naoexiste');
  await Promise.all([aba.waitForEvent('close', {timeout: 8000}), aba.locator('.pdfv [data-pdfv="site"]').click()]);
  assert.ok(aba.isClosed(), 'Voltar não fechou a aba do PDF');
  assert.ok(!/pdf\.html/.test(page.url()), 'a aba do site saiu do site');
  // Aba que o navegador não deixa fechar (aberta à mão): explica como fechar, sem abrir o site por cima.
  const solta = await page.context().newPage();
  await solta.setViewportSize(vp);
  await solta.goto(semPdf);
  await solta.evaluate(() => { history.pushState({}, '', location.href); window.close = () => {}; });
  await solta.waitForFunction(() => /não está mais neste aparelho/.test(document.body.textContent), null, {timeout: 30000});
  await solta.locator('[data-volta]').click();
  await solta.waitForSelector('.pdfv-sair', {timeout: 5000});
  assert.match(await solta.locator('.pdfv-sair').innerText(), /Feche esta aba/);
  assert.match(solta.url(), /pdf\.html/, 'Voltar abriu o site dentro da aba do PDF');
  assert.deepEqual(await solta.evaluate(() => window.__contrastAudit ? window.__contrastAudit(document.querySelector('.pdfv-sair')) : []), []);
  await solta.locator('.pdfv-sair [data-sair="ok"]').click();
  assert.equal(await solta.locator('.pdfv-sair').count(), 0, 'Entendi não fechou o aviso');
  await solta.close();
  assert.ok(await page.locator('.ajr-win').isVisible(), 'abrir o PDF fechou o Pepe');
  assert.equal(baixou, false, 'Ver o PDF baixou o arquivo');
  // 3d) Contas: "relatório das contas pagas e a pagar de Henrique Dias" traz o resumo e o PDF de contas ali no chat.
  await perguntaNoBotao('Relatório PDF das contas pagas e a pagar de Henrique dias', /Preparando o PDF|PDF PRONTO/);
  await page.waitForFunction(() => /PDF PRONTO/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 15000});
  // O PDF chega sem o quadro do relatório antes; o resumo continua na linha do PDF.
  const infoC = await page.locator('.ajr-chat .ajr-msg:last-child').innerText();
  assert.doesNotMatch(infoC, /RELATÓRIO DE CONTAS/, 'o quadro de contas voltou antes do PDF');
  assert.match(infoC, /3 contas/);
  assert.match(infoC, /R\$\s?166,40 pagos/);
  assert.match(infoC, /R\$\s?130,00 a pagar/);
  // Pedido "no chat" (sem PDF) mostra o relatório completo de contas com os lugares.
  const relC = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.ajudaRelatorio.responder('relatório das contas pagas e a pagar de Henrique dias aqui no chat')?.html || ''; return d.textContent; });
  assert.match(relC, /HENRIQUE DIAS/, 'contas: sem o lugar pedido');
  assert.match(relC, /USF HENRIQUE DIAS/);
  assert.match(relC, /CEMITÉRIO DE HENRIQUE DIAS/);
  assert.doesNotMatch(relC, /USF CENTRO/, 'contas: entrou local que não foi pedido');
  assert.match(relC, /3 contas/);
  assert.match(relC, /R\$\s?166,40/, 'contas: total pago errado');
  assert.match(relC, /R\$\s?130,00/, 'contas: total a pagar errado');
  assert.doesNotMatch(relC, /fica na tela de Contas/, 'contas: voltou a mandar para outra tela');
  const arqC = page.locator('.ajr-chat .ajr-msg:last-child .ajr-file');
  assert.match(await arqC.innerText(), /RELATORIO-CONTAS-HENRIQUE-DIAS.*\.pdf/i);
  const hrefC = await page.locator('.ajr-chat .ajr-msg:last-child a.ajr-btn').first().getAttribute('href');
  assert.ok(await page.evaluate(async u => (await (await fetch(u)).blob()).size, hrefC) > 2000, 'PDF de contas vazio');
  assert.equal(baixou, false, 'o PDF de contas baixou sozinho');
  assert.equal(await page.evaluate(() => typeof window.jspdf.jsPDF.API), 'object');
  // 3d2) Seguros vencidos (o chefe do Ricardo pediu e o Pepe disse "não achei", 15/12/2026): agora vem o PDF da vigência.
  await perguntaNoBotao('PDF dos seguros vencidos', /Preparando o PDF|PDF PRONTO/);
  await page.waitForFunction(() => /PDF PRONTO|Não consegui montar/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 20000});
  const infoS = await page.locator('.ajr-chat .ajr-msg:last-child').innerText();
  assert.match(infoS, /PDF PRONTO/, 'seguros: o PDF não saiu');
  assert.doesNotMatch(infoS, /Não achei/, 'seguros: voltou o "não achei"');
  assert.match(infoS, /Situação da vigência: Vencidos/, 'seguros: o filtro não aparece');
  assert.match(infoS, /2 veículos estão com o seguro vencido, em 1 apólice/);
  assert.match(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-file').innerText(), /SEGUROS-VENCIDOS-.*\.pdf/);
  const hrefS = await page.locator('.ajr-chat .ajr-msg:last-child a.ajr-btn').first().getAttribute('href');
  assert.ok(await page.evaluate(async u => (await (await fetch(u)).blob()).size, hrefS) > 2000, 'PDF de seguros vazio');
  // multas vencidas pelo chat: o PDF sai com os filtros no topo
  await perguntaNoBotao('PDF das multas vencidas', /Preparando o PDF|PDF PRONTO/);
  await page.waitForFunction(() => /PDF PRONTO|Não consegui montar/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 20000});
  const infoM = await page.locator('.ajr-chat .ajr-msg:last-child').innerText();
  assert.match(infoM, /PDF PRONTO/, 'multas: o PDF não saiu');
  assert.match(infoM, /Situação: Vencidas/, 'multas: o filtro não aparece');
  assert.match(await page.locator('.ajr-chat .ajr-msg:last-child .ajr-file').innerText(), /MULTAS-VENCIDAS-.*\.pdf/);
  const seg = q => page.evaluate(t => { const r = window.ajudaRelatorio.responder(t); const d = document.createElement('div'); d.innerHTML = r?.html || ''; return d.textContent; }, q);
  for (const q of ['seguro vencido', 'seguros vencidos aqui no chat', 'apólices vencidas', 'relatório da vigência dos seguros']) assert.doesNotMatch(await seg(q), /Não achei “/, `seguros: "${q}" não foi entendido`);
  assert.match(await seg('seguros a vencer no chat'), /1 veículo tem o seguro vencendo nos próximos 30 dias/);
  assert.match(await seg('seguros vencidos da educação no chat'), /2 veículos estão com o seguro vencido/);
  assert.match(await seg('seguros vencidos da saúde no chat'), /Nenhum veículo com seguro vencido nessa busca/);
  assert.match(await seg('seguro da frota no chat'), /4 veículos em 2 apólices: 2 vencidos, 1 a vencer em 30 dias e 1 em dia/);
  assert.match(await seg('seguros em dia no chat'), /1 veículo está com o seguro em dia/);
  assert.match(await seg('seguros vencidos do xyzw no chat'), /Não achei “xyzw” no nome das apólices/);
  // Contratos (varredura do site, 15/12/2026): "contratos vencidos" também sai.
  assert.match(await seg('contratos vencidos no chat'), /1 contrato está vencido, em 1 secretaria/);
  // multas: vencidas, a vencer (o prazo de defesa conta), por secretaria; pagas ficam de fora
  assert.match(await seg('multas vencidas no chat'), /1 multa está vencida, em 1 secretaria/);
  assert.match(await seg('multas a vencer no chat'), /1 multa vence nos próximos 30 dias/);
  assert.match(await seg('multas em aberto no chat'), /3 multas em aberto em 2 secretarias .*1 vencida, 1 a vencer em 30 dias e 1 no prazo/);
  assert.match(await seg('multas da agricultura no chat'), /1 multa em aberto em 1 secretaria/);
  assert.doesNotMatch(await seg('multas vencidas no chat'), /PDR8887/);
  assert.match(await seg('contratos a vencer no chat'), /1 contrato vence nos próximos 30 dias/);
  // Leite recebido (o Pepe sabe tudo do site, 15/12/2026): quinzena, mês e o PDF da própria tela.
  assert.match(await seg('leite desta quinzena'), /15 L recebidos em 1 dia .*R\$\s?60,00 a pagar, 2 de 3 produtores entregaram/);
  assert.match(await seg('quanto leite recebemos este mês'), /15 L recebidos em 1 dia/);
  assert.doesNotMatch(await seg('leite desta quinzena'), /Não achei/);
  await perguntaNoBotao('PDF do leite desta quinzena', /Preparando o PDF|PDF PRONTO|RECEBIMENTO DE LEITE/);
  await page.waitForFunction(() => /PDF PRONTO|Não consegui montar/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 20000});
  assert.match(await page.locator('.ajr-chat .ajr-msg:last-child').innerText(), /PDF PRONTO/, 'leite: o PDF não saiu');
  // Ajuda de todas as telas especiais (o mesmo mapa do Telegram, js/pepe-telas.js)
  for (const [q, id] of [['onde fica a auditoria da defesa civil', 'auditoria'], ['controle de extintores validade', 'extintores'], ['recebimento de leite produtores', 'leite'],
    ['locais de captação de água', 'agua'], ['multas e seguros dos veículos da frota', 'frota'], ['licitações e contratos', 'licitacoes']])
    assert.ok((await page.evaluate(t => window.ajudaRobo.answer(t), q)).includes(id), `ajuda: "${q}" não trouxe a tela ${id}`);
  assert.ok(await page.evaluate(() => window.pepeTelas.TELAS.length >= 17), 'mapa das telas do Pepe não carregou');

  assert.match(await seg('vigência dos contratos no chat'), /3 contratos em 1 secretaria: 1 vencido, 1 a vencer em 30 dias e 1 em dia/);
  assert.match(await seg('licitações vencidas no chat'), /1 contrato está vencido/);
  // Quando não acha: diz onde procurou e oferece o mais parecido (nunca só "não achei entre os grupos").
  const na = await seg('relatório de oxigênio');
  assert.match(na, /Procurei “oxigênio” nos nomes dos grupos/);
  assert.match(na, /LICITAÇÃO/);
  assert.doesNotMatch(await seg('relatório de zzqxw'), /entre os grupos que você pode ver/);
  assert.match(await seg('relatório de zzqxw'), /Procurei nos nomes dos grupos/);
  // só as a pagar
  const soPend = await page.evaluate(() => window.ajudaRelatorio.responder('contas a pagar de henrique dias')?.html || '');
  assert.match(soPend, /Só as a pagar/);
  assert.match(soPend, /1 conta/);
  // lugar que não existe: diz onde procurou e sugere
  const nada = await page.evaluate(() => window.ajudaRelatorio.responder('relatório das contas de henrique diaz')?.html || '');
  assert.match(nada, /Não achei contas|Será um destes/);
  await settle(page);
  await noOverflow(page, 'contas no chat');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  await page.screenshot({path: `${SHOTS}/3d-contas-${W}.png`});
  // 3e) Poços: "PDF de poços perfurados e não pagos" traz SÓ as executadas com pagamento pendente, e o filtro
  //     aparece no topo do chat e do PDF com os nomes dos filtros da tela de poços.
  // Grava os textos escritos no PDF: embrulha cada documento novo (o jsPDF copia API.* por cima dos métodos internos, então não dá para trocar API.text).
  await page.evaluate(() => { const J = window.jspdf, O = J.jsPDF; window.__pdfTextos = []; window.__pdfTextoOrig = O; function T(...a) { const d = new O(...a), t = d.text.bind(d); d.text = (x, ...r) => { window.__pdfTextos.push([].concat(x).join(' ')); return t(x, ...r); }; return d; } T.prototype = O.prototype; Object.keys(O).forEach(k => { try { T[k] = O[k]; } catch (_) {} }); T.API = O.API; J.jsPDF = T; });
  {
    // O PDF dos poços é o da tela de poços (brasão, cartões, tabela): pode levar mais que as respostas de texto.
    const erros = [];
    page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
    page.on('pageerror', e => erros.push(String(e && e.message || e)));
    await page.fill('.ajr-ask .ajr-campo', 'PDF de poços perfurados e não pagos');
    await press();
    try {
      await page.waitForFunction(() => /PDF PRONTO|Não consegui montar/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''), null, {timeout: 30000});
    } catch (e) { e.message += ' | últimas mensagens: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ajr-chat .ajr-msg')].slice(-3).map(m => m.textContent.replace(/\s+/g, ' ').slice(0, 300)))) + ' | erros: ' + JSON.stringify(erros.slice(-5)); throw e; }
    const ult = await page.evaluate(() => document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || '');
    assert.match(ult, /PDF PRONTO/, 'poços: o PDF não saiu. Erros: ' + JSON.stringify(erros.slice(-5)));
  }
  const relP = await page.evaluate(() => [...document.querySelectorAll('.ajr-chat .ajr-msg')].reverse().find(m => /Perfuração de Poços/.test(m.textContent) && /Filtro/.test(m.textContent))?.textContent || '');
  assert.match(relP, /Filtro:\s*Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente/, 'poços: filtro no topo do chat');
  assert.match(relP, /3 perfurações/, 'poços: quantidade errada');
  assert.doesNotMatch(relP, /SÍTIO S|SÍTIO P/, 'poços: entrou solicitada ou paga');
  const textosPdf = await page.evaluate(() => { const t = window.__pdfTextos; window.jspdf.jsPDF = window.__pdfTextoOrig; return t.join('\n'); });
  assert.match(textosPdf, /RELATÓRIO DE PERFURAÇÃO DE POÇOS/, 'poços: não usou o PDF da tela de poços');
  assert.match(textosPdf, /Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente/, 'poços: filtro no topo do PDF');
  assert.match(textosPdf, /SÍTIO E0/); assert.match(textosPdf, /SÍTIO E2/);
  assert.doesNotMatch(textosPdf, /SÍTIO S3|SÍTIO S4|SÍTIO P5|SÍTIO P6/, 'poços: PDF com perfuração fora do filtro');
  const arqP = page.locator('.ajr-chat .ajr-msg:last-child .ajr-file');
  assert.match(await arqP.innerText(), /RELATORIO-POCOS.*\.pdf/i);
  assert.equal(baixou, false, 'o PDF de poços baixou sozinho');
  assert.equal(await page.evaluate(() => typeof window.jspdf.jsPDF.API), 'object');
  await settle(page);
  await noOverflow(page, 'poços no chat');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-chat .ajr-msg:last-child'))), []);
  await page.screenshot({path: `${SHOTS}/3e-pocos-${W}.png`});
  // "📊 Pedir um relatório" pergunta de onde, com opções em botões.
  await page.click('.ajr-tab[data-tab="atalhos"]');
  await page.locator('.ajr-menu [data-ajr="rel"]').click();
  await page.waitForFunction(() => /De qual lugar/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''));
  await page.locator('.ajr-chat .ajr-msg:last-child [data-rel="alvo"]', {hasText: 'MANUTENÇÃO DE ESTRADAS'}).click();
  await page.waitForFunction(() => /RELATÓRIO PRONTO/.test(document.querySelector('.ajr-chat .ajr-msg:last-child')?.textContent || ''));

  // 3f) Mesmo Pepe do Telegram (Ricardo, 14/12/2026: "é o mesmo robô"): o pedido de gráfico vai ao Pepe do servidor
  //     com o login do site, e o PDF do gráfico, a legenda e os botões aparecem aqui no chat.
  {
    const pedidos = [];
    const pdfMin = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64');
    await page.route('**/functions/v1/telegram-bot', async route => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({status: 204});
      const corpo = JSON.parse(req.postData() || '{}'); pedidos.push({corpo, h: req.headers()});
      const base = 9000 + pedidos.length * 10;
      const msgs = /tudo bem/i.test(corpo.text || '') ? [{tipo: 'texto', id: base + 1, html: 'Tudo ótimo por aqui! 😊 Quer que eu busque algum relatório para você?'}]
        : corpo.data
        ? [{tipo: 'texto', id: corpo.message_id, html: '🥧 Gerando em <b>pizza</b>…'}, {tipo: 'arquivo', id: base + 2, nome: 'grafico-pizza.pdf', mime: 'application/pdf', b64: pdfMin, legenda: '📄 <b>Valor das contas por secretaria</b>'}]
        : [{tipo: 'texto', id: base + 1, html: '📊 <b>Valor das contas por localidade e secretaria</b>\n🔎 Contas · Todas\n<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>'},
           {tipo: 'arquivo', id: base + 2, nome: 'grafico-barras.pdf', mime: 'application/pdf', b64: pdfMin, legenda: '📄 <b>Valor das contas por localidade e secretaria</b>\n36 contas · R$ 12.300,00',
            kb: [[{text: '🥧 Em pizza', callback_data: 'gf:pz'}, {text: '📄 Abrir PDF', url: 'https://x.supabase.co/functions/v1/telegram-bot?pdf=1'}]]}];
      return route.fulfill({contentType: 'application/json', body: JSON.stringify({ok: true, msgs, espera: false})});
    });
    await page.fill('.ajr-ask .ajr-campo', 'gráfico de barras dos custos de contas por localidade e secretaria');
    await page.press('.ajr-ask .ajr-campo', 'Enter');
    await page.waitForFunction(() => /grafico-barras\.pdf/.test(document.querySelector('.ajr-chat')?.textContent || ''), null, {timeout: 10000});
    assert.equal(pedidos.length, 1, 'o pedido de gráfico não foi ao Pepe do servidor');
    assert.equal(pedidos[0].corpo.text, 'gráfico de barras dos custos de contas por localidade e secretaria');
    assert.equal(pedidos[0].h['x-pms-site'], '1'); assert.equal(pedidos[0].h.authorization, 'Bearer fake', 'sem o login do site');
    const txt = await page.locator('.ajr-chat').innerText();
    assert.match(txt, /Valor das contas por localidade e secretaria/); assert.match(txt, /36 contas · R\$ 12\.300,00/);
    assert.equal(await page.evaluate(() => window.__xss || 0), 0, 'texto do servidor executou código');
    assert.equal(await page.locator('.ajr-chat a[href*="?pdf="]').count(), 0, 'botão "Abrir PDF" do Telegram apareceu no site');
    await settle(page);
    await noOverflow(page, 'gráfico do Pepe');
    for (const m of await page.locator('.ajr-chat .ajr-msg').all()) if (/grafico-barras|localidade e secretaria/.test(await m.textContent())) assert.deepEqual(await m.evaluate(el => window.__contrastAudit(el)), []);
    await page.screenshot({path: `${SHOTS}/3f-grafico-pepe-${W}.png`});
    // O PDF do gráfico também abre em outra aba que guarda o PDF.
    const [abaG] = await Promise.all([page.context().waitForEvent('page', {timeout: 15000}), page.locator('.ajr-chat [data-pepe-ver]').last().click()]);
    await abaG.waitForLoadState('domcontentloaded');
    assert.match(abaG.url(), /\/pdf\.html\?id=/);
    await abaG.waitForFunction(() => document.querySelectorAll('.pdfv-pages canvas').length >= 1, null, {timeout: 25000});
    await abaG.close();
    // tocar num botão do Pepe manda o mesmo código do Telegram e troca a mensagem no lugar
    await page.locator('.ajr-chat button[data-pepe="gf:pz"]').click();
    await page.waitForFunction(() => /grafico-pizza\.pdf/.test(document.querySelector('.ajr-chat')?.textContent || ''), null, {timeout: 10000});
    assert.deepEqual(pedidos[1].corpo, {data: 'gf:pz', message_id: 9012});
    assert.match(await page.locator('.ajr-chat').innerText(), /Gerando em pizza/);
    // pergunta de "como usar" continua com a ajuda do próprio site
    await page.fill('.ajr-ask .ajr-campo', 'como gerar o relatório em pdf');
    await page.press('.ajr-ask .ajr-campo', 'Enter');
    await page.waitForTimeout(900);
    assert.equal(pedidos.length, 2, '"como gerar o relatório" foi ao servidor');
    // IA grátis (Ricardo, 15/12/2026): com a IA ligada, conversa vai ao Pepe do servidor; ajuda de "como fazer" e assunto da
    // Secretaria da Mulher continuam no site (a Mulher nunca vai para a IA).
    await page.evaluate(() => window.pepeBot._iaTeste(true));
    await page.fill('.ajr-ask .ajr-campo', 'tudo bem, Pepe?');
    await page.press('.ajr-ask .ajr-campo', 'Enter');
    await page.waitForFunction(() => /Tudo ótimo por aqui/.test(document.querySelector('.ajr-chat')?.textContent || ''), null, {timeout: 10000});
    assert.equal(pedidos.length, 3); assert.equal(pedidos[2].corpo.text, 'tudo bem, Pepe?');
    await page.fill('.ajr-ask .ajr-campo', 'como gerar o relatório em pdf');
    await page.press('.ajr-ask .ajr-campo', 'Enter');
    await page.waitForTimeout(700);
    await page.fill('.ajr-ask .ajr-campo', 'quero ver as mulheres atendidas pela rede');
    await page.press('.ajr-ask .ajr-campo', 'Enter');
    await page.waitForTimeout(900);
    assert.equal(pedidos.length, 3, 'ajuda ou assunto da Mulher foi para o Pepe com IA');
    await page.evaluate(() => window.pepeBot._iaTeste(false));
    await page.unroute('**/functions/v1/telegram-bot');
  }

  // 4) "Ir direto para": filtra e leva à tela.
  await page.click('.ajr-tab[data-tab="atalhos"]');
  await page.locator('.ajr-menu [data-tab="ir"]').click();
  await page.waitForFunction(() => document.querySelector('.ajr-win').dataset.tab === 'ir');
  assert.ok(await page.locator('.ajr-side .ajr-back').isVisible(), 'sem "Voltar à conversa"');
  await page.fill('.ajr-side .ajr-filter', 'mapa');
  await page.locator('.ajr-side .ajr-place', {hasText: 'Mapa geral'}).first().click();
  await page.locator('.ajr-ov').waitFor({state: 'hidden'});
  await page.waitForFunction(() => window.__currentView === 'map' || /map/.test(location.hash));

  // 5) Dicas desta tela + destaque do botão, num grupo.
  await page.evaluate(() => window.openActivity('a1'));
  await page.waitForSelector('.activity-create-primary', {state: 'visible'});
  await page.waitForTimeout(400);
  await fab.click();
  await page.click('.ajr-tab[data-tab="atalhos"]');
  await page.click('.ajr-menu [data-ajr="dicas"]');
  const dica = page.locator('.ajr-chat .ajr-btn', {hasText: 'Criar item'}).last();
  await dica.click();
  const ring = page.locator('.ajr-spot');
  await ring.waitFor({state: 'visible'});
  await settle(page);
  const tip = await page.locator('.ajr-spot-tip').boundingBox();
  assert.ok(tip.x >= 0 && tip.x + tip.width <= vp.width + 1 && tip.y >= 0 && tip.y + tip.height <= vp.height + 1, 'explicação fora da tela');
  const target = await page.locator('.activity-create-primary').first().boundingBox();
  const rb = await ring.boundingBox();
  assert.ok(rb.x <= target.x && rb.y <= target.y && rb.x + rb.width >= target.x + target.width, 'destaque não está em volta do botão');
  assert.deepEqual(await page.evaluate(() => window.__contrastAudit(document.querySelector('.ajr-spot-tip'))), []);
  await page.screenshot({path: `${SHOTS}/4-destaque-${W}.png`});
  await page.click('.ajr-spot-tip [data-spot="ok"]');
  await ring.waitFor({state: 'detached'});

  // 6) Tour da tela anda e termina.
  await fab.click();
  await page.click('.ajr-tab[data-tab="atalhos"]');
  await page.locator('.ajr-menu [data-ajr="tour"]').click();
  await page.locator('.ajr-spot-tip').waitFor({state: 'visible'});
  await page.click('.ajr-spot-tip [data-spot="next"]');
  await page.locator('.ajr-spot-tip').waitFor({state: 'visible'});
  await page.keyboard.press('Escape');
  await page.locator('.ajr-spot').waitFor({state: 'detached'});

  // 7) Some quando outra janela está aberta por cima (menu do celular).
  await page.evaluate(() => document.body.classList.add('sidebar-open'));
  await page.waitForFunction(() => document.querySelector('.ajr-fab').classList.contains('ajr-off'));
  await page.evaluate(() => document.body.classList.remove('sidebar-open'));
  await page.waitForFunction(() => !document.querySelector('.ajr-fab').classList.contains('ajr-off'));

  // 8) Usuário restrito: só vê o que pode abrir.
  await page.evaluate(() => {
    window.S.isAdmin = false; window.S.canViewTrash = false; window.S.canViewSupabaseStatus = false;
    window.S.permissoes = {pode_criar_grupos: false, pode_criar_itens: true, modulos: {atendimentos: {acesso: true, criar: true, editar: true, gerenciar: true, escopo_configurado: true, todos_grupos: {}, secretarias: {}, grupos: {g9: {acesso: true, gerenciar: true}}}}};
    window.setView('mod');
  });
  await page.waitForTimeout(300);
  const places = await page.evaluate(() => window.ajudaRobo.places());
  assert.ok(places.includes('SECRETARIA DE AGRICULTURA') && places.includes('MANUTENÇÃO DE ESTRADAS'), 'restrito: ' + places.join(' | '));
  for (const proibido of ['SECRETARIA DE SAÚDE', 'MANUTENÇÃO DE UBS', 'Administração', 'Lixeira', 'Avisos']) assert.ok(!places.includes(proibido), 'restrito vê ' + proibido);
  const grupos = await page.evaluate(() => window.ajudaRobo._acesso().grupos.map(g => g.id));
  assert.deepEqual(grupos, ['g9'], 'restrito: relatório enxerga grupos demais: ' + grupos);
  const relUbs = await page.evaluate(() => window.ajudaRelatorio.responder('relatório de manutenção de ubs')?.html || '');
  assert.ok(!/RELATÓRIO PRONTO/.test(relUbs) || !/MANUTENÇÃO DE UBS/.test(relUbs), 'restrito recebe relatório de grupo que não pode ver');
  const contasR = await page.evaluate(() => window.ajudaRelatorio.responder('relatório das contas de henrique dias')?.html || '');
  assert.doesNotMatch(contasR, /USF HENRIQUE DIAS|R\$/, 'restrito recebe relatório de contas');
  const ids = await page.evaluate(() => window.ajudaRobo.answer('criar usuário e liberar acesso'));
  assert.ok(!ids.includes('usuarios'), 'restrito recebe resposta de administração');
  assert.ok(!(await page.evaluate(() => window.ajudaRobo.answer('recebimento de leite produtores'))).includes('leite'), 'restrito recebe a ajuda do leite sem ter o grupo');

  await noOverflow(page, 'final');
  assert.deepEqual(errors.filter(e => !/favicon|net::/.test(e)), []);
  console.log(`ok - robozinho de ajuda (${W}px)`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
