// Necessidades especiais nos lançamentos (pedido do usuário, 07/12/2026): ligado por padrão nos grupos de água de
// pipa e disponível para QUALQUER grupo (⚙️ Mais › 🫶 Ligar necessidades especiais, ou ✏️ Editar grupo).
// Pergunta do formulário: "Existe alguma necessidade especial?" → PESSOA ACAMADA, IDOSO, OUTROS (ESPECIFICAR).
// Gravado em extra_fields (chaves internas, prefixo pipa_ → nunca viram coluna solta):
//   pipa_necessidades       → ['acamado', 'idoso', 'outros'] (pode marcar mais de uma)
//   pipa_necessidade_outros → texto do "Outros (especificar)"
// Onde aparece: formulário do lançamento, selo no card/linha, fichinha "🫶 N com necessidade especial" no topo do
// grupo (toque filtra só esses), mapa (popup e lista) e PDF (campo "Necessidade especial" via controlFields).

export const NEEDS = [
    {key: 'acamado', label: 'PESSOA ACAMADA', icon: '🛏️', hint: 'Não consegue se deslocar até a água'},
    {key: 'idoso', label: 'IDOSO', icon: '🧓', hint: 'Pessoa idosa na casa'},
    {key: 'outros', label: 'OUTROS (ESPECIFICAR)', icon: '✍️', hint: 'Descreva a necessidade'}
];
export const NEEDS_QUESTION = 'Existe alguma necessidade especial?';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const plain = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function extraOf(record) {
    try { return typeof record?.extra_fields === 'string' ? JSON.parse(record.extra_fields || '{}') || {} : record?.extra_fields || {}; }
    catch { return {}; }
}

/** Grupos de água de pipa: nome com "pipa" (inclui o CADASTRO RESERVA) ou controle de reabastecimento ligado. */
export function isPipaNeedsGroup(group) {
    if (!group) return false;
    return /\bpipa\b/.test(plain(group.name)) || extraOf(group).refill_control === true;
}

/** O grupo usa "necessidades especiais"? Qualquer grupo pode ligar (extra_fields.necessidades_especiais);
 *  nos grupos de água de pipa já vem ligado, a menos que tenha sido desligado. */
export function groupHasNeeds(group) {
    if (!group) return false;
    const flag = extraOf(group).necessidades_especiais ?? group.necessidades_especiais;
    if (flag === true || flag === false) return flag;
    return isPipaNeedsGroup(group);
}

/** Necessidades do lançamento: {list, outros, labels, text, has}. */
export function recordNeeds(record) {
    const extra = extraOf(record);
    const raw = Array.isArray(extra.pipa_necessidades) ? extra.pipa_necessidades : typeof extra.pipa_necessidades === 'string' ? extra.pipa_necessidades.split(',') : [];
    const keys = new Set(raw.map(k => String(k).trim()));
    const outros = String(extra.pipa_necessidade_outros || '').trim();
    if (outros) keys.add('outros');
    const list = NEEDS.filter(n => keys.has(n.key));
    const labels = list.map(n => n.key === 'outros' ? (outros ? outros.toLocaleUpperCase('pt-BR') : 'OUTROS') : n.label);
    return {list, outros, labels, text: labels.join(' · '), has: list.length > 0};
}

/** Bloco do formulário. */
export function needsEditorHtml(record, prefix = 'it-nec') {
    const {list, outros} = recordNeeds(record);
    const on = new Set(list.map(n => n.key));
    return `<section class="pipa-needs-editor${on.size ? ' has-needs' : ''}" id="${prefix}-box">
  <div class="pipa-needs-head"><span class="pipa-needs-ico" aria-hidden="true">🫶</span><div><strong>${esc(NEEDS_QUESTION)}</strong><small>Marque quem precisa de cuidado neste lançamento. O card do lançamento ganha um aviso para a equipe priorizar o atendimento.</small></div></div>
  <div class="pipa-needs-options" role="group" aria-label="${esc(NEEDS_QUESTION)}">
    <label class="pipa-need-pill is-none"><input type="checkbox" id="${prefix}-none" ${on.size ? '' : 'checked'} onchange="pipaNeedsNone('${prefix}')"><span><b>✋ NÃO</b><small>Nenhuma necessidade</small></span></label>
    ${NEEDS.map(n => `<label class="pipa-need-pill"><input type="checkbox" name="${prefix}-opt" value="${n.key}" ${on.has(n.key) ? 'checked' : ''} onchange="pipaNeedsChanged('${prefix}')"><span><b>${n.icon} ${esc(n.label)}</b><small>${esc(n.hint)}</small></span></label>`).join('')}
  </div>
  <label class="pipa-needs-other" id="${prefix}-other-wrap" for="${prefix}-other" ${on.has('outros') ? '' : 'hidden'}><span>✍️ Especifique a necessidade</span>
    <input id="${prefix}-other" maxlength="120" placeholder="Ex.: cadeirante, gestante, criança com deficiência…" value="${esc(outros)}" oninput="pipaNeedsChanged('${prefix}')"></label>
  <p class="pipa-needs-preview" id="${prefix}-preview" aria-live="polite" ${on.size ? '' : 'hidden'}>${on.size ? esc('O card vai mostrar: 🫶 NECESSIDADE ESPECIAL · ' + list.map(n => `${n.icon} ${n.key === 'outros' ? (outros ? outros.toLocaleUpperCase('pt-BR') : 'OUTROS') : n.label}`).join(' · ')) : ''}</p>
</section>`;
}

