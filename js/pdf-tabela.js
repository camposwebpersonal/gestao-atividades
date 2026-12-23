// Tabela compacta dos PDFs (mesmo desenho do PDF do bot do Telegram):
// some com colunas vazias, larguras pelo conteúdo, linhas baixas, cabeçalho repetido a cada folha
// e situação em pílula colorida. Uma linha por lançamento sempre que o texto couber.
import {pdfSafe, drawSecao} from './pdf-records.js?v=71d7bd18';

export const INK = [10, 37, 58], LINE = [221, 230, 236];
export const TOM = {
  done: {fill: [214, 240, 224], text: [15, 95, 50]},
  late: {fill: [253, 228, 225], text: [160, 28, 20]},
  pending: {fill: [255, 240, 205], text: [122, 72, 0]},
  doing: {fill: [225, 238, 250], text: [12, 74, 128]},
  star: {fill: [255, 243, 196], text: [122, 72, 0]},
};

const vazio = v => { const s = pdfSafe(v).trim(); return !s || s === '—' || s === '-'; };

/** Larguras pelo conteúdo: colunas curtas (Nº, datas) ficam do tamanho exato;
 *  as de texto dividem o resto e as mais longas quebram linha primeiro. */
export function larguras(doc, cols, rows, total, FS = 7, PAD = 1.05) {
  const cab = c => { doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); return doc.getTextWidth(pdfSafe(c.h).toUpperCase()) + PAD * 2 + 0.4; };
  const extra = c => PAD * 2 + (c.pill ? 2.4 : 0) + 0.4;
  // largura do texto mais comprido (max) e de quase todas as linhas (90%) de cada coluna
  const medidas = cols.map((c, i) => {
    doc.setFont('helvetica', c.bold || c.pill ? 'bold' : 'normal'); doc.setFontSize(FS);
    const ts = rows.map(r => doc.getTextWidth(pdfSafe(r.cells[i]) || '—')).sort((a, b) => a - b);
    const h = cab(c), mx = Math.max(h, (ts[ts.length - 1] || 0) + extra(c));
    const p90 = c.fixed ? mx : Math.max(h, (ts[Math.min(ts.length - 1, Math.floor(ts.length * (c.bold ? 0.95 : 0.9)))] || 0) + extra(c)); // o nome (negrito) fica inteiro em 95% das linhas; só os muito longos quebram
    const cheio = rows.length ? rows.filter(r => !vazio(r.cells[i])).length / rows.length : 1;
    return {mx, p90, cheio, min: c.fixed ? mx : Math.max(h, Math.min(mx, c.min || 16))};
  });
  const soma = k => medidas.reduce((a, m) => a + m[k], 0);
  const flex = cols.map(c => !c.fixed);
  const repartir = (base, alvo) => { // sobra vai para as colunas de texto até o "alvo" de cada uma, depois proporcional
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
    const texto = cols.map((c, i) => i > 0 && !c.right), n = texto.filter(Boolean).length;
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

/**
 * Desenha a tabela e devolve o y final.
 * o: {x, y, w, bottom, top, titulo?, tom? (done|pend|late|calm: cor da faixa da seção), cols:[{h, bold, pill, fixed, keep, right, tone, min, maxLinhas}],
 *     rows:[{cells, tom, sub, fill, grupo}] (grupo: linha de abertura de um bloco — negrito, células vazias em branco, nunca sozinha no pé da folha; cor: cor do texto dela), novaFolha(): chamada depois de doc.addPage() (cabeçalho/rodapé da folha)}
 */
export function tabelaCompacta(doc, o) {
  const usar = o.cols.map((c, i) => c.keep || o.rows.some(r => !vazio(r.cells[i])));
  const cols = o.cols.filter((_, i) => usar[i]);
  const rows = o.rows.map(r => ({...r, cells: r.cells.filter((_, i) => usar[i])}));
  const FS = o.fs || 7, LH = FS * 0.407, PAD = 1.05, MAXL = o.maxLinhas || 3;
  const ws = larguras(doc, cols, rows, o.w, FS, PAD);
  let y = o.y;
  const folha = () => { doc.addPage(); o.novaFolha?.(); y = o.top; };
  const head = (cont = false) => {
    // seção com faixa suave, bolinha da cor da situação e a contagem numa pílula (neuroarquitetura)
    if (o.titulo) y = drawSecao(doc, o.x, y, o.w, cont ? String(o.titulo).replace(/\s*\((\d[\d.]*)\)/, ' (continuação) ($1)') : o.titulo, o.tom);
    doc.setFillColor(242, 248, 245); doc.roundedRect(o.x, y, o.w, 4.6, 0.8, 0.8, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); doc.setTextColor(16, 94, 74);
    let cx = o.x;
    cols.forEach((c, i) => { const t = doc.splitTextToSize(pdfSafe(c.h).toUpperCase(), ws[i] - PAD * 2)[0] || ''; doc.text(t, c.right ? cx + ws[i] - PAD : cx + PAD, y + 3.15, c.right ? {align: 'right'} : undefined); cx += ws[i]; });
    y += 4.9;
  };
  if (y + 16 > o.bottom) folha();
  head();
  let zebra = 0;
  rows.forEach(row => {
    const lines = row.cells.map((v, i) => {
      const c = cols[i];
      doc.setFont('helvetica', (c.bold && !row.sub) || c.pill || row.grupo ? 'bold' : 'normal'); doc.setFontSize(row.sub ? FS - 0.4 : FS);
      const l = doc.splitTextToSize(pdfSafe(v) || (row.grupo ? '' : '—'), ws[i] - PAD * 2 - (c.pill ? 2.4 : 0) - (i === 1 && row.sub ? 2.5 : 0));
      const ml = c.maxLinhas || (c.bold ? MAXL + 3 : MAXL + 1); // o nome quase nunca é cortado com …
      if (l.length > ml) { l.length = ml; l[ml - 1] = String(l[ml - 1]).replace(/.{0,2}$/, '') + '…'; }
      return l;
    });
    const h = Math.max(...lines.map(l => l.length)) * LH + 1.9;
    if (y + h > o.bottom || (row.grupo && y + h * 2.4 > o.bottom)) { folha(); head(true); }
    if (!row.sub) zebra++;
    const fundo = row.fill || (row.sub ? [246, 249, 251] : zebra % 2 === 0 ? [247, 249, 251] : null);
    if (fundo) { doc.setFillColor(...fundo); doc.rect(o.x, y, o.w, h, 'F'); }
    let cx = o.x;
    lines.forEach((l, i) => {
      const c = cols[i], ty = y + 3.1, vz = vazio(row.cells[i]) && !row.grupo;
      doc.setFontSize(row.sub ? FS - 0.4 : FS);
      const tom = c.pill && !vz && (row.tons?.[i] || row.tom);
      if (tom && TOM[tom]) {
        const t = TOM[tom];
        doc.setFont('helvetica', 'bold');
        const pw = Math.min(ws[i] - PAD, Math.max(...l.map(s => doc.getTextWidth(s))) + 2.4);
        doc.setFillColor(...t.fill); doc.roundedRect(cx + PAD - 0.5, y + 0.55, pw, l.length * LH + 0.8, 0.9, 0.9, 'F');
        doc.setTextColor(...t.text); doc.text(l, cx + PAD + 0.7, ty);
      } else {
        const sub = i === 1 && row.sub ? 2.5 : 0;
        if (sub) { doc.setFillColor(21, 132, 91); doc.rect(cx + PAD, y + 0.9, 0.6, h - 1.8, 'F'); }
        doc.setFont('helvetica', (c.bold && !vz && !row.sub) || row.grupo ? 'bold' : 'normal');
        doc.setTextColor(...(vz ? [170, 180, 190] : row.grupo ? (row.cor || [12, 61, 49]) : c.tone || (c.bold ? INK : [45, 60, 75])));
        doc.text(l, c.right ? cx + ws[i] - PAD : cx + PAD + sub, ty, c.right ? {align: 'right'} : undefined);
      }
      cx += ws[i];
    });
    y += h;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.1); doc.line(o.x, y, o.x + o.w, y);
  });
  doc.setFont('helvetica', 'normal');
  return y;
}
if (typeof window !== 'undefined') window.tabelaCompacta = tabelaCompacta;
