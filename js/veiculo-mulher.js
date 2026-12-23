// 🚐 VEÍCULO DA SECRETARIA DA MULHER · "Diário de bordo" (pedido do Ricardo, 23/12/2026: "layout exclusivo e
// diferenciado e não esse genérico aqui com itens e subitens. Me surpreenda").
// O grupo VEÍCULO SECMULHER (extra_fields.veiculo_mulher = 1) deixa a tela genérica de itens/subitens e abre esta:
//  • 🏠 Visitas domiciliares · 🛣️ Viagens · 🤝 Cedência, cada saída um card com a data na frente (folhinha), o km
//    rodado calculado (final − inicial) e os campos de cada tipo (js/veiculo-mulher-pdf.js tem a lista, única).
//  • Cada saída é um SUBITEM do item da sua seção (VISITAS DOMICILIARES, VIAGENS, CEDÊNCIA) do mesmo grupo: a permissão
//    é a do grupo (RLS de subitems = quem tem acesso à Secretaria da Mulher), e lixeira, anexos e busca seguem valendo.
//  • Hodômetro: o km inicial já vem com o último km final registrado; motorista conhecido completa CNH e contato.
//  • 📄 PDF no topo com o timbre e os filtros aplicados (o mesmo PDF que o PEPE do Telegram manda).
// O PEPE (site e Telegram) conhece esta tela: js/pepe-telas.js e js/ajuda-robo.js (id veiculomulher), Telegram veiculo.ts.
import {TIPOS_VM, ORDEM_VM, QUEM_VISITA, ESTADOS_VISITA, ALERTA_VISITA_DIAS, situacaoVisita, agendaVisitasVm, chaveMulherVm, diasAte, BAIRRO_VM, SEM_BAIRRO, bairroVm, chaveBairro, porBairroVm, efVm, valVm, listaVm, tipoVm, kmNum, kmRodados, fmtKm, dataVm, dataBrVm, tituloVm, resumoVm, fraseVm, roteiroVisitasVm, gerarVeiculoMulherPdf, gerarRoteiroVisitasPdf} from './veiculo-mulher-pdf.js?v=a2dbe6de';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const S = () => window.S || {};
const groupOf = id => (S().secs || []).find(s => s.id === id);
const can = g => S().isAdmin || window.userCanGroup?.(g, 'editar');
const toast = (m, t, ms) => window.toast?.(m, t, ms);
const pad = n => String(n).padStart(2, '0');
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const jsq = s => esc(String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));

/** Grupo do veículo da Secretaria da Mulher: pela marca ou, sem ela, pelo nome do grupo de origem. */
const isVeiculo = g => { if (!g) return false; const e = efVm(g); return Number(e.veiculo_mulher) === 1 || e.veiculo_mulher === true || norm(g.name) === 'veiculo secmulher'; };
window.isVeiculoMulherGroup = isVeiculo;

