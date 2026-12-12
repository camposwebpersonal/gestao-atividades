// Períodos e leitura de pedidos escritos ("saneamento novembro pdf") para o bot do Telegram.
// Funções puras (sem banco), testadas em tests/telegram-relatorios.test.mjs.

export type Periodo = {code: string; from: string | null; to: string | null; label: string; curto: string};
export type Formato = 't' | 'p' | 'a';

const OFFSET_MS = 3 * 3600_000; // America/Recife: UTC-3 o ano todo
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const br = (isoDay: string) => { const [y, m, d] = isoDay.split('-'); return `${d}/${m}/${y}`; };
export const hojeRecife = (now = Date.now()) => iso(new Date(now - OFFSET_MS));
const addDays = (isoDay: string, n: number) => { const d = new Date(isoDay + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const fimDoMes = (y: number, m: number) => iso(new Date(Date.UTC(y, m, 0))); // m = 1..12
const nomeMes = (y: number, m: number) => `${MESES[m - 1].charAt(0).toUpperCase()}${MESES[m - 1].slice(1)} de ${y}`;
/** Como o período entra numa frase: "hoje", "nos últimos 7 dias", "em nov/2026"... */
export function noPeriodo(p: Periodo) {
  if (p.code === 'hoje' || p.code === 'ontem') return p.code;
  if (p.code === '7d' || p.code === '30d') return 'nos ' + p.curto;
  if (p.code === 'tudo') return 'até agora';
  if (p.code.startsWith('r:')) return p.from === p.to ? 'em ' + p.label : 'de ' + p.label;
  return 'em ' + p.curto;
}
export const mesCurto = (y: number, m: number) => `${MES_ABREV[m - 1]}/${y}`;

/** Limites em UTC para filtrar created_at (dia inteiro no horário de Recife). */
export function limitesUtc(p: Periodo) {
  return {
    desde: p.from ? new Date(Date.parse(p.from + 'T00:00:00Z') + OFFSET_MS).toISOString() : null,
    ate: p.to ? new Date(Date.parse(addDays(p.to, 1) + 'T00:00:00Z') + OFFSET_MS).toISOString() : null,
  };
}

function intervalo(from: string, to: string, code: string): Periodo {
  if (from > to) [from, to] = [to, from];
  const label = from === to ? br(from) : `${br(from)} a ${br(to)}`;
  return {code, from, to, label, curto: label};
}

/** Converte o código guardado no botão em período com datas. */
export function periodo(code: string, now = Date.now()): Periodo | null {
  const hoje = hojeRecife(now), [y, m] = hoje.split('-').map(Number);
  if (code === 'hoje') return {...intervalo(hoje, hoje, code), label: `Hoje (${br(hoje)})`, curto: 'hoje'};
  if (code === 'ontem') { const o = addDays(hoje, -1); return {...intervalo(o, o, code), label: `Ontem (${br(o)})`, curto: 'ontem'}; }
  if (code === '7d') { const d = addDays(hoje, -6); return {...intervalo(d, hoje, code), label: `Últimos 7 dias (${br(d)} a ${br(hoje)})`, curto: 'últimos 7 dias'}; }
  if (code === '30d') { const d = addDays(hoje, -29); return {...intervalo(d, hoje, code), label: `Últimos 30 dias (${br(d)} a ${br(hoje)})`, curto: 'últimos 30 dias'}; }
  if (code === 'mes') return {code, from: `${y}-${pad(m)}-01`, to: hoje, label: `${nomeMes(y, m)} (até hoje)`, curto: mesCurto(y, m)};
  if (code === 'mesp') { const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return {code, from: `${py}-${pad(pm)}-01`, to: fimDoMes(py, pm), label: nomeMes(py, pm), curto: mesCurto(py, pm)}; }
  if (code === 'ano') return {code, from: `${y}-01-01`, to: hoje, label: `Ano de ${y} (até hoje)`, curto: String(y)};
  if (code === 'tudo') return {code, from: null, to: null, label: 'Todo o período', curto: 'tudo'};
  let r = code.match(/^m:(\d{4})-(\d{2})$/);
  if (r) { const yy = Number(r[1]), mm = Number(r[2]); if (mm < 1 || mm > 12) return null; return {code, from: `${yy}-${r[2]}-01`, to: fimDoMes(yy, mm), label: nomeMes(yy, mm), curto: mesCurto(yy, mm)}; }
  r = code.match(/^r:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/);
  if (r && validDay(r[1]) && validDay(r[2])) return intervalo(r[1], r[2], code);
  return null;
}
const validDay = (d: string) => { const t = new Date(d + 'T00:00:00Z'); return !isNaN(t.getTime()) && iso(t) === d; };

/** Últimos 12 meses (o atual primeiro) para o seletor de mês. */
export function ultimosMeses(n = 12, now = Date.now()) {
  const [y, m] = hojeRecife(now).split('-').map(Number);
  const out: {code: string; label: string}[] = [];
  for (let i = 0; i < n; i++) { const t = new Date(Date.UTC(y, m - 1 - i, 1)); const yy = t.getUTCFullYear(), mm = t.getUTCMonth() + 1; out.push({code: `m:${yy}-${pad(mm)}`, label: mesCurto(yy, mm)}); }
  return out;
}

function diaDigitado(d: string, mo: string, y: string | undefined, hoje: string) {
  let yy = y ? Number(y) : Number(hoje.slice(0, 4));
  if (yy < 100) yy += 2000;
  const s = `${yy}-${pad(Number(mo))}-${pad(Number(d))}`;
  return validDay(s) ? s : null;
}

/** Lê datas digitadas: "01/11/2026 a 15/11/2026", "1/11 a 15/11", "05/12/2026". */
export function lerDatas(texto: string, now = Date.now()): Periodo | null {
  const hoje = hojeRecife(now), t = String(texto || '');
  const r = t.match(/(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\s*(?:a|à|ate|até|-|–|e)\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/i);
  if (r) {
    const a = diaDigitado(r[1], r[2], r[3] || r[6], hoje), b = diaDigitado(r[4], r[5], r[6] || r[3], hoje);
    return a && b ? periodo(`r:${a < b ? a : b}:${a < b ? b : a}`, now) : null;
  }
  const u = t.match(/(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/);
  if (u) { const a = diaDigitado(u[1], u[2], u[3], hoje); return a ? periodo(`r:${a}:${a}`, now) : null; }
  return null;
}

/** Período escrito por extenso ("novembro", "mês passado", "últimos 7 dias", "hoje"...). */
export function lerPeriodo(texto: string, now = Date.now()): Periodo | null {
  const datas = lerDatas(texto, now);
  if (datas) return datas;
  const n = ' ' + norm(texto) + ' ';
  if (/ hoje /.test(n)) return periodo('hoje', now);
  if (/ ontem /.test(n)) return periodo('ontem', now);
  if (/ (ultimos|ultimas)? ?30 dias /.test(n)) return periodo('30d', now);
  if (/ (ultimos|ultimas)? ?7 dias | semana /.test(n)) return periodo('7d', now);
  if (/ (mes passado|ultimo mes|mes anterior) /.test(n)) return periodo('mesp', now);
  if (/ (este|esse|neste|nesse|deste|desse) mes | mes atual /.test(n)) return periodo('mes', now);
  if (/ (este|esse|neste|deste) ano | ano atual /.test(n)) return periodo('ano', now);
  if (/ (tudo|geral|todo periodo|todo o periodo|desde o inicio) /.test(n)) return periodo('tudo', now);
  const hoje = hojeRecife(now), [y, m] = hoje.split('-').map(Number);
  for (let i = 0; i < 12; i++) {
    const full = norm(MESES[i]), re = new RegExp(` (${full}|${MES_ABREV[i]})(?: de)?(?: (20\\d\\d))? `);
    const r = n.match(re);
    if (r) {
      const mm = i + 1, yy = r[2] ? Number(r[2]) : (mm > m ? y - 1 : y); // mês sem ano = o mais recente
      return periodo(`m:${yy}-${pad(mm)}`, now);
    }
  }
  return null;
}

export function lerFormato(texto: string): Formato | null {
  const n = ' ' + norm(texto) + ' ';
  const pdf = / pdf | arquivo | documento /.test(n), txt = / texto | mensagem | resumo /.test(n);
  return pdf && txt ? 'a' : pdf ? 'p' : txt ? 't' : null;
}

const PARADAS = new Set(['relatorio', 'relatorios', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'e', 'pdf', 'texto', 'me', 'manda', 'mande', 'mandar', 'envia', 'envie', 'enviar', 'quero', 'queria', 'gostaria', 'por', 'favor', 'pfv', 'pf', 'demanda', 'demandas', 'solicitacao', 'solicitacoes', 'lancamento', 'lancamentos', 'mes', 'ano', 'hoje', 'ontem', 'semana', 'dia', 'dias', 'ultimo', 'ultimos', 'ultima', 'ultimas', 'passado', 'anterior', 'este', 'esse', 'esta', 'essa', 'neste', 'nesse', 'deste', 'desse', 'atual', 'sobre', 'o', 'a', 'as', 'os', 'para', 'pra', 'um', 'uma', 'secretaria', 'sec', 'tudo', 'geral', 'todo', 'toda', 'todos', 'todas', 'periodo', 'ate', 'com', 'arquivo', 'documento', 'mensagem', 'resumo', 'gerar', 'gera', 'ver', 'pedido', 'pedidos', 'oi', 'ola', 'bom', 'boa', 'tarde', 'noite', 'dia', 'obrigado', 'obrigada', 'controle', 'basico', 'basica', 'publico', 'publicos', 'servico', 'servicos', 'via', 'oficio', 'criado', 'criada', 'criados', 'criadas', 'criou', 'quem', 'edicao', 'editado', 'editada', 'editou', 'alteracao', 'alterado', 'alterou', 'lancou', 'mexeu', 'auditoria', 'historico']);
for (const m of [...MESES, ...MES_ABREV]) PARADAS.add(norm(m));
for (const w of ['pendente', 'pendentes', 'aguardando', 'aberto', 'abertos', 'aberta', 'abertas', 'concluido', 'concluidos', 'concluida', 'concluidas', 'finalizado', 'finalizados', 'resolvido', 'resolvidos', 'atrasado', 'atrasados', 'atrasada', 'atrasadas', 'vencido', 'vencidos', 'vencida', 'vencidas', 'andamento', 'pago', 'pagos', 'paga', 'pagas', 'pagar', 'quitado', 'quitadas', 'subitem', 'subitens', 'observacao', 'observacoes', 'obs', 'completo', 'completa', 'detalhado', 'detalhada', 'lista', 'listagem', 'requisicao', 'requisicoes', 'so', 'somente', 'apenas', 'situacao', 'nao', 'prazo', 'atraso']) PARADAS.add(w);

// ── filtros do pedido escrito ──
export type Situacao = 'pend' | 'done' | 'late' | 'doing';
export type Filtro = {sit?: Situacao; resp?: string; busca?: string; subs?: boolean; obs?: boolean; aud?: boolean; tipo?: string; req?: boolean; campo?: string; valor?: string};
// Palavras que encerram um nome de responsável ou um bairro escrito no meio do pedido.
const FIM = `(?=\\s+(?:em|de|do|da|dos|das|no|na|nos|nas|pdf|texto|hoje|ontem|ultimos?|ultimas?|este|esse|neste|nesse|mes|ano|desde|tudo|bairro|localidade|rua|responsavel|so|somente|apenas|com|e|${MESES.map(norm).join('|')}|${MES_ABREV.join('|')})\\b|\\s+\\d|$)`;
const RE_RESP = new RegExp(`\\b(?:do |da |pelo |pela )?responsavel(?: e)?\\s+([a-z0-9 ]+?)${FIM}`);
const RE_BUSCA = new RegExp(`\\b(?:bairro|localidade|local|rua|sitio|povoado|comunidade|distrito|loteamento|vila|palavra|contendo|buscar?|procurar)\\s+([a-z0-9 ]+?)${FIM}`);
export const TIPOS_CONTA: Record<string, string> = {agua: 'Água', energia: 'Luz', luz: 'Luz', telefone: 'Telefone', internet: 'Internet', seguro: 'Seguro', seguros: 'Seguro', aluguel: 'Aluguel', gas: 'Gás'};

/** Lê os filtros ("só pendentes", "responsável Nego", "bairro Centro", "com subitens") e devolve o resto do pedido. */
export function lerFiltros(texto: string): {f: Filtro; resto: string} {
  const f: Filtro = {};
  let n = ' ' + norm(texto) + ' ';
  const aspas = String(texto || '').match(/["“”']([^"“”']{2,60})["“”']/);
  if (aspas) { f.busca = norm(aspas[1]); n = n.replace(norm(aspas[1]), ' '); }
  const r = n.match(RE_RESP);
  if (r && r[1].trim().length >= 2) { f.resp = r[1].trim(); n = n.replace(r[0], ' '); }
  const b = !f.busca && n.match(RE_BUSCA);
  if (b && b[1].trim().length >= 2) { f.busca = b[1].trim(); n = n.replace(b[0], ' '); }
  if (/ (nao conclu[a-z]*|nao pag[oa]s?|a pagar|em aberto|pendentes?|aguardando|abert[oa]s?) /.test(n)) f.sit = 'pend';
  else if (/ (atrasad[oa]s?|vencid[oa]s?|prazo vencido|em atraso) /.test(n)) f.sit = 'late';
  else if (/ em andamento /.test(n)) f.sit = 'doing';
  else if (/ (conclu[a-z]*|finalizad[oa]s?|resolvid[oa]s?|pag[oa]s?|quitad[oa]s?|em dia) /.test(n)) f.sit = 'done';
  if (/ (sub ?itens?|subitem|completo|completa|detalhad[oa]) /.test(n)) f.subs = true;
  if (/ (observac[a-z]*|obs|completo|completa|detalhad[oa]) /.test(n)) f.obs = true;
  if (/ (criad[oa]s? por|quem (criou|lancou|editou|alterou|mexeu)|ultima (edicao|alteracao)|editad[oa]s? por|alterad[oa]s? por|auditoria|historico|completo|completa|detalhad[oa]) /.test(n)) f.aud = true;
  const t = n.match(/ (agua|energia|luz|telefone|internet|seguros?|aluguel|gas) /);
  if (t) f.tipo = TIPOS_CONTA[t[1]];
  if (/ requisic[a-z]* /.test(n)) f.req = true;
  return {f, resto: n.trim()};
}

const SIT_TXT: Record<Situacao, string> = {pend: 'Só os que aguardam', done: 'Só os concluídos', late: 'Só os atrasados', doing: 'Só os em andamento'};
/** Filtros em uma linha curta (vai no texto e no PDF). */
export function filtrosLabel(f: Filtro | undefined, sitTxt: Partial<Record<Situacao, string>> = {}) {
  if (!f) return '';
  const out: string[] = [];
  if (f.sit) out.push(sitTxt[f.sit] || SIT_TXT[f.sit]);
  if (f.tipo) out.push(`Tipo: ${f.tipo}`);
  if (f.resp) out.push(`Responsável: ${f.resp.toUpperCase()}`);
  if (f.busca) out.push(`Com “${f.busca}”`);
  if (f.campo && f.valor) out.push(`${f.campo}: “${f.valor}”`);
  const com = [f.subs ? 'subitens' : '', f.obs ? 'observações' : '', f.aud ? 'quem criou e editou' : ''].filter(Boolean);
  if (com.length) out.push('com ' + (com.length > 1 ? com.slice(0, -1).join(', ') + ' e ' + com[com.length - 1] : com[0]));
  return out.join(' · ');
}
export const temFiltro = (f: Filtro | undefined) => !!f && !!(f.sit || f.resp || f.busca || f.tipo || (f.campo && f.valor));

/** Palavras do pedido que podem nomear um espaço ou uma secretaria. */
export function palavrasChave(texto: string) {
  return norm(texto).split(' ').filter(w => w.length >= 3 && !PARADAS.has(w) && !/^\d/.test(w) && !w.includes('/'));
}

/** Pontua um nome (de grupo ou secretaria) pelas palavras do pedido. */
export function pontuar(nome: string, palavras: string[]) {
  const ws = norm(nome).split(' ').filter(w => w.length >= 3);
  let pontos = 0;
  for (const p of palavras) if (ws.some(w => w === p || (p.length >= 4 && (w.startsWith(p) || p.startsWith(w) && w.length >= 4)))) pontos++;
  return pontos;
}

export type Alvo = {id: string; name: string; secId?: string | null};
/** Escolhe o espaço (ou a secretaria) que o pedido escrito nomeia. */
export function acharAlvo(texto: string, grupos: Alvo[], secretarias: Alvo[]) {
  const palavras = palavrasChave(texto);
  if (!palavras.length) return {grupos: [] as Alvo[], secretaria: null as Alvo | null};
  const sg = secretarias.map(s => ({s, p: pontuar(s.name, palavras)})).filter(x => x.p > 0).sort((a, b) => b.p - a.p);
  const sec = sg[0]?.s || null;
  if (sec) {
    // "infraestrutura mês passado" = a secretaria inteira; "infraestrutura postes" = o espaço dela.
    const resto = palavras.filter(p => !pontuar(sec.name, [p]));
    const gg = resto.length ? grupos.filter(g => g.secId === sec.id).map(g => ({g, p: pontuar(g.name, resto)})).filter(x => x.p > 0).sort((a, b) => b.p - a.p) : [];
    if (!gg.length) return {grupos: [], secretaria: sec};
    return {grupos: gg.filter(x => x.p === gg[0].p).map(x => x.g), secretaria: null};
  }
  const gg = grupos.map(g => ({g, p: pontuar(g.name, palavras)})).filter(x => x.p > 0).sort((a, b) => b.p - a.p);
  return {grupos: gg.filter(x => x.p === (gg[0]?.p || 0)).map(x => x.g), secretaria: null};
}
