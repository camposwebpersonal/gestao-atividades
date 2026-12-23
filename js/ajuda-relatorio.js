// Relatórios dentro do robozinho "PRECISA DE AJUDA?" (pedido do Ricardo em 13/12/2026).
// A pessoa escreve do jeito dela ("relatório de quebra molas", "pendentes da agricultura em novembro em PDF")
// e recebe ali mesmo, no chat: um resumo visual (números grandes, barra, os pedidos mais antigos) e o PDF
// do próprio site, com o timbre da Prefeitura (gerarPdfDemanda / gerarPdf, sem mudar os geradores).
// A leitura da frase é a mesma do bot do Telegram: js/bot-periodo.js é gerado de
// supabase/functions/telegram-bot/periodo.ts por tools/robo-periodo.mjs.
// Acesso: só os grupos que o login da pessoa abre (lista vem de ajudaRobo._acesso()).
import {lerPeriodo, lerFiltros, lerFormato, acharAlvo, palavrasChave, norm, br, filtrosLabel, lerCondicoes, condicoesLabel} from './bot-periodo.js?v=efa5ca94';

const W = globalThis;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const S = () => W.S || {};
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const dia = v => { if (!v) return ''; const s = String(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; const d = new Date(s); return Number.isNaN(d.valueOf()) ? '' : isoLocal(d); };
const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => isoLocal(new Date());
const diasEntre = (a, b) => Math.max(0, Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5));
const feito = r => Number(r?.concluded) === 1 || norm(r?.status) === 'concluido';
const extra = g => { const e = g?.extra_fields; if (!e) return {}; if (typeof e === 'string') { try { return JSON.parse(e) || {}; } catch (_) { return {}; } } return e; };

// ── o que a pessoa pode ver ───────────────────────────────────
function acesso() {
  try { return W.ajudaRobo?._acesso?.() || {grupos: [], secretarias: [], atual: null, atualSec: null}; }
  catch (_) { return {grupos: [], secretarias: [], atual: null, atualSec: null}; }
}

// ── entender o pedido ─────────────────────────────────────────
const FORTE = / (relatorios?|pdf|resumo|balanco|panorama|levantamento|estatisticas?|quantos|quantas|numeros|imprimir|impressao) /;
const SITUACAO = / (pendentes?|aguardando|em aberto|abertos?|atrasad[oa]s?|vencid[oa]s?|conclu[a-z]*|finalizad[oa]s?|resolvid[oa]s?|em andamento) /;
const COMO = /^ (como|onde|aonde|cade|qual|quais|o que|pra que|para que|tem como|da pra|e possivel|posso|consigo) /;
const AQUI = / (aqui|daqui|deste grupo|desse grupo|neste grupo|nesse grupo|desta tela|dessa tela|desta pagina|desta secretaria|dessa secretaria) /;
const GERAL = / (geral|visao geral|todos os grupos|todas as secretarias|de todos|de todas|completo de tudo) /;
const CONTAS = / (contas?|faturas?|boletos?|agua e luz|energia) /;
const CONTA_SIT = / (pagas?|pagos?|quitad[oa]s?|a pagar|pendentes?|em aberto|nao pag[oa]s?|vencid[oa]s?|atrasad[oa]s?) /;
const ESTOQUE = / (estoque|almoxarifado|requisicoes?) /;
// Seguros: vigência das apólices (grupo SEGUROS do Controle de Contas). "PDF dos seguros vencidos" (Ricardo, 15/12/2026).
const SEGURO = / (seguros?|apolices?|vigencias? (dos?|das?) (seguros?|apolices?|veiculos?|carros?|frota)|segurad[oa]s?) /;
// Contratos: vigência das licitações ("contratos vencidos", 15/12/2026).
const CONTRATO = / (contratos?|licitac(ao|oes)|atas? de registro) /;
// Multas: o prazo de cada multa em aberto no Controle de Multas ("multas vencidas", 15/12/2026).
const MULTA = / (multas?|infrac(ao|oes)|autuac(ao|oes)|notificac(ao|oes) de transito) /;
const SEG_CONTA = / (contas?|faturas?|boletos?|pag[oa]s?|a pagar|quitad[oa]s?|valor|valores|gastos?|custos?) /;

/** Lê a frase. Devolve null quando não é pedido de relatório. */
export function entender(texto, now = Date.now()) {
  const n = ' ' + norm(texto) + ' ';
  const forte = FORTE.test(n);
  const ac = acesso();
  const per = lerPeriodo(texto, now);
  const {f} = lerFiltros(texto);
  const fmt = lerFormato(texto);
  let alvo = null;
  if (AQUI.test(n) && ac.atual) alvo = {grupos: [ac.atual], tipo: 'grupo'};
  else if (AQUI.test(n) && ac.atualSec) alvo = {sec: ac.atualSec, tipo: 'sec'};
  else if (GERAL.test(n)) alvo = {tipo: 'geral'};
  else {
    const r = acharAlvo(texto, ac.grupos, ac.secretarias);
    if (r.secretaria) alvo = {sec: r.secretaria.id, tipo: 'sec'};
    else if (r.grupos.length) alvo = {grupos: r.grupos.map(g => g.id), tipo: r.grupos.length > 1 ? 'escolher' : 'grupo'};
  }
  // Contas: "relatório das contas pagas e a pagar de Henrique Dias" vira o relatório de contas com o PDF no chat.
  const contas = CONTAS.test(n) && !!ac.contas && (forte || CONTA_SIT.test(n)) && !(alvo && alvo.tipo !== 'geral' && !forte);
  // 📍 Cuidado por bairro da Secretaria da Mulher (23/12/2026): "atendimentos da mulher por bairro", "mapa do cuidado em pdf".
  const mulherBairro = W.mbPepeLer?.(texto);
  if (mulherBairro) return {texto, per, f, fmt: mulherBairro.pdf ? 'p' : fmt, alvo: null, contas: false, mulherBairro, palavras: palavrasChave(texto)};
  // 💬 Pergunta de valor (23/12/2026): "qual o valor do aluguel da casa da juventude?", "luz de agosto de 2026 do conselho tutelar".
  const pq = gruposCompleto().length && W.contasCompleto.lerPergunta ? W.contasCompleto.lerPergunta(texto, hoje()) : null;
  if (pq) { const gs = gruposCompleto(), r = W.contasCompleto.responder({secs: gs, gids: gs.map(g => g.id), items: S().items || [], subitems: S().subitems || [], contas: S().contas || [], hoje: hoje()}, pq);
    if (r) return {texto, per, f, fmt, alvo: null, contas: false, valorConta: {q: pq, r}, palavras: palavrasChave(texto)}; }
  // 📊 Relatório completo (23/12/2026): "relatório completo das contas", "relatório geral das contas pagas e a pagar de 2025 da saúde".
  const completo = gruposCompleto().length ? W.contasCompleto.lerPedido(texto, hoje()) : null;
  if (completo) return {texto, per, f, fmt, alvo: null, contas: false, completo, palavras: palavrasChave(texto)};
  // Fichas dos locais: "PDF dos relógios dos prédios", "ficha dos locais da saúde", "qual o relógio do matadouro novo".
  const gFichas = gruposFichas();
  const fichas = gFichas.length ? W.fichasLocais.acharPeloNome(texto, {secs: gFichas, gids: gFichas.map(g => g.id), items: S().items || [], subitems: S().subitems || []}) || W.fichasLocais.lerPedido(texto) : null;
  if (fichas) return {texto, per, f, fmt, alvo: null, contas: false, fichas, palavras: palavrasChave(texto)};
  // Recebimento de Leite (CEDOCA): "leite da quinzena", "quanto leite recebemos esta semana", "PDF do leite de novembro".
  const leite = !contas && gruposLeite().length ? W.leiteDados.lerPedido(texto, hoje()) : null;
  if (leite) return {texto, per, f, fmt, alvo: null, contas: false, leite, palavras: palavrasChave(texto)};
  const estoque = !contas && ESTOQUE.test(n) && forte && gruposEstoque().length > 0;
  if (estoque) return {texto, per, f, fmt, alvo: null, contas: false, estoque: true, palavras: palavrasChave(texto)};
  if (!contas && ehPedidoSeguro(texto, n, forte, alvo)) return {texto, per, f, fmt, alvo: null, contas: false, seguros: true, palavras: palavrasChave(texto)};
  if (ehPedidoMulta(texto, n, forte)) return {texto, per, f, fmt, alvo: null, contas: false, seguros: true, multas: true, palavras: palavrasChave(texto)};
  if (!contas && ehPedidoContrato(texto, n, forte)) return {texto, per, f, fmt, alvo: null, contas: false, seguros: true, contratos: true, palavras: palavrasChave(texto)};
  // "poços não pagos", "cemitérios com luz desligada": filtro do próprio grupo também é pedido de relatório.
  const temCond = !!(alvo && alvo.grupos?.length === 1 && condsDo(texto, alvo.grupos[0]).length);
  if (!forte && !contas && !temCond && !(alvo && (per || SITUACAO.test(n)))) return null;
  if (COMO.test(n) && !alvo && !contas) return null; // "como gerar o PDF": a ajuda do site explica
  return {texto, per, f, fmt, alvo, contas, palavras: palavrasChave(texto)};
}


// ── condições pelos campos do grupo ("perfurados e não pagos", "luz desligada", "sem seguro") ──
// O pedido vira condições sobre os campos de situação do próprio grupo, com os nomes do sistema,
// e todas valem juntas (E). Assim "não pagos" nunca mais vira "os que aguardam" (Ricardo, 13/12/2026).
const ehPocos = g => !!g && (g.controle_pocos == 1 || extra(g).controle_pocos == 1);
const grupoDe = gid => (S().secs || []).find(x => x.id === gid);
function opcoesTpl(t) {
  let o = t?.options;
  for (let k = 0; k < 3 && typeof o === 'string'; k++) { try { o = JSON.parse(o); } catch (_) { break; } }
  return Array.isArray(o) ? [...new Set(o.map(v => String(v ?? '').trim()).filter(Boolean))] : [];
}
/** Campos de escolha do grupo (combobox/caixinhas) e, nos poços, os filtros da tela de poços. */
export function camposDo(gid) {
  const out = [], vistos = new Set();
  if (ehPocos(grupoDe(gid)) && W.pocosFiltroInfo) W.pocosFiltroInfo(gid).campos.forEach(c => { out.push(c); vistos.add(norm(c.rotulo)); });
  for (const t of (S().fieldTemplates || []).filter(t => t.atividade_id === gid && /combobox|checkbox|select|radio/.test(String(t.field_type || '')))) {
    const k = norm(t.field_name), valores = opcoesTpl(t);
    if (!k || vistos.has(k) || valores.length < 2 || valores.length > 30) continue;
    vistos.add(k); out.push({key: 'ef:' + t.field_name, rotulo: t.field_name, valores});
  }
  return out;
}
const valoresDe = (gid, rec, key) => {
  if (ehPocos(grupoDe(gid)) && W.pocosFiltroInfo && !key.startsWith('ef:')) { if (!rec.item_id) return []; const v = W.pocosFiltroInfo(gid).valor(rec, key); return v ? [String(v)] : []; } // só o poço (subitem) tem essas situações
  return W.reportFilters?.fieldValues ? W.reportFilters.fieldValues(rec, key) : [];
};
export const condsDo = (texto, gid) => texto ? lerCondicoes(texto, camposDo(gid)) : [];
/** Só os itens/subitens que batem com TODAS as condições. Subitem sem o campo herda do item. */
export function filtrarCond(gid, items, subs, conds) {
  if (!conds.length) return {items, subs};
  const bate = (rec, c) => { const vs = valoresDe(gid, rec, c.key); return vs.length ? vs.some(v => c.valores.some(x => norm(x) === norm(v))) : null; };
  const doItem = new Map(items.map(i => [i.id, conds.map(c => bate(i, c))]));
  const subOk = s => conds.every((c, k) => { const r = bate(s, c); return r === null ? doItem.get(s.item_id)?.[k] === true : r; });
  const keptSubs = subs.filter(subOk), comSub = new Set(keptSubs.map(s => s.item_id));
  const keptItems = items.filter(i => doItem.get(i.id).every(r => r === true) || comSub.has(i.id));
  const ids = new Set(keptItems.map(i => i.id));
  return {items: keptItems, subs: keptSubs.filter(s => ids.has(s.item_id))};
}
/** Linha do filtro com os nomes do sistema: período, condições e o resto (responsável, palavra…). */
function rotuloFiltro(p, conds, f) {
  return [p.per && p.per.code !== 'tudo' ? 'Período: ' + p.per.label : '', condicoesLabel(conds), filtrosLabel(f)].filter(Boolean).join(' · ');
}
// Com condições do grupo, a situação genérica ("os que aguardam") sai — só "atrasados" continua valendo.
const semSitSe = (f, conds) => conds.length && f?.sit && f.sit !== 'late' ? (({sit, ...r}) => r)(f) : (f || {});

