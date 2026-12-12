// PDF do relatório do bot, no mesmo padrão dos PDFs do site (docs/NEURO-UX.md):
// cabeçalho compacto, situação em uma frase, fichas, barra de progresso, tabela suave e "Página X de Y".
// Recebe o construtor do jsPDF para poder rodar no Deno (função) e no Node (teste).
import {frase, percentual, qtd, ROT_ITENS, type Relatorio, type Linha} from './relatorio.ts';

type RGB = [number, number, number];
const INK: RGB = [10, 37, 58], MUTED: RGB = [90, 105, 120], LINE: RGB = [221, 230, 236];
const TOM: Record<Linha['tom'], {fill: RGB; text: RGB}> = {
  done: {fill: [214, 240, 224], text: [15, 95, 50]},
  late: {fill: [253, 228, 225], text: [160, 28, 20]},
  pending: {fill: [255, 240, 205], text: [122, 72, 0]},
  doing: {fill: [225, 238, 250], text: [12, 74, 128]},
};

// As fontes padrão do PDF (Helvetica/WinAnsi) não têm emojis nem alguns símbolos.
export function pdfSafe(text: unknown) {
  return String(text ?? '')
    .replace(/[✓✔✅]/g, '').replace(/[⚠⚡]/g, '').replace(/[→➜]/g, '->').replace(/[⭐★]/g, '*').replace(/✨/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/g, '')
    .replace(/[ \t]+/g, ' ').trim();
}

