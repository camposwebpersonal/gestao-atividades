// PDF do relatório do bot, no mesmo padrão dos PDFs do site (docs/NEURO-UX.md):
// cabeçalho compacto, situação em uma frase, fichas, barra de progresso, tabela suave e "Página X de Y".
// Recebe o construtor do jsPDF para poder rodar no Deno (função) e no Node (teste).
import {frase, percentual, qtd, ROT_ITENS, MODULOS, type Relatorio, type Linha} from './relatorio.ts';
import {canal} from './site-modo.ts';

export type RGB = [number, number, number];
export const INK: RGB = [11, 37, 64], MUTED: RGB = [84, 100, 116], LINE: RGB = [222, 232, 228], TXT: RGB = [45, 60, 75];
export const MINT: RGB = [244, 250, 247], MINT_LINE: RGB = [214, 233, 223];
export type Humor = 'done' | 'focus' | 'alert' | 'calm';
export const HUMOR: Record<Humor, {bg: RGB; line: RGB; cor: RGB; icone: RGB}> = {
  done: {bg: [236, 248, 241], line: [190, 228, 206], cor: [21, 100, 70], icone: [34, 150, 90]},
  focus: {bg: [255, 247, 230], line: [245, 215, 160], cor: [122, 72, 0], icone: [217, 140, 20]},
  alert: {bg: [255, 241, 240], line: [246, 200, 196], cor: [150, 30, 30], icone: [205, 60, 50]},
  calm: {bg: [238, 246, 250], line: [200, 225, 236], cor: [13, 79, 120], icone: [30, 120, 170]},
};
type Secao = 'done' | 'pend' | 'late' | 'calm';
const SECAO: Record<Secao, {bg: RGB; cor: RGB}> = {
  done: {bg: [238, 249, 243], cor: [34, 150, 90]}, pend: {bg: [255, 248, 234], cor: [217, 140, 20]},
  late: {bg: [255, 243, 242], cor: [205, 60, 50]}, calm: {bg: [238, 246, 250], cor: [16, 140, 150]},
};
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

// Arco em pequenos segmentos (o jsPDF não tem arco pronto). Graus, 0 = topo, sentido horário.
export function arco(doc: any, cx: number, cy: number, r: number, de: number, ate: number, cor: RGB, lw: number) {
  doc.setDrawColor(...cor); doc.setLineWidth(lw);
  try { doc.setLineCap('round'); } catch (_) { /* sem lineCap */ }
  const passos = Math.max(2, Math.ceil(Math.abs(ate - de) / 6));
  let px = 0, py = 0;
  for (let k = 0; k <= passos; k++) {
    const a = ((de + (ate - de) * k / passos) - 90) * Math.PI / 180, x = cx + r * Math.cos(a), yy = cy + r * Math.sin(a);
    if (k) doc.line(px, py, x, yy);
    px = x; py = yy;
  }
  try { doc.setLineCap('butt'); } catch (_) { /* idem */ }
}

// Anel de progresso (a marca da tela do site) com o percentual dentro: verde cheio só em 100%.
export function anelProgresso(doc: any, cx: number, cy: number, r: number, pct: number, legenda: string) {
  const v = Math.max(0, Math.min(100, Number(pct) || 0)), cheio = v >= 100;
  arco(doc, cx, cy, r, 0, 360, [222, 236, 229], r * 0.3);
  if (v > 0) arco(doc, cx, cy, r, 0, 360 * v / 100, cheio ? [22, 150, 80] : [16, 140, 120], r * 0.3);
  const t = String(cheio ? 100 : v).replace('.', ',') + '%';
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...(cheio ? [21, 128, 61] : INK) as RGB);
  let fs = r * 1.15; doc.setFontSize(fs);
  while (fs > 4 && doc.getTextWidth(t) > r * 1.45) { fs -= 0.2; doc.setFontSize(fs); }
  doc.text(t, cx, cy + 0.2, {align: 'center'});
  doc.setFont('helvetica', 'normal'); doc.setFontSize(Math.max(4, r * 0.55)); doc.setTextColor(...MUTED);
  doc.text(doc.splitTextToSize(pdfSafe(legenda), r * 1.6)[0] || '', cx, cy + r * 0.52, {align: 'center'});
}

