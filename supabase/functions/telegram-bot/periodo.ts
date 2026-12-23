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
  if (p.code === 'sem') return 'nesta semana';
  if (p.code === 'semp') return 'na semana passada';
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
  if (code === 'sem' || code === 'semp') {
    const dow = (new Date(hoje + 'T00:00:00Z').getUTCDay() + 6) % 7; // segunda = 0
    const seg = addDays(hoje, -dow - (code === 'semp' ? 7 : 0)), fim = code === 'semp' ? addDays(seg, 6) : hoje;
    return {code, from: seg, to: fim, label: `${code === 'sem' ? 'Esta semana' : 'Semana passada'} (${br(seg)} a ${br(fim)})`, curto: code === 'sem' ? 'esta semana' : 'semana passada'};
  }
  let a = code.match(/^a:(\d{4})$/);
  if (a) { const yy = Number(a[1]); if (yy < 2000 || yy > y) return null; return {code, from: `${yy}-01-01`, to: yy === y ? hoje : `${yy}-12-31`, label: `Ano de ${yy}${yy === y ? ' (até hoje)' : ''}`, curto: String(yy)}; }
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

/** Período escrito por extenso ("novembro", "mês passado", "semana passada", "do dia 5 ao 10", "2025", "12/2025"...). */
export function lerPeriodo(texto: string, now = Date.now()): Periodo | null {
  const hoje = hojeRecife(now), [y, m] = hoje.split('-').map(Number);
  const raw = String(texto || ''), n = ' ' + norm(texto).replace(/([a-z])\/(\d)/g, '$1 $2') + ' ';
  const mesDe = (w: string | undefined) => { if (!w) return 0; const i = MESES.findIndex((x, k) => norm(x) === w || MES_ABREV[k] === w); return i + 1; };
  const r = (a: string | null, b: string | null) => (a && b ? periodo(`r:${a < b ? a : b}:${a < b ? b : a}`, now) : null);
  // "12/2025": mês e ano
  let x = raw.match(/(?<![\d/.-])(\d{1,2})[/.-](20\d\d)(?![\d/.-])/);
  if (x && Number(x[1]) >= 1 && Number(x[1]) <= 12) return periodo(`m:${x[2]}-${pad(Number(x[1]))}`, now);
  // "desde 01/11", "a partir de 5/11"
  x = raw.match(/(?:desde|a partir d[eo])\s*(?:o dia\s*|dia\s*)?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/i);
  if (x) return r(diaDigitado(x[1], x[2], x[3], hoje), hoje);
  // "1 a 15/11", "1 ao 15/11/2026"
  x = raw.match(/(?<![\d/.-])(\d{1,2})\s*(?:a|ao|até|ate|-|–)\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/i);
  if (x) return r(diaDigitado(x[1], x[3], x[4], hoje), diaDigitado(x[2], x[3], x[4], hoje));
  const datas = lerDatas(texto, now);
  if (datas) return datas;
  // "do dia 5 ao 10", "de 5 a 10 de novembro", "entre 5 e 10 de nov de 2025", "dia 3"
  x = n.match(/ (?:do dia|dos dias|dia|dias|de|do|entre) (\d{1,2}) (?:ao|a|ate|e) (?:o |dia )?(\d{1,2})(?: de ([a-z]+))?(?: de (20\d\d))? /);
  if (x) {
    const mm = mesDe(x[3]) || m, yy = x[4] ? Number(x[4]) : (mm > m ? y - 1 : y);
    return r(diaDigitado(x[1], String(mm), String(yy), hoje), diaDigitado(x[2], String(mm), String(yy), hoje));
  }
  x = n.match(/ (?:no |do )?dia (\d{1,2})(?: de ([a-z]+))?(?: de (20\d\d))? /);
  if (x) { const mm = mesDe(x[2]) || m, yy = x[3] ? Number(x[3]) : (mm > m ? y - 1 : y); const d = diaDigitado(x[1], String(mm), String(yy), hoje); return r(d, d); }
  if (/ anteontem /.test(n)) { const d = addDays(hoje, -2); return r(d, d); }
  if (/ hoje /.test(n)) return periodo('hoje', now);
  if (/ ontem /.test(n)) return periodo('ontem', now);
  x = n.match(/ (?:ultimos|ultimas|nos|dos)? ?(\d{1,3}) dias /);
  if (x) { const k = Math.max(1, Math.min(3650, Number(x[1]))); return k === 7 ? periodo('7d', now) : k === 30 ? periodo('30d', now) : r(addDays(hoje, -(k - 1)), hoje); }
  x = n.match(/ (?:ultimos|ultimas|nos|dos) (\d{1,2}|dois|tres|seis|doze) meses /);
  if (x) {
    const k = ({dois: 2, tres: 3, seis: 6, doze: 12} as Record<string, number>)[x[1]] || Number(x[1]);
    const t = new Date(Date.UTC(y, m - 1 - k, Number(hoje.slice(8)))); return r(addDays(iso(t), 1), hoje);
  }
  x = n.match(/ mes (\d{1,2})(?: de (20\d\d))? /);
  if (x && Number(x[1]) >= 1 && Number(x[1]) <= 12) { const mm = Number(x[1]), yy = x[2] ? Number(x[2]) : (mm > m ? y - 1 : y); return periodo(`m:${yy}-${pad(mm)}`, now); }
  if (/ (semana passada|ultima semana|semana anterior) /.test(n)) return periodo('semp', now);
  if (/ (esta|essa|nesta|nessa|desta|dessa|da) semana | semana atual /.test(n)) return periodo('sem', now);
  if (/ semana /.test(n)) return periodo('7d', now);
  if (/ (mes passado|ultimo mes|mes anterior) /.test(n)) return periodo('mesp', now);
  if (/ (este|esse|neste|nesse|deste|desse) mes | mes atual | do mes /.test(n)) return periodo('mes', now);
  if (/ (ano passado|ultimo ano|ano anterior) /.test(n)) return periodo(`a:${y - 1}`, now);
  if (/ (este|esse|neste|nesse|deste|desse) ano | ano atual | do ano /.test(n)) return periodo('ano', now);
  for (let i = 0; i < 12; i++) {
    const full = norm(MESES[i]), re = new RegExp(` (${full}|${MES_ABREV[i]})(?: de| do)?(?: (20\\d\\d))? `);
    const q = n.match(re);
    if (q) {
      const mm = i + 1, yy = q[2] ? Number(q[2]) : (mm > m ? y - 1 : y); // mês sem ano = o mais recente
      return periodo(`m:${yy}-${pad(mm)}`, now);
    }
  }
  x = n.match(/ (?:de |em |do ano |ano )?(20\d\d) /);
  if (x && Number(x[1]) <= y) return periodo(Number(x[1]) === y ? 'ano' : `a:${x[1]}`, now);
  if (/ (tudo|geral|todo periodo|todo o periodo|desde o inicio|sempre) /.test(n)) return periodo('tudo', now);
  return null;
}

