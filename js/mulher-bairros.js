// 📍 BAIRRO OU DISTRITO OBRIGATÓRIO + CUIDADO POR BAIRRO na Secretaria da Mulher (Ricardo, 23/12/2026):
// "quando eu for preencher os lançamentos, qualquer um desses dentro da Secretaria da Mulher, o bairro é um campo
// obrigatório … se for um distrito, no campo bairro também vai o distrito" e "no relatório vai aparecer separado
// tudo direitinho por bairros. Me surpreenda".
//  • Campo único (qualquer <input data-mb>): lista com busca agrupada (bairros da cidade, distritos, povoados, zona
//    rural, outro município), aceita digitar um lugar novo e padroniza a grafia ("cohab" → "Vila da COHAB").
//    Usado na ficha das mulheres, na ocorrência (quando a ficha ainda não tem bairro), na Sala Lilás, no Veículo e na
//    janela de lançamento de TODOS os outros grupos da Secretaria da Mulher (gancho em openItemModal/saveItem).
//  • Obrigatório em todo lançamento novo; lançamento antigo sem bairro continua editável (fica marcado para completar).
//  • 📍 Cuidado por bairro (window.renderMulherBairros): constelação dos lugares, ranking com as cores de cada tipo de
//    lançamento, filtros (período, região, tipo), lista de cada bairro, "Completar bairros" e PDF com o timbre.
//    Cartão na Casa Lilás (window.mbCasaLilasCard). Dados e regras: js/mulher-bairros-dados.js (também no Telegram).
import {CAMPO_BAIRRO, ROTULO_BAIRRO, TIPOS_LUGAR, ORDEM_TIPOS, canonBairro, bairroEscrito, bairroPeloEndereco, opcoesBairro, normB, efB,
  grupoSemBairro, ehVeiculoB, ehSalaLilasB, ehCadastroB, lancamentosMulher, filtrarB, agruparB, fraseB, lerPedidoBairros} from './mulher-bairros-dados.js?v=6dd94f04';

const W = window, D = document;
const S = () => W.S || {};
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const arg = s => esc(JSON.stringify(String(s ?? '')));
const toast = (m, t = 'info', ms) => W.toast?.(m, t, ms);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const reduz = () => W.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ── a Secretaria da Mulher e os seus grupos ──
export const mulherSec = () => W.mulherSecretariaId?.() || (S().secretarias || []).find(s => /secretaria da mulher/i.test(s.name || ''))?.id || '';
/** O grupo é da Secretaria da Mulher e pede bairro? (o levantamento da rede é do município inteiro: não pede) */
export const pedeBairro = g => !!g && !!mulherSec() && g.demanda_secretaria_id === mulherSec() && !grupoSemBairro(g);
W.mbPedeBairro = pedeBairro;
const gruposMulher = () => (S().secs || []).filter(g => g.demanda_secretaria_id === mulherSec() && (S().isAdmin || W.userCanGroup?.(g, 'acesso')));
const podeEditar = g => !!g && (S().isAdmin || W.userCanGroup?.(g, 'editar'));

// ═════════════════════════════ 1. O CAMPO (lista com busca) ═════════════════════════════
const usados = () => { const sec = mulherSec(), gs = new Set((S().secs || []).filter(g => g.demanda_secretaria_id === sec).map(g => String(g.id)));
  const its = (S().items || []).filter(i => gs.has(String(i.atividade_id))), ids = new Set(its.map(i => String(i.id)));
  return [...its, ...(S().subitems || []).filter(s => ids.has(String(s.item_id)))].map(bairroEscrito).filter(Boolean); };

/** HTML do campo. o = {id, valor, efKey (vira data-ef-key), mk (vira data-mk), req, dica, rotulo} */
export function campoHtml(o = {}) {
  const id = o.id || 'mb-' + Math.random().toString(36).slice(2, 8);
  const v = o.valor ? (canonBairro(o.valor)?.nome || o.valor) : '';
  return `<label class="mb-campo ${o.cls || ''}" for="${esc(id)}"><span class="mb-rot">📍 ${esc(o.rotulo || ROTULO_BAIRRO)}${o.req ? ' *' : ''}</span>
    <input type="text" id="${esc(id)}" data-mb="1" ${o.req ? 'data-mb-req="1" aria-required="true"' : ''} ${o.efKey ? `data-ef-key="${esc(o.efKey)}"` : ''} ${o.mk ? `data-mk="${esc(o.mk)}"` : ''}
      value="${esc(v)}" autocomplete="off" spellcheck="false" placeholder="Toque e escolha o bairro, distrito ou povoado" role="combobox" aria-expanded="false" aria-autocomplete="list">
    <small class="mb-dica">${esc(o.dica || 'Mora num distrito ou povoado? Escolha o distrito. Não achou? Digite o nome e toque em “usar”.')}</small></label>`;
}
W.mbCampoHtml = campoHtml;

