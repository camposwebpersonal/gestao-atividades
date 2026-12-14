// PDF dos relatórios em gráficos do bot: mesmo timbre e linguagem visual dos PDFs do site (docs/NEURO-UX.md).
// Página A4 deitada, painel claro de abertura, frase da situação, gráficos (barras, colunas, pizza) e a tabela com os números,
// subtotais e total geral. Cores calmas e texto sempre com contraste (claro sobre escuro, escuro sobre claro).
import {pdfSafe, timbre, iconeHumor, nomeSec, HUMOR, INK, MUTED, LINE, TXT, MINT, MINT_LINE, type RGB, type Logo, type Humor} from './pdf.ts';
import {fraseGrafico, fmtPct, qtdSerie, PALETA, type Dados, type Cat} from './grafico.ts';
import {reais} from './relatorio.ts';
import {canal} from './site-modo.ts';

const fmtN = (n: number) => n.toLocaleString('pt-BR');
// luminância relativa (WCAG) para escolher texto branco ou escuro sobre uma cor
const lum = (c: RGB) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contraste = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const textoSobre = (c: RGB): RGB => (contraste(lum(c), 1) >= contraste(lum(c), lum(INK)) ? [255, 255, 255] : INK);

type Ctx = {doc: any; W: number; H: number; M: number; CW: number; TOP: number; BOTTOM: number; y: number};
function caber(c: Ctx, h: number) { if (c.y + h > c.BOTTOM) { c.doc.addPage(); c.y = c.TOP; return true; } return false; }

/** Título de seção com uma barrinha colorida (como as seções do relatório). */
function secao(c: Ctx, titulo: string, sub = '') {
  const {doc, M} = c;
  doc.setFillColor(16, 140, 150); doc.roundedRect(M, c.y, 1.4, 5, 0.6, 0.6, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.4); doc.setTextColor(...INK); doc.text(pdfSafe(titulo), M + 3.4, c.y + 3.9);
  if (sub) { const w = doc.getTextWidth(pdfSafe(titulo)); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTED); doc.text(pdfSafe(sub), M + 3.4 + w + 2.5, c.y + 3.9); }
  c.y += 7;
}

/** Legenda em uma linha: bolinha da cor + nome. */
function legenda(c: Ctx, itens: {t: string; cor: RGB}[], x = c.M + 3.4) {
  const {doc} = c;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4);
  for (const it of itens) {
    const t = pdfSafe(it.t), w = doc.getTextWidth(t);
    if (x + w + 8 > c.M + c.CW) { x = c.M + 3.4; c.y += 4.4; }
    doc.setFillColor(...it.cor); doc.roundedRect(x, c.y - 2.4, 3, 3, 0.8, 0.8, 'F');
    doc.setTextColor(...TXT); doc.text(t, x + 4.2, c.y); x += w + 10;
  }
  c.y += 4.6;
}

const medida = (d: Dados, cat: Cat) => (d.valor ? cat.valor || 0 : cat.total);
const rotuloMedida = (d: Dados, v: number) => (d.valor ? reais(v) : fmtN(v));

/** Junta o que passa do limite em "Outros (N)". */
function topo(d: Dados, max: number, lista?: Cat[]): Cat[] {
  const cats = (lista || d.cats).slice();
  if (cats.length <= max) return cats;
  const ord = cats.slice().sort((a, b) => medida(d, b) - medida(d, a));
  const fica = new Set(ord.slice(0, max - 1)), resto = ord.slice(max - 1);
  const outros: Cat = {nome: `Outros ${resto.length} ${resto.length === 1 ? 'item' : 'itens'}`, pai: resto[0]?.pai, v: d.series.map((_, i) => resto.reduce((a, x) => a + x.v[i], 0)), total: resto.reduce((a, x) => a + x.total, 0), valor: resto.reduce((a, x) => a + (x.valor || 0), 0)};
  return [...(d.dim === 'mes' ? cats.filter(x => fica.has(x)) : ord.slice(0, max - 1)), outros];
}