// Ícones desenhados (a fonte padrão do PDF não tem emojis): ✓ feito, relógio em andamento, ! atenção, i informação.
export function iconeHumor(doc: any, cx: number, cy: number, r: number, h: Humor) {
  doc.setFillColor(...HUMOR[h].icone); doc.circle(cx, cy, r, 'F');
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(r * 0.28);
  try { doc.setLineCap('round'); } catch (_) { /* sem lineCap */ }
  if (h === 'done') { doc.line(cx - r * 0.45, cy + r * 0.02, cx - r * 0.1, cy + r * 0.38); doc.line(cx - r * 0.1, cy + r * 0.38, cx + r * 0.5, cy - r * 0.35); }
  else if (h === 'focus') { doc.line(cx, cy, cx, cy - r * 0.52); doc.line(cx, cy, cx + r * 0.4, cy + r * 0.22); }
  else if (h === 'alert') { doc.line(cx, cy - r * 0.5, cx, cy + r * 0.12); doc.setFillColor(255, 255, 255); doc.circle(cx, cy + r * 0.48, r * 0.12, 'F'); }
  else { doc.setFillColor(255, 255, 255); doc.circle(cx, cy - r * 0.48, r * 0.12, 'F'); doc.line(cx, cy - r * 0.12, cx, cy + r * 0.5); }
  try { doc.setLineCap('butt'); } catch (_) { /* idem */ }
}

