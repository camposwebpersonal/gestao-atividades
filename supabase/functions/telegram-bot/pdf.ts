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
    y = tabela(doc, {x: M, y, w: CW, H, M, titulo: rot.porGrupo, cols: [{h: rot.grupo, bold: true, keep: true}, {h: cap(rot.itens), right: true, fixed: true, keep: true}, {h: cap(rot.done), right: true, fixed: true, keep: true}, {h: itens ? 'Aguardando' : 'Em aberto', right: true, fixed: true, keep: true}, {h: cap(itens ? rot.late : rot.late.split(' ')[0]), right: true, fixed: true}],
      rows: r.grupos.map(g => { const pg = itens ? g.aguardando : g.aguardando - g.atrasados; return {cells: [g.name, String(g.total), String(g.concluidos), pg ? String(pg) : '—', g.atrasados ? String(g.atrasados) : '—']}; })});
    y += 3;
  }

  // ── lista: primeiro o que aguarda (atrasados no topo), depois os concluídos ──
  // Colunas vazias somem sozinhas; larguras pelo conteúdo (igual a js/pdf-tabela.js do site).
  const comGrupo = !r.umGrupo && r.grupos.length > 1, comResp = !r.semResponsavel;
  const curta = (c: string) => /^(valor|quantidade|itens|vencimento|fatura|tipo|m[eê]s|c[oó]digo|data)$/i.test(c.trim());
  const base = (sit: Col): Col[] => [{h: 'Nº', right: true, fixed: true, keep: true}, {h: rot.nome, bold: true, keep: true}, ...(comGrupo ? [{h: rot.grupo}] : []), {h: rot.criado, fixed: true}, sit,
    ...(comResp ? [{h: 'Responsável'}] : []), ...r.colunas.map(c => ({h: c, right: /^(valor|quantidade)$/i.test(c.trim()), fixed: curta(c)}))];
  const linha = (sit: (l: Linha) => string) => (l: Linha, i: number): Row => ({tom: l.tom, det: l.detalhes, cells: [String(i + 1), l.nome, ...(comGrupo ? [l.grupo] : []), l.criado, sit(l), ...(comResp ? [l.responsavel || '—'] : []), ...l.campos.map(v => v || '—')]});
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  const feitos = r.linhas.filter(l => l.concluido);
  if (abertos.length) { y = tabela(doc, {x: M, y, w: CW, H, M, titulo: `${rot.secPend} (${abertos.length})`, cols: base({h: 'Situação', pill: true, fixed: abertos.every(l => l.situacao.length <= 30)}), rows: abertos.map(linha(l => l.situacao))}); y += 3; }
  if (feitos.length) {
    // "Concluído em 03/12/2026" / "Paga em 05/12/2026" viram uma coluna só de data; outras situações (estoque, extintores) ficam em pílula.
    const m = feitos.map(l => l.situacao.match(/^(.+?) em (\d{2}\/\d{2}\/\d{4})$/));
    const palavra = m.find(Boolean)?.[1];
    const soData = !!palavra && feitos.every((l, i) => (m[i] && m[i]![1] === palavra) || l.situacao.trim() === palavra);
    const sit: Col = soData ? {h: `${palavra} em`, fixed: true, keep: true, tone: [15, 95, 50]} : {h: 'Situação', pill: true, fixed: feitos.every(l => l.situacao.length <= 30)};
    y = tabela(doc, {x: M, y, w: CW, H, M, titulo: `${rot.secDone} (${feitos.length})`, cols: base(sit), rows: feitos.map(linha(l => (soData ? (l.situacao.match(/\d{2}\/\d{2}\/\d{4}/) || ['—'])[0] : l.situacao)))});
    y += 3;
  }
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

type Col = {h: string; w?: number; right?: boolean; pill?: boolean; bold?: boolean; fixed?: boolean; keep?: boolean; tone?: RGB; min?: number};
type Row = {cells: string[]; tom?: Linha['tom']; det?: string[]};

const vazio = (v: unknown) => { const s = pdfSafe(v); return !s || s === '—' || s === '-'; };

/** Larguras pelo conteúdo (igual a js/pdf-tabela.js do site): colunas curtas exatas; as de texto usam quase todas as linhas;
 *  colunas quase vazias quebram antes; o nome em negrito tem prioridade. */
