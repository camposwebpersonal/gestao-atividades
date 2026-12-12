// "📊 Relatório agrupado por um campo" (janela Relatório em PDF › Agrupado por um campo).
// Neuro-UX (docs/NEURO-UX.md): situação em uma frase → números → resumo de cada valor com barra
// e porcentagem → detalhe de cada valor. Cabeçalho compacto, "Página X de Y", datas dd/mm/aaaa,
// nenhuma coluna vazia. Respeita a mesma escolha da janela (período, "só onde", situação, um a um).
import {recordIsCompleted} from './completed-archive.js?v=bb2eac18';
import {fieldValues, recordDay, br, norm} from './report-filters.js?v=756b6add';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const VAZIO = '(Não informado)';
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const pct = (n, total) => (total ? Math.round(n / total * 1000) / 10 : 0).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + '%';

/** Nome do campo como aparece para o usuário. */
export function groupFieldName(sec, campo) {
  if (campo === '__situacao') return 'Situação';
  if (campo === '__mes') return 'Mês';
  if (campo === 'secretaria_id') return 'Secretaria';
  if (campo === 'responsaveis') return window.fieldLabel?.(sec, 'responsaveis') || 'Responsável';
  return campo;
}

/** Valores de um registro para o campo do agrupamento (um registro pode ter mais de um valor). */
export function groupValues(rec, campo, {secretarias = [], hoje = new Date()} = {}) {
  if (campo === '__situacao') {
    if (recordIsCompleted(rec)) return ['Concluído'];
    const prazo = recordDay(rec, 'prazo'), dia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    return [prazo && prazo < dia ? 'Atrasado' : 'Em andamento'];
  }
  if (campo === '__mes') {
    const d = recordDay(rec, 'lancamento');
    return d ? [`${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`] : [];
  }
  if (campo === 'secretaria_id') {
    const s = secretarias.find(x => x.id === rec.secretaria_id);
    return s?.name ? [s.name] : [];
  }
  if (campo === 'responsaveis') return String(rec.responsaveis || '').split(/[,;]+/).map(v => v.trim()).filter(Boolean);
  return fieldValues(rec, 'ef:' + campo);
}

/** Monta os grupos: [{value, recs, done}] já ordenados (mais lançamentos primeiro; mês em ordem de data). */
export function buildGroups(records, campo, ctx = {}) {
  const map = new Map();
  for (const rec of records) {
    const vals = groupValues(rec, campo, ctx);
    for (const v of (vals.length ? vals : [VAZIO])) {
      const k = v === VAZIO ? '\u0000' : norm(v);
      if (!map.has(k)) map.set(k, {value: v, recs: [], done: 0, sort: v === VAZIO ? '' : (campo === '__mes' ? recordDay(rec, 'lancamento').slice(0, 7) : '')});
      const g = map.get(k); g.recs.push(rec); if (recordIsCompleted(rec)) g.done++;
    }
  }
  const order = {'Atrasado': 0, 'Em andamento': 1, 'Concluído': 2};
  return [...map.values()].sort((a, b) => {
    if ((a.value === VAZIO) !== (b.value === VAZIO)) return a.value === VAZIO ? 1 : -1;
    if (campo === '__mes') return a.sort.localeCompare(b.sort);
    if (campo === '__situacao') return order[a.value] - order[b.value];
    return b.recs.length - a.recs.length || a.value.localeCompare(b.value, 'pt-BR');
  });
}

/** Quem é a unidade do relatório: itens (padrão) ou subitens (campo só existe nos subitens). */
function unitOf(campo, secId, items, subs) {
  const S = window.S || {};
  if (campo.startsWith('__')) return 'item';
  if (campo === 'responsaveis' || campo === 'secretaria_id') {
    const has = r => groupValues(r, campo, {secretarias: S.secretarias || []}).length;
    return items.some(has) || !subs.some(has) ? 'item' : 'sub';
  }
  const tpls = (S.fieldTemplates || []).filter(t => t.atividade_id === secId && norm(t.field_name) === norm(campo));
  if (tpls.length && tpls.every(t => t.scope === 'subitem')) return 'sub';
  if (!tpls.length && !items.some(i => fieldValues(i, 'ef:' + campo).length) && subs.some(s => fieldValues(s, 'ef:' + campo).length)) return 'sub';
  return 'item';
}

