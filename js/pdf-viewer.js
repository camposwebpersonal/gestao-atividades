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
.pdfv-bar{display:flex;flex-direction:column;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 10px 10px;background:#0c2f45;color:#ffffff;box-shadow:0 2px 12px rgba(6,28,43,.28)}
.pdfv-topo{display:flex;align-items:center;gap:10px;min-width:0}
.pdfv-acoes{display:flex;gap:8px}
.pdfv-acoes>*{flex:1 1 0}
.pdfv-ic{flex:0 0 auto;display:grid;place-items:center;width:38px;height:38px;border-radius:11px;background:#e0f2ef;color:#0c4a43;font:900 11px/1 system-ui,sans-serif}
.pdfv-tit{flex:1 1 auto;min-width:0}
.pdfv-tit b{display:block;font-size:15px;line-height:1.2;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pdfv-tit small{display:block;font-size:12px;color:#cfe8f5}
.pdfv-b{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:44px;min-height:48px;padding:0 14px;border-radius:14px;border:2px solid transparent;background:#ffffff;color:#0c2f45;font:800 16px/1 system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
.pdfv-b svg{flex:0 0 auto;width:22px;height:22px}
.pdfv-b:focus-visible{outline:3px solid #ffd54a;outline-offset:2px}
.pdfv-b.volta{flex:0 0 auto;min-height:44px;padding:0 12px;font-size:15px;background:#ffffff;color:#0c2f45}
.pdfv-b.volta:hover{background:#e6f4fb}
.pdfv-b.baixar{background:#178246;color:#ffffff;box-shadow:0 3px 10px rgba(0,0,0,.25)}
.pdfv-b.baixar:hover{background:#11683a}
.pdfv-b.share{background:#ffc93c;color:#2b1d00;box-shadow:0 3px 10px rgba(0,0,0,.25)}
.pdfv-b.share:hover{background:#ffbb14}
.pdfv-pages{position:relative;flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:14px 10px calc(84px + env(safe-area-inset-bottom));touch-action:pan-x pan-y;display:flex;flex-direction:column}
.pdfv-folhas{display:flex;flex-direction:column;align-items:center;gap:12px;width:max-content;min-width:100%;margin:0 auto;transform-origin:0 0}
.pdfv-pages canvas{display:block;max-width:none;background:#ffffff;border-radius:6px;box-shadow:0 4px 18px rgba(12,47,69,.18)}
.pdfv-lupa{position:absolute;right:max(12px,env(safe-area-inset-right));bottom:calc(14px + env(safe-area-inset-bottom));z-index:2;display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px;background:#0c2f45;box-shadow:0 6px 20px rgba(6,28,43,.35)}
.pdfv-lupa button{min-width:48px;min-height:48px;border:0;border-radius:999px;background:transparent;color:#ffffff;font:900 22px/1 system-ui,sans-serif;cursor:pointer}
.pdfv-lupa button.pct{min-width:64px;font-size:14px}
.pdfv-lupa button:hover,.pdfv-lupa button:focus-visible{background:rgba(255,255,255,.16);outline:none}
.pdfv-dica{position:absolute;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2;max-width:86%;padding:8px 14px;border-radius:999px;background:#0c2f45;color:#ffffff;font:700 13px/1.3 system-ui,sans-serif;text-align:center;box-shadow:0 4px 14px rgba(6,28,43,.3);transition:opacity .4s}
.pdfv-sair{position:fixed;inset:0;z-index:5;display:grid;place-items:center;padding:20px;background:rgba(6,28,43,.55)}
.pdfv-sair>div{max-width:400px;padding:22px 20px;border-radius:18px;background:#ffffff;color:#0c2f45;text-align:center;font:600 16px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(6,28,43,.35)}
.pdfv-sair h2{margin:0 0 8px;font-size:19px;color:#0c2f45}
.pdfv-sair p{margin:0 0 14px;color:#33505f}
.pdfv-sair .pdfv-b{width:100%;margin-top:8px;border-color:#0c2f45}
.pdfv-sair .pdfv-b.forte{background:#0c2f45;color:#ffffff}
.pdfv-dica.some{opacity:0;pointer-events:none}
.pdfv-pages iframe{flex:1 1 auto;width:100%;min-height:70vh;border:0;border-radius:8px;background:#ffffff}
.pdfv-msg{margin:auto;max-width:420px;padding:20px;border-radius:16px;background:#ffffff;color:#0c2f45;text-align:center;font:600 15px/1.45 system-ui,sans-serif;box-shadow:0 4px 18px rgba(12,47,69,.12)}
.pdfv-msg .pdfv-b{margin-top:12px;border-color:#0c2f45;color:#0c2f45}
.pdfv-load{width:34px;height:34px;margin:0 auto 10px;border-radius:50%;border:4px solid #cfe1ea;border-top-color:#0b5f94;animation:pdfv-g .9s linear infinite}
.pdfv-zoom{display:inline-flex;gap:4px}
@keyframes pdfv-g{to{transform:rotate(360deg)}}
@media (max-width:360px){.pdfv-b{font-size:14px;padding:0 10px;gap:6px}.pdfv-b svg{width:20px;height:20px}}
.pdfv-zoom{display:none}
@media (prefers-reduced-motion:reduce){.pdfv-load{animation:none}.pdfv-dica{transition:none}}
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
      else if (a === 'site') { ev.preventDefault(); voltarAoSite(); }
      else if (a === 'share') compartilhar();
      else if (a === 'mais' || a === 'menos') zoom(a === 'mais' ? 1.25 : 0.8);
      else if (a === 'ajustar') zoomPara(1);
    });
    ov.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !atual?.pagina) { ev.preventDefault(); ev.stopPropagation(); fechar(); } });
    W.visualViewport?.addEventListener('resize', altura);
    W.addEventListener('resize', altura);
  }

  // Voltar (14/12/2026): a aba do PDF foi aberta pelo site, então Voltar FECHA esta aba
  // e a pessoa cai de volta na aba do site, onde estava. Nunca abre o site de novo aqui.
  // Se o navegador não deixar fechar (aba restaurada, por exemplo), explica como fechar.
  function voltarAoSite() {
    estilo();
    try { W.close(); } catch (_) {}
    setTimeout(() => {
      if (W.closed) return;
      const box = D.createElement('div');
      box.className = 'pdfv-sair';
      box.innerHTML = `<div role="alertdialog" aria-labelledby="pdfv-sair-t">
        <h2 id="pdfv-sair-t">Feche esta aba para voltar</h2>
        <p>O navegador não deixou eu fechar esta aba sozinho. O site continua aberto na outra aba: toque no botão de abas do navegador e feche esta aqui.</p>
        <button type="button" class="pdfv-b forte" data-sair="ok">Entendi</button>
        <button type="button" class="pdfv-b" data-sair="site">Abrir o site nesta aba</button></div>`;
      box.addEventListener('click', e => {
        const k = e.target.closest('[data-sair]')?.dataset.sair;
        if (k === 'ok' || e.target === box) box.remove();
        else if (k === 'site') location.href = './';
      });
      (ov || D.body).appendChild(box);
      box.querySelector('[data-sair="ok"]').focus({preventScroll: true});
    }, 350);
  }
  W.voltarDoPdf = voltarAoSite;

  function podeCompartilhar(cap) {
    try { return !!(navigator.canShare && navigator.canShare({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})]})); } catch (_) { return false; }
  }
  function compartilhar() {
    if (!atual || !navigator.share) return;
    navigator.share({files: [new File([atual.blob], atual.name, {type: 'application/pdf'})], title: atual.name}).catch(() => {});
  }

  // Ricardo (14/12/2026): o PDF precisa de zoom de verdade no celular. Pinça com dois dedos, dois toques
  // para aproximar onde tocou, e os botões − 100% + sempre à mostra. Depois do zoom a página é redesenhada
  // nítida (não fica borrada) e o ponto que estava sob os dedos continua no mesmo lugar.
  const ZMIN = 0.5, ZMAX = 5, MAXPX = 14e6;
  const larguraBase = box => Math.max(260, Math.min(box.clientWidth - 20, 980));
  function tamanhos(meu) {
    const base = larguraBase(ov.querySelector('.pdfv-pages')) * meu.zoom;
    for (const p of meu.pags) { const w = Math.floor(base), h = Math.floor(base * p.v1.height / p.v1.width); p.c.style.width = w + 'px'; p.c.style.height = h + 'px'; }
    const pct = ov.querySelector('.pdfv-lupa .pct');
    if (pct) { pct.textContent = Math.round(meu.zoom * 100) + '%'; pct.setAttribute('aria-label', `Zoom em ${Math.round(meu.zoom * 100)}%. Toque para ajustar à tela`); }
  }
  async function nitidez(meu) {
    const vez = ++meu.vez;
    const dpr = Math.min(W.devicePixelRatio || 1, 3);
    for (const p of meu.pags) {
      if (meu !== atual || vez !== meu.vez) return;
      const cssW = parseFloat(p.c.style.width) || 1;
      let esc_ = cssW * dpr / p.v1.width;
      const px = p.v1.width * p.v1.height * esc_ * esc_;
      if (px > MAXPX) esc_ *= Math.sqrt(MAXPX / px);
      const vp = p.pg.getViewport({scale: esc_});
      const tmp = D.createElement('canvas');
      tmp.width = Math.floor(vp.width); tmp.height = Math.floor(vp.height);
      try { await p.pg.render({canvasContext: tmp.getContext('2d'), viewport: vp}).promise; } catch (_) { return; }
      if (meu !== atual || vez !== meu.vez) return;
      p.c.width = tmp.width; p.c.height = tmp.height;
      p.c.getContext('2d').drawImage(tmp, 0, 0);
    }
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
      meu.pags = []; meu.vez = 0;
      const folhas = D.createElement('div');
      folhas.className = 'pdfv-folhas';
      for (let n = 1; n <= meu.doc.numPages; n++) {
        const pg = await meu.doc.getPage(n);
        if (meu !== atual) return;
        const c = D.createElement('canvas');
        c.setAttribute('role', 'img');
        c.setAttribute('aria-label', `Página ${n} de ${meu.doc.numPages}`);
        c.dataset.pag = n;
        meu.pags.push({pg, c, v1: pg.getViewport({scale: 1})});
        folhas.appendChild(c);
      }
      box.innerHTML = '';
      box.appendChild(folhas);
      tamanhos(meu);
      const n = meu.doc.numPages, info = ov.querySelector('.pdfv-tit small');
      const resumo = pag => `${pag ? `Página ${pag} de ${n}` : `${n} página${n > 1 ? 's' : ''}`} · ${meu.kb} KB`;
      info.textContent = resumo(n > 1 ? 1 : 0);
      if (n > 1 && 'IntersectionObserver' in W) {
        const vis = new Map();
        const io = new IntersectionObserver(es => { es.forEach(e => vis.set(+e.target.dataset.pag, e.intersectionRatio)); const melhor = [...vis].sort((a, b) => b[1] - a[1])[0]; if (melhor && melhor[1] > 0) info.textContent = resumo(melhor[0]); }, {root: box, threshold: [0, .25, .5, .75, 1]});
        meu.pags.forEach(p => io.observe(p.c));
        meu.io = io;
      }
      gestos(meu, box, folhas);
      await nitidez(meu);
    } catch (e) {
      if (meu !== atual) return;
      console.warn('pdf-viewer', e);
      if (!toque()) { box.innerHTML = `<iframe title="${esc(meu.name)}" src="${meu.url}"></iframe>`; return; }
      box.innerHTML = `<div class="pdfv-msg">Não consegui mostrar o PDF aqui agora.<br>Toque em <b>Baixar</b> para guardar no celular.<br><a class="pdfv-b" href="${meu.url}" download="${esc(meu.name)}">⬇️ Baixar o PDF</a></div>`;
    }
  }

  // Muda o zoom mantendo o ponto (px, py) da tela parado (padrão: o meio da área do papel).
  function zoomPara(z, px, py) {
    const meu = atual;
    if (!meu?.pags?.length) return;
    const box = ov.querySelector('.pdfv-pages');
    z = Math.max(ZMIN, Math.min(ZMAX, z));
    if (px == null) { px = box.clientWidth / 2; py = box.clientHeight / 2; }
    const f = z / meu.zoom;
    const cx = (box.scrollLeft + px) * f - px, cy = (box.scrollTop + py) * f - py;
    meu.zoom = z;
    tamanhos(meu);
    box.scrollLeft = Math.max(0, cx); box.scrollTop = Math.max(0, cy);
    clearTimeout(meu.tNit);
    meu.tNit = setTimeout(() => nitidez(meu), 120);
  }
  function zoom(f) { if (atual) zoomPara(atual.zoom * f); }

  function gestos(meu, box, folhas) {
    // Eventos de toque (e não de ponteiro): o navegador continua mandando os dois dedos mesmo depois de começar a rolar.
    let pin = null, ultimo = null, moveu = false;
    const ponto = t => { const r = box.getBoundingClientRect(); return {x: t.clientX - r.left, y: t.clientY - r.top}; };
    const dois = ts => { const a = ponto(ts[0]), b = ponto(ts[1]); return {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2}; };
    box.addEventListener('touchstart', ev => {
      moveu = ev.touches.length > 1;
      if (ev.touches.length !== 2) return;
      const g = dois(ev.touches);
      pin = {d0: g.d, mx: g.mx, my: g.my, s: 1, z0: meu.zoom};
      // ponto do papel sob os dedos, para a escala crescer a partir dele
      folhas.style.transformOrigin = `${box.scrollLeft + g.mx - folhas.offsetLeft}px ${box.scrollTop + g.my - folhas.offsetTop}px`;
      ultimo = null;
    }, {passive: true});
    box.addEventListener('touchmove', ev => {
      if (ev.touches.length === 1) moveu = true;
      if (!pin || ev.touches.length < 2) return;
      if (ev.cancelable) ev.preventDefault();
      const g = dois(ev.touches);
      pin.s = Math.max(ZMIN / pin.z0, Math.min(ZMAX / pin.z0, g.d / pin.d0));
      folhas.style.transform = `scale(${pin.s})`;
    }, {passive: false});
    const fim = ev => {
      if (pin && ev.touches.length < 2) {
        const f = pin; pin = null;
        folhas.style.transform = '';
        if (Math.abs(f.s - 1) > .02) zoomPara(f.z0 * f.s, f.mx, f.my);
        return;
      }
      if (ev.type !== 'touchend' || ev.touches.length || moveu || !ev.changedTouches.length) return;
      // dois toques rápidos no mesmo lugar: aproxima ali (ou volta a caber na tela)
      const p = ponto(ev.changedTouches[0]), agora = Date.now();
      if (ultimo && agora - ultimo.t < 320 && Math.hypot(p.x - ultimo.x, p.y - ultimo.y) < 32) {
        if (ev.cancelable) ev.preventDefault();
        zoomPara(meu.zoom < 1.6 ? 2.5 : 1, p.x, p.y);
        ultimo = null;
      } else ultimo = {t: agora, x: p.x, y: p.y};
    };
    box.addEventListener('touchend', fim, {passive: false});
    box.addEventListener('touchcancel', fim);
    box.addEventListener('dblclick', ev => { if (toque()) return; const r = box.getBoundingClientRect(); zoomPara(meu.zoom < 1.6 ? 2.5 : 1, ev.clientX - r.left, ev.clientY - r.top); });
    // computador: Ctrl + rodinha do mouse
    box.addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); const p = ponto(ev); zoomPara(meu.zoom * (ev.deltaY < 0 ? 1.15 : 0.87), p.x, p.y); }, {passive: false});
    // dica rápida, só na primeira vez neste aparelho
    try {
      if (toque() && !W.localStorage.getItem('pdfv-dica')) {
        W.localStorage.setItem('pdfv-dica', '1');
        const d = D.createElement('div');
        d.className = 'pdfv-dica';
        d.textContent = '🔍 Use dois dedos ou toque duas vezes para aproximar';
        box.parentNode.appendChild(d);
        setTimeout(() => d.classList.add('some'), 4200);
        setTimeout(() => d.remove(), 5000);
      }
    } catch (_) {}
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
    const IC_BAIXAR = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>';
    const IC_SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg>';
    const IC_VOLTA = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
    const share = podeCompartilhar(atual) ? `<button type="button" class="pdfv-b share" data-pdfv="share" aria-label="Compartilhar o PDF">${IC_SHARE}<span>Compartilhar</span></button>` : '';
    ov.innerHTML = `<div class="pdfv-bar">
        <div class="pdfv-topo">
          ${pagina ? `<a class="pdfv-b volta" href="./" data-pdfv="site" aria-label="Voltar ao site">${IC_VOLTA}<span>Voltar</span></a>` : `<button type="button" class="pdfv-b volta" data-pdfv="fechar" aria-label="Fechar o PDF">${IC_VOLTA}<span>Voltar</span></button>`}
          <span class="pdfv-ic" aria-hidden="true">PDF</span>
          <div class="pdfv-tit"><b>${esc(nome)}</b><small>${atual.kb} KB</small></div>
        </div>
        <span class="pdfv-zoom"><button type="button" class="pdfv-b" data-pdfv="menos" aria-label="Diminuir">−</button><button type="button" class="pdfv-b" data-pdfv="mais" aria-label="Aumentar">+</button></span>
        <div class="pdfv-acoes">
          <a class="pdfv-b baixar" href="${atual.url}" download="${esc(nome)}" aria-label="Baixar o PDF">${IC_BAIXAR}<span>Baixar</span></a>
          ${share}
        </div>
      </div>
      <div class="pdfv-pages"></div>
      <div class="pdfv-lupa" role="group" aria-label="Zoom do PDF"><button type="button" data-pdfv="menos" aria-label="Diminuir">−</button><button type="button" class="pct" data-pdfv="ajustar" aria-label="Ajustar à tela">100%</button><button type="button" data-pdfv="mais" aria-label="Aumentar">+</button></div>`;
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
      try { a.io?.disconnect(); a.doc?.destroy?.(); } catch (_) {}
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
