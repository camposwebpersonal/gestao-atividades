// 🗣️ ATENDIMENTOS DA SECRETARIA DA MULHER · tela própria (pedido do Ricardo, 23/12/2026: "vai ter um layout todo exclusivo
// e dentro dele vai ter cards chamados psicoterapia, orientação jurídica, acompanhamento social; dentro dos cards de
// psicoterapia e acompanhamento social vai ter fichas exclusivas que ainda vão passar para a gente").
// O grupo ATENDIMENTOS (window.isMulherAtendGroup, js/mulher-atendimentos.js) deixa a tela genérica de itens e abre esta:
//  • três portas grandes: 🌱 Psicoterapia · ⚖️ Orientação jurídica · 🤝 Acompanhamento social. Tocar na porta mostra só os
//    atendimentos dela; "＋ Registrar" abre o lançamento já com o tipo escolhido.
//  • Lançamento simples (até chegarem os modelos das fichas): mulher atendida (a mesma lista buscável por nome, CPF ou
//    nascimento, com "＋ Cadastrar nova mulher", de js/mulher-atendimentos.js), tipo, data, bairro ou distrito (obrigatório,
//    vem da ficha dela), anotações e anexo. Cada atendimento é um ITEM do grupo, ligado à ficha por extra_fields._mulher_id
//    (a ficha nunca é copiada). TIPOS_MA.*.ficha marca onde a ficha exclusiva vai entrar.
//  • 📍 Por bairro: quantos atendimentos em cada bairro/distrito; tocar filtra. Período, busca e 📄 PDF no topo (o
//    "Relatório de demandas" do site, com o timbre e os filtros aplicados: o mesmo que o PEPE do Telegram manda).
// O PEPE (site e Telegram) conhece esta tela: js/pepe-telas.js e js/ajuda-robo.js (id mulherAtendimentos).

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const jsq = s => esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
const S = () => window.S || {};
const groupOf = id => (S().secs || []).find(s => s.id === id);
const can = g => !!g && (S().isAdmin || window.userCanGroup?.(g, 'editar'));
const toast = (m, t, ms) => window.toast?.(m, t, ms);
const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
const val = (r, k) => { const v = r?.[k] ?? ef(r)[k]; return v == null ? '' : String(v); };
const pad = n => String(n).padStart(2, '0');
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const dBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

/** Os três cards. ficha: a ficha exclusiva ainda vai chegar (os modelos vêm da equipe da Secretaria da Mulher). */
export const TIPOS_MA = {
  psicoterapia: {nome: 'Psicoterapia', ico: '🌱', cor: '#7c3aed', sub: 'Escuta e cuidado emocional', ficha: 'a caminho'},
  juridica: {nome: 'Orientação jurídica', ico: '⚖️', cor: '#0f766e', sub: 'Direitos e orientação legal', ficha: ''},
  social: {nome: 'Acompanhamento social', ico: '🤝', cor: '#b45309', sub: 'Família, rede de apoio e benefícios', ficha: 'a caminho'},
};
export const ORDEM_MA = ['psicoterapia', 'juridica', 'social'];
/** Campo visível do tipo (sai no card, na busca e no PDF) e campo do bairro (o mesmo nome da ficha da mulher). */
export const CAMPO_TIPO = 'Tipo de atendimento';
export const CAMPO_BAIRRO = 'Bairro / localidade';
const BAIRRO_OUTROS = ['Bairro', 'Bairro / distrito', 'Bairro/distrito', 'Distrito'];
export const tipoDe = r => { const n = norm(val(r, CAMPO_TIPO)); return ORDEM_MA.find(t => norm(TIPOS_MA[t].nome) === n) || (/psico/.test(n) ? 'psicoterapia' : /jurid/.test(n) ? 'juridica' : /social/.test(n) ? 'social' : ''); };
export const bairroDe = r => { for (const k of [CAMPO_BAIRRO, ...BAIRRO_OUTROS]) { const v = val(r, k).trim(); if (v) return v; } return ''; };
const bairroChave = b => norm(b).replace(/^(bairro|distrito|sitio|povoado|vila)\s+(de |do |da )?/, '') || norm(b);
/** Grafia padronizada do campo comum de bairro (js/mulher-bairros.js); sem ele, o texto como veio. */
const padrao = b => (window.mbPadronizar && window.mbPadronizar(b)) || String(b || '').trim().replace(/\s+/g, ' ');
const dataDe = r => String(r?.start_date || '').slice(0, 10) || String(r?.created_at || '').slice(0, 10);