/** Lê o formulário → {keys, outros} ou null se o bloco não existe. Lança erro se "Outros" ficou sem descrição. */
export function readNeedsEditor(prefix = 'it-nec', root = document) {
    if (!root.querySelector(`#${prefix}-box`)) return null;
    const keys = [...root.querySelectorAll(`input[name="${prefix}-opt"]:checked`)].map(i => i.value);
    const outros = String(root.querySelector(`#${prefix}-other`)?.value || '').trim();
    if (keys.includes('outros') && !outros) throw new Error('Necessidade especial: especifique o que é em "Outros".');
    return {keys, outros: keys.includes('outros') ? outros : ''};
}

/** Grava (ou limpa) em extra_fields. */
export function applyNeedsToExtra(extra, values) {
    if (!values) return extra;
    if (values.keys.length) extra.pipa_necessidades = values.keys; else delete extra.pipa_necessidades;
    if (values.outros) extra.pipa_necessidade_outros = values.outros; else delete extra.pipa_necessidade_outros;
    return extra;
}

/** Selo do card: "🫶 NECESSIDADE ESPECIAL · 🛏️ PESSOA ACAMADA · 🧓 IDOSO". */
export function needsBadgeHtml(record) {
    const needs = recordNeeds(record);
    if (!needs.has) return '';
    const parts = needs.list.map((n, i) => `<i>${n.icon} ${esc(needs.labels[i])}</i>`).join('');
    return `<div class="pipa-needs-badge" title="${esc('Necessidade especial: ' + needs.text)}" role="note"><b>🫶 NECESSIDADE ESPECIAL</b>${parts}</div>`;
}

function groupOf(record) {
    const S = window.S || {};
    let id = record?.atividade_id;
    if (!id && record?.item_id) id = (S.items || []).find(item => item.id === record.item_id)?.atividade_id;
    return (S.secs || []).find(group => String(group.id) === String(id));
}

