/* ── CONTROLE DE CONTAS · TELA SIMPLES (pedido do Ricardo, 13/12/2026) ──
   "Recrie isso para uma coisa totalmente fácil de entender, compacta e super simples, layout agradável,
   que qualquer pessoa entenda e confira as informações que quiser. Me surpreenda espetacularmente."

   Uma tela só, de cima para baixo, no ritmo da neuroarquitetura (docs/NEURO-UX.md):
   1. Abertura: saudação + a situação em UMA frase + anel do que já foi pago.
   2. Período: ‹ mês › com Mês / Ano / Tudo — um toque troca.
   3. Três números: Total · Pago · A pagar (zeros calmos; vermelho só quando há vencida de verdade).
   4. Uma busca que acha tudo (local, tipo, mês, valor, nº da fatura, conta contrato) em todos os meses.
   5. Fichas de situação e de tipo numa linha cada.
   6. Ver por 🏢 Local (agrupado por setor) ou 📋 Lista. Toque no local → página do local com a
      "linha do ano" (12 bolinhas por tipo: verde paga, âmbar a pagar, vermelha vencida). Toque na conta →
      ficha embaixo só com o que está preenchido, comprovante e as ações (Pagar, Editar, Excluir).
   7. "Mais ferramentas": 📊 Relatório completo (também no topo), Vencimentos, Relatório por secretaria, Cadastro dos locais, PDF e a tela completa antiga.
   Nada aqui grava dados: as ações usam as mesmas funções da tela antiga (ccPagarRapido, ccLancar,
   ccOpenLancamentoModal, ccDeleteLancamento, ccOpenLocalModal) e o PDF usa W.ccProcurarPdf. */
