// Escolha de quais lançamentos entram no PDF: todos, só em andamento, só concluídos ou um a um,
// e os FILTROS do relatório: 📅 período (pela data do lançamento, da conclusão ou do prazo) e
// 🎯 "só onde" um campo tem um valor. Mostra ao vivo quantos lançamentos vão entrar.
// Na escolha um a um, todos começam DESMARCADOS — o usuário marca o que quer no relatório.
import {recordIsCompleted} from './completed-archive.js?v=bb2eac18';
import {PERIODOS, BASES, BUILTIN_FIELDS, applyFilters, filtersActive, filtersLabel, fieldOptions} from './report-filters.js?v=756b6add';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const memoryKey = groupId => 'pdf-pick:' + groupId;
const filterKey = groupId => 'pdf-filtros:' + groupId;

function groupData(groupId) {
  const S = window.S || {};
  const items = (S.items || []).filter(i => i.atividade_id === groupId).sort((a, b) => (a.order_num || 0) - (b.order_num || 0));
  const ids = new Set(items.map(i => i.id));
  const subs = (S.subitems || []).filter(s => ids.has(s.item_id));
  return {items, subs};
}

function monthOf(item) {
  const raw = item.start_date || item.conclusion_date || '';
  const m = String(raw).match(/^(\d{4})-(\d{2})/);
  return m ? {key: m[1] + '-' + m[2], label: MONTHS[Number(m[2]) - 1] + '-' + m[1]} : {key: '0000', label: 'Sem data'};
}

/** Filtra itens e subitens conforme a escolha (situação, um a um e filtros de período/campo). */
export function applyPdfScope(items, subitems, {scope = 'todos', pickIds = null, pickSubIds = null, filters = null} = {}) {
  if (filters && filtersActive(filters)) ({items, subitems} = applyFilters(items, subitems, filters));
  const done = r => recordIsCompleted(r);
  const keepSub = s => scope === 'todos' || (scope === 'andamento' ? !done(s) : done(s));
  let subs = subitems.filter(keepSub);
  if (pickSubIds) subs = subs.filter(s => pickSubIds.has(s.id)); // Pepe: só os subitens que batem com o pedido
  let list = items.filter(item => {
    if (pickIds && !pickIds.has(item.id)) return false;
    if (scope === 'todos') return true;
    const own = scope === 'andamento' ? !done(item) : done(item);
    return own || subs.some(s => s.item_id === item.id);
  });
  const keep = new Set(list.map(i => i.id));
  subs = subs.filter(s => keep.has(s.item_id));
  return {items: list, subitems: subs};
}

// Campos que dá para usar no "Só onde": fixos com valor (Responsável, Solicitante, Urgência) e personalizados.
function filterFields(groupId, items, subs) {
  const S = window.S || {}, sec = (S.secs || []).find(s => s.id === groupId) || {id: groupId};
  const all = [...items, ...subs], out = [], seen = new Set();
  for (const [key, label] of BUILTIN_FIELDS) {
    const opts = fieldOptions(all, key); if (!opts.length) continue;
    out.push({key, label: window.fieldLabel?.(sec, key) || label, opts});
  }
  const tpls = (S.fieldTemplates || []).filter(t => t.atividade_id === groupId).sort((a, b) => (a.scope === b.scope ? 0 : a.scope === 'item' ? -1 : 1) || (a.order_num || 0) - (b.order_num || 0));
  for (const t of tpls) {
    const k = norm(t.field_name); if (seen.has(k)) continue; seen.add(k);
    const key = 'ef:' + t.field_name, opts = fieldOptions(all, key); if (!opts.length) continue;
    out.push({key, label: t.field_name, opts});
  }
  return out;
}
function baseNames(groupId) {
  const sec = (window.S?.secs || []).find(s => s.id === groupId) || {id: groupId};
  return {lancamento: window.fieldLabel?.(sec, 'start_date') || 'Data do lançamento', conclusao: 'Data da conclusão', prazo: window.fieldLabel?.(sec, 'deadline_date') || 'Prazo'};
}
function loadFilters(groupId) {
  try { const f = JSON.parse(localStorage.getItem(filterKey(groupId)) || '{}'); return {periodo: f.periodo || 'tudo', base: f.base || 'lancamento', de: f.de || '', ate: f.ate || ''}; } catch { return {periodo: 'tudo', base: 'lancamento', de: '', ate: ''}; }
}