export function lerFormato(texto: string): Formato | null {
  const n = ' ' + norm(texto) + ' ';
  const pdf = / pdf | arquivo | documento | impresso | imprimir /.test(n), txt = / texto | mensagem | resumo | escrito | aqui na conversa | aqui no chat | no chat /.test(n);
  return pdf && txt ? 'a' : pdf ? 'p' : txt ? 't' : null;
}

const PARADAS = new Set(['relatorio', 'relatorios', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'e', 'pdf', 'texto', 'me', 'manda', 'mande', 'mandar', 'envia', 'envie', 'enviar', 'quero', 'queria', 'gostaria', 'por', 'favor', 'pfv', 'pf', 'demanda', 'demandas', 'solicitacao', 'solicitacoes', 'lancamento', 'lancamentos', 'mes', 'ano', 'hoje', 'ontem', 'semana', 'dia', 'dias', 'ultimo', 'ultimos', 'ultima', 'ultimas', 'passado', 'anterior', 'este', 'esse', 'esta', 'essa', 'neste', 'nesse', 'deste', 'desse', 'atual', 'sobre', 'o', 'a', 'as', 'os', 'para', 'pra', 'um', 'uma', 'secretaria', 'sec', 'tudo', 'geral', 'todo', 'toda', 'todos', 'todas', 'periodo', 'ate', 'com', 'arquivo', 'documento', 'mensagem', 'resumo', 'gerar', 'gera', 'ver', 'pedido', 'pedidos', 'oi', 'ola', 'bom', 'boa', 'tarde', 'noite', 'dia', 'obrigado', 'obrigada', 'controle', 'basico', 'basica', 'publica', 'via', 'secretarias', 'especial', 'municipal', 'prefeitura', 'favor', 'preciso', 'precisava', 'poderia', 'pode', 'consegue', 'levantamento', 'situacao', 'como', 'esta', 'estao', 'tem', 'quantos', 'quantas', 'semanal', 'mensal', 'anual', 'passada', 'proxima', 'agora', 'atualizado', 'atualizada', 'criado', 'criada', 'criados', 'criadas', 'criou', 'quem', 'edicao', 'editado', 'editada', 'editou', 'alteracao', 'alterado', 'alterou', 'lancou', 'mexeu', 'auditoria', 'historico']);
for (const m of [...MESES, ...MES_ABREV]) PARADAS.add(norm(m));
for (const w of ['pendente', 'pendentes', 'aguardando', 'aberto', 'abertos', 'aberta', 'abertas', 'concluido', 'concluidos', 'concluida', 'concluidas', 'finalizado', 'finalizados', 'resolvido', 'resolvidos', 'atrasado', 'atrasados', 'atrasada', 'atrasadas', 'vencido', 'vencidos', 'vencida', 'vencidas', 'andamento', 'pago', 'pagos', 'paga', 'pagas', 'pagar', 'quitado', 'quitadas', 'subitem', 'subitens', 'observacao', 'observacoes', 'obs', 'completo', 'completa', 'detalhado', 'detalhada', 'lista', 'listagem', 'requisicao', 'requisicoes', 'so', 'somente', 'apenas', 'situacao', 'nao', 'prazo', 'atraso']) PARADAS.add(w);