if (typeof window !== 'undefined') {
    window.pipaNeeds = {isPipaNeedsGroup, groupHasNeeds, recordNeeds, NEEDS};
    /** Usado pelo autoria.js em cada card/linha: '' quando o grupo não é de pipa ou não há necessidade. */
    window.recordNeedsBadge = (record, table) => {
        if (table !== 'items' && table !== 'subitems') return '';
        return groupHasNeeds(groupOf(record)) ? needsBadgeHtml(record) : '';
    };
    window.recordIsPipaNeedsHost = (record, table) => (table === 'items' || table === 'subitems') && groupHasNeeds(groupOf(record));
    /** Linha curta para mapa (popup/lista). */
    window.pipaNeedsLine = record => {
        const needs = recordNeeds(record);
        return needs.has && groupHasNeeds(groupOf(record)) ? `<em class="geo-pipa-needs">🫶 ${esc(needs.text)}</em>` : '';
    };
    const preview = prefix => {
        const box = document.getElementById(`${prefix}-box`);
        if (!box) return;
        const keys = [...box.querySelectorAll(`input[name="${prefix}-opt"]:checked`)].map(i => i.value);
        const outros = String(document.getElementById(`${prefix}-other`)?.value || '').trim();
        const none = document.getElementById(`${prefix}-none`);
        if (none) none.checked = keys.length === 0;
        const otherWrap = document.getElementById(`${prefix}-other-wrap`);
        if (otherWrap) otherWrap.hidden = !keys.includes('outros');
        box.classList.toggle('has-needs', keys.length > 0);
        const out = document.getElementById(`${prefix}-preview`);
        if (!out) return;
        const labels = NEEDS.filter(n => keys.includes(n.key)).map(n => `${n.icon} ${n.key === 'outros' ? (outros ? outros.toLocaleUpperCase('pt-BR') : 'OUTROS — especifique') : n.label}`);
        out.hidden = !labels.length;
        out.textContent = labels.length ? `O card vai mostrar: 🫶 NECESSIDADE ESPECIAL · ${labels.join(' · ')}` : '';
    };
    window.pipaNeedsChanged = prefix => {
        preview(prefix);
        const other = document.getElementById(`${prefix}-other`);
        if (other && !other.closest('[hidden]') && document.activeElement?.name === `${prefix}-opt` && document.activeElement.value === 'outros' && document.activeElement.checked) other.focus();
    };
    window.pipaNeedsNone = prefix => {
        const none = document.getElementById(`${prefix}-none`);
        if (none?.checked) document.querySelectorAll(`input[name="${prefix}-opt"]`).forEach(i => { i.checked = false; });
        else if (none) none.checked = true; // "Não" só desmarca escolhendo uma necessidade
        preview(prefix);
    };

    /** Fichinha no topo da tela do grupo: "🫶 N com necessidade especial" (toque = mostrar só esses). */
    window.decoratePipaNeeds = groupId => {
        const content = document.getElementById('content');
        if (!content) return;
        content.removeAttribute('data-pipa-needs-only');
        content.querySelectorAll('.pipa-needs-chip,.pipa-needs-strip').forEach(el => el.remove());
        const S = window.S || {};
        const group = (S.secs || []).find(item => String(item.id) === String(groupId));
        if (!groupHasNeeds(group)) return;
        const items = (S.items || []).filter(item => String(item.atividade_id) === String(group.id));
        const ids = new Set(items.map(item => item.id));
        const records = [...items, ...(S.subitems || []).filter(sub => String(sub.atividade_id) === String(group.id) || ids.has(sub.item_id))]
            .filter(r => !r.concluded && r.status !== 'concluido');
        const withNeeds = records.filter(r => recordNeeds(r).has);
        if (!withNeeds.length) return;
        const count = {acamado: 0, idoso: 0, outros: 0};
        withNeeds.forEach(r => recordNeeds(r).list.forEach(n => { count[n.key] += 1; }));
        const detail = NEEDS.filter(n => count[n.key]).map(n => `${n.icon} ${count[n.key]} ${n.key === 'acamado' ? (count[n.key] === 1 ? 'acamada' : 'acamadas') : n.key === 'idoso' ? (count[n.key] === 1 ? 'idoso' : 'idosos') : 'outros'}`).join(' · ');
        const n = withNeeds.length;
        const label = `${n} ${n === 1 ? 'lançamento' : 'lançamentos'} com necessidade especial`;
        const chip = `<button type="button" class="pipa-needs-chip" aria-pressed="false" onclick="pipaNeedsFilter(this)" title="Mostrar só os lançamentos com necessidade especial"><b>🫶 ${n}</b><span>com necessidade especial<small>${esc(detail)}</small></span></button>`;
        const chips = content.querySelector(':scope > .pipa-group-bar .pipa-group-chips');
        if (chips) chips.insertAdjacentHTML('beforeend', chip);
        else content.insertAdjacentHTML('afterbegin', `<section class="pipa-needs-strip" aria-label="${esc(label)}"><span aria-hidden="true">🫶</span><div><strong>${esc(label)}</strong><small>${esc(detail)} · em andamento</small></div>${chip.replace('<b>🫶 ' + n + '</b>', '<b>Ver só esses</b>').replace(/<span>com necessidade especial<small>.*?<\/small><\/span>/, '')}</section>`);
    };
    window.pipaNeedsFilter = button => {
        const content = document.getElementById('content');
        if (!content) return;
        const on = !content.hasAttribute('data-pipa-needs-only');
        content.toggleAttribute('data-pipa-needs-only', on);
        content.querySelectorAll('.pipa-needs-chip').forEach(b => b.setAttribute('aria-pressed', String(on)));
        window.toast?.(on ? '🫶 Mostrando só os lançamentos com necessidade especial. Toque de novo para ver todos.' : 'Mostrando todos os lançamentos.', 'info', 3500);
        if (on) content.querySelector('.has-pipa-needs')?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'});
    };
}
