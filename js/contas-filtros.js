// Controle de Contas › FILTROS DE TUDO, IGUAIS EM TODAS AS TELAS (pedido do Ricardo, 23/12/2026):
//   "todas as telas do controle de contas têm que ter o botão de PDF e os filtros de tudo, bem fácil de achar: por ano, por
//    meses, por intervalo de datas, por secretaria, o local, e se o local tiver subdivisões como as USF (escolher USF e ver
//    todas, cada uma separadinha com seus tipos de conta)". Também: tipo de conta e situação.
//
// Uma barra só (no topo do Controle de contas, junto do 📄 PDF) vale para Visão geral, Procurar contas, Lançamentos,
// Vencimentos, Relatório completo e Relatório por secretaria — tela e PDF. Os PDFs mostram no topo os "Filtros aplicados"
// com os nomes desta barra.
//   ler(secId)        → {busca, tipo, ano, pago, mes, de, ate, sec, local} (o que está escolhido agora)
//   passa(F, c, l, cat) → a conta c (do local l) entra?    extra(secId) → só o que a tela antiga não sabia filtrar
//   campos(secId)     → HTML da barra                       aplicados(secId) → [{rot, val}] para o topo dos PDFs
// Ano: por padrão o ano em que estamos (ou o último que tem conta). Intervalo de datas = pela data de vencimento da conta
// (sem ela, a do pagamento; sem as duas, o dia 1º do mês de referência).
(function () {
  const W = window;
  const S = () => W.S || {};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const TIPOS = ['Luz', 'Água', 'Aluguel', 'Internet', 'Telefone', 'Apólice', 'Seguro', 'Multa', 'Outros'];
  const SIT = {'': 'Pagas e a pagar', pago: 'Só as pagas', pendente: 'Só as a pagar', vencida: 'Só as vencidas'};
  const IDS = {busca: 'cc-busca', ano: 'cc-filtro-ano', mes: 'cc-filtro-mes', de: 'cc-filtro-de', ate: 'cc-filtro-ate', sec: 'cc-filtro-sec', local: 'cc-filtro-local', tipo: 'cc-filtro-tipo', pago: 'cc-filtro-pago'};
  const est = new Map();
  const CC = () => W.contasCompleto;
  const pad = n => String(n).padStart(2, '0');
  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const br = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const isPago = c => c?.pago === true || c?.pago === 'true' || c?.pago === 1;
  const anoMes = c => { const m = String(c?.mes_ano || '').match(/^(\d{1,2})\/(\d{4})$/); return m ? {ano: m[2], mes: +m[1]} : null; };
  const dataRef = c => String(c?.data_vencimento || c?.data_pagamento || '').slice(0, 10) || (anoMes(c) ? `${anoMes(c).ano}-${pad(anoMes(c).mes)}-01` : '');

  // grupos que entram no Controle de contas: ele mesmo + SEGUROS (as multas já vêm espelhadas no próprio grupo)
  const escopo = secId => new Set(CC()?.escopo ? CC().escopo(S().secs || [], secId) : [secId]);
  W.ccEscopo = escopo;
  // prédios do controle (com secretaria e grupo), guardados enquanto os dados não mudam
  let cache = {k: '', v: null};
  function base(secId) {
    const s = S(), k = `${secId}|${(s.subitems || []).length}|${(s.items || []).length}|${(s.contas || []).length}|${s.__ver || ''}`;
    if (cache.k === k) return cache.v;
    const gs = escopo(secId);
    const cats = new Map((s.items || []).filter(i => gs.has(i.atividade_id)).map(i => [i.id, i]));
    const items = new Map((s.items || []).map(i => [i.id, i]));
    const predios = new Map();
    for (const l of s.subitems || []) { const cat = cats.get(l.item_id); if (!cat || l.parent_type === 'subitem') continue; predios.set(l.id, CC() ? CC().predioDe(l, cat, items) : {id: l.id, nome: l.description || 'Local', sec: String(cat.description || '').toUpperCase()}); }
    const lista = [...predios.values()];
    const grupos = CC() ? CC().familias(lista) : [];
    const secs = [...new Set(lista.map(p => p.sec))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const anos = [...new Set((s.contas || []).filter(c => gs.has(c.atividade_id)).map(c => anoMes(c)?.ano).filter(Boolean))].sort((a, b) => b.localeCompare(a));
    const tipos = [...new Set([...TIPOS.filter(t => (s.contas || []).some(c => gs.has(c.atividade_id) && (c.tipo || 'Outros') === t)), ...(s.contas || []).filter(c => gs.has(c.atividade_id)).map(c => c.tipo || 'Outros')])];
    cache = {k, v: {predios, lista, grupos, secs, anos, tipos}};
    return cache.v;
  }
  const anoPadrao = secId => { const b = base(secId), a = String(new Date().getFullYear()); return b.anos.includes(a) ? a : (b.anos[0] || ''); };

  function ler(secId) {
    const st = est.get(secId) || {};
    const bar = document.getElementById('cc-filtros-bar');
    if (bar && bar.dataset.sec === secId) for (const [k, id] of Object.entries(IDS)) { const el = document.getElementById(id); if (el) st[k] = el.value; }
    if (st.ano === undefined) st.ano = anoPadrao(secId);
    est.set(secId, st);
    return {busca: '', tipo: '', pago: '', mes: '', de: '', ate: '', sec: '', local: '', ...st};
  }
  // locais que o filtro deixa: secretaria + um local ou um grupo inteiro
  function locaisOk(secId, F) {
    if (!F.sec && !F.local) return null;
    const b = base(secId);
    let ids = null;
    if (F.local.startsWith('f:')) { const g = b.grupos.find(x => x.key === F.local.slice(2)); ids = new Set(g ? g.ids : []); }
    else if (F.local) ids = new Set([F.local]);
    if (F.sec) { const daSec = new Set(b.lista.filter(p => p.sec === F.sec).map(p => p.id)); ids = ids ? new Set([...ids].filter(x => daSec.has(x))) : daSec; }
    return ids;
  }
  /** Só o que as telas antigas não filtravam: mês, intervalo de datas, vencidas, secretaria e local. */
  function extra(secId) {
    const F = ler(secId), ids = locaisOk(secId, F), h = hoje();
    const ativo = !!(F.mes || F.de || F.ate || F.pago === 'vencida' || ids);
    return {F, ativo,
      conta: c => {
        if (F.mes && anoMes(c)?.mes !== Number(F.mes)) return false;
        if (F.de || F.ate) { const r = dataRef(c); if (!r || (F.de && r < F.de) || (F.ate && r > F.ate)) return false; }
        if (F.pago === 'vencida' && (isPago(c) || !(String(c.data_vencimento || '').slice(0, 10) < h) || !c.data_vencimento)) return false;
        if (ids && !ids.has(c.subitem_id)) return false;
        return true;
      },
      local: l => !ids || ids.has(l?.id)};
  }
  /** Tudo junto (tipo, ano, situação + o resto), para quem não tem filtro próprio. */
  function passa(F, c, secId) {
    if (F.tipo && (c.tipo || 'Outros') !== F.tipo) return false;
    if (F.ano && !F.de && !F.ate && anoMes(c)?.ano !== F.ano) return false;
    if (F.pago === 'pago' && !isPago(c)) return false;
    if ((F.pago === 'pendente' || F.pago === 'vencida') && isPago(c)) return false;
    return extra(secId).conta(c);
  }
  const nomeLocal = (secId, v) => { if (!v) return ''; const b = base(secId); if (v.startsWith('f:')) { const g = b.grupos.find(x => x.key === v.slice(2)); return g ? `${g.rot} (todas as ${g.ids.length} unidades)` : ''; } return b.predios.get(v)?.nome || ''; };
  function aplicados(secId, F = ler(secId)) {
    return [{rot: 'Ano', val: F.de || F.ate ? 'pelo período' : (F.ano || 'Todos os anos')}, ...(F.mes ? [{rot: 'Mês', val: MESES[F.mes - 1]}] : []),
      ...(F.de || F.ate ? [{rot: 'Período', val: `${F.de ? br(F.de) : 'início'} a ${F.ate ? br(F.ate) : 'hoje'}`}] : []),
      {rot: 'Secretaria', val: F.sec || 'Todas'}, {rot: 'Local', val: nomeLocal(secId, F.local) || 'Todos'}, {rot: 'Tipo de conta', val: F.tipo || 'Todos'},
      {rot: 'Situação', val: SIT[F.pago] || SIT['']}, ...(String(F.busca || '').trim() ? [{rot: 'Busca', val: `“${String(F.busca).trim()}”`}] : [])];
  }
  const aplicadosTxt = (secId, F) => aplicados(secId, F).map(f => `${f.rot}: ${f.val}`).join(' · ');
  const temFiltro = (secId, F = ler(secId)) => !!(F.tipo || F.pago || F.mes || F.de || F.ate || F.sec || F.local || String(F.busca || '').trim() || F.ano !== anoPadrao(secId));

  function set(secId, k, v) {
    const st = {...ler(secId)};
    st[k] = v;
    if ((k === 'de' || k === 'ate') && v) { st.ano = ''; st.mes = ''; }
    if (k === 'ano' && v) { st.de = ''; st.ate = ''; }
    if (k === 'mes' && v && !st.ano) st.ano = anoPadrao(secId);
    if (k === 'mes' && v) { st.de = ''; st.ate = ''; }
    if (k === 'sec' && v && st.local && !st.local.startsWith('f:') && base(secId).predios.get(st.local)?.sec !== v) st.local = '';
    est.set(secId, st);
    for (const [kk, id] of Object.entries(IDS)) { const el = document.getElementById(id); if (el && el.value !== st[kk]) el.value = st[kk] ?? ''; }
    if (typeof W.ccResetPaginaERender === 'function') W.ccResetPaginaERender(secId); else W.renderControleContas?.(secId);
  }
  function limpar(secId) {
    est.set(secId, {busca: '', tipo: '', pago: '', mes: '', de: '', ate: '', sec: '', local: '', ano: anoPadrao(secId)});
    for (const [k, id] of Object.entries(IDS)) { const el = document.getElementById(id); if (el) el.value = est.get(secId)[k]; }
  }

  /** A barra de filtros (fica no topo de todas as abas do Controle de contas). */
  function campos(secId) {
    const F = ler(secId), b = base(secId), on = v => (v ? 'is-on' : '');
    const opt = (v, txt, sel) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(txt)}</option>`;
    const anos = [...new Set([String(new Date().getFullYear()), ...b.anos])].sort((a, c) => c.localeCompare(a));
    const ch = (k, txt) => `onchange="ccFiltros.set('${esc(secId)}','${k}',this.value)" aria-label="${txt}"`;
    const daSec = F.sec ? b.lista.filter(p => p.sec === F.sec) : b.lista;
    const grupos = CC() ? CC().familias(daSec) : [];
    const porSec = new Map(); for (const p of daSec) { if (!porSec.has(p.sec)) porSec.set(p.sec, []); porSec.get(p.sec).push(p); }
    const locOpts = `${opt('', '📍 Todos os locais', F.local)}${grupos.length ? `<optgroup label="🏘️ Grupos com várias unidades (cada uma separada)">${grupos.map(g => opt('f:' + g.key, `${g.rot} · todas as ${g.ids.length} unidades`, F.local)).join('')}</optgroup>` : ''}${[...porSec.keys()].sort((a, c) => a.localeCompare(c, 'pt-BR')).map(sn => `<optgroup label="🏛️ ${esc(sn)}">${porSec.get(sn).sort((a, c) => a.nome.localeCompare(c.nome, 'pt-BR')).map(p => opt(p.id, p.nome, F.local)).join('')}</optgroup>`).join('')}`;
    const ap = aplicados(secId, F);
    return `<div class="ccfx" role="group" aria-label="Filtros do controle de contas">
      <label class="ccfx-c ${on(F.ano)}"><span>📅 Ano</span><select id="${IDS.ano}" ${ch('ano', 'Ano')}>${opt('', 'Todos os anos', F.ano)}${anos.map(a => opt(a, a + (a === String(new Date().getFullYear()) ? ' (este ano)' : ''), F.ano)).join('')}</select></label>
      <label class="ccfx-c ${on(F.mes)}"><span>🗓️ Mês</span><select id="${IDS.mes}" ${ch('mes', 'Mês')}>${opt('', 'Todos os meses', F.mes)}${MESES.map((m, i) => opt(String(i + 1), m, F.mes)).join('')}</select></label>
      <label class="ccfx-c ccfx-data ${on(F.de)}"><span>De (vencimento)</span><input type="date" id="${IDS.de}" value="${esc(F.de)}" ${ch('de', 'De')}></label>
      <label class="ccfx-c ccfx-data ${on(F.ate)}"><span>Até</span><input type="date" id="${IDS.ate}" value="${esc(F.ate)}" ${ch('ate', 'Até')}></label>
      <label class="ccfx-c ccfx-larga ${on(F.sec)}"><span>🏛️ Secretaria</span><select id="${IDS.sec}" ${ch('sec', 'Secretaria')}>${opt('', 'Todas as secretarias', F.sec)}${b.secs.map(n => opt(n, n, F.sec)).join('')}</select></label>
      <label class="ccfx-c ccfx-larga ${on(F.local)}"><span>📍 Local ou grupo (ex.: USF)</span><select id="${IDS.local}" ${ch('local', 'Local')}>${locOpts}</select></label>
      <label class="ccfx-c ${on(F.tipo)}"><span>🧾 Tipo de conta</span><select id="${IDS.tipo}" ${ch('tipo', 'Tipo de conta')}>${opt('', 'Todos os tipos', F.tipo)}${b.tipos.map(t => opt(t, t, F.tipo)).join('')}</select></label>
      <label class="ccfx-c ${on(F.pago)}"><span>✅ Situação</span><select id="${IDS.pago}" ${ch('pago', 'Situação')}>${Object.entries(SIT).map(([v, t]) => opt(v, t, F.pago)).join('')}</select></label>
      ${temFiltro(secId, F) ? `<button type="button" class="btn-action ccn-clear" onclick="ccLimparFiltros('${esc(secId)}')">✕ Limpar filtros</button>` : ''}
    </div>
    <p class="ccfx-ap"><b>Filtros aplicados:</b> ${ap.map(f => `${esc(f.rot)}: <b>${esc(f.val)}</b>`).join(' · ')}</p>`;
  }

  W.ccFiltros = {ler, set, limpar, extra, passa, campos, aplicados, aplicadosTxt, temFiltro, anoPadrao, base, nomeLocal, dataRef, SIT, MESES};
})();