// Dados institucionais (os mesmos do rodapé dos PDFs do site, js/pdf-rodape.js).
export const ORGAO = {orgao: 'PREFEITURA MUNICIPAL DE SERTÂNIA', cnpj: '11.358.116/0001-13', endereco: 'Praça João Pereira Vale, 20 - Centro - Sertânia/PE', telefone: '(87) 3841-1156', site: 'sertania.pe.gov.br'};
/** Brasão em PNG (bytes) com largura e altura em pixels; sem ele o PDF sai igual, só sem a imagem. */
export type Logo = {d: Uint8Array; w: number; h: number};
export function lerLogo(bytes: Uint8Array | null | undefined): Logo | null {
  if (!bytes || bytes.length < 24 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {d: bytes, w: dv.getUint32(16), h: dv.getUint32(20)};
}
export const nomeSec = (s: string) => { s = pdfSafe(s).toUpperCase(); if (!s || /\d+ AREAS?$|ÁREAS$/.test(s)) return ''; const modulo = Object.values(MODULOS).some(m => pdfSafe(m.label).toUpperCase() === s); return modulo || /^(SECRETARIA|CASA|CENTRO|FUNDO|CONSELHO|COORDENA|CONTROLE)/.test(s) ? s : 'SECRETARIA DE ' + s; };
/** Quem presta o serviço no rodapé: a secretaria (relatório de demandas) ou a área do site (contas, extintores, estoque). */
function areaDoRelatorio(r: Relatorio) {
  if (!r.tipo || r.tipo === 'itens') return r.umGrupo || !/áreas$/.test(r.secretaria) ? nomeSec(r.secretaria) : '';
  return r.tipo === 'contas' ? 'CONTROLE DE CONTAS' : r.tipo === 'extintores' ? 'CONTROLE DE EXTINTORES' : 'ESTOQUE';
}

export function gerarPdf(JsPDF: any, r: Relatorio, pedidoPor: string, logo: Logo | null = null): Uint8Array {
  const doc = new JsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true});
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 10, CW = W - M * 2;
  doc.setProperties({title: pdfSafe(`Relatório · ${r.titulo} · ${r.periodo.label}`), author: 'Gestão de Atividades · Prefeitura de Sertânia', creator: 'Bot do Telegram'});

  // Timbre: faixa clara de 9 mm no topo de toda folha e rodapé institucional de 9 mm (iguais aos PDFs do site).
  const BAND = 9, FOOT = 9, TOP = BAND + 3;
  // ── abertura acolhedora (neuroarquitetura): painel claro com anel de progresso, título, números em pílulas ──
  let y = TOP;
  const rot = r.rot || ROT_ITENS, itens = !r.tipo || r.tipo === 'itens';
  const pend = itens ? r.aguardando : r.aguardando - r.atrasados;
  const stats = [{v: r.total, l: rot.itens, c: [8, 81, 71] as RGB}, {v: r.concluidos, l: rot.done, c: [15, 95, 50] as RGB}];
  if (pend || itens) stats.push({v: pend, l: rot.pend, c: [122, 72, 0]});
  if (r.atrasados) stats.push({v: r.atrasados, l: rot.late, c: [160, 28, 20]});
  const parts = stats.map(s => ({...s, t: pdfSafe(qtd(s.v, s.l))}));
  const p = percentual(r), anel = r.total > 0, D = 15, PADH = 3.4;
  const tx = M + PADH + (anel ? D + 4.2 : 1.2), tw = M + CW - PADH - tx;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.6);
  const tl = doc.splitTextToSize(pdfSafe(`Relatório · ${r.titulo}`), tw).slice(0, 2);
  doc.setFontSize(7.2);
  const filas: {t: string; c: RGB; w: number}[][] = [[]]; let fw = 0;
  parts.forEach(pt => { const w = doc.getTextWidth(pt.t) + 6.2; if (fw + w > tw && filas[filas.length - 1].length) { filas.push([]); fw = 0; } filas[filas.length - 1].push({t: pt.t, c: pt.c, w}); fw += w + 1.6; });
  const quando = new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2);
  const sub = doc.splitTextToSize(pdfSafe(`${r.umGrupo || !itens ? r.secretaria + '  ·  ' : ''}${r.semPeriodo ? r.periodo.label : 'Período: ' + r.periodo.label}  ·  Pedido por ${String(pedidoPor).replace(/\s*pelo (telegram|site)\s*$/i, '')} pelo ${canal()} em ${quando}`), tw).slice(0, 2);
  const linhaExtra = [r.filtros ? 'Filtros: ' + r.filtros : '', ...(r.extras || [])].filter(Boolean).join('  ·  ');
  doc.setFont('helvetica', 'bold');
  const ext = linhaExtra ? doc.splitTextToSize(pdfSafe(linhaExtra), tw).slice(0, 2) : [];
  const hTxt = 3 + tl.length * 4.9 + filas.length * 5.9 + sub.length * 3.3 + ext.length * 3.3 + 1.8;
  const hp = Math.max(anel ? D + 5.6 : 0, hTxt);
  doc.setFillColor(...MINT); doc.setDrawColor(...MINT_LINE); doc.setLineWidth(0.2); doc.roundedRect(M, y, CW, hp, 2.2, 2.2, 'FD');
  if (anel) anelProgresso(doc, M + PADH + 1 + D / 2, y + hp / 2, D / 2 - 0.6, p, itens ? 'concluído' : rot.done);
  let ty = y + (hp - hTxt) / 2 + 3;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.6); doc.setTextColor(...INK); doc.text(tl, tx, ty + 3.9); ty += tl.length * 4.9 + 0.6;
  doc.setFontSize(7.2); doc.setLineWidth(0.2);
  filas.forEach(f => {
    let px = tx;
    f.forEach(pl => {
      doc.setFillColor(255, 255, 255); doc.setDrawColor(...MINT_LINE); doc.roundedRect(px, ty, pl.w, 4.6, 2.2, 2.2, 'FD');
      doc.setFillColor(...pl.c); doc.circle(px + 2.3, ty + 2.3, 0.8, 'F');
      doc.setTextColor(...pl.c); doc.text(pl.t, px + 3.9, ty + 3.25); px += pl.w + 1.6;
    });
    ty += 5.9;
  });
  if (sub.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...MUTED); doc.text(sub, tx, ty + 2.2); ty += sub.length * 3.3; }
  if (ext.length) { doc.setFont('helvetica', 'bold'); doc.setFontSize(7.2); doc.setTextColor(...INK); doc.text(ext, tx, ty + 2.2); }
  y += hp + 2.6;

  // ── situação em uma frase, com ícone de humor (verde: tudo feito · âmbar: em andamento · rosado: há atraso) ──
  const humor: Humor = !r.total ? 'calm' : r.concluidos >= r.total ? 'done' : r.atrasados > 0 ? 'alert' : 'focus';
  const HM = HUMOR[humor];
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.8);
  const fr = doc.splitTextToSize(pdfSafe(frase(r)), CW - 14);
  const dica = humor === 'alert' ? 'Os atrasados aparecem primeiro na lista de quem aguarda.' : humor === 'done' && !/em dia/i.test(frase(r)) ? 'Bom trabalho: tudo em dia.' : '';
  const fh = Math.max(9, fr.length * 4 + (dica ? 3.3 : 0) + 4);
  doc.setFillColor(...HM.bg); doc.setDrawColor(...HM.line); doc.setLineWidth(0.2); doc.roundedRect(M, y, CW, fh, 2, 2, 'FD');
  iconeHumor(doc, M + 4.8, y + fh / 2, 2.5, humor);
  let fy = y + (fh - (fr.length * 4 + (dica ? 3.3 : 0))) / 2 + 3;
  doc.setTextColor(...HM.cor); doc.text(fr, M + 9.8, fy);
  if (dica) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.2); doc.setTextColor(...TXT); doc.text(dica, M + 9.8, fy + fr.length * 4 - 0.5); }
  y += fh + 3;

  // ── por espaço (relatório de secretaria inteira) ──
  if ((!r.umGrupo || !itens) && r.grupos.length > 1) {
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    y = tabela(doc, {x: M, y, w: CW, H, M: TOP, bottom: H - FOOT - 2.5, titulo: `${rot.porGrupo} (${r.grupos.length})`, cols: [{h: rot.grupo, bold: true, keep: true}, {h: cap(rot.itens), right: true, fixed: true, keep: true}, {h: cap(rot.done), right: true, fixed: true, keep: true}, {h: itens ? 'Aguardando' : 'Em aberto', right: true, fixed: true, keep: true}, {h: cap(itens ? rot.late : rot.late.split(' ')[0]), right: true, fixed: true}],
      rows: r.grupos.map(g => { const pg = itens ? g.aguardando : g.aguardando - g.atrasados; return {cells: [g.name, String(g.total), String(g.concluidos), pg ? String(pg) : '—', g.atrasados ? String(g.atrasados) : '—']}; })});
    y += 3;
  }

  // ── lista: primeiro o que aguarda (atrasados no topo), depois os concluídos ──
  // Colunas vazias somem sozinhas; larguras pelo conteúdo (igual a js/pdf-tabela.js do site).
  const comGrupo = !r.umGrupo && r.grupos.length > 1, comResp = !r.semResponsavel;
  const curta = (c: string) => /^(valor|quantidade|itens|vencimento|fatura|tipo|m[eê]s|c[oó]digo|data)$/i.test(c.trim());
  // ordem pedida pelo Ricardo (13/12/2026): Nº, Lançamento, Responsável, Aberto em, Concluído em/Situação
  const base = (sit: Col): Col[] => [{h: 'Nº', right: true, fixed: true, keep: true}, {h: rot.nome, bold: true, keep: true}, ...(comGrupo ? [{h: rot.grupo}] : []), ...(comResp ? [{h: 'Responsável'}] : []), {h: rot.criado, fixed: true}, sit,
    ...r.colunas.map(c => ({h: c, right: /^(valor|quantidade)$/i.test(c.trim()), fixed: curta(c)}))];
  // Cada lançamento é uma linha; os subitens dele vêm logo abaixo, cada um na sua própria linha da tabela:
  // título recuado na coluna do lançamento, situação (ou data de conclusão) e responsável nas colunas deles.
  const linha = (sit: (l: {situacao: string; tom: Linha['tom']}) => string) => (l: Linha, i: number): Row[] => [
    {tom: l.tom, det: l.detalhes, g: i, cells: [String(i + 1), l.nome, ...(comGrupo ? [l.grupo] : []), ...(comResp ? [l.responsavel || '—'] : []), l.criado, sit(l), ...l.campos.map(v => v || '—')]},
    ...(l.subs || []).map((s): Row => ({tom: s.tom, sub: s.nivel + 1, g: i, cells: ['', s.nome, ...(comGrupo ? [''] : []), ...(comResp ? [s.responsavel] : []), '', sit(s), ...l.campos.map(() => '')]})),
  ];
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  const feitos = r.linhas.filter(l => l.concluido);
  if (abertos.length) { y = tabela(doc, {x: M, y, w: CW, H, M: TOP, bottom: H - FOOT - 2.5, titulo: `${rot.secPend} (${abertos.length})`, tom: abertos.some(l => l.tom === 'late') ? 'late' : 'pend', cols: base({h: 'Situação', pill: true, fixed: abertos.every(l => l.situacao.length <= 30)}), rows: abertos.flatMap(linha(l => l.situacao))}); y += 3; }
  if (feitos.length) {
    // "Concluído em 03/12/2026" / "Paga em 05/12/2026" viram uma coluna só de data; outras situações (estoque, extintores) ficam em pílula.
    const m = feitos.map(l => l.situacao.match(/^(.+?) em (\d{2}\/\d{2}\/\d{4})$/));
    const palavra = m.find(Boolean)?.[1];
    const soData = !!palavra && feitos.every((l, i) => (m[i] && m[i]![1] === palavra) || l.situacao.trim() === palavra);
    const sit: Col = soData ? {h: `${palavra} em`, fixed: true, keep: true, tone: [15, 95, 50]} : {h: 'Situação', pill: true, fixed: feitos.every(l => l.situacao.length <= 30)};
    y = tabela(doc, {x: M, y, w: CW, H, M: TOP, bottom: H - FOOT - 2.5, titulo: `${rot.secDone} (${feitos.length})`, tom: 'done', cols: base(sit), rows: feitos.flatMap(linha(l => (soData ? (l.situacao.match(/\d{2}\/\d{2}\/\d{4}/) || [l.tom === 'done' ? '—' : l.situacao])[0] : l.situacao)))});
    y += 3;
  }
  if (!r.total) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text(r.filtros ? 'Nada encontrado com esses filtros. Tente outro filtro ou um período maior pelo bot.' : 'Nada neste período. Tente um período maior pelo bot.', M, y + 4);
  }
  if (r.cortados) { doc.setFontSize(7); doc.setTextColor(...MUTED); doc.text('Muitos registros: este PDF traz os 3.000 primeiros. Peça um período menor ou use um filtro para ver o restante.', M, Math.min(y + 4, H - FOOT - 3)); }

  // ── timbre (topo) e rodapé institucional em todas as páginas ──
  const tipoRel = !r.tipo || r.tipo === 'itens' ? 'RELATÓRIO DE DEMANDAS' : r.tipo === 'contas' ? 'RELATÓRIO DE CONTAS' : r.tipo === 'extintores' ? 'RELATÓRIO DE EXTINTORES' : 'RELATÓRIO DE ESTOQUE';
  timbre(doc, logo, tipoRel, areaDoRelatorio(r));
  return new Uint8Array(doc.output('arraybuffer'));
}

