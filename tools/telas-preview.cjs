// Temporário: tira prints de página inteira das telas principais (Supabase simulado).
const {chromium} = require('playwright');
const fs = require('fs');
const {boot} = require('../tests/contrast/run.cjs');
const W = Number(process.env.W || 390), OUT = process.env.OUT || '/tmp/telas';
fs.mkdirSync(OUT, {recursive: true});
(async () => {
  const browser = await chromium.launch();
  const {page, errors} = await boot(browser, {width: W});
  await page.evaluate(() => { try { (window.S?.secretarias||[]).forEach(s => s.demandas_ativa = true); window.render?.(); } catch (e) {} });
  const overflow = {};
  const shot = async (name, full = true) => { await page.waitForTimeout(600);
    try { overflow[name] = await page.evaluate(() => { const vw = innerWidth, out = []; if (document.documentElement.scrollWidth > vw + 1) out.push('PAGINA larga: ' + document.documentElement.scrollWidth); for (const el of document.querySelectorAll('body *')) { const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || st.position === 'fixed') continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue; let p = el.parentElement, clipped = false; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { clipped = true; break; } p = p.parentElement; } if (clipped) continue; if (r.right > vw + 2 || r.left < -2) out.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + String(el.className).split(' ')[0] + ' [' + Math.round(r.left) + '..' + Math.round(r.right) + '] ' + (el.textContent || '').trim().slice(0, 40)); if (out.length > 12) break; } return out; }); } catch (e) {} await page.screenshot({path: `${OUT}/${name}-${W}.png`, fullPage: full}).catch(e => console.log('shot fail', name, e.message)); };
  const run = async (name, fn, arg) => { try { await page.evaluate(() => { window.closeModal?.(); document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open')); }); await page.evaluate(fn, arg); await shot(name, !/^modal/.test(name)); } catch (e) { console.log('ERR', name, e.message.slice(0, 200)); } };
  for (const v of ['mod', 'map', 'secr', 'resp', 'cont', 'trash', 'adm', 'supabase-status']) await run('view-' + v, v => window.setView(v), v);
  for (const s of ['sec1', 'sec2', 'gab', 'sx0']) await run('secretaria-' + s, s => window.openSecretaryWorkspace(s), s);
  for (const s of ['sec1', 'gab']) await run('demandas-' + s, s => window.openDemandSecretaria(s), s);
  for (const id of ['a1', 'a2', 'a3', 'a4', 'a5']) await run('grupo-' + id, id => window.openActivity(id), id);
  for (const m of ['eventos','projetos','obras','frota','atendimentos','rh','cadastros','contas','distribuicao','estoque','extintores','alugueis','agenda_prefeita','atividades']) await run('modulo-' + m, m => window.renderModulo(m), m);
  await run('modal-item-i1', () => window.openItemModal('i1','a1'));
  await run('modal-item-novo', () => window.openItemModal(null, 'a1'));
  await run('modal-grupo-a1', () => window.openSecModal('a1'));
  // telas de entrada
  const p2 = await page.context().newPage();
  await p2.goto((process.env.BASE || 'http://127.0.0.1:8090') + '/login.html').catch(() => {});
  await p2.waitForTimeout(1000); await p2.screenshot({path: `${OUT}/login-${W}.png`, fullPage: true}).catch(() => {});
  fs.writeFileSync(`${OUT}/errors-${W}.txt`, errors.join('\n'));
  fs.writeFileSync(`${OUT}/overflow-${W}.json`, JSON.stringify(Object.fromEntries(Object.entries(overflow).filter(([k, v]) => v.length)), null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(0); });
