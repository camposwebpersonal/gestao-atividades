// 🌺 SECRETARIA DA MULHER DE PERNAMBUCO · AÇÕES E EVENTOS · "Agenda" (pedido do Ricardo, 23/12/2026: "vai ter um layout
// exclusivo … cada lançamento vai ser o título do evento, local, data, hora, finalidade, público alvo, parceiros. Me surpreenda").
// O grupo (extra_fields.acoes_eventos_mulher = 1, ou o nome) deixa a tela genérica de itens/subitens e abre esta:
//  • Hibisco que floresce + frase da situação ("o próximo é …, em 5 dias, segunda 28/12 às 16h, no …").
//  • Destaque do PRÓXIMO evento com contagem regressiva, 🗺️ ver no mapa e 📅 pôr na agenda do celular (arquivo .ics).
//  • Linha do tempo por mês, cada evento um "ingresso" com a folhinha da data, hora, local, finalidade, público-alvo e
//    parceiros; os que já aconteceram ficam em "Já aconteceram", com o selo ✓ Realizado.
//  • Cada evento é um ITEM do grupo (título = título do item); campos em extra_fields; anexos, lixeira e busca seguem valendo.
//  • 📄 PDF no topo com o timbre e os filtros aplicados (o mesmo PDF que o PEPE do Telegram manda).
// O PEPE (site e Telegram) conhece esta tela: js/pepe-telas.js e js/ajuda-robo.js (id acoesmulher), Telegram acoes.ts.
import {CAMPOS_EV, efEv, valEv, bairroEv, porBairroEv, parceirosEv, tituloEv, dataEv, horaEv, horaBrEv, dataBrEv, situacaoEv, quandoEv, ordenarEv, resumoEv, fraseEv, diaSemanaEv, buscaEv, icsEv, ehGrupoAcoes, gerarAcoesMulherPdf} from './acoes-mulher-pdf.js?v=ae9687ba';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const S = () => window.S || {};
const groupOf = id => (S().secs || []).find(s => s.id === id);
const can = g => S().isAdmin || window.userCanGroup?.(g, 'editar');
const toast = (m, t, ms) => window.toast?.(m, t, ms);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const SEM3 = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const jsq = s => esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());

window.isAcoesMulherGroup = ehGrupoAcoes;

