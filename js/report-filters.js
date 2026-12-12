// Filtros dos relatórios (PDF): período e "só onde um campo tem um valor".
// Sem DOM: usado pela escolha de lançamentos do PDF (js/pdf-picker.js), pelos geradores de PDF
// e pelos testes (tests/report-filters.test.mjs).
//
// Regra de quem entra (vale para período e para campo):
//   • o lançamento (item) entra quando ELE atende ao filtro ou quando algum subitem dele entra;
//   • o subitem entra quando ELE atende ao filtro; se ele não tem aquela informação (sem data,
//     campo vazio), herda do item pai. Ex.: pipa — o local (item) é antigo, mas só as entregas
//     (subitens) de novembro entram no relatório de novembro.

export const PERIODOS = [
  ['tudo', 'Tudo'],
  ['mes', 'Este mês'],
  ['mes-passado', 'Mês passado'],
  ['30d', 'Últimos 30 dias'],
  ['ano', 'Este ano'],
  ['datas', 'Escolher datas'],
];
export const BASES = [
  ['lancamento', 'Data do lançamento'],
  ['conclusao', 'Data da conclusão'],
  ['prazo', 'Prazo'],
];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
export const BUILTIN_FIELDS = [['responsaveis', 'Responsável'], ['solicitante', 'Solicitante'], ['urgencia', 'Urgência']];

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const br = day => (day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.split('-').reverse().join('/') : '');

/** Intervalo {from, to} (AAAA-MM-DD, inclusivo) do período escolhido; null = sem filtro de data. */
export function periodRange(periodo = 'tudo', {de = '', ate = ''} = {}, hoje = new Date()) {
  const y = hoje.getFullYear(), m = hoje.getMonth();
  switch (periodo) {
    case 'mes': return {from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0))};
    case 'mes-passado': return {from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0))};
    case '30d': return {from: iso(new Date(y, m, hoje.getDate() - 29)), to: iso(hoje)};
    case 'ano': return {from: `${y}-01-01`, to: `${y}-12-31`};
    case 'datas': {
      let from = /^\d{4}-\d{2}-\d{2}$/.test(de) ? de : null, to = /^\d{4}-\d{2}-\d{2}$/.test(ate) ? ate : null;
      if (from && to && from > to) [from, to] = [to, from];
      return from || to ? {from, to} : null;
    }
    default: return null;
  }
}

// Dia (AAAA-MM-DD) de uma data guardada. Datas de calendário ("2026-11-05", "2026-11-05T12:00:00",
// "2026-11-05T00:00:00+00:00") valem pelo dia escrito; carimbos de hora (created_at) pelo dia local.
export function dayOf(value) {
  if (!value) return '';
  const s = String(value);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:$|T00:00:00(?:\.0+)?(?:Z|\+00:?00)?$|T12:00:00(?:\.0+)?$)/);
  if (m) return m[1];
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? (s.match(/^\d{4}-\d{2}-\d{2}/) || [''])[0] : iso(d);
}

/** Dia do registro pela base escolhida ('' quando não tem). */
export function recordDay(rec, base = 'lancamento') {
  if (!rec) return '';
  if (base === 'conclusao') return dayOf(rec.conclusion_date);
  if (base === 'prazo') return dayOf(rec.deadline_date);
  return dayOf(rec.start_date) || dayOf(rec.created_at);
}