let pop = null, alvo = null, ativo = -1, opcs = [];
function fechar() { if (pop) pop.hidden = true; if (alvo) alvo.setAttribute('aria-expanded', 'false'); alvo = null; ativo = -1; }
function posicionar() {
  if (!pop || !alvo || pop.hidden) return;
  const r = alvo.getBoundingClientRect(), vh = innerHeight, abaixo = vh - r.bottom - 8, acima = r.top - 8;
  const alto = Math.min(320, Math.max(abaixo, acima) - 4), emCima = abaixo < 200 && acima > abaixo;
  Object.assign(pop.style, {left: Math.max(6, Math.min(r.left, innerWidth - Math.max(r.width, 260) - 6)) + 'px', width: Math.max(r.width, 260) + 'px', maxHeight: alto + 'px',
    top: emCima ? '' : (r.bottom + 4) + 'px', bottom: emCima ? (vh - r.top + 4) + 'px' : ''});
}
function pintar() {
  if (!alvo) return;
  const q = normB(alvo.value), todas = opcoesBairro(usados());
  opcs = q ? todas.filter(o => o.chave.includes(q) || normB(o.nome).split(' ').some(p => p.startsWith(q))) : todas;
  const exato = opcs.find(o => normB(o.nome) === q), c = q ? canonBairro(alvo.value) : null;
  const novo = q && !exato && c && !c.lista ? c.nome : '';
  let html = '', tipo = '', i = 0;
  for (const o of opcs) {
    if (o.tipo !== tipo) { tipo = o.tipo; html += `<li class="mb-grp" role="presentation">${TIPOS_LUGAR[tipo].ico} ${esc(TIPOS_LUGAR[tipo].nome)}</li>`; }
    html += `<li role="option" id="mb-op-${i}" data-i="${i}" class="${i === ativo ? 'on' : ''}" aria-selected="${i === ativo}">${esc(o.nome)}</li>`; i++;
  }
  if (novo) html += `<li role="option" id="mb-op-${i}" data-i="${i}" data-novo="${esc(novo)}" class="mb-novo ${i === ativo ? 'on' : ''}">＋ Usar “${esc(novo)}” (lugar novo)</li>`;
  if (!html) html = '<li class="mb-vazio" role="presentation">Nenhum lugar com esse nome. Continue digitando.</li>';
  pop.innerHTML = html; pop.hidden = false; alvo.setAttribute('aria-expanded', 'true');
  if (ativo >= 0) alvo.setAttribute('aria-activedescendant', 'mb-op-' + ativo); else alvo.removeAttribute('aria-activedescendant');
  posicionar();
}
function escolher(nome) {
  if (!alvo) return;
  const el = alvo; el.value = nome; el.classList.remove('mb-erro'); el.removeAttribute('aria-invalid');
  el.closest('.mb-campo')?.classList.remove('is-falta');
  el.dispatchEvent(new Event('input', {bubbles: true})); el.dispatchEvent(new Event('change', {bubbles: true}));
  fechar();
}
function abrir(el) {
  if (!pop) {
    pop = D.createElement('ul'); pop.className = 'mb-pop'; pop.setAttribute('role', 'listbox'); pop.hidden = true; D.body.appendChild(pop);
    // pointerdown (e não click): escolhe antes do campo perder o foco
    pop.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-i]'); if (!li) return; e.preventDefault(); escolher(li.dataset.novo || opcs[+li.dataset.i]?.nome || ''); });
    addEventListener('scroll', posicionar, true); addEventListener('resize', posicionar);
  }
  alvo = el; ativo = -1; pintar();
}
/** Grafia padronizada ao sair do campo ("cohab" → "Vila da COHAB"; nome novo com letras maiúsculas certinhas). */
export const padronizar = v => { const c = canonBairro(v); return c ? c.nome : ''; };
D.addEventListener('focusin', e => { const el = e.target.closest?.('input[data-mb]'); if (el) abrir(el); });
D.addEventListener('input', e => { if (e.target === alvo && e.isTrusted !== false) { ativo = -1; pintar(); } });
D.addEventListener('focusout', e => {
  const el = e.target.closest?.('input[data-mb]'); if (!el) return;
  setTimeout(() => { if (D.activeElement === el) return; const p = padronizar(el.value); if (p !== el.value) { el.value = p; el.dispatchEvent(new Event('change', {bubbles: true})); } if (alvo === el) fechar(); }, 120);
});
D.addEventListener('keydown', e => {
  if (!alvo || e.target !== alvo || pop?.hidden) return;
  const n = pop.querySelectorAll('li[data-i]').length;
  if (e.key === 'ArrowDown') { e.preventDefault(); ativo = Math.min(n - 1, ativo + 1); pintar(); pop.querySelector('li.on')?.scrollIntoView({block: 'nearest'}); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(0, ativo - 1); pintar(); pop.querySelector('li.on')?.scrollIntoView({block: 'nearest'}); }
  else if (e.key === 'Enter' && ativo >= 0) { e.preventDefault(); const li = pop.querySelector(`li[data-i="${ativo}"]`); escolher(li?.dataset.novo || opcs[ativo]?.nome || ''); }
  else if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
});

