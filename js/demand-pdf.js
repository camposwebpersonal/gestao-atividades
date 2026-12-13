// PDF "Relatório de demandas": folha deitada, cabeçalho compacto e uma linha por pedido (mesmo desenho do PDF do bot).
import {buildDemandRecords, fmtDay} from './demand-report.js?v=cc16a0b3';
import {drawCompactHeader, drawCommonBox, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=a899e466';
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

  // Folha deitada e tabela compacta (mesmo desenho do PDF do bot do Telegram): uma linha por pedido.
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  safePdf(doc);
  const W = 297, H = 210, mx = 10, cw = W - mx * 2, footer = 8, band = 9;
  const generated = new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const font = (size, bold = false, color = [27, 45, 61]) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); };
  const title = pdfSafe(String(sec.name || 'Demandas').toUpperCase());

  // Faixa fina igual em todas as folhas: sobra espaço para a lista.
  // Faixa clara e leve (neuroarquitetura: nada pesado no topo), com o brasão e uma linha verde-água.
  const pageHeader = () => {
    doc.setFillColor(247, 251, 249); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(34, 150, 90); doc.rect(0, band - 0.6, W * 0.5, 0.6, 'F'); doc.setFillColor(16, 140, 150); doc.rect(W * 0.5, band - 0.6, W * 0.5, 0.6, 'F');
    let lx = mx;
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'demand-logo', 'FAST'); lx += w + 2.5; }
    font(7.4, true, [11, 37, 64]); doc.text('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  RELATÓRIO DE DEMANDAS', lx, 5.6);
    font(6.8, false, [84, 100, 116]); doc.text('Emitido em ' + generated, W - mx, 5.6, {align: 'right'});
  };
  pageHeader();
  let y = band + 3.5;

  // ── Separação ATENDIDOS × AINDA NÃO ATENDIDOS (regra do Ricardo, 01/12/2026) ──
  // Cada pedido (lançamento principal) leva junto os seus subitens. Quem lê entende na hora o que já foi feito e o que falta.
  const blocos = [];
  records.forEach(r => { if (r.level === 0 || !blocos.length) blocos.push([r]); else blocos[blocos.length - 1].push(r); });
  const peso = b => (b[0].urgency === 'vermelho' ? 0 : b[0].priority ? 1 : b[0].late ? 2 : b[0].urgency === 'amarelo' ? 3 : 4);
  const feitos = blocos.filter(b => b[0].done);
  const faltam = blocos.filter(b => !b[0].done).sort((a, b) => peso(a) - peso(b) || String(a[0].createdAt || '').localeCompare(String(b[0].createdAt || '')));
  const mains = records.filter(r => r.level === 0), all = records;
  const nFeitos = feitos.length, nFaltam = faltam.length, nTotal = nFeitos + nFaltam;
  const urgentes = faltam.filter(b => b[0].urgency === 'vermelho').length;
  const atrasados = all.filter(r => r.late).length;
  const mostrarFeitos = opts.includeDone !== false;

  // título + números + barra (cabeçalho compacto)
  y = drawCompactHeader(doc, mx, y, cw, title, [
    {value: mains.length, label: mains.length === 1 ? 'pedido' : 'pedidos', color: [8, 81, 71]},
    ...(mostrarFeitos ? [{value: nFeitos, label: nFeitos === 1 ? 'atendido' : 'atendidos', color: [15, 95, 50]}] : []),
    {value: nFaltam, label: 'aguardando', color: [122, 72, 0]},
    ...(urgentes ? [{value: urgentes, label: urgentes === 1 ? 'urgente' : 'urgentes', color: [160, 28, 20]}] : []),
    ...(atrasados ? [{value: atrasados, label: atrasados === 1 ? 'atrasado' : 'atrasados', color: [160, 28, 20]}] : []),
    ...(all.length - mains.length ? [{value: all.length - mains.length, label: all.length - mains.length === 1 ? 'subitem' : 'subitens', color: [55, 71, 89]}] : []),
  ], mostrarFeitos && nTotal ? Math.floor(nFeitos * 1000 / nTotal) / 10 : null) - 0.6;
  const sub = [secretariat && secretariat.toUpperCase(), (sec.assunto || recordExtra(sec).assunto) && 'Assunto: ' + (sec.assunto || recordExtra(sec).assunto), sec.responsaveis && 'Responsáveis: ' + sec.responsaveis, sec.start_date && 'Início: ' + fmtDay(sec.start_date), sec.end_date && 'Término: ' + fmtDay(sec.end_date)].filter(Boolean).map(pdfSafe).join('  ·  ');
  if (sub) { font(7.4, false, [90, 105, 120]); const l = doc.splitTextToSize(sub, cw); doc.text(l, mx, y + 2.4); y += l.length * 3.2 + 1.6; }
  const quadro = (texto, fundo, borda, cor, bold = false) => {
    font(bold ? 8.4 : 7.4, bold, cor); const l = doc.splitTextToSize(pdfSafe(texto), cw - 8), h = l.length * (bold ? 3.8 : 3.3) + 3.4;
    doc.setFillColor(...fundo); doc.setDrawColor(...borda); doc.setLineWidth(0.2); doc.roundedRect(mx, y, cw, h, 1.6, 1.6, 'FD');
    doc.text(l, mx + 4, y + 4.3); y += h + 2.4;
  };

  // frase da situação, em português simples (quadro calmo; âmbar só se houver urgência ou atraso)
  if (nTotal) {
    const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
    const frase = !mostrarFeitos ? `${plural(nFaltam, 'pedido aguarda', 'pedidos aguardam')} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`
      : nFeitos === nTotal ? `Todos os ${nTotal} pedidos já foram atendidos. Tudo em dia.`
      : nFeitos === 0 ? `Dos ${plural(nTotal, 'pedido', 'pedidos')}, nenhum foi atendido ainda: ${nFaltam === 1 ? 'ele aguarda' : 'todos aguardam'} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`
      : `Dos ${plural(nTotal, 'pedido', 'pedidos')}, ${plural(nFeitos, 'já foi atendido', 'já foram atendidos')} e ${plural(nFaltam, 'ainda aguarda', 'ainda aguardam')} atendimento${urgentes ? ` (${plural(urgentes, 'urgente', 'urgentes')})` : ''}.`;
    // humor do quadro: tudo em dia (verde, com ✓) · aguardando (âmbar, relógio) · urgência ou atraso (rosado, !)
    const humor = mostrarFeitos && nFeitos === nTotal ? 'done' : urgentes || atrasados ? 'alert' : 'focus';
    const dica = humor === 'done' ? 'Bom trabalho: nada esperando atendimento.' : humor === 'alert' ? 'Comece pelos urgentes e pelos mais antigos: eles estão no topo da lista de quem aguarda.' : 'A lista de quem aguarda começa pelos pedidos mais antigos.';
    y = drawSituacao(doc, mx, y, cw, frase, humor, {sub: dica});
  }
  // Filtro escolhido na janela (período, campo, situação): fica claro no topo o recorte do relatório.
  if (opts.filterLabel) quadro('Filtro: ' + opts.filterLabel, [232, 247, 238], [167, 220, 188], [15, 50, 40]);
  if (sec.observacoes) quadro(sec.observacoes, [245, 249, 251], [210, 224, 232], [60, 80, 95]);
  if (common.length) y = drawCommonBox(doc, mx, y, cw, common) + 2.4;

  const novaFolha = () => { pageHeader(); };
  const topo = band + 4, fundo = H - footer - 2.5;

  // Colunas da lista: os campos que aparecem nos pedidos viram colunas (os mais preenchidos, até 6);
  // o resto vai junto em "Outros dados". Colunas vazias somem sozinhas.
  const montarColunas = recs => {
    const cont = new Map();
    recs.forEach(r => (r.fields || []).forEach(f => { if (pdfSafe(f.value).trim()) cont.set(f.label, (cont.get(f.label) || 0) + 1); }));
    // ordem do formulário: segue o pedido mais completo e acrescenta o que só aparece em outros
    const ordem = [...new Set([...recs].sort((a, b) => (b.fields || []).length - (a.fields || []).length).flatMap(r => (r.fields || []).map(f => f.label)))].filter(l => cont.has(l));
    const top = new Set([...ordem].sort((a, b) => cont.get(b) - cont.get(a)).slice(0, 6));
    return {campos: ordem.filter(l => top.has(l)), outros: ordem.filter(l => !top.has(l))};
  };
  const dataDe = t => (String(t || '').match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0];
  const lista = (blocosLista, feito, titulo) => {
    const recs = blocosLista.flat(), {campos: todos, outros} = montarColunas(recs);
    // Responsável logo depois do Pedido, antes de "Aberto em" (pedido do Ricardo, 13/12/2026)
    const ehResp = h => /^respons[aá]ve(l|is)$/i.test(String(h).trim());
    const resp = todos.filter(ehResp), campos = todos.filter(h => !ehResp(h));
    const notas = opts.includeNotes !== false && recs.some(r => r.note) || recs.some(r => r.meta);
    const cols = [
      {h: 'Nº', right: true, fixed: true, keep: true},
      {h: 'Pedido', bold: true, keep: true, min: 30, maxLinhas: 7},
      ...resp.map(h => ({h})),
      {h: 'Aberto em', fixed: true},
      ...(feito ? [{h: 'Concluído em', fixed: true, tone: [15, 95, 50]}] : [{h: 'Situação', pill: true, fixed: true}, {h: 'Aguarda', fixed: true, right: true}]),
      ...campos.map(h => ({h})),
      ...(outros.length ? [{h: 'Outros dados', min: 30, maxLinhas: 5}] : []),
      ...(notas ? [{h: 'Observação', min: 26, maxLinhas: 6}] : []),
    ];
    const rows = blocosLista.flatMap((b, i) => b.map(r => {
      const val = l => (r.fields || []).find(f => f.label === l)?.value || '';
      const bs = r.badges || [];
      let situ = '', tom = 'pending', aguarda = '';
      if (!feito) {
        // situação curta: urgência + (atraso com prazo, ou a fase atual com o prazo, se houver)
        const urg = bs.find(x => x.tone === 'urgent' || x.tone === 'attention');
        const atraso = bs.find(x => x.tone === 'late'), prazo = bs.find(x => x.tone === 'info');
        const fase = bs.find(x => x.tone === 'pending');
        const pedido = bs.find(x => x.tone === 'muted' && /^Pedido em/.test(x.text));
        if (pedido) { const m = pedido.text.match(/há (\d+) dias?/); aguarda = m ? m[1] + (m[1] === '1' ? ' dia' : ' dias') : 'hoje'; }
        situ = [urg && (urg.tone === 'urgent' ? 'Urgente' : 'Atenção'), bs.some(x => x.tone === 'star') && 'Prioritário',
          atraso ? 'Atrasado (prazo ' + dataDe(atraso.text).slice(0, 5) + ')' : [fase && fase.text, prazo && 'prazo ' + dataDe(prazo.text).slice(0, 5)].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
        tom = atraso || urg?.tone === 'urgent' ? 'late' : /andamento/i.test(fase?.text || '') ? 'doing' : 'pending';
      }
      const obs = [r.note, r.meta].filter(Boolean).join(' · ');
      return {sub: r.level > 0, tom, cells: [
        String(i + 1) + String(r.num || '').replace(/^\d+/, ''), r.title, ...resp.map(val), r.level ? '' : fmtDay(r.createdAt),
        ...(feito ? [dataDe((bs.find(x => x.tone === 'done') || {}).text) || '—'] : [situ, r.level ? '' : aguarda]),
        ...campos.map(val),
        ...(outros.length ? [outros.map(l => val(l) && l + ': ' + val(l)).filter(Boolean).join(' · ')] : []),
        ...(notas ? [obs] : []),
      ]};
    }));
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo, tom: feito ? 'done' : 'pend', cols, rows, novaFolha}) + 3;
  };
  const vazio = texto => { font(8, false, [90, 104, 118]); doc.setFillColor(248, 250, 252); doc.roundedRect(mx, y, cw, 7, 1.4, 1.4, 'F'); doc.text(pdfSafe(texto), mx + 4, y + 4.7); y += 9.5; };

  if (!nTotal) vazio('Nenhum lançamento para os filtros escolhidos.');
  else {
    if (mostrarFeitos) {
      if (nFeitos) lista(feitos, true, `Já atendidos (${nFeitos})`);
      else vazio('Já atendidos: nenhum pedido foi marcado como atendido até agora.');
    }
    // a lista do que falta começa em folha nova quando já houve a lista dos atendidos: dá para entregar separado
    if (mostrarFeitos && nFeitos && nFaltam) { doc.addPage(); pageHeader(); y = topo; }
    if (nFaltam) lista(faltam, false, `Ainda não atendidos (${nFaltam}) · urgentes e mais antigos primeiro`);
    else vazio('Ainda não atendidos: nenhum pedido aguardando, tudo atendido.');
  }
  window.pdfRodape?.todas(doc, {h: footer, cor: [8, 51, 68], secretaria: secretariat});
  doc.save(fileName([sec.name, opts.filters && window.reportFilters?.filtersSlug(opts.filters)].filter(Boolean).join(' ')) + '-' + new Date().toISOString().slice(0, 10) + '.pdf');
  toast('Relatório gerado!', 'success');
}
