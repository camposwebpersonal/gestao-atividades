// PDF "Relatório de demandas": um bloco por lançamento, com situação e campos na mesma área.
import {buildDemandRecords, fmtDay} from './demand-report.js?v=cc16a0b3';
import {drawRecordsTable, drawKpis, drawCommonBox, pdfSafe, safePdf} from './pdf-records.js?v=eeeb503f';
import {commonValues} from './record-fields.js?v=5c92756d';
import {askDemandReportOptions} from './report-options.js?v=c2a5b4a8';
import {recordExtra} from './atendimento-meta.js';

const fileName = name => ('RELATORIO-' + (name || 'DEMANDAS')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();

export async function generateDemandPdf(secId, opts) {
  const S = window.S, toast = window.toast || (() => {});
  const sec = S.secs.find(s => s.id === secId); if (!sec) return;
  if (!window.jspdf?.jsPDF) { toast('O gerador de PDF ainda não carregou. Recarregue a página.', 'error'); return; }
  const items = S.items.filter(i => i.atividade_id === secId);
  const itemIds = new Set(items.map(i => i.id));
  const subs = S.subitems.filter(s => itemIds.has(s.item_id));
  if (!opts) {
    opts = await askDemandReportOptions({title: sec.name, groupId: secId, counts: {subitems: subs.length}});
    if (!opts) return;
  }
  toast('Preparando o relatório…', 'info', 6000);
  const secretariat = S.secretarias?.find(s => s.id === sec.demanda_secretaria_id)?.name || '';
  const scoped = window.pdfPicker && (window.pdfPicker.active ? window.pdfPicker.active(opts) : (opts.pickIds || (opts.scope && opts.scope !== 'todos'))) ? window.pdfPicker.apply(items, subs, opts) : {items, subitems: subs};
  let records = buildDemandRecords(scoped.items, scoped.subitems, {...opts, group: sec, templates: S.fieldTemplates || [], secretarias: S.secretarias || []});
  if (opts.includeNotes === false) records.forEach(r => { r.note = ''; });

  // Informações iguais em todos os lançamentos vão para o cabeçalho, não para cada linha.
  const common = commonValues(records.map(r => ({fields: r.fields})));
  if (common.length) records.forEach(r => { r.fields = r.fields.filter(f => !common.some(c => c.label === f.label && c.value === f.value)); });

  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: 'portrait', unit: 'mm', format: 'a4'});
  safePdf(doc);
  const W = 210, H = 297, mx = 10, cw = W - mx * 2, footer = 9, slim = 12;
  const generated = new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const font = (size, bold = false, color = [27, 45, 61]) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); };
  const title = pdfSafe(String(sec.name || 'Demandas').toUpperCase());

  // Cabeçalho completo só na 1ª página; nas demais, faixa fina para sobrar espaço.
  const firstHeader = () => {
    doc.setFillColor(8, 51, 68); doc.rect(0, 0, W, 22, 'F'); doc.setFillColor(21, 132, 91); doc.rect(0, 21, W, 1.4, 'F');
    if (logo) { const h = 14, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', W - mx - w, 4, w, h, 'demand-logo', 'FAST'); }
    font(7.5, true, [152, 229, 203]); doc.text('PREFEITURA MUNICIPAL DE SERTÂNIA', mx, 7.5);
    font(13, true, [255, 255, 255]); doc.text('RELATÓRIO DE DEMANDAS', mx, 14);
    font(7.2, false, [218, 235, 240]); doc.text('Gestão de Atividades  •  Emitido em ' + generated, mx, 18.8);
  };
  const slimHeader = () => {
    doc.setFillColor(8, 51, 68); doc.rect(0, 0, W, slim - 3, 'F'); doc.setFillColor(21, 132, 91); doc.rect(0, slim - 3, W, 0.8, 'F');
    font(7.5, true, [255, 255, 255]); doc.text(doc.splitTextToSize(title, cw - 50)[0], mx, 5.8);
    font(6.8, false, [218, 235, 240]); doc.text('Relatório de demandas  •  ' + generated, W - mx, 5.8, {align: 'right'});
  };
  const pageFooter = () => {
    doc.setDrawColor(21, 132, 91); doc.setLineWidth(0.4); doc.line(mx, H - footer, W - mx, H - footer);
    font(6.6, false, [70, 88, 102]); doc.text('Prefeitura Municipal de Sertânia — Sistema de Gestão de Atividades', mx, H - 4.2);
  };

  firstHeader();
  let y = 29;
  font(15, true, [12, 42, 62]);
  const tl = doc.splitTextToSize(title, cw); doc.text(tl, mx, y); y += tl.length * 6;
  const sub = [secretariat && secretariat.toUpperCase(), (sec.assunto || recordExtra(sec).assunto) && 'Assunto: ' + (sec.assunto || recordExtra(sec).assunto), sec.responsaveis && 'Responsáveis: ' + sec.responsaveis, sec.start_date && 'Início: ' + fmtDay(sec.start_date), sec.end_date && 'Término: ' + fmtDay(sec.end_date)].filter(Boolean).map(pdfSafe).join('   •   ');
  if (sub) { font(7.8, true, [21, 110, 75]); const l = doc.splitTextToSize(sub, cw); doc.text(l, mx, y); y += l.length * 3.6 + 1.5; }
  // Filtro escolhido na janela (período, campo, situação): fica claro no topo o recorte do relatório.
  if (opts.filterLabel) {
    font(7.6, false, [15, 50, 40]); const l = doc.splitTextToSize(pdfSafe('Filtro: ' + opts.filterLabel), cw - 7), h = l.length * 3.3 + 4;
    doc.setFillColor(232, 247, 238); doc.setDrawColor(167, 220, 188); doc.roundedRect(mx, y, cw, h, 1.5, 1.5, 'FD'); doc.setFillColor(21, 132, 91); doc.rect(mx, y, 1.6, h, 'F');
    doc.text(l, mx + 4.5, y + 4.3); y += h + 3;
  }
  if (sec.observacoes) {
    font(7.4, false, [60, 80, 95]); const l = doc.splitTextToSize(pdfSafe(sec.observacoes), cw - 7), h = l.length * 3.3 + 4;
    doc.setFillColor(245, 249, 251); doc.setDrawColor(210, 224, 232); doc.roundedRect(mx, y, cw, h, 1.5, 1.5, 'FD'); doc.setFillColor(21, 132, 91); doc.rect(mx, y, 1.6, h, 'F');
    doc.text(l, mx + 4.5, y + 4.3); y += h + 3;
  }
  // ── Separação ATENDIDOS × AINDA NÃO ATENDIDOS (regra do Ricardo, 01/12/2026) ──
  // Cada pedido (lançamento principal) leva junto os seus subitens. Quem lê entende na hora o que já foi feito e o que falta.
  const blocos = [];
  records.forEach(r => { if (r.level === 0 || !blocos.length) blocos.push([r]); else blocos[blocos.length - 1].push(r); });
  const peso = b => (b[0].urgency === 'vermelho' ? 0 : b[0].priority ? 1 : b[0].late ? 2 : b[0].urgency === 'amarelo' ? 3 : 4);
  const feitos = blocos.filter(b => b[0].done);
  const faltam = blocos.filter(b => !b[0].done).sort((a, b) => peso(a) - peso(b) || String(a[0].createdAt || '').localeCompare(String(b[0].createdAt || '')));
  // em cada lista some o que a própria lista já diz ("Pendente" na de não atendidos; urgência na de atendidos)
  const limpaSelos = (r, feito) => ({...r, note: String(r.note || '').replace(/\s*\n+\s*/g, ' · '),
    badges: (r.badges || []).filter(b => feito ? b.tone === 'done' || b.tone === 'star' || r.level : b.tone !== 'pending')});
  const renumera = (lista, feito) => lista.flatMap((b, i) => b.map(r => ({...limpaSelos(r, feito), num: String(i + 1) + String(r.num || '').replace(/^\d+/, '')})));
  const mains = records.filter(r => r.level === 0), all = records;
  const nFeitos = feitos.length, nFaltam = faltam.length, nTotal = nFeitos + nFaltam;
  const urgentes = faltam.filter(b => b[0].urgency === 'vermelho').length;
  const mostrarFeitos = opts.includeDone !== false;

  // frase da situação, em português simples
  if (nTotal) {
    const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
    const frase = !mostrarFeitos ? `${plural(nFaltam, 'pedido aguarda', 'pedidos aguardam')} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`
      : nFeitos === nTotal ? `Todos os ${nTotal} pedidos já foram atendidos.`
      : nFeitos === 0 ? `Dos ${plural(nTotal, 'pedido', 'pedidos')}, nenhum foi atendido ainda: ${nFaltam === 1 ? 'ele aguarda' : 'todos aguardam'} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`
      : `Dos ${plural(nTotal, 'pedido', 'pedidos')}, ${plural(nFeitos, 'já foi atendido', 'já foram atendidos')} e ${plural(nFaltam, 'ainda aguarda', 'ainda aguardam')} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`;
    font(10.5, true, [12, 42, 62]); const fl = doc.splitTextToSize(pdfSafe(frase), cw); doc.text(fl, mx, y + 3.6); y += fl.length * 4.6 + 1.5;
    if (mostrarFeitos) { // barra: verde = atendidos, âmbar = aguardando
      const fw = cw * (nFeitos / nTotal);
      doc.setFillColor(253, 236, 200); doc.roundedRect(mx, y, cw, 2.2, 1.1, 1.1, 'F');
      if (fw > 0) { doc.setFillColor(22, 140, 80); doc.roundedRect(mx, y, Math.max(fw, 2.2), 2.2, 1.1, 1.1, 'F'); }
      font(6.8, true, [22, 110, 70]); doc.text(`${Math.round(nFeitos * 100 / nTotal)}% atendido`, mx, y + 5.8);
      font(6.8, true, [150, 85, 10]); doc.text(`${Math.round(nFaltam * 100 / nTotal)}% aguardando`, W - mx, y + 5.8, {align: 'right'}); y += 8.5;
    }
  }
  y = drawKpis(doc, mx, y, cw, [
    {value: mains.length, label: 'Pedidos'},
    ...(mostrarFeitos ? [{value: nFeitos, label: 'Atendidos', fill: [236, 248, 241], color: [15, 95, 50]}] : []),
    {value: nFaltam, label: 'Aguardando', fill: [255, 248, 230], color: [150, 85, 10]},
    {value: urgentes, label: 'Urgentes', fill: [253, 240, 238], color: [160, 28, 20]},
    {value: all.filter(r => r.late).length, label: 'Atrasados', fill: [253, 240, 238], color: [160, 28, 20]},
    ...(all.length - mains.length ? [{value: all.length - mains.length, label: 'Subitens'}] : []),
  ]) + 3;
  if (common.length) y = drawCommonBox(doc, mx, y, cw, common) + 3;

  const margem = {left: mx, right: mx, top: slim + 2, bottom: footer + 3};
  const onPage = data => { if (data.pageNumber > 1) slimHeader(); pageFooter(); };
  // faixa de título de cada lista: cor + bolinha com símbolo desenhado (fontes do PDF não têm emoji)
  const faixa = (titulo, sub, n, cor, fundo, simbolo) => {
    if (y > H - footer - 34) { doc.addPage(); slimHeader(); pageFooter(); y = slim + 4; }
    doc.setFillColor(...fundo); doc.roundedRect(mx, y, cw, 11, 2, 2, 'F'); doc.setFillColor(...cor); doc.roundedRect(mx, y, 2.2, 11, 1, 1, 'F');
    const cx = mx + 8.5, cy = y + 5.5; doc.setFillColor(...cor); doc.circle(cx, cy, 3.3, 'F'); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.7);
    if (simbolo === 'ok') { doc.line(cx - 1.6, cy + 0.1, cx - 0.4, cy + 1.3); doc.line(cx - 0.4, cy + 1.3, cx + 1.7, cy - 1.3); }
    else { doc.circle(cx, cy, 2, 'S'); doc.line(cx, cy, cx, cy - 1.3); doc.line(cx, cy, cx + 1, cy + 0.5); }
    font(11, true, cor); doc.text(pdfSafe(titulo), mx + 14, y + 5.2);
    font(7.2, false, [70, 84, 98]); doc.text(pdfSafe(sub), mx + 14, y + 9);
    font(16, true, cor); doc.text(String(n), W - mx - 4, y + 7.6, {align: 'right'});
    y += 13;
  };
  const vazio = texto => { font(8.2, false, [90, 104, 118]); doc.setFillColor(248, 250, 252); doc.roundedRect(mx, y, cw, 8, 1.5, 1.5, 'F'); doc.text(pdfSafe(texto), mx + 4, y + 5.2); y += 11; };
  const lista = recs => { y = drawRecordsTable(doc, recs, {startY: y, width: cw, head: ['Nº', 'PEDIDO, SITUAÇÃO E INFORMAÇÕES'], margin: margem, onPage}) + 5; };

  if (!nTotal) { drawRecordsTable(doc, [{num: '—', level: 0, title: 'Nenhum lançamento para os filtros escolhidos.', badges: [], fields: []}], {startY: y, width: cw, head: ['Nº', 'SOLICITAÇÃO, SITUAÇÃO E INFORMAÇÕES'], margin: margem, onPage}); }
  else {
    if (mostrarFeitos) {
      faixa('JÁ ATENDIDOS', 'Pedidos concluídos, com a data do atendimento', nFeitos, [15, 110, 60], [232, 246, 238], 'ok');
      if (nFeitos) lista(renumera(feitos, true)); else vazio('Nenhum pedido foi marcado como atendido até agora.');
    }
    // a lista do que falta começa em folha nova quando já houve a lista dos atendidos: dá para entregar separado
    if (mostrarFeitos && nFeitos && nFaltam) { doc.addPage(); slimHeader(); pageFooter(); y = slim + 4; }
    faixa('AINDA NÃO ATENDIDOS', 'Aguardando atendimento · urgentes e mais antigos primeiro', nFaltam, [168, 92, 8], [255, 244, 224], 'espera');
    if (nFaltam) lista(renumera(faltam, false)); else vazio('Nenhum pedido aguardando: tudo atendido.');
  }
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p++) { doc.setPage(p); font(6.8, true, [8, 51, 68]); doc.text(`${p}/${pages}`, W - mx, H - 4.2, {align: 'right'}); }
  window.pdfRodape?.todas(doc, {h: footer, cor: [8, 51, 68], secretaria: secretariat});
  doc.save(fileName([sec.name, opts.filters && window.reportFilters?.filtersSlug(opts.filters)].filter(Boolean).join(' ')) + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('Relatório gerado!', 'success');
}