/** Confere os campos obrigatórios dentro de root. Devolve true (tudo certo) ou false (avisa e põe o foco no que falta). */
export function conferir(root = D) {
  const falta = [...root.querySelectorAll('input[data-mb][data-mb-req]')].find(el => !el.closest('[hidden][data-se]') && !padronizar(el.value));
  root.querySelectorAll('input[data-mb]').forEach(el => { const p = padronizar(el.value); if (p) el.value = p; });
  if (!falta) return true;
  falta.classList.add('mb-erro'); falta.setAttribute('aria-invalid', 'true'); falta.closest('.mb-campo')?.classList.add('is-falta');
  toast('📍 Informe o bairro ou distrito (é obrigatório nos lançamentos da Secretaria da Mulher).', 'error', 6000);
  const passo = falta.closest('[data-passo][hidden]'); if (passo) W.slPasso?.(+passo.dataset.passo); // ficha em passos (Sala Lilás)
  falta.scrollIntoView?.({block: 'center', behavior: reduz() ? 'auto' : 'smooth'}); setTimeout(() => falta.focus(), 60);
  return false;
}
W.mbConferir = conferir;
W.mbPadronizar = padronizar;

// ═════════════════════════════ 2. A JANELA GENÉRICA DE LANÇAMENTO ═════════════════════════════
const fichaDe = id => (S().items || []).find(i => String(i.id) === String(id));
let modalSt = null;
/** Chamado por openItemModal (depois de mulherAtendDecorar): põe o campo no topo dos lançamentos da Secretaria da Mulher. */
W.mbDecorarModal = function (sec, it, isSub, parentId) {
  modalSt = null;
  if (!pedeBairro(sec)) return;
  const box = D.querySelector('#modal-ov .form-grid'); if (!box) return;
  const proprio = it ? bairroEscrito(it) : '';
  let herdado = '';
  if (!proprio && isSub) { const pai = (S().subitems || []).find(s => s.id === (it?.parent_id || parentId)) || fichaDe(it?.item_id || parentId); herdado = pai ? bairroEscrito(pai) : ''; }
  if (!proprio && !herdado) { const f = fichaDe(efB(it)._mulher_id); herdado = f ? bairroEscrito(f) : ''; }
  modalSt = {novo: !it, sec};
  // o grupo já tinha um campo personalizado de bairro? vira este mesmo campo (sem repetir)
  const ja = [...box.parentElement.querySelectorAll('[data-ef-key]')].find(el => /^bairro\b/.test(normB(el.dataset.efKey).toLowerCase()));
  if (ja && ja.tagName === 'INPUT') { ja.setAttribute('data-mb', '1'); if (!it) ja.setAttribute('data-mb-req', '1'); ja.dataset.efKey = CAMPO_BAIRRO; return; }
  const html = `<div class="form-group full mb-no-modal">${campoHtml({id: 'it-bairro', valor: proprio || herdado, efKey: CAMPO_BAIRRO, req: !it || !!proprio,
    dica: !it ? undefined : !proprio ? 'Este lançamento é antigo e ainda está sem bairro. Complete se souber.' : undefined})}</div>`;
  const ma = D.getElementById('ma');
  if (ma) ma.insertAdjacentHTML('afterend', html); else box.insertAdjacentHTML('afterbegin', html);
  if (it && !proprio && !herdado) D.querySelector('#modal-ov .mb-no-modal .mb-campo')?.classList.add('is-falta');
  // atendimento: escolheu a mulher → o bairro da ficha dela entra no campo (se ainda estiver vazio)
  if (ma) { const ov = D.getElementById('modal-ov'), sync = () => setTimeout(() => { const el = D.getElementById('it-bairro'), f = fichaDe(D.getElementById('ma-id')?.value), b = f && bairroEscrito(f);
    if (el && b && !el.value.trim()) { el.value = padronizar(b); el.closest('.mb-campo')?.classList.remove('is-falta'); } }, 60);
    ov?.addEventListener('click', sync); ov?.addEventListener('keyup', sync); }
};
/** Chamado por saveItem antes de gravar. false = não salva. */
W.mbAntesSalvar = async function (group) {
  if (!pedeBairro(group)) return true;
  const el = D.getElementById('it-bairro') || D.querySelector('#modal-ov input[data-mb]'); if (!el) return true;
  // atendimento: sem bairro digitado, usa o da ficha da mulher escolhida
  if (!padronizar(el.value)) { const f = fichaDe(D.getElementById('ma-id')?.value); const b = f && bairroEscrito(f); if (b) el.value = padronizar(b); }
  return conferir(D.getElementById('modal-ov') || D);
};