// ── dados ──
const eventos = gid => (S().items || []).filter(i => i.atividade_id === gid);
const achar = (gid, id) => eventos(gid).find(x => String(x.id) === String(id));
/** Parceiros que já apareceram nos eventos (sugestões no formulário). */
const parceirosConhecidos = gid => { const m = new Map(); eventos(gid).forEach(e => parceirosEv(e).forEach(p => m.set(norm(p), p))); return [...m.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')); };
/** Bairros e distritos para sugerir: os dos eventos já lançados + os distritos de Sertânia (js/regiao-local.js). */
const bairrosConhecidos = gid => { const m = new Map(); [...eventos(gid).map(bairroEv), 'Centro', ...(window.regiaoLocal?.DISTRITOS || [])].filter(Boolean).forEach(b => { if (!m.has(norm(b))) m.set(norm(b), b); }); return [...m.values()]; };
// ── 🚐 ligação com o Veículo da Secretaria da Mulher (Ricardo, 23/12/2026): "um botão para a pessoa adicionar o veículo que
// vai ser utilizado e automaticamente ele já aparece lá na parte de veículos". Quem cria a viagem é o próprio diário de bordo
// (js/veiculo-mulher.js: vmViagemDoEvento / vmViagensDoEvento / vmAbrirViagem), ligada pelo extra_fields._vm_evento_id.
const temVeiculo = () => typeof window.vmViagemDoEvento === 'function' && (S().secs || []).some(x => window.isVeiculoMulherGroup?.(x) && (S().isAdmin || window.userCanGroup?.(x, 'acesso')));
const viagensDoEvento = id => window.vmViagensDoEvento?.(id) || [];
const mapaUrl = local => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(local);

// ── filtros ──
const st = {};
const ABAS = {prox: ['🌺', 'Próximos'], feitos: ['✅', 'Já aconteceram'], tudo: ['🗓️', 'Todos']};
const naAba = (e, aba) => aba === 'tudo' || (aba === 'feitos' ? situacaoEv(e).s === 'passado' : situacaoEv(e).s !== 'passado');
function periodos(lista) {
  const meses = [...new Set(lista.map(e => dataEv(e).slice(0, 7)).filter(Boolean))].sort().reverse();
  return {meses, anos: [...new Set(meses.map(m => m.slice(0, 4)))]};
}
const rotuloPeriodo = p => p === 'tudo' ? 'todas as datas' : /^\d{4}$/.test(p) ? `ano de ${p}` : `${MESES[+p.slice(5, 7) - 1]} de ${p.slice(0, 4)}`;
function filtrar(gid, lista = eventos(gid)) {
  const s = st[gid], q = norm(s.q);
  return ordenarEv(lista.filter(e => naAba(e, s.aba) && (s.per === 'tudo' || dataEv(e).startsWith(s.per)) && (!s.bairro || norm(bairroEv(e)) === s.bairro || s.bairro === '~' && !bairroEv(e)) && (!q || buscaEv(e).includes(q))));
}
const nomeBairro = (gid, k) => k === '~' ? 'sem bairro informado' : (porBairroEv(eventos(gid)).find(b => norm(b.bairro) === k) || {}).bairro || k;
const filtrosTxt = gid => { const s = st[gid]; return [`Situação: ${ABAS[s.aba][1].toLowerCase()}`, `Período: ${rotuloPeriodo(s.per)}`, s.bairro && `Bairro: ${nomeBairro(gid, s.bairro)}`, s.q && `Busca: "${s.q}"`].filter(Boolean); };

// ════════════ TELA ════════════
window.renderAcoesMulher = function (gid) {
  if (!st[gid]) { const tem = eventos(gid).some(e => situacaoEv(e).s !== 'passado'); st[gid] = {aba: tem || !eventos(gid).length ? 'prox' : 'tudo', per: 'tudo', q: '', bairro: ''}; }
  desenhar(gid);
};
window.aeClassico = gid => { window.__aeClassico = gid; window.openActivity(gid); };

const hibisco = `<svg class="ae-flor" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs>
  <radialGradient id="aep" cx="50%" cy="85%" r="95%"><stop offset="0" stop-color="#9d174d"/><stop offset=".45" stop-color="#ec4899"/><stop offset="1" stop-color="#fbcfe8"/></radialGradient></defs>
  <g class="ae-petalas" transform="translate(100 100)">${[0, 72, 144, 216, 288].map(a => `<path d="M0 0 C -34 -18, -40 -70, 0 -84 C 40 -70, 34 -18, 0 0 Z" transform="rotate(${a})" fill="url(#aep)"/>`).join('')}</g>
  <g transform="translate(100 100)"><path d="M0 0 L 6 -46" stroke="#fde68a" stroke-width="3.2" stroke-linecap="round"/>${[[-3, -50], [6, -54], [11, -47], [2, -44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#fbbf24"/>`).join('')}<circle r="7" fill="#831843"/></g></svg>`;

function folha(iso, cls = 'ae-folha') {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return `<span class="${cls} is-sem" aria-hidden="true"><small>DATA</small><b>?</b><i>a definir</i></span>`;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return `<span class="${cls}" aria-hidden="true"><small>${MES3[d.getMonth()]}</small><b>${d.getDate()}</b><i>${SEM3[d.getDay()]}</i></span>`;
}
const selo = e => { const s = situacaoEv(e).s, q = quandoEv(e); return s === 'passado' ? '<span class="ae-selo is-feito">✓ Realizado</span>' : s === 'semdata' ? '<span class="ae-selo is-sem">⏳ data a definir</span>' : `<span class="ae-selo ${s === 'hoje' ? 'is-hoje' : ''}">${s === 'hoje' ? '🌟 é hoje' : '⏰ ' + esc(q)}</span>`; };

function destaque(gid, e) {
  const {s, dias: n} = situacaoEv(e), d = dataEv(e), h = horaBrEv(e), loc = String(valEv(e, 'Local') || '').trim();
  const grande = s === 'hoje' ? '<b>HOJE</b>' : n === 1 ? '<b>AMANHÃ</b>' : `<b>${n}</b><small>dias</small>`;
  return `<section class="ae-prox" aria-label="Próximo evento">
    <div class="ae-conta" aria-hidden="true"><span>${s === 'hoje' ? 'é' : 'faltam'}</span>${grande}</div>
    <div class="ae-prox-txt"><span class="ae-prox-rot">🌺 Próximo evento</span>
      <b class="ae-prox-tit">${esc(tituloEv(e))}</b>
      <span class="ae-prox-quando">🕓 ${esc(cap(diaSemanaEv(d)))}, ${esc(dataBrEv(d))}${h ? ' às ' + esc(h) : ''}</span>
      ${loc ? `<span class="ae-prox-loc">📍 ${esc(loc)}</span>` : ''}
      ${valEv(e, 'Finalidade') ? `<small class="ae-prox-fin">${esc(valEv(e, 'Finalidade'))}</small>` : ''}</div>
    <div class="ae-prox-acoes">
      <button type="button" class="ae-bt is-forte" onclick="aeVer('${jsq(gid)}','${jsq(e.id)}')">👁 Ver detalhes</button>
      <button type="button" class="ae-bt" onclick="aeAgenda('${jsq(gid)}','${jsq(e.id)}')">📅 Pôr na minha agenda</button>
      ${loc ? `<a class="ae-bt" href="${esc(mapaUrl(loc))}" target="_blank" rel="noopener noreferrer">🗺️ Ver no mapa</a>` : ''}
      ${botaoVeiculo(gid, e, 'ae-bt')}</div>
  </section>`;
}

/** Botão do veículo: "🚐 Adicionar o veículo" ou, se já tem viagem, "🚐 Viagem marcada" (abre no diário de bordo). */
function botaoVeiculo(gid, e, cls) {
  if (!temVeiculo()) return '';
  const v = viagensDoEvento(e.id)[0];
  if (v) return `<button type="button" class="${cls} is-veiculo" onclick="closeModal?.();vmAbrirViagem('${jsq(v.id)}')">🚐 Viagem marcada · ver no veículo</button>`;
  return can(groupOf(gid)) ? `<button type="button" class="${cls} is-veiculo" onclick="closeModal?.();vmViagemDoEvento('${jsq(e.id)}')">🚐 Adicionar o veículo</button>` : '';
}
function desenhar(gid) {
  const g = groupOf(gid), s = st[gid], todos = eventos(gid), vis = filtrar(gid, todos);
  const noPer = todos.filter(e => s.per === 'tudo' || dataEv(e).startsWith(s.per));
  const rp = resumoEv(todos), ed = can(g), {meses, anos} = periodos(todos);
  const nome = String(S().me?.display_name || '').split(/\s+/)[0];
  const hr = new Date().getHours(), saud = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';
  const frase = !todos.length ? 'A agenda está em branco. Toque em ＋ Novo evento para lançar a primeira ação ou o primeiro convite.' : fraseEv(rp);
  const conta = {prox: noPer.filter(e => naAba(e, 'prox')).length, feitos: noPer.filter(e => naAba(e, 'feitos')).length, tudo: noPer.length};
  const tab = id => `<button type="button" role="tab" aria-selected="${s.aba === id}" class="${s.aba === id ? 'on' : ''} ae-tab-${id}" onclick="aeAba('${jsq(gid)}','${id}')"><span aria-hidden="true">${ABAS[id][0]}</span> ${ABAS[id][1]} <b>${conta[id]}</b></button>`;
  const optPer = [`<option value="tudo" ${s.per === 'tudo' ? 'selected' : ''}>Todas as datas</option>`,
    meses.length ? `<optgroup label="Mês">${meses.map(m => `<option value="${m}" ${s.per === m ? 'selected' : ''}>${cap(MESES[+m.slice(5, 7) - 1])} de ${m.slice(0, 4)}</option>`).join('')}</optgroup>` : '',
    anos.length ? `<optgroup label="Ano">${anos.map(a => `<option value="${a}" ${s.per === a ? 'selected' : ''}>Ano de ${a}</option>`).join('')}</optgroup>` : ''].join('');
  const filtrado = s.aba !== 'prox' || s.per !== 'tudo' || s.q || s.bairro;
  // linha do tempo: um bloco por mês (sem data primeiro nos próximos; no fim nos demais)
  const blocos = [];
  vis.forEach(e => { const d = dataEv(e), k = d ? d.slice(0, 7) : 'sem'; let b = blocos.find(x => x.k === k); if (!b) blocos.push(b = {k, lista: []}); b.lista.push(e); });
  const rotBloco = k => k === 'sem' ? '⏳ Data a definir' : `${cap(MESES[+k.slice(5, 7) - 1])} de ${k.slice(0, 4)}`;
  const vazio = !todos.length ? '🌺 Nenhuma ação ou evento lançado ainda. O primeiro aparece aqui, com a data na frente.'
    : s.aba === 'prox' && !s.q && s.per === 'tudo' ? '🌿 Nenhum evento marcado daqui para frente. Os que já aconteceram estão em ✅ Já aconteceram.'
      : 'Nenhum evento com esses filtros. Troque a aba, o período ou limpe a busca.';
  window.setC(`<div class="mu ae" data-gid="${esc(gid)}">
    <section class="ae-hero">
      ${hibisco}
      <div class="ae-hero-txt"><span class="mu-hello">${saud}${nome ? ', ' + esc(nome) : ''} 💜</span>
        <span class="ae-sobre">Secretaria da Mulher de Pernambuco</span>
        <h2>Ações e eventos</h2>
        <p>${esc(frase)}</p></div>
      <div class="ae-hero-lado">
        <button type="button" class="ae-pdf" onclick="aePdf('${jsq(gid)}')">📄 PDF${filtrado ? ' com estes filtros' : ''}</button>
        <button type="button" class="ae-novo" onclick="aeNovo('${jsq(gid)}')" ${ed ? '' : 'disabled title="Seu login só pode ver este espaço"'}>＋ Novo evento</button></div>
    </section>
    ${rp.prox && s.aba !== 'feitos' && !s.q && !s.bairro && s.per === 'tudo' ? destaque(gid, rp.prox) : ''}
    <nav class="mu-tabs ae-tabs" role="tablist" aria-label="Situação dos eventos">${['prox', 'feitos', 'tudo'].map(tab).join('')}</nav>
    <div class="ae-tools">
      <input type="search" id="ae-busca" value="${esc(s.q)}" placeholder="🔍 Buscar por evento, local, parceiro, público…" aria-label="Buscar evento" oninput="aeBusca('${jsq(gid)}',this.value)">
      <label class="ae-per"><span>📅 Período</span><select onchange="aePeriodo('${jsq(gid)}',this.value)" aria-label="Período">${optPer}</select></label>
      ${s.q || s.per !== 'tudo' || s.bairro ? `<button type="button" class="ae-limpar" onclick="aeLimpar('${jsq(gid)}')">✕ Limpar filtros</button>` : ''}
    </div>
    ${bairrosHtml(gid, todos.filter(e => naAba(e, s.aba) && (s.per === 'tudo' || dataEv(e).startsWith(s.per))))}
    <section class="ae-linha" aria-live="polite">${blocos.map(b => `<div class="ae-mes"><h3>${esc(rotBloco(b.k))} <small>${b.lista.length}</small></h3>${b.lista.map(e => card(gid, e)).join('')}</div>`).join('') || `<p class="mu-empty">${vazio}</p>`}</section>
    <footer class="ae-rodape"><button type="button" onclick="aeClassico('${jsq(gid)}')">▦ Ver em itens e subitens (modo clássico)</button></footer>
  </div>`);
  const b = document.getElementById('ae-busca'); if (s.focus && b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); s.focus = false; }
}
/** 📍 Acompanhamento por bairro: uma pílula por bairro ou distrito, com quantos eventos tem (toque filtra). */
function bairrosHtml(gid, lista) {
  const s = st[gid], grupos = porBairroEv(lista);
  if (!lista.length) return '';
  const pil = (k, nome, n, extra = '') => `<button type="button" class="${s.bairro === k ? 'on' : ''} ${extra}" aria-pressed="${s.bairro === k}" onclick="aeBairro('${jsq(gid)}','${jsq(k)}')">${esc(nome)} <b>${n}</b></button>`;
  return `<nav class="ae-bairros" aria-label="Eventos por bairro ou distrito"><span>📍 Por bairro</span>${pil('', 'Todos', lista.length)}${grupos.map(g => pil(g.sem ? '~' : norm(g.bairro), g.sem ? '⚠️ Sem bairro' : g.bairro, g.lista.length, g.sem ? 'is-sem' : '')).join('')}</nav>`;
}
window.aeBairro = (gid, k) => { st[gid].bairro = st[gid].bairro === k ? '' : k; desenhar(gid); };
function card(gid, e) {
  const s = situacaoEv(e).s, h = horaBrEv(e), loc = valEv(e, 'Local'), pub = valEv(e, 'Público-alvo'), parc = parceirosEv(e);
  const bai = bairroEv(e), meta = [h && `🕓 ${h}`, loc && `📍 ${loc}`, bai && !norm(loc).includes(norm(bai)) && `🏘️ ${bai}`].filter(Boolean).join('  ·  ');
  return `<article class="ae-card is-${s}" data-id="${esc(e.id)}">
    <button type="button" class="ae-card-main" onclick="aeVer('${jsq(gid)}','${jsq(e.id)}')" aria-label="${esc(`${tituloEv(e)}, ${dataEv(e) ? dataBrEv(dataEv(e)) : 'data a definir'}`)}">
      ${folha(dataEv(e))}
      <span class="ae-card-txt">
        <span class="ae-card-top"><b>${esc(tituloEv(e) || 'Evento sem título')}</b>${selo(e)}</span>
        ${meta ? `<span class="ae-meta">${esc(meta)}</span>` : ''}
        ${valEv(e, 'Finalidade') ? `<small class="ae-fin">🎯 ${esc(valEv(e, 'Finalidade'))}</small>` : ''}
        ${pub || parc.length || viagensDoEvento(e.id).length ? `<span class="ae-chips">${viagensDoEvento(e.id).length ? '<em class="ae-vei">🚐 veículo marcado</em>' : ''}${pub ? `<em class="ae-pub">👥 ${esc(pub)}</em>` : ''}${parc.map(p => `<em class="ae-parc">🤝 ${esc(p)}</em>`).join('')}</span>` : ''}
      </span>
    </button>
  </article>`;
}
window.aeAba = (gid, a) => { st[gid].aba = a; desenhar(gid); };
window.aePeriodo = (gid, p) => { st[gid].per = p; desenhar(gid); };
window.aeLimpar = gid => { Object.assign(st[gid], {per: 'tudo', q: '', bairro: ''}); desenhar(gid); };
let buscaT; window.aeBusca = (gid, q) => { clearTimeout(buscaT); buscaT = setTimeout(() => { st[gid].q = q; st[gid].focus = true; desenhar(gid); }, 220); };

// ════════════ FORMULÁRIO (novo / editar / repetir) ════════════
const fid = k => 'ae-' + norm(k).replace(/[^a-z0-9]+/g, '-');
function campo(c, v, sugest, bairros = []) {
  const id = fid(c.k), dk = `data-ek="${esc(c.k)}"`, ph = c.dica ? `placeholder="${esc(c.dica)}"` : '';
  if (c.t === 'textarea') return `<label class="mu-f is-full"><span>🎯 ${esc(c.k)}</span><textarea id="${id}" ${dk} rows="3" ${ph}>${esc(v)}</textarea></label>`;
  if (c.t === 'parceiros') return `<div class="mu-f is-full"><label for="${id}"><span>🤝 ${esc(c.k)} <i>(separe por vírgula)</i></span></label><input id="${id}" ${dk} type="text" autocomplete="off" value="${esc(v)}" ${ph}>
    ${sugest.length ? `<div class="ae-sug" role="group" aria-label="Parceiros que já apareceram">${sugest.slice(0, 12).map(p => `<button type="button" onclick="aeAddParceiro(this.textContent)">${esc(p)}</button>`).join('')}</div>` : ''}</div>`;
  if (c.t === 'bairro') return `<label class="mu-f"><span>🏘️ ${esc(c.rot || c.k)} *</span><input id="${id}" ${dk} type="text" list="ae-bairros-l" autocomplete="off" required aria-required="true" value="${esc(v)}" ${ph}><datalist id="ae-bairros-l">${bairros.map(b => `<option value="${esc(b)}"></option>`).join('')}</datalist></label>`;
  const ico = {Data: '📅', Hora: '🕓', Local: '📍', 'Público-alvo': '👥'}[c.k] || '';
  return `<label class="mu-f ${c.full ? 'is-full' : ''}"><span>${ico} ${esc(c.k)}</span><input id="${id}" ${dk} type="${c.t === 'date' ? 'date' : c.t === 'time' ? 'time' : 'text'}" autocomplete="off" value="${esc(v)}" ${ph}></label>`;
}
window.aeAddParceiro = function (p) {
  const el = document.getElementById(fid('Parceiros')); if (!el) return;
  const l = el.value.split(/\s*,\s*/).filter(Boolean);
  if (!l.some(x => norm(x) === norm(p))) l.push(p.trim());
  el.value = l.join(', '); el.focus();
};
window.aeNovo = (gid, base) => abrirForm(gid, null, base);
window.aeEditar = (gid, id) => { const e = achar(gid, id); if (e) abrirForm(gid, e); };
window.aeRepetir = (gid, id) => { const e = achar(gid, id); if (e) abrirForm(gid, null, e); };
function abrirForm(gid, e, base) {
  const fonte = e || base, sug = parceirosConhecidos(gid);
  const v = c => { if (!fonte) return ''; if (base && !e && (c.k === 'Data' || c.k === 'Hora')) return ''; if (c.k === 'Data') return dataEv(fonte); if (c.k === 'Hora') return horaEv(fonte); if (c.k === 'Parceiros') return parceirosEv(fonte).join(', '); if (c.t === 'bairro') return bairroEv(fonte); return String(valEv(fonte, c.k) || ''); };
  const html = `<form class="mu-form ae-form" onsubmit="return false">
    <div class="ae-form-top"><span aria-hidden="true">🌺</span><div><b>${e ? 'Editar evento' : base ? 'Novo evento (cópia)' : 'Novo evento'}</b><small>Ação, convite ou evento com a Secretaria da Mulher de Pernambuco. O título e o bairro (ou distrito; fora de Sertânia, a cidade) são obrigatórios.</small></div></div>
    <div class="mu-grid">
      <label class="mu-f is-full"><span>🌺 Título do evento *</span><input id="ae-titulo" type="text" autocomplete="off" value="${esc(fonte ? tituloEv(fonte) : '')}" placeholder="Ex.: Entrega da Carreta de Qualificação Profissional"></label>
      ${CAMPOS_EV.map(c => campo(c, v(c), sug, bairrosConhecidos(gid))).join('')}
      <label class="mu-f is-full"><span>📝 Outras informações</span><textarea id="ae-obs" rows="3" placeholder="Quem convidou, documento, contato, recado…">${esc(e ? e.observacao || '' : '')}</textarea></label>
    </div>
    <div class="mu-f is-full ae-anexo">${window.anexoFormHtml?.('item', e, gid) || ''}</div>
    <div class="mu-foot"><button type="button" class="btn-action" onclick="${e ? `aeVer('${jsq(gid)}','${jsq(e.id)}')` : 'closeModal()'}">Cancelar</button>
      <button type="button" class="btn-action primary" id="ae-salvar" onclick="aeSalvar('${jsq(gid)}','${jsq(e?.id || '')}')">💾 ${e ? 'Salvar' : 'Lançar evento'}</button></div>
  </form>`;
  window.openModal(`🌺 ${e ? 'Editar evento' : 'Novo evento'}`, 'Secretaria da Mulher · Ações e eventos com a Secretaria da Mulher de PE', html);
  setTimeout(() => document.getElementById('ae-titulo')?.focus(), 60);
}
window.aeSalvar = async function (gid, id) {
  const f = document.querySelector('.ae-form'); if (!f) return;
  const titulo = document.getElementById('ae-titulo').value.trim();
  if (!titulo) { document.getElementById('ae-titulo').focus(); toast('Escreva o título do evento.', 'error'); return; }
  const bairroEl = f.querySelector('[data-ek][required]');
  if (bairroEl && !bairroEl.value.trim()) { bairroEl.focus(); toast('Informe o bairro ou o distrito (fora de Sertânia, a cidade).', 'error', 6000); return; }
  const e = id ? achar(gid, id) : null;
  const extra = {...(e ? efEv(e) : {})};
  CAMPOS_EV.forEach(c => {
    const alvos = [c.k, ...(c.antigos || [])].map(k => norm(k).replace(/[^a-z0-9]/g, ''));
    Object.keys(extra).forEach(k => { if (!k.startsWith('_') && alvos.includes(norm(k).replace(/[^a-z0-9]/g, ''))) delete extra[k]; });
    let val = (f.querySelector(`[data-ek="${CSS.escape(c.k)}"]`)?.value || '').trim();
    if (c.k === 'Parceiros') val = val.split(/\s*,\s*/).filter(Boolean).join(', ');
    if (c.t === 'bairro' && val) { const ja = bairrosConhecidos(gid).find(b => norm(b) === norm(val)); if (ja) val = ja; } // mesma grafia: o relatório por bairro não se divide à toa
    if (val) extra[c.k] = val;
  });
  extra._ev = 1;
  const obs = document.getElementById('ae-obs').value.trim();
  const btn = document.getElementById('ae-salvar'); btn.disabled = true;
  try {
    let iid = id;
    if (e) await window.updateDoc(window.doc(window.db, 'items', id), {description: titulo, observacao: obs, extra_fields: extra, updated_at: window.serverTimestamp()});
    else {
      const ord = Math.max(0, ...eventos(gid).map(x => Number(x.order_num) || 0)) + 1;
      const r = await window.addDoc(window.collection(window.db, 'items'), {atividade_id: gid, description: titulo, observacao: obs, extra_fields: extra, order_num: ord, concluded: 0, created_at: window.serverTimestamp()});
      iid = r.id;
    }
    await window.anexoDepoisDeSalvar?.('item', iid, gid);
    await window.loadData(); window.closeModal();
    const novo = achar(gid, iid);
    toast(`🌺 ${e ? 'Evento atualizado!' : 'Evento lançado!'}${novo && situacaoEv(novo).s !== 'passado' && dataEv(novo) ? ' · ' + quandoEv(novo) : ''}`, 'success');
    if (document.querySelector(`.ae[data-gid="${CSS.escape(gid)}"]`)) desenhar(gid);
  } catch (err) { btn.disabled = false; toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

// ════════════ VER UM EVENTO ════════════
window.aeVer = function (gid, id) {
  const e = achar(gid, id); if (!e) return;
  const ed = can(groupOf(gid)), d = dataEv(e), h = horaBrEv(e), loc = String(valEv(e, 'Local') || '').trim();
  const linhas = [['📅 Data', d ? `${cap(diaSemanaEv(d))}, ${dataBrEv(d)} (${quandoEv(e)})` : 'A definir'], ['🕓 Hora', h], ['📍 Local', loc], ['🏘️ Bairro', bairroEv(e) || '⚠️ falta informar'], ['🎯 Finalidade', valEv(e, 'Finalidade')], ['👥 Público-alvo', valEv(e, 'Público-alvo')], ['🤝 Parceiros', parceirosEv(e).join(', ')]].filter(([, v]) => v);
  const html = `<div class="ae-ver is-${situacaoEv(e).s}">
    <div class="ae-ver-top">${folha(d)}<div><b class="ae-ver-nome">${esc(tituloEv(e) || 'Evento sem título')}</b>${selo(e)}</div></div>
    <div class="ae-ver-acoes">${ed ? `<button type="button" class="btn-action primary" onclick="aeEditar('${jsq(gid)}','${jsq(id)}')">✏️ Editar</button><button type="button" class="btn-action" onclick="aeRepetir('${jsq(gid)}','${jsq(id)}')" title="Novo evento com os mesmos dados, sem data e hora">🔁 Repetir evento</button>` : ''}
      ${d ? `<button type="button" class="btn-action" onclick="aeAgenda('${jsq(gid)}','${jsq(id)}')">📅 Pôr na agenda</button>` : ''}
      ${loc ? `<a class="btn-action" href="${esc(mapaUrl(loc))}" target="_blank" rel="noopener noreferrer">🗺️ Ver no mapa</a>` : ''}
      ${botaoVeiculo(gid, e, 'btn-action')}
      <button type="button" class="btn-action" onclick="aePdfUm('${jsq(gid)}','${jsq(id)}')">📄 PDF</button>${window.anexoSlot?.('item', id) || ''}
      ${ed ? `<button type="button" class="btn-action mu-del" onclick="aeApagar('${jsq(gid)}','${jsq(id)}')">🗑️ Apagar</button>` : ''}</div>
    <section class="sl-sec ae-sec"><dl>${linhas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>
    ${viagemHtml(e)}
    ${outrosHtml(e)}
    <div class="mu-foot"><button type="button" class="btn-action" onclick="closeModal()">Fechar</button></div></div>`;
  window.openModal('🌺 Ação ou evento', 'Secretaria da Mulher · Ações e eventos com a Secretaria da Mulher de PE', html);
  window.anexosHidratar?.();
};
/** Outras informações: a observação e os campos antigos do lançamento (tipo, documento, origem…), sem repetir os do evento. */
const INTERNOS = /^(urgencia|prioritario|item_show_|show_|order|modulo|geo_location)/;
function outrosHtml(e) {
  const nomes = new Set(CAMPOS_EV.flatMap(c => [c.k, ...(c.antigos || [])]).map(k => norm(k).replace(/[^a-z0-9]/g, '')));
  const txt = v => (Array.isArray(v) ? v.join(', ') : v && typeof v === 'object' ? '' : String(v ?? '')).trim();
  const extras = Object.entries(efEv(e)).filter(([k, v]) => !k.startsWith('_') && !INTERNOS.test(k) && !nomes.has(norm(k).replace(/[^a-z0-9]/g, '')) && txt(v)).map(([k, v]) => [k, txt(v)]);
  const obs = String(e.observacao || '').trim(), repetida = obs && norm(obs) === norm(valEv(e, 'Finalidade'));
  if (!extras.length && (!obs || repetida)) return '';
  return `<section class="sl-sec ae-sec"><h4>📝 Outras informações</h4>${extras.length ? `<dl>${extras.map(([k, v]) => `<dt>${esc(cap(k))}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${obs && !repetida ? `<p class="ae-obs">${esc(obs)}</p>` : ''}</section>`;
}
function viagemHtml(e) {
  const vs = viagensDoEvento(e.id); if (!vs.length) return '';
  return `<section class="sl-sec ae-sec ae-viagem"><h4>🚐 Veículo da Secretaria da Mulher</h4>${vs.map(x => `<p><b>${esc(dataBrEv(x.data) || 'data a definir')} · ${esc(x.destino || '')}</b><br><small>${esc(x.motorista ? `🧑‍✈️ ${x.motorista}${x.km != null ? ` · ${x.km} km` : ' · km no dia'}` : 'motorista, CNH e km: preencher no dia, no diário de bordo')}</small></p>`).join('')}</section>`;
}
window.aeApagar = async function (gid, id) {
  if (!confirm('Apagar este evento? Ele vai para a lixeira e pode ser restaurado.')) return;
  const r = (S().items || []).find(x => String(x.id) === String(id));
  try { await window.deleteDoc(window.doc(window.db, 'items', id), r ? {record: r} : {}); await window.loadData(); window.closeModal(); toast('🗑️ Evento enviado para a lixeira.', 'success'); desenhar(gid); }
  catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};
/** 📅 Arquivo .ics: o celular abre e oferece salvar na agenda, com lembrete um dia antes. */
window.aeAgenda = function (gid, id) {
  const e = achar(gid, id), ics = e && icsEv(e);
  if (!ics) { toast('Este evento ainda não tem data.', 'error'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], {type: 'text/calendar;charset=utf-8'}));
  a.download = (tituloEv(e) || 'evento').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 60) + '.ics';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('📅 Abra o arquivo para salvar na agenda (com lembrete um dia antes).', 'success', 5000);
};

// ════════════ PDF (timbre da Prefeitura; filtros aplicados no topo) ════════════
window.aePdf = gid => gerarAcoesMulherPdf(filtrar(gid), {filtros: filtrosTxt(gid), nome: 'ACOES-E-EVENTOS-MULHER-PE'});
window.aePdfUm = (gid, id) => { const e = achar(gid, id); if (e) gerarAcoesMulherPdf([e], {filtros: [`Evento: ${tituloEv(e)}`], nome: 'EVENTO-' + (tituloEv(e) || 'MULHER').slice(0, 40)}); };
/** Para o PEPE do site: abre a agenda já na aba e período pedidos e, se pedir, gera o PDF. */
window.aeAbrir = function ({aba = 'prox', per = 'tudo', pdf = false} = {}) {
  const g = (S().secs || []).find(x => ehGrupoAcoes(x) && (S().isAdmin || window.userCanGroup?.(x, 'acesso')));
  if (!g) return false;
  st[g.id] = {aba: ABAS[aba] ? aba : 'prox', per: per || 'tudo', q: '', bairro: ''};
  window.openActivity(g.id);
  if (pdf) setTimeout(() => window.aePdf(g.id), 120);
  return true;
};