// ── filtros do pedido escrito ──
export type Situacao = 'pend' | 'done' | 'late' | 'doing';
export type Filtro = {sit?: Situacao; resp?: string; busca?: string; subs?: boolean; obs?: boolean; aud?: boolean; tipo?: string; req?: boolean; campo?: string; valor?: string;
  /** Frase do pedido (só quando aponta um espaço só): as condições pelos campos do espaço saem dela na hora de montar. */
  pedido?: string;
  /** Condições já lidas (Situação da perfuração = Executadas…), para o rótulo "Filtros:" no topo. */
  conds?: Condicao[];
  /** Seguros: vigência das apólices (venc | avencer | emdia | todos), a janela de "a vencer" em dias e as palavras procuradas. */
  vig?: string; dias?: number; termos?: string[]; contratos?: boolean; multas?: boolean;
  /** Recebimento de Leite: tipo do período (semana | quinzena | mes), o dia que o define e se pediu PDF (js/leite-dados.js). */
  leite?: {kind: string; anchor: string; pdf?: boolean};
  /** Fichas dos locais do Controle de Contas (js/fichas-locais.js). */
  fichas?: {sit: string; modo: string; termos: string[]; ids?: string[]; soNumeros?: boolean};
  /** Relatório completo de contas por secretaria e prédio, por ano (js/contas-completo.js). */
  completo?: {ano?: string; mes?: number; tipo?: string; sit?: string; sec?: string; secBusca?: string; pdf?: boolean}};
// Palavras que encerram um nome de responsável ou um bairro escrito no meio do pedido.
const FIM = `(?=\\s+(?:em|de|do|da|dos|das|no|na|nos|nas|pdf|texto|hoje|ontem|ultimos?|ultimas?|este|esse|neste|nesse|mes|ano|desde|tudo|bairro|localidade|rua|responsavel|so|somente|apenas|com|e|pendentes?|concluid[oa]s?|atrasad[oa]s?|vencid[oa]s?|pag[oa]s?|abert[oa]s?|nao|semana|ate|a partir|por|pra|para|${MESES.map(norm).join('|')}|${MES_ABREV.join('|')})\\b|\\s+\\d|$)`;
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
  // "pagas e a pagar", "concluídos e pendentes": as duas situações juntas = todas (sem filtro)
  const RE_PEND = / (nao conclu[a-z]*|nao pag[oa]s?|a pagar|em aberto|pendentes?|aguardando|abert[oa]s?) /;
  const semPend = n.replace(/ nao (conclu[a-z]*|pag[oa]s?|finalizad[oa]s?|resolvid[oa]s?) /g, ' ').replace(/ a pagar /g, ' ');
  const ambas = RE_PEND.test(n) && / (conclu[a-z]*|finalizad[oa]s?|resolvid[oa]s?|pag[oa]s?|quitad[oa]s?) /.test(semPend);
  if (ambas) { /* todas */ }
  else if (RE_PEND.test(n)) f.sit = 'pend';
  else if (/ (atrasad[oa]s?|vencid[oa]s?|prazo vencido|em atraso|recarga|recarregar) /.test(n)) f.sit = 'late';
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
  if (f.conds?.length) out.push(condicoesLabel(f.conds));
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

