// 🚐 VEÍCULO DA SECRETARIA DA MULHER: o grupo VEÍCULO SECMULHER abre o "diário de bordo" (e não a tela genérica de itens e
// subitens): cards com a data na frente, km rodado calculado, hodômetro, placa, abas por tipo, período, busca, formulário de
// visita (múltipla escolha de quem visitou, km inicial do hodômetro), modo clássico, PDF com filtros e contraste. Dados fictícios.
// Uso: python3 -m http.server 8090 e  NODE_PATH=$(npm root -g) LIBS=/caminho/node_modules/ W=390 node tests/veiculo-mulher.browser.cjs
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
(async () => {
  const browser = await chromium.launch();
  const seed = {
    secretarias: [row({id: 'smu', name: 'SECRETARIA DA MULHER'})],
    atividades: [
      // como no banco: extra_fields do grupo gravado como texto JSON e sem a marca (o nome basta)
      row({id: 'vm', name: 'VEÍCULO SECMULHER', demanda_secretaria_id: 'smu', extra_fields: JSON.stringify({modulo: 'atendimentos', items_view_mode: 'list'})}),
      row({id: 'fro', name: 'VEÍCULO DA MULHER', extra_fields: {modulo: 'frota'}}),
      row({id: 'vmcad', name: 'MULHERES CADASTRADAS', demanda_secretaria_id: 'smu', extra_fields: {modulo: 'atendimentos', mulher_cadastro: 1}}),
    ],
    items: [
      row({id: 'vmi1', atividade_id: 'vm', description: 'VISITAS DOMICILIARES', order_num: 1004}),
      row({id: 'vmi2', atividade_id: 'vm', description: 'VIAGENS', order_num: 1005}),
      row({id: 'vmi3', atividade_id: 'vm', description: 'CEDÊNCIA', order_num: 1006}),
      row({id: 'vmw1', atividade_id: 'vmcad', description: 'FICHA FICTÍCIA DE TESTE', extra_fields: {'Bairro / localidade': 'Bairro de Teste', 'Endereço': 'Rua Fictícia, 5', Telefone: '(87) 90000-1111', 'Situação do acompanhamento': 'Em acompanhamento', mulher_token: 'T1'}}),
      row({id: 'vmdoc', atividade_id: 'fro', description: 'DOCUMENTO DO VEÍCULO', extra_fields: {PLACA: 'ABC1D23', MODELO: 'MARCA/MODELO TESTE 1.0', COR: 'BRANCA'}}),
    ],
    subitems: [
      row({id: 'vmv1', atividade_id: 'vm', item_id: 'vmi2', parent_id: 'vmi2', parent_type: 'item', description: 'CIDADE TESTE', created_at: '2026-12-15T12:00:00Z',
        extra_fields: {_vm_tipo: 'viagem', 'Data da viagem': '2026-12-15', Destino: 'CIDADE TESTE', 'Bairro / localidade': 'Bairro de Teste', 'Finalidade da viagem': 'Capacitação de teste', 'Nome do motorista': 'MOTORISTA FICTÍCIO', 'Contato do motorista': '(87) 90000-0000', 'CNH do motorista': '00000000000', 'KM inicial': '12000', 'KM final': '12.258'}}),
    ],
  };
  const {page, errors} = await boot(browser, {width: W, seed});
  page.setDefaultTimeout(9000);
  await page.evaluate(() => window.openActivity('vm'));
  await page.waitForSelector('.vm-hero');
  assert.equal(await page.locator('#content .group-cmdbar').count(), 0, 'não mostra a tela genérica de itens/subitens');
  assert.match(await txt(page, '.vm-hero'), /Diário de bordo do veículo.*1 viagem, com 258 km rodados/);
  assert.match(await txt(page, '.vm-placa'), /BRASIL\s*ABC1D23/);
  assert.match(await txt(page, '.vm-odo'), /012258/);
  assert.match(await txt(page, '.vm-card'), /DEZ.*15.*CIDADE TESTE.*Capacitação de teste.*MOTORISTA FICTÍCIO.*258 km.*12\.000 → 12\.258/);
  assert.equal(await page.locator('.vm-gesto').count(), 3);
  assert.match(await txt(page, '.vm-tabs'), /Tudo 1.*Visitas domiciliares 0.*Viagens 1.*Cedência 0/);
  await audit(page, '#content', 'diário de bordo');
  const largura = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  assert.ok(largura, 'nada vaza para o lado');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-veiculo-${W}.png`, fullPage: true});

  // nova visita domiciliar: km inicial vem do hodômetro, múltipla escolha de quem visitou, km rodado ao vivo
  await page.click('.vm-gesto.vm-visita');
  await page.waitForSelector('.vm-form');
  assert.equal(await page.inputValue('#vm-km-inicial'), '12258', 'km inicial = último km final');
  assert.equal(await page.inputValue('#vm-data-da-visita'), await page.evaluate(() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }));
  await page.fill('#vm-nome', 'MULHER FICTÍCIA DE TESTE');
  await page.fill('#vm-endereco', 'Rua de Teste, 10');
  await page.fill('#vm-ponto-de-referencia', 'Perto da praça');
  await page.fill('#vm-bairro-localidade', 'centro');
  await page.click('[data-mk="Quem fez a visita"] label:has-text("Psicóloga")');
  await page.click('[data-mk="Quem fez a visita"] label:has-text("Assistente social")');
  await page.fill('#vm-nome-do-motorista', 'MOTORISTA FICTÍCIO');
  await page.fill('#vm-km-final', '12200');
  await page.dispatchEvent('#vm-km-final', 'input');
  assert.match(await txt(page, '#vm-km-vivo'), /menor que o inicial/);
  await page.fill('#vm-km-final', '12.290');
  await page.dispatchEvent('#vm-km-final', 'input');
  assert.match(await txt(page, '#vm-km-vivo'), /32 km rodados/);
  await audit(page, '#modal-ov', 'formulário da visita');
  await page.screenshot({path: os.tmpdir() + `/mulher-atend-veiculo-form-${W}.png`, fullPage: false});
  await page.click('#vm-salvar');
  await page.waitForFunction(() => window.S.subitems.some(s => s.description === 'MULHER FICTÍCIA DE TESTE'));
  const nova = await page.evaluate(() => window.S.subitems.find(s => s.description === 'MULHER FICTÍCIA DE TESTE'));
  const e = ef(nova);
  assert.equal(nova.item_id, 'vmi1', 'fica na seção VISITAS DOMICILIARES');
  assert.equal(nova.atividade_id, 'vm');
  assert.equal(e._vm_tipo, 'visita');
  assert.deepEqual(e['Quem fez a visita'], ['Psicóloga', 'Assistente social']);
  assert.equal(e['KM rodados'], '32');
  assert.equal(e['Ponto de referência'], 'Perto da praça');
  assert.equal(e['Bairro / localidade'], 'Centro', 'a lista de bairros padroniza a grafia');
  await page.waitForSelector('.vm-card.vm-visita');
  assert.match(await txt(page, '.vm-card.vm-visita'), /MULHER FICTÍCIA DE TESTE.*Rua de Teste, 10.*ref\.: Perto da praça.*Psicóloga.*Assistente social.*32 km/);
  assert.match(await txt(page, '.vm-tabs'), /Tudo 2.*Visitas domiciliares 1/);
  assert.match(await txt(page, '.vm-bairros'), /Por bairro ou distrito.*Bairro de Teste 1.*Centro 1/);
  await page.click('.vm-ordem button:has-text("Por bairro")');
  await page.waitForSelector('.vm-bairro-tit');
  assert.equal(await page.locator('.vm-bairro-tit').count(), 2);
  await page.click('.vm-ordem button:has-text("Por data")');

  // ver, abas, período e busca
  await page.click('.vm-card.vm-visita .vm-card-main');
  await page.waitForSelector('.vm-ver');
  assert.match(await txt(page, '.vm-ver'), /visita domiciliar.*MULHER FICTÍCIA DE TESTE.*32 km rodados.*Quem fez a visita.*Psicóloga, Assistente social/);
  await audit(page, '#modal-ov', 'ver visita');
  await page.evaluate(() => window.closeModal());
  await page.click('.vm-tabs .vm-tab-viagem');
  assert.equal(await page.locator('.vm-card').count(), 1);
  assert.match(await txt(page, '.vm-card'), /CIDADE TESTE/);
  await page.click('.vm-tabs .vm-tab-tudo');
  await page.fill('#vm-busca', 'praça');
  await page.waitForFunction(() => document.querySelectorAll('.vm-card').length === 1);
  await page.click('.vm-pulso button');
  await page.waitForFunction(() => document.querySelectorAll('.vm-card').length === 2);
  await page.selectOption('.vm-per select', '2026-12');
  await page.waitForFunction(() => document.querySelector('.vm-per select').value === '2026-12');

  // motorista conhecido completa a CNH na viagem
  await page.click('.vm-gesto.vm-viagem');
  await page.waitForSelector('.vm-form');
  await page.fill('#vm-nome-do-motorista', 'motorista fictício');
  await page.dispatchEvent('#vm-nome-do-motorista', 'change');
  assert.equal(await page.inputValue('#vm-cnh-do-motorista'), '00000000000');
  await page.evaluate(() => window.closeModal());

  // visita ligada à ficha da mulher: escolhe pela busca, completa o endereço, pede a próxima visita e aparece na ficha
  await page.click('.vm-gesto.vm-visita');
  await page.waitForSelector('.vm-form');
  await page.fill('#vm-nome', 'ficticia');
  await page.waitForSelector('#vm-mulher-res button');
  await page.click('#vm-mulher-res button');
  assert.equal(await page.inputValue('#vm-endereco'), 'Rua Fictícia, 5');
  assert.equal(await page.inputValue('#vm-bairro-localidade'), 'Bairro de Teste');
  assert.match(await txt(page, '#vm-mulher-ligada'), /Ligada à ficha de FICHA FICTÍCIA DE TESTE/);
  await page.click('#vm-salvar');
  await page.waitForTimeout(300);
  assert.ok(!(await page.evaluate(() => window.S.subitems.some(s => s.description === 'FICHA FICTÍCIA DE TESTE'))), 'sem a próxima visita não salva');
  await page.click('.vm-prox-atalhos button:has-text("+15")');
  await audit(page, '#modal-ov', 'visita ligada à ficha');
  await page.click('#vm-salvar');
  await page.waitForFunction(() => window.S.subitems.some(s => s.description === 'FICHA FICTÍCIA DE TESTE'));
  const lig = ef(await page.evaluate(() => window.S.subitems.find(s => s.description === 'FICHA FICTÍCIA DE TESTE')));
  assert.equal(lig._mulher_id, 'vmw1');
  assert.ok(lig['Data da próxima visita']);
  await page.waitForSelector('.vm-agenda');
  assert.match(await txt(page, '.vm-agenda'), /Próximas visitas.*FICHA FICTÍCIA DE TESTE/);
  const sec = await page.evaluate(() => window.vmVisitasDaFicha('vmcad', window.S.items.find(i => i.id === 'vmw1')));
  assert.match(sec.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /Visitas domiciliares 1 .*Próxima visita em .*faltam 15 dias/);
  const agenda = await page.evaluate(() => window.vmAgendaVisitas('vmcad'));
  assert.equal(agenda.length, 0, 'a agenda da Casa Lilás mostra só os próximos 14 dias (a visita é daqui a 15)');
  const perto = await page.evaluate(() => { const v = window.S.subitems.find(s => s.description === 'FICHA FICTÍCIA DE TESTE'); const e = typeof v.extra_fields === 'string' ? JSON.parse(v.extra_fields) : v.extra_fields; const d = new Date(); d.setDate(d.getDate() + 3); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const old = e['Data da próxima visita']; e['Data da próxima visita'] = iso; v.extra_fields = e; const a = window.vmAgendaVisitas('vmcad'); e['Data da próxima visita'] = old; return a.map(x => [x.d, x.o.item_id]); });
  assert.deepEqual(perto, [[3, 'vmw1']], 'visita em 3 dias entra na agenda da Casa Lilás');
  // 🗺️ roteiro da semana: botão no painel; a ficha com visita só daqui a 15 dias fica fora desta semana
  assert.ok(await page.$('.vm-agenda .vm-roteiro-btn'), 'botão do roteiro da semana');
  assert.equal(await page.evaluate(() => typeof window.vmRoteiro), 'function');

  // modo clássico uma vez; ao abrir de novo, volta o diário de bordo
  await page.evaluate(() => window.vmClassico('vm'));
  await page.waitForSelector('#content .group-cmdbar');
  await page.evaluate(() => window.openActivity('vm'));
  await page.waitForSelector('.vm-hero');

  // PDF com os filtros aplicados
  if (process.env.LIBS) {
    await page.evaluate(() => { window.__pdfs = []; window.jspdf.jsPDF.API.save = function (name) { window.__pdfs.push({name, pages: this.getNumberOfPages()}); }; });
    await page.click('.vm-pdf');
    await page.waitForFunction(() => window.__pdfs.length === 1);
    const pdfs = await page.evaluate(() => window.__pdfs);
    assert.match(pdfs[0].name, /^VEICULO-MULHER-DIARIO-DE-BORDO-/);
  }
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`veiculo-mulher (${W}): ok`);
})().catch(e => { console.error(e); process.exit(1); });