// ── barras deitadas e empilhadas (uma linha por categoria) ──
function barras(c: Ctx, d: Dados) {
  const {doc, M, CW} = c;
  // com dois agrupamentos ("por localidade e secretaria"): um bloco por secretaria, cada um com os maiores e "Outros"
  const pais = [...new Set(d.cats.map(x => x.pai || ''))];
  const blocos = pais.length > 1 ? pais.map(p => ({pai: p, cats: topo(d, pais.length > 6 ? 8 : 15, d.cats.filter(x => (x.pai || '') === p))})) : [{pai: '', cats: topo(d, 40)}];
  const cats = blocos.flatMap(b => b.cats);
  const max = Math.max(1, ...cats.map(x => medida(d, x)));
  const rowH = cats.length <= 8 ? 7.2 : cats.length <= 16 ? 5.8 : cats.length <= 30 ? 4.9 : 4.4, barH = rowH * 0.62;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4);
  const labelW = Math.min(82, Math.max(28, ...cats.map(x => doc.getTextWidth(pdfSafe(x.nome)) + 3)));
  const valW = d.valor ? 30 : 24, x0 = M + 3.4 + labelW, plotW = CW - 3.4 - labelW - valW;
  caber(c, 14 + Math.min(cats.length, 6) * rowH);
  secao(c, d.dim === 'situacao' ? 'Gráfico de barras' : `Gráfico de barras por ${d.dimLabel}`, d.valor ? 'valor em reais' : `quantidade de ${d.unidade[1]}`);
  if (d.series.length > 1 && !d.valor && d.dim !== 'situacao') legenda(c, d.series.map(s => ({t: s.label, cor: s.cor})));
  const primeiro = new Map(blocos.map(b => [b.cats[0], b]));
  for (const cat of cats) {
    const bl = primeiro.get(cat);
    if (bl && bl.pai) {
      // cabeçalho do bloco: nome da secretaria e o total dela (fundo claro, texto escuro)
      caber(c, 7 + rowH * Math.min(bl.cats.length, 3));
      const todos = d.cats.filter(x => (x.pai || '') === bl.pai), tot = todos.reduce((a, x) => a + medida(d, x), 0);
      doc.setFillColor(238, 246, 250); doc.roundedRect(M, c.y, CW, 5.6, 1.2, 1.2, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.8); doc.setTextColor(...INK);
      doc.text(pdfSafe(bl.pai), M + 2.4, c.y + 3.9);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTED);
      doc.text(pdfSafe(`${todos.length} ${todos.length === 1 ? 'item' : 'itens'} · ${rotuloMedida(d, tot)}`), M + CW - 2.4, c.y + 3.9, {align: 'right'});
      c.y += 6.6;
    }
    if (caber(c, rowH)) { secao(c, 'Gráfico de barras (continuação)'); }
    const yy = c.y, mid = yy + rowH / 2;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...TXT);
    const lab = doc.splitTextToSize(pdfSafe(cat.nome), labelW - 2)[0] || '';
    doc.text(lab + (lab.length < pdfSafe(cat.nome).length ? '…' : ''), x0 - 2, mid + 1.1, {align: 'right'});
    // trilho claro + segmentos
    doc.setFillColor(241, 245, 243); doc.roundedRect(x0, mid - barH / 2, plotW, barH, 1, 1, 'F');
    let x = x0;
    const partes = d.valor ? [{v: cat.valor || 0, cor: [52, 116, 178] as RGB}] : cat.v.map((v, i) => ({v, cor: d.series[i].cor}));
    for (const p of partes) {
      if (!p.v) continue;
      const w = Math.max(0.6, (p.v / max) * plotW);
      doc.setFillColor(...p.cor); doc.rect(x, mid - barH / 2, w, barH, 'F');
      if (!d.valor && partes.filter(q => q.v).length > 1) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4);
        const t = fmtN(p.v);
        if (doc.getTextWidth(t) + 1.6 < w) { doc.setTextColor(...textoSobre(p.cor)); doc.text(t, x + w / 2, mid + 0.9, {align: 'center'}); }
      }
      x += w;
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    const pct = d.total && !d.valor ? `  ${fmtPct(cat.total, d.total)}` : '';
    doc.text(rotuloMedida(d, medida(d, cat)), x + 1.6, mid + 1.1);
    if (pct) { const w = doc.getTextWidth(rotuloMedida(d, medida(d, cat))); doc.setFont('helvetica', 'normal'); doc.setFontSize(6.4); doc.setTextColor(...MUTED); doc.text(pct, x + 1.6 + w, mid + 1.1); }
    c.y += rowH;
  }
  c.y += 3;
}