export function renderPdfPicker(host, groupId, {dark = false} = {}) {
  if (!host) return;
  const {items, subs} = groupData(groupId);
  const doneCount = items.filter(i => recordIsCompleted(i)).length;
  const subCount = id => subs.filter(s => s.item_id === id).length;
  host.className = 'pdf-pick' + (dark ? ' is-dark' : '');
  host.dataset.group = groupId;
  let previous = [];
  try { previous = JSON.parse(localStorage.getItem(memoryKey(groupId)) || '[]').filter(id => items.some(i => i.id === id)); } catch { /* sem memória */ }
  const saved = loadFilters(groupId), bases = baseNames(groupId), fields = filterFields(groupId, items, subs);
  const hasDate = key => [...items, ...subs].some(r => key === 'conclusao' ? r.conclusion_date : key === 'prazo' ? r.deadline_date : (r.start_date || r.created_at));
  const baseOpts = BASES.filter(([k]) => k === 'lancamento' || hasDate(k));
  if (!baseOpts.some(([k]) => k === saved.base)) saved.base = 'lancamento';
  const sections = [
    ['andamento', '⏳ Em andamento', items.filter(i => !recordIsCompleted(i))],
    ['concluidos', '✅ Concluídos', items.filter(i => recordIsCompleted(i))],
  ];
  const rowHtml = item => `<label class="pdf-pick-row" data-id="${esc(item.id)}" data-search="${esc(norm(item.description + ' ' + (item.responsaveis || '') + ' ' + (item.observacao || '')))}" data-status="${recordIsCompleted(item) ? 'concluidos' : 'andamento'}">
      <input type="checkbox" value="${esc(item.id)}"><span class="pdf-pick-name">${esc(item.description || 'Sem descrição')}</span>${subCount(item.id) ? `<small>${subCount(item.id)} subitem(ns)</small>` : ''}</label>`;
  const sectionHtml = ([key, title, list]) => {
    if (!list.length) return '';
    if (key === 'andamento') return `<section class="pdf-pick-sec" data-status="andamento"><header><b>${title}</b><span>${list.length}</span><button type="button" data-mark="andamento">Marcar todos</button></header>${list.map(rowHtml).join('')}</section>`;
    const months = new Map();
    list.forEach(i => { const m = monthOf(i); if (!months.has(m.key)) months.set(m.key, {...m, list: []}); months.get(m.key).list.push(i); });
    return `<section class="pdf-pick-sec" data-status="concluidos"><header><b>${title}</b><span>${list.length}</span><button type="button" data-mark="concluidos">Marcar todos</button></header>${[...months.values()].sort((a, b) => b.key.localeCompare(a.key)).map(m => `<div class="pdf-pick-month"><div class="pdf-pick-month-head"><span>${esc(m.label)}</span><button type="button" data-month="${esc(m.key)}">Marcar mês (${m.list.length})</button></div>${m.list.map(i => rowHtml(i).replace('class="pdf-pick-row"', `class="pdf-pick-row" data-month="${esc(m.key)}"`)).join('')}</div>`).join('')}</section>`;
  };
  const uid = String(groupId).replace(/[^A-Za-z0-9_-]/g, '');
  host.innerHTML = `<div class="pdf-pick-title">📋 O que entra no PDF</div>
    <div class="pdf-pick-scope" role="radiogroup" aria-label="Quais lançamentos">
      <label><input type="radio" name="pdf-scope-${esc(groupId)}" value="todos" checked> Todos <small data-n="todos">${items.length}</small></label>
      <label><input type="radio" name="pdf-scope-${esc(groupId)}" value="andamento"> Só em andamento <small data-n="andamento">${items.length - doneCount}</small></label>
      <label><input type="radio" name="pdf-scope-${esc(groupId)}" value="concluidos"> Só concluídos <small data-n="concluidos">${doneCount}</small></label>
    </div>
    <div class="pdf-filt">
      <div class="pdf-filt-row"><span class="pdf-filt-lbl" id="pdf-per-l-${uid}">📅 Período</span>
        <div class="pdf-filt-chips" role="radiogroup" aria-labelledby="pdf-per-l-${uid}">${PERIODOS.map(([v, l]) => `<label><input type="radio" name="pdf-per-${esc(groupId)}" value="${v}" ${v === saved.periodo ? 'checked' : ''}> ${l}</label>`).join('')}</div></div>
      <div class="pdf-filt-datas" ${saved.periodo === 'datas' ? '' : 'hidden'}>
        <label>De <input type="date" class="pdf-filt-de" value="${esc(saved.de)}"></label>
        <label>Até <input type="date" class="pdf-filt-ate" value="${esc(saved.ate)}"></label></div>
      <label class="pdf-filt-base" ${saved.periodo === 'tudo' ? 'hidden' : ''}>Contar pela <select class="pdf-filt-basesel">${baseOpts.map(([k]) => `<option value="${k}" ${k === saved.base ? 'selected' : ''}>${esc(bases[k].toLowerCase())}</option>`).join('')}</select></label>
      ${fields.length ? `<div class="pdf-filt-row"><span class="pdf-filt-lbl">🎯 Só onde</span>
        <select class="pdf-filt-campo" aria-label="Campo do filtro"><option value="">— qualquer campo (sem filtro) —</option>${fields.map(f => `<option value="${esc(f.key)}">${esc(f.label)}</option>`).join('')}</select>
        <select class="pdf-filt-valor" aria-label="Valor do filtro" hidden></select></div>` : ''}
    </div>
    <label class="pdf-pick-toggle"><input type="checkbox" class="pdf-pick-enable"> <span><b>Escolher os lançamentos um a um</b><small>Aparece uma caixinha ao lado de cada lançamento; todas começam desmarcadas.</small></span></label>
    <div class="pdf-pick-panel" hidden>
      <div class="pdf-pick-tools"><input type="search" class="pdf-pick-search" placeholder="🔎 Procurar lançamento" aria-label="Procurar lançamento">
        <button type="button" data-mark="visiveis">Marcar visíveis</button><button type="button" data-clear>Desmarcar todos</button>
        ${previous.length ? `<button type="button" data-previous>↺ Seleção anterior (${previous.length})</button>` : ''}</div>
      <div class="pdf-pick-count" aria-live="polite">Nenhum lançamento selecionado</div>
      <div class="pdf-pick-list">${sections.map(sectionHtml).join('') || '<p class="pdf-pick-empty">Este grupo ainda não tem lançamentos.</p>'}</div>
    </div>
    <div class="pdf-pick-total" aria-live="polite"></div>`;
  const panel = host.querySelector('.pdf-pick-panel');
  const boxes = () => [...host.querySelectorAll('.pdf-pick-row input')];
  const visibleRows = () => [...host.querySelectorAll('.pdf-pick-row')].filter(r => !r.hidden && !r.dataset.out && !r.closest('[hidden]'));
  const scope = () => host.querySelector('.pdf-pick-scope input:checked')?.value || 'todos';
  const fieldSel = host.querySelector('.pdf-filt-campo'), valSel = host.querySelector('.pdf-filt-valor');
  const fillValues = () => {
    if (!fieldSel || !valSel) return;
    const f = fields.find(x => x.key === fieldSel.value);
    valSel.hidden = !f;
    valSel.innerHTML = f ? `<option value="">— escolha o valor —</option>${f.opts.map(o => `<option value="${esc(o.value)}">${esc(o.value)} (${o.n})</option>`).join('')}` : '';
  };
  const filters = () => readFilters(host);
  const refresh = () => {
    const f = filters(), sc = scope();
    host.querySelector('.pdf-filt-datas').hidden = f.periodo !== 'datas';
    host.querySelector('.pdf-filt-base').hidden = f.periodo === 'tudo';
    host.querySelectorAll('.pdf-filt-chips label, .pdf-pick-scope label').forEach(l => l.classList.toggle('is-on', !!l.querySelector('input')?.checked));
    // Situação e um a um respeitam os filtros de período/campo.
    const filtered = applyFilters(items, subs, f);
    const inFilter = new Set(filtered.items.map(i => i.id));
    const doneF = filtered.items.filter(i => recordIsCompleted(i)).length;
    const n = {todos: filtered.items.length, andamento: filtered.items.length - doneF, concluidos: doneF};
    host.querySelectorAll('.pdf-pick-scope small[data-n]').forEach(el => { el.textContent = n[el.dataset.n]; });
    const q = norm(host.querySelector('.pdf-pick-search').value.trim());
    host.querySelectorAll('.pdf-pick-sec').forEach(sec => { sec.hidden = sc !== 'todos' && sec.dataset.status !== sc; });
    host.querySelectorAll('.pdf-pick-row').forEach(row => {
      row.hidden = !!q && !row.dataset.search.includes(q);
      if (inFilter.has(row.dataset.id)) delete row.dataset.out; else row.dataset.out = '1';
      row.classList.toggle('is-on', row.querySelector('input').checked);
    });
    host.querySelectorAll('.pdf-pick-month').forEach(m => { m.hidden = ![...m.querySelectorAll('.pdf-pick-row')].some(r => !r.hidden && !r.dataset.out); });
    const picked = boxes().filter(b => b.checked && !b.closest('.pdf-pick-sec').hidden && !b.closest('.pdf-pick-row').dataset.out).length;
    host.querySelector('.pdf-pick-count').textContent = picked ? `${picked} lançamento${picked === 1 ? '' : 's'} selecionado${picked === 1 ? '' : 's'} para o PDF` : 'Nenhum lançamento selecionado';
    host.querySelector('.pdf-pick-count').classList.toggle('is-empty', !picked);
    // Total ao vivo: o que realmente vai para o PDF.
    const oneByOne = host.querySelector('.pdf-pick-enable')?.checked;
    const pickIds = oneByOne ? new Set(boxes().filter(b => b.checked).map(b => b.value)) : null;
    const res = applyPdfScope(items, subs, {scope: sc, pickIds, filters: f});
    const total = host.querySelector('.pdf-pick-total');
    const label = describe(f, sc, pickIds, groupId, fields);
    total.innerHTML = res.items.length
      ? `<b>Vão entrar ${res.items.length} lançamento${res.items.length === 1 ? '' : 's'}</b>${res.subitems.length ? ` e ${res.subitems.length} subitem${res.subitems.length === 1 ? '' : 's'}` : ''}${label ? `<small>${esc(label)}</small>` : ''}`
      : `<b>Nenhum lançamento entra com essa escolha.</b><small>Troque o período, o campo ou a situação.</small>`;
    total.classList.toggle('is-empty', !res.items.length);
    host.dispatchEvent(new CustomEvent('pdfpick:change', {bubbles: true, detail: {items: res.items.length, subitems: res.subitems.length, label}}));
  };
  host.addEventListener('change', e => {
    if (e.target.classList.contains('pdf-pick-enable')) panel.hidden = !e.target.checked;
    if (e.target === fieldSel) fillValues();
    if (e.target.matches('.pdf-filt-chips input') && e.target.value === 'datas') setTimeout(() => (host.querySelector('.pdf-filt-de.dbr-text') || host.querySelector('.pdf-filt-de'))?.focus(), 0);
    refresh();
  });
  host.addEventListener('input', e => { if (e.target.matches('.pdf-pick-search, .pdf-filt-de, .pdf-filt-ate')) refresh(); });
  host.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !host.contains(b)) return;
    if (b.dataset.mark === 'visiveis') visibleRows().forEach(r => { r.querySelector('input').checked = true; });
    else if (b.dataset.mark) host.querySelectorAll(`.pdf-pick-sec[data-status="${b.dataset.mark}"] .pdf-pick-row`).forEach(r => { if (!r.hidden && !r.dataset.out) r.querySelector('input').checked = true; });
    else if (b.dataset.month) host.querySelectorAll(`.pdf-pick-row[data-month="${b.dataset.month}"]`).forEach(r => { if (!r.dataset.out) r.querySelector('input').checked = true; });
    else if ('clear' in b.dataset) boxes().forEach(x => { x.checked = false; });
    else if ('previous' in b.dataset) boxes().forEach(x => { x.checked = previous.includes(x.value); });
    refresh();
  });
  refresh();
}