export function gerarPdf(JsPDF: any, r: Relatorio, pedidoPor: string): Uint8Array {
  const doc = new JsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 10, CW = W - M * 2;
  doc.setProperties({title: pdfSafe(`Relatório · ${r.titulo} · ${r.periodo.label}`), author: 'Gestão de Atividades · Prefeitura de Sertânia', creator: 'Bot do Telegram'});

  // ── cabeçalho compacto ──
  let y = M;
  const rot = r.rot || ROT_ITENS, itens = !r.tipo || r.tipo === 'itens';
  const pend = itens ? r.aguardando : r.aguardando - r.atrasados;
  const stats = [{v: r.total, l: rot.itens, c: [8, 81, 71] as RGB}, {v: r.concluidos, l: rot.done, c: [15, 95, 50] as RGB}];
  if (pend || itens) stats.push({v: pend, l: rot.pend, c: [122, 72, 0]});
  if (r.atrasados) stats.push({v: r.atrasados, l: rot.late, c: [160, 28, 20]});
  doc.setFontSize(7.4); doc.setFont('helvetica', 'bold');
  const parts = stats.map(s => ({...s, t: itens ? `${s.v} ${s.l}` : qtd(s.v, s.l)}));
  const statsW = parts.reduce((a, p) => a + doc.getTextWidth(p.t) + 4.4, 0);
  doc.setFontSize(11); doc.setTextColor(...INK);
  const titulo = pdfSafe(`Relatório · ${r.titulo}`);
  const lado = doc.getTextWidth(titulo) <= CW - statsW - 4;
  const tl = doc.splitTextToSize(titulo, lado ? CW - statsW - 4 : CW).slice(0, 2);
  doc.text(tl, M, y + 4.2);
  if (!lado) y += tl.length * 4.6; else if (tl.length > 1) y += (tl.length - 1) * 4.6;
  let sx = M + CW; doc.setFontSize(7.4);
  for (const st of parts.slice().reverse()) {
    doc.setFont('helvetica', 'bold'); const w = doc.getTextWidth(st.t) + 3.4; sx -= w;
    doc.setFillColor(241, 246, 249); doc.roundedRect(sx, y + 0.9, w - 1, 4.6, 1, 1, 'F');
    doc.setTextColor(...st.c); doc.text(st.t, sx + 1.2, y + 4.2); sx -= 1;
  }
  y += 6.6;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.6); doc.setTextColor(...MUTED);
  const quando = new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  doc.text(pdfSafe(`${r.umGrupo || !itens ? r.secretaria + '  ·  ' : ''}${r.semPeriodo ? r.periodo.label : 'Período: ' + r.periodo.label}  ·  Pedido por ${pedidoPor} pelo Telegram em ${quando}`), M, y + 2.6);
  y += 4.4;
  const linhaExtra = [r.filtros ? 'Filtros: ' + r.filtros : '', ...(r.extras || [])].filter(Boolean).join('  ·  ');
  if (linhaExtra) { doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); doc.text(doc.splitTextToSize(pdfSafe(linhaExtra), CW)[0], M, y + 2.4); doc.setFont('helvetica', 'normal'); y += 4.2; }
  const p = percentual(r);
  if (r.total) {
    doc.setFillColor(226, 232, 240); doc.roundedRect(M, y, CW, 1.2, 0.6, 0.6, 'F');
    if (p > 0) { doc.setFillColor(...(p === 100 ? [34, 160, 94] : [59, 130, 246]) as RGB); doc.roundedRect(M, y, CW * p / 100, 1.2, 0.6, 0.6, 'F'); }
    doc.setFontSize(6); doc.setTextColor(...MUTED); doc.text(String(p).replace('.', ',') + (itens ? '% concluído' : `% ${rot.done}`), M + CW, y + 3.6, {align: 'right'});
    y += 4.8;
  }

  // ── situação em frase (quadro calmo; âmbar só se houver atraso) ──
  const fr = doc.splitTextToSize(pdfSafe(frase(r)), CW - 8);
  const fh = fr.length * 3.9 + 3.4, alerta = r.atrasados > 0;
  doc.setFillColor(...(alerta ? [255, 247, 230] : [237, 248, 242]) as RGB); doc.setDrawColor(...(alerta ? [245, 215, 160] : [190, 228, 206]) as RGB); doc.setLineWidth(0.2);
  doc.roundedRect(M, y, CW, fh, 1.6, 1.6, 'FD');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...(alerta ? [122, 72, 0] : [21, 100, 70]) as RGB);
  doc.text(fr, M + 4, y + 4.4);
  y += fh + 3;

  // ── por espaço (relatório de secretaria inteira) ──
  if ((!r.umGrupo || !itens) && r.grupos.length > 1) {
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    y = tabela(doc, {x: M, y, w: CW, H, M, titulo: rot.porGrupo, cols: [{h: rot.grupo, w: 3, bold: true}, {h: cap(rot.itens), w: 0.8, right: true}, {h: cap(rot.done), w: 0.8, right: true}, {h: itens ? 'Aguardando' : 'Em aberto', w: 0.8, right: true}, {h: cap(itens ? rot.late : rot.late.split(' ')[0]), w: 0.8, right: true}],
      rows: r.grupos.map(g => { const pg = itens ? g.aguardando : g.aguardando - g.atrasados; return {cells: [g.name, String(g.total), String(g.concluidos), pg ? String(pg) : '—', g.atrasados ? String(g.atrasados) : '—']}; })});
    y += 3;
  }

  // ── lista: primeiro o que aguarda (atrasados no topo), depois os concluídos ──
  const comGrupo = !r.umGrupo && r.grupos.length > 1, comResp = !r.semResponsavel;
  const cols = [{h: 'Nº', w: 0.35, right: true}, {h: rot.nome, w: 1.7, bold: true}, ...(comGrupo ? [{h: rot.grupo, w: 1.3}] : []), {h: rot.criado, w: 0.62}, {h: 'Situação', w: 1.05, pill: true}, ...(comResp ? [{h: 'Responsável', w: 0.9}] : []),
    ...r.colunas.map(c => ({h: c, w: 1.1}))];
  const linha = (l: Linha, i: number) => ({tom: l.tom, det: l.detalhes, cells: [String(i + 1), l.nome, ...(comGrupo ? [l.grupo] : []), l.criado, l.situacao, ...(comResp ? [l.responsavel || '—'] : []), ...l.campos.map(v => v || '—')]});
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  const feitos = r.linhas.filter(l => l.concluido);
  if (abertos.length) { y = tabela(doc, {x: M, y, w: CW, H, M, titulo: `${rot.secPend} (${abertos.length})`, cols, rows: abertos.map(linha)}); y += 3; }
  if (feitos.length) { y = tabela(doc, {x: M, y, w: CW, H, M, titulo: `${rot.secDone} (${feitos.length})`, cols, rows: feitos.map(linha)}); y += 3; }
  if (!r.total) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text(r.filtros ? 'Nada encontrado com esses filtros. Tente outro filtro ou um período maior pelo bot.' : 'Nada neste período. Tente um período maior pelo bot.', M, y + 4);
  }
  if (r.cortados) { doc.setFontSize(7); doc.setTextColor(...MUTED); doc.text('Muitos registros: este PDF traz os 1.500 primeiros. Peça um período menor ou use um filtro para ver o restante.', M, Math.min(y + 4, H - 12)); }

  // ── rodapé em todas as páginas ──
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, H - 7.5, W - M, H - 7.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.6); doc.setTextColor(...MUTED);
    doc.text('Gestão de Atividades · Prefeitura de Sertânia  ·  camposwebpersonal.github.io/gestao-atividades', M, H - 4.4);
    doc.text(`Página ${i} de ${n}`, W - M, H - 4.4, {align: 'right'});
  }
  return new Uint8Array(doc.output('arraybuffer'));
}

