// Site todo fácil e agradável (pedido do Ricardo, 12/12/2026).
// Todo botão de ícone diz o que faz (dica ao passar o mouse e leitura por leitor de tela);
// "✓" vira "✓ Concluir" e "↺" vira "↺ Reabrir"; excluir e duplicar ganham cor de intenção (css/site-facil.css).
// Só decora o que já existe: não muda nenhuma ação nem esconde opção (paridade celular × computador).
(function () {
  'use strict';
  const RULES = [
    // [teste no onclick, classe, dica, rótulo visível (opcional)]
    [/toggleDone\([^)]*,\s*1\s*\)/, 'sf-done', 'Concluir este lançamento', 'Concluir'],
    [/toggleDone\([^)]*,\s*0\s*\)/, 'sf-reopen', 'Reabrir este lançamento', 'Reabrir'],
    [/deleteItem\(|deleteSub|confirmarExcluirAtividade\(|excluirLancamento|deleteSecretaria\(|deleteResponsavel\(|deleteContato\(|deleteChamado\(/, 'sf-del', 'Enviar para a lixeira'],
    [/duplicarItem\(/, 'sf-dup', 'Duplicar (cria uma cópia logo abaixo)'],
    [/openItemModal\(\s*null\s*,[^,]+,\s*true/, 'sf-newsub', 'Criar um subitem dentro deste'],
    [/openItemModal\(\s*null\s*,[^,]+,\s*false/, 'sf-newitem', 'Criar outro item neste grupo'],
    [/openItemModal\(\s*'[^']+'/, 'sf-edit', 'Editar'],
    [/listaOpenEdit\(/, 'sf-edit', 'Editar'],
    [/openGal\(/, 'sf-gal', 'Ver fotos'],
  ];
  const ONLY_ICON = /^[\s✓✔↺]*$/;

  function decorate(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('button.card-btn:not([data-sf]), .modal-actions .btn-cancel:not([data-sf])').forEach(btn => {
      btn.dataset.sf = '1';
      const code = btn.getAttribute('onclick') || '';
      const rule = RULES.find(([re]) => re.test(code));
      if (!rule) return;
      const [, cls, tip, label] = rule;
      btn.classList.add(cls);
      if (!btn.title) btn.title = tip;
      if (!btn.getAttribute('aria-label') && !/[A-Za-zÀ-ú]{3}/.test(btn.textContent)) btn.setAttribute('aria-label', tip);
      if (label && ONLY_ICON.test(btn.textContent) && btn.textContent.trim()) {
        const span = document.createElement('span'); span.className = 'sf-lbl'; span.textContent = label;
        btn.appendChild(span);
      }
    });
    // Dica embaixo do nome no formulário de lançamento.
    const name = root.querySelector?.('#it-name');
    if (name && !name.parentElement.querySelector('.sf-hint')) {
      const hint = document.createElement('small'); hint.className = 'sf-hint';
      hint.textContent = 'Escreva de um jeito que qualquer pessoa entenda: quem, o quê e onde. Ex.: SÍTIO CAITITU — FAMÍLIA SILVA';
      name.insertAdjacentElement('afterend', hint);
    }
  }

  function start() {
    const targets = ['content', 'modal-body'].map(id => document.getElementById(id)).filter(Boolean);
    targets.forEach(el => {
      decorate(el);
      let queued = false;
      new MutationObserver(() => {
        if (queued) return; queued = true;
        requestAnimationFrame(() => { queued = false; decorate(el); });
      }).observe(el, {childList: true, subtree: true});
    });
  }
  window.siteFacilDecorate = decorate;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