function readFilters(host) {
  const periodo = host.querySelector('.pdf-filt-chips input:checked')?.value || 'tudo';
  return {
    periodo,
    de: host.querySelector('.pdf-filt-de:not(.dbr-text)')?.value || '',
    ate: host.querySelector('.pdf-filt-ate:not(.dbr-text)')?.value || '',
    base: host.querySelector('.pdf-filt-basesel')?.value || 'lancamento',
    campo: host.querySelector('.pdf-filt-campo')?.value || '',
    valor: host.querySelector('.pdf-filt-campo')?.value ? (host.querySelector('.pdf-filt-valor')?.value || '') : '',
  };
}
// Frase com tudo o que foi escolhido (vai no topo do PDF e no resumo da janela).
function describe(f, scope, pickIds, groupId, fields) {
  const field = (fields || []).find(x => x.key === f.campo);
  const parts = [];
  const txt = filtersLabel(f, {fieldName: field?.label || '', baseName: baseNames(groupId)[f.base] || ''});
  if (txt) parts.push(txt);
  if (scope === 'andamento') parts.push('Só em andamento'); else if (scope === 'concluidos') parts.push('Só concluídos');
  if (pickIds) parts.push(`${pickIds.size} escolhido${pickIds.size === 1 ? '' : 's'} um a um`);
  return parts.join(' · ');
}