/** Timbre de toda folha (faixa de cima com o brasão e rodapé institucional escuro com "Página X de Y"),
 *  igual aos PDFs do site (js/demand-pdf.js + js/pdf-rodape.js). Usado pelo relatório e pelos gráficos do bot. */
export function timbre(doc: any, logo: Logo | null, tipoRel: string, area: string) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 10, BAND = 9, FOOT = 9;
  const n = doc.getNumberOfPages();
  const emitido = 'Emitido em ' + new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  const l1 = pdfSafe([ORGAO.orgao, area].filter(Boolean).join('  ·  '));
  const l2 = pdfSafe(['CNPJ ' + ORGAO.cnpj, ORGAO.endereco, ORGAO.telefone, ORGAO.site].join('  ·  '));
  const img = (x: number, yy: number, h: number, alias: string) => { if (!logo) return 0; const w = h * logo.w / logo.h; try { doc.addImage(logo.d, 'PNG', x, yy, w, h, alias, 'FAST'); return w; } catch (_) { return 0; } };
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    // topo: faixa clara com o brasão e uma linha verde/verde-água
    doc.setFillColor(247, 251, 249); doc.rect(0, 0, W, BAND, 'F');
    doc.setFillColor(34, 150, 90); doc.rect(0, BAND - 0.6, W / 2, 0.6, 'F'); doc.setFillColor(16, 140, 150); doc.rect(W / 2, BAND - 0.6, W / 2, 0.6, 'F');
    const lw = img(M, 1.1, 6.4, 'timbre-sertania');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...INK);
    doc.text(pdfSafe(`${ORGAO.orgao}  ·  ${tipoRel}`), M + (lw ? lw + 2.5 : 0), 5.6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...MUTED);
    doc.text(emitido, W - M, 5.6, {align: 'right'});
    // rodapé: faixa escura com o brasão, órgão, secretaria, CNPJ, endereço, telefone, site e página
    const fy = H - FOOT, meio = fy + FOOT / 2 + 0.35;
    doc.setFillColor(8, 51, 68); doc.rect(0, fy, W, FOOT, 'F');
    doc.setFillColor(110, 192, 46); doc.rect(0, fy, W, 0.7, 'F');
    let x = M;
    if (logo) { const lh = 6, lw2 = lh * logo.w / logo.h; doc.setFillColor(255, 255, 255); doc.roundedRect(M - 0.8, meio - lh / 2 - 0.8, lw2 + 1.6, lh + 1.6, 1, 1, 'F'); img(M, meio - lh / 2, lh, 'timbre-sertania'); x = M + lw2 + 3.5; }
    const larg = W - M - 44 - x - 2;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(255, 255, 255);
    doc.text(doc.splitTextToSize(l1, larg)[0] || '', x, meio - 1.1);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.6); doc.setTextColor(214, 228, 236);
    doc.text(doc.splitTextToSize(l2, larg)[0] || '', x, meio + 2.1);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(255, 255, 255);
    doc.text(`Página ${i} de ${n}`, W - M, meio - 1.1, {align: 'right'});
    doc.setFont('helvetica', 'normal'); doc.setFontSize(5.6); doc.setTextColor(214, 228, 236);
    doc.text(pdfSafe('Gestão de Atividades · pelo ' + canal()), W - M, meio + 2.1, {align: 'right'});
  }
}