// ── números ───────────────────────────────────────────────────
function situacao(item, subs, hj) {
  const done = subs.length ? subs.every(feito) : feito(item);
  const venc = r => !feito(r) && dia(r.deadline_date) && dia(r.deadline_date) < hj;
  const late = !done && (venc(item) || subs.some(venc));
  return {done, late};
}
export function contar(gids, per, f, texto = '') {
  const set = new Set(gids), hj = hoje();
  let items = (S().items || []).filter(i => set.has(i.atividade_id));
  const ids = new Set(items.map(i => i.id));
  let subs = (S().subitems || []).filter(s => ids.has(s.item_id));
  const filters = per && per.from && per.to ? {periodo: 'datas', de: per.from, ate: per.to, base: 'lancamento'} : null;
  if (filters && W.reportFilters?.applyFilters) ({items, subitems: subs} = W.reportFilters.applyFilters(items, subs, filters));
  // Condições por grupo (cada grupo tem seus campos).
  const condsPor = new Map();
  if (texto) {
    const its = [], sbs = [];
    for (const gid of gids) {
      const conds = condsDo(texto, gid); condsPor.set(gid, conds);
      const mi = items.filter(i => i.atividade_id === gid), mids = new Set(mi.map(i => i.id));
      const r = filtrarCond(gid, mi, subs.filter(s => mids.has(s.item_id)), conds);
      its.push(...r.items); sbs.push(...r.subs);
    }
    items = its; subs = sbs;
  }
  const fDo = gid => semSitSe(f, condsPor.get(gid) || []);
  const subsDe = new Map();
  subs.forEach(s => { const l = subsDe.get(s.item_id) || []; l.push(s); subsDe.set(s.item_id, l); });
  const nomeG = new Map((S().secs || []).map(g => [g.id, g.name]));
  let lista = items.map(i => {
    const st = situacao(i, subsDe.get(i.id) || [], hj);
    const d = dia(i.start_date) || dia(i.created_at);
    return {i, ...st, d, fim: dia(i.conclusion_date), g: i.atividade_id, gn: nomeG.get(i.atividade_id) || ''};
  });
  lista = lista.filter(x => { const sit = fDo(x.g).sit; return sit === 'pend' || sit === 'doing' ? !x.done : sit === 'late' ? x.late : sit === 'done' ? x.done : true; });
  if (f?.resp) { const r = norm(f.resp); lista = lista.filter(x => norm(JSON.stringify(x.i.responsaveis ?? '')).includes(r)); }
  if (f?.busca) { const b = norm(f.busca); lista = lista.filter(x => norm([x.i.description, x.i.observacao, JSON.stringify(x.i.extra_fields ?? '')].join(' ')).includes(b)); }
  const total = lista.length, done = lista.filter(x => x.done).length, late = lista.filter(x => x.late).length;
  const conds = [...condsPor.values()].flat();
  return {lista, total, done, late, wait: total - done, pct: total ? Math.round(done / total * 100) : 0, filters, hj, subs, condsPor, conds};
}

// ── pedidos guardados (os botões apontam para eles) ───────────
const pedidos = new Map();
let seq = 0;
const guardar = p => { const k = 'r' + (++seq); pedidos.set(k, p); return k; };

function nomeSec(id) { return (S().secretarias || []).find(s => s.id === id)?.name || ''; }
function nomeGrupo(id) { return (S().secs || []).find(g => g.id === id)?.name || ''; }
function textoPeriodo(per) { return per && per.code !== 'tudo' && per.label ? per.label : 'Todo o período'; }

function escolhaHtml(texto, opcoes, nota = '') {
  return `<div class="ajr-res ajr-res--ask"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📊</span><div><small>RELATÓRIO</small><h4>${esc(texto)}</h4></div></div>
    ${nota ? `<p>${nota}</p>` : ''}<div class="ajr-quick">${opcoes.join('')}</div></div>`;
}
const opc = (k, attrs, rotulo) => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="alvo" data-k="${k}" ${attrs}>${rotulo}</button>`;

/** "De qual lugar?" com os lugares mais prováveis. */
function perguntarLugar(p, aviso = '') {
  const ac = acesso(), k = guardar(p), out = [];
  if (ac.atual) out.push(opc(k, `data-g="${esc(ac.atual)}"`, `📁 ${esc(nomeGrupo(ac.atual))} <small>(esta tela)</small>`));
  if (ac.atualSec) out.push(opc(k, `data-s="${esc(ac.atualSec)}"`, `🏛️ ${esc(nomeSec(ac.atualSec))}`));
  const contagem = new Map();
  (S().items || []).forEach(i => contagem.set(i.atividade_id, (contagem.get(i.atividade_id) || 0) + 1));
  ac.grupos.filter(g => g.id !== ac.atual).sort((a, b) => (contagem.get(b.id) || 0) - (contagem.get(a.id) || 0)).slice(0, 5)
    .forEach(g => out.push(opc(k, `data-g="${esc(g.id)}"`, `📁 ${esc(g.name)}`)));
  if (ac.grupos.length > 1) out.push(opc(k, 'data-all="1"', '🏠 Visão geral (todos os meus grupos)'));
  if (!out.length) return {html: `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🔒</span><div><small>RELATÓRIO</small><h4>Você ainda não tem grupos para relatório</h4></div></div><p>Peça a quem administra o sistema para liberar os grupos que você acompanha.</p></div>`};
  return {html: escolhaHtml('De qual lugar você quer o relatório?', out,
    (aviso ? aviso + ' ' : '') + 'Toque numa opção ou escreva o nome do grupo ou da secretaria. Pode dizer também o período, por ex. <b>“deste mês”</b> ou <b>“em novembro”</b>.')};
}

// ── quando o nome não bate com nenhum grupo (Ricardo, 15/12/2026: "seguros" não achado foi falha grave) ──
// Em vez de só listar grupos, diz onde procurou e oferece o que mais se parece: os grupos onde a palavra aparece
// nos lançamentos e cadastros, os nomes parecidos ("seguross", "licitaçao") e os relatórios de vigência.
const dist = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const m = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = m[0]; m[0] = i; for (let j = 1; j <= b.length; j++) { const t = m[j]; m[j] = Math.min(m[j] + 1, m[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return m[b.length]; };
const textoDe = r => norm([r.description, ...Object.values(extra(r)).filter(v => v != null && typeof v !== 'object')].join(' '));
/** Onde as palavras aparecem: [{g, n}] dos grupos do login, o que tem mais primeiro. */
export function ondeTem(palavras) {
  const ac = acesso(), ws = (palavras || []).map(norm).filter(w => w.length > 2);
  if (!ws.length) return [];
  const meus = new Map(ac.grupos.map(g => [g.id, g])), doItem = new Map(), conta = new Map();
  const bate = t => ws.every(w => t.includes(w));
  for (const i of S().items || []) { if (!meus.has(i.atividade_id)) continue; doItem.set(i.id, i.atividade_id); if (bate(textoDe(i))) conta.set(i.atividade_id, (conta.get(i.atividade_id) || 0) + 1); }
  for (const x of S().subitems || []) { const g = doItem.get(x.item_id); if (g && bate(textoDe(x))) conta.set(g, (conta.get(g) || 0) + 1); }
  // nome do grupo ou da secretaria parecido ("seguross", "licitaçao")
  for (const g of ac.grupos) {
    const nw = norm(g.name + ' ' + (g.secName || '')).split(' ').filter(w => w.length > 2);
    if (ws.every(w => nw.some(x => x === w || x.startsWith(w) || (w.length > 4 && dist(w, x) <= (w.length > 7 ? 2 : 1))))) conta.set(g.id, (conta.get(g.id) || 0) + 1000);
  }
  return [...conta].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({g: meus.get(id), n: n % 1000, nome: n >= 1000}));
}
function naoAchei(p) {
  // as palavras como a pessoa escreveu ("oxigênio", e não "oxigenio")
  const quer = new Set(p.palavras.map(norm)), pal = String(p.texto || '').split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(w => quer.has(norm(w))).join(' ') || p.palavras.join(' ');
  if (!pal) return perguntarLugar(p, '');
  const k = guardar(p), achou = ondeTem(p.palavras).slice(0, 6);
  const out = achou.map(x => opc(k, `data-g="${esc(x.g.id)}"`, `📁 ${esc(x.g.name)}${x.n ? ` <small>(${plural(x.n, 'registro', 'registros')} com “${esc(pal)}”)</small>` : ''}`));
  const vig = [];
  // nas contas (o Controle de Contas não entra na lista de grupos de trabalho)
  if (acesso().contas) {
    const cg = new Set((S().secs || []).filter(g => ehContas(g) && pode(g)).map(g => g.id)), ws = p.palavras.map(norm).filter(w => w.length > 2);
    const n = ws.length ? (S().items || []).filter(i => cg.has(i.atividade_id) && ws.every(w => textoDe(i).includes(w))).length : 0;
    if (n) vig.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc('relatório das contas de ' + pal)}">🧾 Contas de ${esc(pal)} <small>(${plural(n, 'local', 'locais')})</small></button>`);
  }
  if (gruposSeguro().length) vig.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="PDF dos seguros vencidos">🛡️ Seguros vencidos</button>`);
  if (gruposContrato().length) vig.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="PDF dos contratos vencidos">📑 Contratos vencidos</button>`);
  if (gruposMulta().length) vig.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="PDF das multas vencidas">🚦 Multas vencidas</button>`);
  if (gruposLeite().length) vig.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="leite recebido nesta quinzena">🥛 Leite da quinzena</button>`);
  const onde = 'nos nomes dos grupos e das secretarias, nos lançamentos e cadastros, nas contas, nos seguros, nos contratos, nas multas e no leite recebido';
  if (!out.length && !vig.some(v => v.includes('🧾'))) {
    return perguntarLugar(p, `Não achei <b>“${esc(pal)}”</b>. Procurei ${onde}.` + (vig.length ? `</p><div class="ajr-quick">${vig.join('')}</div><p class="ajr-small">` : ''));
  }
  return {html: escolhaHtml(achou.some(x => x.nome) ? 'É um destes lugares?' : `Achei “${pal}” nestes lugares. Qual você quer?`, [...out, ...vig],
    `Procurei <b>“${esc(pal)}”</b> ${onde}. Toque numa opção ou escreva o nome do grupo.`)};
}

