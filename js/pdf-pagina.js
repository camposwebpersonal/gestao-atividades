/* pdf.html: a aba onde o PDF pedido no site aparece.
 * O site guarda o PDF neste aparelho (js/pdf-guardado.js) e abre pdf.html?id=…
 * Se o navegador reabrir esta aba mais tarde, o PDF é lido de novo do aparelho e continua visível.
 */
(function () {
  'use strict';
  const W = window, D = document;
  const id = new URLSearchParams(location.search).get('id') || '';
  const caixa = D.getElementById('pdfp');
  let pronto = false;

  function mostrar(blob, nome) {
    if (pronto || !blob) return;
    pronto = true;
    D.title = `${nome} · PDF`;
    W.verPdf(blob, nome, {pagina: true});
  }
  function faltou() {
    if (pronto) return;
    caixa.innerHTML = `<div class="pdfp-msg"><h1>Este PDF não está mais neste aparelho</h1>
      <p>O site guarda os PDFs mais recentes por 30 dias. Peça de novo ao Pepe que ele gera na hora.</p>
      <a class="pdfp-b" href="./" data-volta>‹ Voltar ao site</a></div>`;
    caixa.querySelector('[data-volta]')?.addEventListener('click', e => { if (W.voltarDoPdf) { e.preventDefault(); W.voltarDoPdf(); } });
  }

  // Quem abriu esta aba também manda o PDF por mensagem (caso o aparelho não consiga guardar).
  W.addEventListener('message', ev => {
    if (ev.origin !== location.origin) return;
    const d = ev.data || {};
    if (d.pdfId === id && d.blob) mostrar(d.blob, d.nome || 'relatorio.pdf');
  });

  async function procurar() {
    if (!id || !W.pdfGuardado) return faltou();
    const fim = Date.now() + 20000;  // o site pode estar terminando de guardar
    while (!pronto && Date.now() < fim) {
      try {
        const r = await W.pdfGuardado.ler(id);
        if (r?.blob) return mostrar(r.blob, r.nome);
      } catch (_) { /* sem IndexedDB: espera a mensagem */ }
      await new Promise(ok => setTimeout(ok, 400));
    }
    faltou();
  }
  procurar();
})();