function larguras(doc: any, cols: Col[], rows: Row[], total: number, FS: number, PAD: number) {
  const cab = (c: Col) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); return doc.getTextWidth(pdfSafe(c.h).toUpperCase()) + PAD * 2 + 0.4; };
  const extra = (c: Col) => PAD * 2 + (c.pill ? 2.4 : 0) + 0.4;
  // largura do texto mais comprido (max) e de quase todas as linhas (90%) de cada coluna
  const medidas = cols.map((c, i) => {
    doc.setFont('helvetica', c.bold || c.pill ? 'bold' : 'normal'); doc.setFontSize(FS);
    const ts = rows.map(r => doc.getTextWidth(pdfSafe(r.cells[i]) || '—')).sort((a, b) => a - b);
    const h = cab(c), mx = Math.max(h, (ts[ts.length - 1] || 0) + extra(c));
    const p90 = c.fixed || c.bold ? mx : Math.max(h, (ts[Math.min(ts.length - 1, Math.floor(ts.length * 0.9))] || 0) + extra(c));
    const cheio = rows.length ? rows.filter(r => !vazio(r.cells[i])).length / rows.length : 1;
    return {mx, p90, cheio, min: c.fixed ? mx : Math.max(h, Math.min(mx, c.min || 16))};
  });
  const soma = (k: 'mx' | 'p90') => medidas.reduce((a, m) => a + m[k], 0);
  const flex = cols.map(c => !c.fixed);
  const repartir = (base: number[], alvo: number[]) => { // sobra vai para as colunas de texto até o "alvo" de cada uma, depois proporcional
    let ws = base.slice(), sobra = total - ws.reduce((a, b) => a + b, 0);
    const falta = ws.map((w, i) => (flex[i] ? Math.max(0, alvo[i] - w) : 0)), tf = falta.reduce((a, b) => a + b, 0);
    if (tf > 0) { const k = Math.min(1, sobra / tf); ws = ws.map((w, i) => w + falta[i] * k); sobra -= tf * k; }
    if (sobra > 0.01) { const fs = ws.reduce((a, w, i) => a + (flex[i] ? w : 0), 0) || 1; ws = ws.map((w, i) => w + (flex[i] ? sobra * w / fs : 0)); }
    return ws;
  };
  const max = medidas.map(m => m.mx), p90 = medidas.map(m => m.p90);
  // Tudo cabe inteiro: a sobra vai em partes iguais para as colunas de texto (não só para a maior),
  // assim os números e as datas não ficam lá longe, na ponta da folha.
  if (soma('mx') <= total) {
    const texto = cols.map((c: Col, i: number) => i > 0 && !c.right), n = texto.filter(Boolean).length;
    if (!n) return repartir(max, max);
    const parte = (total - soma('mx')) / n;
    return max.map((w, i) => w + (texto[i] ? parte : 0));
  }
  if (soma('p90') <= total) return repartir(p90, max);
  // Falta espaço até para 90%: acha um teto comum para as colunas de texto (as menores ficam inteiras);
  // colunas quase sempre vazias (ex.: observação) recebem um teto menor e quebram linha antes das outras.
  // a coluna principal (nome do pedido, em negrito) tem prioridade para caber numa linha
  const peso = medidas.map((m, i) => (0.4 + 0.6 * m.cheio) * (cols[i].bold ? 1.35 : 1));
  const fixo = medidas.reduce((a, m, i) => a + (flex[i] ? 0 : m.mx), 0);
  let lo = 0, hi = Math.max(...p90);
  for (let k = 0; k < 40; k++) {
    const cap = (lo + hi) / 2;
    const s = fixo + medidas.reduce((a, m, i) => a + (flex[i] ? Math.max(m.min, Math.min(m.p90, cap * peso[i])) : 0), 0);
    if (s > total) hi = cap; else lo = cap;
  }
  const ws = medidas.map((m, i) => (flex[i] ? Math.max(m.min, Math.min(m.p90, lo * peso[i])) : m.mx));
  const s = ws.reduce((a, b) => a + b, 0);
  return s > total ? ws.map(w => (w * total) / s) : repartir(ws, p90);
}

/** Tabela compacta: some com colunas vazias, larguras pelo conteúdo, cabeçalho repetido a cada página,
 *  situação em pílula colorida e subitens/observações em letra menor logo abaixo da linha, com uma barrinha verde. */