/** Ponto de entrada do robô: devolve {html, after} ou null. */
export function responder(texto) {
  const p = entender(texto);
  if (!p) return null;
  if (p.mulherBairro) return mulherBairroRel(p);
  if (p.valorConta) return valorContaRel(p);
  if (p.completo) return completoRel(p);
  if (p.fichas) return fichasRel(p);
  if (p.contas) return contasRel(p);
  if (p.estoque) return estoqueRel(p);
  if (p.leite) return leiteRel(p);
  if (p.seguros) return segurosRel(p);
  if (!p.alvo) return naoAchei(p);
  if (p.alvo.tipo === 'escolher') {
    const k = guardar(p);
    return {html: escolhaHtml('Achei mais de um grupo. Qual deles?', p.alvo.grupos.slice(0, 6).map(id => {
      const g = acesso().grupos.find(x => x.id === id);
      return opc(k, `data-g="${esc(id)}"`, `📁 ${esc(g?.name || nomeGrupo(id))}${g?.secName ? ` <small>${esc(g.secName)}</small>` : ''}`);
    }))};
  }
  return montar(p);
}

/** Só o "📊 Pedir um relatório" (atalho), sem frase. */
export function inicio() {
  return perguntarLugar({texto: '', per: null, f: {}, fmt: null, alvo: null, palavras: []});
}

// ── o resumo na tela ──────────────────────────────────────────
function gruposDo(p) {
  const ac = acesso();
  if (p.alvo.tipo === 'grupo') return p.alvo.grupos.filter(id => ac.grupos.some(g => g.id === id));
  if (p.alvo.tipo === 'sec') return ac.grupos.filter(g => g.secId === p.alvo.sec).map(g => g.id);
  return ac.grupos.map(g => g.id);
}
function titulo(p, gids) {
  if (p.alvo.tipo === 'grupo') return nomeGrupo(gids[0]);
  if (p.alvo.tipo === 'sec') return nomeSec(p.alvo.sec) || 'Secretaria';
  return 'Visão geral dos seus grupos';
}
function frase(c, p) {
  const quando = p.per && p.per.code !== 'tudo' ? 'Nesse período, ' : 'Ao todo, ';
  if (!c.total) return `Não encontrei pedidos ${p.per && p.per.code !== 'tudo' ? 'nesse período' : 'aqui'}${filtroTexto(p, c, false) ? ' com esse filtro' : ''}.`;
  const partes = [];
  if (c.done) partes.push(plural(c.done, 'concluído', 'concluídos'));
  if (c.wait) partes.push(`${plural(c.wait, 'aguardando', 'aguardando')}${c.late ? `, ${c.late === 1 ? 'um deles' : `${c.late} deles`} com prazo vencido` : ''}`);
  return `${quando}${c.total === 1 ? 'foi' : 'foram'} <b>${plural(c.total, 'pedido', 'pedidos')}</b>: ${partes.join(' e ')}.`;
}
const kpi = (n, rot, tom) => `<div class="ajr-kpi ajr-kpi--${tom}"><b>${n.toLocaleString('pt-BR')}</b><span>${rot}</span></div>`;
const pill = x => x.done ? '<span class="ajr-pill ok">Concluído</span>' : x.late ? '<span class="ajr-pill late">Atrasado</span>' : '<span class="ajr-pill wait">Aguardando</span>';
const corta = (s, n = 70) => { s = String(s || '').replace(/\s+/g, ' ').trim() || '(sem descrição)'; return s.length > n ? s.slice(0, n - 1) + '…' : s; };

/** O filtro aplicado em palavras, com os nomes do sistema (vai no chat e no topo do PDF). */
function filtroTexto(p, c, comPeriodo = false) {
  const conds = c?.conds || [];
  const vistos = new Set(), uniq = conds.filter(x => { const t = x.rotulo + ':' + x.nomes.join('|'); if (vistos.has(t)) return false; vistos.add(t); return true; });
  const f = semSitSe(p.f, conds);
  return [comPeriodo && p.per && p.per.code !== 'tudo' ? 'Período: ' + p.per.label : '', condicoesLabel(uniq), filtrosLabel(f)].filter(Boolean).join(' · ');
}

// Pediu PDF: só uma linha curta e o PDF logo abaixo, sem o quadro do resumo antes (Ricardo, 14/12/2026: "diminuir a poluição visual").
// A resposta já é o cartão "Preparando o PDF…", que vira o cartão do arquivo quando o PDF fica pronto.
// "info" é uma linha só com o filtro e os números (o filtro sempre à vista, como no topo do PDF).
function avisoPdf(nome, info = '') {
  return `<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF</small><h4>Preparando o PDF de ${esc(nome)}…</h4></div></div>${info}<span class="ajr-typing" aria-label="Preparando"><i></i><i></i><i></i></span></div>`;
}
const infoPdf = (filtro, resto) => `<p class="ajr-rel-filtro ajr-pdf-info">${filtro ? `🎯 <b>Filtro:</b> ${esc(filtro)} · ` : ''}${resto}</p>`;
/** O primeiro PDF usa a própria mensagem da resposta (com a linha do filtro); os seguintes chegam em mensagens novas. */
function reusa(el, api, info = '') {
  let usado = !el;
  return {...api, say: h => { if (!usado) { usado = true; el._pdfInfo = info; return el; } return api.say(h); }};
}
function montar(p) {
  const gids = gruposDo(p);
  if (!gids.length) return perguntarLugar({...p, alvo: null}, 'Não achei grupos seus nesse lugar.');
  if (gids.length === 1 && ehPocos(grupoDe(gids[0])) && W.pocosFiltroInfo) return pocosRel(p, gids[0]);
  const c = contar(gids, p.per, p.f, p.texto);
  const k = guardar({...p, gids});
  const varios = gids.length > 1;
  const filtro = filtroTexto(p, c);
  const sub = [p.alvo.tipo === 'grupo' ? (acesso().grupos.find(g => g.id === gids[0])?.secName || '') : plural(gids.length, 'grupo', 'grupos'),
    textoPeriodo(p.per)].filter(Boolean).join(' · ');
  let html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📊</span><div><small>RELATÓRIO PRONTO</small><h4>${esc(titulo(p, gids))}</h4><p>${esc(sub)}</p></div></div>
    ${filtro ? `<p class="ajr-rel-filtro">🎯 <b>Filtro:</b> ${esc(filtro)}</p>` : ''}
    <p class="ajr-rel-frase">${frase(c, p)}</p>`;
  if (c.total) {
    html += `<div class="ajr-kpis">${kpi(c.total, 'no total', 'blue')}${kpi(c.done, 'concluídos', 'green')}${kpi(c.wait, 'aguardando', 'amber')}${kpi(c.late, 'atrasados', 'red')}</div>
      <div class="ajr-bar" role="img" aria-label="${c.pct}% concluído"><i style="width:${c.pct}%"></i></div><p class="ajr-bar-txt"><b>${c.pct}%</b> concluído</p>`;
    if (varios) {
      const por = new Map();
      c.lista.forEach(x => { const o = por.get(x.g) || {t: 0, w: 0, l: 0}; o.t++; if (!x.done) o.w++; if (x.late) o.l++; por.set(x.g, o); });
      const top = [...por.entries()].sort((a, b) => b[1].w - a[1].w || b[1].t - a[1].t);
      html += `<h5>📁 Por grupo</h5><ul class="ajr-rel-grupos">${top.slice(0, 8).map(([g, o]) => `<li><span class="ajr-rel-gn"><b>${esc(nomeGrupo(g))}</b><small>${plural(o.t, 'pedido', 'pedidos')} · ${o.w} aguardando${o.l ? ` · <em>${o.l} atrasado${o.l > 1 ? 's' : ''}</em>` : ''}</small></span>
        <span class="ajr-rel-gb"><button type="button" class="ajr-chip" data-rel="ver" data-k="${k}" data-g="${esc(g)}">📊 Ver</button><button type="button" class="ajr-chip" data-rel="pdf" data-k="${k}" data-g="${esc(g)}">📄 PDF</button></span></li>`).join('')}</ul>
        ${top.length > 8 ? `<p class="ajr-small">E mais ${plural(top.length - 8, 'grupo', 'grupos')} com pedidos.</p>` : ''}`;
    }
    const espera = c.lista.filter(x => !x.done).sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1).slice(0, 8);
    if (espera.length) html += `<h5>⏳ Aguardando · os mais antigos primeiro</h5><ul class="ajr-rel-list">${espera.map(x => `<li><span><b>${esc(corta(x.i.description))}</b><small>${varios ? esc(x.gn) + ' · ' : ''}${x.d ? `aberto em ${br(x.d)} · <strong>${plural(diasEntre(x.d, c.hj), 'dia', 'dias')}</strong>` : 'sem data'}</small></span>${pill(x)}</li>`).join('')}</ul>`;
    const feitos = c.lista.filter(x => x.done).sort((a, b) => ((b.fim || b.d || '') > (a.fim || a.d || '') ? 1 : -1)).slice(0, 5);
    if (feitos.length) html += `<h5>✅ Concluídos por último</h5><ul class="ajr-rel-list">${feitos.map(x => `<li><span><b>${esc(corta(x.i.description))}</b><small>${varios ? esc(x.gn) + ' · ' : ''}${x.fim ? `concluído em ${br(x.fim)}` : x.d ? `aberto em ${br(x.d)}` : ''}</small></span>${pill(x)}</li>`).join('')}</ul>`;
  }
  const acts = [];
  if (!varios && c.total) acts.push(`<button type="button" class="ajr-btn" data-rel="pdf" data-k="${k}" data-g="${esc(gids[0])}">📄 PDF com o timbre</button>`);
  if (!varios) acts.push(`<button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gids[0])}">📁 Abrir o grupo</button>`);
  if (p.per && p.per.code !== 'tudo') acts.push(`<button type="button" class="ajr-btn soft" data-rel="tudo" data-k="${k}">🗓️ Ver todo o período</button>`);
  if (acts.length) html += `<div class="ajr-actions">${acts.join('')}</div>`;
  if (varios && c.total) html += `<p class="ajr-small">${p.fmt === 'p' || p.fmt === 'a' ? 'Os PDFs chegam logo abaixo. ' : ''}Toque em <b>📄 PDF</b> ao lado de um grupo para receber o PDF dele com o timbre.</p>`;
  html += `<p class="ajr-small ajr-rel-dica">Dica: escreva também o período ou a situação. Ex.: <b>“pendentes de novembro”</b>.</p></div>`;
  const querPdf = p.fmt === 'p' || p.fmt === 'a';
  if (!c.total || !querPdf) return {html, after: null, dados: c};
  const info = infoPdf(filtro, `${esc(sub)} · <b>${plural(c.total, 'pedido', 'pedidos')}</b>`);
  const curto = avisoPdf(varios ? titulo(p, gids) : nomeGrupo(gids[0]), info);
  if (!varios) return {html: curto, after: (card, api) => pdf(k, gids[0], reusa(card, api, info)), dados: c};
  // Pediu PDF de vários grupos: entrega aqui mesmo os PDFs dos que têm pedidos (os 5 com mais pendências).
  const por = new Map();
  c.lista.forEach(x => { const o = por.get(x.g) || {t: 0, w: 0}; o.t++; if (!x.done) o.w++; por.set(x.g, o); });
  const alvos = [...por.entries()].sort((a, b) => b[1].w - a[1].w || b[1].t - a[1].t).map(([g]) => g);
  return {html: curto, dados: c, after: async (card, api0) => {
    const api = reusa(card, api0, info);
    for (const g of alvos.slice(0, 5)) await pdf(k, g, api);
    if (alvos.length > 5) api.say(`<div class="ajr-res ajr-res--info"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF</small><h4>Entreguei os 5 grupos com mais pedidos aguardando</h4></div></div><p>Os outros ${alvos.length - 5} têm o botão <b>📄 PDF</b> na lista acima.</p></div>`);
  }};
}


