/* Visualizador de PDF.
 * Ricardo (14/12/2026): o PDF abre em OUTRA ABA (pdf.html?id=…). O arquivo fica guardado neste
 * aparelho (js/pdf-guardado.js), então se o navegador reabrir a aba depois o PDF continua lá
 * (nada de aba "blob:" em branco). As páginas são desenhadas com pdf.js porque o Chrome/Brave
 * do Android não mostram PDF sozinhos.
 * Uso: window.verPdf(blob, 'nome.pdf')  →  abre em outra aba (ou por cima da tela, se o navegador
 *      bloquear a aba nova);  const aba = window.preAbrirPdf() antes de um await, e depois
 *      window.verPdf(blob, nome, aba), quando o PDF ainda vai ser baixado.
 */
(function () {
  'use strict';
  const W = window, D = document;
  const BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  let carregando = null, atual = null, ov = null;

  function lib() {
    if (W.pdfjsLib) return Promise.resolve(W.pdfjsLib);
    if (!carregando) carregando = new Promise((ok, erro) => {
      const s = D.createElement('script');
      s.src = BASE + 'pdf.min.js';
      s.async = true;
      s.onload = () => {
        if (!W.pdfjsLib) { carregando = null; return erro(new Error('pdfjs')); }
        W.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
        ok(W.pdfjsLib);
      };
      s.onerror = () => { carregando = null; erro(new Error('pdfjs')); };
      D.head.appendChild(s);
    });
    return carregando;
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const toque = () => W.matchMedia?.('(pointer:coarse)').matches;

  function estilo() {
    if (D.getElementById('pdfv-css')) return;
    const st = D.createElement('style');
    st.id = 'pdfv-css';
    // Contraste: barra escura com texto branco; área do papel clara com texto escuro.
    st.textContent = `
.pdfv{position:fixed;inset:0;z-index:9600;display:flex;flex-direction:column;background:#e9eef2;height:100dvh;height:var(--pdfv-h,100dvh)}
.pdfv[hidden]{display:none!important}
.pdfv-bar{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:#0c2f45;color:#ffffff;box-shadow:0 2px 12px rgba(6,28,43,.28)}
.pdfv-ic{flex:0 0 auto;display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:#e0f2ef;color:#0c4a43;font:900 11px/1 system-ui,sans-serif}
.pdfv-tit{flex:1 1 auto;min-width:0}
.pdfv-tit b{display:block;font-size:15px;line-height:1.2;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pdfv-tit small{display:block;font-size:12px;color:#cfe8f5}
.pdfv-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:44px;min-height:44px;padding:0 12px;border-radius:12px;border:1.5px solid rgba(255,255,255,.55);background:transparent;color:#ffffff;font:800 14px/1 system-ui,sans-serif;text-decoration:none;cursor:pointer}
.pdfv-b:hover,.pdfv-b:focus-visible{background:rgba(255,255,255,.14);outline:none}
.pdfv-b.main{background:#ffffff;border-color:#ffffff;color:#0c2f45}
.pdfv-b.main:hover,.pdfv-b.main:focus-visible{background:#e6f4fb}
.pdfv-pages{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:14px 10px calc(18px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:12px}
.pdfv-pages canvas{display:block;max-width:none;background:#ffffff;border-radius:6px;box-shadow:0 4px 18px rgba(12,47,69,.18)}
.pdfv-pages iframe{flex:1 1 auto;width:100%;min-height:70vh;border:0;border-radius:8px;background:#ffffff}
.pdfv-msg{margin:auto;max-width:420px;padding:20px;border-radius:16px;background:#ffffff;color:#0c2f45;text-align:center;font:600 15px/1.45 system-ui,sans-serif;box-shadow:0 4px 18px rgba(12,47,69,.12)}
.pdfv-msg .pdfv-b{margin-top:12px;border-color:#0c2f45;color:#0c2f45}
.pdfv-load{width:34px;height:34px;margin:0 auto 10px;border-radius:50%;border:4px solid #cfe1ea;border-top-color:#0b5f94;animation:pdfv-g .9s linear infinite}
.pdfv-zoom{display:inline-flex;gap:4px}
@keyframes pdfv-g{to{transform:rotate(360deg)}}
@media (max-width:560px){.pdfv-b span{display:none}.pdfv-b{padding:0 10px}.pdfv-zoom{display:none}}
@media (prefers-reduced-motion:reduce){.pdfv-load{animation:none}}
@media print{.pdfv{display:none!important}}`;
    D.head.appendChild(st);
  }

  function altura() {
    if (!ov) return;
    const vv = W.visualViewport;
    ov.style.setProperty('--pdfv-h', (vv ? vv.height : W.innerHeight) + 'px');
  }

  function montar() {
    if (ov) return;
    estilo();
    ov = D.createElement('div');
    ov.className = 'pdfv';
    ov.hidden = true;
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Ver PDF');
    D.body.appendChild(ov);
    ov.addEventListener('click', ev => {
      const b = ev.target.closest('[data-pdfv]');
      if (!b) return;
      const a = b.dataset.pdfv;
      if (a === 'fechar') fechar();
      else if (a === 'share') compartilhar();
      else if (a === 'mais' || a === 'menos') zoom(a === 'mais' ? 1.25 : 0.8);
    });
    ov.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !atual?.pagina) { ev.preventDefault(); ev.stopPropagation(); fechar(); } });
    W.visualViewport?.addEventListener('resize', altura);
    W.addEventListener('resize', altura);
  }

  function podeCompartilhar(cap) {
    try { return !!(navigator.canShare && navigator.canShare({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})]})); } catch (_) { return false; }
  }
  function compartilhar() {
    if (!atual || !navigator.share) return;
    navigator.share({files: [new File([atual.blob], atual.name, {type: 'application/pdf'})], title: atual.name}).catch(() => {});
  }

  async function desenhar() {
    const box = ov.querySelector('.pdfv-pages');
    const meu = atual;
    box.innerHTML = '<div class="pdfv-msg"><div class="pdfv-load" aria-hidden="true"></div>Abrindo o PDF…</div>';
    try {
      const pdfjs = await lib();
      if (meu !== atual) return;
      if (!meu.doc) meu.doc = await pdfjs.getDocument({data: new Uint8Array(await meu.blob.arrayBuffer())}).promise;
      if (meu !== atual) return;
      const larg = Math.max(260, Math.min(box.clientWidth - 20, 980)) * meu.zoom;
      const dpr = Math.min(W.devicePixelRatio || 1, 2);
      const frag = D.createDocumentFragment();
      for (let n = 1; n <= meu.doc.numPages; n++) {
        const pg = await meu.doc.getPage(n);
        if (meu !== atual) return;
        const v1 = pg.getViewport({scale: 1}), esc_ = larg / v1.width, vp = pg.getViewport({scale: esc_ * dpr});
        const c = D.createElement('canvas');
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        c.style.width = Math.floor(vp.width / dpr) + 'px'; c.style.height = Math.floor(vp.height / dpr) + 'px';
        c.setAttribute('aria-label', `Página ${n} de ${meu.doc.numPages}`);
        await pg.render({canvasContext: c.getContext('2d'), viewport: vp}).promise;
        frag.appendChild(c);
        if (n === 1) { box.innerHTML = ''; }
        box.appendChild(frag);
      }
      ov.querySelector('.pdfv-tit small').textContent = `${meu.doc.numPages} página${meu.doc.numPages > 1 ? 's' : ''} · ${meu.kb} KB`;
    } catch (e) {
      if (meu !== atual) return;
      console.warn('pdf-viewer', e);
      if (!toque()) { box.innerHTML = `<iframe title="${esc(meu.name)}" src="${meu.url}"></iframe>`; return; }
      box.innerHTML = `<div class="pdfv-msg">Não consegui mostrar o PDF aqui agora.<br>Toque em <b>Baixar</b> para guardar no celular.<br><a class="pdfv-b" href="${meu.url}" download="${esc(meu.name)}">⬇️ Baixar o PDF</a></div>`;
    }
  }

  function zoom(f) {
    if (!atual) return;
    atual.zoom = Math.max(0.6, Math.min(3, atual.zoom * f));
    desenhar();
  }

  /** Abre já a aba do PDF (precisa ser dentro do toque, senão o navegador bloqueia). */
  function preAbrir() {
    if (W.pdfGuardado == null || W.PDF_PAGINA) return null;
    const id = W.pdfGuardado.novoId();
    let w = null;
    try { w = W.open('pdf.html?id=' + encodeURIComponent(id), '_blank'); } catch (_) { w = null; }
    if (!w) return null;
    try { w.opener = null; } catch (_) {}
    return {id, w};
  }
  function cancelarAba(aba) { try { aba?.w?.close(); } catch (_) {} }
  function abrirAba(blob, nome, aba) {
    aba = aba?.w ? aba : preAbrir();
    if (!aba) return false;
    W.pdfGuardado.guardar(aba.id, blob, nome).catch(e => console.warn('pdf-guardado', e));
    // Também manda por mensagem: serve quando o aparelho não deixa guardar (aba anônima, por exemplo).
    let n = 0;
    const t = setInterval(() => {
      if (++n > 25 || aba.w.closed) return clearInterval(t);
      try { aba.w.postMessage({pdfId: aba.id, blob, nome}, location.origin); } catch (_) { clearInterval(t); }
    }, 400);
    return true;
  }

  function ver(blob, name, opt) {
    if (!blob) { if (opt?.w) cancelarAba(opt); return; }
    const pagina = !!(opt?.pagina || W.PDF_PAGINA);
    if (!pagina && abrirAba(blob, String(name || 'relatorio.pdf'), opt)) return;
    montar();
    if (atual) URL.revokeObjectURL(atual.url);
    const nome = String(name || 'relatorio.pdf');
    atual = {blob, name: nome, url: URL.createObjectURL(blob), zoom: 1, kb: Math.max(1, Math.round(blob.size / 1024)), foco: D.activeElement, pagina};
    const share = podeCompartilhar(atual) ? '<button type="button" class="pdfv-b" data-pdfv="share" aria-label="Compartilhar o PDF">📤 <span>Compartilhar</span></button>' : '';
    ov.innerHTML = `<div class="pdfv-bar">
        <span class="pdfv-ic" aria-hidden="true">PDF</span>
        <div class="pdfv-tit"><b>${esc(nome)}</b><small>${atual.kb} KB</small></div>
        <span class="pdfv-zoom"><button type="button" class="pdfv-b" data-pdfv="menos" aria-label="Diminuir">−</button><button type="button" class="pdfv-b" data-pdfv="mais" aria-label="Aumentar">+</button></span>
        <a class="pdfv-b" href="${atual.url}" download="${esc(nome)}" aria-label="Baixar o PDF">⬇️ <span>Baixar</span></a>
        ${share}
        ${pagina ? '<a class="pdfv-b main" href="./" data-pdfv="site" aria-label="Voltar ao site">↩ <span>Site</span></a>' : '<button type="button" class="pdfv-b main" data-pdfv="fechar" aria-label="Fechar o PDF">✕ <span>Fechar</span></button>'}
      </div>
      <div class="pdfv-pages"></div>`;
    ov.hidden = false;
    D.body.classList.add('pdfv-open');
    altura();
    setTimeout(() => ov.querySelector('[data-pdfv="fechar"],[data-pdfv="site"]')?.focus({preventScroll: true}), 40);
    desenhar();
  }

  function fechar() {
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    D.body.classList.remove('pdfv-open');
    const a = atual;
    atual = null;
    ov.innerHTML = '';
    if (a) {
      try { a.doc?.destroy?.(); } catch (_) {}
      setTimeout(() => URL.revokeObjectURL(a.url), 1000);
      if (a.foco?.isConnected) a.foco.focus?.({preventScroll: true});
    }
  }

  W.verPdf = ver;
  W.preAbrirPdf = preAbrir;
  W.cancelarAbaPdf = cancelarAba;
  W.fecharPdf = fechar;
  W.pdfViewerAberto = () => !!(ov && !ov.hidden);
})();