// Como as pessoas chamam os espaços no dia a dia.
const SINONIMOS: [RegExp, string][] = [
  [/\b(ilumina[a-z]*|lampadas?|luminarias?|refletor(es)?)\b/g, '$1 postes luminarias'], [/\brh\b/g, 'recursos humanos'],
  [/\b(entulhos?|metralhas)\b/g, 'metralha'], [/\besgotos?\b/g, 'esgoto saneamento'], [/\bpoda\b/g, 'podacao'],
  [/\bquebra ?molas?\b/g, 'quebra molas'], [/\b(caminhao pipa|carro pipa)\b/g, 'carro pipa'], [/\bd ?agua\b/g, 'agua'],
  [/\bpocos?\b/g, 'pocos'], [/\bonibus\b/g, 'veiculos'], [/\bassistencia social\b/g, 'assistencia social acao'],
  [/\binfra\b/g, 'infraestrutura'], [/\bgab\b/g, 'gabinete'], [/\bedu\b/g, 'educacao'], [/\bsaude publica\b/g, 'saude'],
];
/** Palavras do pedido que podem nomear um espaço ou uma secretaria. */
export function palavrasChave(texto: string) {
  let t = ' ' + norm(texto) + ' ';
  for (const [re, v] of SINONIMOS) t = t.replace(re, v);
  return [...new Set(t.trim().split(' ').filter(w => w.length >= 3 && !PARADAS.has(w) && !/^\d/.test(w) && !w.includes('/')))];
}

/** Distância de edição pequena (erros de digitação: "sanemento", "calcameto"). */
function perto(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return false;
  const lim = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > lim) return false;
    prev = cur;
  }
  return prev[b.length] <= lim;
}
const casa = (w: string, p: string) => w === p || (p.length >= 4 && (w.startsWith(p) || (p.startsWith(w) && w.length >= 4))) || (p.length >= 5 && w.length >= 5 && perto(w, p));
/** Pontua um nome (de grupo ou secretaria) pelas palavras do pedido. */
export function pontuar(nome: string, palavras: string[]) {
  const ws = norm(nome).split(' ').filter(w => w.length >= 3);
  let pontos = 0;
  for (const p of palavras) if (ws.some(w => casa(w, p))) pontos++;
  return pontos;
}
const exatas = (nome: string, palavras: string[]) => { const ws = new Set(norm(nome).split(' ')); return palavras.filter(p => ws.has(p)).length; };

export type Alvo = {id: string; name: string; secId?: string | null};
/** Escolhe o espaço (ou a secretaria) que o pedido escrito nomeia.
 *  Cada espaço conta as palavras do pedido que aparecem no nome dele ou no da secretaria dele;
 *  o espaço ganha quando cobre mais palavras que a secretaria sozinha ("veículos da agricultura", "infraestrutura postes"),
 *  e a secretaria inteira ganha no empate ("agricultura mês passado"). */
export function acharAlvo(texto: string, grupos: Alvo[], secretarias: Alvo[]) {
  const palavras = palavrasChave(texto);
  if (!palavras.length) return {grupos: [] as Alvo[], secretaria: null as Alvo | null};
  const secNome = new Map(secretarias.map(x => [x.id, x.name]));
  const sg = secretarias.map(x => ({s: x, p: pontuar(x.name, palavras), e: exatas(x.name, palavras)})).filter(x => x.p > 0).sort((a, b) => b.p - a.p || b.e - a.e);
  const gg = grupos.map(g => {
    const n = pontuar(g.name, palavras);
    return {g, n, p: n ? pontuar(`${g.name} ${secNome.get(String(g.secId)) || ''}`, palavras) : 0, e: exatas(g.name, palavras)};
  }).filter(x => x.n > 0).sort((a, b) => b.p - a.p || b.n - a.n || b.e - a.e);
  const melhorSec = sg[0], melhorG = gg[0];
  if (melhorSec && (!melhorG || melhorG.p <= melhorSec.p)) return {grupos: [], secretaria: melhorSec.s};
  if (!melhorG) return {grupos: [], secretaria: null};
  const emp = gg.filter(x => x.p === melhorG.p && x.n === melhorG.n && x.e === melhorG.e).map(x => x.g);
  // "água de pipa" × "cadastro reserva de água de pipa" (mesma secretaria): fica o de nome mais enxuto quando um contém o outro.
  const pal = (g: Alvo) => new Set(norm(g.name).split(' ').filter(w => w.length >= 3 && !PARADAS.has(w)));
  const enxutos = emp.filter(g => { const a = pal(g); return !emp.some(o => o !== g && o.secId === g.secId && (() => { const b = pal(o); return b.size < a.size && [...b].every(w => a.has(w)); })()); });
  return {grupos: enxutos.length ? enxutos : emp, secretaria: null};
}