// ── poços: o resumo e o PDF da própria tela de poços, com os filtros dela ──
/** Poços que batem com o pedido (período pela data da perfuração + condições), na ordem da tela. */
export function pocosDoPedido(p, gid) {
  const info = W.pocosFiltroInfo(gid);
  const conds = condsDo(p.texto, gid);
  let wells = info.wells;
  if (p.per && p.per.from && p.per.to) wells = wells.filter(w => { const d = dia(w.start_date) || dia(w.created_at); return d && d >= p.per.from && d <= p.per.to; });
  const items = (S().items || []).filter(i => i.atividade_id === gid);
  const ok = new Set(filtrarCond(gid, items, wells, conds).subs.map(w => w.id));
  // Nos poços o lançamento é o poço: "pendentes"/"concluídos" sem condição vira pagamento, como na tela.
  const f = semSitSe(p.f, conds);
  let lista = wells.filter(w => ok.has(w.id));
  if (f.busca) { const b = norm(f.busca); lista = lista.filter(w => norm([w.description, w.responsaveis, w.observacao, JSON.stringify(w.extra_fields ?? '')].join(' ')).includes(b)); }
  if (f.resp) { const r = norm(f.resp); lista = lista.filter(w => norm(w.responsaveis).includes(r)); }
  return {info, conds, lista, f};
}
export function opcoesPocos(p, gid) {
  const {lista, conds, f} = pocosDoPedido(p, gid);
  return {quieto: true, wellIds: lista.map(w => w.id), incluirFotos: !/ sem fotos? /.test(' ' + norm(p.texto) + ' '),
    filtroLabel: [p.per && p.per.code !== 'tudo' ? 'Período: ' + p.per.label : '', condicoesLabel(conds), filtrosLabel({...f, sit: undefined})].filter(Boolean).join(' · ')};
}
function pocosRel(p, gid) {
  const {info, lista, conds, f} = pocosDoPedido(p, gid);
  const k = guardar({...p, gids: [gid]});
  const val = (w, key) => info.valor(w, key);
  const exec = lista.filter(w => val(w, 'status_perfuracao') === 'executada').length, sol = lista.length - exec;
  const pend = lista.filter(w => val(w, 'status_pagamento') === 'pendente').length, pago = lista.filter(w => val(w, 'status_pagamento') === 'pago').length;
  const filtro = [p.per && p.per.code !== 'tudo' ? 'Período: ' + p.per.label : '', condicoesLabel(conds), filtrosLabel({...f, sit: undefined})].filter(Boolean).join(' · ');
  const nome = w => [info.numero ? info.numero(w) : '', w.description || 'Local não informado'].filter(Boolean).join(' · ');
  const tag = w => val(w, 'status_pagamento') === 'pago' ? '<span class="ajr-pill ok">Pago</span>' : val(w, 'status_perfuracao') === 'executada' ? '<span class="ajr-pill wait">Pagamento pendente</span>' : '<span class="ajr-pill late">Solicitada</span>';
  let html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">💧</span><div><small>RELATÓRIO PRONTO</small><h4>${esc(nomeGrupo(gid))}</h4><p>${esc(textoPeriodo(p.per))}</p></div></div>
    <p class="ajr-rel-filtro">🎯 <b>Filtro:</b> ${esc(filtro || 'Todas as perfurações')}</p>
    <p class="ajr-rel-frase">${lista.length ? `${lista.length === 1 ? 'Entrou' : 'Entraram'} <b>${plural(lista.length, 'perfuração', 'perfurações')}</b> neste relatório.` : 'Nenhuma perfuração bate com esse pedido.'}</p>`;
  if (lista.length) {
    html += `<div class="ajr-kpis">${kpi(lista.length, 'no relatório', 'blue')}${kpi(exec, 'executadas', 'green')}${kpi(pend, 'pagamento pendente', 'amber')}${kpi(pago, 'pagas', 'green')}</div>`;
    if (sol) html += `<p class="ajr-small">${plural(sol, 'solicitada', 'solicitadas')} (a executar).</p>`;
    html += `<h5>💧 Perfurações</h5><ul class="ajr-rel-list">${lista.slice(0, 8).map(w => `<li><span><b>${esc(corta(nome(w)))}</b><small>${w.start_date ? br(dia(w.start_date)) : 'sem data'}${w.responsaveis ? ' · ' + esc(corta(w.responsaveis, 40)) : ''}</small></span>${tag(w)}</li>`).join('')}</ul>
      ${lista.length > 8 ? `<p class="ajr-small">E mais ${plural(lista.length - 8, 'perfuração', 'perfurações')} no PDF.</p>` : ''}`;
  }
  const acts = [];
  if (lista.length) acts.push(`<button type="button" class="ajr-btn" data-rel="pdf" data-k="${k}" data-g="${esc(gid)}">📄 PDF com o timbre</button>`);
  acts.push(`<button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gid)}">📁 Abrir os poços</button>`);
  html += `<div class="ajr-actions">${acts.join('')}</div><p class="ajr-small ajr-rel-dica">Dica: dá para juntar filtros. Ex.: <b>“poços executados e não pagos de novembro”</b>.</p></div>`;
  const querPdf = (p.fmt === 'p' || p.fmt === 'a') && lista.length;
  if (querPdf) {
    const info = infoPdf(filtro || 'Todas as perfurações', `<b>${plural(lista.length, 'perfuração', 'perfurações')}</b>`);
    return {html: avisoPdf(nomeGrupo(gid), info), dados: {total: lista.length, conds, lista}, after: (card, api) => pdf(k, gid, reusa(card, api, info))};
  }
  return {html, dados: {total: lista.length, conds, lista}, after: null};
}

// ── o PDF do site, entregue no chat ───────────────────────────
function demanda(g) {
  if (!g) return false;
  const e = extra(g);
  if (g.controle_pocos == 1 || e.controle_pocos == 1) return false;
  try { return W.modForSec?.(g) === 'atendimentos' || e.modulo === 'atendimentos'; } catch (_) { return e.modulo === 'atendimentos'; }
}
export function opcoes(p, gid) {
  const c = contar([gid], p.per, p.f, p.texto);
  const f = semSitSe(p.f, c.conds);
  const filtrado = !!(c.conds.length || f.sit || f.resp || f.busca);
  const scope = f.sit === 'done' ? 'concluidos' : f.sit === 'pend' || f.sit === 'doing' ? 'andamento' : 'todos';
  const label = filtroTexto(p, c, true);
  const itens = new Set(c.lista.map(x => x.i.id));
  return {scope, pickIds: filtrado ? itens : null, pickSubIds: c.conds.length ? new Set(c.subs.filter(s => itens.has(s.item_id)).map(s => s.id)) : null,
    filters: c.filters, filterLabel: label,
    includeSubitems: true, includeDone: true, includeNotes: true, showCreated: false, showUpdated: false,
    actCov: true, actResp: true, itemCov: true, itemResp: true, subResp: true};
}

/** Roda um gerador de PDF do site e devolve {blob, name} em vez de baixar o arquivo. */
export async function capturarCom(gerar) {
  const J = W.jspdf, Orig = J?.jsPDF;
  if (!Orig) throw new Error('jspdf');
  let cap = null;
  function Capt(...a) {
    const d = new Orig(...a);
    d.save = name => { cap = {blob: d.output('blob'), name: String(name || 'relatorio.pdf')}; return d; };
    return d;
  }
  Capt.prototype = Orig.prototype;
  Object.keys(Orig).forEach(key => { try { Capt[key] = Orig[key]; } catch (_) {} });
  Capt.API = Orig.API;
  J.jsPDF = Capt;
  try { await gerar(); }
  finally { if (J.jsPDF === Capt) J.jsPDF = Orig; }
  return cap;
}

/** Gera o PDF do grupo com o gerador do site e devolve {blob, name} sem baixar. */
export async function capturar(gid, opts) {
  const g = (S().secs || []).find(x => x.id === gid);
  if (!g) throw new Error('grupo');
  if (opts?.pocos) return capturarCom(() => W.gerarPdfPocos(gid, opts.pocos));
  return capturarCom(() => demanda(g) ? W.gerarPdfDemanda(gid, opts) : W.gerarPdf(gid, opts));
}

const urls = [];
function pdf(k, gid, api) {
  const p = pedidos.get(k);
  if (!p) return;
  const tentar = `<button type="button" class="ajr-btn" data-rel="pdf" data-k="${k}" data-g="${esc(gid)}">🔁 Tentar de novo</button><button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gid)}">📁 Abrir o grupo</button>`;
  const opts = ehPocos(grupoDe(gid)) && W.pocosFiltroInfo ? {pocos: opcoesPocos(p, gid)} : opcoes(p, gid);
  return entregar(api, nomeGrupo(gid), () => capturar(gid, opts), tentar, 'na tela do grupo');
}

/** Mostra "Preparando…" no chat, gera o PDF e troca pelo cartão do arquivo (Abrir / Baixar / Compartilhar). */
async function entregar(api, nome, gerar, tentar, onde) {
  const box = api.say(`<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF</small><h4>Preparando o PDF de ${esc(nome)}…</h4></div></div><span class="ajr-typing" aria-label="Preparando"><i></i><i></i><i></i></span></div>`);
  let cap = null, erro = null;
  try { cap = await gerar(); } catch (e) { erro = e; console.error('ajuda-relatorio', e); }
  const card = box.querySelector('.ajr-card') || box;
  const info = box._pdfInfo || '';
  if (!cap) {
    card.innerHTML = `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">⚠️</span><div><small>PDF</small><h4>Não consegui montar o PDF agora</h4></div></div>
      <p>${erro ? 'O gerador de PDF ainda não carregou. Espere alguns segundos e toque de novo.' : 'Nenhum PDF foi gerado.'} Você também pode gerar ${onde}, em <b>📄 PDF</b>.</p>
      <div class="ajr-actions">${tentar}</div></div>`;
    api.show?.(box);
    return;
  }
  const url = URL.createObjectURL(cap.blob);
  urls.push(url);
  while (urls.length > 12) URL.revokeObjectURL(urls.shift());
  const kb = Math.max(1, Math.round(cap.blob.size / 1024));
  const podeComp = (() => { try { return !!(navigator.canShare && navigator.canShare({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})]})); } catch (_) { return false; } })();
  card.innerHTML = `<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>PDF PRONTO</small><h4>Seu PDF de ${esc(nome)} está aqui</h4></div></div>${info}
    <div class="ajr-file"><span class="ajr-file-ic" aria-hidden="true">PDF</span><span class="ajr-file-txt"><b>${esc(cap.name)}</b><small>Com o timbre da Prefeitura · ${kb} KB</small></span></div>
    <div class="ajr-actions"><button type="button" class="ajr-btn" data-rel="ver">👁️ Ver o PDF</button><a class="ajr-btn soft" href="${url}" download="${esc(cap.name)}" data-rel-link="1">⬇️ Baixar</a>${podeComp ? `<button type="button" class="ajr-btn soft" data-rel="share" data-u="${urls.length - 1}">📤 Compartilhar</button>` : ''}</div></div>`;
  card._pdf = cap;
  api.show?.(box);
}