// ═════════════════════════════ 3. CUIDADO POR BAIRRO (painel) ═════════════════════════════
const CORES = ['#7c3aed', '#db2777', '#0369a1', '#0f766e', '#b45309', '#4338ca', '#15803d', '#be123c', '#475569', '#a21caf'];
const COR_TIPO = {bairro: '#7c3aed', distrito: '#0f766e', povoado: '#b45309', rural: '#15803d', outro: '#475569', fora: '#0369a1'};
const PERIODOS = [['tudo', 'Todas as datas'], ['mes', 'Este mês'], ['mesp', 'Mês passado'], ['ano', 'Este ano'], ['anop', 'Ano passado'], ['int', '📅 Escolher datas']];
const st = {per: 'tudo', de: '', ate: '', tipos: [], cats: [], bairro: '', q: '', aberto: '', completar: false};
function periodo() {
  const h = new Date(), y = h.getFullYear(), m = h.getMonth();
  if (st.per === 'mes') return {from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0))};
  if (st.per === 'mesp') return {from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0))};
  if (st.per === 'ano') return {from: `${y}-01-01`, to: `${y}-12-31`};
  if (st.per === 'anop') return {from: `${y - 1}-01-01`, to: `${y - 1}-12-31`};
  if (st.per === 'int') return {from: st.de || '', to: st.ate || ''};
  return {};
}
const rotuloPer = () => { const p = periodo(); if (st.per === 'int') return p.from || p.to ? `${p.from ? dBR(p.from) : 'início'} a ${p.to ? dBR(p.to) : 'hoje'}` : 'todas as datas';
  return PERIODOS.find(x => x[0] === st.per)?.[1].replace('📅 ', '') || 'Todas as datas'; };
/** Os filtros aplicados, com os nomes da tela (vão no topo da tela e do PDF). */
export function filtrosTexto() {
  return [`Período: ${rotuloPer()}`, `Região: ${st.tipos.length ? st.tipos.map(t => t === 'sem' ? 'Sem bairro' : TIPOS_LUGAR[t].nome).join(', ') : 'todas'}`,
    `Tipo de lançamento: ${st.cats.length ? st.cats.join(', ') : 'todos'}`, st.bairro ? `Bairro: ${st.bairro === '∅' ? 'sem bairro' : st.bairro}` : ''].filter(Boolean);
}
const dados = () => ({grupos: gruposMulher(), items: S().items || [], subitems: S().subitems || []});
export const todosLancamentos = () => lancamentosMulher(dados(), mulherSec());
const filtrados = (semBairro = false) => filtrarB(todosLancamentos(), {...periodo(), tipos: st.tipos, cats: st.cats, bairro: semBairro ? '' : st.bairro});

/** Constelação: a cidade no meio (os bairros), os distritos e povoados em volta; o tamanho é o número de lançamentos. */
function constelacao(bairros) {
  const cidade = bairros.filter(b => b.tipo === 'bairro'), fora = bairros.filter(b => b.tipo !== 'bairro');
  if (!bairros.length) return '';
  const max = Math.max(...bairros.map(b => b.total)), R = n => 9 + 26 * Math.sqrt(n / max), Wd = 640, Hd = 420, cx = Wd / 2, cy = Hd / 2;
  const bolha = (b, x, y) => { const r = R(b.total), sel = normB(st.bairro) === normB(b.nome);
    return `<g class="mb-bolha ${sel ? 'is-sel' : ''}" tabindex="0" role="button" aria-label="${esc(`${b.nome}: ${b.total} lançamento${b.total === 1 ? '' : 's'}`)}" data-b="${esc(b.nome)}" style="--d:${(x + y) % 7 / 2}s">
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${COR_TIPO[b.tipo]}" fill-opacity="${sel ? .95 : .78}"/>
      <text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" class="mb-bn">${b.total}</text>
      <text x="${x.toFixed(1)}" y="${(y + r + 13).toFixed(1)}" class="mb-bl">${esc(b.nome.length > 18 ? b.nome.slice(0, 17) + '…' : b.nome)}</text></g>`; };
  // cidade: espiral dourada dentro do círculo central
  const cid = cidade.map((b, i) => { const a = i * 2.39996, d = i ? 26 + 21 * Math.sqrt(i) : 0; return bolha(b, cx + Math.cos(a) * Math.min(d, 120), cy + Math.sin(a) * Math.min(d, 110) * .78); }).join('');
  const orb = fora.map((b, i) => { const a = -Math.PI / 2 + (i + .5) * 2 * Math.PI / fora.length; return bolha(b, cx + Math.cos(a) * 262, cy + Math.sin(a) * 168); }).join('');
  return `<figure class="mb-const"><svg viewBox="0 0 ${Wd} ${Hd}" role="group" aria-label="Constelação do cuidado: cada bolha é um lugar; quanto maior, mais lançamentos">
    <defs><radialGradient id="mbCid" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f5f0ff"/><stop offset="1" stop-color="#ede9fe" stop-opacity=".35"/></radialGradient></defs>
    <ellipse cx="${cx}" cy="${cy}" rx="262" ry="168" class="mb-orbita"/>
    <ellipse cx="${cx}" cy="${cy}" rx="150" ry="122" fill="url(#mbCid)" class="mb-cidade"/>
    <text x="${cx}" y="${cy - 128}" class="mb-cidade-t">🏙️ Sertânia · cidade</text>
    ${orb}${cid}</svg>
    <figcaption>${ORDEM_TIPOS.filter(t => bairros.some(b => b.tipo === t)).map(t => `<span><i style="background:${COR_TIPO[t]}"></i>${esc(TIPOS_LUGAR[t].nome)}</span>`).join('')}<span class="mb-cap-d">Toque numa bolha para ver o lugar</span></figcaption></figure>`;
}

