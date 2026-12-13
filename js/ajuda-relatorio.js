// Relatórios dentro do robozinho "PRECISA DE AJUDA?" (pedido do Ricardo em 13/12/2026).
// A pessoa escreve do jeito dela ("relatório de quebra molas", "pendentes da agricultura em novembro em PDF")
// e recebe ali mesmo, no chat: um resumo visual (números grandes, barra, os pedidos mais antigos) e o PDF
// do próprio site, com o timbre da Prefeitura (gerarPdfDemanda / gerarPdf, sem mudar os geradores).
// A leitura da frase é a mesma do bot do Telegram: js/bot-periodo.js é gerado de
// supabase/functions/telegram-bot/periodo.ts por tools/robo-periodo.mjs.
// Acesso: só os grupos que o login da pessoa abre (lista vem de ajudaRobo._acesso()).
import {lerPeriodo, lerFiltros, lerFormato, acharAlvo, palavrasChave, norm, br, filtrosLabel} from './bot-periodo.js?v=67b296e4';

const W = globalThis;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const S = () => W.S || {};
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const dia = v => { if (!v) return ''; const s = String(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const d = new Date(s); return Number.isNaN(d.valueOf()) ? '' : isoLocal(d); };
const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => isoLocal(new Date());
const diasEntre = (a, b) => Math.max(0, Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5));
const feito = r => Number(r?.concluded) === 1 || norm(r?.status) === 'concluido';
const extra = g => { const e = g?.extra_fields; if (!e) return {}; if (typeof e === 'string') { try { return JSON.parse(e) || {}; } catch (_) { return {}; } } return e; };

// ── o que a pessoa pode ver ───────────────────────────────────
function acesso() {
  try { return W.ajudaRobo?._acesso?.() || {grupos: [], secretarias: [], atual: null, atualSec: null}; }
  catch (_) { return {grupos: [], secretarias: [], atual: null, atualSec: null}; }
}

// ── entender o pedido ─────────────────────────────────────────
const FORTE = / (relatorios?|pdf|resumo|balanco|panorama|levantamento|estatisticas?|quantos|quantas|numeros|imprimir|impressao) /;
const SITUACAO = / (pendentes?|aguardando|em aberto|abertos?|atrasad[oa]s?|vencid[oa]s?|conclu[a-z]*|finalizad[oa]s?|resolvid[oa]s?|em andamento) /;
const COMO = /^ (como|onde|aonde|cade|qual|quais|o que|pra que|para que|tem como|da pra|e possivel|posso|consigo) /;
const AQUI = / (aqui|daqui|deste grupo|desse grupo|neste grupo|nesse grupo|desta tela|dessa tela|desta pagina|desta secretaria|dessa secretaria) /;
const GERAL = / (geral|visao geral|todos os grupos|todas as secretarias|de todos|de todas|completo de tudo) /;
const CONTAS = / (contas?|faturas?|boletos?|agua e luz|energia) /;

/** Lê a frase. Devolve null quando não é pedido de relatório. */
export function entender(texto, now = Date.now()) {
  const n = ' ' + norm(texto) + ' ';
  const forte = FORTE.test(n);
  const ac = acesso();
  const per = lerPeriodo(texto, now);
  const {f} = lerFiltros(texto);
  const fmt = lerFormato(texto);
  let alvo = null;
  if (AQUI.test(n) && ac.atual) alvo = {grupos: [ac.atual], tipo: 'grupo'};
  else if (AQUI.test(n) && ac.atualSec) alvo = {sec: ac.atualSec, tipo: 'sec'};
  else if (GERAL.test(n)) alvo = {tipo: 'geral'};
  else {
    const r = acharAlvo(texto, ac.grupos, ac.secretarias);
    if (r.secretaria) alvo = {sec: r.secretaria.id, tipo: 'sec'};
    else if (r.grupos.length) alvo = {grupos: r.grupos.map(g => g.id), tipo: r.grupos.length > 1 ? 'escolher' : 'grupo'};
  }
  const contas = CONTAS.test(n) && !alvo && !!ac.contas;
  if (!forte && !(alvo && (per || SITUACAO.test(n)))) return null;
  if (COMO.test(n) && !alvo && !contas) return null; // "como gerar o PDF": a ajuda do site explica
  return {texto, per, f, fmt, alvo, contas, palavras: palavrasChave(texto)};
}

