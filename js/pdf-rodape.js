/*
 * Rodapé institucional de TODOS os PDFs (regra do Ricardo, 01/12/2026):
 * o rodapé mostra quem presta o serviço — Prefeitura Municipal de Sertânia + a secretaria —, com a
 * logomarca pequena, CNPJ, endereço, telefone e site, e a página "x de y" com a data de emissão.
 *
 *   pdfRodape.todas(doc, {y, h, cor, secretaria, texto})   // pinta a faixa do rodapé em todas as páginas
 *   pdfRodape.linha()                                       // texto institucional numa linha (para rodapés especiais)
 *
 * y/h = faixa do rodapé (padrão: últimos 9 mm da página). A faixa é pintada por inteiro, então substitui
 * qualquer rodapé antigo desenhado no mesmo lugar. cor = cor da faixa (cada módulo mantém sua identidade).
 */
(function () {
  if (window.pdfRodape) return;
  const D = {
    orgao: 'PREFEITURA MUNICIPAL DE SERTÂNIA',
    cnpj: '11.358.116/0001-13',
    endereco: 'Praça João Pereira Vale, 20 - Centro - Sertânia/PE',
    telefone: '(87) 3841-1156',
    site: 'sertania.pe.gov.br',
  };
  let logo = null;
  // logomarca carregada uma vez, pronta quando o PDF for gerado
  try {
    fetch('img/logo_sertania.png', {cache: 'force-cache'}).then(r => r.ok ? r.blob() : null).then(b => {
      if (!b) return; const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => { logo = {d: fr.result, w: im.naturalWidth, h: im.naturalHeight}; }; im.src = fr.result; };
      fr.readAsDataURL(b);
    }).catch(() => {});
  } catch (_) {}

  const limpa = s => String(s || '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  function secretariaAtual() {
    try {
      const trilha = (document.querySelector('.nav-trail') || {}).textContent || '';
      const t = trilha.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
      let melhor = '';
      (window.S?.secretarias || []).forEach(s => {
        const n = String(s.name || s.nome || ''); const k = n.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
        if (k && t.includes(k) && k.length > melhor.length) melhor = n;
      });
      return melhor;
    } catch (_) { return ''; }
  }
  const nomeSec = s => { s = limpa(s).toUpperCase(); if (!s) return ''; return /^SECRETARIA/.test(s) || /^(CASA|CENTRO|FUNDO|CONSELHO|COORDENA)/.test(s) ? s : 'SECRETARIA DE ' + s; };
  const linha = () => limpa(['CNPJ ' + D.cnpj, D.endereco, D.telefone, D.site].join('  ·  '));
  const claro = c => (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 > 150;

  function todas(doc, o = {}) {
    if (!doc || doc.__rodapeInstitucional) return; doc.__rodapeInstitucional = true;
    const ps = doc.internal.pageSize, W = ps.getWidth(), H = ps.getHeight();
    const y = o.y != null ? o.y : H - (o.h || 9), h = o.y != null && !o.h ? H - o.y : (o.h || 9), mx = o.mx || 10;
    const cor = o.cor || [8, 51, 68], fundoClaro = claro(cor);
    const tx1 = fundoClaro ? [20, 32, 44] : [255, 255, 255], tx2 = fundoClaro ? [70, 84, 98] : [214, 228, 236];
    const sec = nomeSec(o.secretaria != null ? o.secretaria : secretariaAtual());
    const l1 = limpa([D.orgao, sec, o.texto ? limpa(o.texto).toUpperCase() : ''].filter(Boolean).join('  ·  '));
    const l2 = linha();
    const emit = 'Emitido em ' + new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
    const pages = doc.internal.getNumberOfPages(), atual = doc.internal.getCurrentPageInfo ? doc.internal.getCurrentPageInfo().pageNumber : pages;
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setFillColor(...cor); doc.rect(0, y, W, h, 'F');
      doc.setFillColor(...(o.destaque || (fundoClaro ? [21, 132, 91] : [110, 192, 46]))); doc.rect(0, y, W, .7, 'F');
      let x = mx;
      const meio = y + h / 2 + .35;
      if (logo) {
        const lh = Math.min(h - 3, 7.5), lw = lh * logo.w / logo.h;
        doc.setFillColor(255, 255, 255); doc.roundedRect(mx - .8, meio - lh / 2 - .8, lw + 1.6, lh + 1.6, 1, 1, 'F');
        try { doc.addImage(logo.d, 'PNG', mx, meio - lh / 2, lw, lh, 'rodape-sertania', 'FAST'); } catch (_) {}
        x = mx + lw + 3.5;
      }
      const dir = 44, larg = W - mx - dir - x - 2;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(h >= 11 ? 7.4 : 6.6); doc.setTextColor(...tx1);
      doc.text(doc.splitTextToSize(l1, larg)[0], x, meio - 1.1);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(h >= 11 ? 6.4 : 5.6); doc.setTextColor(...tx2);
      doc.text(doc.splitTextToSize(l2, larg)[0], x, meio + 2.1);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(h >= 11 ? 7.4 : 6.6); doc.setTextColor(...tx1);
      doc.text(`Página ${p} de ${pages}`, W - mx, meio - 1.1, {align: 'right'});
      doc.setFont('helvetica', 'normal'); doc.setFontSize(h >= 11 ? 6 : 5.4); doc.setTextColor(...tx2);
      doc.text(emit, W - mx, meio + 2.1, {align: 'right'});
    }
    doc.setPage(atual);
  }
  // usarLogo: quem gera o PDF fora do navegador (o bot do Telegram) entrega a mesma logomarca já carregada.
  const usarLogo = l => { if (l && l.d && l.w && l.h) logo = l; };
  window.pdfRodape = {todas, linha, dados: D, secretariaAtual, nomeSec, usarLogo};
})();