function tabela(doc: any, o: {x: number; y: number; w: number; H: number; M: number; titulo: string; cols: Col[]; rows: Row[]}) {
  const usar = o.cols.map((c, i) => c.keep || o.rows.some(r => !vazio(r.cells[i])));
  const cols = o.cols.filter((_, i) => usar[i]);
  const rows = o.rows.map(r => ({...r, cells: r.cells.filter((_, i) => usar[i])}));
  const FS = 7, LH = 2.85, PAD = 1.05, MAXL = 3, DLH = 2.55, bottom = o.H - 9.5;
  const ws = larguras(doc, cols, rows, o.w, FS, PAD);
  const detX = o.x + ws[0] + PAD, detW = o.w - ws[0] - PAD * 2 - 1.6;
  let y = o.y;
  const head = (cont = false) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...INK);
    doc.text(pdfSafe(o.titulo + (cont ? ' (continuação)' : '')), o.x, y + 3.2); y += 4.4;
    doc.setFillColor(234, 243, 247); doc.roundedRect(o.x, y, o.w, 4.6, 0.8, 0.8, 'F');
    doc.setFontSize(6.2); doc.setTextColor(13, 79, 120);
    let cx = o.x;
    cols.forEach((c, i) => { const t = doc.splitTextToSize(pdfSafe(c.h).toUpperCase(), ws[i] - PAD * 2)[0] || ''; doc.text(t, c.right ? cx + ws[i] - PAD : cx + PAD, y + 3.15, c.right ? {align: 'right'} : undefined); cx += ws[i]; });
    y += 4.9;
  };
  if (y + 16 > bottom) { doc.addPage(); y = o.M; }
  head();
  rows.forEach((row, ri) => {
    const lines = row.cells.map((v, i) => {
      const c = cols[i];
      doc.setFont('helvetica', c.bold || c.pill ? 'bold' : 'normal'); doc.setFontSize(FS);
      const l = doc.splitTextToSize(pdfSafe(v) || '—', ws[i] - PAD * 2 - (c.pill ? 2.4 : 0));
      if (l.length > MAXL) { l.length = MAXL; l[MAXL - 1] = String(l[MAXL - 1]).replace(/.{0,2}$/, '') + '…'; }
      return l;
    });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3);
    const det: string[] = (row.det || []).flatMap(d => {
      const l = doc.splitTextToSize(pdfSafe(String(d).replace(/^↳\s*/, '')), detW);
      if (l.length > 2) { l.length = 2; l[1] = String(l[1]).replace(/.{0,2}$/, '') + '…'; }
      return l;
    }).slice(0, 14);
    const hl = Math.max(...lines.map(l => l.length)) * LH + 1.9, h = hl + (det.length ? det.length * DLH + 0.9 : 0);
    if (y + h > bottom) { doc.addPage(); y = o.M; head(true); }
    if (ri % 2 === 1) { doc.setFillColor(247, 249, 251); doc.rect(o.x, y, o.w, h, 'F'); }
    let cx = o.x;
    lines.forEach((l, i) => {
      const c = cols[i], ty = y + 0.95 + 2.15, vz = vazio(row.cells[i]);
      doc.setFontSize(FS);
      if (c.pill && row.tom && !vz) {
        const t = TOM[row.tom];
        doc.setFont('helvetica', 'bold');
        const pw = Math.min(ws[i] - PAD, Math.max(...l.map((s: string) => doc.getTextWidth(s))) + 2.4);
        doc.setFillColor(...t.fill); doc.roundedRect(cx + PAD - 0.5, y + 0.55, pw, l.length * LH + 0.8, 0.9, 0.9, 'F');
        doc.setTextColor(...t.text); doc.text(l, cx + PAD + 0.7, ty);
      } else {
        doc.setFont('helvetica', c.bold && !vz ? 'bold' : 'normal');
        doc.setTextColor(...(vz ? [170, 180, 190] : c.tone || (c.bold ? INK : [45, 60, 75])) as RGB);
        doc.text(l, c.right ? cx + ws[i] - PAD : cx + PAD, ty, c.right ? {align: 'right'} : undefined);
      }
      cx += ws[i];
    });
    if (det.length) {
      const dy = y + hl - 0.4;
      doc.setFillColor(110, 190, 150); doc.rect(detX - 0.2, dy, 0.6, det.length * DLH + 0.3, 'F');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3); doc.setTextColor(...MUTED);
      det.forEach((d, k) => doc.text(d, detX + 1.4, dy + 1.95 + k * DLH));
    }
    y += h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.1); doc.line(o.x, y, o.x + o.w, y);
  });
  doc.setFont('helvetica', 'normal');
  return y;
}