// ── números ───────────────────────────────────────────────────
function situacao(item, subs, hj) {
  const done = subs.length ? subs.every(feito) : feito(item);
  const venc = r => !feito(r) && dia(r.deadline_date) && dia(r.deadline_date) < hj;
  const late = !done && (venc(item) || subs.some(venc));
  return {done, late};
}
export function contar(gids, per, f) {
  const set = new Set(gids), hj = hoje();
  let items = (S().items || []).filter(i => set.has(i.atividade_id));
  const ids = new Set(items.map(i => i.id));
  let subs = (S().subitems || []).filter(s => ids.has(s.item_id));
  const filters = per && per.from && per.to ? {periodo: 'datas', de: per.from, ate: per.to, base: 'lancamento'} : null;
  if (filters && W.reportFilters?.applyFilters) ({items, subitems: subs} = W.reportFilters.applyFilters(items, subs, filters));
  const subsDe = new Map();
  subs.forEach(s => { const l = subsDe.get(s.item_id) || []; l.push(s); subsDe.set(s.item_id, l); });
  const nomeG = new Map((S().secs || []).map(g => [g.id, g.name]));
  let lista = items.map(i => {
    const st = situacao(i, subsDe.get(i.id) || [], hj);
    const d = dia(i.start_date) || dia(i.created_at);
    return {i, ...st, d, fim: dia(i.conclusion_date), g: i.atividade_id, gn: nomeG.get(i.atividade_id) || ''};
  });
  if (f?.sit === 'pend' || f?.sit === 'doing') lista = lista.filter(x => !x.done);
  else if (f?.sit === 'late') lista = lista.filter(x => x.late);
  else if (f?.sit === 'done') lista = lista.filter(x => x.done);
  if (f?.resp) { const r = norm(f.resp); lista = lista.filter(x => norm(JSON.stringify(x.i.responsaveis ?? '')).includes(r)); }
  if (f?.busca) { const b = norm(f.busca); lista = lista.filter(x => norm([x.i.description, x.i.observacao, JSON.stringify(x.i.extra_fields ?? '')].join(' ')).includes(b)); }
  const total = lista.length, done = lista.filter(x => x.done).length, late = lista.filter(x => x.late).length;
  return {lista, total, done, late, wait: total - done, pct: total ? Math.round(done / total * 100) : 0, filters, hj};
}

// ── pedidos guardados (os botões apontam para eles) ───────────
const pedidos = new Map();
let seq = 0;
const guardar = p => { const k = 'r' + (++seq); pedidos.set(k, p); return k; };

function nomeSec(id) { return (S().secretarias || []).find(s => s.id === id)?.name || ''; }
function nomeGrupo(id) { return (S().secs || []).find(g => g.id === id)?.name || ''; }
function textoPeriodo(per) { return per && per.code !== 'tudo' && per.label ? per.label : 'Todo o período'; }