type Col = {h: string; w: number; right?: boolean; pill?: boolean; bold?: boolean};
type Row = {cells: string[]; tom?: Linha['tom']; det?: string[]};

/** Tabela suave com quebra de linha, cabeçalho repetido a cada página e situação em pílula colorida. */
function tabela(doc: any, o: {x: number; y: number; w: number; H: number; M: number; titulo: string; cols: Col[]; rows: Row[]}) {
  const soma = o.cols.reduce((a, c) => a + c.w, 0), ws = o.cols.map(c => (c.w / soma) * o.w);
  const FS = 7.2, LH = 3.05, PAD = 1.4, MAXL = 4, bottom = o.H - 10;
  let y = o.y;
  const head = (cont = false) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.4); doc.setTextColor(...INK);
    doc.text(pdfSafe(o.titulo + (cont ? ' (continuação)' : '')), o.x, y + 3.4); y += 5;
    doc.setFillColor(234, 243, 247); doc.roundedRect(o.x, y, o.w, 5.4, 1, 1, 'F');
    doc.setFontSize(6.6); doc.setTextColor(13, 79, 120);
    let cx = o.x;
    o.cols.forEach((c, i) => { const t = doc.splitTextToSize(pdfSafe(c.h).toUpperCase(), ws[i] - PAD * 2)[0] || ''; doc.text(t, c.right ? cx + ws[i] - PAD : cx + PAD, y + 3.7, c.right ? {align: 'right'} : undefined); cx += ws[i]; });
    y += 5.8;
  };
  if (y + 18 > bottom) { doc.addPage(); y = o.M; }
  head();
  o.rows.forEach((row, ri) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(FS);
    const lines = row.cells.map((v, i) => {
      const l = doc.splitTextToSize(pdfSafe(v) || '—', ws[i] - PAD * 2 - (o.cols[i].pill ? 1.6 : 0));
      if (l.length > MAXL) { l.length = MAXL; l[MAXL - 1] = String(l[MAXL - 1]).replace(/.{0,2}$/, '') + '…'; }
      return l;
    });
    const detW = o.w - (ws[0] + PAD * 2);
    const det: string[] = (row.det || []).flatMap(d => doc.splitTextToSize(pdfSafe(d.replace(/^↳/, '-')), detW).slice(0, 3)).slice(0, 16);
    const h = Math.max(...lines.map(l => l.length)) * LH + PAD * 1.6 + (det.length ? det.length * 2.8 + 0.8 : 0);
    if (y + h > bottom) { doc.addPage(); y = o.M; head(true); doc.setFont('helvetica', 'normal'); doc.setFontSize(FS); }
    if (ri % 2 === 1) { doc.setFillColor(248, 250, 252); doc.rect(o.x, y, o.w, h, 'F'); }
    let cx = o.x;
    lines.forEach((l, i) => {
      const c = o.cols[i];
      if (c.pill && row.tom) {
        const t = TOM[row.tom], pw = Math.min(ws[i] - PAD, Math.max(...l.map((s: string) => doc.getTextWidth(s))) + 2.4);
        doc.setFillColor(...t.fill); doc.roundedRect(cx + PAD - 0.6, y + PAD * 0.5, pw, l.length * LH + 1.2, 1, 1, 'F');
        doc.setFont('helvetica', 'bold'); doc.setTextColor(...t.text);
        doc.text(l, cx + PAD + 0.6, y + PAD + 2.1);
        doc.setFont('helvetica', 'normal');
      } else {
        doc.setTextColor(...(c.bold ? INK : [45, 60, 75]) as RGB);
        if (c.bold) doc.setFont('helvetica', 'bold');
        doc.text(l, c.right ? cx + ws[i] - PAD : cx + PAD, y + PAD + 2.1, c.right ? {align: 'right'} : undefined);
        doc.setFont('helvetica', 'normal');
      }
      cx += ws[i];
    });
    if (det.length) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...MUTED);
      doc.text(det, o.x + ws[0] + PAD, y + h - det.length * 2.8 + 1.4, {lineHeightFactor: 1.24});
      doc.setFontSize(FS);
    }
    y += h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.1); doc.line(o.x, y, o.x + o.w, y);
  });
  return y;
}