/** Cliques nos botões do relatório (o robô repassa os [data-rel]). */
export function click(btn, api) {
  const a = btn.dataset.rel, k = btn.dataset.k, g = btn.dataset.g;
  if (a === 'contas') { api.close(); setTimeout(() => api.contas?.(), 40); return; }
  if (a === 'abrir') { api.close(); setTimeout(() => W.openActivity?.(g), 40); return; }
  if (a === 'pdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return pdf(k, g, api); }
  if (a === 'spdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return segurosPdf(k, api); }
  if (a === 'cpdf' || a === 'epdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return a === 'cpdf' ? contasPdf(k, g, api) : estoquePdf(g, api); }
  if (a === 'mbpdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return mulherBairroPdf(k, api); }
  if (a === 'mbabrir') { api.close(); setTimeout(() => { const p = pedidos.get(k); W.mbAbrirPeriodo?.(p?.q || {}, p?.per); }, 40); return; }
  if (a === 'cmppdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return completoPdf(k, api); }
  if (a === 'cmpabrir') { api.close(); setTimeout(() => { const p = pedidos.get(k); W.abrirControleContas?.(p?.gid); setTimeout(() => W.ccSetModo?.(p?.gid, 'completo'), 120); }, 40); return; }
  if (a === 'fipdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return fichasPdf(k, api); }
  if (a === 'ltpdf') { btn.disabled = true; setTimeout(() => { btn.disabled = false; }, 1500); return leitePdf(g, btn.dataset.kind, btn.dataset.anchor, api); }
  if (a === 'pergunta') { const q = btn.dataset.q; if (q && api.ask) api.ask(q); return; }
  if (a === 'ver') {
    // Abre em outra aba (pdf.html, js/pdf-viewer.js) com o PDF guardado no aparelho: reabrir a aba mostra o PDF.
    const cap = btn.closest('.ajr-card')?._pdf;
    if (!cap) return;
    if (W.verPdf) return W.verPdf(cap.blob, cap.name);
    const u = URL.createObjectURL(cap.blob), l = document.createElement('a');
    l.href = u; l.download = cap.name; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    return;
  }
  if (a === 'share') {
    const cap = btn.closest('.ajr-card')?._pdf;
    if (cap && navigator.share) navigator.share({files: [new File([cap.blob], cap.name, {type: 'application/pdf'})], title: cap.name}).catch(() => {});
    return;
  }
  if (a === 'grupo') {
    // Chip "📊 Relatório" ao lado de um grupo encontrado na busca: relatório de todo o período.
    if (!g || !acesso().grupos.some(x => x.id === g)) return;
    api.me('📊 Relatório de ' + nomeGrupo(g));
    const r = montar({texto: '', per: null, f: {}, fmt: null, alvo: {grupos: [g], tipo: 'grupo'}, palavras: []});
    const box = api.say(r.html);
    if (r.after) r.after(box, api);
    return;
  }
  const p = pedidos.get(k);
  if (!p) return;
  let novo = null, eu = '';
  if (a === 'alvo') {
    if (btn.dataset.g) { novo = {...p, alvo: {grupos: [g], tipo: 'grupo'}}; eu = nomeGrupo(g); }
    else if (btn.dataset.s) { novo = {...p, alvo: {sec: btn.dataset.s, tipo: 'sec'}}; eu = nomeSec(btn.dataset.s); }
    else { novo = {...p, alvo: {tipo: 'geral'}}; eu = 'Visão geral'; }
  } else if (a === 'ver') { novo = {...p, alvo: {grupos: [g], tipo: 'grupo'}}; eu = 'Relatório de ' + nomeGrupo(g); }
  else if (a === 'tudo') { novo = {...p, per: null}; eu = 'Todo o período'; }
  if (!novo) return;
  api.me(eu);
  const r = montar(novo);
  const box = api.say(r.html);
  if (r.after) r.after(box, api);
}

// ── contas (água, luz, telefone…) ─────────────────────────────
const ehContas = g => !!(g && (g.controle_contas == 1 || g.controle_contas === true || extra(g).controle_contas || extra(g).modulo === 'contas'));
const pode = g => { try { return typeof W.userCanGroup === 'function' ? W.userCanGroup(g, 'acesso') === true : !!S().isAdmin; } catch (_) { return false; } };
function gruposContas() { return (S().secs || []).filter(g => g && g.id && ehContas(g) && pode(g)); }
// palavras que só descrevem o pedido (o resto é o lugar procurado: "Henrique Dias", "USF Centro"…)
const SO_PEDIDO = new Set(('relatorio relatorios pdf pdfs aqui chat conversa texto mensagem escrito resumo resumos balanco levantamento imprimir impressao me manda mande mandar envia envie gere gerar gera faz faca fazer quero queria preciso pode poderia por favor ver veja mostra mostre mostrar ' +
  'conta contas fatura faturas boleto boletos pagas paga pagos pago quitadas quitados quitada quitado pagar pendente pendentes aberto aberta abertos abertas vencida vencidas vencido vencidos atrasada atrasadas atrasado atrasados nao ' +
  'luz energia eletrica celpe neoenergia agua compesa aqua internet telefone telefonia ' +
  'de da do das dos e a o as os em no na nos nas com sem para pra pro por ao aos todas todos tudo toda todo ' +
  'deste desse desta dessa este esse esta essa neste nesse nesta nessa mes meses ano anos hoje ontem semana ultimo ultimos ultima ultimas passado passada atual inteiro inteira ' +
  'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro jan fev mar abr mai jun jul ago set out nov dez').split(' '));
const TIPOS = [[/ (luz|energia|eletrica|celpe|neoenergia) /, 'luz'], [/ (agua|compesa|aqua) /, 'agua'], [/ internet /, 'internet'], [/ (telefone|telefonia) /, 'telefon']];

function lerContas(p) {
  const n = ' ' + norm(p.texto) + ' ';
  const nn = n.replace(/ (a pagar|nao pag[oa]s?|em aberto) /g, ' __p__ ');
  const pend = /__p__| pendentes? | vencid[oa]s? | atrasad[oa]s? | abert[oa]s? /.test(nn);
  const pago = / (pagas?|pagos?|quitad[oa]s?) /.test(nn);
  const tiposDoSite = [...new Set((S().contas || []).map(c => c.tipo).filter(Boolean))];
  const tipoW = TIPOS.find(([re]) => re.test(n))?.[1] || '';
  const tipo = tipoW ? (tiposDoSite.find(t => norm(t).includes(tipoW)) || '') : '';
  const termos = norm(p.texto).split(' ').filter(w => w && !SO_PEDIDO.has(w) && !/^\d+$/.test(w) && w.length > 1);
  const per = p.per && p.per.code !== 'tudo' && p.per.from ? p.per : null;
  return {busca: termos.join(' '), pago: pago && !pend ? 'pago' : pend && !pago ? 'pendente' : '', tipo,
    de: per ? per.from.slice(0, 7) : '', ate: per ? per.to.slice(0, 7) : '', periodo: per ? per.label : '', titulo: termos.join(' ').toUpperCase()};
}
const real = v => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const kpiR = (v, rot, tom) => `<div class="ajr-kpi ajr-kpi--${tom}"><b>${esc(v)}</b><span>${rot}</span></div>`;

function contasRel(p) {
  const gs = gruposContas();
  if (!gs.length || typeof W.ccRelatorioDados !== 'function') {
    return {html: `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🔒</span><div><small>CONTAS</small><h4>${gs.length ? 'Ainda estou carregando as contas' : 'Seu login não abre o Controle de Contas'}</h4></div></div><p>${gs.length ? 'Espere alguns segundos e peça de novo.' : 'Peça a quem administra o sistema para liberar o Controle de Contas.'}</p></div>`};
  }
  const o = lerContas(p);
  const res = gs.map(g => ({g, d: W.ccRelatorioDados(g.id, o)})).filter(x => x.d.tot.qtd);
  const nomeQ = o.titulo || 'todas as contas';
  const sit = o.pago === 'pago' ? 'Só as pagas' : o.pago === 'pendente' ? 'Só as a pagar' : 'Pagas e a pagar';
  const sub = [sit, o.tipo ? `Contas de ${o.tipo}` : 'Todos os tipos', o.periodo || 'Todo o período'].join(' · ');
  if (!res.length) return {html: semContas(p, o, gs, nomeQ, sub)};
  const k = guardar({contas: true, o, gids: res.map(x => x.g.id)});
  const tot = res.reduce((a, x) => ({total: a.total + x.d.tot.total, pago: a.pago + x.d.tot.pago, qtd: a.qtd + x.d.tot.qtd}), {total: 0, pago: 0, qtd: 0});
  const pend = tot.total - tot.pago, pct = tot.total ? Math.round(tot.pago / tot.total * 100) : 0;
  const locais = res.flatMap(x => x.d.list.flatMap(s => s.com)).sort((a, b) => (b.total - b.pago) - (a.total - a.pago) || b.total - a.total);
  const fr = pend > 0.004 ? `Achei <b>${plural(tot.qtd, 'conta', 'contas')}</b> em ${plural(locais.length, 'local', 'locais')}: <b>${real(tot.pago)}</b> já pagos e <b>${real(pend)}</b> a pagar.`
    : `Achei <b>${plural(tot.qtd, 'conta', 'contas')}</b> em ${plural(locais.length, 'local', 'locais')}, somando <b>${real(tot.total)}</b>. Tudo pago ✨`;
  let html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🧾</span><div><small>RELATÓRIO DE CONTAS</small><h4>${esc(nomeQ)}</h4><p>${esc(sub)}</p></div></div>
    <p class="ajr-rel-frase">${fr}</p>
    <div class="ajr-kpis">${kpiR(real(tot.total), 'no total', 'blue')}${kpiR(real(tot.pago), 'pago', 'green')}${kpiR(real(pend), 'a pagar', pend > 0.004 ? 'amber' : 'green')}${kpiR(String(tot.qtd), 'contas', 'blue')}</div>
    <div class="ajr-bar" role="img" aria-label="${pct}% pago"><i style="width:${pct}%"></i></div><p class="ajr-bar-txt"><b>${pct}%</b> do valor já pago</p>
    <h5>📍 Por local</h5><ul class="ajr-rel-list">${locais.slice(0, 8).map(l => { const f = l.total - l.pago; const nPend = l.rows.filter(r => !(r.pago === true || r.pago === 'true' || r.pago === 1)).length;
      return `<li><span><b>${esc(l.local.description || 'Local')}</b><small>${plural(l.rows.length, 'conta', 'contas')} · ${real(l.total)}${f > 0.004 ? ` · ${plural(nPend, 'a pagar', 'a pagar')}: <strong>${real(f)}</strong>` : ''}</small></span>${f > 0.004 ? '<span class="ajr-pill wait">A pagar</span>' : '<span class="ajr-pill ok">Pago</span>'}</li>`; }).join('')}</ul>
    ${locais.length > 8 ? `<p class="ajr-small">E mais ${plural(locais.length - 8, 'local', 'locais')} no PDF.</p>` : ''}
    <div class="ajr-actions">${res.map(x => `<button type="button" class="ajr-btn" data-rel="cpdf" data-k="${k}" data-g="${esc(x.g.id)}">📄 PDF${res.length > 1 ? ' · ' + esc(x.g.name) : ' com o timbre'}</button>`).join('')}<button type="button" class="ajr-btn soft" data-rel="contas">🧾 Abrir Contas</button></div>
    <p class="ajr-small ajr-rel-dica">Dica: diga também o tipo e o período. Ex.: <b>“contas de luz a pagar de novembro”</b>.</p></div>`;
  const auto = p.fmt !== 't';
  if (auto) {
    const info = infoPdf('', `${esc(sub)} · <b>${plural(tot.qtd, 'conta', 'contas')}</b> · ${real(tot.pago)} pagos · ${real(pend)} a pagar`);
    return {html: avisoPdf(nomeQ, info), after: async (card, api0) => { const api = reusa(card, api0, info); for (const x of res.slice(0, 3)) await contasPdf(k, x.g.id, api); }};
  }
  return {html, after: null};
}

function semContas(p, o, gs, nomeQ, sub) {
  // procura locais com alguma das palavras, para sugerir
  const termos = o.busca ? o.busca.split(' ') : [];
  const items = new Set((S().items || []).filter(i => gs.some(g => g.id === i.atividade_id)).map(i => i.id));
  const locais = (S().subitems || []).filter(s => items.has(s.item_id) && s.parent_type !== 'subitem');
  const achados = termos.length ? locais.filter(l => { const t = norm(l.description); return termos.every(w => t.includes(w)); }) : [];
  const parecidos = termos.length && !achados.length ? locais.filter(l => termos.some(w => w.length > 2 && norm(l.description).includes(w))).slice(0, 6) : [];
  const filtrou = !!(o.pago || o.tipo || o.de);
  const chips = [];
  if (achados.length && filtrou) chips.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc('relatório de todas as contas de ' + o.busca)}">🧾 Todas as contas de ${esc(nomeQ)}</button>`);
  parecidos.forEach(l => chips.push(`<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc(`relatório das contas ${o.pago === 'pago' ? 'pagas ' : o.pago === 'pendente' ? 'a pagar ' : ''}de ${l.description}`)}">📍 ${esc(l.description)}</button>`));
  const h = achados.length ? `Achei ${plural(achados.length, 'local', 'locais')}, mas sem contas com esse filtro` : termos.length ? `Não achei contas de “${o.busca}”` : 'Não achei contas com esse filtro';
  const txt = achados.length ? `Locais: ${achados.slice(0, 6).map(l => `<b>${esc(l.description)}</b>`).join(' · ')}.` : `Procurei no nome dos locais, na secretaria, na conta contrato, no relógio, no endereço e nas observações das contas.`;
  return `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🧾</span><div><small>RELATÓRIO DE CONTAS</small><h4>${esc(h)}</h4><p>${esc(sub)}</p></div></div><p>${txt}</p>
    ${chips.length ? `<p>${parecidos.length ? 'Será um destes?' : 'Quer ver sem o filtro?'}</p><div class="ajr-quick">${chips.join('')}</div>` : ''}
    <div class="ajr-actions"><button type="button" class="ajr-btn soft" data-rel="contas">🧾 Abrir Contas</button></div></div>`;
}

function contasPdf(k, gid, api) {
  const p = pedidos.get(k);
  if (!p || !p.contas) return;
  const g = gruposContas().find(x => x.id === gid);
  if (!g) return;
  const nome = p.o.titulo ? `contas de ${p.o.titulo}` : g.name;
  const tentar = `<button type="button" class="ajr-btn" data-rel="cpdf" data-k="${k}" data-g="${esc(gid)}">🔁 Tentar de novo</button><button type="button" class="ajr-btn soft" data-rel="contas">🧾 Abrir Contas</button>`;
  return entregar(api, nome, () => capturarCom(() => W.ccRelatorioPdf(gid, {...p.o, quieto: true})), tentar, 'na tela de Contas');
}

// ── estoque ───────────────────────────────────────────────────
function gruposEstoque() {
  return (S().secs || []).filter(g => { if (!g?.id || !pode(g)) return false; try { return W.modForSec?.(g) === 'estoque' || g.controle_estoque == 1; } catch (_) { return g.controle_estoque == 1; } });
}
function estoqueRel(p) {
  const gs = gruposEstoque();
  const termos = norm(p.texto).split(' ').filter(w => w.length > 2 && !SO_PEDIDO.has(w) && !/^(estoque|almoxarifado|requisicoes?)$/.test(w));
  const alvo = termos.length ? gs.filter(g => termos.every(w => norm(g.name).includes(w))) : [];
  const lista = alvo.length ? alvo : gs;
  if (lista.length > 1) return {html: escolhaHtml('De qual estoque você quer o PDF?', lista.slice(0, 6).map(g => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="epdf" data-g="${esc(g.id)}">📦 ${esc(g.name)}</button>`))};
  const g = lista[0];
  return {html: `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📦</span><div><small>RELATÓRIO DE ESTOQUE</small><h4>${esc(g.name)}</h4></div></div><p class="ajr-rel-frase">Estou montando o PDF do estoque com o timbre. Ele chega logo abaixo.</p></div>`,
    after: (card, api) => estoquePdf(g.id, api)};
}
function estoquePdf(gid, api) {
  const g = gruposEstoque().find(x => x.id === gid);
  if (!g) return;
  const tentar = `<button type="button" class="ajr-btn" data-rel="epdf" data-g="${esc(gid)}">🔁 Tentar de novo</button><button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gid)}">📦 Abrir o estoque</button>`;
  return entregar(api, g.name, () => capturarCom(() => W.ceGerarPdf(gid)), tentar, 'na tela do estoque');
}

// ── vigências: seguros (apólices) e contratos (licitações) ───────────────────────────
/** Grupos de seguros que o login abre: do Controle de Contas (ou com SEGURO no nome) e com veículos com "Vigência". */
export function gruposSeguro() {
  const SV = W.segurosVig;
  if (!SV) return [];
  const gs = (S().secs || []).filter(g => g?.id && (ehContas(g) || /seguro/.test(norm(g.name))) && pode(g));
  if (!gs.length) return [];
  const ids = new Set(gs.map(g => g.id)), doItem = new Map((S().items || []).filter(i => ids.has(i.atividade_id)).map(i => [i.id, i.atividade_id])), com = new Set();
  for (const s of S().subitems || []) { const g = doItem.get(s.item_id); if (g && !com.has(g) && s.parent_type !== 'subitem' && SV.temVigencia(s)) com.add(g); }
  return gs.filter(g => com.has(g.id));
}
/** Grupos de contratos que o login abre: os que têm contratos (subitens dentro de subitens) com "Vigência" em data (a Licitação). */
export function gruposContrato() {
  const SV = W.segurosVig;
  if (!SV) return [];
  const gs = (S().secs || []).filter(g => g?.id && !ehContas(g) && pode(g));
  const ids = new Set(gs.map(g => g.id)), doItem = new Map((S().items || []).filter(i => ids.has(i.atividade_id)).map(i => [i.id, i.atividade_id])), conta = new Map();
  for (const s of S().subitems || []) { const g = doItem.get(s.item_id); if (g && s.parent_type === 'subitem' && SV.temVigencia(s)) conta.set(g, (conta.get(g) || 0) + 1); }
  return gs.filter(g => (conta.get(g.id) || 0) >= 3);
}
function ehPedidoSeguro(texto, n, forte, alvo) {
  if (!SEGURO.test(n) || SEG_CONTA.test(n)) return false;
  const SV = W.segurosVig;
  if (!SV || !(forte || SITUACAO.test(n) || SV.lerSituacao(texto) || / (apolices?|vigencias?|frotas?|veiculos?|carros?) /.test(n) || /^ *seguros? /.test(n))) return false;
  const gs = gruposSeguro();
  if (!gs.length) return false;
  // "veículos da educação sem seguro": é o campo SEGURO do próprio grupo, não as apólices.
  if (alvo?.tipo === 'grupo' && alvo.grupos.length === 1 && !gs.some(g => g.id === alvo.grupos[0]) && condsDo(texto, alvo.grupos[0]).length) return false;
  return true;
}
/** "contratos vencidos", "contratos a vencer nos próximos 60 dias", "vigência dos contratos da saúde". */
function ehPedidoContrato(texto, n, forte) {
  if (!CONTRATO.test(n)) return false;
  const SV = W.segurosVig;
  if (!SV || !(SV.lerSituacao(texto) || / vigencias? /.test(n) || (forte && / contratos? /.test(n)))) return false;
  return gruposContrato().length > 0;
}
/** Grupos do Controle de Multas que o login abre. */
/** Grupos de Recebimento de Leite (extra_fields.controle_leite) que o login pode abrir. */
export function gruposLeite() {
  if (!W.leiteDados || !W.leiteVig) return [];
  return (S().secs || []).filter(g => g?.id && pode(g) && W.leiteDados.isLeiteGroup(g));
}
function leiteRel(p) {
  const todos = gruposLeite(), nomeado = todos.filter(g => norm(p.texto).includes(norm(g.name))), gs = nomeado.length ? nomeado : todos, {kind, anchor} = p.leite;
  if (gs.length > 1) return {html: escolhaHtml('De qual recebimento de leite?', gs.slice(0, 6).map(g => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc('leite da ' + W.leiteDados.kindNome(kind) + ' ' + g.name)}">🥛 ${esc(g.name)}</button>`))};
  const g = gs[0], r = W.leiteVig.resumo(g.id, kind, anchor), LD = W.leiteDados;
  const top = r.s.rows.filter(x => x.litros > 0).sort((a, b) => b.litros - a.litros).slice(0, 5);
  const outros = [['semana', 'leite desta semana'], ['quinzena', 'leite desta quinzena'], ['mes', 'leite deste mês'], ['passada', `leite da ${LD.kindNome(kind)} passada`]]
    .filter(([k]) => k !== kind).map(([, q]) => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc(q)}">🗓️ ${esc(q[0].toUpperCase() + q.slice(1))}</button>`).join('');
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🥛</span><div><small>RECEBIMENTO DE LEITE · ${esc(r.p.label)}</small><h4>${esc(r.nome)}</h4></div></div>
    <p class="ajr-rel-frase">${esc(r.frase)}</p>
    <div class="ajr-kpis">${kpi(LD.L(r.s.litros) + ' L', 'recebidos', 'green')}${kpi(LD.money(r.s.valor), 'a pagar', 'amber')}${kpi(r.s.ds.length, r.s.ds.length === 1 ? 'dia de coleta' : 'dias de coleta', 'green')}${kpi(`${r.s.entregaram}/${r.s.ativos}`, 'produtores', 'green')}</div>
    ${top.length ? `<h5>🏆 Maiores entregas</h5><ul class="ajr-rel-list">${top.map(x => `<li><span><b>${esc(x.p.nome)}</b><small>${x.dias} dia${x.dias === 1 ? '' : 's'} · ${esc(LD.money(x.valor))}</small></span><span class="ajr-pill ok">${esc(LD.L(x.litros))} L</span></li>`).join('')}</ul>` : ''}
    <div class="ajr-actions"><button type="button" class="ajr-btn" data-rel="ltpdf" data-g="${esc(g.id)}" data-kind="${esc(kind)}" data-anchor="${esc(anchor)}">📄 PDF do leite · ${esc(r.p.short)}</button><button type="button" class="ajr-btn" data-rel="abrir" data-g="${esc(g.id)}">🥛 Abrir o Recebimento de Leite</button></div>
    <p>Quer ver outro período?</p><div class="ajr-quick">${outros}</div></div>`;
  return p.leite.pdf ? {html, after: (card, api) => leitePdf(g.id, kind, anchor, api)} : {html};
}
function leitePdf(gid, kind, anchor, api) {
  if (!W.leiteVig) return;
  const r = W.leiteVig.resumo(gid, kind, anchor);
  const tentar = `<button type="button" class="ajr-btn" data-rel="ltpdf" data-g="${esc(gid)}" data-kind="${esc(kind)}" data-anchor="${esc(anchor)}">🔁 Tentar de novo</button>`;
  return entregar(api, `leite · ${r.p.short}`, () => capturarCom(() => W.leiteVig.pdf(gid, kind, anchor)), tentar, 'na tela do Recebimento de Leite');
}
/** 📊 Relatório completo (js/contas-completo.js): os controles de contas de prédios que o login abre. */
// inclui os SEGUROS (parcelas a pagar) que o login abre: no Controle de contas aparece tudo que o financeiro paga
export function gruposCompleto() { const CC = W.contasCompleto; return CC ? gruposContas().filter(g => CC.ehControle(g) || CC.ehSeguros?.(g)) : []; }
// 📍 Cuidado por bairro da Secretaria da Mulher (js/mulher-bairros.js): os números no chat e o PDF com o timbre aqui mesmo.
function mulherBairroRel(p) {
  const q = p.mulherBairro, d = W.mbPepeDados(q, p.per), r = d.r;
  const k = guardar({mulherBairro: true, q, per: p.per, d});
  const top = r.bairros.slice(0, 8);
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📍</span><div><small>SECRETARIA DA MULHER · CUIDADO POR BAIRRO</small><h4>${esc(q.bairro || 'Todos os bairros e distritos')}</h4><p>${esc(d.filtros.join(' · '))}</p></div></div>
    <p class="ajr-rel-frase">${esc(W.mbFrase?.(r) || '')}</p>
    ${r.total ? `<div class="ajr-kpis">${kpiR(String(r.total), 'lançamentos', 'blue')}${kpiR(String(r.lugares), 'lugares', 'blue')}${kpiR(String(r.porTipo.bairro), 'na cidade', 'green')}${kpiR(String(r.sem), 'sem bairro', r.sem ? 'amber' : 'green')}</div>
    <h5>🏆 Lugares com mais lançamentos</h5><ul class="ajr-rel-list">${top.map(b => `<li><span><b>${esc(b.nome)}</b><small>${esc(Object.entries(b.cats).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([c, n]) => `${c}: ${n}`).join(' · '))}</small></span><em>${b.total}</em></li>`).join('')}</ul>` : ''}
    <div class="ajr-actions">${r.total ? `<button type="button" class="ajr-btn" data-rel="mbpdf" data-k="${k}">📄 PDF com o timbre</button>` : ''}<button type="button" class="ajr-btn soft" data-rel="mbabrir" data-k="${k}">🗺️ Abrir o mapa do cuidado</button></div>
    <p class="ajr-small ajr-rel-dica">Dica: <b>“mulheres do bairro Centro”</b>, <b>“atendimentos da mulher por distrito este ano”</b>, <b>“mapa do cuidado em pdf”</b>.</p></div>`;
  return r.total && p.fmt === 'p' ? {html, after: (card, api) => mulherBairroPdf(k, api)} : {html, after: null};
}
function mulherBairroPdf(k, api) {
  const p = pedidos.get(k);
  if (!p || !p.mulherBairro) return;
  const nome = p.q.bairro ? 'MULHER-BAIRRO-' + p.q.bairro : 'MULHER-CUIDADO-POR-BAIRRO';
  return entregar(api, 'cuidado por bairro', () => capturarCom(() => W.mbPdfLista(p.d.lista, {filtros: p.d.filtros, detalhe: !!p.q.bairro || p.d.lista.length <= 80, nome})), `<button type="button" class="ajr-btn" data-rel="mbpdf" data-k="${k}">🔁 Tentar de novo</button>`, 'na Secretaria da Mulher › 📍 Cuidado por bairro');
}
/** 💬 "qual o valor do aluguel da casa da juventude?": o valor lançado (último ou do mês pedido), com a situação, e o atalho do relatório. */
function valorContaRel(p) {
  const {q, r} = p.valorConta;
  const linhas = String(r.texto || '').split('\n').filter(Boolean);
  const pedRel = q.tipo || q.termos.length ? `relatório completo das contas${q.tipo ? ' de ' + q.tipo.toLowerCase() : ''}${r.sec ? ' da ' + r.sec.toLowerCase() : ' de ' + q.termos.join(' ')}${q.mes ? ' de ' + W.contasCompleto.MESES[q.mes - 1].toLowerCase() : ''}${q.ano ? ' de ' + q.ano : ''}` : '';
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">💬</span><div><small>CONTROLE DE CONTAS</small><h4>${esc(r.ok === false ? 'Achei mais de um lugar' : 'O valor lançado')}</h4></div></div>
    <ul class="ajr-rel-list">${linhas.map(l => `<li><span>${esc(l)}</span></li>`).join('')}</ul>
    ${r.muitos ? `<div class="ajr-quick">${r.muitos.slice(0, 6).map(n => `<button type="button" class="ajr-chip" data-rel="pergunta" data-q="${esc(`${p.texto} ${n}`.slice(0, 200))}">📍 ${esc(n)}</button>`).join('')}</div>` : ''}
    ${pedRel ? `<div class="ajr-actions"><button type="button" class="ajr-btn soft" data-rel="pergunta" data-q="${esc(pedRel)}">📊 Relatório completo disso</button></div>` : ''}
    <p class="ajr-small ajr-rel-dica">Pergunte assim: <b>“qual o valor da luz de agosto de 2026 do conselho tutelar?”</b> ou <b>“relatório de 22 de agosto a 14 de outubro de 2026 da luz da saúde”</b>.</p></div>`;
  return {html, after: null};
}
function completoRel(p) {
  const CC = W.contasCompleto, gs = gruposCompleto(), q = p.completo;
  const o = {secs: gs, gids: gs.map(g => g.id), items: S().items || [], subitems: S().subitems || [], contas: S().contas || [], hoje: hoje(), ano: q.ano, mes: q.mes, de: q.de, ate: q.ate, tipo: q.tipo, sit: q.sit, secBusca: q.secBusca};
  const d = CC.dados(o), s = CC.situacao(d), t = d.tot, falta = t.apagar + t.vencido, pct = t.total ? Math.round(t.pago / t.total * 100) : 0;
  const k = guardar({completo: true, o: {...o, sec: d.sec, secBusca: ''}, gid: gs[0]?.id});
  const outros = d.anos.filter(a => a !== d.ano).slice(0, 3).map(a => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc(`relatório completo das contas de ${a}`)}">📅 ${esc(a)}</button>`).join('');
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📊</span><div><small>RELATÓRIO COMPLETO DE CONTAS · ${esc(d.de || d.ate ? `${CC.br(d.de) || 'início'} a ${CC.br(d.ate) || CC.br(d.hoje)}` : d.ano)}</small><h4>${esc(s.titulo)}</h4><p>${esc(CC.filtrosTxt(d))}</p></div></div>
    ${d.secNaoAchada ? `<p class="ajr-small">Não achei a secretaria “${esc(d.secNaoAchada)}”; mostrei todas.</p>` : ''}
    <p class="ajr-rel-frase">${esc(s.frase)}</p>
    ${t.qtd ? `<div class="ajr-kpis">${kpiR(real(t.total), 'no ano', 'blue')}${kpiR(real(t.pago), 'pago', 'green')}${kpiR(real(falta), 'a pagar', falta > 0.004 ? 'amber' : 'green')}${kpiR(String(d.nPredios), 'prédios', 'blue')}</div>
    <div class="ajr-bar" role="img" aria-label="${pct}% pago"><i style="width:${pct}%"></i></div><p class="ajr-bar-txt"><b>${pct}%</b> do valor já pago</p>
    <h5>🏛️ Por secretaria</h5><ul class="ajr-rel-list">${d.secs.filter(g => g.qtd).sort((a, b) => b.total - a.total).slice(0, 8).map(g => `<li><span><b>${esc(g.nome)}</b><small>${plural(g.predios.length, 'prédio', 'prédios')} · ${plural(g.qtd, 'conta', 'contas')}${g.apagar + g.vencido > 0.004 ? ` · a pagar <strong>${real(g.apagar + g.vencido)}</strong>` : ''}</small></span><span class="ajr-pill ${g.vencido ? 'late' : g.apagar ? 'wait' : 'ok'}">${esc(real(g.total))}</span></li>`).join('')}</ul>` : ''}
    <div class="ajr-actions">${t.qtd ? `<button type="button" class="ajr-btn" data-rel="cmppdf" data-k="${k}">📄 PDF completo com o timbre</button>` : ''}<button type="button" class="ajr-btn soft" data-rel="cmpabrir" data-k="${k}">📊 Abrir o relatório na tela</button></div>
    ${outros ? `<p>Outro ano?</p><div class="ajr-quick">${outros}</div>` : ''}
    <p class="ajr-small ajr-rel-dica">Dica: <b>“relatório completo das contas de 2025”</b>, <b>“relatório completo das contas de luz da saúde”</b>, <b>“relatório geral das contas a pagar”</b>.</p></div>`;
  return t.qtd && p.fmt !== 't' ? {html, after: (card, api) => completoPdf(k, api)} : {html, after: null};
}
function completoPdf(k, api) {
  const p = pedidos.get(k);
  if (!p || !p.completo) return;
  return entregar(api, 'relatório completo de contas', () => capturarCom(() => W.contasCompleto.pdf(W.contasCompleto.dados(p.o))), `<button type="button" class="ajr-btn" data-rel="cmppdf" data-k="${k}">🔁 Tentar de novo</button>`, 'no Controle de Contas, aba 📊 Relatório completo');
}
/** Fichas dos locais (js/fichas-locais.js): os controles de contas de prédios que o login abre. */
export function gruposFichas() { return W.fichasLocais ? gruposContas().filter(W.fichasLocais.ehControle) : []; }
function fichasRel(p) {
  const F = W.fichasLocais, gs = gruposFichas();
  const o = {secs: gs, items: S().items || [], subitems: S().subitems || [], gids: gs.map(g => g.id), ...p.fichas};
  let d = F.dados(o), aviso = '';
  if (d.semBusca) { aviso = `Não achei “${o.termos.join(' ')}” no nome, na secretaria nem no cadastro dos locais. Mostrei todos.`; o.termos = []; d = F.dados(o); }
  const k = guardar({fichas: true, o}), poucos = d.lista.length > 0 && d.lista.length <= 6;
  const contasDele = poucos && !o.soNumeros ? F.resumoContas(S().contas, d.lista.map(x => x.id)) : null;
  // as áreas da secretaria (ou grupos) com o mesmo nome do lugar: "tudo do cedoca" = o prédio e o que a secretaria tem no site
  const lugar = o.ids && !o.soNumeros ? norm(o.termos.join(' ')) : '', semSec = s => norm(s).replace(/^secretaria (municipal |especial )?(de |da |do )?/, '');
  const areas = lugar ? acesso().grupos.filter(g => !gs.some(x => x.id === g.id) && (semSec(g.secName) === lugar || (lugar.length > 4 && ` ${norm(g.name)} `.includes(` ${lugar} `)))).slice(0, 12) : [];
  const nItens = id => (S().items || []).filter(i => i.atividade_id === id).length;
  const cartoes = poucos ? d.lista.map(x => `${d.lista.length > 1 ? `<h5>📍 ${esc(x.nome)}</h5>` : ''}<ul class="ajr-rel-list">${F.linhas(x).map(f => `<li><span><small>${esc(f.rot)}</small><b>${esc(f.valor)}</b></span></li>`).join('')}</ul>`).join('')
    : `<h5>🏛️ Por secretaria</h5><ul class="ajr-rel-list">${d.grupos.slice(0, 10).map(g => `<li><span><b>${esc(g.nome)}</b><small>${g.locais.filter(x => x.celpe).length} com Celpe · ${g.locais.filter(x => x.agua).length} com água</small></span><span class="ajr-pill ok">${plural(g.locais.length, 'local', 'locais')}</span></li>`).join('')}</ul>`;
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">🗃️</span><div><small>FICHAS DOS LOCAIS</small><h4>${esc(d.lista.length === 1 ? d.lista[0].nome : F.frase(d))}</h4>${poucos ? '' : `<p>${esc(d.filtro)}</p>`}</div></div>
    ${aviso ? `<p class="ajr-small">${esc(aviso)}</p>` : ''}${d.lista.length ? cartoes : ''}
    ${contasDele ? `<h5>🧾 Contas · ${esc(contasDele.frase)}</h5><ul class="ajr-rel-list">${contasDele.linhas.map(t => `<li><span><b>${esc(t)}</b></span></li>`).join('')}</ul>` : ''}
    ${areas.length ? `<h5>🏛️ ${esc(lugar.toUpperCase())} no site</h5><div class="ajr-quick">${areas.map(g => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="grupo" data-g="${esc(g.id)}">📁 ${esc(g.name)} <small>${plural(nItens(g.id), 'registro', 'registros')}</small></button>`).join('')}</div>` : ''}
    <div class="ajr-actions">${d.lista.length ? `<button type="button" class="ajr-btn" data-rel="fipdf" data-k="${k}">📄 PDF com o timbre</button>` : ''}${o.ids ? `<button type="button" class="ajr-btn soft" data-rel="pergunta" data-q="${esc(o.termos.join(' '))}">🔎 Onde mais aparece</button>` : ''}<button type="button" class="ajr-btn soft" data-rel="contas">🧾 Abrir Contas</button></div>
    <p class="ajr-small ajr-rel-dica">Dica: <b>“fichas dos locais da saúde”</b>, <b>“relógios da Celpe”</b>, <b>“locais sem hidrômetro”</b>.</p></div>`;
  // poucos locais ("qual o relógio do matadouro novo"): a resposta já vai escrita; o PDF vem junto quando foi pedido ou a lista é grande
  if (!d.lista.length || p.fmt === 't' || (poucos && p.fmt !== 'p' && p.fmt !== 'a')) return {html, after: null};
  return {html, after: (card, api) => fichasPdf(k, api)};
}
function fichasPdf(k, api) {
  const p = pedidos.get(k);
  if (!p || !p.fichas) return;
  return entregar(api, 'fichas dos locais', () => capturarCom(() => W.fichasLocais.pdf(W.fichasLocais.dados(p.o))), `<button type="button" class="ajr-btn" data-rel="fipdf" data-k="${k}">🔁 Tentar de novo</button>`, 'no Controle de Contas, aba 🗃️ Fichas dos locais');
}
export function gruposMulta() {
  if (!W.segurosVig) return [];
  return (S().secs || []).filter(g => g?.id && pode(g) && (Number(extra(g).controle_multas) === 1 || extra(g).controle_multas === true));
}
/** "multas vencidas", "multas a vencer", "prazos das multas", "multas em aberto" (as pagas seguem pela tela do grupo). */
function ehPedidoMulta(texto, n, forte) {
  if (!MULTA.test(n) || / (pag[oa]s?|quitad[oa]s?|canceladas?) /.test(n)) return false;
  const SV = W.segurosVig;
  if (!SV || !(SV.lerSituacao(texto) || / (prazos?|vencimentos?|em aberto|abertas?|pendentes?|a pagar) /.test(n) || /^ *multas? /.test(n) || forte)) return false;
  return gruposMulta().length > 0;
}
const VIG = {
  multas: {ic: '🚦', cab: 'RELATÓRIO DE MULTAS', grupos: gruposMulta, abrir: gs => gs[0] ? `<button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gs[0].id)}">🚦 Abrir ${esc(gs[0].name)}</button>` : '',
    onde: 'na tela do Controle de Multas', semAchar: 'na placa, no veículo, na infração, no auto nem na secretaria das multas', porGrupo: 'Por secretaria',
    dica: '“multas vencidas da saúde”', escolha: 'Ou escolha uma secretaria:'},
  seguros: {ic: '🛡️', cab: 'RELATÓRIO DE SEGUROS', grupos: gruposSeguro, abrir: () => `<button type="button" class="ajr-btn soft" data-rel="contas">🧾 Abrir Contas</button>`,
    onde: 'na tela de Contas, no painel 🛡️ Vigência das apólices', semAchar: 'no nome das apólices, nas placas, nos veículos nem nas seguradoras', porGrupo: 'Por apólice',
    dica: '“seguros vencidos da educação”', escolha: 'Ou escolha uma apólice:'},
  contratos: {ic: '📑', cab: 'RELATÓRIO DE CONTRATOS', grupos: gruposContrato, abrir: gs => gs[0] ? `<button type="button" class="ajr-btn soft" data-rel="abrir" data-g="${esc(gs[0].id)}">📑 Abrir ${esc(gs[0].name)}</button>` : '',
    onde: 'na tela da Licitação', semAchar: 'no objeto, no número, no fornecedor nem na secretaria dos contratos', porGrupo: 'Por secretaria',
    dica: '“contratos vencidos da saúde”', escolha: 'Ou escolha uma secretaria:'}
};
const nomeVig = (d, tipo) => { if (tipo === 'multas') return d.sit === 'venc' ? 'multas vencidas' : d.sit === 'avencer' ? 'multas a vencer' : d.sit === 'emdia' ? 'multas no prazo' : 'multas em aberto';
  const t = tipo === 'contratos' ? 'contratos' : 'seguros'; return d.sit === 'venc' ? `${t} vencidos` : d.sit === 'avencer' ? `${t} a vencer` : d.sit === 'emdia' ? `${t} em dia` : `${t} (vigência)`; };
function pedidoVig(p, tipo) {
  const SV = W.segurosVig, V = VIG[tipo], gs = V.grupos();
  const o = {tipo, secs: gs, items: S().items || [], subitems: S().subitems || [], gids: gs.map(g => g.id), sit: SV.lerSituacao(p.texto), dias: SV.lerDias(p.texto), termos: SV.termos(p.texto)};
  let d = SV.dados(o), aviso = '';
  // Palavra que não está em nada ("seguros vencidos do chefe"): mostra todos e avisa onde procurou.
  if (d.semBusca) { aviso = `Não achei “${o.termos.join(' ')}” ${V.semAchar}. Mostrei todos.`; o.termos = []; d = SV.dados(o); }
  return {o, d, aviso, gs};
}
function segurosRel(p) {
  const tipo = p.multas ? 'multas' : p.contratos ? 'contratos' : 'seguros', V = VIG[tipo], T = W.segurosVig.TIPOS[tipo];
  const SV = W.segurosVig, {o, d, aviso, gs} = pedidoVig(p, tipo);
  const k = guardar({seguros: true, tipo, o});
  const nome = nomeVig(d, tipo), base = tipo === 'multas' ? 'multas' : tipo === 'contratos' ? 'contratos' : 'seguros', fem = !!T.fem, de = fem ? 'das' : 'dos';
  const sitTxt = {venc: fem ? 'vencidas' : 'vencidos', avencer: 'a vencer', emdia: fem ? 'no prazo' : 'em dia'};
  const chipsAp = d.todasAp.slice(0, 6).map(a => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc(`PDF ${de} ${base} ${d.sit === 'venc' ? sitTxt.venc + ' ' : d.sit === 'avencer' ? 'a vencer ' : ''}${tipo === 'multas' ? 'da ' : ''}${a.nome}`)}">${V.ic} ${esc(a.nome)}</button>`);
  if (!d.lista.length) {
    const outros = [d.sit !== 'avencer' && d.tot.avencer ? [sitTxt.avencer, d.tot.avencer] : null, d.sit !== 'venc' && d.tot.venc ? [sitTxt.venc, d.tot.venc] : null, d.sit !== 'emdia' && d.tot.emdia ? [sitTxt.emdia, d.tot.emdia] : null].filter(Boolean);
    return {html: `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">${V.ic}</span><div><small>${V.cab}</small><h4>${esc(SV.frase(d))}</h4><p>${esc(d.filtro)}</p></div></div>
      ${aviso ? `<p>${esc(aviso)}</p>` : ''}${outros.length ? `<p>Quer ver outra situação?</p><div class="ajr-quick">${outros.map(([t, n]) => `<button type="button" class="ajr-chip ajr-chip--big" data-rel="pergunta" data-q="${esc(`PDF ${de} ${base} ${t}`)}">${V.ic} ${n} ${esc(t)}</button>`).join('')}</div>` : ''}
      ${chipsAp.length > 1 ? `<p>${V.escolha}</p><div class="ajr-quick">${chipsAp.join('')}</div>` : ''}
      <div class="ajr-actions">${V.abrir(gs)}</div></div>`};
  }
  const info = infoPdf(d.filtro, `<b>${esc(SV.frase(d))}</b>${aviso ? ' ' + esc(aviso) : ''}`);
  if (p.fmt !== 't') return {html: avisoPdf(nome, info), after: (card, api0) => segurosPdf(k, reusa(card, api0, info))};
  const html = `<div class="ajr-res ajr-rel"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">${V.ic}</span><div><small>${V.cab}</small><h4>${esc(nome[0].toUpperCase() + nome.slice(1))}</h4><p>${esc(d.filtro)}</p></div></div>
    <p class="ajr-rel-frase">${esc(SV.frase(d))}</p>${aviso ? `<p class="ajr-small">${esc(aviso)}</p>` : ''}
    <div class="ajr-kpis">${kpi(d.tot.venc, sitTxt.venc, d.tot.venc ? 'red' : 'green')}${kpi(d.tot.avencer, `a vencer (${d.dias} dias)`, d.tot.avencer ? 'amber' : 'green')}${kpi(d.tot.emdia, sitTxt.emdia, 'green')}</div>
    <h5>${V.ic} ${V.porGrupo}</h5><ul class="ajr-rel-list">${d.apolices.slice(0, 8).map(a => `<li><span><b>${esc(a.nome)}</b><small>${a.veiculos.slice(0, 4).map(x => esc(tipo === 'contratos' ? (x.placa || x.nome.slice(0, 40)) : tipo === 'multas' ? [x.placa, x.vig].filter(Boolean).join(' até ') : (x.placa || x.nome))).join(' · ')}${a.veiculos.length > 4 ? ` e mais ${a.veiculos.length - 4}` : ''} · ${esc(a.veiculos[0].situacao)}</small></span><span class="ajr-pill ${a.veiculos[0].sit === 'venc' ? 'late' : a.veiculos[0].sit === 'avencer' ? 'wait' : 'ok'}">${plural(a.veiculos.length, T.um, T.varios)}</span></li>`).join('')}</ul>
    <div class="ajr-actions"><button type="button" class="ajr-btn" data-rel="spdf" data-k="${k}">📄 PDF com o timbre</button>${V.abrir(gs)}</div>
    ${gs.length && d.todasAp.length > 1 ? `<p class="ajr-small ajr-rel-dica">Dica: diga ${tipo === 'seguros' ? 'a apólice ou a secretaria' : 'a secretaria'}. Ex.: <b>${V.dica}</b>.</p>` : ''}</div>`;
  return {html, after: null};
}
function segurosPdf(k, api) {
  const p = pedidos.get(k);
  if (!p || !p.seguros) return;
  const tipo = p.tipo || 'seguros', V = VIG[tipo], SV = W.segurosVig, d = SV.dados(p.o);
  const tentar = `<button type="button" class="ajr-btn" data-rel="spdf" data-k="${k}">🔁 Tentar de novo</button>${V.abrir(V.grupos())}`;
  return entregar(api, nomeVig(d, tipo).replace(' (vigência)', ''), () => capturarCom(() => SV.pdf(d)), tentar, V.onde);
}

if (typeof window !== 'undefined') W.ajudaRelatorio = {entender, responder, gruposSeguro, gruposContrato, gruposMulta, gruposLeite, gruposFichas, gruposCompleto, ondeTem, inicio, click, capturar, capturarCom, contar, camposDo, condsDo, filtrarCond, opcoes, pocosDoPedido, opcoesPocos};