function escolhaHtml(texto, opcoes, nota = '') {
  return `<div class="ajr-res ajr-res--ask"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📊</span><div><small>RELATÓRIO</small><h4>${esc(texto)}</h4></div></div>
    ${nota ? `<p>${nota}</p>` : ''}<div class="ajr-quick">${opcoes.join('')}</div></div>`;
}
const opc = (k, attrs, rotulo) => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="alvo" data-k="${k}" ${attrs}>${rotulo}</button>`;

/** "De qual lugar?" com os lugares mais prováveis. */
function perguntarLugar(p, aviso = '') {
  const ac = acesso(), k = guardar(p), out = [];
  if (ac.atual) out.push(opc(k, `data-g="${esc(ac.atual)}"`, `📁 ${esc(nomeGrupo(ac.atual))} <small>(esta tela)</small>`));
  if (ac.atualSec) out.push(opc(k, `data-s="${esc(ac.atualSec)}"`, `🏛️ ${esc(nomeSec(ac.atualSec))}`));
  const contagem = new Map();
  (S().items || []).forEach(i => contagem.set(i.atividade_id, (contagem.get(i.atividade_id) || 0) + 1));
  ac.grupos.filter(g => g.id !== ac.atual).sort((a, b) => (contagem.get(b.id) || 0) - (contagem.get(a.id) || 0)).slice(0, 5)
    .forEach(g => out.push(opc(k, `data-g="${esc(g.id)}"`, `📁 ${esc(g.name)}`)));
  if (ac.grupos.length > 1) out.push(opc(k, 'data-all="1"', '🏠 Visão geral (todos os meus grupos)'));
  if (!out.length) return {html: `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🔒</span><div><small>RELATÓRIO</small><h4>Você ainda não tem grupos para relatório</h4></div></div><p>Peça a quem administra o sistema para liberar os grupos que você acompanha.</p></div>`};
  return {html: escolhaHtml('De qual lugar você quer o relatório?', out,
    (aviso ? aviso + ' ' : '') + 'Toque numa opção ou escreva o nome do grupo ou da secretaria. Pode dizer também o período, por ex. <b>“deste mês”</b> ou <b>“em novembro”</b>.')};
}

/** Ponto de entrada do robô: devolve {html, after} ou null. */
export function responder(texto) {
  const p = entender(texto);
  if (!p) return null;
  if (p.contas) return {html: contasHtml()};
  if (!p.alvo) {
    const aviso = p.palavras.length ? `Não achei <b>“${esc(p.palavras.join(' '))}”</b> entre os grupos que você pode ver.` : '';
    return perguntarLugar(p, aviso);
  }
  if (p.alvo.tipo === 'escolher') {
    const k = guardar(p);
    return {html: escolhaHtml('Achei mais de um grupo. Qual deles?', p.alvo.grupos.slice(0, 6).map(id => {
      const g = acesso().grupos.find(x => x.id === id);
      return opc(k, `data-g="${esc(id)}"`, `📁 ${esc(g?.name || nomeGrupo(id))}${g?.secName ? ` <small>${esc(g.secName)}</small>` : ''}`);
    }))};
  }
  return montar(p);
}

/** Só o "📊 Pedir um relatório" (atalho), sem frase. */
export function inicio() {
  return perguntarLugar({texto: '', per: null, f: {}, fmt: null, alvo: null, palavras: []});
}

function contasHtml() {
  return `<div class="ajr-res ajr-res--info"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🧾</span><div><small>CONTAS</small><h4>O relatório de contas fica na tela de Contas</h4></div></div>
    <p>Lá você escolhe a aba e o mês, e toca em <b>📄 PDF</b>. Eu levo você até lá:</p>
    <div class="ajr-actions"><button type="button" class="ajr-btn" data-rel="contas">🧾 Abrir Contas</button></div></div>`;
}

// ── o resumo na tela ──────────────────────────────────────────
function gruposDo(p) {
  const ac = acesso();
  if (p.alvo.tipo === 'grupo') return p.alvo.grupos.filter(id => ac.grupos.some(g => g.id === id));
  if (p.alvo.tipo === 'sec') return ac.grupos.filter(g => g.secId === p.alvo.sec).map(g => g.id);
  return ac.grupos.map(g => g.id);
}
function titulo(p, gids) {
  if (p.alvo.tipo === 'grupo') return nomeGrupo(gids[0]);
  if (p.alvo.tipo === 'sec') return nomeSec(p.alvo.sec) || 'Secretaria';
  return 'Visão geral dos seus grupos';
}
function frase(c, p) {
  const quando = p.per && p.per.code !== 'tudo' ? 'Nesse período, ' : 'Ao todo, ';
  if (!c.total) return `Não encontrei pedidos ${p.per && p.per.code !== 'tudo' ? 'nesse período' : 'aqui'}${filtrosLabel(p.f) ? ' com esse filtro' : ''}.`;
  const partes = [];
  if (c.done) partes.push(plural(c.done, 'concluído', 'concluídos'));
  if (c.wait) partes.push(`${plural(c.wait, 'aguardando', 'aguardando')}${c.late ? `, ${c.late === 1 ? 'um deles' : `${c.late} deles`} com prazo vencido` : ''}`);
  return `${quando}${c.total === 1 ? 'foi' : 'foram'} <b>${plural(c.total, 'pedido', 'pedidos')}</b>: ${partes.join(' e ')}.`;
}
const kpi = (n, rot, tom) => `<div class="ajr-kpi ajr-kpi--${tom}"><b>${n.toLocaleString('pt-BR')}</b><span>${rot}</span></div>`;
const pill = x => x.done ? '<span class="ajr-pill ok">Concluído</span>' : x.late ? '<span class="ajr-pill late">Atrasado</span>' : '<span class="ajr-pill wait">Aguardando</span>';
const corta = (s, n = 70) => { s = String(s || '').replace(/\s+/g, ' ').trim() || '(sem descrição)'; return s.length > n ? s.slice(0, n - 1) + '…' : s; };

function montar(p) {
  const gids = gruposDo(p);
  if (!gids.length) return perguntarLugar({...p, alvo: null}, 'Não achei grupos seus nesse lugar.');
  const c = contar(gids, p.per, p.f);
  const k = guardar({...p, gids});
  const varios = gids.length > 1;
  const sub = [p.alvo.tipo === 'grupo' ? (acesso().grupos.find(g => g.id === gids[0])?.secName || '') : plural(gids.length, 'grupo', 'grupos'),
    textoPeriodo(p.per), filtrosLabel(p.f)].filter(Boolean).join(' · ');
  let html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📊</span><div><small>RELATÓRIO PRONTO</small><h4>${esc(titulo(p, gids))}</h4><p>${esc(sub)}</p></div></div>
    <p class="ajr-rel-frase">${frase(c, p)}</p>`;
  if (c.total) {
    html += `<div class="ajr-kpis">${kpi(c.total, 'no total', 'blue')}${kpi(c.done, 'concluídos', 'green')}${kpi(c.wait, 'aguardando', 'amber')}${kpi(c.late, 'atrasados', 'red')}</div>
      <div class="ajr-bar" role="img" aria-label="${c.pct}% concluído"><i style="width:${c.pct}%"></i></div><p class="ajr-bar-txt"><b>${c.pct}%</b> concluído</p>`;
    if (varios) {
      const por = new Map();
      c.lista.forEach(x => { const o = por.get(x.g) || {t: 0, w: 0, l: 0}; o.t++; if (!x.done) o.w++; if (x.late) o.l++; por.set(x.g, o); });
      const top = [...por.entries()].sort((a, b) => b[1].w - a[1].w || b[1].t - a[1].t);
      html += `<h5>📁 Por grupo</h5><ul class="ajr-rel-grupos">${top.slice(0, 8).map(([g, o]) => `<li><span class="ajr-rel-gn"><b>${esc(nomeGrupo(g))}</b><small>${plural(o.t, 'pedido', 'pedidos')} · ${o.w} aguardando${o.l ? ` · <em>${o.l} atrasado${o.l > 1 ? 's' : ''}</em>` : ''}</small></span>
        <span class="ajr-rel-gb"><button type="button" class="ajr-chip" data-rel="ver" data-k="${k}" data-g="${esc(g)}">📊 Ver</button><button type="button" class="ajr-chip" data-rel="pdf" data-k="${k}" data-g="${esc(g)}">📄 PDF</button></span></li>`).join('')}</ul>
        ${top.length > 8 ? `<p class="ajr-small">E mais ${plural(top.length - 8, 'grupo', 'grupos')} com pedidos.</p>` : ''}`;
    }
    const espera = c.lista.filter(x => !x.done).sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1).slice(0, 8);
    if (espera.length) html += `<h5>⏳ Aguardando · os mais antigos primeiro</h5><ul class="ajr-rel-list">${espera.map(x => `<li><span><b>${esc(corta(x.i.description))}</b><small>${varios ? esc(x.gn) + ' · ' : ''}${x.d ? `aberto em ${br(x.d)} · <strong>${plural(diasEntre(x.d, c.hj), 'dia', 'dias')}</strong>` : 'sem data'}</small></span>${pill(x)}</li>`).join('')}</ul>`;
    const feitos = c.lista.filter(x => x.done).sort((a, b) => ((b.fim || b.d || '') > (a.fim || a.d || '') ? 1 : -1)).slice(0, 5);
    if (feitos.length) html += `<h5>✅ Concluídos por último</h5><ul class="ajr-rel-list">${feitos.map(x => `<li><span><b>${esc(corta(x.i.description))}</b><small>${varios ? esc(x.gn) + ' · ' : ''}${x.fim ? `concluído em ${br(x.fim)}` : x.d ? `aberto em ${br(x.d)}` : ''}</small></span>${pill(x)}</li>`).join('')}</ul>`;
  }
  const acts = [];
  if (!varios && c.total) acts.push(`<button type="button" class="ajr-btn" data-rel="pdf" data-k="${k}" data-g="${esc(gids[0])}">📄 PDF com o timbre</button>`);
  if (!varios) acts.push(`<button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gids[0])}">📁 Abrir o grupo</button>`);
  if (p.per && p.per.code !== 'tudo') acts.push(`<button type="button" class="ajr-btn soft" data-rel="tudo" data-k="${k}">🗓️ Ver todo o período</button>`);
  if (acts.length) html += `<div class="ajr-actions">${acts.join('')}</div>`;
  if (varios && c.total) html += `<p class="ajr-small">Toque em <b>📄 PDF</b> ao lado de um grupo para receber o PDF dele com o timbre.</p>`;
  html += `<p class="ajr-small ajr-rel-dica">Dica: escreva também o período ou a situação. Ex.: <b>“pendentes de novembro”</b>.</p></div>`;
  const auto = !varios && c.total && (p.fmt === 'p' || p.fmt === 'a');
  return {html, after: auto ? (card, api) => pdf(k, gids[0], api) : null, dados: c};
}