(function(){
  'use strict';
  const W = window;
  const e = s => (typeof W.esc === 'function' ? W.esc(s) : String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  const money = v => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const short = v => { const n = Number(v) || 0, a = Math.abs(n); if (a >= 1e6) return 'R$ ' + (n / 1e6).toLocaleString('pt-BR', {maximumFractionDigits: 2}) + ' mi'; if (a >= 1e4) return 'R$ ' + (n / 1e3).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' mil'; return money(n); };
  const pad = n => String(n).padStart(2, '0');
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
  const isoBR = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const diasAte = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - h) / 864e5); };
  const isPago = c => c && (c.pago === true || c.pago === 'true' || c.pago === 1);
  const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const LETRA = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const TIPO = {
    'Luz': {ico: '💡', cor: 'luz'}, 'Água': {ico: '💧', cor: 'agua'}, 'Aluguel': {ico: '🏠', cor: 'aluguel'}, 'Internet': {ico: '🌐', cor: 'net'},
    'Telefone': {ico: '📞', cor: 'net'}, 'Apólice': {ico: '📜', cor: 'seguro'}, 'Seguro': {ico: '🛡️', cor: 'seguro'}, 'Multa': {ico: '🚨', cor: 'multa'}, 'Outros': {ico: '🧾', cor: 'outro'},
  };
  const tipoDe = c => (c && c.tipo) || 'Outros';
  const tipoInfo = t => TIPO[t] || TIPO.Outros;
  const mesNum = mesAno => { const m = String(mesAno || '').match(/^(\d{1,2})\/(\d{4})$/); return m ? (+m[2]) * 12 + (+m[1] - 1) : -1; };
  const mesDeNum = n => `${pad(n % 12 + 1)}/${Math.floor(n / 12)}`;
  const mesCurto = mesAno => { const n = mesNum(mesAno); return n < 0 ? (mesAno || 'Sem mês') : `${MES3[n % 12]}/${Math.floor(n / 12)}`; };
  const mesLongo = mesAno => { const n = mesNum(mesAno); return n < 0 ? 'Sem mês' : `${MESES[n % 12]} de ${Math.floor(n / 12)}`; };
  const anoDe = c => String(c.mes_ano || '').split('/')[1] || '';
  const sitDe = c => isPago(c) ? 'pago' : (diasAte(c.data_vencimento) ?? 1) < 0 ? 'vencida' : 'pendente';
  const soma = xs => xs.reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
  const F = () => W.ccFacil || {};
  const secretariaDo = (local, cat) => (F().secretariaDo ? F().secretariaDo(local, cat) : (cat?.description || 'Sem secretaria'));
  const setorIco = nome => { const n = norm(nome); return /SAUDE|HOSPITAL|USF|POSTO/.test(n) ? '🩺' : /ESCOLA|EDUCA|CRECHE/.test(n) ? '📚' : /ASSIST|SOCIAL|CRAS|CREAS/.test(n) ? '🤝' : /SECRETARIA|GABINETE|PREFEITURA/.test(n) ? '🏛️' : /SEGURO|VEICULO|FROTA/.test(n) ? '🚗' : /ILUMINA|POSTE/.test(n) ? '🌙' : '🏢'; };

  /* ── onde fica e de qual secretaria (pedido do Ricardo, 14/12/2026): "super super super organizado separado por distritos
     e se for da área urbana identifica direitinho tudo" + "dentro de cada distrito ou área urbana vc separa também tudo organizado
     por secretaria". A região vem do campo "Região" do cadastro; sem ele, do nome, do endereço e do distrito (js/regiao-local.js). */
  const RG = () => W.regiaoLocal;
  const _rgCache = new WeakMap();
  function regiaoDe(local){
    if (!local) return RG()?.REGIOES?.sem || {chave: 'sem', nome: 'Local sem região no cadastro', curto: 'Sem região', ico: '❔', ordem: 5};
    if (_rgCache.has(local)) return _rgCache.get(local);
    let r;
    try {
      const cad = W.cadastroLinks?.fields ? W.cadastroLinks.fields(local) : null;
      const ef = Object.assign({}, cad && typeof cad === 'object' ? cad : {}, local.extra_fields && typeof local.extra_fields === 'object' ? local.extra_fields : {});
      r = RG() ? RG().regiaoDoLocal({description: local.description, extra_fields: ef}) : null;
    } catch (_) { r = null; }
    r = r || {chave: 'sem', nome: 'Local sem região no cadastro', curto: 'Sem região', ico: '❔', ordem: 5};
    _rgCache.set(local, r);
    return r;
  }
  const ordemRegiao = (a, b) => a.ordem - b.ordem || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
  // secretaria responsável: "Unidade Vinculada" do cadastro; sem ela, a categoria vira a secretaria certa
  const SEC_DA_CAT = {'ESCOLAS': 'EDUCAÇÃO', 'UNIDADES DE SAUDE': 'SAÚDE', 'ASSISTENCIA SOCIAL': 'ASSISTÊNCIA SOCIAL', 'SECRETARIAS': ''};
  function secretariaNome(local, cat){
    const bruto = String(secretariaDo(local, cat) || '').trim(), n = norm(bruto), nc = norm(cat?.description);
    let nome = bruto;
    if (n === nc && nc in SEC_DA_CAT) nome = SEC_DA_CAT[nc];
    if (/^GABINETE/.test(norm(nome))) nome = 'GABINETE';
    if (/^SECRETARIA (MUNICIPAL )?DE /.test(norm(nome))) nome = nome.replace(/^secretaria (municipal )?de /i, '');
    if (!nome) return 'Outros locais';
    return RG()?.nomeBonito ? RG().nomeBonito(nome) : nome;
  }
  const secIco = nome => { const n = norm(nome); return /SAUDE/.test(n) ? '🩺' : /EDUCA/.test(n) ? '📚' : /ASSIST|SOCIAL/.test(n) ? '🤝' : /HIDRIC|AGUA/.test(n) ? '💧' : /INFRA|OBRAS/.test(n) ? '🏗️' : /AGRIC/.test(n) ? '🌾' : /CULTURA|ESPORTE/.test(n) ? '🎭' : /SEGURAN|MOBILID/.test(n) ? '🚦' : /FINAN/.test(n) ? '💰' : /ADMIN|GABINETE|PREFEIT/.test(n) ? '🏛️' : /MULHER/.test(n) ? '💜' : /OUTROS/.test(n) ? '📦' : '🏢'; };
  W.csRegiaoDe = regiaoDe; W.csSecretariaNome = secretariaNome;

  /* ── dados ── */
  function base(secId){
    const S = W.S || {secs: [], items: [], subitems: [], contas: []};
    const gs = (W.ccEscopo?W.ccEscopo(secId):new Set([secId]));
    const cats = new Map(S.items.filter(i => gs.has(i.atividade_id)).map(i => [i.id, i]));
    const locais = S.subitems.filter(l => l.parent_type !== 'subitem' && cats.has(l.item_id));
    const locMap = new Map(locais.map(l => [l.id, l]));
    const contas = S.contas.filter(c => gs.has(c.atividade_id) || locMap.has(c.subitem_id));
    const linhas = contas.map(c => { const local = locMap.get(c.subitem_id), cat = cats.get(local?.item_id || c.item_id); return {c, local, cat, sit: sitDe(c)}; });
    return {S, sec: S.secs.find(s => s.id === secId), cats, locais, locMap, linhas};
  }
  const _estado = new Map();
  function estado(secId, linhas){
    if (!_estado.has(secId)) {
      // começa no mês de hoje; se ele ainda não tem conta, no mês mais recente que tem
      const hoje = new Date(), atual = hoje.getFullYear() * 12 + hoje.getMonth();
      const meses = [...new Set((linhas || []).map(x => mesNum(x.c.mes_ano)).filter(n => n >= 0))].sort((a, b) => b - a);
      const mes = meses.includes(atual) ? atual : (meses.find(n => n <= atual) ?? meses[0] ?? atual);
      // abre no ANO (pedido do Ricardo, 14/12/2026: "onde fica selecionado inicialmente por padrão o card de mês eu quero que seja o card de ano")
      _estado.set(secId, {escopo: 'ano', mes, q: '', sit: '', tipo: '', regiao: '', ver: 'local', local: '', ano: '', limite: 80, fechados: new Set()});
    }
    return _estado.get(secId);
  }
  W.csEstado = secId => _estado.get(secId);

  /* ── filtros ── */
  function noPeriodo(st, x){
    if (st.q) return true; // a busca procura em todos os meses
    if (st.escopo === 'tudo') return true;
    const n = mesNum(x.c.mes_ano);
    if (st.escopo === 'ano') return n >= 0 && Math.floor(n / 12) === Math.floor(st.mes / 12);
    return n === st.mes;
  }
  function filtrar(st, linhas){
    const toks = F().tokens ? F().tokens(st.q) : norm(st.q).split(/\s+/).filter(Boolean);
    const casa = (x) => !toks.length || (F().textoBusca && F().casa ? F().casa(F().textoBusca(x.c, x.local, x.cat), toks) : toks.every(t => norm([x.local?.description, x.cat?.description, x.c.tipo, x.c.mes_ano, x.c.observacao, x.c.valor].join(' ')).includes(t)));
    const periodo = linhas.filter(x => noPeriodo(st, x) && casa(x));
    const porTipo = periodo.filter(x => (!st.tipo || tipoDe(x.c) === st.tipo) && (!st.regiao || regiaoDe(x.local).chave === st.regiao));
    const visiveis = porTipo.filter(x => !st.sit || (st.sit === 'aberta' ? x.sit !== 'pago' : x.sit === st.sit));
    return {periodo, porTipo, visiveis, toks};
  }
  const rotuloPeriodo = st => st.q ? 'a busca' : st.escopo === 'tudo' ? 'todos os meses' : st.escopo === 'ano' ? String(Math.floor(st.mes / 12)) : mesLongo(mesDeNum(st.mes)).toLowerCase().replace(/^./, c => c.toUpperCase());

  /* ── peças ── */
  const ring = (pct) => (W.ccnRing ? W.ccnRing(pct, 'pago') : `<b>${Math.round(pct)}%</b>`);
  const pctPago = (total, pago, n, nPagas) => total > 0 ? Math.floor(pago * 1000 / total) / 10 : (n && nPagas === n ? 100 : 0);
  function sitTexto(x){
    const c = x.c, d = diasAte(c.data_vencimento);
    if (x.sit === 'pago') return {txt: c.data_pagamento ? `Paga em ${isoBR(c.data_pagamento)}` : 'Paga', tom: 'ok', ico: '✓'};
    if (d == null) return {txt: 'A pagar', tom: 'pend', ico: '⏳'};
    if (d < 0) return {txt: `Vencida há ${-d} dia${-d > 1 ? 's' : ''}`, tom: 'late', ico: '!'};
    if (d === 0) return {txt: 'Vence hoje', tom: 'soon', ico: '⏰'};
    if (d <= 7) return {txt: `Vence em ${d} dia${d > 1 ? 's' : ''}`, tom: 'soon', ico: '⏰'};
    return {txt: `Vence ${isoBR(c.data_vencimento)}`, tom: 'pend', ico: '⏳'};
  }
  const temAnexo = id => (W.anexosDe ? W.anexosDe('conta', id).length : 0) > 0;
  const anexoTitulo = id => { const l = W.anexosDe ? W.anexosDe('conta', id) : []; const f = l.some(a => a.tipo !== 'comprovante'), c = l.some(a => a.tipo === 'comprovante'); return f && c ? 'Tem fatura e comprovante' : c ? 'Tem comprovante de pagamento' : 'Tem fatura'; };
  const hl = (txt, toks) => (toks && toks.length && typeof W._ccHighlight === 'function') ? W._ccHighlight(txt, toks) : e(txt);
  function contaRow(x, toks, opt = {}){
    const c = x.c, t = tipoDe(c), info = tipoInfo(t), s = sitTexto(x);
    const onde = opt.semLocal ? `${t} · ${mesCurto(c.mes_ano)}` : `${t} · ${mesCurto(c.mes_ano)}`;
    return `<button type="button" class="cs-row is-${x.sit}" data-cs="conta" data-v="${e(c.id)}" aria-label="${e(`${x.local?.description || 'Local'}, ${t}, ${mesLongo(c.mes_ano)}, ${money(c.valor)}, ${s.txt}`)}">
      <span class="cs-ico t-${info.cor}" aria-hidden="true">${info.ico}</span>
      <span class="cs-row-main">${opt.semLocal ? `<b class="cs-row-tit">${e(mesLongo(c.mes_ano))}</b>` : `<b class="cs-row-tit">${hl(x.local?.description || 'Local removido', toks)}</b>`}
        <small class="cs-row-sub">${e(opt.semLocal ? t : onde)}${temAnexo(c.id) ? ` · <span class="cs-clip" title="${e(anexoTitulo(c.id))}">📎</span>` : ''}</small></span>
      <span class="cs-row-end"><b class="cs-money" title="${e(money(c.valor))}">${e(money(c.valor))}</b><em class="cs-pill is-${s.tom}">${e(s.txt)}</em></span>
    </button>`;
  }

  /* ── tela principal ── */
  /* ── Voltar (pedido do Ricardo, 14/12/2026): "quando eu apertar em voltar na tela tem que voltar para tela pai".
     A página de um local ganha um passo próprio no histórico do navegador: o Voltar do navegador, o Voltar azul da
     barra do topo e o caminho levam de volta para todas as contas; da tela das contas, o Voltar leva à Visão geral. */
  const localDoHistorico = secId => { const h = W.history?.state; return h && h.csSec === secId && h.csLocal ? String(h.csLocal) : ''; };
  function irParaLocal(secId, localId, ano = ''){
    const st = estado(secId);
    if (!st.local) st.yLista = W.scrollY;
    st.local = localId; st.ano = ano;
    try {
      const h = W.history.state || {};
      if (h.csSec === secId && h.csLocal) W.history.replaceState({...h, csLocal: localId}, '', W.location.href);
      else W.history.pushState({...h, csSec: secId, csLocal: localId}, '', W.location.href);
    } catch (_) {}
    render(secId);
    W.scrollTo({top: 0, behavior: 'instant'});
  }
  function voltarParaLista(secId){
    if (localDoHistorico(secId)) { W.history.back(); return; } // o popstate redesenha a lista
    const st = estado(secId); st.local = ''; render(secId);
  }
  W.csVoltarLista = voltarParaLista;
  W.csIrLocal = irParaLocal;

  function render(secId){
    const B = base(secId); if (!B.sec) return;
    const st = estado(secId, B.linhas);
    W.curSecId = secId;
    const content = document.getElementById('content'); if (!content) return;
    const doHist = localDoHistorico(secId), saiuDoLocal = !!st.local && !doHist;
    st.local = doHist && B.locMap.has(doHist) ? doHist : '';
    if (W.anexosCarregar && !W.anexosProntos?.()) W.anexosCarregar(); // o clipe 📎 aparece quando os anexos chegam
    const naPagina = !!st.local;
    const html = naPagina ? paginaLocal(secId, B, st) : inicio(secId, B, st);
    const y = saiuDoLocal ? (st.yLista || 0) : W.scrollY;
    if (saiuDoLocal) render.__manterRolagem = true;
    content.innerHTML = html;
    if (naPagina) {
      const local = B.locMap.get(st.local), alvo = JSON.stringify(secId);
      W.setNavLeaf?.({selector: '.cs-pag', icon: '🏢', label: local.description || 'Local', back: `csVoltarLista(${alvo})`, parentGo: `csVoltarLista(${alvo})`});
    }
    content.querySelector('.cs')?.addEventListener('click', ev => clique(secId, ev));
    content.querySelector('.cs')?.addEventListener('change', ev => mudanca(secId, ev));
    const q = content.querySelector('#cs-q');
    if (q) q.addEventListener('input', () => { clearTimeout(W.__csQT); W.__csQT = setTimeout(() => { st.q = q.value; st.limite = 80; const pos = q.selectionStart; render(secId); const n = document.getElementById('cs-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }, 260); });
    requestAnimationFrame(() => W.ccOverviewEnhance?.(content));
    W.csAtualizarMenu?.();
    if (render.__manterRolagem) { render.__manterRolagem = false; requestAnimationFrame(() => W.scrollTo({top: y, behavior: 'instant'})); }
  }
  W.csRender = render;
  const rerender = (secId, manter = true) => { render.__manterRolagem = manter; render(secId); };

  function inicio(secId, B, st){
    const {sec, linhas} = B;
    const {periodo, porTipo, visiveis, toks} = filtrar(st, linhas);
    const total = soma(porTipo), pagas = porTipo.filter(x => x.sit === 'pago'), pago = soma(pagas);
    const abertas = porTipo.filter(x => x.sit !== 'pago'), vencidas = porTipo.filter(x => x.sit === 'vencida');
    const aPagar = total - pago, pct = pctPago(total, pago, porTipo.length, pagas.length);
    const per = rotuloPeriodo(st);
    // situação em uma frase
    let humor, titulo, frase;
    if (!linhas.length) { humor = 'calm'; titulo = 'Nenhuma conta lançada ainda'; frase = 'Toque em “＋ Lançar conta” para registrar a primeira.'; }
    else if (!porTipo.length) { humor = 'calm'; titulo = st.q ? 'Nada encontrado' : `Nenhuma conta em ${per}`; frase = st.q ? 'Tente só uma palavra, como o nome do local ou o valor.' : 'Troque o período com as setas ou toque em “Tudo”.'; }
    else if (vencidas.length) { humor = 'alert'; titulo = `${plural(vencidas.length, 'conta vencida pede', 'contas vencidas pedem')} atenção`; frase = `${money(soma(vencidas))} em atraso. As vencidas aparecem primeiro, comece pela mais antiga.`; }
    else if (abertas.length) { humor = 'focus'; titulo = st.q ? `${plural(porTipo.length, 'conta encontrada', 'contas encontradas')}` : `Faltam ${plural(abertas.length, 'conta', 'contas')} para fechar ${st.escopo === 'mes' ? per.toLowerCase() : per}`; frase = pago > 0.004 ? `${money(aPagar)} a pagar de ${money(total)}. Já foram pagos ${money(pago)}.` : `${money(aPagar)} a pagar. Nenhuma paga ainda.`; }
    else { humor = 'done'; titulo = st.q ? `${plural(porTipo.length, 'conta encontrada', 'contas encontradas')}, tudo pago` : `${per} está em dia ✨`; frase = `${plural(pagas.length, 'conta paga', 'contas pagas')}, somando ${money(total)}. Bom trabalho!`; }
    const h = new Date().getHours(), saud = h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const nome = String(W.S?.me?.display_name || W.S?.me?.name || '').trim().split(/\s+/)[0];
    const hoje = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
    const nomeCtrl = sec.name && !/^CONTROLE DE CONTAS$/i.test(sec.name.trim()) ? sec.name : 'Contas da Prefeitura';

    // período
    const mesesComConta = [...new Set(linhas.map(x => mesNum(x.c.mes_ano)).filter(n => n >= 0))].sort((a, b) => a - b);
    const anos = [...new Set(mesesComConta.map(n => Math.floor(n / 12)))];
    const passo = d => {
      if (st.escopo === 'ano') { const i = anos.indexOf(Math.floor(st.mes / 12)); return anos[i + d] != null; }
      return mesesComConta.some(n => d < 0 ? n < st.mes : n > st.mes);
    };
    const opcoesPeriodo = st.escopo === 'ano' ? anos.map(a => `<option value="${a * 12 + (st.mes % 12)}" ${a === Math.floor(st.mes / 12) ? 'selected' : ''}>${a}</option>`).join('')
      : [...mesesComConta].reverse().map(n => `<option value="${n}" ${n === st.mes ? 'selected' : ''}>${MESES[n % 12]} ${Math.floor(n / 12)}</option>`).join('') + (mesesComConta.includes(st.mes) ? '' : `<option value="${st.mes}" selected>${MESES[st.mes % 12]} ${Math.floor(st.mes / 12)}</option>`);
    const seg = (v, txt) => `<button type="button" class="cs-seg-b ${st.escopo === v ? 'is-on' : ''}" aria-pressed="${st.escopo === v}" data-cs="escopo" data-v="${v}">${txt}</button>`;
    const periodoHtml = st.q ? `<div class="cs-busca-nota"><span>🔎 Procurando “${e(st.q.trim())}” em todos os meses</span><button type="button" data-cs="limpar-busca">✕ Limpar</button></div>`
      : `<div class="cs-periodo">
        <div class="cs-mesnav ${st.escopo === 'tudo' ? 'is-off' : ''}">
          <button type="button" class="cs-seta" data-cs="passo" data-v="-1" ${st.escopo === 'tudo' || !passo(-1) ? 'disabled' : ''} aria-label="Período anterior">‹</button>
          ${st.escopo === 'tudo' ? '<span class="cs-mes-sel is-todos">Todos os meses</span>' : `<label class="cs-mes-sel"><span class="cs-sr">Escolher o período</span><select id="cs-mes" data-cs-change="mes">${opcoesPeriodo}</select></label>`}
          <button type="button" class="cs-seta" data-cs="passo" data-v="1" ${st.escopo === 'tudo' || !passo(1) ? 'disabled' : ''} aria-label="Próximo período">›</button>
        </div>
        <div class="cs-seg" role="group" aria-label="Tamanho do período">${seg('mes', 'Mês')}${seg('ano', 'Ano')}${seg('tudo', 'Tudo')}</div>
      </div>`;

    // números
    const tile = (cls, ico, lbl, val, sub, acao) => `<button type="button" class="cs-num ${cls}" data-cs="sit" data-v="${acao}" aria-pressed="${st.sit === acao && !!acao}" title="${e(lbl + ': ' + money(val))}"><span class="cs-num-ico" aria-hidden="true">${ico}</span><span class="cs-num-lbl">${lbl}</span><b class="cs-num-val ccn-fit">${e(money(val))}</b><small>${sub}</small></button>`;
    const nums = `<div class="cs-nums">
      ${tile('is-total' + (!st.sit ? ' is-on' : ''), '🧾', 'Total', total, plural(porTipo.length, 'conta', 'contas'), '')}
      ${tile('is-paid' + (st.sit === 'pago' ? ' is-on' : ''), '✅', 'Pago', pago, plural(pagas.length, 'paga', 'pagas'), 'pago')}
      ${tile((aPagar > 0.004 ? (vencidas.length ? 'is-late' : 'is-pend') : 'is-zero') + (st.sit === 'aberta' ? ' is-on' : ''), aPagar > 0.004 ? '⏳' : '🎉', 'A pagar', aPagar, aPagar > 0.004 ? (vencidas.length ? `${plural(vencidas.length, 'vencida', 'vencidas')}` : plural(abertas.length, 'conta', 'contas')) : 'nada em aberto', 'aberta')}
    </div>`;

    // fichas
    const cont = {'': porTipo.length, aberta: abertas.length, vencida: vencidas.length, pago: pagas.length};
    const chip = (v, ico, txt, tom) => (v && !cont[v] && st.sit !== v) ? '' : `<button type="button" class="cs-chip ${tom || ''} ${st.sit === v ? 'is-on' : ''}" aria-pressed="${st.sit === v}" data-cs="sit" data-v="${v}"><span aria-hidden="true">${ico}</span>${txt}<b>${cont[v].toLocaleString('pt-BR')}</b></button>`;
    const tiposCont = {}; periodo.filter(x => !st.regiao || regiaoDe(x.local).chave === st.regiao).forEach(x => { const t = tipoDe(x.c); tiposCont[t] = (tiposCont[t] || 0) + 1; });
    const tipos = Object.keys(tiposCont).sort((a, b) => tiposCont[b] - tiposCont[a]);
    if (st.tipo && !tipos.includes(st.tipo)) tipos.unshift(st.tipo);
    // a tela tem sempre a mesma arrumação (pedido do Ricardo, 14/12/2026): a fileira de tipos aparece mesmo com um tipo só
    const chipsTipo = tipos.length || st.tipo ? `<div class="cs-chips" role="group" aria-label="Tipo de conta"><button type="button" class="cs-chip ${!st.tipo ? 'is-on' : ''}" aria-pressed="${!st.tipo}" data-cs="tipo" data-v="">Todos os tipos</button>${tipos.map(t => `<button type="button" class="cs-chip t-${tipoInfo(t).cor} ${st.tipo === t ? 'is-on' : ''}" aria-pressed="${st.tipo === t}" data-cs="tipo" data-v="${e(t)}"><span aria-hidden="true">${tipoInfo(t).ico}</span>${e(t)}<b>${(tiposCont[t] || 0).toLocaleString('pt-BR')}</b></button>`).join('')}</div>` : '';
    // 📍 onde fica: área urbana, cada distrito, zona rural…
    const regCont = new Map(); periodo.filter(x => !st.tipo || tipoDe(x.c) === st.tipo).forEach(x => { const r = regiaoDe(x.local); const g = regCont.get(r.chave) || {r, n: 0}; g.n++; regCont.set(r.chave, g); });
    const regs = [...regCont.values()].sort((a, b) => ordemRegiao(a.r, b.r));
    const regSel = st.regiao && regCont.get(st.regiao)?.r;
    const chipsRegiao = regs.length ? `<div class="cs-chips cs-chips-reg" role="group" aria-label="Onde fica"><span class="cs-chips-lbl" aria-hidden="true">📍 Onde fica</span><button type="button" class="cs-chip ${!st.regiao ? 'is-on' : ''}" aria-pressed="${!st.regiao}" data-cs="regiao" data-v="">Todos os lugares</button>${regs.map(g => `<button type="button" class="cs-chip cs-chip-reg ${st.regiao === g.r.chave ? 'is-on' : ''}" aria-pressed="${st.regiao === g.r.chave}" data-cs="regiao" data-v="${e(g.r.chave)}"><span aria-hidden="true">${g.r.ico}</span>${e(g.r.curto || g.r.nome)}<b>${g.n.toLocaleString('pt-BR')}</b></button>`).join('')}${st.regiao && !regSel ? `<button type="button" class="cs-chip is-on" aria-pressed="true" data-cs="regiao" data-v="">✕ Lugar escolhido</button>` : ''}</div>` : '';
    const chipsSit = `<div class="cs-chips" role="group" aria-label="Situação">${chip('', '📋', 'Todas')}${chip('aberta', '⏳', 'A pagar', 'is-pend')}${chip('vencida', '🔴', 'Vencidas', 'is-late')}${chip('pago', '✅', 'Pagas', 'is-paid')}</div>`;

    // corpo
    const verSeg = (v, txt) => `<button type="button" class="cs-seg-b ${st.ver === v ? 'is-on' : ''}" aria-pressed="${st.ver === v}" data-cs="ver" data-v="${v}">${txt}</button>`;
    const corpo = !visiveis.length ? `<p class="cs-vazio">🌿 ${porTipo.length ? 'Nenhuma conta com essa escolha.' : st.q ? 'Nada encontrado com essa busca.' : `Nenhuma conta em ${e(per.toLowerCase())}.`}${st.sit || st.tipo || st.q || st.regiao ? ' <button type="button" data-cs="limpar">✕ Limpar a escolha</button>' : ''}</p>`
      : st.ver === 'lista' ? lista(secId, st, visiveis, toks) : porLocal(secId, B, st, visiveis, toks);

    // PDF usa o mesmo desenho do relatório "Contas encontradas" (site e bot do Telegram)
    (W.__ccProcurar ||= {})[secId] = {lista: visiveis, total: soma(visiveis), pago: soma(visiveis.filter(x => x.sit === 'pago')), nVenc: visiveis.filter(x => x.sit === 'vencida').length,
      filtrosTxt: [st.q ? `“${st.q.trim()}”` : per, regSel && (regSel.curto || regSel.nome), st.tipo, st.sit && {aberta: 'A pagar', vencida: 'Vencidas', pago: 'Pagas'}[st.sit]].filter(Boolean), titulo, frase};

    const porta = (acao, ico, tit, sub) => `<button type="button" class="cs-porta" data-cs="${acao}"><span class="cs-porta-ico" aria-hidden="true">${ico}</span><span><b>${tit}</b><small>${sub}</small></span></button>`;
    const admin = W.S?.isAdmin;
    const outros = controlesVisiveis().filter(g => g.id !== secId);
    return `<div class="cs" data-sec="${e(secId)}">
      <section class="cs-hero is-${humor}">
        <div class="cs-hero-txt">
          <span class="cs-data">${e(hoje)}</span>
          <span class="cs-ola">${saud}${nome ? ', ' + e(nome) : ''} 👋 · ${e(nomeCtrl)}</span>
          <h2 class="cs-titulo">${e(titulo)}</h2>
          <p class="cs-frase">${e(frase)}</p>
          <div class="cs-hero-acts">
            <button type="button" class="cs-lancar" data-cs="lancar">＋ Lançar conta</button>
            <button type="button" class="cs-ver-venc cs-pdf-top" data-cs="pdf">📄 PDF desta tela</button>
            ${W.ccCompletoHtml ? '<button type="button" class="cs-ver-venc cs-rel-completo" data-cs="rel-completo">📊 Relatório completo</button>' : ''}
            ${W.ccFiltros ? '<button type="button" class="cs-ver-venc cs-filtros-tudo" data-cs="procurar">🧭 Filtros de tudo (secretaria, local, USF, datas)</button>' : ''}
            ${vencidas.length && st.sit !== 'vencida' ? '<button type="button" class="cs-ver-venc" data-cs="sit" data-v="vencida">Ver as vencidas</button>' : ''}
          </div>
          ${outros.length ? `<span class="cs-outros">Também: ${outros.map(g => `<button type="button" data-cs="outro-controle" data-v="${e(g.id)}">${setorIco(g.name)} ${e(g.name)}</button>`).join('')}</span>` : ''}
        </div>
        <div class="cs-hero-ring" aria-hidden="${!porTipo.length}">${porTipo.length ? ring(pct) : '<span class="cs-folha">🌿</span>'}</div>
        <svg class="cs-onda" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 C60 6 120 36 200 20 S330 4 400 18 V40 H0Z"/></svg>
      </section>
      ${periodoHtml}
      ${nums}
      <label class="cs-busca"><span class="cs-busca-ico" aria-hidden="true">🔎</span><span class="cs-sr">Procurar uma conta</span>
        <input id="cs-q" type="search" value="${e(st.q)}" placeholder="Procure: escola, CAPS, luz, 15,15, nº da fatura…" autocomplete="off" enterkeyhint="search"></label>
      ${chipsSit}
      ${chipsTipo}
      ${chipsRegiao}
      <div class="cs-barra"><span class="cs-barra-txt">${visiveis.length ? plural(visiveis.length, 'conta', 'contas') : ''}</span><div class="cs-seg cs-ver" role="group" aria-label="Ver por">${verSeg('local', '🏢 Por local')}${verSeg('lista', '📋 Lista')}</div></div>
      ${corpo}
      <section class="cs-mais" aria-label="Mais ferramentas">
        <h3>🧰 Mais ferramentas</h3>
        <div class="cs-portas">
          ${W.ccCompletoHtml ? porta('rel-completo', '📊', 'Relatório completo', 'todas as contas do ano por secretaria e prédio, com PDF') : ''}
          ${porta('pdf', '📄', 'PDF desta tela', 'as contas que você está vendo')}
          ${porta('vencimentos', '⏰', 'Vencimentos', 'o que vence nos próximos 30 dias')}
          ${porta('relatorio', '📑', 'Relatório por secretaria', 'totais de cada secretaria')}
          ${porta('cadastro', '🏢', 'Cadastro dos locais', 'dados de cada prédio')}
          ${porta('fichas', '🗃️', 'Fichas dos locais', 'Celpe, Compesa e tudo de cada prédio, em tabelinhas')}
          ${porta('completa', '🗂️', 'Tela completa', 'a visão antiga, com tudo')}
          ${admin ? porta('ajustes', '⚙️', 'Ajustes', 'categorias, colunas e nome') : ''}
        </div>
      </section>
      <button type="button" class="cs-fab" data-cs="lancar" aria-label="Lançar uma conta nova">＋<span> Lançar conta</span></button>
    </div>`;
  }

  // 🏢 por local: ONDE FICA (área urbana, cada distrito, zona rural…) → SECRETARIA → prédio/local (pedido do Ricardo, 14/12/2026)
  function porLocal(secId, B, st, visiveis, toks){
    const porLoc = new Map();
    for (const x of visiveis) { const k = x.local?.id || 'sem'; if (!porLoc.has(k)) porLoc.set(k, []); porLoc.get(k).push(x); }
    const porReg = new Map();
    for (const [, xs] of porLoc) {
      const local = xs[0].local, r = regiaoDe(local), sec = secretariaNome(local, xs[0].cat);
      if (!porReg.has(r.chave)) porReg.set(r.chave, {r, secs: new Map()});
      const g = porReg.get(r.chave);
      if (!g.secs.has(sec)) g.secs.set(sec, []);
      g.secs.get(sec).push({local, xs});
    }
    const regioes = [...porReg.values()].sort((a, b) => ordemRegiao(a.r, b.r));
    const peso = l => l.xs.some(x => x.sit === 'vencida') ? 0 : l.xs.some(x => x.sit !== 'pago') ? 1 : 2;
    const situ = xs => { const venc = xs.filter(x => x.sit === 'vencida').length, ab = xs.filter(x => x.sit !== 'pago').length; return venc ? {c: 'late', t: `${venc} vencida${venc > 1 ? 's' : ''}`} : ab ? {c: 'pend', t: `${ab} a pagar`} : {c: 'ok', t: '✓ em dia'}; };
    const nLoc = g => [...g.secs.values()].reduce((n, ls) => n + ls.length, 0);
    // índice rápido: um toque leva ao bloco do lugar
    const indice = regioes.length > 1 ? `<nav class="cs-reg-indice" aria-label="Ir para o lugar">${regioes.map(g => { const xs = [...g.secs.values()].flat().flatMap(l => l.xs), s = situ(xs); return `<button type="button" class="cs-reg-ir is-${s.c}" data-cs="ir-regiao" data-v="${e(g.r.chave)}"><span aria-hidden="true">${g.r.ico}</span><b>${e(g.r.curto || g.r.nome)}</b><small>${plural(nLoc(g), 'local', 'locais')}</small></button>`; }).join('')}</nav>` : '';
    return `${indice}<div class="cs-setores cs-regioes">${regioes.map(g => {
      const ck = 'r:' + g.r.chave, xsReg = [...g.secs.values()].flat().flatMap(l => l.xs), s = situ(xsReg);
      const aberto = !st.fechados.has(ck) || st.q;
      const secs = [...g.secs.entries()].sort((a, b) => (a[0] === 'Outros locais') - (b[0] === 'Outros locais') || a[0].localeCompare(b[0], 'pt-BR'));
      const dica = g.r.chave === 'sem' ? `<p class="cs-reg-dica">💡 Estes locais não dizem onde ficam. Abra o local, toque em “✏️ Editar local” e preencha o campo <b>Região</b> (por exemplo: Área urbana, Albuquerque Né, Zona rural).</p>` : '';
      return `<details class="cs-setor cs-regiao reg-${e(g.r.chave.replace(/[^a-z0-9]+/gi, '-'))}" data-cat="${e(ck)}" ${aberto ? 'open' : ''}>
        <summary><span class="cs-setor-ico cs-reg-ico" aria-hidden="true">${g.r.ico}</span><span class="cs-setor-nome"><b>${e(g.r.nome)}</b><small>${plural(g.secs.size, 'secretaria', 'secretarias')} · ${plural(nLoc(g), 'local', 'locais')} · ${e(money(soma(xsReg)))}</small></span>
          <span class="cs-setor-st is-${s.c}">${e(s.t)}</span><i class="cs-seta-d" aria-hidden="true"></i></summary>
        ${dica}<div class="cs-secrs">${secs.map(([nome, ls]) => {
          ls.sort((a, b) => peso(a) - peso(b) || String(a.local?.description || '').localeCompare(String(b.local?.description || ''), 'pt-BR'));
          const xs = ls.flatMap(l => l.xs), ss = situ(xs);
          return `<section class="cs-secr" aria-label="${e(`${nome}, ${g.r.curto || g.r.nome}`)}">
            <header class="cs-secr-cab"><span class="cs-secr-ico" aria-hidden="true">${secIco(nome)}</span><span class="cs-secr-nome"><b>${e(nome)}</b><small>${plural(ls.length, 'local', 'locais')} · ${e(money(soma(xs)))}</small></span><em class="cs-pill is-${ss.c}">${e(ss.t)}</em></header>
            <div class="cs-locais">${ls.map(l => localRow(l, toks)).join('')}</div>
          </section>`;
        }).join('')}</div>
      </details>`;
    }).join('')}</div>`;
  }
  // 📎 no local quando alguma conta dele (de qualquer mês) tem fatura ou comprovante (pedido do Ricardo, 14/12/2026)
  const localTemAnexo = localId => !!localId && (W.S?.contas || []).some(c => c.subitem_id === localId && temAnexo(c.id));
  function localRow(l, toks){
    const {local, xs} = l, tot = soma(xs), ab = xs.filter(x => x.sit !== 'pago'), venc = xs.filter(x => x.sit === 'vencida');
    const clip = localTemAnexo(local?.id);
    const tipos = [...new Set(xs.map(x => tipoDe(x.c)))];
    const st = venc.length ? {t: `${venc.length} vencida${venc.length > 1 ? 's' : ''}`, c: 'late'} : ab.length ? {t: `${ab.length} a pagar`, c: 'pend'} : {t: '✓ em dia', c: 'ok'};
    return `<button type="button" class="cs-local" data-cs="local" data-v="${e(local?.id || '')}" ${local ? '' : 'disabled'}>
      <span class="cs-local-icos" aria-hidden="true">${tipos.slice(0, 3).map(t => `<i class="t-${tipoInfo(t).cor}">${tipoInfo(t).ico}</i>`).join('')}</span>
      <span class="cs-row-main"><b class="cs-row-tit">${hl(local?.description || 'Local removido', toks)}</b><small class="cs-row-sub">${plural(xs.length, 'conta', 'contas')} · ${e(tipos.join(', '))}${clip ? ' · <span class="cs-clip" title="Tem fatura ou comprovante anexado" aria-label="tem anexo">📎</span>' : ''}</small></span>
      <span class="cs-row-end"><b class="cs-money" title="${e(money(tot))}">${e(money(tot))}</b><em class="cs-pill is-${st.c}">${e(st.t)}</em></span>
      <i class="cs-chev" aria-hidden="true">›</i>
    </button>`;
  }
  // 📋 lista: vencidas primeiro, depois a pagar pelo vencimento, depois pagas do mês mais recente
  function lista(secId, st, visiveis, toks){
    const ordem = {vencida: 0, pendente: 1, pago: 2};
    // agrupado por local em cada situação (pedido do Ricardo, 23/12/2026): o mesmo local fica junto, por tipo de conta e mês
    const ORD_T = ['Luz', 'Água', 'Aluguel', 'Internet', 'Telefone', 'Apólice', 'Seguro', 'Multa', 'Outros'], oT = t => ORD_T.indexOf(t) + 1 || 99;
    const secDe = x => String(W.contasCompleto && x.local ? (W.contasCompleto.predioDe(x.local, x.cat, null).sec) : (x.cat?.description || '')).toUpperCase();
    const xs = [...visiveis].sort((a, b) => ordem[a.sit] - ordem[b.sit] || secDe(a).localeCompare(secDe(b), 'pt-BR') || String(a.local?.description || '').localeCompare(String(b.local?.description || ''), 'pt-BR') || oT(a.c.tipo || 'Outros') - oT(b.c.tipo || 'Outros') || mesNum(a.c.mes_ano) - mesNum(b.c.mes_ano));
    const vis = xs.slice(0, st.limite);
    const blocos = [['vencida', '🔴 Vencidas'], ['pendente', '⏳ A pagar'], ['pago', '✅ Pagas']].map(([k, tit]) => {
      const g = vis.filter(x => x.sit === k); if (!g.length) return '';
      const todas = xs.filter(x => x.sit === k);
      return `<section class="cs-grupo is-${k}"><header><h3>${tit}</h3><small>${plural(todas.length, 'conta', 'contas')} · ${e(money(soma(todas)))}</small></header><div class="cs-lista">${g.map(x => contaRow(x, toks)).join('')}</div></section>`;
    }).join('');
    const falta = xs.length - vis.length;
    return blocos + (falta > 0 ? `<button type="button" class="cs-mais-btn" data-cs="mais">Mostrar mais ${Math.min(80, falta)} (faltam ${falta.toLocaleString('pt-BR')})</button>` : '');
  }

  /* ── página do local ── */
  function paginaLocal(secId, B, st){
    const local = B.locMap.get(st.local), cat = B.cats.get(local.item_id);
    const xsLocal = B.linhas.filter(x => x.local?.id === local.id);
    const anos = [...new Set(xsLocal.map(x => anoDe(x.c)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
    if (!anos.includes(st.ano)) st.ano = anos.includes(String(Math.floor(st.mes / 12))) ? String(Math.floor(st.mes / 12)) : (anos[0] || String(new Date().getFullYear()));
    const doAno = xsLocal.filter(x => anoDe(x.c) === st.ano);
    const tot = soma(doAno), pagas = doAno.filter(x => x.sit === 'pago'), pago = soma(pagas), ab = doAno.filter(x => x.sit !== 'pago'), venc = doAno.filter(x => x.sit === 'vencida');
    const pct = pctPago(tot, pago, doAno.length, pagas.length);
    const humor = !doAno.length ? 'calm' : venc.length ? 'alert' : ab.length ? 'focus' : 'done';
    const frase = !doAno.length ? `Nenhuma conta em ${st.ano}.` : venc.length ? `${plural(venc.length, 'conta vencida', 'contas vencidas')} (${money(soma(venc))}). Toque na bolinha vermelha para resolver.`
      : ab.length ? `${plural(ab.length, 'conta', 'contas')} a pagar (${money(tot - pago)}). O resto está pago.` : `Tudo pago em ${st.ano}: ${plural(pagas.length, 'conta', 'contas')}, ${money(tot)}. ✨`;
    // dados do cadastro: só o que está preenchido
    const campos = W.cadastroLinks?.fields ? W.cadastroLinks.fields(local) : (local.extra_fields || {});
    // cada campo com sua foto/arquivo (📎 / 📷) ao lado: relógio, hidrômetro, matrícula…
    const podeFoto = W.anexoCampoPodeEnviar ? W.anexoCampoPodeEnviar('subitem', local.id) : false;
    const fichas = Object.entries(campos || {}).filter(([k, v]) => v != null && typeof v !== 'object' && String(v).trim() && !/^(subitem_id|item_id|atividade_id)$/i.test(k))
      .map(([k, v]) => `<span class="cs-dado"><span class="cs-dado-txt"><i>${e(k.charAt(0) + k.slice(1).toLowerCase())}</i><b>${e(v)}</b></span>${W.anexoCampoHtml ? W.anexoCampoHtml('subitem', local.id, k, podeFoto) : ''}</span>`).join('');
    const nFotos = W.anexosDe ? Object.keys(campos || {}).reduce((n, k) => n + W.anexosDe('subitem', `${local.id}#${String(k).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')}`).length, 0) : 0;
    // linha do ano: uma fileira por tipo, 12 bolinhas
    const tipos = [...new Set(doAno.map(x => tipoDe(x.c)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const hojeN = new Date().getFullYear() * 12 + new Date().getMonth();
    const linhaAno = tipos.map(t => {
      const cel = Array.from({length: 12}, (_, m) => {
        const n = (+st.ano) * 12 + m, xs = doAno.filter(x => tipoDe(x.c) === t && mesNum(x.c.mes_ano) === n);
        if (!xs.length) return `<span class="cs-bol is-vazio${n > hojeN ? ' is-futuro' : ''}" title="${e(`${MESES[m]}: sem conta de ${t}`)}"></span>`;
        const s = xs.some(x => x.sit === 'vencida') ? 'vencida' : xs.some(x => x.sit !== 'pago') ? 'pendente' : 'pago';
        return `<button type="button" class="cs-bol is-${s}" data-cs="conta" data-v="${e(xs[0].c.id)}" title="${e(`${MESES[m]} · ${t}: ${money(soma(xs))} · ${s === 'pago' ? 'paga' : s === 'vencida' ? 'vencida' : 'a pagar'}`)}" aria-label="${e(`${MESES[m]}, ${t}, ${money(soma(xs))}, ${s === 'pago' ? 'paga' : s === 'vencida' ? 'vencida' : 'a pagar'}`)}"></button>`;
      }).join('');
      return `<div class="cs-ano-linha"><span class="cs-ano-tipo t-${tipoInfo(t).cor}" title="${e(t)}"><i aria-hidden="true">${tipoInfo(t).ico}</i><span>${e(t)}</span></span><div class="cs-bols">${cel}</div></div>`;
    }).join('');
    const listaAno = [...doAno].sort((a, b) => mesNum(b.c.mes_ano) - mesNum(a.c.mes_ano) || tipoDe(a.c).localeCompare(tipoDe(b.c), 'pt-BR'));
    // PDF desta página
    (W.__ccProcurar ||= {})[secId] = {lista: listaAno, total: tot, pago, nVenc: venc.length, filtrosTxt: [local.description, st.ano], titulo: local.description, frase};
    return `<div class="cs cs-pag" data-sec="${e(secId)}">
      <section class="cs-hero cs-hero-local is-${humor}">
        <div class="cs-hero-txt">
          <span class="cs-ola">${(() => { const r = regiaoDe(local), sn = secretariaNome(local, cat); return `${r.ico} ${e(r.curto || r.nome)} · ${secIco(sn)} ${e(sn)}`; })()}${W.cadastroLinks?.cad?.(local) ? ' · 🔗 cadastro' : ''}</span>
          <h2 class="cs-titulo cs-titulo-local">${e(local.description || 'Local')}</h2>
          <p class="cs-frase">${e(frase)}</p>
          <div class="cs-hero-acts"><button type="button" class="cs-lancar" data-cs="lancar-aqui">＋ Lançar conta aqui</button><button type="button" class="cs-ver-venc cs-pdf-top" data-cs="pdf">📄 PDF deste local</button>${W.S?.isAdmin ? `<button type="button" class="cs-ver-venc" data-cs="editar-local">✏️ Editar local</button>` : ''}</div>
        </div>
        <div class="cs-hero-ring">${doAno.length ? ring(pct) : '<span class="cs-folha">🌿</span>'}</div>
        <svg class="cs-onda" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 C60 6 120 36 200 20 S330 4 400 18 V40 H0Z"/></svg>
      </section>
      ${fichas ? `<details class="cs-dados"><summary>📇 Dados do local <small>${nFotos ? `${nFotos} foto${nFotos > 1 ? 's' : ''} · ` : ''}relógio, conta contrato, endereço… ${podeFoto ? '· 📷 dá para pôr foto em cada campo' : ''}</small></summary><div class="cs-dados-lista">${fichas}</div></details>` : ''}
      ${anos.length > 1 ? `<div class="cs-chips" role="group" aria-label="Ano">${anos.map(a => `<button type="button" class="cs-chip ${a === st.ano ? 'is-on' : ''}" aria-pressed="${a === st.ano}" data-cs="ano-local" data-v="${e(a)}">📅 ${e(a)}</button>`).join('')}</div>` : ''}
      <div class="cs-nums">
        <div class="cs-num is-total"><span class="cs-num-ico" aria-hidden="true">🧾</span><span class="cs-num-lbl">Total ${e(st.ano)}</span><b class="cs-num-val ccn-fit" title="${e(money(tot))}">${e(money(tot))}</b><small>${plural(doAno.length, 'conta', 'contas')}</small></div>
        <div class="cs-num is-paid"><span class="cs-num-ico" aria-hidden="true">✅</span><span class="cs-num-lbl">Pago</span><b class="cs-num-val ccn-fit" title="${e(money(pago))}">${e(money(pago))}</b><small>${plural(pagas.length, 'paga', 'pagas')}</small></div>
        <div class="cs-num ${tot - pago > 0.004 ? (venc.length ? 'is-late' : 'is-pend') : 'is-zero'}"><span class="cs-num-ico" aria-hidden="true">${tot - pago > 0.004 ? '⏳' : '🎉'}</span><span class="cs-num-lbl">A pagar</span><b class="cs-num-val ccn-fit" title="${e(money(tot - pago))}">${e(money(tot - pago))}</b><small>${ab.length ? plural(ab.length, 'conta', 'contas') : 'nada em aberto'}</small></div>
      </div>
      ${tipos.length ? `<section class="cs-ano" aria-label="Linha do ano">
        <header><h3>🗓️ Linha do ano ${e(st.ano)}</h3><small>toque numa bolinha para ver a conta</small></header>
        <div class="cs-ano-meses" aria-hidden="true"><span></span><div class="cs-bols">${LETRA.map((l, i) => `<b title="${MESES[i]}">${l}</b>`).join('')}</div></div>
        ${linhaAno}
        <div class="cs-legenda"><span><i class="cs-bol is-pago"></i>paga</span><span><i class="cs-bol is-pendente"></i>a pagar</span><span><i class="cs-bol is-vencida"></i>vencida</span><span><i class="cs-bol is-vazio"></i>sem conta</span></div>
      </section>` : ''}
      ${listaAno.length ? `<section class="cs-grupo"><header><h3>🧾 Contas de ${e(st.ano)}</h3><small>${e(money(tot))}</small></header><div class="cs-lista">${listaAno.map(x => contaRow(x, [], {semLocal: true})).join('')}</div></section>` : '<p class="cs-vazio">🌿 Nenhuma conta neste ano. Toque em “＋ Lançar conta aqui”.</p>'}
      <section class="cs-mais"><div class="cs-portas"><button type="button" class="cs-porta" data-cs="pdf"><span class="cs-porta-ico" aria-hidden="true">📄</span><span><b>PDF deste local</b><small>as contas de ${e(st.ano)}</small></span></button></div></section>
      <button type="button" class="cs-fab" data-cs="lancar-aqui" aria-label="Lançar conta neste local">＋<span> Lançar conta</span></button>
    </div>`;
  }

  /* ── ficha da conta (folha que sobe de baixo) ── */
  function abrirConta(secId, id){
    const B = base(secId), x = B.linhas.find(y => y.c.id === id); if (!x) return;
    const c = x.c, t = tipoDe(c), info = tipoInfo(t), s = sitTexto(x);
    const cc = (...fr) => { const f = W.cadastroLinks?.fields ? W.cadastroLinks.fields(x.local) : (x.local?.extra_fields || {}); for (const k of Object.keys(f || {})) if (fr.some(z => norm(k).includes(z)) && typeof f[k] !== 'object' && String(f[k] || '').trim()) return String(f[k]).trim(); return ''; };
    const dados = [
      ['📅', 'Vencimento', isoBR(c.data_vencimento)], ['✅', 'Pagamento', isoBR(c.data_pagamento)],
      ['🔢', 'Conta contrato', cc('CONTA CONTRATO', 'CONTRATO')], ['🏷️', 'Inscrição', c.inscricao], ['🧾', 'Nº da fatura', c.numero_fatura], ['🏢', 'Fornecedor', c.fornecedor],
      ['⏱️', 'Leitura', c.leitura_relogio], ['📈', 'Consumo', c.consumo_kwh || c.consumo_m3], ['🗂️', 'Setor', x.cat?.description],
      ['👤', 'Lançada por', c.created_by_name], ['✏️', 'Editada por', c.updated_by_name && c.updated_by_name !== c.created_by_name ? c.updated_by_name : ''],
    ].filter(([, , v]) => v != null && String(v).trim());
    fecharConta();
    const ov = document.createElement('div');
    ov.className = 'cs-sheet-ov'; ov.id = 'cs-sheet';
    ov.innerHTML = `<div class="cs-sheet is-${x.sit}" role="dialog" aria-modal="true" aria-labelledby="cs-sheet-tit">
      <span class="cs-alca" aria-hidden="true"></span>
      <header class="cs-sheet-head"><span class="cs-ico cs-ico-lg t-${info.cor}" aria-hidden="true">${info.ico}</span>
        <div><small>${e(t)} · ${e(mesLongo(c.mes_ano))}</small><h3 id="cs-sheet-tit">${e(x.local?.description || 'Local removido')}</h3></div>
        <button type="button" class="cs-x" data-csx="fechar" aria-label="Fechar">✕</button></header>
      <div class="cs-sheet-valor"><b>${e(money(c.valor))}</b><em class="cs-pill is-${s.tom}">${e(s.txt)}</em></div>
      ${dados.length ? `<dl class="cs-sheet-dados">${dados.map(([i, k, v]) => `<div><dt><span aria-hidden="true">${i}</span> ${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>` : ''}
      ${c.observacao ? `<details class="cs-obs"><summary>📝 Observação</summary><p>${e(c.observacao)}</p></details>` : ''}
      <div class="cs-sheet-anexo">${W.ccaSlot ? W.ccaSlot(c.id) : ''}</div>
      <div class="cs-sheet-acts">
        ${x.sit !== 'pago' ? `<button type="button" class="cs-b is-pri" data-csx="pagar">✓ Marcar como paga</button>` : ''}
        <button type="button" class="cs-b" data-csx="editar">✏️ Editar</button>
        ${x.local && !(_estado.get(secId)?.local === x.local.id) ? `<button type="button" class="cs-b" data-csx="local">🏢 Ver o local</button>` : ''}
        ${W.S?.isAdmin ? `<button type="button" class="cs-b is-del" data-csx="excluir" aria-label="Excluir esta conta">🗑️</button>` : ''}
      </div>
    </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('cs-sheet-aberta');
    const foco = document.activeElement;
    ov.__foco = foco;
    ov.addEventListener('click', async ev => {
      if (ev.target === ov) return fecharConta();
      const b = ev.target.closest('[data-csx]'); if (!b) return;
      const a = b.dataset.csx;
      if (a === 'fechar') return fecharConta();
      if (a === 'pagar') { b.disabled = true; b.textContent = 'Salvando…'; fecharConta(); manter(secId); await W.ccPagarRapido?.(c.id); return; }
      if (a === 'editar') { fecharConta(); manter(secId); return W.ccOpenLancamentoModal?.(c.id, c.subitem_id || ''); }
      if (a === 'excluir') { manter(secId); const ok = await W.ccDeleteLancamento?.(c.id); fecharConta(); return ok; }
      if (a === 'local') { fecharConta(); irParaLocal(secId, x.local.id, anoDe(c)); }
    });
    ov.addEventListener('keydown', ev => { if (ev.key === 'Escape') fecharConta(); });
    requestAnimationFrame(() => { ov.classList.add('is-on'); ov.querySelector('.cs-x')?.focus(); });
  }
  function fecharConta(){
    const ov = document.getElementById('cs-sheet'); if (!ov) return;
    document.body.classList.remove('cs-sheet-aberta');
    const foco = ov.__foco; ov.remove();
    if (foco && foco.isConnected) try { foco.focus({preventScroll: true}); } catch (_) {}
  }
  W.csAbrirConta = abrirConta;
  W.csFecharConta = fecharConta;
  // depois de salvar, a tela antiga chama renderControleContas: guardamos a rolagem para voltar ao mesmo lugar
  const manter = () => { render.__manterRolagem = true; };

  /* ── cliques ── */
  function clique(secId, ev){
    const b = ev.target.closest('[data-cs]'); if (!b || b.disabled) return;
    const a = b.dataset.cs, v = b.dataset.v, st = estado(secId);
    if (a === 'conta') return abrirConta(secId, v);
    if (a === 'local') return irParaLocal(secId, v);
    if (a === 'voltar') return voltarParaLista(secId);
    if (a === 'ano-local') { st.ano = v; return rerender(secId); }
    if (a === 'escopo') { st.escopo = v; st.limite = 80; return rerender(secId); }
    if (a === 'passo') {
      const d = +v, B = base(secId);
      if (st.escopo === 'ano') { const anos = [...new Set(B.linhas.map(x => mesNum(x.c.mes_ano)).filter(n => n >= 0).map(n => Math.floor(n / 12)))].sort((p, q) => p - q); const i = anos.indexOf(Math.floor(st.mes / 12)); if (anos[i + d] != null) st.mes = anos[i + d] * 12 + (st.mes % 12); }
      else { const ms = [...new Set(B.linhas.map(x => mesNum(x.c.mes_ano)).filter(n => n >= 0))].sort((p, q) => p - q); const alvo = d < 0 ? ms.filter(n => n < st.mes).pop() : ms.find(n => n > st.mes); if (alvo != null) st.mes = alvo; }
      st.limite = 80; return rerender(secId);
    }
    if (a === 'sit') { st.sit = st.sit === v ? '' : v; if (st.sit && !v) st.sit = ''; st.limite = 80; return rerender(secId); }
    if (a === 'tipo') { st.tipo = st.tipo === v ? '' : v; st.limite = 80; return rerender(secId); }
    if (a === 'regiao') { st.regiao = st.regiao === v ? '' : v; st.limite = 80; return rerender(secId); }
    if (a === 'ir-regiao') { const alvo = document.querySelector(`.cs-regiao[data-cat="r:${CSS.escape(v)}"]`); if (alvo) { alvo.open = true; alvo.scrollIntoView({behavior: 'smooth', block: 'start'}); } return; }
    if (a === 'ver') { st.ver = v; return rerender(secId); }
    if (a === 'mais') { st.limite += 80; return rerender(secId); }
    if (a === 'limpar') { st.sit = ''; st.tipo = ''; st.q = ''; st.regiao = ''; return rerender(secId); }
    if (a === 'limpar-busca') { st.q = ''; return rerender(secId); }
    if (a === 'lancar') { manter(); return W.ccLancar ? W.ccLancar({secId}) : W.ccOpenLancamentoModal?.(null, ''); }
    if (a === 'lancar-aqui') { manter(); return W.ccLancar ? W.ccLancar({secId, localId: st.local}) : W.ccOpenLancamentoModal?.(null, st.local); }
    if (a === 'editar-local') { const l = base(secId).locMap.get(st.local); return W.ccOpenLocalModal?.(st.local, l?.item_id); }
    if (a === 'pdf') return W.ccProcurarPdf?.(secId);
    if (['vencimentos', 'relatorio', 'cadastro', 'fichas', 'procurar'].includes(a)) return W.ccSetModo?.(secId, a);
    if (a === 'rel-completo') return W.ccSetModo?.(secId, 'completo');
    if (a === 'completa') return W.ccSetModo?.(secId, 'resumo');
    if (a === 'ajustes') return W.openSecModal?.(secId);
    if (a === 'outro-controle') return W.abrirControleContas(v);
  }
  function mudanca(secId, ev){
    const el = ev.target; const st = estado(secId);
    if (el.id === 'cs-mes') { st.mes = +el.value; st.limite = 80; rerender(secId); }
  }
  // lembra quais setores a pessoa fechou
  document.addEventListener('toggle', ev => {
    const d = ev.target; if (!d.classList?.contains('cs-setor')) return;
    const secId = d.closest('.cs')?.dataset.sec, st = secId && _estado.get(secId); if (!st) return;
    if (d.open) st.fechados.delete(d.dataset.cat); else st.fechados.add(d.dataset.cat);
  }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && document.getElementById('cs-sheet')) fecharConta(); });

  /* ── item próprio no menu principal (pedido do Ricardo, 13/12/2026) ──
     "Controle de contas eu quero que seja um item individual no menu principal que já me leve direto para ele".
     Aparece só para quem tem acesso a pelo menos um controle de contas; abre direto a tela simples. */
  const ehContas = g => !!(g && (g.controle_contas == 1 || g.controle_contas === true || g.extra_fields?.controle_contas));
  function controlesVisiveis(){
    const S = W.S; if (!S?.secs) return [];
    const n = new Map(); (S.contas || []).forEach(c => n.set(c.atividade_id, (n.get(c.atividade_id) || 0) + 1));
    return S.secs.filter(g => ehContas(g) && (W.modForSec ? W.modForSec(g) === 'contas' : true) && (S.isAdmin || W.userCanGroup?.(g, 'acesso')))
      .sort((a, b) => (/CONTROLE DE CONTAS/i.test(b.name || '') - /CONTROLE DE CONTAS/i.test(a.name || '')) || (n.get(b.id) || 0) - (n.get(a.id) || 0) || (a.order_num || 0) - (b.order_num || 0));
  }
  W.csControles = controlesVisiveis;
  W.abrirControleContas = function(secId){
    const lista = controlesVisiveis(), alvo = lista.find(g => g.id === secId) || lista[0];
    if (!alvo) { W.toast?.('Você ainda não tem acesso a um controle de contas.', 'info'); return; }
    // pelo menu, sempre a tela simples, do começo
    try { if (typeof _ccModoPorSecao !== 'undefined') _ccModoPorSecao.set(alvo.id, 'inicio'); } catch (_) {}
    const st = _estado.get(alvo.id); if (st) st.local = '';
    try { const h = W.history.state; if (h && h.csLocal) { const {csSec, csLocal, ...resto} = h; W.history.replaceState(resto, '', W.location.href); } } catch (_) {}
    W.openActivity?.(alvo.id);
    // quem chegou por um endereço antigo (#module/contas) fica com o endereço da tela das contas
    try { if (/^#module\/contas\b/.test(W.location.hash)) W.history.replaceState({workspace: {kind: 'activity', id: alvo.id}}, '', '#activity/' + encodeURIComponent(alvo.id)); } catch (_) {}
    W.csAtualizarMenu();
    W.scrollTo({top: 0, behavior: 'instant'});
  };
  // Não existe mais a tela "pai" do Controle de Contas: quem pedir a área abre direto a tela das contas.
  W.csAbrirSemTelaPai = function(){ if (!controlesVisiveis().length) return false; W.abrirControleContas(); return true; };
  W.csAtualizarMenu = function(){
    const b = document.getElementById('nav-contas'); if (!b) return;
    const lista = controlesVisiveis();
    b.hidden = !lista.length;
    const r = W.workspaceFromHash?.();
    const ativo = r?.kind === 'activity' && lista.some(g => g.id === r.id);
    b.classList.toggle('active', !!ativo);
    if (ativo) document.querySelectorAll('#navmenu .nav-btn.active').forEach(x => { if (x !== b) x.classList.remove('active'); });
  };
  W.addEventListener('hashchange', () => W.csAtualizarMenu());
  // só a lista mostra o clipe dos locais; a página do local não é redesenhada (fecharia o cadastro aberto)
  W.addEventListener('anexos-prontos', () => { const el = document.querySelector('#content > .cs, #content .cs[data-sec]'); const id = el?.dataset.sec; if (id && !el.classList.contains('cs-pag') && !document.getElementById('cs-sheet') && !document.activeElement?.closest?.('.cs input, .cs select, .cs textarea')) rerender(id); });
  W.addEventListener('popstate', () => setTimeout(() => W.csAtualizarMenu(), 0));

  // peças puras para os testes
  W.csPuro = {mesNum, mesCurto, mesLongo, sitDe, rotuloPeriodo, pctPago};
})();