const extraOf = rec => {
  const ef = rec?.extra_fields;
  if (!ef) return {};
  if (typeof ef === 'string') { try { return JSON.parse(ef) || {}; } catch { return {}; } }
  return ef;
};
function customValue(rec, name) {
  if (typeof globalThis._efv === 'function') return globalThis._efv(rec, name);
  const ef = extraOf(rec), key = norm(name);
  const hit = Object.keys(ef).find(k => norm(k) === key);
  return hit === undefined ? undefined : ef[hit];
}
/** Lista de valores (texto) de um campo do registro; [] quando vazio. Campo: 'ef:NOME' ou campo fixo. */
export function fieldValues(rec, campo) {
  if (!campo) return [];
  let v = campo.startsWith('ef:') ? customValue(rec, campo.slice(3)) : rec?.[campo];
  if (v === undefined || v === null) return [];
  if (typeof v === 'string' && /^\s*\[/.test(v)) { try { v = JSON.parse(v); } catch { /* texto comum */ } }
  const list = Array.isArray(v) ? v : (typeof v === 'object' ? [v.label ?? v.value ?? ''] : [v]);
  return list.map(x => String(x ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export function filtersActive(f = {}) {
  return !!(periodRange(f.periodo, f) || (f.campo && f.valor));
}

/** Aplica período e campo/valor. Devolve {items, subitems}. */
export function applyFilters(items, subitems, f = {}, hoje = new Date()) {
  const range = periodRange(f.periodo, f, hoje);
  const want = f.campo && f.valor ? norm(f.valor) : '';
  if (!range && !want) return {items, subitems};
  const checks = [];
  if (range) checks.push(rec => { const d = recordDay(rec, f.base); if (!d) return null; return (!range.from || d >= range.from) && (!range.to || d <= range.to); });
  if (want) checks.push(rec => { const vals = fieldValues(rec, f.campo); if (!vals.length) return null; return vals.some(v => norm(v) === want); });
  const own = rec => checks.map(c => c(rec));
  const itemOk = new Map(items.map(i => [i.id, own(i)]));
  const subsByItem = new Map();
  const keptSubs = subitems.filter(s => {
    const parent = itemOk.get(s.item_id);
    if (!parent) return false;
    const ok = own(s).every((r, k) => r === true || (r === null && parent[k] === true));
    if (ok) subsByItem.set(s.item_id, true);
    return ok;
  });
  const keptItems = items.filter(i => itemOk.get(i.id).every(r => r === true) || subsByItem.has(i.id));
  const keep = new Set(keptItems.map(i => i.id));
  return {items: keptItems, subitems: keptSubs.filter(s => keep.has(s.item_id))};
}

/** Valores existentes de um campo nos registros, com quantidade (mais usados primeiro). */
export function fieldOptions(records, campo) {
  const map = new Map();
  for (const rec of records) for (const v of fieldValues(rec, campo)) {
    const k = norm(v); const cur = map.get(k);
    if (cur) cur.n++; else map.set(k, {value: v, n: 1});
  }
  return [...map.values()].sort((a, b) => b.n - a.n || a.value.localeCompare(b.value, 'pt-BR'));
}

/** Texto do período ("novembro de 2026", "01/11/2026 a 15/11/2026", "a partir de 01/11/2026"). */
export function periodText(f = {}, hoje = new Date()) {
  const r = periodRange(f.periodo, f, hoje);
  if (!r) return '';
  if (r.from && r.to) {
    const [fy, fm, fd] = r.from.split('-').map(Number), [ty, tm, td] = r.to.split('-').map(Number);
    const lastDay = new Date(ty, tm, 0).getDate();
    if (fy === ty && fm === tm && fd === 1 && td === lastDay) return `${MESES[fm - 1]} de ${fy}`;
    if (fy === ty && fm === 1 && fd === 1 && tm === 12 && td === 31) return `ano de ${fy}`;
    if (r.from === r.to) return br(r.from);
    return `${br(r.from)} a ${br(r.to)}`;
  }
  return r.from ? `a partir de ${br(r.from)}` : `até ${br(r.to)}`;
}

/** Frase do filtro para o PDF e para a tela. fieldName = nome legível do campo; baseName = nome da data. */
export function filtersLabel(f = {}, {fieldName = '', baseName = ''} = {}, hoje = new Date()) {
  const parts = [];
  const p = periodText(f, hoje);
  if (p) parts.push(`Período: ${p}` + (baseName ? ` (pela ${baseName.toLowerCase()})` : ''));
  if (f.campo && f.valor) parts.push(`${fieldName || f.campo.replace(/^ef:/, '')}: ${f.valor}`);
  return parts.join(' · ');
}

/** Pedaço para o nome do arquivo: "NOV-2026", "01-11-2026-A-15-11-2026"… ('' sem período). */
export function filtersSlug(f = {}, hoje = new Date()) {
  const r = periodRange(f.periodo, f, hoje);
  if (!r) return '';
  const d = s => s.split('-').reverse().join('-');
  if (r.from && r.to) {
    const [fy, fm, fd] = r.from.split('-').map(Number), [ty, tm, td] = r.to.split('-').map(Number);
    if (fy === ty && fm === tm && fd === 1 && td === new Date(ty, tm, 0).getDate()) return `${MES3[fm - 1]}-${fy}`;
    if (fy === ty && fm === 1 && fd === 1 && tm === 12 && td === 31) return String(fy);
    return r.from === r.to ? d(r.from) : `${d(r.from)}-A-${d(r.to)}`;
  }
  return r.from ? `DESDE-${d(r.from)}` : `ATE-${d(r.to)}`;
}

if (typeof window !== 'undefined') window.reportFilters = {PERIODOS, BASES, BUILTIN_FIELDS, periodRange, recordDay, dayOf, fieldValues, fieldOptions, applyFilters, filtersActive, filtersLabel, filtersSlug, periodText, norm, br};