// ── o PDF do site, entregue no chat ───────────────────────────
function demanda(g) {
  if (!g) return false;
  const e = extra(g);
  if (g.controle_pocos == 1 || e.controle_pocos == 1) return false;
  try { return W.modForSec?.(g) === 'atendimentos' || e.modulo === 'atendimentos'; } catch (_) { return e.modulo === 'atendimentos'; }
}
function opcoes(p, gid) {
  const c = contar([gid], p.per, p.f);
  const filtrado = !!(p.f?.sit || p.f?.resp || p.f?.busca);
  const scope = p.f?.sit === 'done' ? 'concluidos' : p.f?.sit ? 'andamento' : 'todos';
  const label = [p.per && p.per.code !== 'tudo' ? p.per.label : '', filtrosLabel(p.f)].filter(Boolean).join(' · ');
  return {scope, pickIds: filtrado ? new Set(c.lista.map(x => x.i.id)) : null, filters: c.filters, filterLabel: label,
    includeSubitems: true, includeDone: true, includeNotes: true, showCreated: false, showUpdated: false,
    actCov: true, actResp: true, itemCov: true, itemResp: true, subResp: true};
}

/** Gera o PDF do grupo com o gerador do site e devolve {blob, name} sem baixar. */
export async function capturar(gid, opts) {
  const g = (S().secs || []).find(x => x.id === gid);
  if (!g) throw new Error('grupo');
  const J = W.jspdf, Orig = J?.jsPDF;
  if (!Orig) throw new Error('jspdf');
  let cap = null;
  function Capt(...a) {
    const d = new Orig(...a);
    d.save = name => { cap = {blob: d.output('blob'), name: String(name || 'relatorio.pdf')}; return d; };
    return d;
  }
  Capt.prototype = Orig.prototype;
  Object.keys(Orig).forEach(key => { try { Capt[key] = Orig[key]; } catch (_) {} });
  Capt.API = Orig.API;
  J.jsPDF = Capt;
  try { await (demanda(g) ? W.gerarPdfDemanda(gid, opts) : W.gerarPdf(gid, opts)); }
  finally { if (J.jsPDF === Capt) J.jsPDF = Orig; }
  return cap;
}

