// Avisos calmos do modo sem internet (neuroarquitetura: frase humana, cores suaves, nada de alarme).
// - Ficou sem internet: explica que pode continuar lançando, tudo fica guardado no aparelho.
// - Salvou sem internet: "Guardado neste aparelho" (uma vez a cada poucos segundos, sem encher a tela).
// - A internet voltou: envia sozinho e avisa "Pronto! N lançamentos enviados".
// - O banco recusou algum (ex.: sem permissão no setor): continua guardado e explica o motivo.
// Tocar no indicador do topo (Online / Sem internet) abre a lista do que está guardado no aparelho.
(function () {
  'use strict';
  if (window.__offlineAviso) return;
  window.__offlineAviso = true;

  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const reduz = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let estado = {online: navigator.onLine !== false, pending: 0};
  let ultimoGuardado = 0, avisouOffline = false, timer = 0;

  function caixa() {
    let el = document.getElementById('oa-aviso');
    if (!el) {
      el = document.createElement('div');
      el.id = 'oa-aviso';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function mostrar({tipo = 'info', ico = '🌿', titulo, texto = '', ms = 6000, acao = null}) {
    const el = caixa();
    clearTimeout(timer);
    el.className = `oa-aviso is-${tipo}${reduz() ? ' sem-movimento' : ''}`;
    el.innerHTML = `<span class="oa-ico" aria-hidden="true">${ico}</span><div class="oa-txt"><b>${esc(titulo)}</b>${texto ? `<span>${esc(texto)}</span>` : ''}</div>` +
      (acao ? `<button type="button" class="oa-acao">${esc(acao.rotulo)}</button>` : '') +
      '<button type="button" class="oa-fechar" aria-label="Fechar aviso">✕</button>';
    el.querySelector('.oa-fechar').onclick = esconder;
    if (acao) el.querySelector('.oa-acao').onclick = () => { esconder(); acao.fazer(); };
    requestAnimationFrame(() => el.classList.add('is-on'));
    if (ms) timer = setTimeout(esconder, ms);
  }
  function esconder() { const el = document.getElementById('oa-aviso'); if (el) el.classList.remove('is-on'); }

  function avisoSemInternet() {
    mostrar({tipo: 'calmo', ico: '🌿', titulo: 'Você está sem internet agora',
      texto: 'Pode continuar lançando normalmente. Tudo fica guardado neste aparelho e é enviado sozinho quando a conexão voltar.', ms: 9000});
  }

  // Indicador do topo: texto curto e claro.
  function pintarIndicador(st) {
    const chip = document.getElementById('offline-chip');
    if (!chip) return;
    const n = Number(st.pending) || 0;
    let texto;
    if (st.syncing) texto = n ? `Enviando ${n}…` : 'Enviando…';
    else if (!st.online) texto = n ? `Sem internet · ${n}` : 'Sem internet';
    else if (st.error && n) texto = `${n} não enviado${n === 1 ? '' : 's'}`;
    else texto = n ? `${n} para enviar` : 'Online';
    chip.textContent = texto;
    chip.title = st.error ? st.error : (!st.online ? (n ? `Sem internet: ${n} guardado${n === 1 ? '' : 's'} neste aparelho. Toque para ver.` : 'Sem internet: os lançamentos ficam guardados neste aparelho.') : (n ? 'Toque para ver e enviar agora.' : 'Tudo enviado.'));
    chip.setAttribute('aria-label', chip.title);
    const nota = document.querySelector('.sidebar-footnote span:last-child');
    if (nota) nota.textContent = texto;
  }

  window.addEventListener('gestao-offline-state', ev => {
    const st = ev.detail || {};
    const antes = estado;
    estado = {...estado, ...st};
    // pinta depois do pintor original do index.html (mesmo evento)
    setTimeout(() => pintarIndicador(estado), 0);
    if (!st.online && !avisouOffline) { avisouOffline = true; avisoSemInternet(); }
    if (st.online && !antes.online) {
      avisouOffline = false;
      if (st.pending) mostrar({tipo: 'info', ico: '📶', titulo: 'A internet voltou', texto: `Enviando ${plural(st.pending, 'lançamento guardado', 'lançamentos guardados')}…`, ms: 5000});
    }
    if (st.error && !st.syncing && st.error !== antes.lastShownError) {
      estado.lastShownError = st.error;
      mostrar({tipo: 'atencao', ico: '🧡', titulo: 'Quase tudo certo', texto: st.error, ms: 14000, acao: {rotulo: 'Ver lista', fazer: abrirLista}});
    }
  });

  window.addEventListener('gestao-offline-queued', () => {
    const agora = Date.now();
    if (agora - ultimoGuardado < 4000) return;
    ultimoGuardado = agora;
    mostrar({tipo: 'calmo', ico: '💾', titulo: 'Guardado neste aparelho',
      texto: 'Sem internet no momento. Assim que a conexão voltar, eu envio sozinho. Pode seguir lançando.', ms: 6000});
  });

  window.addEventListener('gestao-offline-sent', ev => {
    const n = Number(ev.detail?.applied) || 0;
    if (!n) return;
    mostrar({tipo: 'ok', ico: '✅', titulo: 'Pronto! Tudo em dia', texto: `${plural(n, 'lançamento feito sem internet foi enviado', 'lançamentos feitos sem internet foram enviados')}.`, ms: 6000});
  });

  window.addEventListener('offline', () => { estado.online = false; pintarIndicador(estado); if (!avisouOffline) { avisouOffline = true; avisoSemInternet(); } });

  const NOMES = {items: 'Lançamento', subitems: 'Subitem', contas: 'Conta', atividades: 'Grupo', galeria: 'Foto', entity_images: 'Foto', chamados: 'Chamado', estoque: 'Estoque', requisicoes: 'Requisição', distribuicao: 'Distribuição', extintores: 'Extintor', contatos: 'Contato', water_collection_points: 'Ponto de água'};
  const ACAO = {upsert: 'novo ou alterado', update: 'alteração', delete: 'exclusão'};
  const quando = ms => { try { return new Date(ms).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}); } catch (_) { return ''; } };

  async function abrirLista() {
    const lista = typeof window.listarGuardadosOffline === 'function' ? await window.listarGuardadosOffline() : [];
    document.getElementById('oa-lista')?.remove();
    const ov = document.createElement('div');
    ov.id = 'oa-lista';
    ov.className = 'oa-lista-fundo';
    const online = navigator.onLine !== false;
    const frase = !lista.length
      ? (online ? 'Tudo o que foi lançado já está no sistema. ✨' : 'Nada guardado ainda. Pode lançar: fica guardado aqui até a internet voltar.')
      : (online ? `${plural(lista.length, 'lançamento está', 'lançamentos estão')} guardado${lista.length === 1 ? '' : 's'} neste aparelho, esperando para ser${lista.length === 1 ? '' : 'em'} enviado${lista.length === 1 ? '' : 's'}.`
        : `${plural(lista.length, 'lançamento guardado', 'lançamentos guardados')} neste aparelho. Eles vão sozinhos quando a internet voltar.`);
    ov.innerHTML = `<section class="oa-lista" role="dialog" aria-modal="true" aria-labelledby="oa-lista-t">
      <header><span aria-hidden="true">${online ? '📶' : '🌿'}</span><div><h2 id="oa-lista-t">${online ? 'Conexão ativa' : 'Sem internet agora'}</h2><p>${esc(frase)}</p></div></header>
      ${lista.length ? `<ul>${lista.map(m => `<li class="${m.lastError ? 'is-recusado' : ''}"><b>${esc(NOMES[m.table] || 'Registro')} · ${esc(ACAO[m.type] || m.type)}</b>${m.descricao ? `<span class="oa-desc">${esc(String(m.descricao).slice(0, 90))}</span>` : ''}<small>Guardado em ${esc(quando(m.createdAt))}${m.lastError ? ` · não foi aceito: ${esc(m.lastError)}` : ''}</small></li>`).join('')}</ul>` : ''}
      <footer>${lista.length && online ? '<button type="button" class="oa-btn-principal" data-oa="enviar">📤 Enviar agora</button>' : ''}<button type="button" class="oa-btn" data-oa="fechar">Fechar</button></footer>
    </section>`;
    ov.addEventListener('click', ev => {
      const b = ev.target.closest('[data-oa]');
      if (ev.target === ov || b?.dataset.oa === 'fechar') ov.remove();
      if (b?.dataset.oa === 'enviar') { ov.remove(); window.sincronizarAgora?.(); }
    });
    document.addEventListener('keydown', function fechar(ev) { if (ev.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', fechar); } });
    document.body.appendChild(ov);
    ov.querySelector('[data-oa]')?.focus();
  }
  window.abrirGuardadosOffline = abrirLista;

  function ligarIndicador() {
    const chip = document.getElementById('offline-chip');
    if (!chip || chip.dataset.oa) return;
    chip.dataset.oa = '1';
    chip.removeAttribute('onclick');
    chip.addEventListener('click', ev => { ev.preventDefault(); abrirLista(); });
  }

  // Completa a cópia do site no aparelho (telas ainda não abertas) quando houver internet.
  function guardarSite() {
    if (navigator.onLine === false || !navigator.serviceWorker?.controller) return;
    navigator.serviceWorker.controller.postMessage({type: 'GUARDAR_SITE'});
  }

  function iniciar() {
    ligarIndicador();
    if (navigator.onLine === false) { avisouOffline = true; estado.online = false; pintarIndicador(estado); setTimeout(avisoSemInternet, 600); }
    setTimeout(guardarSite, 8000);
    setTimeout(() => window.checarConexao?.(), 2500); // o celular pode dizer online sem ter internet de verdade
    window.addEventListener('online', () => setTimeout(guardarSite, 4000));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