// ── dados ──
const fichas = () => { const c = (S().secs || []).find(g => Number(ef(g).mulher_cadastro) === 1 || Number(g.mulher_cadastro) === 1 || ef(g).mulher_cadastro === true); return c ? (S().items || []).filter(i => i.atividade_id === c.id) : []; };
const fichaDe = r => { const id = ef(r)._mulher_id; return id ? (S().items || []).find(i => i.id === id) : null; };
function atendimentos(gid) {
  return (S().items || []).filter(i => i.atividade_id === gid)
    .map(i => ({...i, _tipo: tipoDe(i), _bairro: bairroDe(i) || bairroDe(fichaDe(i))}))
    .sort((a, b) => dataDe(b).localeCompare(dataDe(a)) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
}
/** Bairros/distritos já usados (fichas e atendimentos), escritos do jeito mais comum. */
function bairrosConhecidos(gid) {
  const m = new Map();
  [...fichas(), ...(S().items || []).filter(i => i.atividade_id === gid)].forEach(r => { const b = bairroDe(r); if (!b) return; const k = bairroChave(b), o = m.get(k) || {nome: b, n: 0}; o.n++; m.set(k, o); });
  return [...m.values()].sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR')).map(o => o.nome);
}

// ── filtros ──
const st = {};
const rotuloPeriodo = p => p === 'tudo' ? 'todas as datas' : /^\d{4}$/.test(p) ? `ano de ${p}` : `${MESES[+p.slice(5, 7) - 1]} de ${p.slice(0, 4)}`;
function periodos(lista) {
  const meses = [...new Set(lista.map(r => dataDe(r).slice(0, 7)).filter(Boolean))].sort().reverse();
  const hoje = hojeIso().slice(0, 7); if (!meses.includes(hoje)) meses.unshift(hoje);
  return {meses, anos: [...new Set(meses.map(m => m.slice(0, 4)))]};
}
const noPeriodo = (s, r) => s.per === 'tudo' || dataDe(r).startsWith(s.per);
function filtrar(gid, lista, {semTipo = false, semBairro = false} = {}) {
  const s = st[gid], q = norm(s.q);
  return lista.filter(r => (semTipo || !s.tipo || r._tipo === s.tipo) && noPeriodo(s, r)
    && (semBairro || !s.bairro || bairroChave(r._bairro) === s.bairro)
    && (!q || norm([r.description, r.observacao, r._bairro, val(r, CAMPO_TIPO), val(fichaDe(r), 'CPF')].join(' ')).includes(q)));
}
function filtrosTxt(gid) {
  const s = st[gid], lista = atendimentos(gid), b = s.bairro && lista.find(r => bairroChave(r._bairro) === s.bairro)?._bairro;
  return [`Tipo: ${s.tipo ? TIPOS_MA[s.tipo].nome : 'todos'}`, `Período: ${rotuloPeriodo(s.per)}`, s.bairro && `Bairro/distrito: ${b || s.bairro}`, s.q && `Busca: "${s.q}"`].filter(Boolean);
}
const temFiltro = s => !!(s.tipo || s.per !== 'tudo' || s.bairro || s.q);

// ════════════ TELA ════════════
window.renderMulherAtend = function (gid) { st[gid] ||= {tipo: '', per: 'tudo', bairro: '', q: ''}; desenhar(gid); };
window.maClassico = gid => { window.__maClassico = gid; window.openActivity(gid); };

function desenhar(gid) {
  const g = groupOf(gid); if (!g) return;
  const s = st[gid], todos = atendimentos(gid), ed = can(g);
  const doPer = todos.filter(r => noPeriodo(s, r)), vis = filtrar(gid, todos);
  const nome = String(S().me?.display_name || '').split(/\s+/)[0];
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const dataLonga = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
  const mesAtual = hojeIso().slice(0, 7), doMes = todos.filter(r => dataDe(r).startsWith(mesAtual));
  const mulheresMes = new Set(doMes.map(r => ef(r)._mulher_id || norm(r.description))).size;
  const frase = !todos.length ? 'Nenhum atendimento registrado ainda. Escolha um dos cards abaixo para registrar o primeiro.'
    : !doMes.length ? `Nenhum atendimento em ${MESES[new Date().getMonth()]} ainda. No total, ${todos.length} ${todos.length === 1 ? 'atendimento registrado' : 'atendimentos registrados'}.`
    : `Em ${MESES[new Date().getMonth()]}: ${doMes.length} ${doMes.length === 1 ? 'atendimento' : 'atendimentos'} para ${mulheresMes} ${mulheresMes === 1 ? 'mulher' : 'mulheres'}.`;
  const porta = t => {
    const T = TIPOS_MA[t], n = doPer.filter(r => r._tipo === t).length, on = s.tipo === t;
    return `<article class="mat-porta mat-${t} ${on ? 'on' : ''}">
      <button type="button" class="mat-porta-main" aria-pressed="${on}" onclick="maTipo('${jsq(gid)}','${t}')">
        <span class="mat-porta-ico" aria-hidden="true">${T.ico}</span>
        <span class="mat-porta-txt"><b>${esc(T.nome)}</b><small>${esc(T.sub)}</small></span>
        <span class="mat-porta-n" title="${s.per === 'tudo' ? 'Todos os atendimentos' : 'Atendimentos em ' + esc(rotuloPeriodo(s.per))}"><b>${n}</b><small>${n === 1 ? 'atendimento' : 'atendimentos'}</small></span>
      </button>
      ${ed ? `<button type="button" class="mat-porta-novo" onclick="maNovo('${jsq(gid)}','${t}')">＋ Registrar ${esc(T.nome.toLowerCase())}</button>` : ''}
    </article>`;
  };
  // 📍 por bairro: conta dentro do tipo, do período e da busca (sem o próprio filtro de bairro)
  const baseBairro = filtrar(gid, todos, {semBairro: true}), mb = new Map();
  baseBairro.forEach(r => { const k = r._bairro ? bairroChave(r._bairro) : '', o = mb.get(k) || {nome: r._bairro || 'Sem bairro informado', n: 0, k}; o.n++; mb.set(k, o); });
  const bairros = [...mb.values()].sort((a, b) => (a.k === '') - (b.k === '') || b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
  const maxB = Math.max(1, ...bairros.map(b => b.n)), LIM = window.innerWidth < 600 ? 6 : 12, mostrar = s.todosBairros ? bairros : bairros.slice(0, LIM);
  const optPer = (() => { const {meses, anos} = periodos(todos);
    return [`<option value="tudo" ${s.per === 'tudo' ? 'selected' : ''}>Todas as datas</option>`,
      `<optgroup label="Mês">${meses.map(m => `<option value="${m}" ${s.per === m ? 'selected' : ''}>${MESES[+m.slice(5, 7) - 1].replace(/^./, c => c.toUpperCase())} de ${m.slice(0, 4)}</option>`).join('')}</optgroup>`,
      `<optgroup label="Ano">${anos.map(a => `<option value="${a}" ${s.per === a ? 'selected' : ''}>Ano de ${a}</option>`).join('')}</optgroup>`].join(''); })();
  const vazio = !todos.length ? '🌷 Ainda não há atendimentos. O primeiro registrado aparece aqui, com a data na frente.' : 'Nenhum atendimento com esses filtros. Troque o período, o bairro ou limpe a busca.';
  const mulheresVis = new Set(vis.map(r => ef(r)._mulher_id || norm(r.description))).size;
  window.setC(`<div class="mu mat" data-gid="${esc(gid)}">
    <section class="mat-hero">
      <div class="mat-hero-txt"><span class="mat-dia">${esc(dataLonga)}</span>
        <span class="mu-hello">${saud}${nome ? ', ' + esc(nome) : ''} 💜</span>
        <h2>Atendimentos</h2>
        <p>${esc(frase)}</p></div>
      <button type="button" class="mat-pdf" onclick="maPdf('${jsq(gid)}')">📄 PDF${temFiltro(s) ? ' com estes filtros' : ''}</button>
      <svg class="mat-maos" viewBox="0 0 120 90" aria-hidden="true"><path class="mat-coracao" d="M60 78 C 20 52, 14 30, 30 20 C 42 13, 54 19, 60 30 C 66 19, 78 13, 90 20 C 106 30, 100 52, 60 78 Z"/><circle class="mat-brilho" cx="40" cy="30" r="4"/></svg>
    </section>
    <div class="mat-portas" role="group" aria-label="Tipos de atendimento">${ORDEM_MA.map(porta).join('')}</div>
    <div class="mat-tools">
      <input type="search" id="mat-busca" value="${esc(s.q)}" placeholder="🔍 Buscar por nome, CPF, bairro ou anotação…" aria-label="Buscar atendimento" oninput="maBusca('${jsq(gid)}',this.value)">
      <label class="mat-per"><span>📅 Período</span><select onchange="maPeriodo('${jsq(gid)}',this.value)" aria-label="Período">${optPer}</select></label>
    </div>
    ${bairros.length ? `<section class="mat-bairros" aria-label="Atendimentos por bairro ou distrito"><h3>📍 Por bairro ou distrito <small>${bairros.filter(b => b.k).length} ${bairros.filter(b => b.k).length === 1 ? 'lugar' : 'lugares'}</small></h3>
      <div class="mat-bairros-lista">${mostrar.map(b => `<button type="button" class="mat-bairro ${s.bairro === b.k && b.k ? 'on' : ''} ${b.k ? '' : 'is-sem'}" aria-pressed="${s.bairro === b.k && !!b.k}" ${b.k ? `onclick="maBairro('${jsq(gid)}','${jsq(b.k)}')"` : 'disabled'} title="${esc(b.nome)}: ${b.n}"><span class="mat-bairro-nome">${esc(b.nome)}</span><b>${b.n}</b><i style="--p:${Math.round(b.n * 100 / maxB)}%" aria-hidden="true"></i></button>`).join('')}
      ${bairros.length > LIM ? `<button type="button" class="mat-bairro-mais" onclick="maTodosBairros('${jsq(gid)}')">${s.todosBairros ? '▲ Mostrar menos' : `＋${bairros.length - LIM} ${bairros.length - LIM === 1 ? 'lugar' : 'lugares'}`}</button>` : ''}</div></section>` : ''}
    <p class="mat-pulso" aria-live="polite"><span>🗣️ <b>${vis.length}</b> ${vis.length === 1 ? 'atendimento' : 'atendimentos'}</span><span>💜 <b>${mulheresVis}</b> ${mulheresVis === 1 ? 'mulher' : 'mulheres'}</span>${s.tipo ? `<span class="mat-chip-${s.tipo}">${TIPOS_MA[s.tipo].ico} ${esc(TIPOS_MA[s.tipo].nome)}</span>` : ''}${temFiltro(s) ? `<button type="button" onclick="maLimpar('${jsq(gid)}')">✕ Limpar filtros</button>` : ''}</p>
    <section class="mat-lista">${vis.map(r => card(gid, r, !s.tipo)).join('') || `<p class="mu-empty">${vazio}</p>`}</section>
    <footer class="mat-rodape"><button type="button" onclick="maFichas()">👩 Mulheres cadastradas</button><button type="button" onclick="maClassico('${jsq(gid)}')">▦ Ver em itens (modo clássico)</button></footer>
  </div>`);
  const b = document.getElementById('mat-busca'); if (s.focus && b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); s.focus = false; }
}
function card(gid, r, comTipo) {
  const t = r._tipo, T = TIPOS_MA[t], m = dataDe(r).match(/^(\d{4})-(\d{2})-(\d{2})/), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  const obs = String(r.observacao || '').trim();
  return `<article class="mat-card ${t ? 'mat-' + t : ''}" data-id="${esc(r.id)}">
    <button type="button" class="mat-card-main" onclick="maVer('${jsq(gid)}','${jsq(r.id)}')" aria-label="${esc(`${T ? T.nome : 'Atendimento'}, ${dBR(dataDe(r))}: ${r.description || ''}`)}">
      <span class="mat-folha" aria-hidden="true"><small>${d ? MES3[d.getMonth()] : '—'}</small><b>${d ? d.getDate() : '?'}</b><i>${d ? SEM[d.getDay()] : ''}</i></span>
      <span class="mat-card-txt">${comTipo ? `<span class="mat-tipo">${T ? `${T.ico} ${esc(T.nome)}` : '🗣️ Atendimento'}</span>` : ''}<b>${esc(r.description || 'Sem nome')}</b>
        ${obs ? `<small>${esc(obs.length > 140 ? obs.slice(0, 137) + '…' : obs)}</small>` : ''}
        <span class="mat-chips">${r._bairro ? `<em>📍 ${esc(r._bairro)}</em>` : '<em class="is-amber">📍 sem bairro</em>'}${fichaDe(r) ? '' : ef(r)._mulher_id ? '' : '<em class="is-amber">sem ficha ligada</em>'}</span></span>
    </button>
  </article>`;
}
window.maTipo = (gid, t) => { st[gid].tipo = st[gid].tipo === t ? '' : t; desenhar(gid); };
window.maPeriodo = (gid, p) => { st[gid].per = p; desenhar(gid); };
window.maBairro = (gid, k) => { st[gid].bairro = st[gid].bairro === k ? '' : k; desenhar(gid); };
window.maTodosBairros = gid => { st[gid].todosBairros = !st[gid].todosBairros; desenhar(gid); };
window.maLimpar = gid => { Object.assign(st[gid], {tipo: '', per: 'tudo', bairro: '', q: ''}); desenhar(gid); };
let buscaT; window.maBusca = (gid, q) => { clearTimeout(buscaT); buscaT = setTimeout(() => { st[gid].q = q; st[gid].focus = true; desenhar(gid); }, 220); };
window.maFichas = () => { const c = (S().secs || []).find(g => Number(ef(g).mulher_cadastro) === 1 || ef(g).mulher_cadastro === true); if (c) window.openActivity(c.id); else toast('Seu login não tem acesso a Mulheres cadastradas.', 'error'); };

// ════════════ LANÇAMENTO (novo / editar) ════════════
// A mulher atendida usa a lista de js/mulher-atendimentos.js (mulherAtendDecorar / mulherAtendAntesSalvar): ela procura
// "#modal-ov .form-grid" e "#it-name", que este formulário tem.
window.maNovo = (gid, tipo) => abrirForm(gid, TIPOS_MA[tipo] ? tipo : (st[gid]?.tipo || ''), null);
window.maEditar = (gid, id) => { const r = atendimentos(gid).find(x => String(x.id) === String(id)); if (r) abrirForm(gid, r._tipo, r); };
function abrirForm(gid, tipo, r) {
  const g = groupOf(gid); if (!can(g)) { toast('Seu login só pode ver este espaço.', 'error'); return; }
  if (!r && window.userCanCreateItems?.() === false) { toast('Seu usuário não tem permissão para criar lançamentos.', 'error', 7000); return; }
  const T = TIPOS_MA[tipo];
  const pill = t => `<label class="mat-pill mat-${t}"><input type="radio" name="mat-tipo" value="${t}" ${t === tipo ? 'checked' : ''} onchange="maTipoForm(this.value)"><span>${TIPOS_MA[t].ico} ${esc(TIPOS_MA[t].nome)}</span></label>`;
  const html = `<form class="mu-form mat-form" onsubmit="return false">
    <div class="mat-form-top" id="mat-form-top">${topoForm(tipo)}</div>
    <div class="form-grid mat-grid">
      <div class="form-group full" hidden><label for="it-name">Nome</label><input id="it-name" value="${esc(r?.description || '')}"></div>
      <div class="mu-f is-full"><span>Tipo de atendimento *</span><div class="mu-pills mat-pills" role="radiogroup" aria-label="Tipo de atendimento">${ORDEM_MA.map(pill).join('')}</div></div>
      <label class="mu-f"><span>Data do atendimento *</span><input type="date" id="mat-data" value="${esc(r ? dataDe(r) : hojeIso())}"></label>
      <label class="mu-f"><span>Bairro ou distrito *</span><input type="text" id="mat-bairro" data-mb="1" data-mb-req="1" aria-required="true" autocomplete="off" value="${esc(r ? bairroDe(r) : '')}" placeholder="ex.: Centro, Rio da Barra…"></label>
      <label class="mu-f is-full"><span>Anotações do atendimento</span><textarea id="mat-obs" rows="4" placeholder="O que foi tratado, combinados e próximos passos">${esc(r?.observacao || '')}</textarea></label>
    </div>
    <div class="mu-f is-full mat-anexo">${window.anexoFormHtml?.('item', r, gid) || ''}</div>
    <div class="mu-foot"><button type="button" class="btn-action" onclick="${r ? `maVer('${jsq(gid)}','${jsq(r.id)}')` : 'closeModal()'}">Cancelar</button>
      <button type="button" class="btn-action primary" id="mat-salvar" onclick="maSalvar('${jsq(gid)}','${jsq(r?.id || '')}')">💾 ${r ? 'Salvar' : 'Registrar atendimento'}</button></div>
  </form>`;
  window.openModal(`${T ? T.ico : '🗣️'} ${r ? 'Editar atendimento' : 'Novo atendimento'}`, 'Secretaria da Mulher · Atendimentos', html);
  window.mulherAtendDecorar?.(g, r, false);
  // o bairro vem da ficha da mulher escolhida (se ainda estiver vazio)
  const box = document.getElementById('ma-escolhida');
  if (box) new MutationObserver(() => preencherBairro()).observe(box, {childList: true, subtree: true});
  preencherBairro();
}
function topoForm(tipo) {
  const T = TIPOS_MA[tipo];
  if (!T) return '<span aria-hidden="true">🗣️</span><div><b>Novo atendimento</b><small>Escolha o tipo de atendimento abaixo.</small></div>';
  return `<span aria-hidden="true">${T.ico}</span><div><b>${esc(T.nome)}</b><small>${T.ficha ? 'Registro simples por enquanto: a ficha própria deste atendimento entra assim que o modelo chegar.' : 'Os dados ficam só com quem tem acesso à Secretaria da Mulher.'}</small></div>`;
}
window.maTipoForm = t => { const el = document.getElementById('mat-form-top'); if (el) el.innerHTML = topoForm(t); };
function preencherBairro() {
  const inp = document.getElementById('mat-bairro'), id = document.getElementById('ma-id')?.value;
  if (!inp || inp.value.trim() || !id) return;
  const f = (S().items || []).find(i => i.id === id), b = bairroDe(f);
  if (b) { inp.value = padrao(b); inp.title = 'Veio da ficha dela em Mulheres cadastradas'; }
}
window.maSalvar = async function (gid, id) {
  const g = groupOf(gid), btn = document.getElementById('mat-salvar'); if (!g || !btn) return;
  const tipo = document.querySelector('input[name="mat-tipo"]:checked')?.value;
  if (!TIPOS_MA[tipo]) { toast('Escolha o tipo: Psicoterapia, Orientação jurídica ou Acompanhamento social.', 'error'); document.querySelector('input[name="mat-tipo"]')?.focus(); return; }
  const data = document.getElementById('mat-data')?.value || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { toast('Informe a data do atendimento.', 'error'); document.getElementById('mat-data')?.focus(); return; }
  preencherBairro();
  let bairro = String(document.getElementById('mat-bairro')?.value || '').trim().replace(/\s+/g, ' ');
  if (!bairro) { toast('Informe o bairro ou o distrito onde ela mora. É obrigatório.', 'error', 6000); document.getElementById('mat-bairro')?.focus(); return; }
  // grafia padronizada pela lista comum de bairros e distritos (Centro = centro = CENTRO)
  if (window.mbPadronizar) bairro = padrao(bairro);
  else { const igual = bairrosConhecidos(gid).find(b => bairroChave(b) === bairroChave(bairro)); if (igual) bairro = igual; }
  if (!bairro) { toast('Informe o bairro ou o distrito onde ela mora. É obrigatório.', 'error', 6000); document.getElementById('mat-bairro')?.focus(); return; }
  document.getElementById('mat-bairro').value = bairro;
  // escolhe a mulher (ou cria a ficha nova) só depois de tudo conferido
  if (window.mulherAtendAntesSalvar && await window.mulherAtendAntesSalvar(g, false, id) === false) return;
  const nome = String(document.getElementById('it-name')?.value || '').trim();
  const mulherId = document.getElementById('ma-id')?.value || '';
  if (!nome) { toast('Escolha a mulher atendida na lista (ou cadastre uma nova).', 'error'); return; }
  const r = id ? (S().items || []).find(x => String(x.id) === String(id)) : null;
  const base = r ? ef(r) : {};
  const extra = {...base, [CAMPO_TIPO]: TIPOS_MA[tipo].nome, [CAMPO_BAIRRO]: bairro};
  if (mulherId) extra._mulher_id = mulherId;
  const T = TIPOS_MA[tipo];
  const dados = {description: nome, observacao: String(document.getElementById('mat-obs')?.value || '').trim(), start_date: data, extra_fields: extra,
    item_icon: T.ico, item_color: T.cor, concluded: 1, status: 'concluido', conclusion_date: data, updated_at: window.serverTimestamp()};
  btn.disabled = true;
  try {
    let iid = id;
    if (r) await window.updateDoc(window.doc(window.db, 'items', id), dados);
    else {
      const res = await window.addDoc(window.collection(window.db, 'items'), {...dados, atividade_id: gid, secretaria_id: g.demanda_secretaria_id || null, responsaveis: '', order_num: (S().items || []).filter(i => i.atividade_id === gid).length, created_at: window.serverTimestamp()});
      iid = res.id;
    }
    await window.anexoDepoisDeSalvar?.('item', iid, gid);
    await bairroNaFicha(mulherId, bairro);
    await window.loadData(); window.closeModal();
    toast(`${T.ico} ${r ? 'Atendimento atualizado!' : `Atendimento de ${T.nome.toLowerCase()} registrado para ${nome}.`}`, 'success');
    if (document.querySelector(`.mat[data-gid="${CSS.escape(gid)}"]`)) desenhar(gid);
  } catch (err) { btn.disabled = false; toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

/** Ficha da mulher sem bairro ganha o bairro informado no atendimento (nunca troca um bairro que já existe). */
async function bairroNaFicha(mid, bairro) {
  const f = mid && (S().items || []).find(i => i.id === mid);
  if (!f || bairroDe(f) || !bairro) return;
  try { const e = {...ef(f), [CAMPO_BAIRRO]: bairro}; await window.updateDoc(window.doc(window.db, 'items', f.id), {extra_fields: e, updated_at: window.serverTimestamp()}); f.extra_fields = e; }
  catch (_) { /* a ficha fica como estava; o atendimento já foi salvo */ }
}

// ════════════ VER UM ATENDIMENTO ════════════
window.maVer = function (gid, id) {
  const r = atendimentos(gid).find(x => String(x.id) === String(id)); if (!r) return;
  const T = TIPOS_MA[r._tipo], ed = can(groupOf(gid)), f = fichaDe(r), m = dataDe(r).match(/^(\d{4})-(\d{2})-(\d{2})/), d = m && new Date(+m[1], +m[2] - 1, +m[3]);
  const cadGid = f?.atividade_id;
  const html = `<div class="mat-ver ${r._tipo ? 'mat-' + r._tipo : ''}">
    <div class="mat-ver-top"><span class="mat-folha" aria-hidden="true">${d ? `<small>${MES3[d.getMonth()]}</small><b>${d.getDate()}</b><i>${SEM[d.getDay()]}</i>` : '<b>?</b>'}</span>
      <div><span class="mat-tipo">${T ? `${T.ico} ${esc(T.nome)}` : '🗣️ Atendimento'}</span><b class="mat-ver-nome">${esc(r.description || 'Sem nome')}</b><small>${esc(dBR(dataDe(r)))}${r._bairro ? ' · 📍 ' + esc(r._bairro) : ''}</small></div></div>
    <div class="mat-ver-acoes">${ed ? `<button type="button" class="btn-action primary" onclick="maEditar('${jsq(gid)}','${jsq(id)}')">✏️ Editar</button>` : ''}
      ${f && cadGid && window.mulherVer ? `<button type="button" class="btn-action" onclick="closeModal();openActivity('${jsq(cadGid)}');setTimeout(()=>mulherVer('${jsq(cadGid)}','${jsq(f.id)}'),80)">👩 Ficha dela</button>` : ''}
      <button type="button" class="btn-action" onclick="maPdfUm('${jsq(gid)}','${jsq(id)}')">📄 PDF</button>${window.anexoSlot?.('item', id) || ''}
      ${ed && window.userCanDeleteItems?.() !== false ? `<button type="button" class="btn-action mu-del" onclick="maApagar('${jsq(gid)}','${jsq(id)}')">🗑️ Apagar</button>` : ''}</div>
    <section class="sl-sec mat-sec"><dl>
      <dt>Tipo de atendimento</dt><dd>${esc(T ? T.nome : val(r, CAMPO_TIPO) || 'Não informado')}</dd>
      <dt>Data</dt><dd>${esc(dBR(dataDe(r)) || 'Não informada')}</dd>
      <dt>Bairro ou distrito</dt><dd>${esc(r._bairro || 'Não informado')}</dd>
      ${r.observacao ? `<dt>Anotações</dt><dd class="mat-obs">${esc(r.observacao)}</dd>` : ''}
    </dl></section>
    <div class="mu-foot"><button type="button" class="btn-action" onclick="closeModal()">Fechar</button></div></div>`;
  window.openModal(`${T ? T.ico : '🗣️'} ${T ? T.nome : 'Atendimento'}`, 'Secretaria da Mulher · Atendimentos', html);
  window.anexosHidratar?.();
};
window.maApagar = async function (gid, id) {
  if (!confirm('Apagar este atendimento? Ele vai para a lixeira e pode ser restaurado. A ficha da mulher não é apagada.')) return;
  const r = (S().items || []).find(x => String(x.id) === String(id));
  try { await window.deleteDoc(window.doc(window.db, 'items', id), r ? {record: r} : {}); await window.loadData(); window.closeModal(); toast('🗑️ Atendimento enviado para a lixeira.', 'success'); desenhar(gid); }
  catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

// ════════════ PDF: o "Relatório de demandas" do site (timbre da Prefeitura) com os filtros aplicados no topo ════════════
const optsPdf = (ids, label) => ({scope: 'todos', pickIds: ids, pickSubIds: null, filters: null, filterLabel: label,
  includeSubitems: true, includeDone: true, includeNotes: true, showCreated: false, showUpdated: false, actCov: true, actResp: true, itemCov: true, itemResp: true, subResp: true});
window.maPdf = gid => {
  const s = st[gid] || {}, vis = filtrar(gid, atendimentos(gid));
  if (!vis.length) { toast('Nenhum atendimento com esses filtros para o PDF.', 'error'); return; }
  return window.gerarPdfDemanda?.(gid, optsPdf(temFiltro(s) ? new Set(vis.map(r => r.id)) : null, 'Filtros aplicados: ' + filtrosTxt(gid).join(' · ')));
};
window.maPdfUm = (gid, id) => { const r = atendimentos(gid).find(x => String(x.id) === String(id)); if (r) window.gerarPdfDemanda?.(gid, optsPdf(new Set([r.id]), `Atendimento de ${dBR(dataDe(r))}: ${r.description}${TIPOS_MA[r._tipo] ? ' · ' + TIPOS_MA[r._tipo].nome : ''}`)); };
/** Para o PEPE do site: abre a tela já no tipo e período pedidos e, se pedir, gera o PDF. */
window.maAbrir = function ({tipo = '', per = 'tudo', bairro = '', pdf = false} = {}) {
  const g = (S().secs || []).find(x => window.isMulherAtendGroup?.(x) && (S().isAdmin || window.userCanGroup?.(x, 'acesso')));
  if (!g) return false;
  st[g.id] = {tipo: TIPOS_MA[tipo] ? tipo : '', per: per || 'tudo', bairro: bairro ? bairroChave(bairro) : '', q: ''};
  window.openActivity(g.id);
  if (pdf) setTimeout(() => window.maPdf(g.id), 120);
  return true;
};