const urls = [];
async function pdf(k, gid, api) {
  const p = pedidos.get(k);
  if (!p) return;
  const nome = nomeGrupo(gid);
  const box = api.say(`<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF</small><h4>Preparando o PDF de ${esc(nome)}…</h4></div></div><span class="ajr-typing" aria-label="Preparando"><i></i><i></i><i></i></span></div>`);
  let cap = null, erro = null;
  try { cap = await capturar(gid, opcoes(p, gid)); } catch (e) { erro = e; console.error('ajuda-relatorio', e); }
  const card = box.querySelector('.ajr-card') || box;
  if (!cap) {
    card.innerHTML = `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">⚠️</span><div><small>PDF</small><h4>Não consegui montar o PDF agora</h4></div></div>
      <p>${erro ? 'O gerador de PDF ainda não carregou. Espere alguns segundos e toque de novo.' : 'Nenhum PDF foi gerado.'} Você também pode gerar na tela do grupo, em <b>📄 PDF</b>.</p>
      <div class="ajr-actions"><button type="button" class="ajr-btn" data-rel="pdf" data-k="${k}" data-g="${esc(gid)}">🔁 Tentar de novo</button><button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gid)}">📁 Abrir o grupo</button></div></div>`;
    api.show?.(box);
    return;
  }
  const url = URL.createObjectURL(cap.blob);
  urls.push(url);
  while (urls.length > 12) URL.revokeObjectURL(urls.shift());
  const kb = Math.max(1, Math.round(cap.blob.size / 1024));
  const podeComp = (() => { try { return !!(navigator.canShare && navigator.canShare({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})]})); } catch (_) { return false; } })();
  card.innerHTML = `<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF PRONTO</small><h4>Seu PDF de ${esc(nome)} está aqui</h4></div></div>
    <div class="ajr-file"><span class="ajr-file-ic" aria-hidden="true">PDF</span><span class="ajr-file-txt"><b>${esc(cap.name)}</b><small>Com o timbre da Prefeitura · ${kb} KB</small></span></div>
    <div class="ajr-actions"><a class="ajr-btn" href="${url}" target="_blank" rel="noopener" data-rel-link="1">👁️ Abrir o PDF</a><a class="ajr-btn soft" href="${url}" download="${esc(cap.name)}" data-rel-link="1">⬇️ Baixar</a>${podeComp ? `<button type="button" class="ajr-btn soft" data-rel="share" data-u="${urls.length - 1}">📤 Compartilhar</button>` : ''}</div></div>`;
  card._pdf = cap;
  api.show?.(box);
}