type Col = {h: string; w?: number; right?: boolean; pill?: boolean; bold?: boolean; fixed?: boolean; keep?: boolean; tone?: RGB; min?: number};
type Row = {cells: string[]; tom?: Linha['tom']; det?: string[]; sub?: number; g?: number};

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
    const p90 = c.fixed ? mx : Math.max(h, (ts[Math.min(ts.length - 1, Math.floor(ts.length * (c.bold ? 0.95 : 0.9)))] || 0) + extra(c)); // o nome (negrito) fica inteiro em 95% das linhas; só os muito longos quebram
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
function tabela(doc: any, o: {x: number; y: number; w: number; H: number; M: number; bottom?: number; titulo: string; cols: Col[]; rows: Row[]; tom?: Secao}) {
  const usar = o.cols.map((c, i) => c.keep || o.rows.some(r => !vazio(r.cells[i])));
  const cols = o.cols.filter((_, i) => usar[i]);
  const rows = o.rows.map(r => ({...r, cells: r.cells.filter((_, i) => usar[i])}));
  const FS = 7, LH = 2.85, PAD = 1.05, MAXL = 3, DLH = 2.55, bottom = o.bottom ?? o.H - 9.5;
  const ws = larguras(doc, cols, rows, o.w, FS, PAD);
  const detX = o.x + ws[0] + PAD, detW = o.w - ws[0] - PAD * 2 - 1.6;
  let y = o.y;
  const head = (cont = false) => {
    // faixa de seção suave: bolinha de cor, título e a contagem numa pílula à direita
    const sc = SECAO[o.tom || 'calm'], mm = o.titulo.match(/^(.*?)\s*\((\d[\d.]*)\)\s*$/);
    const nome = pdfSafe((mm ? mm[1] : o.titulo) + (cont ? ' (continuação)' : '')), n = mm ? mm[2] : '';
    doc.setFillColor(...sc.bg); doc.roundedRect(o.x, y, o.w, 6.2, 1.6, 1.6, 'F');
    doc.setFillColor(...sc.cor); doc.circle(o.x + 3, y + 3.1, 1.1, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.4); doc.setTextColor(...INK); doc.text(doc.splitTextToSize(nome, o.w - 24)[0] || '', o.x + 5.6, y + 4.25);
    if (n) { doc.setFontSize(7.4); const nw = doc.getTextWidth(n) + 4.4; doc.setFillColor(...sc.cor); doc.roundedRect(o.x + o.w - nw - 1.4, y + 1.05, nw, 4.1, 2, 2, 'F'); doc.setTextColor(255, 255, 255); doc.text(n, o.x + o.w - 1.4 - nw / 2, y + 3.95, {align: 'center'}); }
    y += 7.2;
    doc.setFillColor(242, 248, 245); doc.roundedRect(o.x, y, o.w, 4.6, 0.8, 0.8, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.2); doc.setTextColor(16, 94, 74);
    let cx = o.x;
    cols.forEach((c, i) => { const t = doc.splitTextToSize(pdfSafe(c.h).toUpperCase(), ws[i] - PAD * 2)[0] || ''; doc.text(t, c.right ? cx + ws[i] - PAD : cx + PAD, y + 3.15, c.right ? {align: 'right'} : undefined); cx += ws[i]; });
    y += 4.9;
  };
  if (y + 16 > bottom) { doc.addPage(); y = o.M; }
  head();
  // recuo do subitem na coluna do lançamento: 3 mm por nível, mais o marcador (• no 1º nível, – nos de baixo)
  const recuo = (row: Row) => (row.sub ? 1.2 + (row.sub - 1) * 3.2 : 0);
  const iNome = cols.findIndex(c => c.bold);
  let pai: Row | null = null;
  rows.forEach((row, ri) => {
    const sub = !!row.sub;
    const lines = row.cells.map((v, i) => {
      const c = cols[i], ehNome = i === iNome;
      doc.setFont('helvetica', (c.bold && !sub) || c.pill ? 'bold' : 'normal'); doc.setFontSize(sub ? FS - 0.4 : FS);
      const texto = pdfSafe(v) || (sub ? '' : '—');
      const l = texto ? doc.splitTextToSize(texto, ws[i] - PAD * 2 - (c.pill ? 2.4 : 0) - (ehNome ? recuo(row) + (sub ? 2.2 : 0) : 0)) : [''];
      const max = ehNome ? MAXL + 3 : MAXL + 1; // o nome quase nunca é cortado; as outras colunas até 4 linhas
      if (l.length > max) { l.length = max; l[max - 1] = String(l[max - 1]).replace(/.{0,2}$/, '') + '…'; }
      return l;
    });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3);
    // subitem de subitem chega com recuo (espaços fixos no começo): vira deslocamento real à direita
    const det: {t: string; ind: number}[] = (row.det || []).flatMap(d => {
      const bruto = String(d).replace(/^↳\s*/, ''), rec = (bruto.match(/^\u00a0+/) || [''])[0].length, ind = Math.min(4, Math.floor(rec / 4)) * 3.2;
      const l = doc.splitTextToSize(pdfSafe(bruto.slice(rec)), detW - ind);
      if (l.length > 2) { l.length = 2; l[1] = String(l[1]).replace(/.{0,2}$/, '') + '…'; }
      return l.map((t: string, k: number) => ({t: k ? '  ' + t : t, ind}));
    }).slice(0, 48);
    const lh = sub ? LH - 0.25 : LH;
    const hl = Math.max(...lines.map(l => l.length)) * lh + (sub ? 1.3 : 1.9), h = hl + (det.length ? det.length * DLH + 0.9 : 0);
    if (!sub) pai = row;
    if (y + h > bottom) {
      doc.addPage(); y = o.M; head(true);
      // subitem que passou para a folha seguinte: repete o lançamento dele numa linha discreta, para não ficar solto
      if (sub && pai && iNome >= 0) {
        doc.setFont('helvetica', 'bolditalic'); doc.setFontSize(FS - 0.4); doc.setTextColor(...MUTED);
        const t = doc.splitTextToSize(pdfSafe(`${pai.cells[0] ? pai.cells[0] + '  ' : ''}${pai.cells[iNome]} (continuação)`), o.w - PAD * 2)[0] || '';
        doc.text(t, o.x + PAD, y + 2.9); y += 4.2;
      }
    }
    // fundo alternado por lançamento (o lançamento e os subitens dele ficam com o mesmo fundo)
    if ((row.g ?? ri) % 2 === 1) { doc.setFillColor(248, 251, 250); doc.rect(o.x, y, o.w, h, 'F'); }
    let cx = o.x;
    lines.forEach((l, i) => {
      const c = cols[i], ty = y + (sub ? 0.65 : 0.95) + 2.15, vz = vazio(row.cells[i]);
      doc.setFontSize(sub ? FS - 0.4 : FS);
      if (i === iNome && sub) {
        const rx = cx + PAD + recuo(row);
        doc.setFillColor(110, 190, 150);
        if (row.sub === 1) doc.circle(rx + 0.5, ty - 0.85, 0.5, 'F'); else doc.rect(rx, ty - 0.95, 1.1, 0.22, 'F');
        doc.setFont('helvetica', 'normal'); doc.setTextColor(45, 60, 75);
        doc.text(l, rx + 2.2, ty, {lineHeightFactor: lh / (FS * 0.3528)});
        cx += ws[i];
        return;
      }
      if (c.pill && row.tom && !vz) {
        const t = TOM[row.tom];
        doc.setFont('helvetica', 'bold');
        const pw = Math.min(ws[i] - PAD, Math.max(...l.map((s: string) => doc.getTextWidth(s))) + 2.4);
        doc.setFillColor(...t.fill); doc.roundedRect(cx + PAD - 0.5, y + (sub ? 0.3 : 0.55), pw, l.length * lh + 0.8, 0.9, 0.9, "F");
        doc.setTextColor(...t.text); doc.text(l, cx + PAD + 0.7, ty);
      } else {
        doc.setFont('helvetica', c.bold && !vz && !sub ? 'bold' : 'normal');
        // coluna de data de conclusão: um subitem que ainda não foi concluído mostra a situação na cor dela
        const tone = c.tone && row.tom && row.tom !== 'done' ? TOM[row.tom].text : c.tone;
        doc.setTextColor(...(vz ? [170, 180, 190] : tone || (c.bold ? INK : [45, 60, 75])) as RGB);
        doc.text(l, c.right ? cx + ws[i] - PAD : cx + PAD, ty, {...(c.right ? {align: 'right'} : {}), lineHeightFactor: lh / ((sub ? FS - 0.4 : FS) * 0.3528)});
      }
      cx += ws[i];
    });
    if (det.length) {
      const dy = y + hl - 0.4;
      doc.setFillColor(110, 190, 150); doc.rect(detX - 0.2, dy, 0.6, det.length * DLH + 0.3, 'F');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3); doc.setTextColor(...MUTED);
      det.forEach((d, k) => doc.text(d.t, detX + 1.4 + d.ind, dy + 1.95 + k * DLH));
    }
    y += h;
    // linha cheia entre lançamentos; entre subitens do mesmo lançamento, só um traço bem claro a partir do título
    const proximo = rows[ri + 1];
    if (proximo && proximo.sub && proximo.g === row.g) { doc.setDrawColor(228, 236, 232); doc.setLineWidth(0.08); doc.line(detX + 1, y, o.x + o.w, y); }
    else { doc.setDrawColor(...LINE); doc.setLineWidth(0.1); doc.line(o.x, y, o.x + o.w, y); }
  });
  doc.setFont('helvetica', 'normal');
  return y;
}