function linhaBairro(b, cats, max) {
  const sel = normB(st.bairro) === normB(b.nome);
  const barra = cats.filter(c => b.cats[c]).map(c => `<i style="width:${(b.cats[c] * 100 / max).toFixed(2)}%;background:${CORES[cats.indexOf(c) % CORES.length]}" title="${esc(`${c}: ${b.cats[c]}`)}"></i>`).join('');
  return `<li class="${sel ? 'is-sel' : ''}"><button type="button" onclick="mbBairro(${arg(b.nome)})" aria-pressed="${sel}">
    <span class="mb-rk-n"><b>${esc(b.nome)}</b><small style="--c:${COR_TIPO[b.tipo]}">${TIPOS_LUGAR[b.tipo].ico} ${esc(TIPOS_LUGAR[b.tipo].um)}${b.mulheres ? ` · ${b.mulheres} mulher${b.mulheres === 1 ? '' : 'es'}` : ''}</small></span>
    <span class="mb-rk-bar" aria-hidden="true">${barra}</span><span class="mb-rk-t">${b.total}</span></button></li>`;
}
const abreRegistro = l => {
  const cad = gruposMulher().find(ehCadastroB);
  if (l.mulherId && cad && String(l.grupoId) === String(cad.id)) return `mulherVer(${arg(cad.id)},${arg(l.mulherId)})`;
  if (ehSalaLilasB({name: l.grupo, extra_fields: (S().secs || []).find(g => g.id === l.grupoId)?.extra_fields}) && W.slVer) return `slVer(${arg(l.grupoId)},${arg(l.paiId || l.id)})`;
  return `openActivity(${arg(l.grupoId)})`;
};
function listaDoBairro(lista) {
  const ord = [...lista].sort((a, b) => b.data.localeCompare(a.data));
  return `<ol class="mb-lista">${ord.slice(0, 60).map(l => `<li><button type="button" onclick="${abreRegistro(l)}"><span class="mb-li-ico" aria-hidden="true">${l.ico}</span>
    <span><b>${esc(l.titulo)}</b><small>${esc(l.cat)}${l.data ? ' · ' + dBR(l.data) : ''}${l.bairro?.herdado ? ' · bairro da ficha' : ''}</small></span></button></li>`).join('')}</ol>${ord.length > 60 ? `<p class="mb-mais">e mais ${ord.length - 60}. O PDF traz todos.</p>` : ''}`;
}
function completarHtml(sem) {
  if (!sem.length) return '';
  const grupos = new Map((S().secs || []).map(g => [String(g.id), g]));
  const linhas = sem.slice(0, 40).map(l => {
    const e = efB(l.rec), sug = bairroPeloEndereco(e['Endereço'] || e['Endereço (rua e número)'] || e.Endereco || '', e.Zona), pode = podeEditar(grupos.get(String(l.grupoId)));
    return `<li data-id="${esc(l.id)}" data-tab="${esc(l.tabela)}"><div class="mb-cp-q"><b>${esc(l.titulo)}</b><small>${l.ico} ${esc(l.cat)}${e['Endereço'] ? ' · ' + esc(String(e['Endereço']).slice(0, 70)) : ''}</small></div>
      ${pode ? `<div class="mb-cp-r">${campoHtml({id: 'mbc-' + l.id, valor: '', rotulo: 'Bairro ou distrito', dica: sug ? `Sugestão pelo endereço: ${sug.nome}` : ' '})}
        ${sug ? `<button type="button" class="mb-sug" onclick="mbUsarSugestao(${arg(l.id)},${arg(sug.nome)})">✨ ${esc(sug.nome)}</button>` : ''}
        <button type="button" class="mb-cp-ok" onclick="mbCompletar(${arg(l.id)},${arg(l.tabela)})">✓ Salvar</button></div>` : '<small class="mb-cp-sem">Peça a quem cuida deste espaço para completar.</small>'}</li>`; }).join('');
  return `<section class="mb-painel mb-completar" id="mb-completar"><header><h2>🧩 Completar bairros</h2><small>${sem.length} lançamento${sem.length === 1 ? '' : 's'} sem bairro · um toque em cada</small></header>
    <ol class="mb-cp">${linhas}</ol>${sem.length > 40 ? `<p class="mb-mais">Mostrando 40 de ${sem.length}. Complete estes e os próximos aparecem.</p>` : ''}</section>`;
}