/** Cliques nos botões do relatório (o robô repassa os [data-rel]). */
export function click(btn, api) {
  const a = btn.dataset.rel, k = btn.dataset.k, g = btn.dataset.g;
  if (a === 'contas') { api.close(); setTimeout(() => api.contas?.(), 40); return; }
  if (a === 'abrir') { api.close(); setTimeout(() => W.openActivity?.(g), 40); return; }
  if (a === 'pdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return pdf(k, g, api); }
  if (a === 'share') {
    const cap = btn.closest('.ajr-card')?._pdf;
    if (cap && navigator.share) navigator.share({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})], title: cap.name}).catch(() => {});
    return;
  }
  if (a === 'grupo') {
    // Chip "📊 Relatório" ao lado de um grupo encontrado na busca: relatório de todo o período.
    if (!g || !acesso().grupos.some(x => x.id === g)) return;
    api.me('📊 Relatório de ' + nomeGrupo(g));
    const r = montar({texto: '', per: null, f: {}, fmt: null, alvo: {grupos: [g], tipo: 'grupo'}, palavras: []});
    const box = api.say(r.html);
    if (r.after) r.after(box, api);
    return;
  }
  const p = pedidos.get(k);
  if (!p) return;
  let novo = null, eu = '';
  if (a === 'alvo') {
    if (btn.dataset.g) { novo = {...p, alvo: {grupos: [g], tipo: 'grupo'}}; eu = nomeGrupo(g); }
    else if (btn.dataset.s) { novo = {...p, alvo: {sec: btn.dataset.s, tipo: 'sec'}}; eu = nomeSec(btn.dataset.s); }
    else { novo = {...p, alvo: {tipo: 'geral'}}; eu = 'Visão geral'; }
  } else if (a === 'ver') { novo = {...p, alvo: {grupos: [g], tipo: 'grupo'}}; eu = 'Relatório de ' + nomeGrupo(g); }
  else if (a === 'tudo') { novo = {...p, per: null}; eu = 'Todo o período'; }
  if (!novo) return;
  api.me(eu);
  const r = montar(novo);
  const box = api.say(r.html);
  if (r.after) r.after(box, api);
}

if (typeof window !== 'undefined') W.ajudaRelatorio = {entender, responder, inicio, click, capturar, contar};
