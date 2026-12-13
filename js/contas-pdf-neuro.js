// PDFs do Controle de Contas com NEUROARQUITETURA e o timbre da Prefeitura (melhor dos dois mundos, 13/12/2026) (regra permanente do usuário, 23/11/2026 — docs/NEURO-UX.md).
// Peças comuns aos três PDFs (geral, por secretaria e cadastro dos locais):
//  • cabeçalho compacto e claro (faixa suave + barra verde + brasão), nunca ocupa meia página;
//  • "situação em uma frase" num quadro calmo (azul/verde; âmbar = atenção; vermelho só com atraso real);
//  • fichas de resumo cujo VALOR NUNCA SAI DA FICHA (a letra diminui até caber);
//  • barra de progresso do pago; rodapé com página X de Y. Datas sempre dd/mm/aaaa.
(function () {
  const C = {
    ink: [11, 37, 64], text: [33, 52, 63], muted: [71, 85, 105], line: [218, 228, 224],
    soft: [247, 250, 248], teal: [14, 116, 144], green: [4, 120, 87], amber: [146, 64, 14], red: [159, 18, 57],
    head: [16, 94, 74], band: [12, 61, 49],
  };
  const tone = t => ({paid: C.green, pend: C.amber, late: C.red, total: C.teal, zero: C.muted}[t] || C.ink);
  const bg = t => ({paid: [236, 253, 245], pend: [255, 251, 235], late: [255, 241, 242], total: [240, 249, 255], zero: [248, 250, 252]}[t] || [248, 250, 252]);
  // percentual honesto: só mostra 100% quando está realmente tudo pago
  const pctFmt = p => { p = Number(p) || 0; const r = p >= 100 ? 100 : Math.min(99.9, Math.round(p * 10) / 10); return r.toLocaleString('pt-BR', {maximumFractionDigits: 1}) + '%'; };
  const hoje = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  // escreve um texto encolhendo a letra até caber na largura (nunca vaza)
  function fitText(doc, text, x, y, maxW, size, min = 5.5, opts) {
    let s = size; doc.setFontSize(s);
    while (s > min && doc.getTextWidth(String(text)) > maxW) { s -= 0.25; doc.setFontSize(s); }
    doc.text(String(text), x, y, opts); return s;
  }
  // Melhor dos dois mundos (Ricardo, 13/12/2026): faixa clara do timbre da Prefeitura no topo de toda folha
  // (igual ao PDF da aba Procurar contas, ao Relatório de demandas e ao bot do Telegram) e o título enxuto logo abaixo.
  // Mantém o mesmo espaço de antes (devolve y ≤ 22), então as tabelas que repetem o cabeçalho continuam no lugar.
  function header(doc, {W, title, sub, logo, tipo}) {
    const band = 9, mx = 10, safe = t => (window.pdfSafe || (x => String(x ?? '')))(t);
    const t = String(title || '');
    const kind = tipo || (/CADASTRO DOS LOCAIS/i.test(t) ? 'CADASTRO DOS LOCAIS' : /CONTA|VENCIMENT/i.test(t) ? 'RELATÓRIO DE CONTAS' : 'RELATÓRIO');
    doc.setFillColor(247, 251, 249); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(34, 150, 90); doc.rect(0, band - 0.6, W / 2, 0.6, 'F'); doc.setFillColor(16, 140, 150); doc.rect(W / 2, band - 0.6, W / 2, 0.6, 'F');
    let lx = mx;
    if (logo?.d) { const h = 6.4, w = logo.w && logo.h ? h * logo.w / logo.h : 4.9; try { doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'ccn-logo', 'FAST'); lx += w + 2.5; } catch (_) { /* sem logo */ } }
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.ink); fitText(doc, 'PREFEITURA MUNICIPAL DE SERTÂNIA  ·  ' + kind, lx, 5.6, W - lx - 52, 7.4, 5.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(84, 100, 116); doc.text('Emitido em ' + hoje(), W - mx, 5.6, {align: 'right'});
    // o órgão e a data já estão na faixa: o subtítulo fica só com o que é deste relatório
    const s2 = String(sub || '').replace(/^\s*Prefeitura Municipal de Sertânia\s*·\s*/i, '').replace(/\s*·\s*Emitido em [^·]*$/i, '');
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.ink); fitText(doc, safe(t), mx, 14.6, W - mx * 2, 11, 7.5);
    if (s2) { doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted); fitText(doc, safe(s2), mx, 18.7, W - mx * 2, 7.2, 5.2); }
    return 21.5;
  }
  // ícone de humor desenhado (a fonte do PDF não tem emoji): ✓ em dia · relógio · ! atraso · i aviso
  function icone(doc, cx, cy, r, mood, cor) {
    doc.setFillColor(...cor); doc.circle(cx, cy, r, 'F');
    doc.setDrawColor(255, 255, 255); doc.setLineWidth(r * 0.28);
    try { doc.setLineCap('round'); } catch (_) { /* sem lineCap */ }
    if (mood === 'done') { doc.line(cx - r * .45, cy + r * .02, cx - r * .1, cy + r * .38); doc.line(cx - r * .1, cy + r * .38, cx + r * .5, cy - r * .35); }
    else if (mood === 'focus') { doc.line(cx, cy, cx, cy - r * .52); doc.line(cx, cy, cx + r * .4, cy + r * .22); }
    else if (mood === 'alert') { doc.line(cx, cy - r * .5, cx, cy + r * .12); doc.setFillColor(255, 255, 255); doc.circle(cx, cy + r * .48, r * .12, 'F'); }
    else { doc.setFillColor(255, 255, 255); doc.circle(cx, cy - r * .48, r * .12, 'F'); doc.line(cx, cy - r * .12, cx, cy + r * .5); }
    try { doc.setLineCap('butt'); } catch (_) { /* idem */ }
  }
  // quadro "situação em uma frase": mood = done | focus | alert | calm
  function situation(doc, {x, y, w, mood, titulo, frase}) {
    if (window.drawSituacao) return window.drawSituacao(doc, x, y, w, titulo || '', mood || 'calm', {sub: frase || ''}) + 0.6;
    const cor = {done: C.green, focus: C.amber, alert: C.red, calm: C.teal}[mood] || C.teal;
    const fundo = {done: [236, 253, 245], focus: [255, 251, 235], alert: [255, 241, 242], calm: [240, 249, 255]}[mood] || [240, 249, 255];
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2);
    const lines = doc.splitTextToSize(frase || '', w - 15);
    const h = 9 + lines.length * 3.6;
    doc.setFillColor(...fundo); doc.roundedRect(x, y, w, h, 1.8, 1.8, 'F');
    icone(doc, x + 5, y + h / 2, 2.5, mood, cor);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...cor); fitText(doc, titulo, x + 10, y + 5.2, w - 15, 10.5, 7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor(...C.text); doc.text(lines, x + 10, y + 9.4);
    return y + h + 3;
  }
  // fichas de resumo: [{label, value, sub, tone}] — o valor encolhe até caber
  function kpis(doc, {x, y, w, cards, gap = 3}) {
    const cw = (w - gap * (cards.length - 1)) / cards.length, h = 11.5;
    cards.forEach((k, i) => {
      const cx = x + i * (cw + gap);
      doc.setFillColor(...bg(k.tone)); doc.setDrawColor(...C.line); doc.setLineWidth(.2); doc.roundedRect(cx, y, cw, h, 1.6, 1.6, 'FD');
      doc.setFillColor(...tone(k.tone)); doc.rect(cx, y + 1.2, 1.1, h - 2.4, 'F');
      doc.setFont('helvetica', 'bold'); doc.setTextColor(...C.muted); fitText(doc, String(k.label).toUpperCase(), cx + 3.2, y + 3.6, cw - 5, 6, 4.6);
      doc.setTextColor(...tone(k.tone)); fitText(doc, k.value, cx + 3.2, y + 7.6, cw - 5, 9.8, 6);
      if (k.sub) { doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted); fitText(doc, k.sub, cx + 3.2, y + 10.3, cw - 5, 6, 4.6); }
    });
    return y + h + 3;
  }
  function progress(doc, {x, y, w, pct, label}) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    doc.setFillColor(226, 232, 240); doc.roundedRect(x, y, w, 2.6, 1.3, 1.3, 'F');
    if (p > 0) { doc.setFillColor(16, 185, 129); doc.roundedRect(x, y, Math.max(2.6, w * p / 100), 2.6, 1.3, 1.3, 'F'); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...C.green);
    doc.text(label || `${pctFmt(p)} do valor já pago`, x + w, y + 6, {align: 'right'});
    return y + 9;
  }
  function footer(doc, {W, H, text}) {
    if (window.pdfRodape) return window.pdfRodape.todas(doc, {h: 8, cor: C.band, texto: /CADASTRO DOS LOCAIS/.test(text || '') ? 'Cadastro dos locais' : 'Controle de contas'});
    const pages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p); doc.setFillColor(...C.band); doc.rect(0, H - 8, W, 8, 'F');
      doc.setTextColor(225, 242, 234); doc.setFontSize(6.8); doc.setFont('helvetica', 'bold');
      doc.text(text || 'PREFEITURA MUNICIPAL DE SERTÂNIA - GESTÃO DE ATIVIDADES · CONTROLE DE CONTAS', 10, H - 3.2);
      doc.text(`Página ${p} de ${pages}`, W - 10, H - 3.2, {align: 'right'});
    }
  }
  // situação em frase para totais de contas (mesma linguagem da tela)
  function mood({total, pago, qtd, qtdPago, vencidas = 0, totVencido = 0}, money) {
    const pend = total - pago, pct = total ? pago / total * 100 : 0, pctTxt = pctFmt(pct);
    if (!qtd) return {mood: 'calm', titulo: 'Nenhuma conta para estes filtros', frase: 'Ajuste os filtros na tela e gere o PDF novamente.'};
    if (vencidas) return {mood: 'alert', titulo: `${vencidas} conta(s) vencida(s) · ${money(totVencido)} em atraso`, frase: `Total de ${money(total)} em ${qtd} conta(s). Já foram pagos ${money(pago)} (${pctTxt}); faltam ${money(pend)}.`};
    if (pend > 0.004) return {mood: 'focus', titulo: `Faltam ${qtd - qtdPago} conta(s) para fechar 100% · ${money(pend)}`, frase: `Total de ${money(total)} em ${qtd} conta(s). Já foram pagos ${money(pago)} (${pctTxt}). Nenhuma conta em atraso.`};
    return {mood: 'done', titulo: 'Tudo em dia: todas as contas estão pagas', frase: `${qtd} conta(s) quitadas, somando ${money(total)}.`};
  }
  // estilos de tabela suaves (cabeçalho verde-claro com letra verde-escura, zebra clarinha, linhas finas)
  const table = {
    theme: 'grid',
    headStyles: {fillColor: [242, 248, 245], textColor: C.head, fontStyle: 'bold', fontSize: 6.6},
    styles: {fontSize: 7.2, cellPadding: 1.15, textColor: [45, 60, 75], lineColor: [222, 232, 228], lineWidth: .1, overflow: 'linebreak', valign: 'middle', font: 'helvetica'},
    alternateRowStyles: {fillColor: [248, 251, 250]},
  };
  window.ccnPdf = {C, pctFmt, fitText, header, situation, kpis, progress, footer, mood, table, hoje};
})();