W.renderMulherBairros = function (opts = {}) {
  if (opts.bairro !== undefined) st.bairro = opts.bairro;
  if (opts.completar) st.completar = true;
  const secId = mulherSec(), todos = filtrados(true), r = agruparB(todos);
  const daqui = st.bairro ? filtrarB(todos, {bairro: st.bairro}) : [];
  const max = Math.max(1, ...r.bairros.map(b => b.total));
  const catsAll = [...new Set(todosLancamentos().map(l => l.cat))];
  const sem = todos.filter(l => !l.bairro);
  const busca = normB(st.q), visiveis = busca ? r.bairros.filter(b => normB(b.nome).includes(busca)) : r.bairros;
  const chip = (on, txt, fn, n) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" onclick="${fn}">${txt}${n != null ? ` <b>${n}</b>` : ''}</button>`;
  W.setC(`<div class="mb" data-mb-tela>
    <section class="mb-hero">
      <button type="button" class="mb-voltar" onclick="renderMulherHome(${arg(secId)})">💜 Casa Lilás</button>
      <div class="mb-hero-txt"><h1>📍 Cuidado por bairro</h1><p>${esc(fraseB(r))}</p></div>
      <div class="mb-hero-act"><button type="button" class="mb-btn is-main" onclick="mbPdf()">📄 PDF</button>${sem.length ? `<button type="button" class="mb-btn" onclick="mbIrCompletar()">🧩 Completar ${sem.length}</button>` : ''}</div>
    </section>
    <p class="mb-filtros-ap" role="status">🔎 Filtros aplicados: ${esc(filtrosTexto().join(' · '))}</p>
    <section class="mb-filtros" aria-label="Filtros">
      <div class="mb-chips" role="group" aria-label="Período">${PERIODOS.map(([k, t]) => chip(st.per === k, t, `mbFiltro('per',${arg(k)})`)).join('')}</div>
      ${st.per === 'int' ? `<div class="mb-datas"><label>De <input type="date" value="${esc(st.de)}" onchange="mbFiltro('de',this.value)"></label><label>Até <input type="date" value="${esc(st.ate)}" onchange="mbFiltro('ate',this.value)"></label></div>` : ''}
      <div class="mb-chips" role="group" aria-label="Região">${chip(!st.tipos.length, 'Todas as regiões', `mbFiltro('tipos','')`)}${ORDEM_TIPOS.filter(t => r.porTipo[t] || st.tipos.includes(t)).map(t => chip(st.tipos.includes(t), `${TIPOS_LUGAR[t].ico} ${TIPOS_LUGAR[t].nome}`, `mbFiltro('tipos',${arg(t)})`, r.porTipo[t])).join('')}${sem.length || st.tipos.includes('sem') ? chip(st.tipos.includes('sem'), '🧩 Sem bairro', `mbFiltro('tipos','sem')`, sem.length) : ''}</div>
      <div class="mb-chips" role="group" aria-label="Tipo de lançamento">${chip(!st.cats.length, 'Todos os tipos', `mbFiltro('cats','')`)}${catsAll.map(c => chip(st.cats.includes(c), `<i class="mb-dot" style="background:${CORES[catsAll.indexOf(c) % CORES.length]}"></i>${esc(c)}`, `mbFiltro('cats',${arg(c)})`)).join('')}</div>
    </section>
    <section class="mb-pulso" aria-label="Números">
      ${[['🗂️', r.total, 'lançamentos'], ['📍', r.lugares, r.lugares === 1 ? 'lugar' : 'lugares'], ['🏙️', r.porTipo.bairro, 'na cidade'], ['🏡', r.comBairro - r.porTipo.bairro, 'distritos e zona rural'], ['🧩', r.sem, 'sem bairro']]
        .map(([i, n, l], k) => `<div class="mb-num ${k === 4 && n ? 'is-amber' : ''}"><span aria-hidden="true">${i}</span><b>${n}</b><small>${l}</small></div>`).join('')}
    </section>
    ${r.bairros.length ? `<div class="mb-duo">
      <section class="mb-painel">${constelacao(r.bairros)}</section>
      <section class="mb-painel mb-rank"><header><h2>🏆 Ranking dos lugares</h2><input type="search" class="mb-q" placeholder="🔎 Procurar bairro" value="${esc(st.q)}" oninput="mbBuscar(this.value)" aria-label="Procurar bairro"></header>
        <ol class="mb-rk">${visiveis.map(b => linhaBairro(b, catsAll, max)).join('') || '<li class="mb-vazio">Nenhum lugar com esse nome.</li>'}</ol>
        <p class="mb-leg">${catsAll.filter(c => r.cats.includes(c)).map(c => `<span><i style="background:${CORES[catsAll.indexOf(c) % CORES.length]}"></i>${esc(c)}</span>`).join('')}</p></section></div>`
      : `<section class="mb-painel mb-vazio-g"><span aria-hidden="true">🌸</span><p>${r.total ? 'Nenhum lançamento com bairro nesses filtros ainda. Complete os bairros abaixo e o mapa do cuidado aparece.' : 'Nenhum lançamento nesses filtros. Tente outro período.'}</p></section>`}
    ${st.bairro ? `<section class="mb-painel mb-sel" id="mb-sel"><header><h2>${st.bairro === '∅' ? '🧩 Sem bairro' : '📍 ' + esc(st.bairro)}</h2><small>${daqui.length} lançamento${daqui.length === 1 ? '' : 's'} · ${esc(rotuloPer())}</small>
      <span class="mb-sel-act"><button type="button" class="mb-btn" onclick="mbPdf()">📄 PDF deste lugar</button><button type="button" class="mb-btn" onclick="mbBairro('')">✕ Fechar</button></span></header>
      ${Object.entries(daqui.reduce((o, l) => (o[l.cat] = (o[l.cat] || 0) + 1, o), {})).map(([c, n]) => `<span class="mb-tag">${esc(c)}: <b>${n}</b></span>`).join('')}
      ${listaDoBairro(daqui)}</section>` : ''}
    ${completarHtml(sem)}
  </div>`);
  D.querySelectorAll('.mb-bolha').forEach(g => { const go = () => W.mbBairro(g.dataset.b); g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
  if (opts.rolar && st.bairro) D.getElementById('mb-sel')?.scrollIntoView({block: 'start', behavior: reduz() ? 'auto' : 'smooth'});
  if (st.completar) { st.completar = false; D.getElementById('mb-completar')?.scrollIntoView({block: 'start'}); }
};
W.mbFiltro = (k, v) => {
  if (k === 'per' || k === 'de' || k === 'ate') st[k] = v;
  else if (!v) st[k] = [];
  else st[k] = st[k].includes(v) ? st[k].filter(x => x !== v) : [...st[k], v];
  W.renderMulherBairros();
};
W.mbBairro = b => { st.bairro = st.bairro && normB(st.bairro) === normB(b) ? '' : b; W.renderMulherBairros({rolar: true}); };
let qT; W.mbBuscar = q => { clearTimeout(qT); qT = setTimeout(() => { st.q = q; W.renderMulherBairros(); const el = D.querySelector('.mb-q'); if (el) { el.focus(); el.setSelectionRange(q.length, q.length); } }, 200); };
W.mbIrCompletar = () => D.getElementById('mb-completar')?.scrollIntoView({block: 'start', behavior: reduz() ? 'auto' : 'smooth'});
W.mbUsarSugestao = (id, nome) => { const el = D.getElementById('mbc-' + id); if (el) { el.value = nome; el.dispatchEvent(new Event('change', {bubbles: true})); } };
W.mbCompletar = async function (id, tab) {
  const el = D.getElementById('mbc-' + id), nome = padronizar(el?.value);
  if (!nome) { el?.classList.add('mb-erro'); toast('Escolha o bairro ou distrito antes de salvar.', 'error'); el?.focus(); return; }
  const rec = (tab === 'items' ? S().items : S().subitems || []).find(r => String(r.id) === String(id)); if (!rec) return;
  const btn = el.closest('li')?.querySelector('.mb-cp-ok'); if (btn) { btn.disabled = true; btn.textContent = 'Salvando…'; }
  try {
    const extra = {...efB(rec), [CAMPO_BAIRRO]: nome};
    await W.updateDoc(W.doc(W.db, tab, id), {extra_fields: extra, updated_at: W.serverTimestamp()});
    rec.extra_fields = extra; rec[CAMPO_BAIRRO] = nome;
    toast(`📍 ${nome} salvo.`, 'success'); W.renderMulherBairros({completar: true});
  } catch (e) { toast('Não foi possível salvar: ' + (W.friendlyDbError?.(e) || e.message || e), 'error', 7000); if (btn) { btn.disabled = false; btn.textContent = '✓ Salvar'; } }
};
W.mbPdf = async function () {
  const todos = filtrados(true), lista = st.bairro ? filtrarB(todos, {bairro: st.bairro}) : todos;
  try { const m = await import('./mulher-bairros-pdf.js?v=cad6b735'); await m.gerarMulherBairrosPdf(lista, {filtros: filtrosTexto(), detalhe: !!st.bairro || lista.length <= 80, nome: st.bairro && st.bairro !== '∅' ? 'MULHER-BAIRRO-' + st.bairro : 'MULHER-CUIDADO-POR-BAIRRO'}); }
  catch (e) { console.error(e); toast('Não consegui gerar o PDF: ' + (e.message || e), 'error', 7000); }
};
/** Abre o painel já filtrado (Pepe do site: "atendimentos da mulher por bairro", "PDF do bairro Centro da mulher"). */
W.mbAbrir = function (o = {}) {
  if (!mulherSec() || !gruposMulher().length) { toast('Seu login não tem acesso aos lançamentos da Secretaria da Mulher.', 'error'); return false; }
  if (o.per) st.per = o.per; if (o.cats) st.cats = o.cats; if (o.tipos) st.tipos = o.tipos;
  st.bairro = o.bairro || '';
  W.closeModal?.(); W.renderMulherBairros({rolar: !!o.bairro, completar: !!o.completar});
  if (o.pdf) W.mbPdf();
  return true;
};

// ═════════════════════════════ 4. CARTÃO NA CASA LILÁS ═════════════════════════════
W.mbCasaLilasCard = function () {
  if (!mulherSec()) return '';
  const r = agruparB(todosLancamentos());
  if (!r.total) return '';
  const top = r.bairros.slice(0, 5), max = Math.max(1, ...top.map(b => b.total));
  return `<section class="mh-painel mb-card"><header><h2>📍 Cuidado por bairro</h2><small>${r.lugares} lugar${r.lugares === 1 ? '' : 'es'} · ${r.porTipo.bairro} na cidade · ${r.comBairro - r.porTipo.bairro} nos distritos e zona rural</small></header>
    <ol class="mb-mini">${top.map(b => `<li><button type="button" onclick="mbAbrir({bairro:${arg(b.nome)}})"><span>${esc(b.nome)}</span><i style="--w:${(b.total * 100 / max).toFixed(1)}%;--c:${COR_TIPO[b.tipo]}"></i><b>${b.total}</b></button></li>`).join('')}</ol>
    <div class="mb-card-act"><button type="button" class="mb-btn is-main" onclick="mbAbrir()">🗺️ Abrir o mapa do cuidado</button>${r.sem ? `<button type="button" class="mb-btn is-amber" onclick="mbAbrir({completar:true})">🧩 ${r.sem} sem bairro</button>` : ''}</div></section>`;
};

// ═════════════════════════════ 5. PEPE DO SITE ═════════════════════════════
// "atendimentos da mulher por bairro", "mapa do cuidado em pdf", "mulheres do bairro Centro este ano" (js/ajuda-relatorio.js
// chama estas três: lê a frase, monta os números do cartão e gera o PDF dentro do chat).
W.mbPepeLer = texto => (mulherSec() && gruposMulher().length ? lerPedidoBairros(texto) : null);
W.mbPepeDados = function (q, per) {
  const f = per && (per.from || per.to) ? {from: per.from || '', to: per.to || ''} : {};
  const todos = filtrarB(todosLancamentos(), f), lista = q.bairro ? filtrarB(todos, {bairro: q.bairro}) : todos;
  const rotPer = per?.label || 'todas as datas';
  const filtros = [`Período: ${rotPer}`, 'Região: todas', 'Tipo de lançamento: todos', q.bairro ? `Bairro: ${q.bairro}` : ''].filter(Boolean);
  return {lista, r: agruparB(lista), filtros, per: f, rotPer, cores: COR_TIPO};
};
W.mbPdfLista = async (lista, opts) => { const m = await import('./mulher-bairros-pdf.js?v=cad6b735'); return m.gerarMulherBairrosPdf(lista, opts); };
W.mbAbrirPeriodo = function (q, per) {
  if (per && (per.from || per.to)) { st.per = 'int'; st.de = per.from || ''; st.ate = per.to || ''; }
  return W.mbAbrir({bairro: q.bairro, completar: q.completar});
};
W.mbFrase = fraseB;