// ── condições pelos campos do próprio grupo ──
// "PDF de poços perfurados e não pagos" vira duas condições juntas (E):
//   Situação da perfuração = Executadas  ·  Situação do pagamento = Pagamento pendente
// Cada grupo informa seus campos de situação/etapa (chave, nome no sistema e os valores que existem);
// aqui só se lê a frase. Mesmo código no Pepe do site (js/bot-periodo.js) e no do Telegram (Ricardo, 13/12/2026).
export type CampoFiltro = {key: string; rotulo: string; valores: string[]; nomes?: Record<string, string>; temas?: string[]};
export type Condicao = {key: string; rotulo: string; valores: string[]; nomes: string[]};

// Valores que dizem "já aconteceu" (pago, executada, concluído…); os outros são "ainda não".
const FEITO_VAL = /^(pag|quitad|execut|realiz|conclu|feit|finaliz|entreg|resolv|atendid|aprovad|deferid|perfurad|instalad|liberad|recebid|enviad|confirmad|sim$|ok$)/;
// Antes da palavra: muda para "ainda não" (não pagos, sem pagamento, aguardando perfuração, falta pagar…).
const NEGA = new Set(['nao', 'sem', 'falta', 'faltam', 'faltando', 'aguardando', 'aguarda', 'aguardam', 'esperando', 'espera', 'pendente', 'pendentes', 'ainda']);
// Valores que sozinhos não dizem nada (precisam do assunto: "com seguro", "sem extintor").
const VAGO = new Set(['sim', 'nao', 'ok', 'outro', 'outros', 'outra', 'outras', 'teste', 'quantidade']);
const RUIDO_CAMPO = new Set(['status', 'situacao', 'etapa', 'fase', 'estado', 'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'campo', 'tipo']);
// Sufixos de particípio, plural e infinitivo depois do radical (pag+os, perfur+ados, execut+adas, pag+ar).
const FLEX = /^((ad|id)?[aoe]?s?|ar|er|ir)$/;
const INFINITIVO = /^(ar|er|ir)$/;
const radicalValor = (v: string) => { const w = norm(v); const sem = w.replace(/s$/, ''); return sem.length > 4 ? sem.replace(/[aeo]$/, '') : sem; };
const radicalTema = (w: string) => w.replace(/(amento|imento|acao|icao|cao|agem|encia|ancia|mento|ura)$/, '');
const casaRad = (w: string, rad: string, flex = FLEX) => rad.length >= 3 && w.startsWith(rad) && flex.test(w.slice(rad.length));

/** Lê na frase as condições sobre os campos de situação do grupo. Só devolve o que a frase pede com clareza. */
export function lerCondicoes(texto: string, campos: CampoFiltro[]): Condicao[] {
  const w = norm(texto).split(' ').filter(Boolean);
  const neg = (i: number) => NEGA.has(w[i - 1]) || (NEGA.has(w[i - 2]) && ['de', 'do', 'da', 'o', 'a', 'e'].includes(w[i - 1]));
  const temas = campos.map(c => [...new Set([...(c.temas || []), ...norm(c.rotulo + ' ' + c.key.replace(/_/g, ' ')).split(' ')]
    .filter(t => t && !RUIDO_CAMPO.has(t)).map(radicalTema).filter(t => t.length >= 3))]);
  // Distância até a palavra do assunto do campo mais próxima (99 = longe/sem assunto).
  const dist = (ci: number, i: number) => Math.min(99, ...w.map((x, j) => j !== i && Math.abs(j - i) <= 3 && temas[ci].some(t => x.startsWith(t)) ? Math.abs(j - i) : 99));
  const pedidos = new Map<number, Set<string>[]>(), escritos = new Map<number, Set<string>[]>();
  const junta = (ci: number, vals: string[], m = pedidos) => { if (!vals.length) return; const l = m.get(ci) || []; l.push(new Set(vals)); m.set(ci, l); };
  const classes = (c: CampoFiltro) => ({sim: c.valores.filter(v => FEITO_VAL.test(norm(v))), nao: c.valores.filter(v => !FEITO_VAL.test(norm(v)))});
  w.forEach((x, i) => {
    // 1) o próprio valor escrito ("executadas", "solicitadas", "pagamento pendente", "em aberto", "deu água")
    const achados: [number, string][] = [];
    campos.forEach((c, ci) => c.valores.forEach(v => {
      const fr = norm(v).split(' ');
      if (fr.length === 1 ? !VAGO.has(fr[0]) && casaRad(x, radicalValor(v)) : fr.every((p, k) => k === fr.length - 1 ? casaRad(w[i + k] || '', radicalValor(p)) || w[i + k] === p : w[i + k] === p)) achados.push([ci, v]);
    }));
    if (achados.length) {
      const doCampo = new Set(achados.map(a => a[0]));
      let ci = [...doCampo][0];
      if (doCampo.size > 1) {
        const d = [...doCampo].map(k => [k, dist(k, i)]).sort((a, b) => a[1] - b[1]);
        if (d[0][1] === 99 || d[0][1] === d[1][1]) return; // não dá para saber de qual campo é: não filtra
        ci = d[0][0];
      }
      const vs = achados.filter(a => a[0] === ci).map(a => a[1]);
      junta(ci, neg(i) && !NEGA.has(x) ? campos[ci].valores.filter(v => !vs.includes(v)) : vs, escritos);
      return;
    }
    // 2) o assunto do campo com sentido de feito/não feito ("perfurados", "não pagos", "a pagar", "aguardando pagamento")
    campos.forEach((c, ci) => temas[ci].forEach(t => {
      if (!x.startsWith(t)) return;
      const resto = x.slice(t.length), {sim, nao} = classes(c);
      if (!sim.length || !nao.length) return;
      if (FLEX.test(resto)) junta(ci, INFINITIVO.test(resto) || neg(i) ? nao : sim);
      else if (neg(i)) junta(ci, nao); // substantivo: "sem pagamento", "aguardando perfuração", "sem extintor"
      else if (['com', 'possui', 'possuem', 'tem', 'tem'].includes(w[i - 1])) junta(ci, sim); // "com seguro", "com extintor"
    }));
  });
  for (const [ci, l] of escritos) pedidos.set(ci, l); // o valor escrito manda sobre o assunto
  const out: Condicao[] = [];
  campos.forEach((c, ci) => {
    const l = pedidos.get(ci); if (!l) return;
    let vals = c.valores.filter(v => l.every(s => s.has(v)));
    if (!vals.length) vals = c.valores.filter(v => l.some(s => s.has(v)));
    if (!vals.length || vals.length === c.valores.length) return;
    out.push({key: c.key, rotulo: c.rotulo, valores: vals, nomes: vals.map(v => c.nomes?.[v] || v)});
  });
  return out;
}
/** "Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente" */
export const condicoesLabel = (cs: Condicao[] | undefined) => (cs || []).map(c => `${c.rotulo}: ${c.nomes.join(' ou ')}`).join(' · ');
/** Valores (texto) de um registro batem com todas as condições? valor(key) devolve o valor do registro. */
export const bateCondicoes = (cs: Condicao[] | undefined, valor: (key: string) => unknown) =>
  (cs || []).every(c => { const v = norm(valor(c.key)); return c.valores.some(x => norm(x) === v); });

/** Os filtros da tela de Perfuração de Poços (js/perfuracao-pocos.js › pocosFiltroInfo), com os mesmos nomes.
 *  O teste tests/pepe-filtros.test.mjs confere que é igual ao do site. */
export const CAMPOS_POCOS: CampoFiltro[] = [
  {key: 'status_perfuracao', rotulo: 'Situação da perfuração', valores: ['executada', 'solicitada'], nomes: {executada: 'Executadas', solicitada: 'Solicitadas (a executar)'}, temas: ['perfuracao', 'execucao', 'execut', 'perfur']},
  {key: 'status_pagamento', rotulo: 'Situação do pagamento', valores: ['pago', 'pendente'], nomes: {pago: 'Pagamento realizado', pendente: 'Pagamento pendente'}, temas: ['pagamento', 'quitacao']},
];
/** Situação de um poço como a tela de poços calcula: sem situação = executada; pagamento pendente só depois de perfurado. */
export function valorPoco(ef: Record<string, any>, key: string): string {
  const perf = ef?.status_perfuracao === 'solicitada' ? 'solicitada' : 'executada';
  if (key === 'status_perfuracao') return perf;
  if (key === 'status_pagamento') return ef?.status_pagamento === 'pago' ? 'pago' : perf === 'executada' ? 'pendente' : '';
  const v = ef?.[key]; return v === null || v === undefined ? '' : String(v);
}

// ── o que a pessoa quer (mesmas regras no Pepe do Telegram e no do site, js/bot-periodo.js; Ricardo, 14/12/2026: "é o mesmo robô") ──
// ── o pedido é de gráfico/tabela? ──
const RE_FORMA = / (graficos?|grafic[oa]s? |barras|em barra|de barra|colunas|pizza|torta|rosca|donut|tabelas?|quadro (com|de|dos|das|do|da)|planilha (com|de|dos|das)|quantitativos?|ranking|comparativo|em linhas?|curvas? (dos|das|de|do|da)|tendencia (dos|das|de|do|da)) /;
export function ehPedidoGrafico(txt: string) {
  const t = String(txt || '').trim();
  if (!t || t.startsWith('/') || t.length > 500) return false;
  const n = ' ' + norm(t) + ' ';
  if (RE_FORMA.test(n)) return true;
  // "percentual de concluídos do saneamento em pdf": percentual vira pizza quando pede relatório/PDF
  return / (percentua(l|is)|porcentage[mn]s?) /.test(n) && / (pdf|relatorio|grafico|visual) /.test(n);
}

/** "plano anual", "plano da mulher", "plano 2027 executados", "pdf completo do plano"… (não pega "plano grátis" do espaço do site). */
export function pedePlano(txt: string) {
  const t = norm(txt);
  if (/\bplanos? (gratis|gratuito|free|pago|de saude|do supabase)\b/.test(t)) return false;
  return /\bplanos? (anua(l|is)|de acao|de trabalho|20\d\d|da|do|de|das|dos)\b|\bplanejamento anual\b|^planos?$|^planos? |\bplanos?$/.test(t);
}

/** Diário de bordo do veículo da Secretaria da Mulher (Ricardo, 23/12/2026)? (Só com o veículo, o carro ou a Mulher na frase: outras secretarias também fazem visitas.) */
export function pedeVeiculo(txt: string) {
  const t = ' ' + norm(txt) + ' ';
  if (/ (veiculo|carro|automovel) (da |de |do )?(secretaria (da |de )?)?mulher | veiculo secmulher | secmulher | diario de bordo /.test(t)) return true;
  // 🗺️ roteiro semanal de visitas às mulheres acompanhadas (Ricardo, 23/12/2026)
  if (/ roteiros? (de |das |da )?visitas? | visitas? (da|desta|dessa|nesta|na) semana /.test(t) && !/ (pocos?|pipas?|obras?|escolas?) /.test(t)) return true;
  if (/ (visitas? (vencid[ao]s?|atrasad[ao]s?|marcad[ao]s?)|proxim[ao]s? visitas?|agenda (de|das) visitas) /.test(t) && / (mulher(es)?|domiciliar(es)?|acompanhad[ao]s?|acolhid[ao]s?) /.test(t)) return true;
  return / (visitas? domiciliar(es)?|viagens?|cedencias?|km rodados?|quilometragem|quilometros rodados) /.test(t) && / mulher(es)? /.test(t);
}
/** Agenda de ações e eventos com a Secretaria da Mulher de Pernambuco (Ricardo, 23/12/2026)? Precisa de evento/ação/agenda/convite
 * E da Mulher (ou de Pernambuco) na frase: "próximos eventos da mulher", "ações e eventos da secmulher pe em pdf", "agenda da mulher". */
export function pedeAcoes(txt: string) {
  const t = ' ' + norm(txt) + ' ';
  if (/ acoes e eventos | mulher de pernambuco | secmulher pe | secretaria estadual da mulher /.test(t)) return true;
  return / (eventos?|agenda|convites?|solenidades?|acoes) /.test(t) && / (mulher|mulheres|secmulher) /.test(t) && !/ (veiculo|carro|viage(m|ns)|visitas? domiciliar|cedencia)/.test(t);
}
/** O texto é um pedido para cadastrar algo (e não um pedido de relatório)? */
export function ehPedidoDeLancamento(txt: string) {
  const n = ' ' + norm(txt) + ' ';
  if (/^ ?\/(lancar|lançar|novo|cadastrar)\b/i.test(String(txt).trim())) return true;
  if (/ (relatorio|pdf|quantos|quantas|listar|lista de|mostre|mostrar|me mostra|me manda|ver os|ver as) /.test(n) && !/ (cadastr|lanc[ae] |registr[ae] |adicion|inclu[ai])/.test(n)) return false;
  return /^ (por favor |pfv |pf |claude |bot )?(cadastr[a-z]*|lanc[ae]|lancar|registr[ae]|registrar|adicion[ae]|adicionar|inclu[ai]|incluir|anot[ae]|anotar|cri[ae]|criar|abr[ae]|abrir|coloqu?e|colocar|bot[ae]|botar|insir[ae]|inserir|salv[ae]|salvar|nov[oa] (pedido|solicitacao|demanda|lancamento|atendimento|registro)|mais (um|uma) (pedido|solicitacao|demanda|lancamento|atendimento|registro|cadastro)|tenho (um|uma) (pedido|solicitacao|demanda)|chegou (um|uma) (pedido|solicitacao|demanda)|preciso (cadastrar|lancar|registrar)|quero (cadastrar|lancar|registrar)|pode (cadastrar|lancar|registrar)|(registre|cadastre|lance) ) /.test(n)
    || / (cadastre|cadastrar|lance|lancar|registre|registrar|adicione|adicionar|inclua|incluir) (no|na|nos|nas|em|um|uma|mais|o|a|este|esse|essa|esta|isso|isto) /.test(n);
}

const ABRE = /^(quant[oa]s?|qual|quais|tem|temos|tinha|existe|existem|ha|como (esta|estao|anda|andam|ficou|ficaram|ta|tao)|o que|oque|cade|quem|me (diz|diga|fala|fale|conta|conte|mostra|mostre|informa|informe)|sabe|voce sabe|pode me (dizer|falar|informar)|gostaria de saber|quero saber|preciso saber|qtd|qtos|qtas|situacao|status|resumo|total) /;
/** É uma pergunta (e não um pedido de relatório, de fotos ou de lançamento)? */
export function ehPergunta(txt: string) {
  const t = String(txt || '').trim();
  if (!t || t.startsWith('/') || t.length > 300) return false;
  return /\?\s*$/.test(t) || ABRE.test(norm(t) + ' ');
}

/** "quantos usuários", "quem tem acesso ao site", "logins". */
export const pedeUsuarios = (txt: string) => / (usuarios?|logins?|quem (tem|teria) acesso|contas de acesso|administradores?|admins?) /.test(' ' + norm(txt) + ' ');

// ── pedido escrito: "manda as fotos", "comprovantes das contas de água", "todos os anexos" ──
const RE_ANEXO = /\b(anexos?|anexad[oa]s?|fotos?|fotografias?|imagens?|comprovantes?|prints?)\b/;
// Faturas, boletos e recibos são os arquivos anexados aos lançamentos (Ricardo, 13/12/2026: "me dê todas as faturas de água desses lançamentos").
// Sozinhas, só valem como pedido de arquivo quando não é um relatório, gráfico ou pergunta de quantidade.
export const RE_ARQUIVO = /\b(faturas?|boletos?|recibos?|notas? fiscais|nota fiscal|segundas? vias?|digitalizad[oa]s?|escanead[oa]s?)\b/;
export const pedeAnexo = (txt: string) => { const t = norm(txt); return RE_ANEXO.test(t) || (RE_ARQUIVO.test(t) && !/\b(relatorio|grafico|tabela|quant[oa]s?|total)\b/.test(t)); };

// Pergunta escrita sobre o espaço (pedido de 13/12/2026): "quanto espaço o site está usando?", "armazenamento", "banco de dados".
// "Espaço" sozinho também é o nome das áreas de lançamento, então só conta junto de palavras de uso ou capacidade.
const semAcento = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function pedeEspaco(txt: string) {
  const n = ' ' + semAcento(txt).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  if (/ (armazenamento|storage|banco de dados|database) /.test(n)) return true;
  return / (espaco|capacidade|disco|memoria) /.test(n) &&
    / (site|sistema|plano|supabase|usad[oa]s?|usando|ocupad[oa]s?|livre|sobra|sobrando|resta|restando|quanto|cheio|lotad[oa]|limite) /.test(n);
}