/** Lê a escolha. Retorna {scope, pickIds|null, filters, filterLabel, error}. */
export function readPdfPicker(host) {
  if (!host?.dataset?.group) return {scope: 'todos', pickIds: null, filters: null, filterLabel: ''};
  const groupId = host.dataset.group;
  const scope = host.querySelector('.pdf-pick-scope input:checked')?.value || 'todos';
  const filters = readFilters(host);
  if (filters.periodo === 'datas' && !filters.de && !filters.ate) return {scope, pickIds: null, filters, error: 'Escolha pelo menos uma data (De ou Até) para o período do relatório.'};
  try { localStorage.setItem(filterKey(groupId), JSON.stringify({periodo: filters.periodo, base: filters.base, de: filters.de, ate: filters.ate})); } catch { /* sem memória */ }
  let pickIds = null;
  if (host.querySelector('.pdf-pick-enable')?.checked) {
    const ids = [...host.querySelectorAll('.pdf-pick-row input:checked')].filter(b => !b.closest('.pdf-pick-sec').hidden && !b.closest('.pdf-pick-row').dataset.out).map(b => b.value);
    if (!ids.length) return {scope, pickIds: null, filters, error: 'Marque pelo menos um lançamento para o PDF (ou desligue “Escolher os lançamentos um a um”).'};
    try { localStorage.setItem(memoryKey(groupId), JSON.stringify(ids)); } catch { /* sem memória */ }
    pickIds = new Set(ids);
  }
  const {items, subs} = groupData(groupId);
  const fields = filterFields(groupId, items, subs);
  const res = applyPdfScope(items, subs, {scope, pickIds, filters});
  if (items.length && !res.items.length) return {scope, pickIds, filters, error: 'Nenhum lançamento entra com esse filtro. Troque o período, o campo ou a situação.'};
  return {scope, pickIds, filters: filtersActive(filters) ? filters : null, filterLabel: describe(filters, scope, pickIds, groupId, fields)};
}

/** Há algum recorte (situação, um a um ou filtro)? */
export const pickActive = o => !!(o && (o.pickIds || o.pickSubIds || (o.scope && o.scope !== 'todos') || (o.filters && filtersActive(o.filters))));

if (typeof window !== 'undefined') window.pdfPicker = {render: renderPdfPicker, read: readPdfPicker, apply: applyPdfScope, active: pickActive};
