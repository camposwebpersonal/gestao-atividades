/* ── CONTROLE DE CONTAS FÁCIL (pedido do Ricardo, 12/12/2026) ─────────────────────────────────────────────
   "Super fácil e super simples para qualquer pessoa entender": lançar, encontrar e pesquisar contas.
   1) ＋ Lançar conta: um formulário só, que já sugere local, tipo, mês, valor e vencimento pelo histórico,
      aceita valor do jeito brasileiro (1.234,56), avisa conta repetida e valor fora do normal, e tem
      "Salvar e lançar outra" + "Várias de uma vez" (colar da planilha).
   2) 🔎 Procurar contas: uma lista única que acha qualquer conta pelo que a pessoa lembrar (local, conta
      contrato, inscrição, nº da fatura, valor, mês "dez 2026", secretaria, observação), com fichas de
      situação/tipo, totais do que está na tela e ações diretas (✓ Pagar, ✏️ Editar, 📍 Abrir no local).
   Usa as peças de js/controle-contas.js (_ccNorm, _ccMoney, _ccHighlight, CC_TIPOS, CC_MESES, mapas de navegação). */
(function(){
  const W = window;
  const MESES_LONGOS = ['JANEIRO','FEVEREIRO','MARCO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];
  const MESES_CURTOS = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
  const MESES_NOME = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const TIPO_ICO = {'Luz':'💡','Água':'💧','Aluguel':'🏠','Apólice':'📜','Seguro':'🛡️','Multa':'🚨','Telefone':'📞','Internet':'🌐','Outros':'🧾'};
  const tipoIco = t => TIPO_ICO[t] || '🧾';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
  const e = s => (typeof W.esc === 'function' ? W.esc(s) : String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'));
  const money = v => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const valorBR = v => (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pad = n => String(n).padStart(2, '0');
  const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const isoBR = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const diasAte = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const h = new Date(); h.setHours(0,0,0,0); return Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - h) / 864e5); };
  const isPago = c => c && (c.pago === true || c.pago === 'true' || c.pago === 1);

  /* ── peças puras (testadas em tests/contas-facil.test.cjs) ── */
  // "1.234,56" · "1234,56" · "1234.56" · "R$ 15,15" · "15" → número (ou NaN)
  function parseValor(txt){
    let s = String(txt == null ? '' : txt).replace(/[R$\s]/gi, '').replace(/[^\d.,-]/g, '');
    if (!s) return NaN;
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (lc > -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (ld > -1 && (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    else if (ld > -1 && /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', ''); // 1.500 = mil e quinhentos
    const n = Number(s);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  // "12/2026" · "12-2026" · "122026" · "2026-12" · "dez/2026" · "dezembro de 2026" · "dez 26" · "1/26" → "12/2026" (ou '')
  function parseMesAno(txt){
    const s = norm(txt).replace(/\bDE\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})[-/.](\d{1,2})$/); if (m) return ok(+m[2], +m[1]);
    m = s.match(/^(\d{1,2})\s*[-/. ]\s*(\d{2}|\d{4})$/); if (m) return ok(+m[1], +m[2]);
    m = s.match(/^(\d{2})(\d{4})$/); if (m) return ok(+m[1], +m[2]);
    m = s.match(/^([A-Z]{3,9})\.?\s*[-/ ]?\s*(\d{2}|\d{4})$/);
    if (m) { const i = MESES_LONGOS.findIndex(n => n.startsWith(m[1]) || n.slice(0, 3) === m[1].slice(0, 3)); if (i > -1) return ok(i + 1, +m[2]); }
    return '';
    function ok(mes, ano){ if (ano < 100) ano += 2000; return mes >= 1 && mes <= 12 && ano >= 2000 && ano <= 2100 ? `${pad(mes)}/${ano}` : ''; }
  }
  const mesNum = mesAno => { const m = String(mesAno || '').match(/^(\d{1,2})\/(\d{4})$/); return m ? (+m[2]) * 12 + (+m[1] - 1) : -1; };
  const ORDEM_TIPOS_F = ['Luz', 'Água', 'Aluguel', 'Internet', 'Telefone', 'Apólice', 'Seguro', 'Multa', 'Outros'];
  const ordTipoF = (a, b) => ((ORDEM_TIPOS_F.indexOf(a) + 1 || 99) - (ORDEM_TIPOS_F.indexOf(b) + 1 || 99)) || String(a).localeCompare(String(b), 'pt-BR');
  const numMes = n => n < 0 ? '' : `${pad(n % 12 + 1)}/${Math.floor(n / 12)}`;
  const somarMes = (mesAno, d) => { const n = mesNum(mesAno); return n < 0 ? '' : numMes(n + d); };
  const mesExtenso = mesAno => { const n = mesNum(mesAno); return n < 0 ? '' : `${MESES_NOME[n % 12]} de ${Math.floor(n / 12)}`; };
  const mesCurto = mesAno => { const n = mesNum(mesAno); return n < 0 ? (mesAno || 'Sem mês') : `${MESES_CURTOS[n % 12]}/${Math.floor(n / 12)}`; };
  // data dd/mm/aaaa · aaaa-mm-dd · dd/mm/aa → aaaa-mm-dd (ou '')
  function parseData(txt){
    const s = String(txt || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/); if (!m) return '';
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3], mo = +m[2], d = +m[1];
    const dt = new Date(y, mo - 1, d); return dt.getMonth() === mo - 1 && dt.getDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : '';
  }
  // o que o histórico do local já diz: tipo mais comum, próximo mês, dia de vencimento, último valor e média
  function sugestao(contasLocal, tipo){
    const list = (contasLocal || []).filter(c => mesNum(c.mes_ano) >= 0);
    const contagem = {}; list.forEach(c => { const t = c.tipo || 'Outros'; contagem[t] = (contagem[t] || 0) + 1; });
    const tipoSug = tipo || Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const doTipo = list.filter(c => (c.tipo || 'Outros') === tipoSug).sort((a, b) => mesNum(b.mes_ano) - mesNum(a.mes_ano));
    const ultima = doTipo[0] || null;
    const dias = doTipo.slice(0, 6).map(c => (String(c.data_vencimento || '').match(/^\d{4}-\d{2}-(\d{2})/) || [])[1]).filter(Boolean);
    const diaVenc = dias.length ? Object.entries(dias.reduce((a, d) => (a[d] = (a[d] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0][0] : '';
    // mês de vencimento costuma ser o mês de referência ou o seguinte: guarda a distância usual
    const offs = doTipo.slice(0, 6).map(c => { const v = String(c.data_vencimento || '').match(/^(\d{4})-(\d{2})/); return v ? (+v[1] * 12 + +v[2] - 1) - mesNum(c.mes_ano) : null; }).filter(v => v != null && v >= -1 && v <= 3);
    const offVenc = offs.length ? Math.round(offs.reduce((a, b) => a + b, 0) / offs.length) : 0;
    const valores = doTipo.slice(0, 6).map(c => Number(c.valor) || 0).filter(v => v > 0);
    const media = valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0;
    const mesSug = ultima ? somarMes(ultima.mes_ano, 1) : '';
    return {tipo: tipoSug, ultima, mes: mesSug, diaVenc, offVenc, ultimoValor: ultima ? Number(ultima.valor) || 0 : 0, media};
  }
  function vencimentoSugerido(mesAno, sug){
    if (!sug?.diaVenc || mesNum(mesAno) < 0) return '';
    const n = mesNum(mesAno) + (sug.offVenc || 0), y = Math.floor(n / 12), m = n % 12 + 1;
    const ult = new Date(y, m, 0).getDate();
    return `${y}-${pad(m)}-${pad(Math.min(+sug.diaVenc, ult))}`;
  }
  const valorEstranho = (valor, media) => media > 0 && valor > 0 && (valor > media * 2.5 || valor < media * 0.35);
  const duplicadas = (contas, localId, tipo, mesAno, ignorarId) => (contas || []).filter(c => c.id !== ignorarId && c.subitem_id === localId && (c.tipo || 'Outros') === (tipo || 'Outros') && c.mes_ano === mesAno);
  // campos do local (ou do cadastro ligado) procurados por pedaço do nome, sem ligar para acento/maiúscula
  function campoLocal(local, ...frags){
    const f = (W.cadastroLinks?.fields ? W.cadastroLinks.fields(local) : null) || local?.extra_fields || {};
    for (const frag of frags) { const k = Object.keys(f).find(k => norm(k).includes(norm(frag))); if (k && String(f[k] ?? '').trim() && typeof f[k] !== 'object') return String(f[k]).trim(); }
    return '';
  }
  const secretariaDo = (local, cat) => (campoLocal(local, 'UNIDADE VINCULADA', 'SECRETARIA') || cat?.description || 'Sem secretaria').toUpperCase();
  // texto onde a busca procura: TUDO que alguém pode lembrar de uma conta
  function textoBusca(c, local, cat){
    const n = mesNum(c.mes_ano), venc = isoBR(c.data_vencimento), pag = isoBR(c.data_pagamento);
    const st = isPago(c) ? 'PAGA PAGO QUITADA' : (diasAte(c.data_vencimento) ?? 1) < 0 ? 'VENCIDA ATRASADA PENDENTE' : 'PENDENTE A PAGAR ABERTA';
    const v = Number(c.valor) || 0;
    return norm([local?.description, W.cadastroLinks?.ownName?.(local), cat?.description, secretariaDo(local, cat),
      campoLocal(local, 'CONTA CONTRATO', 'CONTRATO'), campoLocal(local, 'RELOGIO'), campoLocal(local, 'MEDIDOR'), campoLocal(local, 'DISTRITO'), campoLocal(local, 'ENDERECO'),
      c.tipo, c.mes_ano, n >= 0 ? `${MESES_CURTOS[n % 12]} ${Math.floor(n / 12)} ${MESES_LONGOS[n % 12]} ${MESES_CURTOS[n % 12]}/${Math.floor(n / 12)}` : '',
      valorBR(v), String(v.toFixed(2)), venc, venc.slice(3), pag, c.observacao, c.fornecedor, c.inscricao, c.numero_fatura, c.leitura_relogio, st].filter(Boolean).join(' | '));
  }
  // busca: cada palavra precisa aparecer em algum lugar ("hospital dez 2026", "22143", "15,15")
  const tokens = q => norm(q).split(/\s+/).filter(Boolean);
  const casa = (texto, toks) => toks.every(t => texto.includes(t));
  // ── várias de uma vez: cada linha da planilha vira uma conta (Local · Tipo · Mês · Valor · Vencimento · Pago · Obs.)
  function acharLocal(txt, locais){
    const q = norm(txt); if (!q) return null;
    const digitos = q.replace(/\D/g, '');
    let best = null, bestScore = 0;
    for (const l of locais) {
      const nome = norm(l.description), cc = campoLocal(l, 'CONTA CONTRATO', 'CONTRATO').replace(/\D/g, '');
      if (nome === q) return l;
      if (digitos.length >= 5 && cc && cc === digitos) return l;
      const qt = q.split(/[^A-Z0-9]+/).filter(t => t.length > 1), nt = new Set(nome.split(/[^A-Z0-9]+/));
      if (!qt.length) continue;
      const hit = qt.filter(t => nt.has(t) || [...nt].some(n => n.startsWith(t) && t.length >= 3)).length;
      const score = hit / qt.length - (nt.size > qt.length ? (nt.size - qt.length) * 0.01 : 0) + (nome.includes(q) ? 0.5 : 0);
      if (score > bestScore) { bestScore = score; best = l; }
    }
    return bestScore >= 0.6 ? best : null;
  }
  function parseLote(texto, locais, padrao = {}){
    const linhas = String(texto || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const out = [];
    for (const linha of linhas) {
      const cols = (linha.includes('\t') ? linha.split('\t') : linha.split(/\s*;\s*/)).map(c => c.trim());
      if (/^(LOCAL|ESTABELECIMENTO|UNIDADE)$/.test(norm(cols[0]))) continue; // cabeçalho da planilha
      const r = {linha, local: null, localTxt: cols[0] || '', tipo: padrao.tipo || '', mes: padrao.mes || '', valor: NaN, venc: '', pago: false, obs: '', problemas: []};
      r.local = acharLocal(r.localTxt, locais);
      for (const col of cols.slice(1)) {
        const n = norm(col); if (!col) continue;
        const tipo = (W.CC_TIPOS || Object.keys(TIPO_ICO)).find(t => norm(t) === n || (n.length >= 3 && norm(t).startsWith(n)));
        if (tipo && !r.tipoLido) { r.tipo = tipo; r.tipoLido = true; continue; }
        if (/^(PAGO|PAGA|SIM|S|QUITADO|QUITADA|OK)$/.test(n)) { r.pago = true; continue; }
        if (/^(PENDENTE|NAO|N|ABERTO|ABERTA|A PAGAR)$/.test(n)) { r.pago = false; continue; }
        const data = /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|^\d{4}-\d{2}-\d{2}$/.test(col) ? parseData(col) : '';
        if (data && !r.venc) { r.venc = data; continue; }
        const mes = !/[,]/.test(col) ? parseMesAno(col) : '';
        if (mes && !r.mesLido) { r.mes = mes; r.mesLido = true; continue; }
        const v = parseValor(col);
        if (Number.isFinite(v) && /\d/.test(col) && Number.isNaN(r.valor) && !/^[A-Z]/.test(n)) { r.valor = v; continue; }
        r.obs = r.obs ? r.obs + ' · ' + col : col;
      }
      if (!r.local) r.problemas.push('local não encontrado');
      if (!r.tipo) r.problemas.push('falta o tipo');
      if (!r.mes) r.problemas.push('falta o mês');
      if (!Number.isFinite(r.valor)) r.problemas.push('falta o valor');
      delete r.tipoLido; delete r.mesLido;
      out.push(r);
    }
    return out;
  }
  W.ccFacil = {parseValor, parseMesAno, parseData, sugestao, vencimentoSugerido, valorEstranho, duplicadas, textoBusca, tokens, casa, acharLocal, parseLote, mesExtenso, mesCurto, somarMes, secretariaDo};

  /* ── dados da tela ── */
  const st = S => S || W.S || {secs: [], items: [], subitems: [], contas: []};
  function base(secId){
    const S = st();
    const gs = (W.ccEscopo?W.ccEscopo(secId):new Set([secId]));
    const cats = new Map(S.items.filter(i => gs.has(i.atividade_id)).map(i => [i.id, i]));
    const locais = S.subitems.filter(l => l.parent_type !== 'subitem' && cats.has(l.item_id));
    const locMap = new Map(locais.map(l => [l.id, l]));
    const contas = S.contas.filter(c => gs.has(c.atividade_id) || locMap.has(c.subitem_id));
    return {S, cats, locais, locMap, contas};
  }
  const _estado = new Map(); // por controle: {situacao, secretaria, mes, ordem, limite}
  const estado = secId => { if (!_estado.has(secId)) _estado.set(secId, {situacao: '', secretaria: '', mes: '', ordem: 'local', limite: 60}); return _estado.get(secId); };
  W.ccProcurarTemFiltro = secId => { const s = _estado.get(secId); return !!(s && (s.situacao || s.secretaria || s.mes)); };
  W.ccProcurarLimpar = secId => { _estado.delete(secId); };
  const valorDe = id => document.getElementById(id)?.value || '';
  const situacaoDe = c => isPago(c) ? 'pago' : (diasAte(c.data_vencimento) ?? 1) < 0 ? 'vencida' : 'pendente';

  /* ── 🔎 PROCURAR CONTAS ── */
  W.ccProcurarHtml = function(secId){
    const {cats, locMap, contas} = base(secId), s = estado(secId);
    // filtros de tudo (js/contas-filtros.js): ano, mês, período, secretaria, local/grupo, tipo, situação
    const F = W.ccFiltros?.ler(secId), fx = W.ccFiltros?.extra(secId);
    const tipoF = F ? F.tipo : valorDe('cc-filtro-tipo'), anoF = F ? (F.de || F.ate ? '' : F.ano) : valorDe('cc-filtro-ano'), pagoF = F ? (F.pago === 'vencida' ? 'pendente' : F.pago) : valorDe('cc-filtro-pago');
    const busca = F ? F.busca : valorDe('cc-busca'), toks = tokens(busca);
    // situação dos chips: "Vencidas" é um recorte de "A pagar"
    const sit = s.situacao || (F?.pago === 'vencida' ? 'vencida' : pagoF === 'pago' ? 'pago' : pagoF === 'pendente' ? 'pendente' : '');
    const linhas = [];
    for (const c of contas) {
      const local = locMap.get(c.subitem_id), cat = cats.get(local?.item_id || c.item_id);
      if (anoF && String(c.mes_ano || '').split('/')[1] !== anoF) continue;
      if (s.mes && c.mes_ano !== s.mes) continue;
      if (fx && !fx.conta(c)) continue;
      if (s.secretaria && secretariaDo(local, cat) !== s.secretaria) continue;
      if (toks.length && !casa(textoBusca(c, local, cat), toks)) continue;
      linhas.push({c, local, cat, sit: situacaoDe(c)});
    }
    const porTipo = linhas.filter(x => !tipoF || (x.c.tipo || 'Outros') === tipoF);
    const cont = {'': porTipo.length, pendente: porTipo.filter(x => x.sit !== 'pago').length, vencida: porTipo.filter(x => x.sit === 'vencida').length, pago: porTipo.filter(x => x.sit === 'pago').length};
    const tiposCont = {}; linhas.filter(x => !sit || (sit === 'pendente' ? x.sit !== 'pago' : x.sit === sit)).forEach(x => { const t = x.c.tipo || 'Outros'; tiposCont[t] = (tiposCont[t] || 0) + 1; });
    let lista = porTipo.filter(x => !sit || (sit === 'pendente' ? x.sit !== 'pago' : x.sit === sit));
    const ordens = {
      recentes: (a, b) => mesNum(b.c.mes_ano) - mesNum(a.c.mes_ano) || String(a.local?.description || '').localeCompare(String(b.local?.description || ''), 'pt-BR'),
      vencimento: (a, b) => (a.sit === 'pago') - (b.sit === 'pago') || String(a.c.data_vencimento || '9999').localeCompare(String(b.c.data_vencimento || '9999')),
      valor: (a, b) => (Number(b.c.valor) || 0) - (Number(a.c.valor) || 0),
      // agrupado por local (pedido do Ricardo, 23/12/2026): secretaria › local › tipo de conta › mês, tudo em sequência
      local: (a, b) => secretariaDo(a.local, a.cat).localeCompare(secretariaDo(b.local, b.cat), 'pt-BR') || String(a.local?.description || '').localeCompare(String(b.local?.description || ''), 'pt-BR') || ordTipoF(a.c.tipo || 'Outros', b.c.tipo || 'Outros') || mesNum(a.c.mes_ano) - mesNum(b.c.mes_ano),
    };
    lista.sort(ordens[s.ordem] || ordens.recentes);
    const total = lista.reduce((a, x) => a + (Number(x.c.valor) || 0), 0), pago = lista.filter(x => x.sit === 'pago').reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
    const nVenc = lista.filter(x => x.sit === 'vencida').length;
    // frase da situação (5 segundos para entender)
    const filtrosTxt = F ? [W.ccFiltros.aplicadosTxt(secId, F), s.mes && mesExtenso(s.mes), s.secretaria].filter(Boolean) : [tipoF, anoF, s.mes && mesExtenso(s.mes), s.secretaria, busca && `“${busca.trim()}”`].filter(Boolean);
    let titulo, frase;
    if (!contas.length) { titulo = 'Nenhuma conta lançada ainda'; frase = 'Toque em “＋ Lançar conta” para registrar a primeira.'; }
    else if (!lista.length) { titulo = 'Nada encontrado'; frase = 'Tente outra palavra (ex.: só o nome do local) ou toque em “Limpar filtros”.'; }
    else { titulo = `${lista.length.toLocaleString('pt-BR')} conta${lista.length > 1 ? 's' : ''} encontrada${lista.length > 1 ? 's' : ''}`;
      frase = total - pago > 0.004 ? `${money(total)} no total · ${money(total - pago)} ainda a pagar${nVenc ? ` (${nVenc} vencida${nVenc > 1 ? 's' : ''})` : ''}.` : `${money(total)} no total, tudo pago. 🎉`; }
    const chip = (val, ico, label, n, tone) => `<button type="button" class="ccf-chip ${tone || ''} ${sit === val ? 'is-on' : ''}" aria-pressed="${sit === val}" onclick="ccProcurarSituacao('${secId}','${val}')"><span aria-hidden="true">${ico}</span>${label}<b>${n.toLocaleString('pt-BR')}</b></button>`;
    const tiposOrdem = Object.keys(tiposCont).sort((a, b) => tiposCont[b] - tiposCont[a]);
    if (tipoF && !tiposOrdem.includes(tipoF)) tiposOrdem.unshift(tipoF);
    const tipoChips = tiposOrdem.length > 1 || tipoF ? `<div class="ccf-chips" role="group" aria-label="Tipo de conta"><button type="button" class="ccf-chip ${!tipoF ? 'is-on' : ''}" aria-pressed="${!tipoF}" onclick="ccProcurarTipo('${secId}','')">Todos os tipos</button>${tiposOrdem.map(t => `<button type="button" class="ccf-chip ${tipoF === t ? 'is-on' : ''}" aria-pressed="${tipoF === t}" onclick="ccProcurarTipo('${secId}',${e(JSON.stringify(t))})"><span aria-hidden="true">${tipoIco(t)}</span>${e(t)}<b>${(tiposCont[t] || 0).toLocaleString('pt-BR')}</b></button>`).join('')}</div>` : '';
    const secretarias = [...new Set(contas.map(c => { const l = locMap.get(c.subitem_id); return secretariaDo(l, cats.get(l?.item_id || c.item_id)); }))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const meses = [...new Set(contas.filter(c => !anoF || String(c.mes_ano || '').endsWith('/' + anoF)).map(c => c.mes_ano).filter(m => mesNum(m) >= 0))].sort((a, b) => mesNum(b) - mesNum(a));
    const sel = (id, label, opts, val, fn) => `<label class="ccf-sel"><span>${label}</span><select id="${id}" onchange="${fn}('${secId}',this.value)">${opts.map(([v, t]) => `<option value="${e(v)}" ${v === val ? 'selected' : ''}>${e(t)}</option>`).join('')}</select></label>`;
    const tools = `<div class="ccf-tools">
      ${secretarias.length > 1 ? sel('ccf-f-sec', '🏛️ Secretaria', [['', 'Todas'], ...secretarias.map(x => [x, x])], s.secretaria, 'ccProcurarSecretaria') : ''}
      ${sel('ccf-f-mes', '🗓️ Mês da conta', [['', 'Todos'], ...meses.map(m => [m, mesExtenso(m)])], s.mes, 'ccProcurarMes')}
      ${sel('ccf-f-ordem', '↕️ Ordem', [['recentes', 'Mais recentes primeiro'], ['vencimento', 'Vencimento mais próximo'], ['valor', 'Maior valor primeiro'], ['local', 'Agrupado por local (secretaria › local › tipo)']], s.ordem, 'ccProcurarOrdem')}
    </div>`;
    const hl = txt => (typeof W._ccHighlight === 'function' ? W._ccHighlight(txt, toks) : (typeof _ccHighlight === 'function' ? _ccHighlight(txt, toks) : e(txt)));
    const tag = (label, val) => val ? `<span class="ccf-tag"><i>${label}</i> ${hl(val)}</span>` : '';
    const row = x => {
      const {c, local, cat} = x, d = diasAte(c.data_vencimento);
      const sitTxt = x.sit === 'pago' ? `✓ Paga${c.data_pagamento ? ' em ' + isoBR(c.data_pagamento) : ''}` : d == null ? '⏳ A pagar · sem vencimento' : d < 0 ? `🔴 Vencida há ${-d} dia${-d > 1 ? 's' : ''}` : d === 0 ? '🟠 Vence hoje' : d <= 7 ? `🟠 Vence em ${d} dia${d > 1 ? 's' : ''}` : `⏳ Vence ${isoBR(c.data_vencimento)}`;
      const obsHit = c.observacao && toks.length && toks.some(t => norm(c.observacao).includes(t));
      const nomeLocal = local?.description || 'Local removido';
      return `<div class="ccf-row is-${x.sit}" data-conta="${e(c.id)}">
        <span class="ccf-ico" aria-hidden="true">${tipoIco(c.tipo)}</span>
        <span class="ccf-main"><b class="ccf-local">${hl(nomeLocal)}</b>
          <small class="ccf-where">${hl([cat?.description, secretariaDo(local, cat)].filter((v, i, a) => v && a.indexOf(v) === i).join(' · '))}</small>
          <span class="ccf-tags"><span class="ccf-tag is-ref"><i>${e(c.tipo || 'Conta')}</i> ${hl(mesCurto(c.mes_ano))}</span>${tag('Venc.', isoBR(c.data_vencimento))}${tag('Conta contrato', campoLocal(local, 'CONTA CONTRATO', 'CONTRATO'))}${tag('Inscrição', c.inscricao)}${tag('Fatura', c.numero_fatura)}${tag('Fornecedor', c.fornecedor)}</span>
          ${obsHit ? `<small class="ccf-obs">📝 ${hl(c.observacao)}</small>` : ''}</span>
        <span class="ccf-money"><b>${money(c.valor)}</b><em>${sitTxt}</em></span>
        <span class="ccf-acts">${x.sit !== 'pago' ? `<button type="button" class="ccf-pay" onclick="ccPagarRapido('${e(c.id)}')" title="Marcar como paga hoje">✓ Pagar</button>` : ''}<button type="button" class="ccf-edit" onclick="ccOpenLancamentoModal('${e(c.id)}','${e(c.subitem_id || '')}')" title="Editar esta conta">✏️ Editar</button>${local ? `<button type="button" class="ccf-go" onclick="ccAbrirNoLocal('${secId}','${e(c.id)}')" title="Abrir este local na aba Lançamentos">📍 No local</button>` : ''}</span>
      </div>`;
    };
    (W.__ccProcurar ||= {})[secId] = {lista, total, pago, nVenc, filtrosTxt, titulo, frase};
    const visiveis = lista.slice(0, s.limite);
    let corpo = '';
    if (s.ordem === 'recentes') {
      let grupo = null;
      for (const x of visiveis) {
        const g = x.c.mes_ano || 'Sem mês';
        if (g !== grupo) {
          if (grupo !== null) corpo += '</div></section>';
          const doMes = lista.filter(y => (y.c.mes_ano || 'Sem mês') === g), tot = doMes.reduce((a, y) => a + (Number(y.c.valor) || 0), 0), pend = doMes.filter(y => y.sit !== 'pago').length;
          corpo += `<section class="ccf-group"><header><h3>🗓️ ${e(mesExtenso(g) || g)}</h3><small>${doMes.length} conta${doMes.length > 1 ? 's' : ''} · ${money(tot)}${pend ? ` · ${pend} a pagar` : ' · tudo pago ✓'}</small></header><div class="ccf-list">`;
          grupo = g;
        }
        corpo += row(x);
      }
      if (grupo !== null) corpo += '</div></section>';
    } else if (s.ordem === 'local') {
      // SECRETARIA (faixa com o total) › um bloco por local, com tipos de conta e o total dele
      let grupo = null, secAtual = null;
      for (const x of visiveis) {
        const g = x.local?.id || x.c.subitem_id || '';
        if (g !== grupo) {
          if (grupo !== null) corpo += '</div></section>';
          const sx = secretariaDo(x.local, x.cat);
          if (sx !== secAtual) { const daSec = lista.filter(y => secretariaDo(y.local, y.cat) === sx); corpo += `<h3 class="ccf-sec-cab">🏛️ SECRETARIA: ${e(sx)}<small>${daSec.length} conta${daSec.length > 1 ? 's' : ''} · ${money(daSec.reduce((a2, y) => a2 + (Number(y.c.valor) || 0), 0))}</small></h3>`; secAtual = sx; }
          const doLocal = lista.filter(y => (y.local?.id || y.c.subitem_id || '') === g), tot = doLocal.reduce((a, y) => a + (Number(y.c.valor) || 0), 0), pend = doLocal.filter(y => y.sit !== 'pago').length;
          const tiposL = [...new Set(doLocal.map(y => y.c.tipo || 'Outros'))].sort(ordTipoF).join(', ');
          corpo += `<section class="ccf-group ccf-group-local"><header><h3>📍 ${e(x.local?.description || 'Local removido')}</h3><small>${e(secretariaDo(x.local, x.cat))} · ${e(tiposL)} · ${doLocal.length} conta${doLocal.length > 1 ? 's' : ''} · ${money(tot)}${pend ? ` · ${pend} a pagar` : ' · tudo pago ✓'}</small></header><div class="ccf-list">`;
          grupo = g;
        }
        corpo += row(x);
      }
      if (grupo !== null) corpo += '</div></section>';
    } else corpo = visiveis.length ? `<section class="ccf-group"><div class="ccf-list">${visiveis.map(row).join('')}</div></section>` : '';
    const mais = lista.length > visiveis.length ? `<button type="button" class="ccf-more" onclick="ccProcurarMais('${secId}')">Mostrar mais ${Math.min(60, lista.length - visiveis.length)} (faltam ${(lista.length - visiveis.length).toLocaleString('pt-BR')})</button>` : '';
    const dicas = `<p class="ccf-tip">💡 Escreva na busca do topo o que você lembrar: <b>nome do local</b>, <b>conta contrato</b>, <b>nº da fatura</b>, <b>valor</b> (15,15) ou <b>mês</b> (dez 2026). Pode juntar: “escola dez 2026”.</p>`;
    return `<div class="ccn ccf">
      <section class="ccn-hero ccn-hero-sm ccf-hero is-${!lista.length ? 'calm' : nVenc ? 'alert' : total - pago > 0.004 ? 'focus' : 'done'}">
        <div class="ccn-hero-txt"><span class="ccn-hello">🔎 Procurar contas</span><h2>${e(titulo)}</h2><p>${e(frase)}</p>${filtrosTxt.length ? `<small class="ccn-scope">Mostrando: ${filtrosTxt.map(e).join(' · ')}</small>` : ''}</div>
        <button type="button" class="ccf-new" onclick="ccLancar({secId:'${secId}'})">＋ Lançar conta</button>
      </section>
      <div class="ccf-chips" role="group" aria-label="Situação">
        ${chip('', '📋', 'Todas', cont[''])}${chip('pendente', '⏳', 'A pagar', cont.pendente, 'is-pend')}${chip('vencida', '🔴', 'Vencidas', cont.vencida, 'is-late')}${chip('pago', '✅', 'Pagas', cont.pago, 'is-paid')}
      </div>
      ${tipoChips}
      ${tools}
      ${!toks.length && !lista.length ? '' : ''}${!toks.length ? dicas : ''}
      ${corpo || `<p class="ccn-note ccf-empty">🌿 Nenhuma conta com esses filtros.${toks.length || filtrosTxt.length ? ' <button type="button" class="ccf-clear" onclick="ccLimparFiltros(\'' + secId + '\')">✕ Limpar filtros</button>' : ''}</p>`}
      ${mais}
    </div>`;
  };
  // PDF do que está na tela da aba Procurar (mesma lista, mesmos filtros).
  // Melhor dos dois mundos (Ricardo, 13/12/2026): o desenho compacto do Relatório de demandas e do bot do Telegram
  // (faixa do timbre, abertura com anel e pílulas, situação em uma frase, tabela enxuta) com a identidade da Prefeitura.
  // O bot do Telegram roda ESTE mesmo código, então o PDF de contas sai igual no site e no bot.
  W.ccProcurarPdf = async function(secId){
    const d = W.__ccProcurar?.[secId];
    if (!d) { W.toast?.('Abra a aba Procurar contas primeiro.', 'error'); return; }
    if (!d.lista.length) { W.toast?.('Nada para imprimir com esses filtros.', 'error'); return; }
    if (!W.jspdf?.jsPDF) { W.toast?.('jsPDF não carregado', 'error'); return; }
    const sec = (st().secs || []).find(x => x.id === secId);
    const doc = new W.jspdf.jsPDF({orientation: 'landscape', unit: 'mm', format: 'a4', compress: true}); (W.safePdf || (x => x))(doc);
    const Wd = 297, H = 210, mx = 10, cw = Wd - mx * 2, band = 9, footer = 8;
    const safe = t => (W.pdfSafe || (x => String(x ?? '')))(t);
    let logo = null; try { logo = await W.loadB64?.('img/logo_sertania.png', 'png', 120); } catch (err) { /* sem logo */ }
    const emitido = new Date().toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    const font = (size, bold = false, cor = [27, 45, 61]) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...cor); };
    // faixa clara do timbre em toda folha (igual ao Relatório de demandas)
    const faixa = () => {
      doc.setFillColor(247, 251, 249); doc.rect(0, 0, Wd, band, 'F');
      doc.setFillColor(34, 150, 90); doc.rect(0, band - 0.6, Wd / 2, 0.6, 'F'); doc.setFillColor(16, 140, 150); doc.rect(Wd / 2, band - 0.6, Wd / 2, 0.6, 'F');
      let lx = mx;
      if (logo?.d) { const h = 6.4, w = logo.w && logo.h ? h * logo.w / logo.h : 4.9; try { doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'contas-logo', 'FAST'); lx += w + 2.5; } catch (err) { /* sem logo */ } }
      font(7.4, true, [11, 37, 64]); doc.text('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  RELATÓRIO DE CONTAS', lx, 5.6);
      font(6.8, false, [84, 100, 116]); doc.text('Emitido em ' + emitido, Wd - mx, 5.6, {align: 'right'});
    };
    faixa();
    let y = band + 3.5;
    const lista = d.lista, n = lista.length;
    const soma = xs => xs.reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
    const pagas = lista.filter(x => x.sit === 'pago'), vencidas = lista.filter(x => x.sit === 'vencida');
    const abertas = lista.filter(x => x.sit !== 'pago');
    const total = soma(lista), pago = soma(pagas), aPagar = total - pago, vencido = soma(vencidas);
    const nPend = abertas.length - vencidas.length;
    const plural = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
    // abertura: anel do valor pago e os números em pílulas
    const titulo = 'Relatório · ' + (sec?.name || 'Controle de Contas');
    const pct = total > 0 ? Math.floor(pago * 1000 / total) / 10 : (pagas.length === n ? 100 : 0);
    y = (W.drawCompactHeader || ((dd, x, yy) => yy))(doc, mx, y, cw, titulo, [
      {value: n, label: n === 1 ? 'conta' : 'contas', color: [8, 81, 71]},
      {value: pagas.length, label: pagas.length === 1 ? 'paga' : 'pagas', color: [15, 95, 50]},
      ...(nPend ? [{value: nPend, label: 'a pagar', color: [122, 72, 0]}] : []),
      ...(vencidas.length ? [{value: vencidas.length, label: vencidas.length === 1 ? 'vencida' : 'vencidas', color: [160, 28, 20]}] : []),
    ], pct) - 0.6;
    // valores e filtros numa linha logo abaixo
    const secs = [...new Set(lista.map(x => secretariaDo(x.local, x.cat)))];
    const linha1 = [secs.length === 1 && secs[0], d.filtrosTxt?.length ? 'Filtros: ' + d.filtrosTxt.join(' · ') : 'Todas as contas'].filter(Boolean).map(safe).join('  ·  ');
    const linha2 = [`${money(total)} no total`, `${money(pago)} pagos`, aPagar > 0.004 && `${money(aPagar)} a pagar`, vencido > 0.004 && `${money(vencido)} vencidos`].filter(Boolean).join('  ·  ');
    font(7.2, false, [90, 105, 120]); let l = doc.splitTextToSize(linha1, cw); doc.text(l, mx, y + 2.4); y += l.length * 3.2;
    font(7.2, true, [11, 37, 64]); l = doc.splitTextToSize(safe(linha2), cw); doc.text(l, mx, y + 2.4); y += l.length * 3.2 + 1.8;
    // situação em uma frase (verde: tudo pago · âmbar: falta pagar · rosado: há vencidas)
    const humor = !aPagar || aPagar <= 0.004 ? 'done' : vencidas.length ? 'alert' : 'focus';
    const frase = humor === 'done' ? `${plural(n, 'conta quitada', 'contas quitadas')}, somando ${money(total)}. Tudo em dia.`
      : `${plural(n, 'conta', 'contas')}: ${plural(pagas.length, 'paga', 'pagas')}${nPend ? `, ${nPend} a pagar` : ''}${vencidas.length ? ` e ${plural(vencidas.length, 'vencida', 'vencidas')} (${money(vencido)})` : ''}. Já foram pagos ${money(pago)} de ${money(total)}; faltam ${money(aPagar)}.`;
    const dica = humor === 'alert' ? 'As vencidas aparecem primeiro na lista do que falta pagar.' : humor === 'done' ? 'Bom trabalho: nenhuma conta em aberto.' : 'A lista do que falta pagar começa pelo vencimento mais próximo.';
    if (W.drawSituacao) y = W.drawSituacao(doc, mx, y, cw, frase, humor, {sub: dica});
    // tabelas enxutas: primeiro o que falta pagar (vencidas no topo), depois as pagas
    const tabela = W.tabelaCompacta, topo = band + 4, fundo = H - footer - 2.5;
    const umaSec = secs.length === 1, venc = x => String(x.c.data_vencimento || '').slice(0, 10) || '9999';
    const extra = c => [c.numero_fatura && 'Fatura ' + c.numero_fatura, c.observacao].filter(Boolean).join(' · ');
    const linhas = (xs, feito) => xs.map(({c, local, cat, sit}, i) => ({tom: sit === 'vencida' ? 'late' : 'pending', cells: [
      String(i + 1), local?.description || 'Local removido', umaSec ? '' : secretariaDo(local, cat), c.tipo || '', mesCurto(c.mes_ano),
      isoBR(c.data_vencimento) || '—', ...(feito ? [isoBR(c.data_pagamento) || '—'] : [sit === 'vencida' ? 'Vencida' : 'A pagar']), money(c.valor), extra(c)]}));
    const cols = feito => [{h: 'Nº', right: true, fixed: true, keep: true}, {h: 'Local', bold: true, keep: true, min: 40}, {h: 'Secretaria'}, {h: 'Tipo', fixed: true}, {h: 'Mês', fixed: true}, {h: 'Vencimento', fixed: true},
      feito ? {h: 'Paga em', fixed: true, keep: true, tone: [15, 95, 50]} : {h: 'Situação', pill: true, fixed: true, keep: true}, {h: 'Valor', right: true, fixed: true, keep: true}, {h: 'Fatura / observação', min: 30, maxLinhas: 4}];
    // pedido do Ricardo (23/12/2026): nada misturado — secretaria › local › tipo de conta › mês, cada local em sequência,
    // com uma linha de abertura (local, secretaria, tipos) e o total do local
    const chaveLocal = x => [secretariaDo(x.local, x.cat), x.local?.description || 'Local removido', x.local?.id || x.c.subitem_id || ''].join('\u0001');
    const agrupar = xs => [...xs].sort((a, b) => chaveLocal(a).localeCompare(chaveLocal(b), 'pt-BR') || ordTipoF(a.c.tipo || 'Outros', b.c.tipo || 'Outros') || mesNum(a.c.mes_ano) - mesNum(b.c.mes_ano) || venc(a).localeCompare(venc(b)));
    const ordenadas = agrupar(abertas);
    const linhasAgrupadas = (xs, feito) => {
      const out = []; let n = 0;
      for (let i = 0; i < xs.length;) {
        // SECRETARIA (faixa escura com o total) › LOCAL (faixa clara com o total) › contas por tipo e mês
        const sk = secretariaDo(xs[i].local, xs[i].cat); let f = i; while (f < xs.length && secretariaDo(xs[f].local, xs[f].cat) === sk) f++;
        const daSec = xs.slice(i, f), totS = daSec.reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
        out.push({grupo: true, fill: [12, 61, 49], cor: [255, 255, 255], cells: ['', `SECRETARIA: ${sk}`, '', '', `${daSec.length} conta${daSec.length > 1 ? 's' : ''}`, '', '', money(totS), '']});
        for (let k = i; k < f;) {
          const key = chaveLocal(xs[k]); let j = k; while (j < f && chaveLocal(xs[j]) === key) j++;
          const bloco = xs.slice(k, j), x0 = bloco[0], tot = bloco.reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
          const tiposL = [...new Set(bloco.map(x => x.c.tipo || 'Outros'))].sort(ordTipoF).join(', ');
          out.push({grupo: true, fill: [226, 242, 235], cells: ['', `LOCAL: ${x0.local?.description || 'Local removido'}`, '', tiposL, `${bloco.length} conta${bloco.length > 1 ? 's' : ''}`, '', '', money(tot), '']});
          for (const r of linhas(bloco, feito)) { n++; r.cells[0] = String(n); r.cells[2] = ''; r.sub = true; out.push(r); }
          k = j;
        }
        i = f;
      }
      return out;
    };
    if (tabela) {
      if (ordenadas.length) y = tabela(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `A pagar (${ordenadas.length}) · ${money(aPagar)}`, tom: vencidas.length ? 'late' : 'pend', cols: cols(false), rows: linhasAgrupadas(ordenadas, false), novaFolha: faixa}) + 3;
      if (pagas.length) y = tabela(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `Pagas (${pagas.length}) · ${money(pago)}`, tom: 'done', cols: cols(true), rows: linhasAgrupadas(agrupar(pagas), true), novaFolha: faixa}) + 3;
    } else if (doc.autoTable) {
      // reserva: tabela simples se o desenho compacto não carregou
      doc.autoTable({startY: y, head: [['Local', 'Tipo', 'Mês', 'Vencimento', 'Situação', 'Valor']], body: lista.map(({c, local, sit}) => [local?.description || 'Local removido', c.tipo || '', mesCurto(c.mes_ano), isoBR(c.data_vencimento), sit === 'pago' ? 'Paga' : sit === 'vencida' ? 'Vencida' : 'A pagar', money(c.valor)]),
        margin: {left: mx, right: mx, top: topo, bottom: H - fundo}, styles: {fontSize: 7.6}, didDrawPage: () => { if (doc.internal.getCurrentPageInfo().pageNumber > 1) faixa(); }});
    }
    W.pdfRodape?.todas(doc, {h: footer, cor: [8, 51, 68], texto: 'Controle de contas'});
    doc.save('CONTAS-ENCONTRADAS.pdf');
    W.toast?.('PDF das contas encontradas gerado!', 'success');
  };
  const rerender = secId => { estado(secId).limite = 60; W.renderControleContas(secId); };
  W.ccProcurarSituacao = function(secId, val){
    const s = estado(secId), sel = document.getElementById('cc-filtro-pago');
    s.situacao = val === 'vencida' ? 'vencida' : '';
    if (sel) sel.value = val === 'pago' ? 'pago' : val ? 'pendente' : '';
    rerender(secId);
  };
  W.ccProcurarTipo = function(secId, tipo){ const sel = document.getElementById('cc-filtro-tipo'); if (sel) sel.value = tipo; if (W.ccFiltros) { estado(secId).limite = 60; return W.ccFiltros.set(secId, 'tipo', tipo); } rerender(secId); };
  W.ccProcurarSecretaria = function(secId, v){ estado(secId).secretaria = v; rerender(secId); };
  W.ccProcurarMes = function(secId, v){ estado(secId).mes = v; rerender(secId); };
  W.ccProcurarOrdem = function(secId, v){ estado(secId).ordem = v; rerender(secId); };
  W.ccProcurarMais = function(secId){ estado(secId).limite += 60; const y = W.scrollY; W.renderControleContas(secId); requestAnimationFrame(() => W.scrollTo({top: y, behavior: 'instant'})); };
  W.ccLimparFiltros = function(secId){
    ['cc-busca', 'cc-filtro-tipo', 'cc-filtro-ano', 'cc-filtro-pago'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    W.ccFiltros?.limpar(secId);
    _estado.delete(secId);
    if (typeof W.ccResetPaginaERender === 'function') W.ccResetPaginaERender(secId); else W.renderControleContas(secId);
  };
  // 📍 abre o local, tipo, ano e mês da conta na aba Lançamentos (o caminho de 5 passos já pronto)
  W.ccAbrirNoLocal = function(secId, contaId){
    const S = st(), c = S.contas.find(x => x.id === contaId); if (!c) return;
    const local = S.subitems.find(l => l.id === c.subitem_id); if (!local) return;
    ['cc-busca', 'cc-filtro-tipo', 'cc-filtro-ano', 'cc-filtro-pago'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    W.ccFiltros?.limpar(secId);
    const m = String(c.mes_ano || '').match(/^(\d{1,2})\/(\d{4})$/);
    try { _ccNavegacaoPorSecao.set(secId, {setor: local.item_id, local: local.id, tipo: c.tipo || 'Outros', ano: m ? m[2] : 'Sem ano', mes: m ? String(+m[1]) : '0'}); _ccModoPorSecao.set(secId, 'lancamentos'); _ccPaginaPorSecao.set(secId, 1); } catch (err) { /* sem navegação */ }
    W.renderControleContas(secId);
    requestAnimationFrame(() => document.getElementById('cc-local-' + local.id)?.scrollIntoView({behavior: 'smooth', block: 'start'}));
    W.toast?.(`Abrindo ${local.description} › ${mesCurto(c.mes_ano)}`, 'success', 2500);
  };

  /* ── ＋ LANÇAR CONTA (um formulário para tudo) ── */
  let F = null; // estado do formulário aberto
  const secAtual = () => (typeof curSecId !== 'undefined' && curSecId) || W.curSecId || '';
  function infoLocal(local, cats){
    const cat = cats.get(local.item_id);
    return {nome: local.description || 'Local', cat: cat?.description || '', sec: secretariaDo(local, cat), cc: campoLocal(local, 'CONTA CONTRATO', 'CONTRATO'), rel: campoLocal(local, 'RELOGIO')};
  }
  W.ccLancar = function(opts = {}){
    const S = st();
    const conta = opts.id ? S.contas.find(c => c.id === opts.id) : null;
    const localIni = S.subitems.find(l => l.id === (opts.localId || conta?.subitem_id));
    const secId = opts.secId || conta?.atividade_id || localIni?.atividade_id || S.items.find(i => i.id === localIni?.item_id)?.atividade_id || secAtual();
    const {cats, locais} = base(secId);
    // na aba Lançamentos, o tipo e o mês escolhidos nos passos já vêm preenchidos
    let navTipo = '', navMes = '';
    try { const nav = _ccNavegacaoPorSecao.get(secId) || {}; if (!conta && localIni && nav.local === localIni.id) { navTipo = nav.tipo || ''; if (nav.ano && /^\d{4}$/.test(nav.ano) && +nav.mes >= 1) navMes = `${pad(+nav.mes)}/${nav.ano}`; } } catch (err) { /* sem navegação */ }
    F = {secId, id: conta?.id || null, localId: localIni?.id || (opts.localId || ''), cats, locais, modo: 'uma', tipoEscolhido: !!conta, mesEditado: !!conta, vencEditado: !!conta?.data_vencimento};
    const ultimo = (() => { try { return localStorage.getItem('ccf-ultimo-local:' + secId) || ''; } catch (err) { return ''; } })();
    if (!F.localId && ultimo && locais.some(l => l.id === ultimo)) F.sugLocal = ultimo;
    const c = conta || {};
    const consumo = c.consumo_kwh || c.consumo_m3 || '';
    const tipos = (W.CC_TIPOS || Object.keys(TIPO_ICO));
    const html = `<div class="ccf-form" onkeydown="ccLancarTecla(event)">
      ${conta ? '' : `<div class="ccf-modes" role="tablist" aria-label="Como lançar"><button type="button" role="tab" class="ccf-mode is-on" aria-selected="true" data-modo="uma" onclick="ccLancarModo('uma')">🧾 Uma conta</button><button type="button" role="tab" class="ccf-mode" aria-selected="false" data-modo="lote" onclick="ccLancarModo('lote')">📋 Várias de uma vez</button></div>`}
      <div class="ccf-pane" data-pane="uma">
        <div class="ccf-step"><span class="ccf-n" aria-hidden="true">1</span><div class="ccf-field ccf-grow"><label for="ccf-local-q">Onde é a conta? <em>local / unidade</em></label>
          <div class="ccf-combo"><input id="ccf-local-q" type="search" autocomplete="off" placeholder="Digite o nome do local, a escola, a unidade ou a conta contrato…" oninput="ccLancarBuscaLocal()" onfocus="ccLancarBuscaLocal()" onkeydown="ccLancarLocalTecla(event)" role="combobox" aria-expanded="false" aria-controls="ccf-local-list" aria-autocomplete="list">
          <div id="ccf-local-list" class="ccf-options" role="listbox" hidden></div></div>
          <div id="ccf-local-card" class="ccf-local-card" hidden></div></div></div>
        <div class="ccf-step"><span class="ccf-n" aria-hidden="true">2</span><div class="ccf-field ccf-grow"><label>Tipo de conta</label>
          <div id="ccf-tipos" class="ccf-tipos" role="radiogroup" aria-label="Tipo de conta">${tipos.map(t => `<button type="button" role="radio" class="ccf-tipo ${c.tipo === t ? 'is-on' : ''}" aria-checked="${c.tipo === t}" data-tipo="${e(t)}" onclick="ccLancarTipo(this.dataset.tipo,true)"><span aria-hidden="true">${tipoIco(t)}</span>${e(t)}</button>`).join('')}</div></div></div>
        <div class="ccf-step"><span class="ccf-n" aria-hidden="true">3</span><div class="ccf-row2">
          <div class="ccf-field"><label for="ccf-mes">Mês da conta <em>referência</em></label>
            <div class="ccf-mesbox"><button type="button" class="ccf-step-btn" onclick="ccLancarMesPasso(-1)" aria-label="Mês anterior">‹</button><input id="ccf-mes" inputmode="numeric" placeholder="MM/AAAA" value="${e(c.mes_ano || navMes)}" oninput="ccLancarMesInput()" onblur="ccLancarMesFixar()" aria-describedby="ccf-mes-txt"><button type="button" class="ccf-step-btn" onclick="ccLancarMesPasso(1)" aria-label="Próximo mês">›</button></div>
            <small id="ccf-mes-txt" class="ccf-help"></small></div>
          <div class="ccf-field"><label for="ccf-valor">Valor (R$)</label>
            <input id="ccf-valor" inputmode="decimal" placeholder="0,00" value="${conta ? e(valorBR(c.valor)) : ''}" oninput="ccLancarConferir()" onblur="ccLancarValorFixar()" aria-describedby="ccf-valor-txt" class="ccf-valor">
            <small id="ccf-valor-txt" class="ccf-help"></small></div>
        </div></div>
        <div class="ccf-step"><span class="ccf-n" aria-hidden="true">4</span><div class="ccf-row2">
          <div class="ccf-field"><label for="ccf-venc">Vencimento</label><input type="date" id="ccf-venc" value="${e(c.data_vencimento || '')}" onchange="F_vencEditado()"><small id="ccf-venc-txt" class="ccf-help"></small></div>
          <div class="ccf-field"><label>Já foi paga?</label>
            <div class="ccf-seg" role="radiogroup" aria-label="Situação"><button type="button" role="radio" class="ccf-segb ${isPago(c) ? '' : 'is-on'}" aria-checked="${!isPago(c)}" onclick="ccLancarPago(false)">⏳ Ainda não</button><button type="button" role="radio" class="ccf-segb is-paid ${isPago(c) ? 'is-on' : ''}" aria-checked="${isPago(c)}" onclick="ccLancarPago(true)">✅ Sim, paga</button></div>
            <div id="ccf-pag-box" class="ccf-pagbox" ${isPago(c) ? '' : 'hidden'}><label for="ccf-pag">Pago em</label><input type="date" id="ccf-pag" value="${e(c.data_pagamento || '')}"></div></div>
        </div></div>
        <details class="ccf-more-det" ${(c.leitura_relogio || consumo || c.numero_fatura || c.inscricao || c.fornecedor || c.observacao) ? 'open' : ''}><summary>➕ Mais detalhes <small>(opcional: leitura, consumo, fatura, observação)</small></summary>
          <div class="ccf-grid">
            <div class="ccf-field"><label for="ccf-leitura">Leitura do relógio</label><input id="ccf-leitura" value="${e(c.leitura_relogio || '')}"></div>
            <div class="ccf-field"><label for="ccf-consumo" id="ccf-consumo-lbl">Consumo</label><input id="ccf-consumo" inputmode="decimal" value="${e(consumo)}"></div>
            <div class="ccf-field"><label for="ccf-fatura">Nº da fatura</label><input id="ccf-fatura" value="${e(c.numero_fatura || '')}"></div>
            <div class="ccf-field"><label for="ccf-inscricao">Inscrição / matrícula</label><input id="ccf-inscricao" value="${e(c.inscricao || '')}"></div>
            <div class="ccf-field"><label for="ccf-fornecedor">Fornecedor</label><input id="ccf-fornecedor" value="${e(c.fornecedor || '')}" placeholder="ex.: Neoenergia, Compesa, SISAR"></div>
            <div class="ccf-field ccf-full"><label for="ccf-obs">Observação</label><textarea id="ccf-obs" rows="2">${e(c.observacao || '')}</textarea></div>
          </div></details>
        <div id="ccf-alerta" class="ccf-alerta" role="status" hidden></div>
        <div class="modal-actions ccf-actions">
          ${conta ? `<button type="button" class="ccf-del" onclick="ccDeleteLancamento('${e(conta.id)}')">🗑️ Excluir</button>` : ''}
          <button type="button" class="btn-cancel ccf-cancel" onclick="closeModal()">Cancelar</button>
          ${conta ? '' : `<button type="button" class="ccf-again" onclick="ccLancarSalvar(true)" title="Salva e deixa o formulário pronto para a próxima (Ctrl+Shift+Enter)">💾 Salvar e lançar outra</button>`}
          <button type="button" class="btn-save ccf-save" onclick="ccLancarSalvar(false)" title="Ctrl+Enter">💾 ${conta ? 'Salvar alterações' : 'Salvar conta'}</button>
        </div>
      </div>
      ${conta ? '' : `<div class="ccf-pane" data-pane="lote" hidden>
        <p class="ccf-lote-help">Copie as linhas da planilha (Excel, Google Planilhas) e cole aqui. Uma conta por linha, nesta ordem: <b>Local · Tipo · Mês · Valor · Vencimento · Pago</b> (tipo, mês, vencimento e pago podem faltar). Exemplo:<br><code>ESCOLA PRESIDENTE VARGAS ⇥ Luz ⇥ 12/2026 ⇥ 1.234,56 ⇥ 28/12/2026</code></p>
        <div class="ccf-row2"><div class="ccf-field"><label for="ccf-lote-tipo">Tipo padrão</label><select id="ccf-lote-tipo" onchange="ccLoteLer()"><option value="">— da planilha —</option>${tipos.map(t => `<option>${e(t)}</option>`).join('')}</select></div>
          <div class="ccf-field"><label for="ccf-lote-mes">Mês padrão</label><input id="ccf-lote-mes" placeholder="MM/AAAA" inputmode="numeric" oninput="ccLoteLer()"></div></div>
        <textarea id="ccf-lote-txt" class="ccf-lote-txt" rows="6" placeholder="Cole aqui as linhas da planilha…" oninput="ccLoteLer()"></textarea>
        <div id="ccf-lote-prev" class="ccf-lote-prev"></div>
        <div class="modal-actions ccf-actions"><button type="button" class="btn-cancel ccf-cancel" onclick="closeModal()">Cancelar</button><button type="button" id="ccf-lote-ok" class="btn-save ccf-save" onclick="ccLoteSalvar()" disabled>💾 Lançar contas</button></div>
      </div>`}
    </div>`;
    W.openModal(conta ? '✏️ Editar conta' : '＋ Lançar conta', conta ? 'Mude o que precisar e salve.' : 'Preencha de cima para baixo. O que dá para adivinhar pelo histórico já vem preenchido.', html);
    if (localIni) ccLancarEscolherLocal(localIni.id, {manterTipo: !!conta, navTipo});
    else { atualizarResumo(); setTimeout(() => document.getElementById('ccf-local-q')?.focus(), 60); }
    ccLancarMesInput(); ccLancarConferir();
  };
  // estado do formulário aberto (só leitura, para os testes conferirem as sugestões)
  W.ccLancarEstado = () => F && {localId: F.localId, tipo: F.tipo, mesEditado: !!F.mesEditado, mesAutoValor: F.mesAutoValor, sugMes: F.sug?.mes, contasLocal: (F.contasLocal || []).length};
  W.F_vencEditado = () => { if (F) F.vencEditado = true; ccLancarConferir(); };
  W.ccLancarModo = function(modo){
    if (!F) return; F.modo = modo;
    document.querySelectorAll('.ccf-mode').forEach(b => { const on = b.dataset.modo === modo; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on)); });
    document.querySelectorAll('.ccf-pane').forEach(p => { p.hidden = p.dataset.pane !== modo; });
    if (modo === 'lote') setTimeout(() => document.getElementById('ccf-lote-txt')?.focus(), 30);
  };
  // lista de locais: busca por nome, categoria, secretaria, conta contrato e relógio; o último usado aparece primeiro
  W.ccLancarBuscaLocal = function(){
    if (!F) return;
    const inp = document.getElementById('ccf-local-q'), box = document.getElementById('ccf-local-list'); if (!inp || !box) return;
    const toks = tokens(inp.value);
    const contasCount = new Map(); (st().contas || []).forEach(c => contasCount.set(c.subitem_id, (contasCount.get(c.subitem_id) || 0) + 1));
    let lista = F.locais.map(l => ({l, i: infoLocal(l, F.cats)})).filter(({l, i}) => !toks.length || casa(norm([i.nome, W.cadastroLinks?.ownName?.(l), i.cat, i.sec, i.cc, i.rel].filter(Boolean).join(' ')), toks));
    lista.sort((a, b) => (b.l.id === F.sugLocal) - (a.l.id === F.sugLocal) || (toks.length ? (norm(a.i.nome).startsWith(toks[0]) ? 0 : 1) - (norm(b.i.nome).startsWith(toks[0]) ? 0 : 1) : 0) || a.i.nome.localeCompare(b.i.nome, 'pt-BR'));
    const total = lista.length; lista = lista.slice(0, 40);
    F.opcoes = lista.map(x => x.l.id); F.ativa = 0;
    box.innerHTML = lista.length ? lista.map(({l, i}, k) => `<button type="button" role="option" id="ccf-opt-${k}" class="ccf-opt ${k === 0 ? 'is-active' : ''}" aria-selected="${k === 0}" onmousedown="event.preventDefault()" onclick="ccLancarEscolherLocal('${e(l.id)}')"><b>${l.id === F.sugLocal ? '🕘 ' : ''}${typeof _ccHighlight === 'function' ? _ccHighlight(i.nome, toks) : e(i.nome)}</b><small>${e([i.cat !== i.sec ? i.cat : '', i.sec, i.cc && 'Conta contrato ' + i.cc].filter(Boolean).join(' · '))}${contasCount.get(l.id) ? ` · ${contasCount.get(l.id)} conta(s)` : ' · sem contas ainda'}</small></button>`).join('') + (total > lista.length ? `<p class="ccf-opt-more">+ ${total - lista.length} locais: continue digitando para achar</p>` : '')
      : `<p class="ccf-opt-none">Nenhum local com “${e(inp.value)}”. Confira o nome${W.S?.isAdmin ? ' ou cadastre o local em “+ Local” na aba Lançamentos' : ''}.</p>`;
    box.hidden = false; inp.setAttribute('aria-expanded', 'true');
  };
  W.ccLancarLocalTecla = function(ev){
    const box = document.getElementById('ccf-local-list'); if (!F || !box) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault(); if (box.hidden) ccLancarBuscaLocal();
      const n = F.opcoes?.length || 0; if (!n) return;
      F.ativa = (F.ativa + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n;
      box.querySelectorAll('.ccf-opt').forEach((b, k) => { b.classList.toggle('is-active', k === F.ativa); b.setAttribute('aria-selected', String(k === F.ativa)); if (k === F.ativa) b.scrollIntoView({block: 'nearest'}); });
    } else if (ev.key === 'Enter' && !box.hidden && F.opcoes?.length) { ev.preventDefault(); ev.stopPropagation(); ccLancarEscolherLocal(F.opcoes[F.ativa || 0]); }
    else if (ev.key === 'Escape' && !box.hidden) { ev.stopPropagation(); box.hidden = true; }
  };
  document.addEventListener?.('mousedown', ev => { const box = document.getElementById('ccf-local-list'); if (box && !box.hidden && !ev.target.closest?.('.ccf-combo')) box.hidden = true; });
  W.ccLancarEscolherLocal = function(localId, o = {}){
    if (!F) return;
    const local = F.locais.find(l => l.id === localId) || st().subitems.find(l => l.id === localId); if (!local) return;
    F.localId = local.id;
    const box = document.getElementById('ccf-local-list'), inp = document.getElementById('ccf-local-q'), card = document.getElementById('ccf-local-card');
    if (box) box.hidden = true; if (inp) { inp.value = ''; inp.setAttribute('aria-expanded', 'false'); inp.closest('.ccf-combo').hidden = true; }
    const i = infoLocal(local, F.cats);
    F.contasLocal = st().contas.filter(c => c.subitem_id === local.id);
    if (card) { card.hidden = false; card.innerHTML = `<span class="ccf-local-ico" aria-hidden="true">📍</span><span class="ccf-local-txt"><b>${e(i.nome)}</b><small>${e([i.cat !== i.sec ? i.cat : '', i.sec, i.cc && 'Conta contrato ' + i.cc, i.rel && 'Relógio ' + i.rel].filter(Boolean).join(' · '))}</small><small id="ccf-ultima" class="ccf-ultima"></small></span>${F.id ? '' : `<button type="button" class="ccf-trocar" onclick="ccLancarTrocarLocal()">Trocar</button>`}`; }
    // tipo: o escolhido nos passos, senão o mais comum do local
    if (!o.manterTipo) { const sug = sugestao(F.contasLocal, o.navTipo || ''); if (sug.tipo) ccLancarTipo(sug.tipo, false); else atualizarResumo(); }
    else atualizarResumo();
    setTimeout(() => { const alvo = !document.querySelector('.ccf-tipo.is-on') ? document.querySelector('.ccf-tipo') : document.getElementById('ccf-valor'); alvo?.focus(); }, 40);
  };
  W.ccLancarTrocarLocal = function(){
    if (!F) return; F.localId = ''; F.contasLocal = [];
    const card = document.getElementById('ccf-local-card'), inp = document.getElementById('ccf-local-q');
    if (card) card.hidden = true; if (inp) { inp.closest('.ccf-combo').hidden = false; inp.focus(); }
    atualizarResumo();
  };
  W.ccLancarTipo = function(tipo, manual){
    if (!F) return;
    if (manual) F.tipoEscolhido = true;
    F.tipo = tipo;
    document.querySelectorAll('.ccf-tipo').forEach(b => { const on = b.dataset.tipo === tipo; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    const lbl = document.getElementById('ccf-consumo-lbl'); if (lbl) lbl.textContent = tipo === 'Luz' ? 'Consumo (kWh)' : tipo === 'Água' ? 'Consumo (m³)' : 'Consumo';
    atualizarResumo();
    if (manual) document.getElementById('ccf-valor')?.focus();
  };
  // preenche mês e vencimento sugeridos (sem apagar o que a pessoa já digitou) e mostra a última conta
  function atualizarResumo(){
    if (!F) return;
    const tipo = F.tipo || document.querySelector('.ccf-tipo.is-on')?.dataset.tipo || '';
    const sug = F.localId ? sugestao(F.contasLocal || [], tipo) : null;
    F.sug = sug;
    const mesEl = document.getElementById('ccf-mes'), vencEl = document.getElementById('ccf-venc');
    // mês: o seguinte ao da última conta deste tipo (ou o mês atual); não mexe no que a pessoa digitou
    if (mesEl && !F.mesEditado && !F.id) {
      const alvo = sug?.mes || (() => { const d = new Date(); return `${pad(d.getMonth() + 1)}/${d.getFullYear()}`; })();
      if (!mesEl.value || mesEl.value === F.mesAutoValor) mesEl.value = alvo;
      F.mesAutoValor = mesEl.value;
    }
    sugerirVenc();
    const ult = document.getElementById('ccf-ultima');
    if (ult) ult.innerHTML = sug?.ultima ? `Última conta de ${e(tipo)}: <b>${e(mesCurto(sug.ultima.mes_ano))}</b> · ${money(sug.ultima.valor)}${sug.ultima.data_vencimento ? ' · venceu ' + isoBR(sug.ultima.data_vencimento) : ''}${isPago(sug.ultima) ? ' · paga ✓' : ' · a pagar'}` : (tipo ? `Primeira conta de ${e(tipo)} neste local.` : '');
    ccLancarMesInput(); ccLancarConferir();
  }
  function sugerirVenc(){
    const vencEl = document.getElementById('ccf-venc'), mes = parseMesAno(document.getElementById('ccf-mes')?.value || '');
    const sugV = vencimentoSugerido(mes, F?.sug);
    const help = document.getElementById('ccf-venc-txt');
    if (vencEl && !F.vencEditado && sugV) { vencEl.value = sugV; }
    if (help) help.textContent = sugV && F.sug?.diaVenc ? `Sugestão: dia ${+F.sug.diaVenc}, como nas últimas contas.` : '';
  }
  W.ccLancarMesInput = function(){
    const el = document.getElementById('ccf-mes'), help = document.getElementById('ccf-mes-txt'); if (!el || !help) return;
    if (F && document.activeElement === el) F.mesEditado = true;
    const m = parseMesAno(el.value);
    help.textContent = m ? `📅 ${mesExtenso(m)}` : el.value.trim() ? 'Escreva assim: 12/2026 (ou “dez 2026”)' : '';
    help.classList.toggle('is-bad', !m && !!el.value.trim());
    if (m && F) { sugerirVenc(); ccLancarConferir(); }
  };
  W.ccLancarMesFixar = function(){ const el = document.getElementById('ccf-mes'); const m = parseMesAno(el?.value); if (el && m) el.value = m; ccLancarMesInput(); };
  W.ccLancarMesPasso = function(d){
    const el = document.getElementById('ccf-mes'); if (!el) return;
    const atual = parseMesAno(el.value) || (() => { const x = new Date(); return `${pad(x.getMonth() + 1)}/${x.getFullYear()}`; })();
    el.value = somarMes(atual, d); if (F) { F.mesEditado = true; }
    ccLancarMesInput();
  };
  W.ccLancarValorFixar = function(){ const el = document.getElementById('ccf-valor'); const v = parseValor(el?.value); if (el && Number.isFinite(v)) el.value = valorBR(v); ccLancarConferir(); };
  W.ccLancarPago = function(pago){
    if (!F) return; F.pago = pago;
    document.querySelectorAll('.ccf-segb').forEach((b, k) => { const on = (k === 1) === pago; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    const box = document.getElementById('ccf-pag-box'), pag = document.getElementById('ccf-pag');
    if (box) box.hidden = !pago;
    if (pago && pag && !pag.value) { pag.value = hojeISO(); }
  };
  // avisos que evitam erro: conta repetida e valor muito diferente do normal
  W.ccLancarConferir = function(){
    if (!F) return;
    const alerta = document.getElementById('ccf-alerta'), vh = document.getElementById('ccf-valor-txt'); if (!alerta) return;
    const tipo = F.tipo || '', mes = parseMesAno(document.getElementById('ccf-mes')?.value || ''), valor = parseValor(document.getElementById('ccf-valor')?.value || '');
    const avisos = [];
    if (F.localId && tipo && mes) {
      const dup = duplicadas(st().contas, F.localId, tipo, mes, F.id);
      if (dup.length) avisos.push(`⚠️ Já existe ${dup.length > 1 ? dup.length + ' contas' : 'uma conta'} de <b>${e(tipo)}</b> de <b>${e(mesCurto(mes))}</b> neste local (${dup.map(d => money(d.valor)).join(', ')}). <button type="button" class="ccf-link" onclick="ccOpenLancamentoModal('${e(dup[0].id)}','${e(dup[0].subitem_id)}')">Abrir a que já existe</button> ou salve de novo se for outra conta.`);
    }
    if (vh) {
      const sug = F.sug;
      if (Number.isFinite(valor) && sug && valorEstranho(valor, sug.media)) { vh.innerHTML = `Confira: a média das últimas é ${money(sug.media)}.`; vh.classList.add('is-warn'); }
      else { vh.textContent = sug?.ultimoValor ? `Última: ${money(sug.ultimoValor)}` : ''; vh.classList.remove('is-warn'); }
    }
    alerta.hidden = !avisos.length; alerta.innerHTML = avisos.join('<br>');
  };
  W.ccLancarTecla = function(ev){
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); if (F?.modo === 'lote') ccLoteSalvar(); else ccLancarSalvar(!!ev.shiftKey && !F?.id); }
  };
  const marcar = (id, msg) => { const el = document.getElementById(id); if (el) { el.classList.add('ccf-bad'); el.focus?.(); setTimeout(() => el.classList.remove('ccf-bad'), 2500); } W.toast?.(msg, 'error', 3500); return false; };
  W.ccLancarSalvar = async function(eOutra){
    if (!F || F.salvando) return;
    const local = st().subitems.find(l => l.id === F.localId);
    if (!local) return marcar('ccf-local-q', 'Escolha o local da conta (passo 1).');
    const tipo = F.tipo || document.querySelector('.ccf-tipo.is-on')?.dataset.tipo || '';
    if (!tipo) return marcar('ccf-tipos', 'Escolha o tipo de conta (passo 2).');
    const mes = parseMesAno(document.getElementById('ccf-mes')?.value || '');
    if (!mes) return marcar('ccf-mes', 'Mês da conta inválido. Escreva assim: 12/2026.');
    const valor = parseValor(document.getElementById('ccf-valor')?.value || '');
    if (!Number.isFinite(valor) || valor < 0) return marcar('ccf-valor', 'Escreva o valor da conta. Ex.: 1.234,56');
    const pago = document.querySelectorAll('.ccf-segb')[1]?.classList.contains('is-on') || false;
    const get = id => (document.getElementById(id)?.value || '').trim();
    const consumo = get('ccf-consumo');
    const data = {
      atividade_id: local.atividade_id || F.secId, item_id: local.item_id || null, subitem_id: local.id,
      mes_ano: mes, tipo, valor,
      data_vencimento: get('ccf-venc'), data_pagamento: pago ? (get('ccf-pag') || hojeISO()) : '', pago,
      leitura_relogio: get('ccf-leitura'), consumo_kwh: tipo === 'Água' ? '' : consumo, consumo_m3: tipo === 'Água' ? consumo : '',
      numero_fatura: get('ccf-fatura'), inscricao: get('ccf-inscricao'), fornecedor: get('ccf-fornecedor'), observacao: get('ccf-obs'),
      updated_at: serverTimestamp()
    };
    F.salvando = true;
    document.querySelectorAll('.ccf-save,.ccf-again').forEach(b => { b.disabled = true; });
    const secId = F.secId, editando = F.id;
    try {
      let ref = null;
      if (editando) await updateDoc(doc(db, 'contas', editando), data);
      else { data.created_at = serverTimestamp(); ref = await addDoc(collection(db, 'contas'), data); }
      try { localStorage.setItem('ccf-ultimo-local:' + secId, local.id); } catch (err) { /* sem armazenamento */ }
      await loadData();
      const resumo = `${tipo} ${mesCurto(mes)} · ${local.description} · ${money(valor)}`;
      if (eOutra) {
        W.toast?.(`✓ Lançada: ${resumo}. Pode lançar a próxima.`, 'success', 3500);
        prepararProxima();
      } else {
        closeModal();
        W.toast?.(editando ? `✓ Alterações salvas: ${resumo}` : `✓ Conta lançada: ${resumo}`, 'success', 5000, ref?.id ? {label: 'Desfazer', onClick: () => desfazer(ref.id, secId)} : null);
      }
      W.renderControleContas?.(secId);
    } catch (err) {
      W.toast?.('Não foi possível salvar: ' + (err?.friendly ? err.message : (err?.message || 'erro desconhecido')), 'error', 7000);
    } finally {
      if (F) F.salvando = false;
      document.querySelectorAll('.ccf-save,.ccf-again').forEach(b => { b.disabled = false; });
    }
  };
  // "Salvar e lançar outra": fica no mesmo tipo e mês, troca para o próximo local e limpa o valor
  function prepararProxima(){
    if (!F) return;
    ['ccf-valor', 'ccf-leitura', 'ccf-consumo', 'ccf-fatura', 'ccf-obs'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    F.vencEditado = false; F.mesEditado = true; F.sugLocal = F.localId;
    ccLancarTrocarLocal();
    ccLancarBuscaLocal();
  }
  async function desfazer(id, secId){
    try { await deleteDoc(doc(db, 'contas', id)); await loadData(); W.renderControleContas?.(secId); W.toast?.('Lançamento desfeito.', 'success', 2500); }
    catch (err) { W.toast?.('Não foi possível desfazer: ' + (err?.message || err), 'error', 6000); }
  }

  /* ── 📋 Várias de uma vez ── */
  W.ccLoteLer = function(){
    if (!F) return;
    const txt = document.getElementById('ccf-lote-txt')?.value || '', prev = document.getElementById('ccf-lote-prev'), ok = document.getElementById('ccf-lote-ok');
    const padrao = {tipo: document.getElementById('ccf-lote-tipo')?.value || '', mes: parseMesAno(document.getElementById('ccf-lote-mes')?.value || '')};
    const rows = parseLote(txt, F.locais, padrao);
    rows.forEach(r => { r.dup = r.local && r.tipo && r.mes ? duplicadas(st().contas, r.local.id, r.tipo, r.mes).length > 0 : false; r.incluir = !r.problemas.length && !r.dup; });
    F.lote = rows;
    const boas = rows.filter(r => r.incluir), total = boas.reduce((a, r) => a + r.valor, 0);
    if (ok) { ok.disabled = !boas.length; ok.textContent = boas.length ? `💾 Lançar ${boas.length} conta${boas.length > 1 ? 's' : ''} · ${money(total)}` : '💾 Lançar contas'; }
    if (!prev) return;
    if (!rows.length) { prev.innerHTML = ''; return; }
    const opts = sel => F.locais.map(l => `<option value="${e(l.id)}" ${sel?.id === l.id ? 'selected' : ''}>${e(l.description)}</option>`).join('');
    prev.innerHTML = `<p class="ccf-lote-sum">${boas.length} de ${rows.length} linha${rows.length > 1 ? 's' : ''} pronta${boas.length > 1 ? 's' : ''} para lançar${rows.length - boas.length ? ` · ${rows.length - boas.length} precisa${rows.length - boas.length > 1 ? 'm' : ''} de ajuste (em âmbar)` : ''}.</p>
      <div class="ccf-lote-list">${rows.map((r, k) => `<div class="ccf-lote-row ${r.incluir ? 'is-ok' : 'is-warn'}">
        <label class="ccf-lote-chk"><input type="checkbox" ${r.incluir ? 'checked' : ''} ${r.problemas.length ? 'disabled' : ''} onchange="F_lote(${k},this.checked)" aria-label="Lançar esta linha"></label>
        <span class="ccf-lote-main">${r.local ? `<b>${e(r.local.description)}</b>` : `<select onchange="F_loteLocal(${k},this.value)" aria-label="Escolha o local"><option value="">Escolha o local de “${e(r.localTxt)}”…</option>${opts(null)}</select>`}
          <small>${e([r.tipo, r.mes && mesCurto(r.mes), Number.isFinite(r.valor) ? money(r.valor) : '', r.venc && 'venc. ' + isoBR(r.venc), r.pago ? 'paga' : ''].filter(Boolean).join(' · '))}</small>
          ${r.problemas.length ? `<em>${e(r.problemas.join(' · '))}</em>` : r.dup ? '<em>já existe essa conta (marque para lançar mesmo assim)</em>' : ''}</span></div>`).join('')}</div>`;
  };
  W.F_lote = (k, on) => { if (F?.lote?.[k]) { F.lote[k].incluir = on; const boas = F.lote.filter(r => r.incluir), ok = document.getElementById('ccf-lote-ok'); if (ok) { ok.disabled = !boas.length; ok.textContent = boas.length ? `💾 Lançar ${boas.length} conta${boas.length > 1 ? 's' : ''} · ${money(boas.reduce((a, r) => a + r.valor, 0))}` : '💾 Lançar contas'; } } };
  W.F_loteLocal = (k, id) => {
    const r = F?.lote?.[k]; if (!r) return;
    const l = F.locais.find(x => x.id === id); if (!l) return;
    // corrige a linha na própria planilha colada (o nome escolhido passa a valer) e relê
    const ta = document.getElementById('ccf-lote-txt'); if (ta) { ta.value = ta.value.split(/\r?\n/).map(line => line.trim() === r.linha ? line.replace(r.localTxt, l.description) : line).join('\n'); }
    ccLoteLer();
  };
  W.ccLoteSalvar = async function(){
    if (!F?.lote || F.salvando) return;
    const boas = F.lote.filter(r => r.incluir && r.local && !r.problemas.length);
    if (!boas.length) return;
    F.salvando = true; const ok = document.getElementById('ccf-lote-ok'); if (ok) { ok.disabled = true; ok.textContent = `Lançando ${boas.length}…`; }
    const secId = F.secId; let feitas = 0;
    try {
      for (const r of boas) {
        await addDoc(collection(db, 'contas'), {atividade_id: r.local.atividade_id || secId, item_id: r.local.item_id || null, subitem_id: r.local.id, mes_ano: r.mes, tipo: r.tipo, valor: r.valor,
          data_vencimento: r.venc || '', data_pagamento: r.pago ? hojeISO() : '', pago: r.pago, leitura_relogio: '', consumo_kwh: '', observacao: r.obs || '', created_at: serverTimestamp(), updated_at: serverTimestamp()});
        feitas++;
      }
      await loadData(); closeModal();
      W.toast?.(`✓ ${feitas} conta${feitas > 1 ? 's' : ''} lançada${feitas > 1 ? 's' : ''} · ${money(boas.reduce((a, r) => a + r.valor, 0))}`, 'success', 5000);
      W.renderControleContas?.(secId);
    } catch (err) {
      W.toast?.(`${feitas} lançada(s); parou com erro: ${err?.friendly ? err.message : (err?.message || err)}`, 'error', 8000);
      await loadData().catch(() => {}); W.renderControleContas?.(secId);
    } finally { if (F) F.salvando = false; }
  };
})();
