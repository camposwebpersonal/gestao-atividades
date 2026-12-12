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

  // ── Neuroarquitetura (pedido do Ricardo, 12/12/2026: "me surpreenda") ──
  // A tela diz a situação numa frase humana antes dos números; zero é calmo, atraso é âmbar,
  // tudo pronto vira celebração. Só acrescenta: nenhum número, ação ou opção some.
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  function pulsoGrupo(root) {
    const st = root.querySelector?.('.activity-stats.gcb-stats:not([data-nc])');
    if (!st) return;
    st.dataset.nc = '1';
    const num = sel => Number((st.querySelector(sel + ' b')?.textContent || '').replace(/\D/g, '')) || 0;
    const conc = num('.activity-stat.is-ok'), total = num('.activity-stat.is-total');
    const atras = num('.activity-stat.is-late'), falta = Math.max(0, total - conc);
    const mostraPct = !!st.querySelector('.activity-stat.is-pct');
    const pct = total ? Math.round(conc / total * 100) : 0;
    let mood = 'calmo', frase, sub;
    if (!total) { frase = 'Grupo pronto para começar 🌱'; sub = 'Toque em “Criar item” para o primeiro lançamento.'; }
    else if (!falta) { mood = 'feito'; frase = 'Tudo concluído ✨'; sub = `Os ${plural(total, 'lançamento está pronto', 'lançamentos estão prontos')}. Bom trabalho!`; }
    else if (atras) { mood = 'atencao'; frase = `${plural(atras, 'passou do prazo', 'passaram do prazo')}`; sub = `Comece ${atras === 1 ? 'por ele' : 'por eles'}. Faltam ${falta} de ${total} para fechar o grupo.`; }
    else { frase = `Faltam ${plural(falta, 'lançamento', 'lançamentos')} para fechar 🌿`; sub = `Nada atrasado · ${conc} de ${total} concluídos.`; }
    const el = document.createElement('div');
    el.className = 'nc-pulso is-' + mood; el.setAttribute('role', 'status');
    el.innerHTML = `<span class="nc-anel" style="--p:${pct}" aria-hidden="true"><b>${mostraPct ? pct + '%' : conc + '/' + total}</b></span><span class="nc-frase"><b></b><small></small></span>`;
    el.querySelector('.nc-frase b').textContent = (mood === 'atencao' ? '⏰ ' : '') + frase;
    el.querySelector('.nc-frase small').textContent = sub;
    const linha = st.closest('.activity-command-summary-row');
    if (linha) linha.before(el); else st.before(el);
    const zero = st.querySelector('.activity-stat.is-zero span');
    if (zero && !atras) zero.textContent = 'atrasados · tudo no prazo';
  }
  function heroModulo(root) {
    const shell = root.querySelector?.('.module-groups-shell:not([data-nc])');
    if (!shell) return;
    shell.dataset.nc = '1';
    const title = shell.querySelector(':scope > .page-title'), sub = shell.querySelector(':scope > .page-sub'), bar = shell.querySelector(':scope > .module-groups-toolbar');
    if (!title) return;
    const rows = [...shell.querySelectorAll('.module-group-row')];
    const totais = rows.map(r => Number(r.querySelector('.module-group-total b')?.textContent) || 0);
    const pcts = rows.map(r => Number((r.querySelector('.module-group-progress b')?.textContent || '').replace(/\D/g, '')) || 0);
    const soma = totais.reduce((a, b) => a + b, 0);
    const media = soma ? Math.round(pcts.reduce((a, p, i) => a + p * totais[i], 0) / soma) : 0;
    let frase;
    if (!rows.length) frase = 'Um espaço novo, pronto para organizar 🌱';
    else if (!soma) frase = `${plural(rows.length, 'grupo criado', 'grupos criados')} · nenhum lançamento ainda 🌱`;
    else frase = `${plural(rows.length, 'grupo', 'grupos')} · ${plural(soma, 'lançamento', 'lançamentos')} · ${media === 100 ? 'tudo concluído ✨' : media + '% no conjunto'}`;
    const hero = document.createElement('header');
    hero.className = 'nc-mod-hero';
    const txt = document.createElement('div'); txt.className = 'nc-mod-txt';
    txt.append(title); if (sub) txt.append(sub);
    const pulso = document.createElement('p'); pulso.className = 'nc-mod-pulso'; pulso.textContent = frase; txt.append(pulso);
    hero.append(txt); if (bar) hero.append(bar);
    shell.prepend(hero);
  }
  function neuro(root) { try { pulsoGrupo(root); heroModulo(root); } catch (e) { /* nunca quebra a tela */ } }

  function start() {
    const targets = ['content', 'modal-body'].map(id => document.getElementById(id)).filter(Boolean);
    targets.forEach(el => {
      decorate(el); neuro(el);
      let queued = false;
      new MutationObserver(() => {
        if (queued) return; queued = true;
        requestAnimationFrame(() => { queued = false; decorate(el); neuro(el); });
      }).observe(el, {childList: true, subtree: true});
    });
  }
  window.siteFacilDecorate = decorate;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
