// Controle de Contas › 📊 RELATÓRIO COMPLETO (pedido do Ricardo, 23/12/2026):
//   "relatório completo visual web em PDF de todas as contas pagas e a pagar, tudo organizado por secretaria e por
//    prédios/lugares, separados por ano; por padrão o ano que estamos. Resumo completo na parte superior e depois o
//    relatório detalhado. Organização extrema. Me surpreenda espetacularmente."
//
// Este arquivo tem só os DADOS, a leitura do pedido e o PDF (nada de tela), para que o site (aba 📊 Relatório completo,
// em js/contas-relatorio.js), o Pepe do site (js/ajuda-relatorio.js) e o Pepe do Telegram (completo.ts + site.ts, que
// roda este mesmo código empacotado por tools/bot-pdf-site.mjs) mostrem exatamente o mesmo relatório.
//
// Organização (igual na tela e no PDF), numerada:
//   Resumo: situação numa frase · fichas (total, pago, a pagar, vencido, prédios, lançamentos) · barra do pago
//   1 Por secretaria · 2 Por tipo de conta · 3 Mês a mês · 4 A pagar e vencidas · 5 Os 10 prédios que mais gastaram
//   6 Detalhe: SECRETARIA › PRÉDIO › uma linha por tipo de conta com os 12 meses do ano (cor = situação) e o total.
// Secretaria = "Unidade Vinculada" do cadastro do prédio (ou do registro no controle); sem ela, o nome da categoria.
// Ano = o do mês de referência da conta (mes_ano); sem ele, o ano do vencimento.
(function () {
  const W = typeof window !== 'undefined' ? window : globalThis;
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const nl = s => norm(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const ef = r => { let e = r?.extra_fields; for (let k = 0; k < 2 && typeof e === 'string'; k++) { try { e = JSON.parse(e); } catch (_) { e = {}; } } return e && typeof e === 'object' && !Array.isArray(e) ? e : {}; };
  const cv = (c, k) => (c?.[k] !== undefined && c?.[k] !== null && c?.[k] !== '') ? c[k] : ef(c)[k];
  const isPago = c => { const p = cv(c, 'pago'); return p === true || p === 'true' || p === 1; };
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const money = v => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const num = v => (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pctTxt = p => { p = Number(p) || 0; const r = p >= 100 ? 100 : Math.min(99.9, Math.round(p * 10) / 10); return r.toLocaleString('pt-BR', {maximumFractionDigits: 1}) + '%'; };
  const pad = n => String(n).padStart(2, '0');
  const isoHoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const br = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const plural = (n, um, varios) => `${Number(n).toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
  const MES3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const ORDEM_TIPOS = ['Luz', 'Água', 'Aluguel', 'Internet', 'Telefone', 'Apólice', 'Seguro', 'Multa', 'Outros'];
  const ordTipo = (a, b) => ((ORDEM_TIPOS.indexOf(a) + 1 || 99) - (ORDEM_TIPOS.indexOf(b) + 1 || 99)) || a.localeCompare(b, 'pt-BR');
  const SIT = {'': 'Pagas e a pagar', pago: 'Só as pagas', apagar: 'Só as a pagar (todas as não pagas)', vencida: 'Só as vencidas'};
  const PIOR = {pago: 0, apagar: 1, vencida: 2};
  // seguros e veículos também usam o controle de contas, mas não são prédios
  const ehControle = g => !/seguro|veiculo|frota/.test(nl(g?.name));
  // Ricardo, 23/12/2026: "tem que aparecer tudo no controle de contas, tudo que for de pagar para o setor financeiro".
  // O Controle de contas junta as parcelas dos SEGUROS (grupo próprio, que continua existindo para a frota) e as
  // multas de trânsito (espelhadas pelo banco no grupo "MULTAS DE TRÂNSITO (FROTA)" — supabase/migrations/20261223190000).
  const ehSeguros = g => /^seguros?\b/.test(nl(g?.name));
  const escopo = (secs, gid) => { const g = (secs || []).find(x => x.id === gid); if (!g || !ehControle(g)) return [gid];
    return [gid, ...(secs || []).filter(x => x.id !== gid && ehSeguros(x)).map(x => x.id)]; };
  // nomes dos grupos (para a secretaria dos veículos: "VEÍCULOS DA EDUCAÇÃO" → EDUCAÇÃO)
  const NOMES_GRUPO = new Map();
  const nomeGrupo = id => NOMES_GRUPO.get(id) || (W.S?.secs || []).find(g => g.id === id)?.name || '';
  const secDoVeiculo = (cad, cat) => {
    const m1 = String(cad ? nomeGrupo(cad.atividade_id) : '').toUpperCase().match(/^VE[IÍ]CULOS?\s+D[AOE]S?\s+(.+)$/);
    if (m1) return m1[1];
    const m2 = String(cat?.description || '').toUpperCase().match(/^FROTA\s+(?:D[AOE]S?\s+)?(.+?)\s+-\s+.+$/);
    return m2 ? (m2[1] === 'MUNICÍPIO' || m2[1] === 'MUNICIPIO' ? 'ADMINISTRAÇÃO' : m2[1]) : '';
  };

  const anoMes = c => {
    const m = String(cv(c, 'mes_ano') || '').match(/^(\d{1,2})\/(\d{4})$/);
    if (m && +m[1] >= 1 && +m[1] <= 12) return {ano: m[2], mes: +m[1] - 1};
    const v = String(cv(c, 'data_vencimento') || '').match(/^(\d{4})-(\d{2})/);
    return v ? {ano: v[1], mes: +v[2] - 1} : null;
  };
  const campo = (recs, ...frags) => {
    for (const r of recs) { if (!r) continue; const e = ef(r); for (const f of frags) { const k = Object.keys(e).find(key => norm(key).includes(f) && typeof e[key] !== 'object' && String(e[key] ?? '').trim()); if (k) return String(e[k]).replace(/\s+/g, ' ').trim(); } }
    return '';
  };

  /** Ficha de um prédio/lugar do controle: nome oficial, secretaria e identificação (a mesma em todas as telas e no Pepe). */
  function predioDe(l, cat, items) {
    const cad = W.cadastroLinks?.cad?.(l) || items?.get?.(ef(l).cadastro_id) || null;
    // veículo (seguro/multa): o nome do local já traz modelo e placa; o do cadastro da frota às vezes não tem a placa
    const frota = /^FROTA\b/i.test(String(cat?.description || '')) || /^VE[IÍ]CULOS?\b/i.test(cad ? nomeGrupo(cad.atividade_id) : '');
    const nome = String((frota || W.cadastroLinks?.cad?.(l) ? l.description : cad?.description) || l.description || 'Local').replace(/\s+/g, ' ').trim();
    const sec = (campo([cad, l], 'UNIDADE VINCULADA', 'SECRETARIA') || secDoVeiculo(cad, cat) || cat?.description || 'SEM SECRETARIA').toUpperCase().replace(/\s+/g, ' ').trim();
    return {id: l.id, nome, sec, cat: cat?.description || '', resumo: !cad,
      contrato: campo([cad, l], 'CONTA CONTRATO'), relogio: campo([cad, l], 'RELOGIO'), matricula: campo([cad, l], 'MATRICULA'),
      lugar: campo([cad, l], 'DISTRITO', 'POVOADO', 'LOCALIDADE', 'REGIAO')};
  }
  // ── grupos de unidades (pedido do Ricardo, 23/12/2026): "se eu quiser filtrar somente as USF, mostra todas as USF, cada uma
  //    separadinha com seus tipos de conta". Grupo = primeira palavra do nome repetida em 2+ locais (USF, ESCOLA, POÇO, SÍTIO…);
  //    palavras genéricas (POSTO, CASA, CENTRO…) levam a palavra seguinte junto ("POSTO DE SAÚDE", "CENTRO DE…").
  const LIGA = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'D']);
  const GENERICA = new Set(['POSTO', 'CASA', 'CENTRO', 'GRUPO', 'PREDIO', 'RUA', 'PRACA', 'SALA', 'OUTROS', 'DISTRITO', 'NUCLEO', 'UNIDADE', 'UNIDADES', 'SECRETARIA', 'CONSELHO', 'CENTRAL', 'ARQUIVO', 'DEPOSITO', 'MERCADO', 'FAZENDA']);
  const familiaDe = nome => {
    const pals = String(nome || '').replace(/[-–/(),.]+/g, ' ').split(/\s+/).filter(Boolean);
    if (!pals.length) return null;
    const sig = pals.map((w, i) => ({w, i})).filter(x => !LIGA.has(norm(x.w)));
    if (!sig.length || /^\d/.test(sig[0].w)) return null;
    const ate = GENERICA.has(norm(sig[0].w)) && sig[1] ? sig[1].i : sig[0].i;
    const rot = pals.slice(0, ate + 1).join(' ');
    return {key: norm(rot), rot};
  };
  /** Grupos com 2+ unidades: [{key, rot, ids, nomes}] (ordem alfabética). */
  function familias(lista) {
    const m = new Map();
    for (const p of lista || []) { const f = familiaDe(p.nome); if (!f) continue; const g = m.get(f.key) || m.set(f.key, {key: f.key, rot: f.rot.toUpperCase(), ids: [], nomes: []}).get(f.key); g.ids.push(p.id); g.nomes.push(p.nome); }
    return [...m.values()].filter(g => g.ids.length >= 2).sort((a, b) => a.rot.localeCompare(b.rot, 'pt-BR'));
  }
  const dataRef = (c, am) => String(cv(c, 'data_vencimento') || cv(c, 'data_pagamento') || '').slice(0, 10) || (am ? `${am.ano}-${pad(am.mes + 1)}-01` : '');

  /** Monta o relatório. o = {secs, items, subitems, contas, gids?, ano?, mes?(1-12), de?, ate?('AAAA-MM-DD'), sec?, secBusca?,
   *  local?('' | id do prédio | 'f:GRUPO'), tipo?, sit?, hoje?('AAAA-MM-DD')}. */
  function dados(o = {}) {
    const hoje = String(o.hoje || isoHoje()).slice(0, 10), anoAtual = hoje.slice(0, 4);
    for (const g of [...(o.secs || []), ...(o.gruposCad || [])]) if (g?.id) NOMES_GRUPO.set(g.id, g.name || '');
    const gids = new Set(o.gids || (o.secs || []).filter(g => ehControle(g) || ehSeguros(g)).map(g => g.id));
    const items = new Map((o.items || []).map(i => [i.id, i]));
    const cats = new Map((o.items || []).filter(i => gids.has(i.atividade_id)).map(i => [i.id, i]));
    // ── prédios / lugares (todos, mesmo sem conta) ──
    const predios = new Map();
    for (const l of (o.subitems || [])) {
      const cat = cats.get(l.item_id); if (!cat || l.parent_type === 'subitem') continue;
      predios.set(l.id, predioDe(l, cat, items));
    }
    const grupos = familias([...predios.values()]);
    const secNomes = [...new Set([...predios.values()].map(p => p.sec))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    // secretaria dita pelo nome ("contas da saúde"): a que contém as palavras ditas
    let sec = o.sec && secNomes.includes(String(o.sec).toUpperCase()) ? String(o.sec).toUpperCase() : '';
    let secNaoAchada = '';
    if (!sec && o.secBusca) {
      const t = nl(o.secBusca).split(' ').filter(w => w.length > 2);
      sec = secNomes.find(n => t.length && t.every(w => nl(n).split(' ').some(p => p.startsWith(w)))) || secNomes.find(n => t.some(w => w.length > 3 && nl(n).includes(w))) || '';
      if (!sec) secNaoAchada = String(o.secBusca);
    }
    // não é secretaria? então pode ser um prédio ou um lugar ("contas de Henrique Dias"): fica só com os que têm essas palavras
    let busca = '', doPredio = null;
    const termosB = nl(o.busca || secNaoAchada).split(' ').filter(w => w.length > 2);
    if (termosB.length) {
      const casa = p => { const t = nl([p.nome, p.lugar, p.cat].join(' ')); return termosB.every(w => t.split(' ').some(x => x.startsWith(w))); };
      const ids = new Set([...predios.values()].filter(casa).map(p => p.id));
      if (ids.size) { busca = String(o.busca || secNaoAchada).trim(); doPredio = ids; secNaoAchada = ''; }
    }
    // local escolhido no filtro: um prédio, ou um grupo inteiro ("f:USF" = todas as USF, cada uma separada)
    let local = '', localRot = '', grupo = null;
    const lv = String(o.local || '');
    if (lv.startsWith('f:')) { grupo = grupos.find(g => g.key === norm(lv.slice(2))) || null; if (grupo) { local = 'f:' + grupo.key; localRot = `${grupo.rot} (todas as ${grupo.ids.length} unidades)`; } }
    else if (lv && predios.has(lv)) { local = lv; localRot = predios.get(lv).nome; }
    if (local) { const ids = grupo ? new Set(grupo.ids) : new Set([lv]); doPredio = doPredio ? new Set([...doPredio].filter(x => ids.has(x))) : ids; }
    // ── contas do controle, por ano ──
    const todas = (o.contas || []).filter(c => gids.has(c.atividade_id) && predios.has(String(cv(c, 'subitem_id'))));
    const anos = [...new Set([anoAtual, ...todas.map(c => anoMes(c)?.ano).filter(Boolean)])].sort((a, b) => b.localeCompare(a));
    const de = /^\d{4}-\d{2}-\d{2}$/.test(String(o.de || '')) ? String(o.de) : '', ate = /^\d{4}-\d{2}-\d{2}$/.test(String(o.ate || '')) ? String(o.ate) : '';
    const ano = /^\d{4}$/.test(String(o.ano || '')) ? String(o.ano) : (de || ate).slice(0, 4) || anoAtual;
    const mes = Number(o.mes) >= 1 && Number(o.mes) <= 12 ? Number(o.mes) : 0;
    const doAno = todas.filter(c => { const am = anoMes(c); if (am?.ano !== ano) return false; if (mes && am.mes !== mes - 1) return false;
      if (de || ate) { const r = dataRef(c, am); if ((de && r < de) || (ate && r > ate)) return false; } return true; });
    const tipos = [...new Set(doAno.map(c => String(cv(c, 'tipo') || 'Outros')))].sort(ordTipo);
    const tipo = o.tipo && tipos.some(t => norm(t) === norm(o.tipo)) ? tipos.find(t => norm(t) === norm(o.tipo)) : (o.tipo ? String(o.tipo) : '');
    const sit = SIT[o.sit] ? o.sit : '';
    const situ = c => { if (isPago(c)) return 'pago'; const v = String(cv(c, 'data_vencimento') || '').slice(0, 10); return v && v < hoje ? 'vencida' : 'apagar'; };
    const passaSit = s => !sit || (sit === 'pago' ? s === 'pago' : sit === 'vencida' ? s === 'vencida' : s !== 'pago');
    const linhas = [];
    for (const c of doAno) {
      const p = predios.get(String(cv(c, 'subitem_id')));
      if (sec && p.sec !== sec) continue;
      if (doPredio && !doPredio.has(p.id)) continue;
      const t = String(cv(c, 'tipo') || 'Outros');
      if (tipo && norm(t) !== norm(tipo)) continue;
      const s = situ(c); if (!passaSit(s)) continue;
      const venc = String(cv(c, 'data_vencimento') || '').slice(0, 10);
      linhas.push({c, p, tipo: t, mes: anoMes(c).mes, valor: r2(cv(c, 'valor') ?? c.valor), sit: s, venc, pag: String(cv(c, 'data_pagamento') || '').slice(0, 10)});
    }
    const zero = () => ({qtd: 0, total: 0, pago: 0, apagar: 0, vencido: 0, qPago: 0, qApagar: 0, qVenc: 0});
    const soma = (a, x) => { a.qtd++; a.total = r2(a.total + x.valor); if (x.sit === 'pago') { a.pago = r2(a.pago + x.valor); a.qPago++; } else if (x.sit === 'vencida') { a.vencido = r2(a.vencido + x.valor); a.qVenc++; } else { a.apagar = r2(a.apagar + x.valor); a.qApagar++; } return a; };
    const tot = linhas.reduce(soma, zero());
    // 2 · por tipo
    const porTipoM = new Map();
    for (const x of linhas) { const g = porTipoM.get(x.tipo) || porTipoM.set(x.tipo, {tipo: x.tipo, ...zero(), pr: new Set()}).get(x.tipo); soma(g, x); g.pr.add(x.p.id); }
    const porTipo = [...porTipoM.values()].sort((a, b) => ordTipo(a.tipo, b.tipo)).map(({pr, ...g}) => ({...g, nPredios: pr.size}));
    // 3 · mês a mês
    const porMes = MES3.map((m, i) => ({mes: i, rot: m, nome: MESES[i], ...zero(), tipos: {}}));
    for (const x of linhas) { soma(porMes[x.mes], x); porMes[x.mes].tipos[x.tipo] = r2((porMes[x.mes].tipos[x.tipo] || 0) + x.valor); }
    // 6 · secretaria › prédio › tipo × 12 meses
    const secs = new Map();
    for (const x of linhas) {
      const g = secs.get(x.p.sec) || secs.set(x.p.sec, {nome: x.p.sec, ...zero(), predios: new Map(), meses: MES3.map(() => 0)}).get(x.p.sec);
      soma(g, x); g.meses[x.mes] = r2(g.meses[x.mes] + x.valor);
      const pr = g.predios.get(x.p.id) || g.predios.set(x.p.id, {...x.p, ...zero(), tipos: new Map(), meses: MES3.map(() => 0)}).get(x.p.id);
      soma(pr, x); pr.meses[x.mes] = r2(pr.meses[x.mes] + x.valor);
      const tl = pr.tipos.get(x.tipo) || pr.tipos.set(x.tipo, {tipo: x.tipo, ...zero(), meses: MES3.map(() => null)}).get(x.tipo);
      soma(tl, x);
      const cel = tl.meses[x.mes] || (tl.meses[x.mes] = {v: 0, sit: 'pago', qtd: 0, venc: ''});
      cel.v = r2(cel.v + x.valor); cel.qtd++; if (PIOR[x.sit] > PIOR[cel.sit]) cel.sit = x.sit; if (x.venc && (!cel.venc || x.venc < cel.venc)) cel.venc = x.venc;
    }
    const filtrado = !!(tipo || sit || busca || mes || de || ate);
    const secList = (sec ? [sec] : secNomes).map((nome, i) => {
      const g = secs.get(nome);
      const semConta = [...predios.values()].filter(p => p.sec === nome && !g?.predios.has(p.id) && (!doPredio || doPredio.has(p.id))).map(p => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      if (!g) return semConta.length && !filtrado && !doPredio ? {nome, ...zero(), predios: [], meses: MES3.map(() => 0), semConta, vazio: true} : null;
      const prs = [...g.predios.values()].sort((a, b) => (a.resumo - b.resumo) || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map(p => ({...p, tipos: [...p.tipos.values()].sort((a, b) => ordTipo(a.tipo, b.tipo))}));
      return {...g, predios: prs, semConta, tipos: [...new Set(prs.flatMap(p => p.tipos.map(t => t.tipo)))].sort(ordTipo)};
    }).filter(Boolean).sort((a, b) => !!a.vazio - !!b.vazio).map((g, i) => ({...g, n: i + 1}));
    const comConta = secList.filter(g => g.qtd);
    // 4 · a pagar e vencidas (vencidas primeiro, da mais antiga)
    const diasDe = iso => { const a = new Date(hoje + 'T12:00:00'), b = new Date(iso + 'T12:00:00'); return Math.round((a - b) / 864e5); };
    // agrupadas (pedido do Ricardo, 23/12/2026): secretaria › prédio › tipo de conta › mês — nunca misturar
    const pendentes = linhas.filter(x => x.sit !== 'pago').map(x => ({predio: x.p.nome, predioId: x.p.id, sec: x.p.sec, tipo: x.tipo, mi: x.mes, mes: `${MES3[x.mes]}/${ano}`, venc: x.venc, valor: x.valor, sit: x.sit,
      dias: x.venc ? diasDe(x.venc) : null, obs: String(cv(x.c, 'observacao') || '').trim()}))
      .sort((a, b) => a.sec.localeCompare(b.sec, 'pt-BR') || a.predio.localeCompare(b.predio, 'pt-BR') || String(a.predioId).localeCompare(String(b.predioId)) || ordTipo(a.tipo, b.tipo) || a.mi - b.mi || String(a.venc || '9999').localeCompare(String(b.venc || '9999')));
    // 5 · os 10 prédios que mais gastaram
    // os 10 que mais gastaram, apresentados agrupados por secretaria (dentro dela, do maior para o menor)
    const top = comConta.flatMap(g => g.predios).sort((a, b) => b.total - a.total).slice(0, 10).map((p, i) => ({...p, pos: i + 1, nomesTipos: p.tipos.map(t => t.tipo)}))
      .sort((a, b) => a.sec.localeCompare(b.sec, 'pt-BR') || b.total - a.total);
    // grupo escolhido (ex.: USF): todas as unidades, uma por linha, com os tipos de conta de cada uma (mesmo as sem conta)
    const unidades = grupo ? grupo.ids.map(id => { const p = predios.get(id), g = secs.get(p.sec), pr = g?.predios.get(id);
      return pr ? {...pr, nomesTipos: [...pr.tipos.keys()].sort(ordTipo)} : {...p, ...zero(), nomesTipos: []}; }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) : null;
    const nPredios = comConta.reduce((s, g) => s + g.predios.length, 0), nSem = secList.reduce((s, g) => s + g.semConta.length, 0);
    const mesMaior = porMes.reduce((m, x) => (x.total > (m?.total || 0) ? x : m), null);
    const filtros = [{rot: 'Ano', val: ano}, ...(mes ? [{rot: 'Mês', val: MESES[mes - 1]}] : []), ...(de || ate ? [{rot: 'Período', val: `${de ? br(de) : 'início'} a ${ate ? br(ate) : 'hoje'}`}] : []),
      {rot: 'Secretaria', val: sec || 'Todas'}, {rot: 'Local', val: localRot || 'Todos'}, {rot: 'Tipo de conta', val: tipo || 'Todos'}, {rot: 'Situação', val: SIT[sit]}, ...(busca ? [{rot: 'Prédio ou lugar', val: `“${busca}”`}] : [])];
    return {ano, anos, anoAtual, hoje, mes, de, ate, sec, busca, local, localRot, grupo: grupo ? {key: grupo.key, rot: grupo.rot, n: grupo.ids.length} : null, grupos,
      unidades, secNomes, secNaoAchada, tipo, tipos, sit, filtrado, filtros, tot, porTipo, porMes, secs: secList, pendentes, top, nPredios, nSem, mesMaior, vazio: !tot.qtd};
  }
  const quandoD = d => d.de || d.ate ? `de ${br(d.de) || 'início'} a ${br(d.ate) || br(d.hoje)}` : `em ${d.ano}`;
  const filtrosTxt = d => d.filtros.map(f => `${f.rot}: ${f.val}`).join(' · ') + ` · Posição em ${br(d.hoje)}`;
  /** Situação em uma frase (tela, PDF e Pepe falam igual). */
  function situacao(d) {
    const t = d.tot, onde = d.sec ? ` da ${d.sec}` : '', tp = d.tipo ? ` de ${d.tipo.toLowerCase()}` : '';
    const quando = d.de || d.ate ? `de ${br(d.de) || 'início'} a ${br(d.ate) || br(d.hoje)}` : `em ${d.ano}`;
    if (!t.qtd) return {mood: 'calm', titulo: `Nenhuma conta${tp}${onde} ${quando}`, frase: d.anos.length > 1 ? `Escolha outro ano (${d.anos.filter(a => a !== d.ano).slice(0, 3).join(', ')}) ou tire os filtros.` : 'Assim que as contas forem lançadas, elas aparecem aqui.'};
    const base = `${plural(t.qtd, 'conta', 'contas')}${tp}${onde} ${quando}, em ${plural(d.nPredios, 'prédio ou lugar', 'prédios e lugares')} de ${plural(d.secs.filter(g => g.qtd).length, 'secretaria', 'secretarias')}: ${money(t.total)}.`;
    if (t.qVenc) return {mood: 'alert', titulo: `${plural(t.qVenc, 'conta vencida', 'contas vencidas')} · ${money(t.vencido)} em atraso`, frase: `${base} Pagos ${money(t.pago)} (${pctTxt(t.total ? t.pago / t.total * 100 : 0)}); falta pagar ${money(r2(t.apagar + t.vencido))}.`};
    if (t.qApagar) return {mood: 'focus', titulo: `Faltam ${plural(t.qApagar, 'conta', 'contas')} para fechar 100% · ${money(t.apagar)}`, frase: `${base} Pagos ${money(t.pago)} (${pctTxt(t.total ? t.pago / t.total * 100 : 0)}). Nenhuma conta em atraso.`};
    return {mood: 'done', titulo: `Tudo pago ${quando} ✨`.replace(' ✨', d.sit === 'pago' ? '' : ' ✨'), frase: base};
  }
  /** Resumo curto (Pepe). */
  function frase(d) { const s = situacao(d); return `${s.titulo.replace(' ✨', '')}. ${s.frase}`; }

  // ── leitura do pedido: "relatório completo das contas", "relatório geral das contas pagas e a pagar de 2025 da saúde em pdf" ──
  const RE_REL = / (relatorios?|resumos?|balancos?|panoramas?|visao|levantamentos?|pdfs?) (completos?|gerais?|geral|anual|anuais|total|totais|consolidados?|detalhados?|organizados?|de tudo|completao)( |$)/;
  const RE_TUDO = / (todas as contas|contas pagas e (a pagar|nao pagas|pendentes)|pagas e a pagar|pagas e nao pagas|tudo d[aeo]s? contas|contas d[eo] ano( inteiro)?|contas do ano todo|gastos? d[eo] ano) /;
  const RE_CONTA = / (contas?|faturas?|gastos?|despesas?|luz|agua|energia|aluguel|alugueis|internet|telefone) /;
  const NAO = / (fichas?|relogios?|hidrometros?|cadastro dos locais|seguros?|apolices?|multas?|como (fa[cz]\w*|ger\w*|tir\w*|ve[rj]\w*|ach\w*|abr\w*|imprim\w*|baix\w*)|onde fica|onde (vejo|acho)) /;
  const TIPO_RE = [['Luz', / (luz|energia|celpe|neoenergia) /], ['Água', / (agua|compesa|sisar|aqua) /], ['Aluguel', / (aluguel|alugueis|aluguer) /], ['Internet', / internet /], ['Telefone', / (telefone|telefonia) /]];
  const FORA = new Set(('relatorio relatorios completo completos geral gerais anual total totais consolidado detalhado organizado resumo balanco panorama visao levantamento pdf pdfs contas conta faturas fatura gastos gasto despesas ' +
    'todas todos tudo pagas paga pagos a pagar nao pendentes vencidas vencida em aberto por secretaria secretarias predio predios lugar lugares local locais ano anos do da de das dos e o os as no na nos nas com em para pra me manda mande ' +
    'passa passe gera gere quero queria preciso envia envie mostra mostre faz faca ver favor pepe luz agua energia aluguel alugueis internet telefone celpe compesa neoenergia sisar deste desse este esse passado inteiro todo ' +
    'separado separados organizada organizadas cada mes meses janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro ' +
    'dia dias ate entre desde partir periodo intervalo diga dize fala informe municipal').split(' '));
  const MES_NOMES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // "contas de março", "do mês de maio" (mas não "USF 13 de maio": número antes é nome do lugar)
  const RE_MES = new RegExp(`(?<!\\d )(?:do mes de |no mes de |mes de |em |de |do |no )(${MES_NOMES.join('|')})( |$)`);
  // ── período dito por extenso (Ricardo, 23/12/2026: "relatório dos dias 22 de agosto a 14 de outubro de 2026 dos gastos de luz") ──
  const ultimoDia = (a, m) => new Date(Date.UTC(+a, m, 0)).getUTCDate();
  const iso = (a, m, d) => `${a}-${pad(m)}-${pad(Math.min(d, ultimoDia(a, m)))}`;
  const M_ = `(${MES_NOMES.join('|')})`, A_ = '(?: (?:de )?(20\\d\\d))?';
  const RE_INTERVALO = [
    // "22 de agosto a 14 de outubro de 2026", "de 22 de agosto de 2026 até 14 de outubro"
    [new RegExp(` (\\d{1,2}) (?:de )?${M_}${A_} (?:a|ate|e|ao) (?:o )?(?:dia )?(\\d{1,2}) (?:de )?${M_}${A_} `), x => ({d1: +x[1], m1: MES_NOMES.indexOf(x[2]) + 1, a1: x[3], d2: +x[4], m2: MES_NOMES.indexOf(x[5]) + 1, a2: x[6]})],
    // "22/08/2026 a 14/10/2026", "22/08 até 14/10"
    [/ (\d{1,2}) (\d{1,2})(?: (20\d\d))? (?:a|ate|e|ao) (?:o )?(?:dia )?(\d{1,2}) (\d{1,2})(?: (20\d\d))? /, x => ({d1: +x[1], m1: +x[2], a1: x[3], d2: +x[4], m2: +x[5], a2: x[6]})],
    // "1 a 15 de agosto"
    [new RegExp(` (\\d{1,2}) (?:a|ate|e|ao) (\\d{1,2}) (?:de )?${M_}${A_} `), x => ({d1: +x[1], m1: MES_NOMES.indexOf(x[3]) + 1, a1: x[4], d2: +x[2], m2: MES_NOMES.indexOf(x[3]) + 1, a2: x[4]})],
    // "de agosto a outubro de 2026" (meses inteiros)
    [new RegExp(` (?:de |entre )?${M_}${A_} (?:a|ate|e|ao) ${M_}${A_} `), x => ({d1: 1, m1: MES_NOMES.indexOf(x[1]) + 1, a1: x[2], d2: 31, m2: MES_NOMES.indexOf(x[3]) + 1, a2: x[4]})],
  ];
  function lerIntervalo(n, agora) {
    const ano0 = String(agora).slice(0, 4);
    for (const [re, f] of RE_INTERVALO) {
      const x = n.match(re); if (!x) continue;
      const r = f(x); if (!(r.m1 >= 1 && r.m1 <= 12 && r.m2 >= 1 && r.m2 <= 12 && r.d1 >= 1 && r.d1 <= 31 && r.d2 >= 1 && r.d2 <= 31)) continue;
      const a2 = r.a2 || r.a1 || (n.match(/ (20\d\d) /) || [])[1] || ano0, a1 = r.a1 || (r.m1 > r.m2 ? String(+a2 - 1) : a2);
      const de = iso(a1, r.m1, r.d1), ate = iso(a2, r.m2, r.d2);
      return de <= ate ? {de, ate} : {de: ate, ate: de};
    }
    return null;
  }
  function lerPedido(texto, agora = isoHoje()) {
    const n = ' ' + nl(texto) + ' ';
    if (NAO.test(n) || !RE_CONTA.test(n)) return null;
    const per = lerIntervalo(n, agora);
    const forte = RE_REL.test(n) || / (por|de cada) (secretarias?|predios?|lugar(es)?) /.test(n) || (!!per && / (relatorios?|pdfs?|resumos?|levantamentos?|gastos?|contas|despesas?) /.test(n));
    if (!forte && !RE_TUDO.test(n)) return null;
    const ano0 = Number(String(agora).slice(0, 4));
    const m = n.match(/ (20\d\d) /), ano = m ? m[1] : / ano passado /.test(n) ? String(ano0 - 1) : '';
    const tipo = (TIPO_RE.find(([, re]) => re.test(n)) || [''])[0];
    const ambos = RE_TUDO.test(n) || / pagas e /.test(n);
    const sit = ambos ? '' : / vencid[ao]s? | atrasad[ao]s? /.test(n) ? 'vencida' : / (a pagar|nao pagas?|pendentes?|em aberto) /.test(n) ? 'apagar' : / (so|somente|apenas) (as )?pagas? | pagas /.test(n) ? 'pago' : '';
    const pdf = / (pdf|imprimir|impressao|arquivo|baixar) /.test(n);
    // o que sobra pode ser a secretaria ("da saúde", "da educação")
    const resto = nl(texto).split(' ').filter(w => w.length > 2 && !FORA.has(w) && !/^20\d\d$/.test(w));
    // "contas pagas e a pagar de Henrique Dias" (sem "completo/geral") é o relatório de contas daquele lugar, não o completo
    if (!forte && resto.length) return null;
    const mm = per ? null : n.match(RE_MES), mes = mm ? MES_NOMES.indexOf(mm[1]) + 1 : 0;
    const resto2 = mm || per ? resto : resto.filter(w => !MES_NOMES.includes(w)).concat(nl(texto).split(' ').filter(w => MES_NOMES.includes(w) && !resto.includes(w)));
    return {ano: per ? per.ate.slice(0, 4) : ano, tipo, sit, pdf, ...(mes ? {mes} : {}), ...(per || {}), secBusca: (mm || per ? resto : resto2).join(' ').trim()};
  }


  // ── pergunta livre de valor (Ricardo, 23/12/2026): "qual o valor do aluguel da casa da juventude?" → o último lançado, com o mês;
  //    "qual o valor da luz do mês de agosto de 2026 do conselho tutelar de sertânia?" → o daquele mês. Site e Telegram usam o mesmo.
  const TIPO_Q = [...TIPO_RE, ['Seguro', / (seguros?|apolices?) /], ['Multa', / multas? /]];
  const RE_PERG = / (qual|quais|quanto|quanta|quantos|valor|valores|custou|custa|ficou|pagamos|paguei|pagou) /;
  const FORA_Q = new Set([...FORA, ...('qual quais quanto quanta quantos valor valores foi deu custou custa ficou pagamos paguei pagou ultimo ultima ultimos ultimas ' +
    'lancado lancada lancados lancadas referente sabe saber dizer seria esta estao era tem teve veio mais recente atual conta contas fatura faturas seguro seguros ' +
    'apolice apolices multa multas me nos voce agora hoje').split(' ')].filter(w => w !== 'dia' && w !== 'dias'));
  const ICO_T = {Luz: '💡', 'Água': '💧', Aluguel: '🏠', Internet: '🌐', Telefone: '📞', 'Apólice': '📜', Seguro: '🛡️', Multa: '🚨', Outros: '🧾'};
  const mesRot = am => `${MESES[am.mes].toLowerCase()}/${am.ano}`;
  function lerPergunta(texto, agora = isoHoje()) {
    const n = ' ' + nl(texto) + ' ';
    if (n.length > 240 || !RE_PERG.test(n) || / (relatorios?|pdfs?|planilhas?|imprimir|como|onde|quantas contas) /.test(n)) return null;
    const tipo = (TIPO_Q.find(([, re]) => re.test(n)) || [''])[0];
    if (!tipo && !/ (contas?|faturas?) /.test(n)) return null;
    const mm = n.match(RE_MES), anoM = n.match(/ (20\d\d) /);
    let mes = mm ? MES_NOMES.indexOf(mm[1]) + 1 : 0, numMes = '';
    if (!mes) { const x = n.match(/ (\d{1,2}) (20\d\d) /); if (x && +x[1] >= 1 && +x[1] <= 12) { mes = +x[1]; numMes = x[1]; } }
    const termos = nl(texto).split(' ').filter((w, i, a) => w && !FORA_Q.has(w) && !/^20\d\d$/.test(w) && w !== numMes && (w.length > 2 || /^\d+$/.test(w))
      && !(mm && w === mm[1]) && !TIPO_Q.some(([, re]) => re.test(` ${w} `)));
    if (!termos.length || termos.length > 8) return null;
    return {tipo, ...(mes ? {mes} : {}), ...(anoM ? {ano: anoM[1]} : {}), termos};
  }
  const raizQ = w => w.length > 4 ? w.replace(/(oes|ao)$/, 'a').replace(/s$/, '') : w;
  const pertoQ = (a, b) => { if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[b.length] <= 1; };
  const casaPalavra = (t, ws) => ws.some(w => w === t || raizQ(w) === raizQ(t) || (t.length >= 4 && w.startsWith(t)) || pertoQ(t, w));
  /** Responde a pergunta com os dados (o = os mesmos de dados()). null = não achei o lugar: o pedido segue para os outros caminhos. */
  function responder(o, q) {
    if (!q) return null;
    const hoje = String(o.hoje || isoHoje()).slice(0, 10);
    for (const g of [...(o.secs || []), ...(o.gruposCad || [])]) if (g?.id) NOMES_GRUPO.set(g.id, g.name || '');
    const gids = new Set(o.gids || (o.secs || []).filter(g => ehControle(g) || ehSeguros(g)).map(g => g.id));
    const items = new Map((o.items || []).map(i => [i.id, i])), cats = new Map((o.items || []).filter(i => gids.has(i.atividade_id)).map(i => [i.id, i]));
    const predios = [];
    for (const l of (o.subitems || [])) { const cat = cats.get(l.item_id); if (cat && l.parent_type !== 'subitem') predios.push(predioDe(l, cat, items)); }
    const ws = p => nl([p.nome, p.lugar].join(' ')).split(' ').filter(w => w.length > 1 && !LIGA.has(w.toUpperCase()));
    const pontos = p => { const w = ws(p); return q.termos.filter(t => casaPalavra(t, w)).length; };
    // o nome da secretaria dito sozinho ("da saúde", "da secretaria de educação") é a secretaria inteira, não um prédio com esse nome
    const secIgual = [...new Set(predios.map(p => p.sec))].find(s => { const sw = nl(s).split(' ').filter(w => !LIGA.has(w.toUpperCase())); return sw.length === q.termos.length && q.termos.every(t => casaPalavra(t, sw)); });
    let achados = secIgual ? [] : predios.map(p => ({p, n: pontos(p)})).filter(x => x.n === q.termos.length).map(x => x.p);
    if (!achados.length && q.termos.length >= 3) { const max = Math.max(0, ...predios.map(pontos)); if (max >= q.termos.length - 1) achados = predios.filter(p => pontos(p) === max); }
    // nenhum prédio: pode ser a secretaria inteira ("qual o valor da luz da saúde em agosto?")
    let secSo = '';
    if (!achados.length) {
      const secs = [...new Set(predios.map(p => p.sec))];
      secSo = secIgual || secs.find(s => q.termos.every(t => casaPalavra(t, nl(s).split(' ')))) || '';
      if (!secSo) return null;
      achados = predios.filter(p => p.sec === secSo);
    }
    const ids = new Set(achados.map(p => p.id));
    const contas = (o.contas || []).filter(c => gids.has(c.atividade_id) && ids.has(String(cv(c, 'subitem_id'))))
      .map(c => ({c, am: anoMes(c), tipo: String(cv(c, 'tipo') || 'Outros'), valor: r2(cv(c, 'valor') ?? c.valor), id: String(cv(c, 'subitem_id'))})).filter(x => x.am);
    const k = am => am.ano * 100 + am.mes;
    const sitTxt = x => { if (isPago(x.c)) { const pg = String(cv(x.c, 'data_pagamento') || '').slice(0, 10); return pg ? `paga em ${br(pg)}` : 'paga'; }
      const v = String(cv(x.c, 'data_vencimento') || '').slice(0, 10); return v ? (v < hoje ? `vencida em ${br(v)}, ainda não paga` : `a pagar, vence em ${br(v)}`) : 'a pagar'; };
    const doTipo = q.tipo ? contas.filter(x => norm(x.tipo) === norm(q.tipo)) : contas;
    const pedidoAm = q.mes ? (() => { const anos = [...new Set(doTipo.filter(x => x.am.mes === q.mes - 1).map(x => +x.am.ano))].sort((a, b) => b - a);
      return {ano: q.ano || String(anos.find(a => a <= +hoje.slice(0, 4)) || anos[0] || hoje.slice(0, 4)), mes: q.mes - 1}; })() : null;
    const bloco = (lista, rot) => { // uma resposta por prédio e tipo
      const out = [];
      const porPT = new Map(); for (const x of lista) { const kk = x.id + '|' + x.tipo; (porPT.get(kk) || porPT.set(kk, []).get(kk)).push(x); }
      for (const [kk, xs] of porPT) {
        const p = achados.find(a => a.id === kk.split('|')[0]), tipo = xs[0].tipo;
        let alvo = pedidoAm ? xs.filter(x => x.am.ano === String(pedidoAm.ano) && x.am.mes === pedidoAm.mes) : [];
        let am = pedidoAm, semMes = false;
        if (!pedidoAm) { const cand = q.ano ? xs.filter(x => x.am.ano === String(q.ano)) : xs; const top = Math.max(...cand.map(x => k(x.am))); alvo = cand.filter(x => k(x.am) === top); am = alvo[0]?.am; }
        else if (!alvo.length) { semMes = true; const ant = xs.filter(x => k(x.am) <= +pedidoAm.ano * 100 + pedidoAm.mes); const top = Math.max(...(ant.length ? ant : xs).map(x => k(x.am))); alvo = xs.filter(x => k(x.am) === top); am = alvo[0]?.am; }
        if (!alvo.length) continue;
        out.push({predio: p.nome, sec: p.sec, tipo, mes: mesRot(am), pedido: pedidoAm ? mesRot({ano: String(pedidoAm.ano), mes: pedidoAm.mes}) : '', semMes, ultimo: !pedidoAm,
          valor: r2(alvo.reduce((s, x) => s + x.valor, 0)), contas: alvo.map(x => ({valor: x.valor, sit: sitTxt(x), pago: isPago(x.c)}))});
      }
      return out.sort((a, b) => a.sec.localeCompare(b.sec, 'pt-BR') || a.predio.localeCompare(b.predio, 'pt-BR') || ordTipo(a.tipo, b.tipo));
    };
    const tiposLanc = [...new Set(contas.map(x => x.tipo))].sort(ordTipo);
    if (secSo) { // total da secretaria no mês pedido (ou no último mês com conta)
      if (!doTipo.length) return {ok: true, sec: secSo, itens: [], texto: `Não achei conta${q.tipo ? ' de ' + q.tipo.toLowerCase() : ''} lançada na ${secSo}.`};
      const top = pedidoAm ? +pedidoAm.ano * 100 + pedidoAm.mes : Math.max(...doTipo.map(x => k(x.am)));
      const xs = doTipo.filter(x => k(x.am) === top), am = {ano: String(Math.floor(top / 100)), mes: top % 100};
      const tot = r2(xs.reduce((s, x) => s + x.valor, 0)), pagas = xs.filter(x => isPago(x.c)).length, nL = new Set(xs.map(x => x.id)).size;
      const ic = q.tipo ? ICO_T[q.tipo] || '🧾' : '🧾';
      const texto = xs.length ? `${ic} ${q.tipo || 'Contas'} da ${secSo} em ${mesRot(am)}: ${money(tot)} em ${plural(xs.length, 'conta', 'contas')} de ${plural(nL, 'local', 'locais')} (${plural(pagas, 'paga', 'pagas')}${xs.length - pagas ? `, ${xs.length - pagas} a pagar` : ''}).`
        : `Não achei conta${q.tipo ? ' de ' + q.tipo.toLowerCase() : ''} da ${secSo} em ${mesRot(am)}.`;
      return {ok: true, sec: secSo, itens: [], total: tot, texto};
    }
    if (achados.length > 6) return {ok: false, muitos: achados.slice(0, 8).map(p => p.nome), texto: `Achei ${achados.length} lugares com “${q.termos.join(' ')}”. Diga o nome mais completo, por exemplo: ${achados.slice(0, 3).map(p => p.nome).join(', ')}.`};
    const itens = bloco(doTipo);
    if (!itens.length) {
      const nome = achados.map(p => p.nome).join(', ');
      return {ok: true, itens: [], texto: q.tipo ? `${nome}: não achei conta de ${q.tipo.toLowerCase()} lançada.${tiposLanc.length ? ` Tem lançadas: ${tiposLanc.join(', ')}.` : ''}` : `${nome}: nenhuma conta lançada ainda.`};
    }
    const linha = it => {
      const ic = ICO_T[it.tipo] || '🧾', quem = `${it.predio} (${it.sec})`;
      const val = it.contas.length > 1 ? `${money(it.valor)} em ${it.contas.length} contas (${it.contas.map(c => `${money(c.valor)}, ${c.sit}`).join('; ')})` : `${money(it.valor)}, ${it.contas[0].sit}`;
      if (it.semMes) return `${ic} ${it.tipo} de ${quem}: não achei a de ${it.pedido}; a mais recente antes disso é de ${it.mes}: ${val}.`;
      if (it.ultimo) return `${ic} ${it.tipo} de ${quem}: a última lançada é de ${it.mes}: ${val}.`;
      return `${ic} ${it.tipo} de ${quem} em ${it.mes}: ${val}.`;
    };
    return {ok: true, itens, texto: itens.map(linha).join('\n')};
  }

  // ════════════════════════════════════════════ PDF ════════════════════════════════════════════
  const C = {ink: [11, 37, 64], text: [33, 52, 63], muted: [71, 85, 105], faint: [148, 163, 184], line: [218, 228, 224], green: [4, 120, 87], amber: [146, 64, 14], red: [159, 18, 57],
    teal: [14, 116, 144], band: [12, 61, 49], head: [16, 94, 74], soft: [246, 250, 248]};
  const COR_SIT = {pago: {txt: [30, 58, 48], fill: null}, apagar: {txt: [146, 64, 14], fill: [255, 247, 230]}, vencida: {txt: [159, 18, 57], fill: [255, 236, 240]}};
  const COR_TIPO = {Luz: [234, 179, 8], 'Água': [14, 165, 233], Aluguel: [139, 92, 246], Internet: [16, 185, 129], Telefone: [20, 184, 166], 'Apólice': [100, 116, 139], Seguro: [100, 116, 139], Multa: [185, 28, 28], Outros: [148, 163, 184]};
  const corTipo = t => COR_TIPO[t] || [100, 116, 139];
  const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  const nomeArquivo = d => `RELATORIO-COMPLETO-DE-CONTAS-${d.de || d.ate ? `${(d.de || d.ano + '-01-01').split('-').reverse().join('-')}-A-${(d.ate || d.hoje).split('-').reverse().join('-')}` : d.ano}${d.mes ? '-' + pad(d.mes) : ''}${d.sec ? '-' + slug(d.sec) : ''}${d.local ? '-' + slug(d.grupo ? d.grupo.rot : d.localRot) : ''}${d.tipo ? '-' + slug(d.tipo) : ''}${d.sit ? '-' + slug({pago: 'pagas', apagar: 'a pagar', vencida: 'vencidas'}[d.sit]) : ''}.pdf`;

  async function pdf(d, opts = {}) {
    const JS = W.jspdf?.jsPDF, P = W.ccnPdf;
    if (!JS || !P) throw new Error('jsPDF não carregado');
    const doc = new JS({orientation: 'landscape', unit: 'mm', format: 'a4'}); (W.safePdf || (x => x))(doc);
    const Wd = 297, H = 210, mx = 10, w = Wd - mx * 2, fim = H - 13;
    let logo = opts.logo || null; if (!logo) { try { logo = await W.loadB64?.('img/logo_sertania.png', 'png', 120); } catch (_) { /* sem logo */ } }
    const titulo = `RELATÓRIO COMPLETO DE CONTAS · ${d.de || d.ate ? `DE ${br(d.de) || 'INÍCIO'} A ${br(d.ate) || br(d.hoje)}` : 'ANO ' + d.ano}${d.mes ? ' · ' + MESES[d.mes - 1].toUpperCase() : ''}${d.sec ? ' · ' + d.sec : ''}${d.localRot ? ' · ' + d.localRot.toUpperCase() : ''}`;
    const comCab = new Set(), pagina = () => doc.internal.getCurrentPageInfo().pageNumber;
    const header = () => { comCab.add(pagina()); return P.header(doc, {W: Wd, title: titulo, sub: 'Filtros aplicados: ' + filtrosTxt(d), logo, tipo: 'RELATÓRIO DE CONTAS'}); };
    const cabSeFaltar = () => { if (!comCab.has(pagina())) header(); };
    let y = header();
    const novaPagina = () => { doc.addPage(); y = header() + 1; };
    const garante = h => { if (y + h > fim) novaPagina(); };
    const secao = (n, txt, sub, x = mx, ww = w) => {
      garante(14);
      doc.setFillColor(...C.head); doc.roundedRect(x, y, 7, 6, 1.4, 1.4, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(String(n), x + 3.5, y + 4.3, {align: 'center'});
      doc.setTextColor(...C.ink); doc.setFontSize(10.5); doc.text(txt, x + 9.5, y + 4.4);
      const tw = doc.getTextWidth(txt);
      if (sub) { doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted); P.fitText(doc, sub, x + 12 + tw, y + 4.4, ww - tw - 14, 7.4, 5.5); }
      doc.setDrawColor(...C.line); doc.setLineWidth(.3); doc.line(x, y + 7.6, x + ww, y + 7.6);
      y += 10;
    };
    const tabela = (cfg, ehGrupo) => {
      autoTableSemOrfao(doc, {startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, ...P.table, ...cfg,
        styles: {...P.table.styles, ...(cfg.styles || {})}, headStyles: {...P.table.headStyles, ...(cfg.headStyles || {})},
        didDrawPage: () => cabSeFaltar()}, ehGrupo);
      y = doc.lastAutoTable.finalY + 5;
    };
    // agrupamento secretaria › local (com totais) e estilo das faixas de grupo nas tabelas
    const agrupaSL = (xs, kS, kL) => { const out = []; for (const x of xs) { let gs = out[out.length - 1]; if (!gs || gs.k !== kS(x)) out.push(gs = {k: kS(x), itens: [], total: 0, locais: []}); gs.itens.push(x); gs.total = r2(gs.total + (x.valor ?? x.total ?? 0));
      let gl = gs.locais[gs.locais.length - 1]; if (!gl || gl.k !== kL(x)) gs.locais.push(gl = {k: kL(x), itens: [], total: 0}); gl.itens.push(x); gl.total = r2(gl.total + (x.valor ?? x.total ?? 0)); } return out; };
    const estiloGrupo = (c, m) => {
      if (m.t === 'sec') { c.cell.styles.fillColor = C.band; c.cell.styles.textColor = [255, 255, 255]; c.cell.styles.fontStyle = 'bold'; c.cell.styles.fontSize = 8.2; c.cell.styles.halign = c.column.index === 0 ? 'left' : 'right'; }
      if (m.t === 'loc') { c.cell.styles.fillColor = [226, 242, 235]; c.cell.styles.textColor = C.ink; c.cell.styles.fontStyle = 'bold'; c.cell.styles.halign = c.column.index === 0 ? 'left' : 'right'; if (c.column.index === 0) c.cell.styles.cellPadding = {top: 1.4, bottom: 1.4, left: 6, right: 1.4}; }
    };
    const barra = (x, yy, ww, hh, pct, cor) => { doc.setFillColor(232, 238, 235); doc.roundedRect(x, yy, ww, hh, hh / 2, hh / 2, 'F'); const p = Math.max(0, Math.min(1, pct)); if (p > 0) { doc.setFillColor(...cor); doc.roundedRect(x, yy, Math.max(hh, ww * p), hh, hh / 2, hh / 2, 'F'); } };
    const t = d.tot, pctPago = t.total ? t.pago / t.total * 100 : 0, s = situacao(d);

    // ── RESUMO ──
    y = P.situation(doc, {x: mx, y, w, mood: s.mood, titulo: s.titulo.replace(' ✨', ''), frase: s.frase});
    y = P.progress(doc, {x: mx, y, w, pct: pctPago}) + 1;
    if (d.vazio) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...C.muted);
      doc.text(`Nenhuma conta encontrada ${quandoD(d)} com esses filtros.`, mx, y + 6);
      P.footer(doc, {W: Wd, H}); doc.save(nomeArquivo(d)); return;
    }

    // resumo por TIPO DE CONTA (pedido do Ricardo: nada de fichas soltas; tudo com o tipo da conta)
    secao('R', 'Resumo por tipo de conta', `ano ${d.ano}${d.sec ? ' · ' + d.sec : ''}${d.localRot ? ' · ' + d.localRot : ''} · ${plural(d.nPredios, 'prédio ou lugar', 'prédios e lugares')}`);
    tabela({head: [['Tipo de conta', 'Prédios', 'Contas', 'Total', 'Pago', 'A pagar (no prazo)', 'Vencido', '% pago']],
      body: [...d.porTipo.map(x => [x.tipo, String(x.nPredios), String(x.qtd), money(x.total), money(x.pago), x.apagar ? money(x.apagar) : '-', x.vencido ? money(x.vencido) : '-', pctTxt(x.total ? x.pago / x.total * 100 : 0)]),
        ['TOTAL', String(d.nPredios), String(t.qtd), money(t.total), money(t.pago), t.apagar ? money(t.apagar) : '-', t.vencido ? money(t.vencido) : '-', pctTxt(pctPago)]],
      columnStyles: {0: {cellWidth: 'auto', fontStyle: 'bold'}, 1: {cellWidth: 20, halign: 'center'}, 2: {cellWidth: 20, halign: 'center'}, 3: {cellWidth: 34, halign: 'right', fontStyle: 'bold'}, 4: {cellWidth: 34, halign: 'right'},
        5: {cellWidth: 34, halign: 'right'}, 6: {cellWidth: 30, halign: 'right'}, 7: {cellWidth: 18, halign: 'center'}},
      didParseCell: c => {
        if (c.section !== 'body') return;
        if (c.row.index === d.porTipo.length) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.textColor = C.ink; }
        if (c.column.index === 5 && c.cell.raw !== '-') { c.cell.styles.textColor = C.amber; c.cell.styles.fontStyle = 'bold'; }
        if (c.column.index === 6 && c.cell.raw !== '-') { c.cell.styles.textColor = C.red; c.cell.styles.fontStyle = 'bold'; }
        if ((c.column.index === 5 || c.column.index === 6) && c.cell.raw === '-') c.cell.styles.textColor = C.faint;
        if (c.column.index === 0 && c.row.index < d.porTipo.length) c.cell.styles.cellPadding = {top: c.cell.styles.cellPadding?.top ?? 1.4, bottom: c.cell.styles.cellPadding?.bottom ?? 1.4, left: 6, right: 1.4};
      },
      didDrawCell: c => { if (c.section === 'body' && c.column.index === 0 && c.row.index < d.porTipo.length) { doc.setFillColor(...corTipo(d.porTipo[c.row.index].tipo)); doc.circle(c.cell.x + 2.8, c.cell.y + c.cell.height / 2, 1.2, 'F'); } }});

    // ── 1 · POR SECRETARIA ──
    const comConta = d.secs.filter(g => g.qtd), maxSec = Math.max(...comConta.map(g => g.total), 1);
    secao(1, 'Por secretaria', `${plural(comConta.length, 'secretaria', 'secretarias')} · a barra mostra o peso de cada uma no total do ano`);
    tabela({head: [['Nº', 'Secretaria', 'Tipos de conta', 'Prédios', 'Contas', 'Total', 'Pago', 'A pagar', 'Vencido', '% pago', 'Peso no total']],
      body: [...comConta.map(g => [String(g.n), g.nome, g.tipos.join(', '), String(g.predios.length), String(g.qtd), money(g.total), money(g.pago), g.apagar ? money(g.apagar) : '-', g.vencido ? money(g.vencido) : '-', pctTxt(g.total ? g.pago / g.total * 100 : 0), '']),
        [{content: 'TOTAL', colSpan: 2}, `${d.porTipo.length} tipo(s)`, String(d.nPredios), String(t.qtd), money(t.total), money(t.pago), t.apagar ? money(t.apagar) : '-', t.vencido ? money(t.vencido) : '-', pctTxt(pctPago), '']],
      columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 50, fontStyle: 'bold'}, 2: {cellWidth: 34, fontSize: 7}, 3: {cellWidth: 14, halign: 'center'}, 4: {cellWidth: 14, halign: 'center'}, 5: {cellWidth: 27, halign: 'right', fontStyle: 'bold'},
        6: {cellWidth: 26, halign: 'right'}, 7: {cellWidth: 24, halign: 'right'}, 8: {cellWidth: 24, halign: 'right'}, 9: {cellWidth: 14, halign: 'center'}, 10: {cellWidth: 'auto'}},
      didParseCell: c => {
        if (c.section !== 'body') return;
        const last = c.row.index === comConta.length;
        if (last) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.textColor = C.ink; }
        if (c.column.index === 7 && c.cell.raw !== '-') { c.cell.styles.textColor = C.amber; c.cell.styles.fontStyle = 'bold'; }
        if (c.column.index === 8 && c.cell.raw !== '-') { c.cell.styles.textColor = C.red; c.cell.styles.fontStyle = 'bold'; }
        if ((c.column.index === 7 || c.column.index === 8) && c.cell.raw === '-') c.cell.styles.textColor = C.faint;
      },
      didDrawCell: c => {
        if (c.section !== 'body' || c.column.index !== 10) return;
        const g = comConta[c.row.index], val = g ? g.total : t.total, cx = c.cell.x + 1.5, cw = c.cell.width - 16, cy = c.cell.y + c.cell.height / 2 - 1.1;
        barra(cx, cy, cw, 2.2, val / (g ? maxSec : val || 1), g ? C.teal : C.green);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...C.muted); doc.text(pctTxt(t.total ? val / t.total * 100 : 0), c.cell.x + c.cell.width - 1.5, cy + 1.9, {align: 'right'});
      }});

    // ── 2 · MÊS A MÊS: colunas empilhadas (pago verde, a pagar âmbar, vencido vermelho) com o valor em cima ──
    garante(62);
    {
      const xMes = mx, wMes = w;
      secao(2, 'Mês a mês', `ano ${d.ano} · verde = pago · âmbar = a pagar · vermelho = vencido`, xMes, wMes); y -= 10;
      const gy = y + 12, gh = 38, base = gy + gh, colW = wMes / 12, maxM = Math.max(...d.porMes.map(m => m.total), 1);
      doc.setDrawColor(236, 241, 239); doc.setLineWidth(.15); for (let k = 0; k <= 4; k++) doc.line(xMes, base - gh * k / 4, xMes + wMes, base - gh * k / 4);
      d.porMes.forEach((m, i) => {
        const bx = xMes + i * colW + colW * .25, bw = colW * .5; let top = base;
        for (const [v, cor] of [[m.pago, [16, 185, 129]], [m.apagar, [245, 158, 11]], [m.vencido, [225, 29, 72]]]) { if (!v) continue; const h = gh * v / maxM; doc.setFillColor(...cor); doc.rect(bx, top - h, bw, h, 'F'); top -= h; }
        if (m.total) { doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...C.ink); doc.text(money(m.total).replace('R$ ', ''), bx + bw / 2, top - 1.2, {align: 'center'}); }
        doc.setFont('helvetica', m.total ? 'bold' : 'normal'); doc.setFontSize(7); doc.setTextColor(...(m.total ? C.text : C.faint)); doc.text(`${m.rot}/${d.ano}`, bx + bw / 2, base + 3.8, {align: 'center'});
      });
      y = base + 8;
    }

    // ── 4 · A PAGAR E VENCIDAS ──
    const pend = d.pendentes;
    secao(3, 'A pagar e vencidas', pend.length ? `${plural(pend.length, 'conta', 'contas')} · ${money(pend.reduce((a, x) => a + x.valor, 0))} · por secretaria › prédio › tipo de conta › mês` : 'nenhuma conta em aberto');
    if (!pend.length) {
      doc.setFillColor(236, 253, 245); doc.roundedRect(mx, y - 1, w, 8, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...C.green); doc.text(d.sit === 'pago' ? 'Este relatório mostra só as contas pagas.' : `Tudo pago: nenhuma conta a pagar ${quandoD(d)}.`, mx + 3, y + 4);
      y += 11;
    } else {
      // SECRETARIA (faixa escura com o total) › LOCAL (faixa clara com o total) › contas por tipo e mês
      const body = [], meta = [], grp = agrupaSL(pend, x => x.sec, x => x.predioId || x.predio);
      let n = 0;
      for (const gs of grp) {
        body.push([{content: `SECRETARIA: ${gs.k}`, colSpan: 4}, {content: `${plural(gs.itens.length, 'conta', 'contas')}  ·  ${money(gs.total)}`, colSpan: 3}]); meta.push({t: 'sec'});
        for (const gl of gs.locais) {
          const x0 = gl.itens[0];
          body.push([{content: `LOCAL: ${x0.predio}`, colSpan: 4}, {content: `${[...new Set(gl.itens.map(x => x.tipo))].join(', ')}  ·  ${plural(gl.itens.length, 'conta', 'contas')}  ·  ${money(gl.total)}`, colSpan: 3}]); meta.push({t: 'loc'});
          for (const x of gl.itens) {
            n++;
            body.push([String(n), x.sit === 'vencida' ? `Vencida há ${plural(x.dias, 'dia', 'dias')}` : x.venc ? (x.dias === 0 ? 'Vence hoje' : `Vence em ${plural(-x.dias, 'dia', 'dias')}`) : 'Sem vencimento', x.predio, x.tipo, x.mes, br(x.venc) || '-', money(x.valor)]); meta.push({t: 'c', x});
          }
        }
      }
      tabela({head: [['Nº', 'Situação', 'Prédio / lugar', 'Tipo', 'Mês', 'Vencimento', 'Valor']], body, rowPageBreak: 'avoid',
        columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 36, fontStyle: 'bold'}, 2: {cellWidth: 'auto'}, 3: {cellWidth: 22}, 4: {cellWidth: 21, halign: 'center'}, 5: {cellWidth: 24, halign: 'center'}, 6: {cellWidth: 30, halign: 'right', fontStyle: 'bold'}},
        didParseCell: c => { if (c.section !== 'body') return; const m = meta[c.row.index]; if (!m) return; estiloGrupo(c, m);
          if (m.t === 'c') { const k = COR_SIT[m.x.sit]; if (c.column.index === 1 || c.column.index === 6) c.cell.styles.textColor = k.txt; if (k.fill && c.column.index === 1) c.cell.styles.fillColor = k.fill; } }}, i => meta[i] && meta[i].t !== 'c');
    }

    // ── 4 · GRUPO ESCOLHIDO (ex.: USF): todas as unidades, cada uma separada ──
    if (d.unidades) {
      const un = d.unidades;
      garante(22 + Math.min(un.length, 12) * 6.4);
      secao(4, `${d.grupo.rot}: as ${un.length} unidades, cada uma separada`, `ano ${d.ano} · ${un.filter(p => p.qtd).length} com conta · ${un.filter(p => !p.qtd).length} sem conta${d.filtrado ? ' com esses filtros' : ''}`);
      tabela({head: [['Nº', 'Unidade', 'Secretaria', 'Tipos de conta', 'Contas', 'Total', 'Pago', 'A pagar', 'Vencido']],
        body: un.map((p, i) => [String(i + 1), p.nome, p.sec, p.nomesTipos.join(', ') || 'sem conta', String(p.qtd), p.qtd ? money(p.total) : '-', p.qtd ? money(p.pago) : '-', p.apagar ? money(p.apagar) : '-', p.vencido ? money(p.vencido) : '-']),
        columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 'auto', fontStyle: 'bold'}, 2: {cellWidth: 36}, 3: {cellWidth: 40, fontSize: 7}, 4: {cellWidth: 14, halign: 'center'}, 5: {cellWidth: 27, halign: 'right', fontStyle: 'bold'}, 6: {cellWidth: 27, halign: 'right'}, 7: {cellWidth: 24, halign: 'right'}, 8: {cellWidth: 24, halign: 'right'}},
        didParseCell: c => { if (c.section !== 'body') return; const p = un[c.row.index]; if (!p.qtd) { c.cell.styles.textColor = C.faint; return; } if (c.column.index === 7 && p.apagar) c.cell.styles.textColor = C.amber; if (c.column.index === 8 && p.vencido) c.cell.styles.textColor = C.red; }});
    } else if (d.top.length > 1) {
      const maxTop = Math.max(...d.top.map(p => p.total), 1);
      garante(22 + d.top.length * 6.4);
      secao(4, `Os ${d.top.length} prédios e lugares que mais gastaram ${quandoD(d)}, por secretaria`, `juntos: ${money(d.top.reduce((a, p) => a + p.total, 0))} (${pctTxt(t.total ? d.top.reduce((a, p) => a + p.total, 0) / t.total * 100 : 0)} do total)`);
      const body = [], meta = [];
      for (const gs of agrupaSL(d.top, p => p.sec, p => p.id)) {
        body.push([{content: `SECRETARIA: ${gs.k}`, colSpan: 4}, {content: `${plural(gs.itens.length, 'prédio', 'prédios')} na lista  ·  ${money(gs.total)}`, colSpan: 3}]); meta.push({t: 'sec'});
        for (const p of gs.itens) { body.push([`${p.pos}º`, p.nome, p.nomesTipos.join(', '), String(p.qtd), money(p.total), pctTxt(t.total ? p.total / t.total * 100 : 0), '']); meta.push({t: 'c', p}); }
      }
      tabela({head: [['Posição', 'Prédio / lugar', 'Tipos de conta', 'Contas', 'Total no ano', '% do ano', '']], body,
        columnStyles: {0: {cellWidth: 16, halign: 'center', fontStyle: 'bold'}, 1: {cellWidth: 92, fontStyle: 'bold'}, 2: {cellWidth: 40, fontSize: 7}, 3: {cellWidth: 15, halign: 'center'}, 4: {cellWidth: 30, halign: 'right', fontStyle: 'bold'}, 5: {cellWidth: 18, halign: 'center'}, 6: {cellWidth: 'auto'}},
        didParseCell: c => { if (c.section === 'body' && meta[c.row.index]) estiloGrupo(c, meta[c.row.index]); },
        didDrawCell: c => { const m = meta[c.row.index]; if (c.section === 'body' && c.column.index === 6 && m?.t === 'c') barra(c.cell.x + 1.5, c.cell.y + c.cell.height / 2 - 1.1, c.cell.width - 3, 2.2, m.p.total / maxTop, C.teal); }}, i => meta[i] && meta[i].t !== 'c');
    }

    // ── 6 · DETALHE: SECRETARIA › PRÉDIO › TIPO × 12 MESES ──
    garante(60);
    secao(5, 'Detalhe: secretaria › prédio › tipo de conta', `valores em R$ pelo mês de referência da conta · ano ${d.ano}`);
    // legenda das cores
    {
      const itens = [['Pago', COR_SIT.pago.txt, [255, 255, 255]], ['A pagar', COR_SIT.apagar.txt, COR_SIT.apagar.fill], ['Vencido', COR_SIT.vencida.txt, COR_SIT.vencida.fill], ['Sem conta no mês', C.faint, [255, 255, 255]]];
      let lx = mx; doc.setFontSize(7); doc.setFont('helvetica', 'bold');
      for (const [rot, cor, fundo] of itens) { doc.setFillColor(...fundo); doc.setDrawColor(...C.line); doc.roundedRect(lx, y - 3, 11, 4.2, .8, .8, 'FD'); doc.setTextColor(...cor); doc.text(rot === 'Sem conta no mês' ? '·' : '0,00', lx + 5.5, y - .1, {align: 'center'}); doc.setTextColor(...C.muted); doc.text(rot, lx + 13, y); lx += 15 + doc.getTextWidth(rot) + 4; }
      y += 4;
    }
    const cols = ['Prédio / lugar', 'Tipo', ...MES3, 'TOTAL'];
    const fmtCel = v => num(v);
    for (const g of d.secs.filter(x => x.qtd)) {
      const p0 = g.predios[0], h0 = p0 ? (p0.tipos.length + (p0.tipos.length > 1 ? 1 : 0)) * 5.2 : 0;
      garante(8 + 6 + h0 + 3);
      const dir = `${money(g.total)}  ·  ${plural(g.predios.length, 'prédio', 'prédios')}  ·  ${plural(g.qtd, 'conta', 'contas')}${r2(g.apagar + g.vencido) ? `  ·  a pagar ${money(r2(g.apagar + g.vencido))}` : '  ·  tudo pago'}`;
      const faixa = `5.${g.n}   SECRETARIA: ${g.nome}   ·   ANO ${d.ano}${d.mes ? ' · ' + MESES[d.mes - 1].toUpperCase() : ''}${d.localRot ? '   ·   LOCAL: ' + d.localRot.toUpperCase() : ''}`;
      if (g.qtd) {
        const body = [], meta = [];
        for (const p of g.predios) {
          const ident = [p.contrato && `CC ${p.contrato}`, p.relogio && `Relógio ${p.relogio}`, p.matricula && `Matr. ${p.matricula}`, p.lugar].filter(Boolean).join(' · ');
          const rs = p.tipos.length + (p.tipos.length > 1 ? 1 : 0);
          p.tipos.forEach((tl, k) => {
            const row = [];
            if (k === 0) row.push({content: p.nome + (ident ? '\n' + ident : ''), rowSpan: rs, styles: {valign: 'middle'}});
            row.push(tl.tipo, ...tl.meses.map(m => (m ? fmtCel(m.v) : '·')), num(tl.total));
            body.push(row); meta.push({tipo: 'tipo', tl, p, ident});
          });
          if (p.tipos.length > 1) { body.push(['Total', ...p.meses.map(v => (v ? fmtCel(v) : '·')), num(p.total)]); meta.push({tipo: 'totPredio', p}); }
        }
        body.push([{content: `TOTAL ${g.nome}`, colSpan: 2}, ...g.meses.map(v => (v ? fmtCel(v) : '·')), num(g.total)]); meta.push({tipo: 'totSec', g});
        const mw = 15.6, wPred = 48, wTipo = 15, wTot = w - wPred - wTipo - mw * 12;
        const head = [[{content: faixa, colSpan: 9, styles: {halign: 'left', fillColor: C.band, textColor: [255, 255, 255], fontSize: 8.2, fontStyle: 'bold', cellPadding: {top: 2, bottom: 2, left: 2.5, right: 1}}},
          {content: dir, colSpan: 6, styles: {halign: 'right', fillColor: C.band, textColor: [220, 252, 231], fontSize: 7.2, fontStyle: 'bold', cellPadding: {top: 2, bottom: 2, left: 1, right: 2.5}}}], cols];
        doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, theme: 'grid', head, body,
          styles: {font: 'helvetica', fontSize: 6.3, cellPadding: {top: .9, bottom: .9, left: .9, right: .9}, textColor: C.text, lineColor: [222, 232, 228], lineWidth: .1, valign: 'middle', overflow: 'linebreak', halign: 'right'},
          headStyles: {fillColor: [242, 248, 245], textColor: C.head, fontStyle: 'bold', fontSize: 6.4, halign: 'center'},
          columnStyles: {0: {cellWidth: wPred, halign: 'left', fontStyle: 'bold', fontSize: 6.8, textColor: C.ink}, 1: {cellWidth: wTipo, halign: 'left'}, ...Object.fromEntries(MES3.map((_, i) => [i + 2, {cellWidth: mw}])), 14: {cellWidth: wTot, fontStyle: 'bold', textColor: C.ink}},
          rowPageBreak: 'avoid',
          didParseCell: c => {
            if (c.section !== 'body') return;
            // a linha pode começar sem a célula do prédio (rowSpan): o índice da coluna diz quem é quem
            const ri = c.row.index, m = meta[ri]; if (!m) return;
            const ci = c.column.index;
            if (ci === 0 && m.tipo === 'tipo' && m.ident) { c.cell.styles.fontSize = 6.8; }
            if (m.tipo === 'tipo' && ci >= 2 && ci <= 13) {
              const cel = m.tl.meses[ci - 2];
              if (!cel) { c.cell.styles.textColor = [200, 210, 206]; c.cell.styles.halign = 'center'; }
              else { const k = COR_SIT[cel.sit]; c.cell.styles.textColor = k.txt; if (k.fill) { c.cell.styles.fillColor = k.fill; c.cell.styles.fontStyle = 'bold'; } }
            }
            if (m.tipo === 'tipo' && ci === 1) { c.cell.styles.textColor = C.muted; c.cell.styles.fontStyle = 'bold'; }
            if (m.tipo === 'totPredio') { c.cell.styles.fillColor = [246, 250, 248]; c.cell.styles.fontStyle = 'bold'; c.cell.styles.textColor = C.ink; if (ci >= 1 && ci <= 13 && c.cell.raw === '·') { c.cell.styles.textColor = [200, 210, 206]; c.cell.styles.halign = 'center'; } }
            if (m.tipo === 'totSec') { c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.fontStyle = 'bold'; c.cell.styles.textColor = C.band; if (c.cell.raw === '·') { c.cell.styles.textColor = [160, 190, 178]; c.cell.styles.halign = 'center'; } if (ci === 0) c.cell.styles.halign = 'left'; }
          },
          didDrawCell: c => {
            if (c.section !== 'body') return; const m = meta[c.row.index];
            // bolinha da cor do tipo depois do nome do tipo
            if (c.column.index === 1 && m?.tipo === 'tipo') { doc.setFillColor(...corTipo(m.tl.tipo)); doc.circle(c.cell.x + c.cell.width - 1.6, c.cell.y + c.cell.height / 2, .8, 'F'); }
            if (c.column.index === 0 && m?.tipo === 'tipo' && m.ident) {
              doc.setFont('helvetica', 'bold'); doc.setFontSize(6.8); const nomeL = doc.splitTextToSize(m.p.nome, c.cell.width - 1.8);
              const alto = nomeL.length * 2.6 + 2.3, y0 = c.cell.y + Math.max(.8, (c.cell.height - alto) / 2) + 2;
              doc.setTextColor(...C.ink); doc.text(nomeL, c.cell.x + .9, y0);
              doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted); P.fitText(doc, m.ident, c.cell.x + .9, y0 + nomeL.length * 2.6 - .2, c.cell.width - 1.8, 5.4, 4);
            }
          },
          willDrawCell: c => {
            // prédio com identificação: o texto é desenhado à mão em didDrawCell (nome em negrito, identificação menor)
            if (c.section === 'body' && c.column.index === 0 && meta[c.row.index]?.tipo === 'tipo' && meta[c.row.index].ident) c.cell.text = [];
          },
          didDrawPage: () => cabSeFaltar()});
        y = doc.lastAutoTable.finalY + 2;
      }
      if (g.semConta.length) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...C.muted);
        const txt = doc.splitTextToSize(`${g.nome} · ${d.filtrado ? 'sem contas com esses filtros' : `sem contas em ${d.ano}`} (${g.semConta.length}): ${g.semConta.join(' · ')}`, w);
        garante(txt.length * 3 + 2); doc.text(txt, mx, y + 2.5); y += txt.length * 3 + 1.5;
      }
      y += 4;
    }
    const vazias = d.secs.filter(x => !x.qtd);
    if (vazias.length) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.4); doc.setTextColor(...C.ink);
      const tit = `${d.filtrado ? 'Secretarias sem contas com esses filtros' : `Secretarias sem contas em ${d.ano}`} (${vazias.length}):`;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8);
      const txt = doc.splitTextToSize(`${tit} ${vazias.map(g => `5.${g.n} ${g.nome} (${g.semConta.join(', ')})`).join(' · ')}`, w);
      garante(txt.length * 3 + 4); doc.setTextColor(...C.muted); doc.text(txt, mx, y + 2.5); y += txt.length * 3 + 4;
    }
    // ── total geral, mês a mês ──
    garante(18);
    doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, theme: 'grid', head: [[`ANO ${d.ano}${d.sec ? ' · ' + d.sec : ''}`, ...MES3, 'TOTAL']],
      body: [['TOTAL GERAL', ...d.porMes.map(m => (m.total ? num(m.total) : '·')), num(t.total)], ['Pago', ...d.porMes.map(m => (m.pago ? num(m.pago) : '·')), num(t.pago)], ['A pagar', ...d.porMes.map(m => (r2(m.apagar + m.vencido) ? num(r2(m.apagar + m.vencido)) : '·')), num(r2(t.apagar + t.vencido))]],
      styles: {font: 'helvetica', fontSize: 6.3, cellPadding: .9, halign: 'right', lineColor: [222, 232, 228], lineWidth: .1, textColor: C.text},
      headStyles: {fillColor: C.band, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center'},
      columnStyles: {0: {cellWidth: 63, halign: 'left', fontStyle: 'bold'}, ...Object.fromEntries(MES3.map((_, i) => [i + 1, {cellWidth: 15.6}])), 13: {fontStyle: 'bold'}},
      didParseCell: c => { if (c.section !== 'body') return; if (c.row.index === 0) { c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.fontStyle = 'bold'; c.cell.styles.textColor = C.band; } if (c.row.index === 1 && c.column.index) c.cell.styles.textColor = C.green; if (c.row.index === 2 && c.column.index && c.cell.raw !== '·') c.cell.styles.textColor = C.amber; if (c.cell.raw === '·') { c.cell.styles.textColor = [200, 210, 206]; c.cell.styles.halign = 'center'; } },
      didDrawPage: () => cabSeFaltar()});
    P.footer(doc, {W: Wd, H});
    doc.save(nomeArquivo(d));
  }


  /** autoTable que nunca deixa uma faixa de grupo (SECRETARIA / LOCAL) sozinha no pé da folha:
   *  ensaia a tabela numa folha de rascunho e, onde a faixa ficaria órfã, põe antes dela um espaço
   *  em branco do tamanho do resto da folha (a faixa desce junto com as contas dela). */
  function autoTableSemOrfao(doc, cfg, ehGrupo) {
    const body0 = cfg.body || [];
    const J = globalThis.jspdf?.jsPDF;
    if (!body0.length || typeof ehGrupo !== 'function' || typeof J !== 'function') return doc.autoTable({...cfg, rowPageBreak: cfg.rowPageBreak || 'avoid'});
    const Hp = doc.internal.pageSize.getHeight(), Wp = doc.internal.pageSize.getWidth();
    const mb = (cfg.margin && cfg.margin.bottom != null) ? cfg.margin.bottom : 10;
    const ncols = (cfg.head?.[0] || body0[0]).reduce((a, c) => a + ((c && c.colSpan) || 1), 0);
    let body = body0.slice(), mapa = body0.map((_, i) => i);
    const alto = new Map();
    const envolve = (fn, mp) => fn && (c => { if (c.section !== 'body') return fn(c); const ri = c.row.index; if (!(ri >= 0) || mp[ri] === undefined) return fn(c); if (mp[ri] === -1) return; c.row.index = mp[ri]; try { return fn(c); } finally { c.row.index = ri; } });
    // linha inteira sempre (o autoTable partia a faixa de grupo com colSpan no pé da folha)
    const monta = (b, mp, rec) => ({...cfg, rowPageBreak: cfg.rowPageBreak || 'avoid', body: b,
      didParseCell: c => {
        if (c.section === 'body' && mp[c.row.index] === -1) { Object.assign(c.cell.styles, {fillColor: [255, 255, 255], lineWidth: 0, lineColor: [255, 255, 255], textColor: [255, 255, 255], minCellHeight: alto.get(b[c.row.index]) || 1, cellPadding: 0, fontSize: 1}); return; }
        if (cfg.didParseCell) envolve(cfg.didParseCell, mp)(c);
      },
      willDrawCell: rec ? undefined : envolve(cfg.willDrawCell, mp),
      didDrawCell: rec ? (c => { if (c.section === 'body' && !rec.has(c.row.index)) rec.set(c.row.index, {p: c.pageNumber || 1, y: c.cell.y}); }) : envolve(cfg.didDrawCell, mp),
      didDrawPage: rec ? undefined : cfg.didDrawPage});
    const grupo = i => mapa[i] !== -1 && ehGrupo(mapa[i]);
    let desde = 0;
    for (let volta = 0; volta < 60; volta++) {
      let rasc;
      try { rasc = new J({orientation: Wp > Hp ? 'landscape' : 'portrait', unit: 'mm', format: [Math.min(Wp, Hp), Math.max(Wp, Hp)]}); if (doc.__safe && globalThis.safePdf) globalThis.safePdf(rasc); } catch (e) { break; }
      if (typeof rasc.autoTable !== 'function') break;
      const rec = new Map(); rasc.autoTable(monta(body, mapa, rec));
      let achou = -1;
      for (let i = desde; i < body.length; i++) {
        if (!grupo(i) || (i > 0 && grupo(i - 1))) continue;
        let j = i; while (j + 1 < body.length && grupo(j + 1)) j++;
        const a = rec.get(i), z = rec.get(j + 1);
        if (a && z && z.p > a.p) { achou = i; break; }
      }
      if (achou < 0) break;
      const a = rec.get(achou), h = (Hp - mb) - a.y - 0.4;
      desde = achou + 2;
      if (h < 0.8) continue;
      const linha = [{content: '', colSpan: ncols}]; alto.set(linha, h);
      body = [...body.slice(0, achou), linha, ...body.slice(achou)]; mapa = [...mapa.slice(0, achou), -1, ...mapa.slice(achou)];
    }
    return doc.autoTable(monta(body, mapa, null));
  }
  const API = {autoTableSemOrfao, escopo, ehSeguros, lerPergunta, responder, lerIntervalo, dados, situacao, frase, filtrosTxt, lerPedido, pdf, nomeArquivo, ehControle, money, pctTxt, br, MES3, MESES, SIT, corTipo, plural, predioDe, familias, familiaDe, dataRef, anoMes, isPago, ordTipo};
  if (typeof window !== 'undefined') window.contasCompleto = API;
  globalThis.__contasCompleto = API; // o Pepe do Telegram importa este arquivo direto (supabase/functions/telegram-bot/completo.ts)
})();