// ── colunas em pé (bom para meses) ──
function colunas(c: Ctx, d: Dados) {
  const {doc, M, CW} = c;
  const cats = topo(d, 36), hPlot = 58;
  caber(c, hPlot + 26);
  secao(c, d.dim === 'mes' ? 'Gráfico de colunas mês a mês' : `Gráfico de colunas por ${d.dimLabel}`, d.valor ? 'valor em reais' : `quantidade de ${d.unidade[1]}`);
  if (d.series.length > 1 && !d.valor && d.dim !== 'situacao') legenda(c, d.series.map(s => ({t: s.label, cor: s.cor})));
  const max = Math.max(1, ...cats.map(x => medida(d, x)));
  const x0 = M + 12, plotW = CW - 14, base = c.y + 4 + hPlot;
  // linhas-guia suaves
  doc.setDrawColor(...LINE); doc.setLineWidth(0.15);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTED);
  for (let i = 0; i <= 4; i++) { const yy = base - (hPlot * i) / 4; doc.line(x0, yy, x0 + plotW, yy); if (!d.valor) doc.text(fmtN(Math.round((max * i) / 4)), x0 - 1.5, yy + 0.8, {align: 'right'}); }
  const slot = plotW / cats.length, cw = Math.min(16, slot * 0.66);
  cats.forEach((cat, k) => {
    const cx = x0 + slot * k + slot / 2;
    let yy = base;
    const partes = d.valor ? [{v: cat.valor || 0, cor: [52, 116, 178] as RGB}] : cat.v.map((v, i) => ({v, cor: d.series[i].cor}));
    for (const p of partes) { if (!p.v) continue; const h = (p.v / max) * hPlot; doc.setFillColor(...p.cor); doc.rect(cx - cw / 2, yy - h, cw, h, 'F'); yy -= h; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(cats.length > 18 ? 5.6 : 6.6); doc.setTextColor(...INK);
    doc.text(d.valor ? reais(cat.valor || 0).replace('R$ ', '') : fmtN(cat.total), cx, yy - 1.2, {align: 'center'});
    doc.setFont('helvetica', 'normal'); doc.setFontSize(cats.length > 18 ? 5.4 : 6.4); doc.setTextColor(...TXT);
    doc.text(doc.splitTextToSize(pdfSafe(cat.nome), Math.max(slot - 1, 8)).slice(0, 2), cx, base + 3.4, {align: 'center'});
  });
  c.y = base + 10;
}

// ── linha (evolução mês a mês): pontos ligados, com o valor em cima de cada ponto ──
function linha(c: Ctx, d: Dados) {
  const {doc, M, CW} = c;
  const cats = d.dim === 'mes' ? topo(d, 36) : topo(d, 24), hPlot = 58;
  caber(c, hPlot + 26);
  secao(c, d.dim === 'mes' ? 'Gráfico de linha mês a mês' : `Gráfico de linha por ${d.dimLabel}`, d.valor ? 'valor em reais' : `quantidade de ${d.unidade[1]}`);
  const multi = !d.valor && d.series.length > 1 && d.dim !== 'situacao';
  if (multi) legenda(c, [{t: 'Total', cor: [12, 47, 69] as RGB}, ...d.series.map(s => ({t: s.label, cor: s.cor}))]);
  const max = Math.max(1, ...cats.map(x => medida(d, x)));
  const x0 = M + 12, plotW = CW - 16, base = c.y + 4 + hPlot;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.15);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.2); doc.setTextColor(...MUTED);
  for (let i = 0; i <= 4; i++) { const yy = base - (hPlot * i) / 4; doc.line(x0, yy, x0 + plotW, yy); if (!d.valor) doc.text(fmtN(Math.round((max * i) / 4)), x0 - 1.5, yy + 0.8, {align: 'right'}); }
  const slot = plotW / Math.max(1, cats.length), px = (k: number) => x0 + slot * k + slot / 2, py = (v: number) => base - (v / max) * hPlot;
  const traco = (vals: number[], cor: RGB, w: number, rotulos: boolean) => {
    doc.setDrawColor(...cor); doc.setLineWidth(w);
    for (let k = 1; k < vals.length; k++) doc.line(px(k - 1), py(vals[k - 1]), px(k), py(vals[k]));
    doc.setFillColor(...cor);
    vals.forEach((v, k) => { doc.circle(px(k), py(v), w * 1.6, 'F'); });
    if (!rotulos) return;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(cats.length > 14 ? 5.4 : 6.4); doc.setTextColor(...INK);
    vals.forEach((v, k) => { if (cats.length > 18 && k % 2) return; doc.text(d.valor ? reais(v).replace('R$ ', '') : fmtN(v), px(k), py(v) - 2.2, {align: 'center'}); });
  };
  if (multi) d.series.forEach((s, i) => traco(cats.map(x => x.v[i] || 0), s.cor, 0.45, false));
  traco(cats.map(x => medida(d, x)), [12, 47, 69], 0.7, true);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(cats.length > 18 ? 5.4 : 6.4); doc.setTextColor(...TXT);
  cats.forEach((cat, k) => doc.text(doc.splitTextToSize(pdfSafe(cat.nome), Math.max(slot - 1, 8)).slice(0, 2), px(k), base + 3.4, {align: 'center'}));
  c.y = base + 10;
}