const fileName = (...parts) => ('RELATORIO-' + parts.filter(Boolean).join('-')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();

export async function gerarPdfRelatorio(secId, campo, opts = {}) {
  const S = window.S || {}, toast = window.toast || (() => {});
  const sec = (S.secs || []).find(s => s.id === secId); if (!sec || !campo) return;
  const ccn = window.ccnPdf;
  if (!window.jspdf?.jsPDF || !ccn) { toast('O gerador de PDF ainda não carregou. Tente de novo em alguns segundos.', 'error'); return; }
  toast('Preparando o relatório agrupado…', 'info', 8000);

  let items = (S.items || []).filter(i => i.atividade_id === secId).sort((a, b) => (a.order_num || 0) - (b.order_num || 0));
  const ids = new Set(items.map(i => i.id));
  let subs = (S.subitems || []).filter(s => ids.has(s.item_id));
  if (window.pdfPicker?.active?.(opts)) ({items, subitems: subs} = window.pdfPicker.apply(items, subs, opts));

  const ctx = {secretarias: S.secretarias || []};
  const unit = unitOf(campo, secId, items, subs);
  const records = unit === 'sub' ? subs : items;
  const parentName = new Map(items.map(i => [i.id, i.description || '']));
  const nome = groupFieldName(sec, campo);
  const groups = buildGroups(records, campo, ctx);
  const total = records.length;
  const unitTxt = unit === 'sub' ? ['subitem', 'subitens'] : ['lançamento', 'lançamentos'];
  const done = records.filter(r => recordIsCompleted(r)).length;
  const semValor = groups.find(g => g.value === VAZIO)?.recs.length || 0;
  const multi = groups.reduce((n, g) => n + g.recs.length, 0) > total;

  const {jsPDF} = window.jspdf;
  const doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  (window.safePdf || (d => d))(doc);
  const W = 210, H = 297, mx = 10, cw = W - mx * 2, FOOT = 12, BOTTOM = H - FOOT - 3;
  let logo = null; try { logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120); } catch { /* sem logo */ }
  const C = ccn.C;
  const font = (size, bold = false, color = C.text) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); };
  const title = String(sec.name || 'Relatório').toUpperCase();
  const sub = `Relatório agrupado por ${nome}  ·  emitido em ${ccn.hoje()}`;
  let y = ccn.header(doc, {W, title, sub, logo});
  const top = 21;
  const page = () => { doc.addPage(); y = ccn.header(doc, {W, title, sub, logo}); };
  const need = h => { if (y + h > BOTTOM) page(); };

  // 1) Situação em uma frase
  const maior = groups.find(g => g.value !== VAZIO);
  const frase = [
    maior ? `O valor mais comum é ${maior.value}, com ${plural(maior.recs.length, unitTxt[0], unitTxt[1])} (${pct(maior.recs.length, total)}).` : '',
    semValor ? `${plural(semValor, unitTxt[0], unitTxt[1])} sem ${nome} preenchido.` : '',
    multi ? 'Alguns têm mais de um valor e aparecem em cada um deles.' : '',
    opts.filterLabel ? `Filtro: ${opts.filterLabel}.` : '',
  ].filter(Boolean).join(' ');
  y = ccn.situation(doc, {x: mx, y, w: cw, mood: total ? 'calm' : 'focus',
    titulo: total ? `${plural(total, unitTxt[0], unitTxt[1])} em ${plural(groups.length, 'valor', 'valores')} de ${nome}` : 'Nenhum lançamento para essa escolha',
    frase: total ? frase : 'Troque o período, o campo ou a situação na janela do PDF e gere de novo.'});

  if (total) {
    // 2) Números
    const cards = [
      {label: unitTxt[1], value: String(total), tone: 'total'},
      {label: 'valores diferentes', value: String(groups.filter(g => g.value !== VAZIO).length), tone: 'zero'},
      {label: 'concluídos', value: String(done), sub: pct(done, total), tone: done === total ? 'paid' : 'zero'},
    ];
    if (semValor) cards.push({label: 'sem ' + nome, value: String(semValor), tone: 'pend'});
    y = ccn.kpis(doc, {x: mx, y, w: cw, cards});

    // 3) Resumo: um valor por linha, com barra da porcentagem
    font(10, true, C.ink); doc.text(`Resumo por ${nome}`, mx, y + 4); y += 6;
    const maxN = Math.max(...groups.map(g => g.recs.length));
    doc.autoTable({
      ...ccn.table, startY: y, margin: {left: mx, right: mx, top: top + 2, bottom: FOOT + 4},
      head: [[nome, 'Qtd.', '%', '', 'Concluídos']],
      body: groups.map(g => [g.value, String(g.recs.length), pct(g.recs.length, total), '', `${g.done} (${pct(g.done, g.recs.length)})`]),
      columnStyles: {0: {cellWidth: 70, fontStyle: 'bold', textColor: C.ink}, 1: {cellWidth: 14, halign: 'right'}, 2: {cellWidth: 16, halign: 'right'}, 3: {cellWidth: 'auto'}, 4: {cellWidth: 30, halign: 'right'}},
      didParseCell: d => { if (d.section === 'body' && d.row.raw[0] === VAZIO) { d.cell.styles.textColor = C.muted; d.cell.styles.fontStyle = 'italic'; } },
      didDrawCell: d => {
        if (d.section !== 'body' || d.column.index !== 3) return;
        const n = groups[d.row.index].recs.length, w = (d.cell.width - 3) * n / maxN;
        doc.setFillColor(226, 232, 240); doc.roundedRect(d.cell.x + 1.5, d.cell.y + d.cell.height / 2 - 1.3, d.cell.width - 3, 2.6, 1.3, 1.3, 'F');
        if (w > 0) { doc.setFillColor(16, 150, 110); doc.roundedRect(d.cell.x + 1.5, d.cell.y + d.cell.height / 2 - 1.3, Math.max(2.6, w), 2.6, 1.3, 1.3, 'F'); }
      },
      didDrawPage: d => { if (d.pageNumber > 1) ccn.header(doc, {W, title, sub, logo}); },
    });
    y = doc.lastAutoTable.finalY + 7;

    // 4) Detalhe de cada valor
    const tpls = (S.fieldTemplates || []).filter(t => t.atividade_id === secId);
    const others = rec => (window.recordCustomFields?.(rec, tpls) || []).filter(f => norm(f.key) !== norm(campo)).map(f => `${f.label}: ${f.value}`).join('\n');
    const showParent = unit === 'sub';
    for (const g of groups) {
      need(24);
      doc.setFillColor(232, 247, 238); doc.roundedRect(mx, y, cw, 8, 1.6, 1.6, 'F');
      doc.setFillColor(...C.head); doc.roundedRect(mx, y, 1.6, 8, .8, .8, 'F');
      font(9.6, true, C.ink); ccn.fitText(doc, g.value, mx + 4, y + 5.4, cw - 60, 9.6, 7);
      font(8, true, C.green); doc.text(`${plural(g.recs.length, unitTxt[0], unitTxt[1])} · ${pct(g.recs.length, total)}`, mx + cw - 3, y + 5.4, {align: 'right'});
      y += 10;
      const rows = g.recs.map((r, i) => {
        const dia = br(recordDay(r, 'lancamento'));
        const situ = groupValues(r, '__situacao')[0];
        return {cols: [String(i + 1), r.description || '', ...(showParent ? [parentName.get(r.item_id) || ''] : []), dia, situ, others(r)], late: situ === 'Atrasado', ok: situ === 'Concluído'};
      });
      const hasOthers = rows.some(r => r.cols[r.cols.length - 1]);
      const hasDate = rows.some(r => r.cols[showParent ? 3 : 2]);
      const keep = (_, k) => !((k === (showParent ? 3 : 2) && !hasDate) || (k === rows[0].cols.length - 1 && !hasOthers));
      const head = ['#', unit === 'sub' ? 'Subitem' : 'Lançamento', ...(showParent ? ['Item'] : []), 'Data', 'Situação', 'Outros dados'].filter(keep);
      doc.autoTable({
        ...ccn.table, startY: y, margin: {left: mx, right: mx, top: top + 2, bottom: FOOT + 4}, rowPageBreak: 'avoid',
        head: [head], body: rows.map(r => r.cols.filter(keep)),
        columnStyles: {0: {cellWidth: 8, halign: 'center', textColor: C.muted}, 1: {cellWidth: hasOthers ? 52 : 'auto', fontStyle: 'bold', textColor: C.ink}},
        didParseCell: d => {
          if (d.section !== 'body') return;
          const name = head[d.column.index];
          if (name === 'Data') d.cell.styles.cellWidth = 19;
          if (name === 'Situação') { d.cell.styles.cellWidth = 23; const r = rows[d.row.index]; d.cell.styles.textColor = r.late ? C.red : r.ok ? C.green : C.amber; d.cell.styles.fontStyle = 'bold'; }
          if (name === 'Item') d.cell.styles.cellWidth = 36;
          if (name === 'Outros dados') d.cell.styles.fontSize = 7.2;
        },
        didDrawPage: d => { if (d.pageNumber > 1) ccn.header(doc, {W, title, sub, logo}); },
      });
      y = doc.lastAutoTable.finalY + 6;
    }
  }

  window.pdfRodape?.todas(doc, {h: FOOT - 4, cor: C.band, texto: 'Relatório por ' + nome});
  const slug = opts.filters && window.reportFilters ? window.reportFilters.filtersSlug(opts.filters) : '';
  doc.save(fileName(sec.name, 'por', nome, slug) + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('Relatório gerado!', 'success');
}

if (typeof window !== 'undefined') window.gerarPdfRelatorio = gerarPdfRelatorio;
