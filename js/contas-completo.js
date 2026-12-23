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
  const ORDEM_TIPOS = ['Luz', 'Água', 'Aluguel', 'Internet', 'Telefone', 'Apólice', 'Seguro', 'Outros'];
  const ordTipo = (a, b) => ((ORDEM_TIPOS.indexOf(a) + 1 || 99) - (ORDEM_TIPOS.indexOf(b) + 1 || 99)) || a.localeCompare(b, 'pt-BR');
  const SIT = {'': 'Pagas e a pagar', pago: 'Só as pagas', apagar: 'Só as a pagar (todas as não pagas)', vencida: 'Só as vencidas'};
  const PIOR = {pago: 0, apagar: 1, vencida: 2};
  // seguros e veículos também usam o controle de contas, mas não são prédios
  const ehControle = g => !/seguro|veiculo|frota/.test(nl(g?.name));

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

  /** Monta o relatório. o = {secs, items, subitems, contas, gids?, ano?, sec?, secBusca?, tipo?, sit?, hoje?('AAAA-MM-DD')}. */
  function dados(o = {}) {
    const hoje = String(o.hoje || isoHoje()).slice(0, 10), anoAtual = hoje.slice(0, 4);
    const gids = new Set(o.gids || (o.secs || []).filter(ehControle).map(g => g.id));
    const items = new Map((o.items || []).map(i => [i.id, i]));
    const cats = new Map((o.items || []).filter(i => gids.has(i.atividade_id)).map(i => [i.id, i]));
    const ligado = l => W.cadastroLinks?.cad?.(l);
    // ── prédios / lugares (todos, mesmo sem conta) ──
    const predios = new Map();
    for (const l of (o.subitems || [])) {
      const cat = cats.get(l.item_id); if (!cat || l.parent_type === 'subitem') continue;
      const cad = ligado(l) || items.get(ef(l).cadastro_id) || null;
      const nome = String((ligado(l) ? l.description : cad?.description) || l.description || 'Local').replace(/\s+/g, ' ').trim();
      const sec = (campo([cad, l], 'UNIDADE VINCULADA', 'SECRETARIA') || cat.description || 'SEM SECRETARIA').toUpperCase().replace(/\s+/g, ' ').trim();
      predios.set(l.id, {id: l.id, nome, sec, cat: cat.description || '', resumo: !cad,
        contrato: campo([cad, l], 'CONTA CONTRATO'), relogio: campo([cad, l], 'RELOGIO'), matricula: campo([cad, l], 'MATRICULA'),
        lugar: campo([cad, l], 'DISTRITO', 'POVOADO', 'LOCALIDADE', 'REGIAO')});
    }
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
    // ── contas do controle, por ano ──
    const todas = (o.contas || []).filter(c => gids.has(c.atividade_id) && predios.has(String(cv(c, 'subitem_id'))));
    const anos = [...new Set([anoAtual, ...todas.map(c => anoMes(c)?.ano).filter(Boolean)])].sort((a, b) => b.localeCompare(a));
    const ano = /^\d{4}$/.test(String(o.ano || '')) ? String(o.ano) : anoAtual;
    const doAno = todas.filter(c => anoMes(c)?.ano === ano);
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
    for (const x of linhas) soma(porTipoM.get(x.tipo) || porTipoM.set(x.tipo, {tipo: x.tipo, ...zero()}).get(x.tipo), x);
    const porTipo = [...porTipoM.values()].sort((a, b) => ordTipo(a.tipo, b.tipo));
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
    const filtrado = !!(tipo || sit || busca);
    const secList = (sec ? [sec] : secNomes).map((nome, i) => {
      const g = secs.get(nome);
      const semConta = [...predios.values()].filter(p => p.sec === nome && !g?.predios.has(p.id) && (!doPredio || doPredio.has(p.id))).map(p => p.nome).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      if (!g) return semConta.length && !filtrado && !doPredio ? {nome, ...zero(), predios: [], meses: MES3.map(() => 0), semConta, vazio: true} : null;
      const prs = [...g.predios.values()].sort((a, b) => (a.resumo - b.resumo) || a.nome.localeCompare(b.nome, 'pt-BR'))
        .map(p => ({...p, tipos: [...p.tipos.values()].sort((a, b) => ordTipo(a.tipo, b.tipo))}));
      return {...g, predios: prs, semConta};
    }).filter(Boolean).sort((a, b) => !!a.vazio - !!b.vazio).map((g, i) => ({...g, n: i + 1}));
    const comConta = secList.filter(g => g.qtd);
    // 4 · a pagar e vencidas (vencidas primeiro, da mais antiga)
    const diasDe = iso => { const a = new Date(hoje + 'T12:00:00'), b = new Date(iso + 'T12:00:00'); return Math.round((a - b) / 864e5); };
    const pendentes = linhas.filter(x => x.sit !== 'pago').map(x => ({predio: x.p.nome, sec: x.p.sec, tipo: x.tipo, mes: `${MES3[x.mes]}/${ano}`, venc: x.venc, valor: x.valor, sit: x.sit,
      dias: x.venc ? diasDe(x.venc) : null, obs: String(cv(x.c, 'observacao') || '').trim()}))
      .sort((a, b) => (PIOR[b.sit] - PIOR[a.sit]) || String(a.venc || '9999').localeCompare(String(b.venc || '9999')) || a.predio.localeCompare(b.predio, 'pt-BR'));
    // 5 · os 10 prédios que mais gastaram
    const top = comConta.flatMap(g => g.predios).sort((a, b) => b.total - a.total).slice(0, 10);
    const nPredios = comConta.reduce((s, g) => s + g.predios.length, 0), nSem = secList.reduce((s, g) => s + g.semConta.length, 0);
    const mesMaior = porMes.reduce((m, x) => (x.total > (m?.total || 0) ? x : m), null);
    const filtros = [{rot: 'Ano', val: ano}, {rot: 'Secretaria', val: sec || 'Todas'}, {rot: 'Tipo de conta', val: tipo || 'Todos'}, {rot: 'Situação', val: SIT[sit]}, ...(busca ? [{rot: 'Prédio ou lugar', val: `“${busca}”`}] : [])];
    return {ano, anos, anoAtual, hoje, sec, busca, secNomes, secNaoAchada, tipo, tipos, sit, filtrado, filtros, tot, porTipo, porMes, secs: secList, pendentes, top, nPredios, nSem, mesMaior,
      vazio: !tot.qtd};
  }
  const filtrosTxt = d => d.filtros.map(f => `${f.rot}: ${f.val}`).join(' · ') + ` · Posição em ${br(d.hoje)}`;
  /** Situação em uma frase (tela, PDF e Pepe falam igual). */
  function situacao(d) {
    const t = d.tot, onde = d.sec ? ` da ${d.sec}` : '', tp = d.tipo ? ` de ${d.tipo.toLowerCase()}` : '';
    if (!t.qtd) return {mood: 'calm', titulo: `Nenhuma conta${tp}${onde} em ${d.ano}`, frase: d.anos.length > 1 ? `Escolha outro ano (${d.anos.filter(a => a !== d.ano).slice(0, 3).join(', ')}) ou tire os filtros.` : 'Assim que as contas forem lançadas, elas aparecem aqui.'};
    const base = `${plural(t.qtd, 'conta', 'contas')}${tp}${onde} em ${d.ano}, em ${plural(d.nPredios, 'prédio ou lugar', 'prédios e lugares')} de ${plural(d.secs.filter(g => g.qtd).length, 'secretaria', 'secretarias')}: ${money(t.total)}.`;
    if (t.qVenc) return {mood: 'alert', titulo: `${plural(t.qVenc, 'conta vencida', 'contas vencidas')} · ${money(t.vencido)} em atraso`, frase: `${base} Pagos ${money(t.pago)} (${pctTxt(t.total ? t.pago / t.total * 100 : 0)}); falta pagar ${money(r2(t.apagar + t.vencido))}.`};
    if (t.qApagar) return {mood: 'focus', titulo: `Faltam ${plural(t.qApagar, 'conta', 'contas')} para fechar 100% · ${money(t.apagar)}`, frase: `${base} Pagos ${money(t.pago)} (${pctTxt(t.total ? t.pago / t.total * 100 : 0)}). Nenhuma conta em atraso.`};
    return {mood: 'done', titulo: `Tudo pago em ${d.ano} ✨`.replace(' ✨', d.sit === 'pago' ? '' : ' ✨'), frase: base};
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
    'separado separados organizada organizadas cada mes meses').split(' '));
  function lerPedido(texto, agora = isoHoje()) {
    const n = ' ' + nl(texto) + ' ';
    if (NAO.test(n) || !RE_CONTA.test(n)) return null;
    const forte = RE_REL.test(n) || / (por|de cada) (secretarias?|predios?|lugar(es)?) /.test(n);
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
    return {ano, tipo, sit, pdf, secBusca: resto.join(' ')};
  }

  // ════════════════════════════════════════════ PDF ════════════════════════════════════════════
  const C = {ink: [11, 37, 64], text: [33, 52, 63], muted: [71, 85, 105], faint: [148, 163, 184], line: [218, 228, 224], green: [4, 120, 87], amber: [146, 64, 14], red: [159, 18, 57],
    teal: [14, 116, 144], band: [12, 61, 49], head: [16, 94, 74], soft: [246, 250, 248]};
  const COR_SIT = {pago: {txt: [30, 58, 48], fill: null}, apagar: {txt: [146, 64, 14], fill: [255, 247, 230]}, vencida: {txt: [159, 18, 57], fill: [255, 236, 240]}};
  const COR_TIPO = {Luz: [234, 179, 8], 'Água': [14, 165, 233], Aluguel: [139, 92, 246], Internet: [16, 185, 129], Telefone: [20, 184, 166], 'Apólice': [100, 116, 139], Seguro: [100, 116, 139], Outros: [148, 163, 184]};
  const corTipo = t => COR_TIPO[t] || [100, 116, 139];
  const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  const nomeArquivo = d => `RELATORIO-COMPLETO-DE-CONTAS-${d.ano}${d.sec ? '-' + slug(d.sec) : ''}${d.tipo ? '-' + slug(d.tipo) : ''}${d.sit ? '-' + slug({pago: 'pagas', apagar: 'a pagar', vencida: 'vencidas'}[d.sit]) : ''}.pdf`;

  async function pdf(d, opts = {}) {
    const JS = W.jspdf?.jsPDF, P = W.ccnPdf;
    if (!JS || !P) throw new Error('jsPDF não carregado');
    const doc = new JS({orientation: 'landscape', unit: 'mm', format: 'a4'}); (W.safePdf || (x => x))(doc);
    const Wd = 297, H = 210, mx = 10, w = Wd - mx * 2, fim = H - 13;
    let logo = opts.logo || null; if (!logo) { try { logo = await W.loadB64?.('img/logo_sertania.png', 'png', 120); } catch (_) { /* sem logo */ } }
    const titulo = `RELATÓRIO COMPLETO DE CONTAS · ${d.ano}${d.sec ? ' · ' + d.sec : ''}`;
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
    const tabela = (cfg) => {
      doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, ...P.table, ...cfg,
        styles: {...P.table.styles, ...(cfg.styles || {})}, headStyles: {...P.table.headStyles, ...(cfg.headStyles || {})},
        didDrawPage: () => cabSeFaltar()});
      y = doc.lastAutoTable.finalY + 5;
    };
    const barra = (x, yy, ww, hh, pct, cor) => { doc.setFillColor(232, 238, 235); doc.roundedRect(x, yy, ww, hh, hh / 2, hh / 2, 'F'); const p = Math.max(0, Math.min(1, pct)); if (p > 0) { doc.setFillColor(...cor); doc.roundedRect(x, yy, Math.max(hh, ww * p), hh, hh / 2, hh / 2, 'F'); } };
    const t = d.tot, pctPago = t.total ? t.pago / t.total * 100 : 0, s = situacao(d);

    // ── RESUMO ──
    y = P.situation(doc, {x: mx, y, w, mood: s.mood, titulo: s.titulo.replace(' ✨', ''), frase: s.frase});
    y = P.kpis(doc, {x: mx, y, w, cards: [
      {label: `Total de ${d.ano}`, value: money(t.total), sub: plural(t.qtd, 'lançamento', 'lançamentos'), tone: 'total'},
      {label: 'Pago', value: money(t.pago), sub: `${plural(t.qPago, 'conta', 'contas')} · ${pctTxt(pctPago)}`, tone: t.pago ? 'paid' : 'zero'},
      {label: 'A pagar (no prazo)', value: money(t.apagar), sub: t.qApagar ? plural(t.qApagar, 'conta', 'contas') : 'nada a pagar', tone: t.qApagar ? 'pend' : 'zero'},
      {label: 'Vencido', value: money(t.vencido), sub: t.qVenc ? plural(t.qVenc, 'conta vencida', 'contas vencidas') : 'nada vencido', tone: t.qVenc ? 'late' : 'zero'},
      {label: 'Prédios e lugares', value: String(d.nPredios), sub: `${plural(d.secs.filter(g => g.qtd).length, 'secretaria', 'secretarias')}${d.nSem ? ` · ${d.nSem} sem conta` : ''}`, tone: 'total'},
      {label: 'Maior mês', value: d.mesMaior ? MESES[d.mesMaior.mes] : '—', sub: d.mesMaior ? money(d.mesMaior.total) : 'sem contas', tone: 'total'},
    ]});
    y = P.progress(doc, {x: mx, y, w, pct: pctPago});
    if (d.vazio) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...C.muted);
      doc.text(`Nenhuma conta encontrada em ${d.ano} com esses filtros.`, mx, y + 6);
      P.footer(doc, {W: Wd, H}); doc.save(nomeArquivo(d)); return;
    }

    // ── 1 · POR SECRETARIA ──
    const comConta = d.secs.filter(g => g.qtd), maxSec = Math.max(...comConta.map(g => g.total), 1);
    secao(1, 'Por secretaria', `${plural(comConta.length, 'secretaria', 'secretarias')} · a barra mostra o peso de cada uma no total do ano`);
    tabela({head: [['Nº', 'Secretaria', 'Prédios', 'Contas', 'Total', 'Pago', 'A pagar', 'Vencido', '% pago', 'Peso no total']],
      body: [...comConta.map(g => [String(g.n), g.nome, String(g.predios.length), String(g.qtd), money(g.total), money(g.pago), g.apagar ? money(g.apagar) : '-', g.vencido ? money(g.vencido) : '-', pctTxt(g.total ? g.pago / g.total * 100 : 0), '']),
        [{content: 'TOTAL', colSpan: 2}, String(d.nPredios), String(t.qtd), money(t.total), money(t.pago), t.apagar ? money(t.apagar) : '-', t.vencido ? money(t.vencido) : '-', pctTxt(pctPago), '']],
      columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 62, fontStyle: 'bold'}, 2: {cellWidth: 15, halign: 'center'}, 3: {cellWidth: 15, halign: 'center'}, 4: {cellWidth: 28, halign: 'right', fontStyle: 'bold'},
        5: {cellWidth: 27, halign: 'right'}, 6: {cellWidth: 25, halign: 'right'}, 7: {cellWidth: 25, halign: 'right'}, 8: {cellWidth: 15, halign: 'center'}, 9: {cellWidth: 'auto'}},
      didParseCell: c => {
        if (c.section !== 'body') return;
        const last = c.row.index === comConta.length;
        if (last) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.textColor = C.ink; }
        if (c.column.index === 6 && c.cell.raw !== '-') { c.cell.styles.textColor = C.amber; c.cell.styles.fontStyle = 'bold'; }
        if (c.column.index === 7 && c.cell.raw !== '-') { c.cell.styles.textColor = C.red; c.cell.styles.fontStyle = 'bold'; }
        if ((c.column.index === 6 || c.column.index === 7) && c.cell.raw === '-') c.cell.styles.textColor = C.faint;
      },
      didDrawCell: c => {
        if (c.section !== 'body' || c.column.index !== 9) return;
        const g = comConta[c.row.index], val = g ? g.total : t.total, cx = c.cell.x + 1.5, cw = c.cell.width - 16, cy = c.cell.y + c.cell.height / 2 - 1.1;
        barra(cx, cy, cw, 2.2, val / (g ? maxSec : val || 1), g ? C.teal : C.green);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(6.4); doc.setTextColor(...C.muted); doc.text(pctTxt(t.total ? val / t.total * 100 : 0), c.cell.x + c.cell.width - 1.5, cy + 1.9, {align: 'right'});
      }});

    // ── 2 · POR TIPO  +  3 · MÊS A MÊS (lado a lado) ──
    garante(Math.max(56, 14 + d.porTipo.length * 8));
    const yTopo = y, wTipo = 92, xMes = mx + wTipo + 6, wMes = w - wTipo - 6;
    secao(2, 'Por tipo de conta', '', mx, wTipo);
    let yy = y;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.6); doc.setTextColor(...C.head);
    doc.text('TIPO', mx + 4, yy); doc.text('CONTAS', mx + 40, yy, {align: 'right'}); doc.text('TOTAL', mx + 66, yy, {align: 'right'}); doc.text('A PAGAR', mx + wTipo - 1, yy, {align: 'right'}); yy += 2.2;
    for (const x of d.porTipo) {
      const pend = r2(x.apagar + x.vencido);
      doc.setFillColor(...corTipo(x.tipo)); doc.circle(mx + 1.6, yy + 2.3, 1.3, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...C.ink); doc.text(x.tipo, mx + 4, yy + 3.2);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.text); doc.text(String(x.qtd), mx + 40, yy + 3.2, {align: 'right'});
      doc.setFont('helvetica', 'bold'); doc.text(money(x.total), mx + 66, yy + 3.2, {align: 'right'});
      doc.setTextColor(...(pend ? (x.vencido ? C.red : C.amber) : C.faint)); doc.text(pend ? money(pend) : '-', mx + wTipo - 1, yy + 3.2, {align: 'right'});
      barra(mx + 4, yy + 4.6, wTipo - 5, 1.4, t.total ? x.total / t.total : 0, corTipo(x.tipo));
      yy += 8;
    }
    const yFimTipo = yy;
    // mês a mês: colunas empilhadas (pago verde, a pagar âmbar, vencido vermelho) com o valor em cima
    y = yTopo;
    {
      secao(3, 'Mês a mês', 'verde = pago · âmbar = a pagar · vermelho = vencido', xMes, wMes); y -= 10;
      const gy = y + 12, gh = 38, base = gy + gh, colW = wMes / 12, maxM = Math.max(...d.porMes.map(m => m.total), 1);
      doc.setDrawColor(236, 241, 239); doc.setLineWidth(.15); for (let k = 0; k <= 4; k++) doc.line(xMes, base - gh * k / 4, xMes + wMes, base - gh * k / 4);
      d.porMes.forEach((m, i) => {
        const bx = xMes + i * colW + colW * .2, bw = colW * .6; let top = base;
        for (const [v, cor] of [[m.pago, [16, 185, 129]], [m.apagar, [245, 158, 11]], [m.vencido, [225, 29, 72]]]) { if (!v) continue; const h = gh * v / maxM; doc.setFillColor(...cor); doc.rect(bx, top - h, bw, h, 'F'); top -= h; }
        if (m.total) { doc.setFont('helvetica', 'bold'); doc.setFontSize(5.4); doc.setTextColor(...C.ink); const lbl = m.total >= 1e6 ? (m.total / 1e6).toLocaleString('pt-BR', {maximumFractionDigits: 2}) + ' mi' : m.total >= 1e4 ? Math.round(m.total / 1e3).toLocaleString('pt-BR') + ' mil' : num(m.total).replace(/,\d\d$/, ''); doc.text(lbl, bx + bw / 2, top - 1, {align: 'center'}); }
        doc.setFont('helvetica', m.total ? 'bold' : 'normal'); doc.setFontSize(6.4); doc.setTextColor(...(m.total ? C.text : C.faint)); doc.text(m.rot, bx + bw / 2, base + 3.6, {align: 'center'});
      });
      y = Math.max(base + 7, yFimTipo + 2);
    }

    // ── 4 · A PAGAR E VENCIDAS ──
    const pend = d.pendentes;
    secao(4, 'A pagar e vencidas', pend.length ? `${plural(pend.length, 'conta', 'contas')} · ${money(pend.reduce((a, x) => a + x.valor, 0))} · as vencidas primeiro, da mais antiga` : 'nenhuma conta em aberto');
    if (!pend.length) {
      doc.setFillColor(236, 253, 245); doc.roundedRect(mx, y - 1, w, 8, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...C.green); doc.text(d.sit === 'pago' ? 'Este relatório mostra só as contas pagas.' : `Tudo pago: nenhuma conta a pagar em ${d.ano}.`, mx + 3, y + 4);
      y += 11;
    } else tabela({head: [['Nº', 'Situação', 'Prédio / lugar', 'Secretaria', 'Tipo', 'Mês', 'Vencimento', 'Valor']],
      body: pend.map((x, i) => [String(i + 1), x.sit === 'vencida' ? `Vencida há ${plural(x.dias, 'dia', 'dias')}` : x.venc ? (x.dias === 0 ? 'Vence hoje' : `Vence em ${plural(-x.dias, 'dia', 'dias')}`) : 'Sem vencimento', x.predio, x.sec, x.tipo, x.mes, br(x.venc) || '-', money(x.valor)]),
      columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 34, fontStyle: 'bold'}, 2: {cellWidth: 'auto', fontStyle: 'bold'}, 3: {cellWidth: 46}, 4: {cellWidth: 20}, 5: {cellWidth: 19, halign: 'center'}, 6: {cellWidth: 22, halign: 'center'}, 7: {cellWidth: 28, halign: 'right', fontStyle: 'bold'}},
      didParseCell: c => { if (c.section !== 'body') return; const x = pend[c.row.index]; if (!x) return; const k = COR_SIT[x.sit]; if (c.column.index === 1 || c.column.index === 7) c.cell.styles.textColor = k.txt; if (k.fill) c.cell.styles.fillColor = c.column.index === 1 ? k.fill : c.cell.styles.fillColor; }});

    // ── 5 · OS 10 PRÉDIOS QUE MAIS GASTARAM ──
    if (d.top.length > 1) {
      const maxTop = d.top[0].total || 1;
      garante(22 + d.top.length * 6.4);
      secao(5, `Os ${d.top.length} prédios e lugares que mais gastaram em ${d.ano}`, `juntos: ${money(d.top.reduce((a, p) => a + p.total, 0))} (${pctTxt(t.total ? d.top.reduce((a, p) => a + p.total, 0) / t.total * 100 : 0)} do total)`);
      tabela({head: [['Nº', 'Prédio / lugar', 'Secretaria', 'Contas', 'Total no ano', '% do ano', '']],
        body: d.top.map((p, i) => [String(i + 1), p.nome, p.sec, String(p.qtd), money(p.total), pctTxt(t.total ? p.total / t.total * 100 : 0), '']),
        columnStyles: {0: {cellWidth: 9, halign: 'center'}, 1: {cellWidth: 92, fontStyle: 'bold'}, 2: {cellWidth: 52}, 3: {cellWidth: 15, halign: 'center'}, 4: {cellWidth: 30, halign: 'right', fontStyle: 'bold'}, 5: {cellWidth: 17, halign: 'center'}, 6: {cellWidth: 'auto'}},
        didDrawCell: c => { if (c.section === 'body' && c.column.index === 6) barra(c.cell.x + 1.5, c.cell.y + c.cell.height / 2 - 1.1, c.cell.width - 3, 2.2, d.top[c.row.index].total / maxTop, C.teal); }});
    }

    // ── 6 · DETALHE: SECRETARIA › PRÉDIO › TIPO × 12 MESES ──
    garante(60);
    secao(6, 'Detalhe por secretaria e prédio', `valores em R$ pelo mês de referência da conta · ${d.ano}`);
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
      garante(10.5 + 6 + h0 + 3);
      // faixa da secretaria
      doc.setFillColor(...C.band); doc.roundedRect(mx, y, w, 9, 1.5, 1.5, 'F');
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold');
      const dir = `${money(g.total)}  ·  ${plural(g.predios.length, 'prédio', 'prédios')}  ·  ${plural(g.qtd, 'conta', 'contas')}${r2(g.apagar + g.vencido) ? `  ·  a pagar ${money(r2(g.apagar + g.vencido))}` : '  ·  tudo pago'}`;
      doc.setFontSize(8.4); const dw = doc.getTextWidth(dir); doc.text(dir, mx + w - 3, y + 5.9, {align: 'right'});
      P.fitText(doc, `6.${g.n}  SECRETARIA: ${g.nome}`, mx + 3, y + 6, w - dw - 10, 10.5, 7);
      y += 10.5;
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
        doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, theme: 'grid', head: [cols], body,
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
      const txt = doc.splitTextToSize(`${tit} ${vazias.map(g => `6.${g.n} ${g.nome} (${g.semConta.join(', ')})`).join(' · ')}`, w);
      garante(txt.length * 3 + 4); doc.setTextColor(...C.muted); doc.text(txt, mx, y + 2.5); y += txt.length * 3 + 4;
    }
    // ── total geral, mês a mês ──
    garante(18);
    doc.autoTable({startY: y, margin: {left: mx, right: mx, top: 24, bottom: 14}, theme: 'grid', head: [['', ...MES3, 'TOTAL']],
      body: [['TOTAL GERAL', ...d.porMes.map(m => (m.total ? num(m.total) : '·')), num(t.total)], ['Pago', ...d.porMes.map(m => (m.pago ? num(m.pago) : '·')), num(t.pago)], ['A pagar', ...d.porMes.map(m => (r2(m.apagar + m.vencido) ? num(r2(m.apagar + m.vencido)) : '·')), num(r2(t.apagar + t.vencido))]],
      styles: {font: 'helvetica', fontSize: 6.3, cellPadding: .9, halign: 'right', lineColor: [222, 232, 228], lineWidth: .1, textColor: C.text},
      headStyles: {fillColor: C.band, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center'},
      columnStyles: {0: {cellWidth: 63, halign: 'left', fontStyle: 'bold'}, ...Object.fromEntries(MES3.map((_, i) => [i + 1, {cellWidth: 15.6}])), 13: {fontStyle: 'bold'}},
      didParseCell: c => { if (c.section !== 'body') return; if (c.row.index === 0) { c.cell.styles.fillColor = [224, 242, 236]; c.cell.styles.fontStyle = 'bold'; c.cell.styles.textColor = C.band; } if (c.row.index === 1 && c.column.index) c.cell.styles.textColor = C.green; if (c.row.index === 2 && c.column.index && c.cell.raw !== '·') c.cell.styles.textColor = C.amber; if (c.cell.raw === '·') { c.cell.styles.textColor = [200, 210, 206]; c.cell.styles.halign = 'center'; } },
      didDrawPage: () => cabSeFaltar()});
    P.footer(doc, {W: Wd, H});
    doc.save(nomeArquivo(d));
  }

  const API = {dados, situacao, frase, filtrosTxt, lerPedido, pdf, nomeArquivo, ehControle, money, pctTxt, br, MES3, MESES, SIT, corTipo, plural};
  if (typeof window !== 'undefined') window.contasCompleto = API;
  globalThis.__contasCompleto = API; // o Pepe do Telegram importa este arquivo direto (supabase/functions/telegram-bot/completo.ts)
})();