// ── pizza (rosca), com a legenda ao lado: nome, quantidade e % ──
function fatia(doc: any, cx: number, cy: number, r: number, de: number, ate: number, cor: RGB) {
  const pts: [number, number][] = [[cx, cy]];
  const passo = 2;
  for (let a = de; a < ate; a += passo) pts.push([cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)]);
  pts.push([cx + r * Math.sin((ate * Math.PI) / 180), cy - r * Math.cos((ate * Math.PI) / 180)]);
  const rel = pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]);
  doc.setFillColor(...cor); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5);
  doc.lines(rel, cx, cy, [1, 1], 'FD', true);
}
function pizza(c: Ctx, d: Dados) {
  const {doc, M, CW} = c;
  let fatias: {nome: string; v: number; cor: RGB}[];
  if (d.dim === 'situacao') fatias = d.series.map((s, i) => ({nome: s.label, v: d.valor ? d.cats[i]?.valor || 0 : d.somaSeries[i], cor: s.cor}));
  else fatias = topo({...d, dim: 'x' as any}, 8).map((x, i) => ({nome: x.nome, v: medida(d, x), cor: PALETA[i % PALETA.length]}));
  fatias = fatias.filter(f => f.v > 0);
  const soma = fatias.reduce((a, f) => a + f.v, 0);
  const D = 64, alto = Math.max(D + 6, fatias.length * 9 + 8);
  caber(c, alto + 10);
  secao(c, d.dim === 'situacao' ? 'Gráfico de pizza' : `Gráfico de pizza por ${d.dimLabel}`, d.valor ? 'percentual do valor' : `percentual de ${d.unidade[1]}`);
  const cx = M + 6 + D / 2, cy = c.y + D / 2 + 1, r = D / 2;
  if (!soma) { doc.setFillColor(241, 245, 243); doc.circle(cx, cy, r, 'F'); }
  let a = 0;
  for (const f of fatias) { const b = a + (f.v / soma) * 360; if (b - a >= 0.2) fatia(doc, cx, cy, r, a, Math.min(b, 359.999), f.cor); a = b; }
  // furo da rosca com o total no meio
  doc.setFillColor(255, 255, 255); doc.circle(cx, cy, r * 0.56, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(d.valor ? 10 : 15); doc.setTextColor(...INK);
  doc.text(d.valor ? reais(soma) : fmtN(soma), cx, cy + 1.2, {align: 'center'});
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...MUTED);
  doc.text(d.valor ? 'no total' : (soma === 1 ? d.unidade[0] : d.unidade[1]), cx, cy + 5.6, {align: 'center'});
  // legenda: cartões claros, texto escuro (contraste certo)
  const lx = M + D + 20, lw = Math.min(150, CW - D - 20);
  let ly = c.y + Math.max(0, (D - fatias.length * 9) / 2);
  for (const f of fatias) {
    doc.setFillColor(250, 252, 251); doc.setDrawColor(...MINT_LINE); doc.setLineWidth(0.2); doc.roundedRect(lx, ly, lw, 7.4, 1.6, 1.6, 'FD');
    doc.setFillColor(...f.cor); doc.roundedRect(lx + 2.2, ly + 2, 3.4, 3.4, 0.9, 0.9, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.2); doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(pdfSafe(f.nome), lw - 60)[0] || '', lx + 7.6, ly + 4.9);
    doc.text(fmtPct(f.v, soma), lx + lw - 3, ly + 4.9, {align: 'right'});
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(...MUTED);
    doc.text(d.valor ? reais(f.v) : `${fmtN(f.v)} ${f.v === 1 ? d.unidade[0] : d.unidade[1]}`, lx + lw - 20, ly + 4.9, {align: 'right'});
    ly += 9;
  }
  c.y += alto + 3;
}

