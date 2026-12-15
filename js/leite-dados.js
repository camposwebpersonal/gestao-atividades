/* ── RECEBIMENTO DE LEITE: as contas, sem tela ──
 * O mesmo cálculo para a tela do leite (js/controle-leite.js), para o Pepe do site (js/ajuda-relatorio.js)
 * e para o Pepe do Telegram (supabase/functions/telegram-bot/leite.ts). Nada aqui mexe na tela:
 * recebe o grupo e os lançamentos e devolve números. Assim as três respostas batem sempre.
 * Grupo com extra_fields.controle_leite = 1; cada dia de coleta é um item ({Data, 'Preço por litro',
 * leite_entregas: {<id do produtor>: litros}}); produtores no grupo extra_fields.produtores_grupo;
 * preço padrão por quinzena em leite_precos ({'2026-11-1': 3.69}).
 */
(function () {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const baixa = s => ' ' + norm(s).toLowerCase().replace(/[^a-z0-9ªº ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const ef = r => { let e = r?.extra_fields; if (typeof e === 'string') { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
  const fv = (r, ...names) => { const e = ef(r); for (const n of names) { const k = Object.keys(e).find(x => norm(x) === norm(n)); if (k && e[k] != null && typeof e[k] !== 'object' && String(e[k]).trim()) return String(e[k]).trim(); } return ''; };
  const num = v => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[R$\sL]/gi, ''); const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s); return Number.isFinite(n) ? n : 0; };
  const L = v => (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('pt-BR', {maximumFractionDigits: 1});
  const money = v => (Number(v) || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
  const pad = n => String(n).padStart(2, '0');
  const ymd = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const parse = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const dBR = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10).split('-').reverse().join('/') : '—';
  const dm = s => String(s).slice(8, 10) + '/' + String(s).slice(5, 7);
  const MES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const lastDay = (y, m) => new Date(y, m, 0).getDate();
  const qKey = s => `${String(s).slice(0, 7)}-${Number(String(s).slice(8, 10)) <= 15 ? 1 : 2}`;
  const isLeiteGroup = g => { const e = ef(g); return Number(e.controle_leite) === 1 || e.controle_leite === true; };

  // ── Períodos ──
  function period(kind, anchor) {
    const [y, m, d] = String(anchor).slice(0, 10).split('-').map(Number), ld = lastDay(y, m), ym = `${y}-${pad(m)}`;
    if (kind === 'mes') return {kind, start: `${ym}-01`, end: `${ym}-${pad(ld)}`, label: `${MES[m - 1]} DE ${y}`, short: `${MES[m - 1].slice(0, 3)}/${y}`};
    if (kind === 'quinzena') { const q1 = d <= 15; return {kind, start: `${ym}-${q1 ? '01' : '16'}`, end: `${ym}-${q1 ? '15' : pad(ld)}`, label: `${q1 ? '1ª' : '2ª'} QUINZENA DE ${MES[m - 1]} ${y}`, short: `${q1 ? '1ª' : '2ª'} quinz. ${MES[m - 1].slice(0, 3)}/${y}`}; }
    const dt = parse(anchor), back = (dt.getDay() + 6) % 7, start = addDays(anchor, -back), end = addDays(start, 6);
    return {kind: 'semana', start, end, label: `SEMANA DE ${dBR(start)} A ${dBR(end)}`, short: `${dm(start)} a ${dm(end)}`};
  }
  function shift(kind, anchor, dir) {
    const [y, m, d] = String(anchor).slice(0, 10).split('-').map(Number);
    if (kind === 'mes') { const t = new Date(y, m - 1 + dir, 1, 12); return ymd(t); }
    if (kind === 'quinzena') {
      if (d <= 15) return dir > 0 ? `${y}-${pad(m)}-16` : ymd(new Date(y, m - 2, 16, 12));
      return dir > 0 ? ymd(new Date(y, m, 1, 12)) : `${y}-${pad(m)}-01`;
    }
    return addDays(anchor, 7 * dir);
  }

  // ── Dados ──
  function producers(sec, items) {
    const gid = ef(sec).produtores_grupo;
    return (items || []).filter(i => i.atividade_id === gid).map(p => ({
      id: p.id, rec: p, nome: p.description || 'Produtor', n: Number(fv(p, 'Nº')) || Number(p.order_num) || 0,
      ref: fv(p, 'Referência / responsável'), pix: fv(p, 'Chave PIX'), tel: fv(p, 'Telefone'), local: fv(p, 'Localidade'),
      ativo: norm(fv(p, 'Situação') || 'Ativo') !== 'INATIVO',
    })).sort((a, b) => (a.n || 9999) - (b.n || 9999) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  function days(sec, items) {
    const cfg = ef(sec).leite_precos || {};
    const list = (items || []).filter(i => i.atividade_id === sec?.id).map(r => {
      const e = ef(r), date = String(fv(r, 'Data') || r.start_date || '').slice(0, 10);
      const ent = {}; let tot = 0;
      Object.entries(e.leite_entregas && typeof e.leite_entregas === 'object' ? e.leite_entregas : {}).forEach(([k, v]) => { const n = num(v); if (n > 0) { ent[k] = n; tot += n; } });
      return {id: r.id, r, date, ent, tot, preco: num(fv(r, 'Preço por litro')) || 0, resf: num(fv(r, 'Resfriador (L)')) || 0, obs: r.observacao || ''};
    }).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date)).sort((a, b) => a.date.localeCompare(b.date));
    let last = 0;
    list.forEach(d => { if (!d.preco) d.preco = num(cfg[qKey(d.date)]) || last; last = d.preco || last; });
    return list;
  }
  function priceFor(sec, items, date) {
    const ds = days(sec, items), same = ds.find(d => d.date === date); if (same?.preco) return same.preco;
    const cfg = ef(sec).leite_precos || {}; if (num(cfg[qKey(date)])) return num(cfg[qKey(date)]);
    const prev = ds.filter(d => d.date <= date).pop() || ds[ds.length - 1]; return prev?.preco || 0;
  }
  function summarize(sec, items, p) {
    const prods = producers(sec, items), all = days(sec, items);
    const ds = all.filter(d => d.date >= p.start && d.date <= p.end);
    const by = new Map(prods.map(x => [x.id, {p: x, litros: 0, valor: 0, dias: 0, por: {}, ult: ''}]));
    const lastEver = new Map();
    all.forEach(d => Object.keys(d.ent).forEach(k => lastEver.set(k, d.date)));
    ds.forEach(d => Object.entries(d.ent).forEach(([k, v]) => {
      if (!by.has(k)) by.set(k, {p: {id: k, nome: '(produtor fora do cadastro)', n: 0, ativo: true}, litros: 0, valor: 0, dias: 0, por: {}, ult: ''});
      const x = by.get(k); x.litros += v; x.valor += v * d.preco; x.dias++; x.por[d.date] = (x.por[d.date] || 0) + v; x.ult = d.date;
    }));
    const rows = [...by.values()];
    rows.forEach(x => { x.lastEver = lastEver.get(x.p.id) || ''; });
    const litros = ds.reduce((a, d) => a + d.tot, 0), valor = rows.reduce((a, x) => a + x.valor, 0);
    return {sec, prods, all, ds, rows, litros, valor, entregaram: rows.filter(x => x.litros > 0).length, ativos: prods.filter(x => x.ativo).length};
  }

  // ── Pedido em palavras (Pepe do site e do Telegram) ──
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  /** "leite da quinzena", "quanto leite recebemos esta semana", "leite de novembro", "pagamento do leite da 1ª quinzena". */
  function lerPedido(txt, hoje) {
    const n = baixa(txt);
    if (!/ leite /.test(n) || / distribuic| entrega de leite para| cotas? de leite para /.test(n)) return null;
    if (!/ (recebid[oa]s?|receb\w*|coleta\w*|produtor\w*|litros?|quanto|quantos|resumo|relatorio|pdf|pagar|pagamento|valor|semana|quinzena|mes|hoje|cabra|resfriador|cedoca|\d{1,2}a|1ª|2ª|primeira|segunda|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro) /.test(n)) return null;
    const base = String(hoje || ymd(new Date())).slice(0, 10), [y0, m0] = base.split('-').map(Number);
    let kind = / semana /.test(n) ? 'semana' : / (mes|mensal) /.test(n) ? 'mes' : 'quinzena', anchor = base;
    const mi = MESES.findIndex(m => n.includes(' ' + m + ' '));
    if (mi >= 0) {
      const ano = Number((n.match(/ (20\d\d) /) || [])[1]) || (mi + 1 > m0 ? y0 - 1 : y0);
      const seg = / (2ª|2a|segunda|2) quinzena /.test(n), pri = / (1ª|1a|primeira|1) quinzena /.test(n);
      if (pri || seg) { kind = 'quinzena'; anchor = `${ano}-${pad(mi + 1)}-${seg ? '16' : '01'}`; }
      else { kind = / quinzena /.test(n) ? 'quinzena' : 'mes'; anchor = `${ano}-${pad(mi + 1)}-01`; }
    } else {
      if (/ (2ª|2a|segunda) quinzena /.test(n)) anchor = `${base.slice(0, 7)}-16`;
      else if (/ (1ª|1a|primeira) quinzena /.test(n)) anchor = `${base.slice(0, 7)}-01`;
      if (/ (passad[oa]|anterior|ultim[oa]) /.test(n)) anchor = shift(kind, anchor, -1);
    }
    return {kind, anchor, pdf: / (pdf|relatorio|imprimir|documento) /.test(n)};
  }
  const kindNome = k => k === 'mes' ? 'mês' : k;
  /** O resumo em frase (a mesma do botão 📋 Resumo da tela). */
  function frase(p, s) {
    if (!s.ds.length) return `Nenhum leite lançado ${p.kind === 'mes' ? 'no mês' : 'na ' + p.kind} (${p.short}).`;
    return `${L(s.litros)} L recebidos em ${s.ds.length} dia${s.ds.length === 1 ? '' : 's'} (${p.short}), ${money(s.valor)} a pagar, ${s.entregaram} de ${s.ativos} produtores entregaram.`;
  }
  function texto(nome, p, s, md = true) {
    const b = t => md ? `*${t}*` : t;
    const top = s.rows.filter(x => x.litros > 0).sort((a, b2) => b2.litros - a.litros).slice(0, 5);
    return [`🥛 ${b(nome || 'RECEBIMENTO DE LEITE')}`, `📅 ${p.label}`, '', `Leite recebido: ${b(L(s.litros) + ' L')} em ${s.ds.length} dia(s)`, `A pagar: ${b(money(s.valor))}`, `Produtores que entregaram: ${s.entregaram} de ${s.ativos}`, s.ds.length ? `Média por dia: ${L(s.litros / s.ds.length)} L` : '', '', '🏆 Maiores entregas:', ...top.map((x, i) => `${i + 1}. ${x.p.nome} — ${L(x.litros)} L`)].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  }

  const API = {norm, ef, fv, num, L, money, pad, ymd, parse, addDays, dBR, dm, MES, lastDay, qKey, isLeiteGroup, period, shift, producers, days, priceFor, summarize, lerPedido, kindNome, frase, texto};
  if (typeof window !== 'undefined') window.leiteDados = API;
  globalThis.__leiteDados = API; // o Pepe do Telegram importa este arquivo direto (supabase/functions/telegram-bot/leite.ts)
})();