// ── dados ──
const itensDoGrupo = gid => (S().items || []).filter(i => i.atividade_id === gid);
const secaoDoItem = i => { const m = efVm(i)._vm_secao; return TIPOS_VM[m] ? m : tipoVm({}, i.description); };
function saidas(gid) {
  const itens = itensDoGrupo(gid), sec = new Map(itens.map(i => [i.id, secaoDoItem(i)]));
  return (S().subitems || []).filter(s => (sec.has(s.item_id) || sec.has(s.parent_id)) && (!s.atividade_id || s.atividade_id === gid))
    .map(s => { const t = tipoVm(s, (itens.find(i => i.id === s.item_id) || {}).description); return t ? {...s, _tipo: t} : null; })
    .filter(Boolean)
    .sort((a, b) => dataVm(b, b._tipo).localeCompare(dataVm(a, a._tipo)) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
}
/** Item da seção (âncora). Se não existir, é criado: nada fica de fora. */
async function ancora(gid, tipo) {
  const achou = itensDoGrupo(gid).find(i => secaoDoItem(i) === tipo);
  if (achou) return achou.id;
  const r = await window.addDoc(window.collection(window.db, 'items'), {atividade_id: gid, description: TIPOS_VM[tipo].secao, observacao: '', extra_fields: {_vm_secao: tipo}, order_num: ORDEM_VM.indexOf(tipo) + 1000, concluded: 0, created_at: window.serverTimestamp()});
  return r.id;
}
/** Último km final registrado (hodômetro), olhando todas as saídas. */
function ultimoKm(lista) {
  let melhor = null;
  for (const r of lista) { const k = kmNum(valVm(r, 'KM final')) ?? kmNum(valVm(r, 'KM inicial')); if (k != null && (melhor == null || k > melhor)) melhor = k; }
  return melhor;
}
/** Motoristas que já dirigiram o veículo, com a CNH e o contato mais recentes. */
function motoristas(lista) {
  const m = new Map();
  [...lista].reverse().forEach(r => { const n = String(valVm(r, 'Nome do motorista') || '').trim(); if (!n) return; const k = norm(n), o = m.get(k) || {nome: n}; ['CNH do motorista', 'Contato do motorista'].forEach(c => { if (valVm(r, c)) o[c] = valVm(r, c); }); o.nome = n; m.set(k, o); });
  return [...m.values()];
}
/** Placa e modelo do grupo da Frota "VEÍCULO DA MULHER", quando o login pode ver. */
function veiculoFrota() {
  const g = (S().secs || []).find(x => /veiculo da mulher/.test(norm(x.name)) && !isVeiculo(x));
  const doc = g && itensDoGrupo(g.id).find(i => valVm(i, 'PLACA'));
  if (!doc) return null;
  const modelo = String(valVm(doc, 'MODELO') || '').replace(/^[^/]*\//, '').toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  return {placa: String(valVm(doc, 'PLACA')).toUpperCase().replace(/[^A-Z0-9]/g, ''), modelo, cor: String(valVm(doc, 'COR') || '').toLowerCase(), gid: g.id};
}
const placaTxt = p => p.length === 7 ? `${p.slice(0, 3)}${/\d[A-Z]\d\d$/.test(p.slice(3)) ? p.slice(3) : '-' + p.slice(3)}` : p;

/** Bairros e distritos já usados na Secretaria da Mulher (fichas, Sala Lilás, atendimentos e o veículo): mesma grafia em tudo. */
function bairrosConhecidos(gid) {
  const g = groupOf(gid), sec = g?.demanda_secretaria_id;
  const grupos = new Set((S().secs || []).filter(x => x.id === gid || sec && x.demanda_secretaria_id === sec).map(x => x.id));
  const m = new Map();
  [...(S().items || []), ...(S().subitems || [])].filter(r => grupos.has(r.atividade_id)).forEach(r => { const b = bairroVm(r); if (b) { const k = chaveBairro(b); m.set(k, (m.get(k) || new Map()).set(b, ((m.get(k) || new Map()).get(b) || 0) + 1)); } });
  return [...m.values()].map(n => [...n.entries()].sort((a, b) => b[1] - a[1])[0][0]).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

// ── filtros ──
const st = {};
function periodos(lista) {
  const meses = [...new Set(lista.map(r => dataVm(r, r._tipo).slice(0, 7)).filter(Boolean))].sort().reverse();
  const anos = [...new Set(meses.map(m => m.slice(0, 4)))];
  const hoje = hojeIso().slice(0, 7);
  if (!meses.includes(hoje)) meses.unshift(hoje);
  return {meses, anos};
}
const rotuloPeriodo = p => p === 'tudo' ? 'todas as datas' : /^\d{4}$/.test(p) ? `ano de ${p}` : `${MESES[+p.slice(5, 7) - 1]} de ${p.slice(0, 4)}`;
function filtrar(gid, lista) {
  const s = st[gid], q = norm(s.q);
  return lista.filter(r => (s.tab === 'tudo' || r._tipo === s.tab)
    && (s.per === 'tudo' || dataVm(r, r._tipo).startsWith(s.per))
    && (!s.bairro || (s.bairro === '-' ? !bairroVm(r) : chaveBairro(bairroVm(r)) === s.bairro))
    && (!q || norm([tituloVm(r, r._tipo), ...TIPOS_VM[r._tipo].campos.map(c => listaVm(valVm(r, c.k)).join(' '))].join(' ')).includes(q)));
}
const filtrosTxt = gid => { const s = st[gid]; return [`Tipo: ${s.tab === 'tudo' ? 'todos' : TIPOS_VM[s.tab].nome}`, `Período: ${rotuloPeriodo(s.per)}`, s.bairro && `Bairro: ${s.bairroNome || (s.bairro === '-' ? SEM_BAIRRO : s.bairro)}`, s.q && `Busca: "${s.q}"`].filter(Boolean); };

// ════════════ TELA ════════════
window.renderVeiculoMulher = function (gid) {
  // modo clássico (uma vez): abre a tela genérica do grupo e, na próxima vez, volta ao diário de bordo
  st[gid] ||= {tab: 'tudo', per: 'tudo', q: '', bairro: '', ordem: 'data'};
  desenhar(gid);
};
window.vmClassico = gid => { window.__vmClassico = gid; window.openActivity(gid); };

const filtrado = s => s.tab !== 'tudo' || s.per !== 'tudo' || !!s.q || !!s.bairro;
function desenhar(gid) {
  const g = groupOf(gid), s = st[gid], todas = saidas(gid), vis = filtrar(gid, todas);
  const noPeriodo = todas.filter(r => s.per === 'tudo' || dataVm(r, r._tipo).startsWith(s.per));
  const rp = resumoVm(noPeriodo), rv = resumoVm(vis), km = ultimoKm(todas), car = veiculoFrota();
  const nome = String(S().me?.display_name || '').split(/\s+/)[0];
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const dataLonga = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
  const ed = can(g), {meses, anos} = periodos(todas);
  const frase = !todas.length ? 'Nenhuma saída registrada ainda. Toque em uma das portas abaixo para registrar a primeira.'
    : `${s.per === 'tudo' ? 'Até hoje' : 'Em ' + rotuloPeriodo(s.per)}: ${fraseVm(rp).replace(/^./, c => c.toLowerCase())}`;
  const gesto = t => { const T = TIPOS_VM[t], sub = {visita: 'nome, endereço e quem foi', viagem: 'destino, motorista e km', cedencia: 'quem pediu e para onde'}[t];
    return `<button type="button" class="vm-gesto vm-${t}" onclick="vmNovo('${jsq(gid)}','${t}')" ${ed ? '' : 'disabled title="Seu login só pode ver este espaço"'}><span class="vm-gesto-ico" aria-hidden="true">${T.ico}</span><span><b>Registrar ${T.um}</b><small>${sub}</small></span></button>`; };
  const odometro = km == null ? '' : `<div class="vm-odo" role="img" aria-label="Último km registrado: ${fmtKm(km)}"><small>📟 último km</small><span>${String(Math.round(km)).padStart(6, '0').split('').map(d => `<i>${d}</i>`).join('')}</span></div>`;
  const placa = car ? `<div class="vm-placa" title="${esc([car.modelo, car.cor].filter(Boolean).join(' · '))}"><span>BRASIL</span><b>${esc(placaTxt(car.placa))}</b></div>` : '';
  const tab = (id, ico, t, n) => `<button type="button" role="tab" aria-selected="${s.tab === id}" class="${s.tab === id ? 'on' : ''} vm-tab-${id}" onclick="vmAba('${jsq(gid)}','${id}')"><span aria-hidden="true">${ico}</span> ${t} <b>${n}</b></button>`;
  const optPer = [`<option value="tudo" ${s.per === 'tudo' ? 'selected' : ''}>Todas as datas</option>`,
    `<optgroup label="Mês">${meses.map(m => `<option value="${m}" ${s.per === m ? 'selected' : ''}>${MESES[+m.slice(5, 7) - 1].replace(/^./, c => c.toUpperCase())} de ${m.slice(0, 4)}</option>`).join('')}</optgroup>`,
    anos.length ? `<optgroup label="Ano">${anos.map(a => `<option value="${a}" ${s.per === a ? 'selected' : ''}>Ano de ${a}</option>`).join('')}</optgroup>` : ''].join('');
  const vazio = !todas.length ? '🚐 O diário de bordo está em branco. A primeira saída registrada aparece aqui, com a data na frente.'
    : 'Nenhuma saída com esses filtros. Troque o período ou limpe a busca.';
  window.setC(`<div class="mu vm" data-gid="${esc(gid)}">
    <section class="vm-hero">
      <div class="vm-hero-txt"><span class="vm-dia">${esc(dataLonga)}</span>
        <span class="mu-hello">${saud}${nome ? ', ' + esc(nome) : ''} 💜</span>
        <h2>Diário de bordo do veículo</h2>
        <p>${esc(frase)}</p></div>
      <div class="vm-hero-lado">${placa}${odometro}
        <button type="button" class="vm-pdf" onclick="vmPdf('${jsq(gid)}')">📄 PDF${filtrado(s) ? ' com estes filtros' : ''}</button></div>
      <svg class="vm-estrada" viewBox="0 0 600 70" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 52 C 120 40, 220 64, 330 50 S 520 38, 600 48" class="vm-asfalto"/>
        <path d="M0 52 C 120 40, 220 64, 330 50 S 520 38, 600 48" class="vm-faixa"/>
        <g class="vm-carro"><rect x="-26" y="-15" width="52" height="16" rx="6"/><path d="M-16 -15 L-9 -26 H10 L18 -15 Z"/><rect x="-6" y="-24" width="7" height="8" rx="1.5" class="vm-vidro"/><rect x="3" y="-24" width="7" height="8" rx="1.5" class="vm-vidro"/><circle cx="-14" cy="2" r="5"/><circle cx="15" cy="2" r="5"/><circle cx="23" cy="-9" r="2" class="vm-farol"/></g>
      </svg>
    </section>
    <div class="vm-gestos">${ORDEM_VM.map(gesto).join('')}</div>
    <nav class="mu-tabs vm-tabs" role="tablist" aria-label="Saídas do veículo">${tab('tudo', '🧭', 'Tudo', rp.total)}${ORDEM_VM.map(t => tab(t, TIPOS_VM[t].ico, TIPOS_VM[t].nome, rp[t])).join('')}</nav>
    <div class="vm-tools">
      <input type="search" id="vm-busca" value="${esc(s.q)}" placeholder="🔍 Buscar por nome, destino, motorista, endereço…" aria-label="Buscar saída" oninput="vmBusca('${jsq(gid)}',this.value)">
      <label class="vm-per"><span>📅 Período</span><select onchange="vmPeriodo('${jsq(gid)}',this.value)" aria-label="Período">${optPer}</select></label>
    </div>
    <p class="vm-pulso" aria-live="polite"><span>🚐 <b>${rv.total}</b> ${rv.total === 1 ? 'saída' : 'saídas'}</span><span>🛣️ <b>${fmtKm(rv.km) || '0'}</b> km rodados</span>${rv.semKm ? `<span class="is-amber">⏳ ${rv.semKm} sem km final</span>` : ''}${filtrado(s) ? `<button type="button" onclick="vmLimpar('${jsq(gid)}')">✕ Limpar filtros</button>` : ''}</p>
    ${s.tab === 'tudo' || s.tab === 'visita' ? painelVisitas(gid, todas) : ''}
    ${faixaBairros(gid, todas.filter(r => (s.tab === 'tudo' || r._tipo === s.tab) && (s.per === 'tudo' || dataVm(r, r._tipo).startsWith(s.per))))}
    <section class="vm-lista">${!vis.length ? `<p class="mu-empty">${vazio}</p>` : s.ordem === 'bairro'
      ? porBairroVm(vis).map(b => `<h3 class="vm-bairro-tit"><span>📍 ${esc(b.bairro)}</span><small>${b.total} ${b.total === 1 ? 'saída' : 'saídas'}${b.km ? ` · ${fmtKm(b.km)} km` : ''}</small></h3>${vis.filter(r => (b.chave ? chaveBairro(bairroVm(r)) === b.chave : !bairroVm(r))).map(r => card(gid, r, s.tab === 'tudo')).join('')}`).join('')
      : vis.map(r => card(gid, r, s.tab === 'tudo')).join('')}</section>
    <footer class="vm-rodape">${car && (S().isAdmin || window.userCanGroup?.(groupOf(car.gid), 'acesso')) ? `<button type="button" onclick="openActivity('${jsq(car.gid)}')">🚗 Documento do veículo (Frota)</button>` : ''}
      <button type="button" onclick="vmClassico('${jsq(gid)}')">▦ Ver em itens e subitens (modo clássico)</button></footer>
  </div>`);
  const b = document.getElementById('vm-busca'); if (s.focus && b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); s.focus = false; }
}
/** Acompanhamento por bairro: um chip por bairro ou distrito (toque filtra) e a ordem da lista (por data ou por bairro). */
function faixaBairros(gid, lista) {
  const s = st[gid], bs = porBairroVm(lista);
  if (!bs.length) return '';
  const chip = b => { const k = b.chave || '-', on = s.bairro === k; return `<button type="button" class="${on ? 'on' : ''} ${b.chave ? '' : 'is-sem'}" aria-pressed="${on}" onclick="vmBairro('${jsq(gid)}','${jsq(k)}','${jsq(b.bairro)}')">📍 ${esc(b.bairro)} <b>${b.total}</b></button>`; };
  const ord = (o, t) => `<button type="button" class="${s.ordem === o ? 'on' : ''}" aria-pressed="${s.ordem === o}" onclick="vmOrdem('${jsq(gid)}','${o}')">${t}</button>`;
  return `<section class="vm-bairros" aria-label="Saídas por bairro ou distrito">
    <div class="vm-bairros-top"><b>📍 Por bairro ou distrito</b><span class="vm-ordem" role="group" aria-label="Ordem da lista">${ord('data', '📅 Por data')}${ord('bairro', '📍 Por bairro')}</span></div>
    <div class="vm-bairros-chips">${bs.map(chip).join('')}</div></section>`;
}
function card(gid, r, comTipo) {
  const t = r._tipo, T = TIPOS_VM[t], d = dataVm(r, t), m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const dia = m ? new Date(+m[1], +m[2] - 1, +m[3]) : null, rod = kmRodados(r);
  const ki = kmNum(valVm(r, 'KM inicial')), kf = kmNum(valVm(r, 'KM final'));
  const linha = {visita: [valVm(r, 'Endereço'), valVm(r, 'Ponto de referência') && 'ref.: ' + valVm(r, 'Ponto de referência')],
    viagem: [valVm(r, 'Finalidade da viagem'), valVm(r, 'Quem está utilizando') && 'com ' + valVm(r, 'Quem está utilizando')],
    cedencia: [valVm(r, 'Local de destino') && '📍 ' + valVm(r, 'Local de destino'), valVm(r, 'Finalidade')]}[t].filter(Boolean).join(' · ');
  const chips = [bairroVm(r) ? `<em class="vm-bairro">📍 ${esc(bairroVm(r))}</em>` : '<em class="vm-bairro is-sem">📍 sem bairro</em>', ...(t === 'visita' ? listaVm(valVm(r, 'Quem fez a visita')).map(p => `<em class="vm-quem">${esc(p)}</em>`) : []),
    valVm(r, 'Evento') ? `<em class="vm-ev">📌 ${esc(valVm(r, 'Evento'))}</em>` : '',
    valVm(r, 'Nome do motorista') ? `<em>🧑‍✈️ ${esc(valVm(r, 'Nome do motorista'))}</em>` : '',
    t === 'visita' && valVm(r, 'Encaminhamento') ? '<em>🧭 com encaminhamento</em>' : '',
    t === 'visita' && efVm(r)._mulher_id ? '<em class="vm-ficha">💜 ficha ligada</em>' : '',
    t === 'visita' && valVm(r, 'Data da próxima visita') ? `<em>📅 próxima: ${esc(dataBrVm(valVm(r, 'Data da próxima visita')))}</em>` : ''].filter(Boolean).join('');
  return `<article class="vm-card vm-${t}" data-id="${esc(r.id)}">
    <button type="button" class="vm-card-main" onclick="vmVer('${jsq(gid)}','${jsq(r.id)}')" aria-label="${esc(`${T.um}, ${dataBrVm(d)}: ${tituloVm(r, t)}`)}">
      <span class="vm-folha" aria-hidden="true"><small>${dia ? MES3[dia.getMonth()] : '—'}</small><b>${dia ? dia.getDate() : '?'}</b><i>${dia ? SEM[dia.getDay()] : ''}</i></span>
      <span class="vm-card-txt">${comTipo ? `<span class="vm-tipo">${T.ico} ${esc(T.um)}</span>` : ''}<b>${esc(tituloVm(r, t) || 'Sem nome')}</b>
        ${linha ? `<small>${esc(linha)}</small>` : ''}${chips ? `<span class="vm-chips">${chips}</span>` : ''}</span>
      <span class="vm-km ${rod == null ? 'is-sem' : ''}">${rod == null ? `<b>${kf == null ? 'sem km final' : 'confira o km'}</b>` : `<b>${fmtKm(rod)} <small>km</small></b>`}<i>${ki == null && kf == null ? 'hodômetro não anotado' : `${ki == null ? '?' : fmtKm(ki)} → ${kf == null ? '?' : fmtKm(kf)}`}</i></span>
    </button>
  </article>`;
}
window.vmAba = (gid, t) => { st[gid].tab = t; desenhar(gid); };
window.vmPeriodo = (gid, p) => { st[gid].per = p; desenhar(gid); };
window.vmLimpar = gid => { Object.assign(st[gid], {tab: 'tudo', per: 'tudo', q: '', bairro: '', bairroNome: ''}); desenhar(gid); };
window.vmBairro = (gid, k, nome) => { const s = st[gid]; s.bairro = s.bairro === k ? '' : k; s.bairroNome = s.bairro ? nome : ''; desenhar(gid); };
window.vmOrdem = (gid, o) => { st[gid].ordem = o; desenhar(gid); };
let buscaT; window.vmBusca = (gid, q) => { clearTimeout(buscaT); buscaT = setTimeout(() => { st[gid].q = q; st[gid].focus = true; desenhar(gid); }, 220); };

// ════════════ FORMULÁRIO (nova saída / editar / repetir) ════════════
const fid = k => 'vm-' + norm(k).replace(/[^a-z0-9]+/g, '-');
function campo(c, v, lista, bairros = []) {
  const id = fid(c.k), dk = `data-mk="${esc(c.k)}"`, req = c.req ? ' *' : '', rot = c.rot || c.k;
  const ph = c.dica ? `placeholder="${esc(c.dica)}"` : '';
  if (c.t === 'multi') { const set = new Set(listaVm(v)); return `<div class="mu-f is-full"><span>${esc(c.k)}${c.dica ? ` <i>(${esc(c.dica.toLowerCase())})</i>` : ''}</span><div class="mu-pills is-multi" role="group" aria-label="${esc(c.k)}" ${dk} data-t="multi">${c.o.map(o => `<label><input type="checkbox" value="${esc(o)}" ${set.has(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></div>`; }
  if (c.t === 'textarea') return `<label class="mu-f is-full"><span>${esc(c.k)}${req}</span><textarea id="${id}" ${dk} rows="3" ${ph}>${esc(v)}</textarea></label>`;
  if (c.t === 'km') return `<label class="mu-f vm-f-km"><span>${esc(c.k)}</span><input id="${id}" ${dk} type="text" inputmode="numeric" autocomplete="off" value="${esc(v)}" placeholder="ex.: 12.345" oninput="vmKmVivo()"></label>`;
  if (c.t === 'proxima') return `<div class="mu-f vm-f-prox"><span>${esc(rot)}</span><input id="${id}" ${dk} type="date" value="${esc(v)}"><span class="vm-prox-atalhos" role="group" aria-label="Atalhos da próxima visita">${[7, 15, 30].map(n => `<button type="button" onclick="vmProxima(${n})">+${n} dias</button>`).join('')}</span><small class="vm-prox-dica">${esc(c.dica || '')}</small></div>`;
  if (c.k === 'Nome' && c.mulher) return `<div class="mu-f is-full vm-f-mulher"><span>${esc(rot)}${req} <i>(escolha a ficha da mulher acompanhada para ligar a visita a ela)</i></span>
    <input id="${id}" ${dk} type="text" autocomplete="off" value="${esc(v)}" placeholder="🔍 Digite o nome ou o CPF da mulher" oninput="vmBuscaMulher(this.value)" aria-controls="vm-mulher-res">
    <div class="vm-mulher-ligada" id="vm-mulher-ligada">${ligadaHtml()}</div><div class="vm-mulher-res" id="vm-mulher-res" role="listbox"></div></div>`;
  if (c.t === 'evento') return v ? `<div class="mu-f is-full vm-evento"><span>📌 Viagem ligada a um evento</span><b>${esc(v)}</b><input type="hidden" ${dk} value="${esc(v)}"></div>` : '';
  if (c.t === 'bairro') return `<label class="mu-f"><span>${esc(rot)}${req}</span><input id="${id}" ${dk} type="text" list="vm-bairros" autocomplete="off" value="${esc(v)}" ${ph} required><datalist id="vm-bairros">${bairros.map(b => `<option value="${esc(b)}"></option>`).join('')}</datalist></label>`;
  if (c.t === 'motorista') return `<label class="mu-f"><span>${esc(c.k)}</span><input id="${id}" ${dk} type="text" list="vm-motoristas" autocomplete="off" value="${esc(v)}" onchange="vmMotorista(this.value)"><datalist id="vm-motoristas">${lista.map(m => `<option value="${esc(m.nome)}"></option>`).join('')}</datalist></label>`;
  const tipo = c.t === 'date' ? 'date' : c.t === 'tel' ? 'tel' : 'text';
  return `<label class="mu-f ${c.full ? 'is-full' : ''}"><span>${esc(c.k)}${req}</span><input id="${id}" ${dk} type="${tipo}" ${c.t === 'cnh' ? 'inputmode="numeric"' : ''} autocomplete="off" value="${esc(v)}" ${ph}></label>`;
}
let MOT = [], BAIRROS = [];
let EXTRA = {}, MULHER_ID = '', VOLTA_FICHA = null; // marcas internas da saída nova (ex.: o evento de onde a viagem nasceu)
window.vmNovo = (gid, tipo, base) => { EXTRA = {}; abrirForm(gid, tipo, null, base); };
window.vmEditar = (gid, id) => { const r = saidas(gid).find(x => String(x.id) === String(id)); if (r) abrirForm(gid, r._tipo, r); };
window.vmRepetir = (gid, id) => { const r = saidas(gid).find(x => String(x.id) === String(id)); if (!r) return; EXTRA = {}; const b = {...r, extra_fields: {...efVm(r), Evento: '', 'Data da próxima visita': ''}}; if (r._tipo === 'visita') EXTRA = {_mulher_id: efVm(r)._mulher_id || ''}; abrirForm(gid, r._tipo, null, b); };
function abrirForm(gid, tipo, r, base, doEvento = false) {
  const T = TIPOS_VM[tipo], todas = saidas(gid); MOT = motoristas(todas); BAIRROS = bairrosConhecidos(gid);
  const ult = ultimoKm(todas);
  const v = c => {
    if (r) return c.t === 'multi' ? valVm(r, c.k) : String(valVm(r, c.k) ?? '');
    if (c.t === 'date') return doEvento && base ? String(valVm(base, c.k) || hojeIso()) : hojeIso();
    if (c.k === 'KM inicial') return ult == null || doEvento ? '' : String(Math.round(ult)); // viagem de evento: km no dia
    if (c.k === 'KM final') return '';
    return base ? (c.t === 'multi' ? valVm(base, c.k) : String(valVm(base, c.k) ?? '')) : '';
  };
  MULHER_ID = r ? String(efVm(r)._mulher_id || '') : String(EXTRA._mulher_id || '');
  const campos = T.campos.map(c => c.k === 'Nome' && tipo === 'visita' ? {...c, mulher: true} : c);
  const html = `<form class="mu-form vm-form vm-${tipo}" onsubmit="return false" data-tipo="${tipo}">
    <div class="vm-form-top"><span aria-hidden="true">${T.ico}</span><div><b>${esc(r ? 'Editar ' + T.um : T.novo)}</b><small>${tipo === 'visita' ? 'Os dados da mulher visitada ficam só com quem tem acesso à Secretaria da Mulher.' : 'O km rodado é calculado sozinho (final − inicial).'}</small></div></div>
    <div class="mu-grid">${campos.map(c => campo(c, v(c), MOT, BAIRROS)).join('')}</div>
    <p class="vm-km-vivo" id="vm-km-vivo" role="status"></p>
    <div class="mu-f is-full vm-anexo">${window.anexoFormHtml?.('subitem', r, gid) || ''}</div>
    <div class="mu-foot"><button type="button" class="btn-action" onclick="${r ? `vmVer('${jsq(gid)}','${jsq(r.id)}')` : 'closeModal()'}">Cancelar</button>
      <button type="button" class="btn-action primary" id="vm-salvar" onclick="vmSalvar('${jsq(gid)}','${tipo}','${jsq(r?.id || '')}')">💾 ${r ? 'Salvar' : 'Registrar ' + T.um}</button></div>
  </form>`;
  window.openModal(`${T.ico} ${r ? 'Editar ' + T.um : T.novo}`, 'Secretaria da Mulher · Veículo · diário de bordo', html);
  window.vmKmVivo();
  if (!r && ult != null) { const el = document.getElementById(fid('KM inicial')); if (el) el.title = 'Último km final registrado no diário de bordo'; }
}
window.vmKmVivo = function () {
  const out = document.getElementById('vm-km-vivo'); if (!out) return;
  const a = kmNum(document.getElementById(fid('KM inicial'))?.value), b = kmNum(document.getElementById(fid('KM final'))?.value);
  out.className = 'vm-km-vivo';
  if (a != null && b != null && b < a) { out.classList.add('is-erro'); out.textContent = '⚠️ O km final está menor que o inicial. Confira os números.'; }
  else if (a != null && b != null) { out.classList.add('is-ok'); out.textContent = `🛣️ ${fmtKm(Math.round((b - a) * 10) / 10)} km rodados nesta saída.`; }
  else out.textContent = a != null ? '🛣️ Anote o km final na volta: o km rodado aparece aqui.' : '';
};
window.vmMotorista = function (nome) {
  const m = MOT.find(x => norm(x.nome) === norm(nome)); if (!m) return;
  ['CNH do motorista', 'Contato do motorista'].forEach(k => { const el = document.getElementById(fid(k)); if (el && !el.value && m[k]) el.value = m[k]; });
};
function coletar(f) {
  const out = {};
  f.querySelectorAll('[data-mk]').forEach(el => {
    const k = el.dataset.mk;
    if (el.dataset.t === 'multi') { const l = [...el.querySelectorAll('input:checked')].map(i => i.value); if (l.length) out[k] = l; }
    else if (el.value.trim()) out[k] = el.value.trim();
  });
  return out;
}
window.vmSalvar = async function (gid, tipo, id) {
  const T = TIPOS_VM[tipo], f = document.querySelector('.vm-form'); if (!f) return;
  const dados = coletar(f);
  // mesmo bairro, mesma grafia ("centro" vira "Centro" se já existe assim): o relatório por bairro não se divide à toa
  if (dados[BAIRRO_VM]) { const ja = BAIRROS.find(b => chaveBairro(b) === chaveBairro(dados[BAIRRO_VM])); if (ja) dados[BAIRRO_VM] = ja; }
  const falta = T.campos.find(c => c.req && !dados[c.k]);
  if (falta) { document.getElementById(fid(falta.k))?.focus(); toast(`Preencha: ${falta.rot || falta.k}.`, 'error'); return; }
  if (tipo === 'visita') {
    const m = mulherPorId(MULHER_ID);
    if (m && val0(m, 'Situação do acompanhamento') !== 'Encerrado' && !dados['Data da próxima visita']) { document.getElementById(fid('Data da próxima visita'))?.focus(); toast(`Marque a data da próxima visita: ${m.description} está em acompanhamento.`, 'error', 6000); return; }
    if (dados['Data da próxima visita'] && dados['Data da visita'] && dados['Data da próxima visita'] < dados['Data da visita']) { toast('A próxima visita precisa ser depois da data desta visita.', 'error'); return; }
  }
  const a = kmNum(dados['KM inicial']), b = kmNum(dados['KM final']);
  if (a != null && b != null && b < a) { document.getElementById(fid('KM final'))?.focus(); toast('O km final está menor que o inicial. Confira antes de salvar.', 'error', 6000); return; }
  if (a != null && b != null && b - a > 3000 && !confirm(`Esta saída ficou com ${fmtKm(b - a)} km rodados. Os números estão certos?`)) return;
  const r = id ? saidas(gid).find(x => String(x.id) === String(id)) : null;
  const base = r ? Object.fromEntries(Object.entries(efVm(r)).filter(([k]) => k.startsWith('_'))) : {};
  const rod = a != null && b != null ? Math.round((b - a) * 10) / 10 : null;
  const extra = {...base, ...(r ? {} : EXTRA), ...dados, _vm_tipo: tipo, ...(tipo === 'visita' ? {_mulher_id: MULHER_ID || undefined} : {}), ...(rod != null ? {'KM rodados': fmtKm(rod)} : {})};
  const titulo = String(dados[T.titulo] || '').trim();
  const btn = document.getElementById('vm-salvar'); btn.disabled = true;
  try {
    let sid = id;
    if (r) await window.updateDoc(window.doc(window.db, 'subitems', id), {description: titulo, extra_fields: extra, updated_at: window.serverTimestamp()});
    else {
      const item = await ancora(gid, tipo);
      const res = await window.addDoc(window.collection(window.db, 'subitems'), {description: titulo, extra_fields: extra, atividade_id: gid, item_id: item, parent_type: 'item', parent_id: item, order_num: saidas(gid).filter(x => x._tipo === tipo).length, concluded: 0, created_at: window.serverTimestamp()});
      sid = res.id;
    }
    if (!r) EXTRA = {};
    await window.anexoDepoisDeSalvar?.('subitem', sid, gid);
    await window.loadData(); window.closeModal();
    toast(`${T.ico} ${r ? 'Saída atualizada!' : `${T.um[0].toUpperCase() + T.um.slice(1)} registrada${rod != null ? ` · ${fmtKm(rod)} km rodados` : ''}!`}`, 'success');
    if (document.querySelector(`.vm[data-gid="${CSS.escape(gid)}"]`)) desenhar(gid);
    else if (VOLTA_FICHA && window.mulherVer) { const [cg, mid] = VOLTA_FICHA; VOLTA_FICHA = null; window.mulherVer(cg, mid); }
  } catch (err) { btn.disabled = false; toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

// ════════════ VER UMA SAÍDA ════════════
window.vmVer = function (gid, id) {
  const r = saidas(gid).find(x => String(x.id) === String(id)); if (!r) return;
  const t = r._tipo, T = TIPOS_VM[t], ed = can(groupOf(gid)), rod = kmRodados(r);
  const linhas = T.campos.map(c => [c.rot || c.k, listaVm(valVm(r, c.k)).join(', ')]).filter(([, v]) => v);
  const html = `<div class="vm-ver vm-${t}">
    <div class="vm-ver-top"><span class="vm-folha" aria-hidden="true">${(() => { const m = dataVm(r, t).match(/^(\d{4})-(\d{2})-(\d{2})/); const d = m && new Date(+m[1], +m[2] - 1, +m[3]); return d ? `<small>${MES3[d.getMonth()]}</small><b>${d.getDate()}</b><i>${SEM[d.getDay()]}</i>` : '<b>?</b>'; })()}</span>
      <div><span class="vm-tipo">${T.ico} ${esc(T.um)}</span><b class="vm-ver-nome">${esc(tituloVm(r, t) || 'Sem nome')}</b><small>${esc(dataBrVm(dataVm(r, t)))}${rod != null ? ` · ${fmtKm(rod)} km rodados` : ''}</small></div></div>
    <div class="vm-ver-acoes">${ed ? `<button type="button" class="btn-action primary" onclick="vmEditar('${jsq(gid)}','${jsq(id)}')">✏️ Editar</button><button type="button" class="btn-action" onclick="vmRepetir('${jsq(gid)}','${jsq(id)}')" title="Nova saída com os mesmos dados, data de hoje e km do hodômetro">🔁 Repetir saída</button>` : ''}
      ${efVm(r)._mulher_id && mulherPorId(efVm(r)._mulher_id) ? `<button type="button" class="btn-action" onclick="vmAbrirFicha('${jsq(efVm(r)._mulher_id)}')">💜 Abrir a ficha</button>` : ''}
      ${efVm(r)._vm_evento_id ? `<button type="button" class="btn-action" onclick="vmAbrirEvento('${jsq(efVm(r)._vm_evento_grupo || '')}','${jsq(efVm(r)._vm_evento_id)}')">📌 Abrir o evento</button>` : ''}
      <button type="button" class="btn-action" onclick="vmPdfUma('${jsq(gid)}','${jsq(id)}')">📄 PDF</button>${window.anexoSlot?.('subitem', id) || ''}
      ${ed ? `<button type="button" class="btn-action mu-del" onclick="vmApagar('${jsq(gid)}','${jsq(id)}')">🗑️ Apagar</button>` : ''}</div>
    <section class="sl-sec vm-sec"><dl>${linhas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}${rod != null ? `<dt>KM rodados</dt><dd><b>${fmtKm(rod)} km</b></dd>` : ''}</dl></section>
    <div class="mu-foot"><button type="button" class="btn-action" onclick="closeModal()">Fechar</button></div></div>`;
  window.openModal(`${T.ico} ${T.um[0].toUpperCase() + T.um.slice(1)}`, 'Secretaria da Mulher · Veículo · diário de bordo', html);
  window.anexosHidratar?.();
};
window.vmApagar = async function (gid, id) {
  if (!confirm('Apagar esta saída do diário de bordo? Ela vai para a lixeira e pode ser restaurada.')) return;
  const r = (S().subitems || []).find(x => String(x.id) === String(id)); // o registro como está no banco (sem os campos da tela)
  try { await window.deleteDoc(window.doc(window.db, 'subitems', id), r ? {record: r} : {}); await window.loadData(); window.closeModal(); toast('🗑️ Saída enviada para a lixeira.', 'success'); desenhar(gid); }
  catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

// ════════════ PDF (timbre da Prefeitura; filtros aplicados no topo) ════════════
const veiculoTxt = () => { const c = veiculoFrota(); return c ? [placaTxt(c.placa), c.modelo, c.cor].filter(Boolean).join(' · ') : ''; };
window.vmPdf = gid => gerarVeiculoMulherPdf(filtrar(gid, saidas(gid)), {filtros: filtrosTxt(gid), veiculo: veiculoTxt(), nome: 'VEICULO-MULHER-DIARIO-DE-BORDO'});
window.vmPdfUma = (gid, id) => { const r = saidas(gid).find(x => String(x.id) === String(id)); if (r) gerarVeiculoMulherPdf([r], {filtros: [`${TIPOS_VM[r._tipo].um[0].toUpperCase() + TIPOS_VM[r._tipo].um.slice(1)} de ${dataBrVm(dataVm(r, r._tipo))}: ${tituloVm(r, r._tipo)}`], veiculo: veiculoTxt(), nome: `VEICULO-MULHER-${TIPOS_VM[r._tipo].um}-${dataVm(r, r._tipo)}`}); };
/** Para o PEPE do site: abre a tela já no tipo e período pedidos e, se pedir, gera o PDF. */
window.vmAbrir = function ({tipo = 'tudo', per = 'tudo', pdf = false, roteiro = false} = {}) {
  const g = (S().secs || []).find(x => isVeiculo(x) && (S().isAdmin || window.userCanGroup?.(x, 'acesso')));
  if (!g) return false;
  st[g.id] = {tab: TIPOS_VM[tipo] ? tipo : 'tudo', per: per || 'tudo', q: '', bairro: '', ordem: 'data'};
  window.openActivity(g.id);
  if (roteiro) setTimeout(() => window.vmRoteiro(g.id), 120);
  else if (pdf) setTimeout(() => window.vmPdf(g.id), 120);
  return true;
};
void QUEM_VISITA;

// ════════════ VIAGEM NASCIDA DE UM EVENTO (Ricardo, 23/12/2026) ════════════
// Um evento (item de qualquer grupo, ex.: "SECRETARIA DA MULHER DE PERNAMBUCO-AÇÕES") ganha o botão "🚐 Adicionar veículo":
// window.vmViagemDoEvento(eventoId) abre a viagem já com destino, endereço, data e finalidade do evento; motorista, CNH e km
// ficam para o dia. A viagem guarda o vínculo em extra_fields: _vm_evento_id (id do item do evento), _vm_evento_grupo (grupo
// dele) e "Evento" (o título, que aparece no card e no PDF). Se a viagem desse evento já existe, abre a existente (sem duplicar).
const grupoVeiculo = () => (S().secs || []).find(x => isVeiculo(x) && (S().isAdmin || window.userCanGroup?.(x, 'acesso')));
/** Viagens já ligadas a um evento: [{id, gid, data, destino, km, motorista}]. */
window.vmViagensDoEvento = function (eventoId) {
  const g = grupoVeiculo(); if (!g) return [];
  return saidas(g.id).filter(r => r._tipo === 'viagem' && String(efVm(r)._vm_evento_id || '') === String(eventoId))
    .map(r => ({id: r.id, gid: g.id, data: dataVm(r, 'viagem'), destino: tituloVm(r, 'viagem'), km: kmRodados(r), motorista: valVm(r, 'Nome do motorista') || ''}));
};
window.vmAbrirViagem = function (id) { const g = grupoVeiculo(); if (!g) return false; window.openActivity(g.id); setTimeout(() => window.vmVer(g.id, id), 60); return true; };
window.vmAbrirEvento = function (grupoId, itemId) {
  if (typeof window.revealRecord === 'function') { window.closeModal?.(); return window.revealRecord('items', itemId); }
  const it = (S().items || []).find(i => String(i.id) === String(itemId)); const gg = grupoId || it?.atividade_id;
  if (gg) { window.closeModal?.(); window.openActivity(gg); }
};
window.vmViagemDoEvento = function (eventoId) {
  const g = grupoVeiculo();
  if (!g) { toast('O seu login não tem acesso ao veículo da Secretaria da Mulher.', 'error'); return false; }
  if (!can(g)) { toast('O seu login só pode ver o diário de bordo do veículo.', 'error'); return false; }
  const ja = window.vmViagensDoEvento(eventoId)[0];
  if (ja) { window.vmVer(g.id, ja.id); toast('Esta viagem já está no diário de bordo do veículo.', 'info'); return true; }
  const ev = (S().items || []).find(i => String(i.id) === String(eventoId)); if (!ev) return false;
  const local = String(valVm(ev, 'Local') || '').trim();
  const cidade = (local.split(/\s*,\s*/).pop() || local).trim();
  const hora = String(valVm(ev, 'Hora') || '').replace(/^(\d{1,2}):00$/, '$1h').replace(/^(\d{1,2}):(\d{2})$/, '$1h$2');
  const fin = String(valVm(ev, 'Finalidade') || ev.description || '').trim();
  const base = {extra_fields: {
    'Data da viagem': dataVm({extra_fields: {'Data da viagem': valVm(ev, 'Data')}, created_at: ''}, 'viagem') || hojeIso(),
    Destino: cidade, 'Endereço do destino': local,
    'Finalidade da viagem': [fin, hora && 'às ' + hora, valVm(ev, 'Documento') && '(' + String(valVm(ev, 'Documento')).split('·')[0].trim() + ')'].filter(Boolean).join(' '),
    'Quem está utilizando': 'Secretaria da Mulher de Sertânia',
    [BAIRRO_VM]: bairroVm(ev), Evento: String(ev.description || '').trim()}};
  EXTRA = {_vm_evento_id: String(ev.id), _vm_evento_grupo: String(ev.atividade_id || '')};
  window.openActivity(g.id);
  setTimeout(() => abrirForm(g.id, 'viagem', null, base, true), 60);
  return true;
};

// ════════════ VISITAS × FICHA DA MULHER (Ricardo, 23/12/2026) ════════════
// A visita domiciliar pode ser ligada à ficha da mulher acompanhada (MULHERES CADASTRADAS): extra_fields._mulher_id, como os
// Atendimentos. A ficha mostra as visitas e a próxima visita com a contagem de dias (como o reabastecimento das pipas), a
// agenda da Casa Lilás mostra as próximas e as vencidas, e o diário de bordo tem o painel "Próximas visitas".
const ef0 = r => efVm(r);
const val0 = (r, k) => String((window._efv ? window._efv(r, k) : ef0(r)[k]) ?? '');
const flag0 = (g, k) => { const e = ef0(g); return Number(e[k]) === 1 || e[k] === true; };
const grupoCad = () => (S().secs || []).find(g => flag0(g, 'mulher_cadastro'));
const mulheresCad = () => { const c = grupoCad(); return c ? (S().items || []).filter(i => i.atividade_id === c.id) : []; };
const mulherPorId = id => id ? mulheresCad().find(m => String(m.id) === String(id)) || null : null;
const acolhida = m => !m || val0(m, 'Situação do acompanhamento') !== 'Encerrado';
const visitasDaMulher = mid => { const g = grupoVeiculo(); return g ? saidas(g.id).filter(r => r._tipo === 'visita' && String(efVm(r)._mulher_id || '') === String(mid)) : []; };
function ligadaHtml() {
  const m = mulherPorId(MULHER_ID);
  return m ? `<span class="vm-ligada">💜 Ligada à ficha de <b>${esc(m.description)}</b>${val0(m, 'Situação do acompanhamento') ? ` · ${esc(val0(m, 'Situação do acompanhamento'))}` : ''}</span><button type="button" onclick="vmDesligarMulher()">desligar</button>` : '';
}
window.vmBuscaMulher = function (q) {
  const box = document.getElementById('vm-mulher-res'); if (!box) return;
  const t = norm(q).split(/\s+/).filter(Boolean), dq = String(q || '').replace(/\D/g, '');
  if (!t.length || (MULHER_ID && norm(mulherPorId(MULHER_ID)?.description) === norm(q))) { box.innerHTML = ''; return; }
  const lista = mulheresCad().filter(m => { const h = norm([m.description, val0(m, 'Nome social'), val0(m, 'Bairro / localidade')].join(' ')); return t.every(k => h.includes(k)) || dq.length >= 3 && val0(m, 'CPF').replace(/\D/g, '').includes(dq); }).slice(0, 6);
  box.innerHTML = lista.map(m => `<button type="button" role="option" onclick="vmEscolherMulher('${jsq(m.id)}')"><b>${esc(m.description)}</b><small>${esc([val0(m, 'Bairro / localidade'), val0(m, 'Telefone'), val0(m, 'Situação do acompanhamento')].filter(Boolean).join(' · '))}</small></button>`).join('')
    || (grupoCad() ? '<p>Nenhuma ficha com esse nome. A visita fica só com o nome digitado.</p>' : '');
};
window.vmEscolherMulher = function (id) {
  const m = mulherPorId(id); if (!m) return;
  MULHER_ID = String(m.id);
  const put = (k, v) => { const el = document.getElementById(fid(k)); if (el && v && (!el.value || k === 'Nome')) el.value = v; };
  put('Nome', m.description); put('Endereço', val0(m, 'Endereço')); put(BAIRRO_VM, val0(m, 'Bairro / localidade')); put('Ponto de referência', val0(m, 'Ponto de referência')); put('Contato telefônico', val0(m, 'Telefone'));
  document.getElementById('vm-mulher-res').innerHTML = ''; document.getElementById('vm-mulher-ligada').innerHTML = ligadaHtml();
};
window.vmDesligarMulher = () => { MULHER_ID = ''; const l = document.getElementById('vm-mulher-ligada'); if (l) l.innerHTML = ''; };
window.vmProxima = function (n) {
  const base = document.getElementById(fid('Data da visita'))?.value || hojeIso(), m = base.match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return;
  const d = new Date(+m[1], +m[2] - 1, +m[3] + n), el = document.getElementById(fid('Data da próxima visita'));
  if (el) el.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
window.vmAbrirFicha = function (mid) { const c = grupoCad(); if (!c || !window.mulherVer) return; window.closeModal?.(); window.openActivity(c.id); setTimeout(() => window.mulherVer(c.id, mid), 60); };
/** Nova visita já ligada a uma mulher (botão da ficha). Ao salvar, volta para a ficha dela. */
window.vmVisitaParaMulher = function (cadGid, mid) {
  const g = grupoVeiculo(), m = mulherPorId(mid);
  if (!g || !m) { toast('O seu login não tem acesso ao veículo da Secretaria da Mulher.', 'error'); return; }
  if (!can(g)) { toast('O seu login só pode ver o diário de bordo do veículo.', 'error'); return; }
  EXTRA = {_mulher_id: String(m.id)}; VOLTA_FICHA = [cadGid, mid];
  const base = {extra_fields: {Nome: m.description, 'Endereço': val0(m, 'Endereço'), [BAIRRO_VM]: val0(m, 'Bairro / localidade'), 'Ponto de referência': val0(m, 'Ponto de referência'), 'Contato telefônico': val0(m, 'Telefone')}};
  abrirForm(g.id, 'visita', null, base);
};
const badgeVisita = sv => `<span class="vm-visita-sit is-${sv.estado}">${ESTADOS_VISITA[sv.estado].ico} ${esc(sv.texto)}</span>`;
/** Seção "🏠 Visitas domiciliares" na ficha da mulher (gancho em secretaria-mulher.js › mulherVer). */
window.vmVisitasDaFicha = function (cadGid, m) {
  const g = grupoVeiculo(); if (!g || !m) return '';
  const vs = visitasDaMulher(m.id), sv = situacaoVisita(vs, hojeIso()), ac = acolhida(m), ed = can(g);
  const li = r => `<li><button type="button" onclick="vmVer('${jsq(g.id)}','${jsq(r.id)}')"><span class="vm-li-data">${esc(dataBrVm(dataVm(r, 'visita')))}</span><span>${esc([listaVm(valVm(r, 'Quem fez a visita')).join(', '), valVm(r, 'Encaminhamento') && 'encaminhamento: ' + String(valVm(r, 'Encaminhamento')).slice(0, 80)].filter(Boolean).join(' · ') || 'visita registrada')}</span>${valVm(r, 'Data da próxima visita') ? `<small>próxima: ${esc(dataBrVm(valVm(r, 'Data da próxima visita')))}</small>` : ''}</button></li>`;
  return `<section class="mu-sec vm-ficha-visitas"><h4>🏠 Visitas domiciliares <em>${vs.length}</em></h4>
    ${ac ? (vs.length ? badgeVisita(sv) : '<span class="vm-visita-sit is-sem-data">📅 Nenhuma visita registrada ainda. Registre a primeira e marque a próxima.</span>') : '<span class="vm-visita-sit is-sem-data">🌿 Acompanhamento encerrado: sem próxima visita.</span>'}
    ${vs.length ? `<ol class="vm-ficha-lista">${vs.slice(0, 8).map(li).join('')}</ol>` : ''}
    ${ed ? `<button type="button" class="btn-action primary vm-ficha-add" onclick="vmVisitaParaMulher('${jsq(cadGid)}','${jsq(m.id)}')">＋ Registrar visita</button>` : ''}</section>`;
};
/** Agenda da Casa Lilás (js/mulher-home.js): próximas visitas e vencidas, no formato dos retornos ({o, d}). */
window.vmAgendaVisitas = function (cadGid) {
  const g = grupoVeiculo(); if (!g) return [];
  const hoje = hojeIso();
  return agendaVisitasVm(saidas(g.id).filter(r => r._tipo === 'visita' && efVm(r)._mulher_id), hoje)
    .filter(a => a.dias != null && a.dias <= 14 && a.dias >= -60 && acolhida(mulherPorId(a.mulherId)) && mulherPorId(a.mulherId))
    .map(a => ({o: {id: 'vm-' + a.mulherId, item_id: a.mulherId, atividade_id: cadGid, description: '🏠 Visita domiciliar marcada', extra_fields: {'Próximo retorno': a.proxima, Data: dataVm(a.ultima, 'visita')}}, d: a.dias}));
};
/** 🗺️ Roteiro de visitas da semana (Ricardo, 23/12/2026): o mesmo PDF que o Pepe manda toda segunda pelo Telegram. */
window.vmRoteiro = function (gid) {
  if (!grupoCad()) { toast('O roteiro usa as fichas das mulheres, e o seu login não vê MULHERES CADASTRADAS.', 'error'); return; }
  const rt = roteiroVisitasVm(saidas(gid).filter(r => r._tipo === 'visita'), mulheresCad(), hojeIso());
  return gerarRoteiroVisitasPdf(rt, {});
};
/** Painel "📅 Próximas visitas" do diário de bordo: vencidas, em até 5 dias e em dia (toque abre a ficha ou a visita). */
function painelVisitas(gid, todas) {
  const hoje = hojeIso();
  const ag = agendaVisitasVm(todas.filter(r => r._tipo === 'visita'), hoje).filter(a => a.estado !== 'sem-data' && acolhida(mulherPorId(a.mulherId)));
  const rt = grupoCad() ? `<button type="button" class="vm-roteiro-btn" onclick="vmRoteiro('${jsq(gid)}')">🗺️ Roteiro da semana (PDF)</button>` : '';
  if (!ag.length) return rt ? `<section class="vm-agenda is-vazia" aria-label="Roteiro de visitas"><div class="vm-agenda-top"><b>📅 Próximas visitas</b>${rt}</div><small class="vm-agenda-mais">Nenhuma visita marcada ainda. O roteiro traz as mulheres acompanhadas para completar a semana.</small></section>` : '';
  const n = e => ag.filter(a => a.estado === e).length;
  const li = a => `<li class="is-${a.estado}"><button type="button" onclick="${a.mulherId && mulherPorId(a.mulherId) ? `vmAbrirFicha('${jsq(a.mulherId)}')` : `vmVer('${jsq(gid)}','${jsq(a.ultima.id)}')`}"><span class="vm-ag-dia"><b>${esc(dataBrVm(a.proxima).slice(0, 5))}</b><small>${a.dias < 0 ? `há ${-a.dias} d` : a.dias === 0 ? 'hoje' : a.dias === 1 ? 'amanhã' : `em ${a.dias} d`}</small></span><span class="vm-ag-txt"><b>${esc(a.nome)}</b><small>${esc(ESTADOS_VISITA[a.estado].rotulo)}${bairroVm(a.ultima) ? ' · 📍 ' + esc(bairroVm(a.ultima)) : ''}</small></span></button></li>`;
  return `<section class="vm-agenda" aria-label="Próximas visitas domiciliares">
    <div class="vm-agenda-top"><b>📅 Próximas visitas</b>${rt}<span><i class="is-vencida">⚠️ ${n('vencida')} vencida${n('vencida') === 1 ? '' : 's'}</i><i class="is-alerta">⏳ ${n('alerta')} em até ${ALERTA_VISITA_DIAS} dias</i><i class="is-em-dia">✅ ${n('em-dia')} em dia</i></span></div>
    <ol>${ag.slice(0, 6).map(li).join('')}</ol>${ag.length > 6 ? `<small class="vm-agenda-mais">e mais ${ag.length - 6}</small>` : ''}</section>`;
}