// ── tabela com os quantitativos, subtotais e total geral ──
function tabela(c: Ctx, d: Dados) {
  const {doc, M, CW} = c;
  const sit = d.dim === 'situacao';
  const heads = sit ? ['Situação', 'Quantidade', '% do total', ...(d.valor ? ['Valor'] : [])] : [cap(d.dimLabel), ...d.series.map(s => s.label), 'Total', '% do total', ...(d.valor ? ['Valor'] : [])];
  const cores: (RGB | null)[] = sit ? [null, null, null, null] : [null, ...d.series.map(s => s.cor), null, null, null];
  type L = {cells: string[]; tipo: 'linha' | 'sub' | 'total'; cor?: RGB};
  const linhaDe = (nome: string, v: number[], total: number, valor: number, tipo: L['tipo']): L =>
    ({cells: [nome, ...v.map(n => (n ? fmtN(n) : '—')), fmtN(total), fmtPct(total, d.total), ...(d.valor ? [reais(valor)] : [])], tipo});
  const rows: L[] = [];
  if (sit) d.series.forEach((s, i) => rows.push({cells: [s.label, fmtN(d.somaSeries[i]), fmtPct(d.somaSeries[i], d.total), ...(d.valor ? [reais(d.cats[i]?.valor || 0)] : [])], tipo: 'linha', cor: s.cor}));
  else {
    const comPai = d.cats.some(x => x.pai);
    let pai: string | undefined, acc: Cat[] = [];
    const fecha = () => { if (comPai && acc.length && pai !== undefined) rows.push(linhaDe(`Subtotal · ${pai || 'Outros'}`, d.series.map((_, i) => acc.reduce((a, x) => a + x.v[i], 0)), acc.reduce((a, x) => a + x.total, 0), acc.reduce((a, x) => a + (x.valor || 0), 0), 'sub')); acc = []; };
    for (const cat of d.cats) {
      if (comPai && cat.pai !== pai) { fecha(); pai = cat.pai; }
      rows.push(linhaDe(cat.nome, cat.v, cat.total, cat.valor || 0, 'linha')); acc.push(cat);
    }
    fecha();
  }
  rows.push(sit ? {cells: ['Total geral', fmtN(d.total), d.total ? '100%' : '0%', ...(d.valor ? [reais(d.valorTotal)] : [])], tipo: 'total'}
    : linhaDe('Total geral', d.somaSeries, d.total, d.valorTotal, 'total'));

  // larguras: a primeira coluna pelo texto, as numéricas pelo maior número
  const FS = 7.4, PAD = 2.2, RH = 5.4;
  doc.setFontSize(FS);
  const larg = heads.map((h, j) => {
    doc.setFont('helvetica', 'bold'); let w = doc.getTextWidth(pdfSafe(h)) + PAD * 2 + (cores[j] ? 4 : 0);
    for (const r of rows) { doc.setFont('helvetica', r.tipo === 'linha' && j > 0 ? 'normal' : 'bold'); w = Math.max(w, doc.getTextWidth(pdfSafe(r.cells[j])) + PAD * 2); }
    return w;
  });
  const numW = larg.slice(1).reduce((a, b) => a + b, 0);
  larg[0] = Math.max(40, Math.min(larg[0], CW - numW));
  const tw = Math.min(CW, larg.reduce((a, b) => a + b, 0));
  if (tw < CW && larg[0] < CW - numW) larg[0] += Math.min(CW - tw, 30);
  const total = larg.reduce((a, b) => a + b, 0);
  const cab = () => {
    doc.setFillColor(232, 243, 238); doc.roundedRect(M, c.y, total, RH + 0.6, 1.2, 1.2, 'F');
    let x = M;
    heads.forEach((h, j) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); doc.setTextColor(...INK);
      const t = pdfSafe(h);
      if (j === 0) doc.text(t, x + PAD, c.y + 3.9);
      else { doc.text(t, x + larg[j] - PAD, c.y + 3.9, {align: 'right'}); if (cores[j]) { doc.setFillColor(...cores[j]!); doc.circle(x + larg[j] - PAD - doc.getTextWidth(t) - 2, c.y + 2.9, 1, 'F'); } }
      x += larg[j];
    });
    c.y += RH + 0.6;
  };
  caber(c, 7 + RH * Math.min(rows.length + 1, 6));
  secao(c, sit ? 'Quantitativos por situação' : `Quantitativos por ${d.dimLabel}`, `${fmtN(rows.filter(r => r.tipo === 'linha').length)} ${sit ? 'situações' : 'linhas'}`);
  cab();
  rows.forEach((r, i) => {
    if (caber(c, RH)) cab();
    const fill: RGB | null = r.tipo === 'total' ? [8, 81, 71] : r.tipo === 'sub' ? [238, 246, 250] : i % 2 ? [250, 252, 251] : null;
    if (fill) { doc.setFillColor(...fill); doc.rect(M, c.y, total, RH, 'F'); }
    const cor: RGB = r.tipo === 'total' ? [255, 255, 255] : INK;
    let x = M;
    r.cells.forEach((v, j) => {
      doc.setFont('helvetica', r.tipo !== 'linha' || j === 0 ? 'bold' : 'normal'); doc.setFontSize(FS);
      const t = pdfSafe(v);
      doc.setTextColor(...(t === '—' ? MUTED : cor));
      if (j === 0) {
        let xx = x + PAD;
        if (r.cor) { doc.setFillColor(...r.cor); doc.roundedRect(xx, c.y + 1.4, 2.6, 2.6, 0.6, 0.6, 'F'); xx += 4; }
        doc.text(doc.splitTextToSize(t, larg[0] - PAD * 2 - (r.cor ? 4 : 0))[0] || '', xx, c.y + 3.8);
      } else doc.text(t, x + larg[j] - PAD, c.y + 3.8, {align: 'right'});
      x += larg[j];
    });
    if (r.tipo === 'linha') { doc.setDrawColor(...LINE); doc.setLineWidth(0.12); doc.line(M, c.y + RH, M + total, c.y + RH); }
    c.y += RH;
  });
  c.y += 3;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function gerarPdfGrafico(JsPDF: any, d: Dados, pedidoPor: string, logo: Logo | null = null): Uint8Array {
  const doc = new JsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 10, CW = W - M * 2, BAND = 9, FOOT = 9;
  const c: Ctx = {doc, W, H, M, CW, TOP: BAND + 3, BOTTOM: H - FOOT - 3, y: BAND + 3};
  doc.setProperties({title: pdfSafe(`Gráficos · ${d.titulo} · ${d.periodo.label}`), author: 'Gestão de Atividades · Prefeitura de Sertânia', creator: 'Bot do Telegram'});

  // ── abertura: painel claro com título, números em pílulas e de onde vem ──
  const PADH = 4, tx = M + PADH, tw = CW - PADH * 2;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.6);
  const soTabela = d.formas.length === 1 && d.formas[0] === 'tabela';
  const tl = doc.splitTextToSize(pdfSafe(`${soTabela ? 'Relatório em tabela' : 'Relatório em gráficos'} · ${d.titulo}`), tw).slice(0, 2);
  const pills = [{t: `${fmtN(d.total)} ${d.total === 1 ? d.unidade[0] : d.unidade[1]}`, c: [8, 81, 71] as RGB},
    ...(d.valor && d.valorTotal ? [{t: reais(d.valorTotal), c: [8, 81, 71] as RGB}] : []),
    ...d.series.map((s, i) => ({t: `${qtdSerie(d.somaSeries[i], s.label)} · ${fmtPct(d.somaSeries[i], d.total)}`, c: s.cor}))];
  doc.setFontSize(7.2);
  const filas: {t: string; c: RGB; w: number}[][] = [[]]; let fw = 0;
  pills.forEach(p => { const t = pdfSafe(p.t), w = doc.getTextWidth(t) + 6.2; if (fw + w > tw && filas[filas.length - 1].length) { filas.push([]); fw = 0; } filas[filas.length - 1].push({t, c: p.c, w}); fw += w + 1.6; });
  const quando = new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  doc.setFont('helvetica', 'normal');
  const sub = doc.splitTextToSize(pdfSafe(`${d.escopo}  ·  ${d.semPeriodo ? d.periodo.label : 'Período: ' + d.periodo.label}  ·  Pedido por ${String(pedidoPor).replace(/\s*pelo (telegram|site)\s*$/i, '')} pelo ${canal()} em ${quando}`), tw).slice(0, 2);
  doc.setFont('helvetica', 'bold');
  const ext = d.filtros ? doc.splitTextToSize(pdfSafe('Filtros: ' + d.filtros), tw).slice(0, 2) : [];
  const hp = 3 + tl.length * 4.9 + filas.length * 5.9 + sub.length * 3.3 + ext.length * 3.3 + 2.4;
  doc.setFillColor(...MINT); doc.setDrawColor(...MINT_LINE); doc.setLineWidth(0.2); doc.roundedRect(M, c.y, CW, hp, 2.2, 2.2, 'FD');
  let ty = c.y + 3;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.6); doc.setTextColor(...INK); doc.text(tl, tx, ty + 3.9); ty += tl.length * 4.9 + 0.6;
  doc.setFontSize(7.2);
  filas.forEach(f => {
    let px = tx;
    f.forEach(pl => {
      doc.setFillColor(255, 255, 255); doc.setDrawColor(...MINT_LINE); doc.roundedRect(px, ty, pl.w, 4.6, 2.2, 2.2, 'FD');
      doc.setFillColor(...pl.c); doc.circle(px + 2.3, ty + 2.3, 0.8, 'F');
      doc.setTextColor(...INK); doc.text(pl.t, px + 3.9, ty + 3.25); px += pl.w + 1.6;
    });
    ty += 5.9;
  });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTED); doc.text(sub, tx, ty + 2.2); ty += sub.length * 3.3;
  if (ext.length) { doc.setFont('helvetica', 'bold'); doc.setTextColor(...INK); doc.text(ext, tx, ty + 2.2); }
  c.y += hp + 2.6;

  // ── a situação em uma frase ──
  const late = d.series.findIndex(s => /atras|vencid|recarga/i.test(s.label));
  const temLate = d.series.some((s, i) => /atras|vencid|recarga/i.test(s.label) && d.somaSeries[i] > 0);
  const humor: Humor = !d.total ? 'calm' : d.somaSeries[0] >= d.total && late !== 0 ? 'done' : temLate ? 'alert' : 'focus';
  const HM = HUMOR[humor];
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.8);
  const fr = doc.splitTextToSize(pdfSafe(fraseGrafico(d)), CW - 14);
  const fh = Math.max(9, fr.length * 4 + 4);
  doc.setFillColor(...HM.bg); doc.setDrawColor(...HM.line); doc.setLineWidth(0.2); doc.roundedRect(M, c.y, CW, fh, 2, 2, 'FD');
  iconeHumor(doc, M + 4.8, c.y + fh / 2, 2.5, humor);
  doc.setTextColor(...HM.cor); doc.text(fr, M + 9.8, c.y + (fh - fr.length * 4) / 2 + 3);
  c.y += fh + 4;

  if (!d.total) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text('Nada encontrado para montar o gráfico. Tente um período maior ou outra área pelo bot.', M, c.y + 4);
  } else {
    for (const f of d.formas) {
      if (f === 'barras') barras(c, d);
      else if (f === 'colunas') colunas(c, d);
      else if (f === 'pizza') pizza(c, d);
      else if (f === 'linha') linha(c, d);
      else if (f === 'tabela') tabela(c, d);
    }
  }
  if (d.notas.length) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...MUTED);
    for (const n of d.notas) { caber(c, 4); doc.text(pdfSafe(n), M, c.y + 2); c.y += 3.6; }
  }
  timbre(doc, logo, soTabela ? 'RELATÓRIO PERSONALIZADO' : 'RELATÓRIO EM GRÁFICOS', nomeSec(d.area || '') || pdfSafe(d.area || '').toUpperCase());
  return new Uint8Array(doc.output('arraybuffer'));
}
