// Contas pelo bot do Telegram: ler o pedido escrito ("lance a conta de água da escola Ernani de dezembro, 15,15, vence 28/12")
// e o texto de uma fatura em PDF, achar o local e completar pelo histórico do próprio local.
// Funções puras (testadas em tests/telegram-conta.test.mjs). O registro sai igual ao do site (js/contas-facil.js).
import {hojeRecife} from './periodo.ts';
import type {Campo, Valores} from './lancar.ts';

type Rec = Record<string, any>;
export const TIPOS = ['Luz', 'Água', 'Aluguel', 'Apólice', 'Seguro', 'Telefone', 'Internet', 'Outros'];
export const ICONE_TIPO: Record<string, string> = {'Luz': '💡', 'Água': '💧', 'Aluguel': '🏠', 'Apólice': '📜', 'Seguro': '🛡️', 'Telefone': '📞', 'Internet': '🌐', 'Outros': '🧾'};
export const CAMPOS_CONTA: Campo[] = [
  {chave: 'local', rotulo: 'Local', tipo: 'texto', obrigatorio: true},
  {chave: 'tipo', rotulo: 'Tipo de conta', tipo: 'opcoes', opcoes: TIPOS, obrigatorio: true},
  {chave: 'mes', rotulo: 'Mês da conta', tipo: 'texto', obrigatorio: true},
  {chave: 'valor', rotulo: 'Valor', tipo: 'texto', obrigatorio: true},
  {chave: 'venc', rotulo: 'Vencimento', tipo: 'data'},
  {chave: 'pago', rotulo: 'Já está paga', tipo: 'sim'},
  {chave: 'pagamento', rotulo: 'Data do pagamento', tipo: 'data'},
  {chave: 'fatura', rotulo: 'Nº da fatura', tipo: 'texto'},
  {chave: 'inscricao', rotulo: 'Inscrição / matrícula', tipo: 'texto'},
  {chave: 'fornecedor', rotulo: 'Fornecedor', tipo: 'texto'},
  {chave: 'leitura', rotulo: 'Leitura do relógio', tipo: 'texto'},
  {chave: 'consumo', rotulo: 'Consumo', tipo: 'texto'},
  {chave: 'observacao', rotulo: 'Observação', tipo: 'texto', classe: 'observacao'},
];
export const ICONE_CONTA: Record<string, string> = {local: '🏢', tipo: '🧾', mes: '🗓️', valor: '💰', venc: '⏰', pago: '✅', pagamento: '📅', fatura: '🔖', inscricao: '🔢', fornecedor: '🏭', leitura: '📟', consumo: '📈'};

const pad = (n: number) => String(n).padStart(2, '0');
/** minúsculas sem acento, com o MESMO tamanho do texto original (as posições continuam valendo). */
const baixo = (s: string) => [...String(s ?? '')].map(ch => { const b = ch.normalize('NFD').replace(/[̀-ͯ]/g, ''); return b.length === ch.length ? b : ch; }).join('').toLowerCase();
const sem = (s: string) => baixo(s).replace(/[^a-z0-9]+/g, ' ').trim();
const digitos = (s: string) => String(s ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
export const valorBR = (v: number) => (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

// "1.234,56" · "1234,56" · "1234.56" · "R$ 15,15" · "15" → número (ou NaN). Igual ao site.
export function parseValor(txt: unknown): number {
  let s = String(txt == null ? '' : txt).replace(/[R$\s]/gi, '').replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = s.replace(/\./g, '').replace(',', '.');
  else if (ld > -1 && (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  else if (ld > -1 && /^\d{1,3}\.\d{3}$/.test(s)) s = s.replace('.', '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const okMes = (mes: number, ano: number) => { if (ano < 100) ano += 2000; return mes >= 1 && mes <= 12 && ano >= 2000 && ano <= 2100 ? `${pad(mes)}/${ano}` : ''; };
const idxMes = (w: string) => { const n = baixo(w).replace(/[^a-z]/g, ''); if (n.length < 3) return -1; return MESES.findIndex(m => m === n || (n.length === 3 && m.startsWith(n))); };
// "12/2026" · "2026-12" · "dez/2026" · "dezembro de 2026" · "dezembro" (ano pelo dia de hoje) → "12/2026" (ou '')
export function parseMesAno(txt: unknown, now = Date.now()): string {
  const s = sem(String(txt ?? '')).replace(/\bde\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const raw = baixo(String(txt ?? '')).trim();
  let m = raw.match(/^(\d{4})[-/.](\d{1,2})$/); if (m) return okMes(+m[2], +m[1]);
  m = raw.match(/^(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})$/); if (m) return okMes(+m[1], +m[2]);
  m = s.match(/^(\d{1,2}) (\d{4})$/); if (m) return okMes(+m[1], +m[2]);
  m = s.match(/^([a-z]{3,9}) ?(\d{2}|\d{4})?$/);
  if (m) { const i = idxMes(m[1]); if (i > -1) return m[2] ? okMes(i + 1, +m[2]) : mesSemAno(i + 1, now); }
  return '';
}
/** Mês sem ano: o mais recente que já começou (conta de "dezembro" em janeiro é do ano passado). */
function mesSemAno(mes: number, now: number) {
  const [y, mo] = hojeRecife(now).split('-').map(Number);
  return okMes(mes, mes > mo + 1 ? y - 1 : y);
}
const mesNum = (mesAno: string) => { const m = String(mesAno || '').match(/^(\d{1,2})\/(\d{4})$/); return m ? (+m[2]) * 12 + (+m[1] - 1) : -1; };
const numMes = (n: number) => (n < 0 ? '' : `${pad(n % 12 + 1)}/${Math.floor(n / 12)}`);
export const mesCurto = (mesAno: string) => { const n = mesNum(mesAno); return n < 0 ? String(mesAno || '') : `${MESES_CURTOS[n % 12]}/${Math.floor(n / 12)}`; };
/** dd/mm/aaaa · dd/mm/aa · dd/mm · dd (próximo dia com esse número) → AAAA-MM-DD */
export function lerDia(txt: string, now = Date.now()): string {
  const s = String(txt || '').trim(), hoje = hojeRecife(now), [hy, hm, hd] = hoje.split('-').map(Number);
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (m) return s;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/);
  let y: number, mo: number, d: number;
  if (m) { d = +m[1]; mo = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : hy; if (!m[3] && (mo < hm - 6)) y = hy + 1; }
  else if ((m = s.match(/^(\d{1,2})$/))) { d = +m[1]; y = hy; mo = d >= hd ? hm : hm + 1; if (mo > 12) { mo = 1; y++; } }
  else return '';
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : '';
}

// ── locais (estabelecimentos/veículos) do controle de contas ──
export type Local = {id: string; nome: string; outros: string[]; cat: string; itemId: string | null; atividadeId: string; numeros: string[]};
export type Hist = {id: string; sub: string; tipo: string; mes: string; venc: string; valor: number; insc: string; forn: string; fatura: string};
const ef = (r: Rec | null): Rec => { try { let v = r?.extra_fields; for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const CAMPO_NUMERO = /CONTRATO|INSTALAC|MATRICUL|INSCRIC|UNIDADE CONSUMIDORA|^UC$|CODIGO|MEDIDOR|RELOGIO|CLIENTE/;
const plate = (e: Rec) => { const k = Object.keys(e).find(key => sem(key) === 'placa'); const v = k ? String(e[k] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '') : ''; return /^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(v) ? v : ''; };

/** Locais como o site mostra: nome do cadastro ligado (o antigo vira "outro nome") e números de contrato/inscrição. */
export function montarLocais(subitems: Rec[], cadastros: Rec[], categorias: Rec[], contas: Hist[]): Local[] {
  const cad = new Map(cadastros.map(c => [String(c.id), c])), cats = new Map(categorias.map(c => [String(c.id), c]));
  const insc = new Map<string, Set<string>>();
  for (const c of contas) if (c.sub && c.insc) { const d = digitos(c.insc); if (d.length >= 4) (insc.get(c.sub) || insc.set(c.sub, new Set()).get(c.sub)!).add(d); }
  return subitems.filter(s => s.parent_type !== 'subitem' && cats.has(String(s.item_id))).map(s => {
    const e = ef(s), c = e.cadastro_id ? cad.get(String(e.cadastro_id)) : null, ce = c ? ef(c) : {};
    let nome = String(s.description || '').trim(); const outros: string[] = [];
    if (c?.description) { const p = plate(ce); const cn = String(c.description).trim(); outros.push(nome); nome = p && !cn.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(p) ? `${cn} - ${p}` : cn; }
    const nums = new Set<string>(insc.get(String(s.id)) || []);
    for (const obj of [ce, e]) for (const [k, v] of Object.entries(obj)) {
      if (v == null || typeof v === 'object') continue;
      const K = sem(k).toUpperCase();
      if (/OUTRO NOME|NOME DA ESCOLA|NOME/.test(K) && String(v).trim() && !/^\d+$/.test(String(v))) outros.push(String(v).trim());
      if (CAMPO_NUMERO.test(K)) { const d = digitos(String(v)); if (d.length >= 4) nums.add(d); }
      if (K === 'PLACA') { const p = String(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (p.length >= 7) nums.add(p); }
    }
    return {id: String(s.id), nome, outros: [...new Set(outros.filter(o => o && sem(o) !== sem(nome)))], cat: String(cats.get(String(s.item_id))?.description || ''), itemId: s.item_id || null, atividadeId: String(s.atividade_id || ''), numeros: [...nums]};
  });
}
export const histDe = (c: Rec): Hist => { const e = ef(c); return {id: String(c.id), sub: String(e.subitem_id || ''), tipo: String(e.tipo || ''), mes: String(e.mes_ano || ''), venc: String(e.data_vencimento || ''), valor: Number(c.valor) || 0, insc: String(e.inscricao || ''), forn: String(e.fornecedor || ''), fatura: String(e.numero_fatura || '')}; };

// palavras que não ajudam a achar o local
const GENERICAS = new Set(['escola', 'municipal', 'estadual', 'creche', 'posto', 'saude', 'unidade', 'basica', 'centro', 'rua', 'avenida', 'av', 'predio', 'casa', 'sede', 'secretaria', 'prefeitura', 'publico', 'publica', 'onde', 'localiza', 'localizada', 'situado', 'situada',
  'conta', 'contas', 'agua', 'luz', 'energia', 'fatura', 'boleto', 'valor', 'reais', 'real', 'vence', 'vencimento', 'mes', 'referente', 'pago', 'paga', 'pagar', 'de', 'da', 'do', 'das', 'dos', 'na', 'no', 'em', 'para', 'pra', 'com', 'cel', 'coronel', 'dr', 'doutor', 'dona', 'sao', 'santa', 'santo', 'nossa', 'senhora',
  'lance', 'lancar', 'lanca', 'cadastre', 'cadastrar', 'registre', 'registrar', 'nova', 'novo', 'uma', 'um', 'mais', 'outra', 'outro', 'por', 'favor', 'aqui', 'esta', 'essa', 'este', 'esse', 'que', 'ela', 'ele', 'e', 'o', 'a', 'os', 'as', 'controle', 'seguro', 'seguros', 'telefone', 'internet', 'aluguel']);
const palavras = (s: string) => sem(s).split(' ').filter(w => w.length >= 3);
/** Acha o local pelo número (contrato, inscrição, placa) ou pelas palavras do nome. */
export function acharLocal(txt: string, locais: Local[], numeros: string[] = []): {um?: Local; varios?: Local[]} {
  const nums = new Set([...numeros.map(digitos), ...(String(txt).match(/\d[\d.\-/ ]{3,24}\d/g) || []).map(digitos)].filter(d => d.length >= 4));
  const placas = (String(txt).toUpperCase().match(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/g) || []).map(p => p.replace('-', ''));
  const porNum = locais.filter(l => l.numeros.some(n => nums.has(n) || placas.includes(n)));
  if (porNum.length === 1) return {um: porNum[0]};
  const q = new Set(palavras(txt).filter(w => !GENERICAS.has(w) && !/^\d+$/.test(w)));
  if (!q.size) return porNum.length ? {varios: porNum.slice(0, 8)} : {};
  const casa = (w: string) => q.has(w) || (w.length >= 5 && [...q].some(x => x.length >= 5 && (x.startsWith(w) || w.startsWith(x))));
  const sc = (porNum.length ? porNum : locais).map(l => {
    let best = 0;
    for (const nome of [l.nome, ...l.outros]) {
      const ws = palavras(nome).filter(w => !GENERICAS.has(w)); if (!ws.length) continue;
      const h = ws.filter(casa).length; const s = h ? h + h / ws.length : 0; if (s > best) best = s;
    }
    return {l, s: best};
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  if (!sc.length) return porNum.length ? {varios: porNum.slice(0, 8)} : {};
  const top = sc.filter(x => x.s === sc[0].s);
  return top.length === 1 ? {um: top[0].l} : {varios: top.slice(0, 8).map(x => x.l)};
}
export const nomeLocal = (l: Local) => (l.cat && !sem(l.nome).includes(sem(l.cat)) ? `${l.nome} (${l.cat})` : l.nome);

// ── tipo e fornecedor pelas palavras ──
const TIPO_RE: [RegExp, string][] = [
  [/\b(luz|energia|eletric[ao]|celpe|neoenergia|kwh)\b/, 'Luz'], [/\b(agua|esgoto|compesa|aqua|sisar|saae|m3)\b/, 'Água'], [/\baluguel\b/, 'Aluguel'],
  [/\bapolice\b/, 'Apólice'], [/\bseguro\b/, 'Seguro'], [/\b(telefone|telefonia|celular|linha fixa)\b/, 'Telefone'], [/\b(internet|banda larga|fibra|provedor)\b/, 'Internet'],
];
const FORN_RE: [RegExp, string][] = [[/\b(neoenergia|celpe)\b/, 'NEOENERGIA'], [/\baqua( pernambuco)?\b/, 'AQUA'], [/\bcompesa\b/, 'COMPESA'], [/\bsisar\b/, 'SISAR'], [/\bsaae\b/, 'SAAE'], [/\b(vivo|telefonica)\b/, 'VIVO'], [/\bclaro\b/, 'CLARO'], [/\boi\b(?= (fibra|telefone|internet|fixo))/, 'OI'], [/\btim\b/, 'TIM'], [/\bporto seguro\b/, 'PORTO SEGURO']];

export type LeituraConta = {valores: Valores; avisos: string[]; local?: Local; locais?: Local[]; numeros: string[]; achou: string[]};
const MOEDA = String.raw`(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2}(?!\d)|\d+)`;
const DATA = String.raw`(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|\d{1,2}(?!\s*[/.,\d]))`;
const NOME_MES = String.raw`(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)`;

/** Lê o pedido escrito. Devolve só o que encontrou; o resto fica para o histórico e para a pessoa. */
export function lerConta(txt: string, locais: Local[], opts: {now?: number; corrigindo?: boolean} = {}): LeituraConta {
  const now = opts.now ?? Date.now();
  const orig = String(txt || '').replace(/^\/\S+\s*/, '');
  let s = ' ' + baixo(orig) + ' ';
  const O = ' ' + orig + ' ';
  const v: Valores = {}, achou: string[] = [];
  const apaga = (m: RegExpMatchArray | null) => { if (m && m.index !== undefined) s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); };
  const pega = (re: RegExp) => { const m = s.match(re); apaga(m); return m; };
  // observação: tudo depois de "obs"
  let m = pega(/[\s,;.](?:obs|observacao|observacoes)\b\s*[:=-]?\s*(.+)$/);
  if (m) { const ini = m.index! + m[0].indexOf(m[1]); v.observacao = O.slice(ini, ini + m[1].length).trim().replace(/[.;]$/, ''); }
  // pagamento ("paga em 10/12", "já foi paga") × "a pagar", "não paga", "pendente"
  if ((m = pega(/\b(nao (?:esta |foi )?pag[ao]|a pagar|em aberto|pendente|ainda nao pag[ao])\b/))) v.pago = false;
  else if ((m = pega(new RegExp(String.raw`\b(?:ja (?:esta |foi )?)?(?:pag[ao]|quitad[ao])\b(?:\s*(?:em|no dia|dia|:)?\s*${DATA})?`)))) { v.pago = true; if (m[1]) { const d = lerDia(m[1], now); if (d) v.pagamento = d; } }
  // vencimento
  m = pega(new RegExp(String.raw`\b(?:venc[a-z]*|vence(?:ndo)?|pagar ate|ate o dia)\b\s*(?:em|no|dia|:|-)?\s*(?:dia\s*)?${DATA}`));
  if (m) { const d = lerDia(m[1], now); if (d) v.venc = d; }
  // mês (antes do valor: "12/2026" e "de 2026" não são dinheiro)
  m = s.match(new RegExp(String.raw`\b(?:(?:referente|ref|referencia|competencia|mes)\b\.?\s*(?:a|ao|de|do)?\s*(?:mes\s*(?:de)?\s*)?)?${NOME_MES}\b\.?\s*(?:(?:de|/|-)\s*)?(\d{4}|\d{2}(?!\d))?`));
  if (m && (m[1].length > 3 || m[2] || /referente|ref|referencia|competencia|mes/.test(m[0]))) { v.mes = m[2] ? okMes(idxMes(m[1]) + 1, +m[2]) : mesSemAno(idxMes(m[1]) + 1, now); apaga(m); }
  else { m = pega(/\b(?:(?:referente|ref|referencia|competencia|mes)\b\.?\s*(?:a|ao|de|do)?\s*)?(\d{1,2})\s*\/\s*(\d{4})\b/); if (m) v.mes = okMes(+m[1], +m[2]); }
  if (!v.mes) delete v.mes;
  // valor
  m = pega(new RegExp(String.raw`(?:\b(?:valor|total|custou|deu|no valor de)\s*(?:de\s*)?(?:r\$\s*)?|r\$\s*)${MOEDA}(?:\s*reais)?`)) || pega(new RegExp(String.raw`\b${MOEDA}\s*reais\b`)) || pega(/(?<![\d/.,])(\d{1,3}(?:\.\d{3})*,\d{2})(?![\d/])/);
  if (m) { const n = parseValor(m[1]); if (Number.isFinite(n)) v.valor = `R$ ${valorBR(n)}`; }
  // fatura / nota
  m = pega(/\b(?:n[º°o]?\.? ?d[ao] )?(?:fatura|nota fiscal|nf|nfe|nota)\b\s*(?:n[º°o]?\.?|numero)?\s*[:#-]?\s*(\d[\d./-]{2,20}\d)/);
  if (m) v.fatura = m[1];
  // inscrição / matrícula / conta contrato
  m = pega(/\b(?:inscricao|inscr\.?|matricula|cdc|conta contrato|contrato|instalacao|unidade consumidora|uc|codigo do cliente|cod\.? (?:do )?cliente)\b\s*(?:n[º°o]?\.?)?\s*[:#-]?\s*(\d[\d./-]{2,20}\d)/);
  if (m) v.inscricao = m[1];
  // leitura e consumo
  m = pega(/\bleitura\b\s*(?:do relogio|atual)?\s*[:=-]?\s*(\d[\d.,]*)/); if (m) v.leitura = m[1];
  m = pega(/\bconsumo\b\s*(?:de)?\s*[:=-]?\s*(\d[\d.,]*)\s*(kwh|m3|m³)?/) || pega(/\b(\d[\d.,]*)\s*(kwh|m3|m³)\b/);
  if (m) v.consumo = `${m[1]}${m[2] ? ' ' + m[2].replace('m3', 'm³').replace('kwh', 'kWh') : ''}`;
  // tipo e fornecedor (sem apagar: o nome do local pode ter essas palavras)
  const n = ' ' + sem(orig) + ' ';
  const mf = pega(/\bfornecedor\b\s*[:=-]?\s*([^,;.\n]{2,40})/);
  if (mf) { const ini = mf.index! + mf[0].indexOf(mf[1]); v.fornecedor = O.slice(ini, ini + mf[1].length).trim().toUpperCase(); }
  else for (const [re, f] of FORN_RE) if (re.test(n)) { v.fornecedor = f; break; }
  for (const [re, t] of TIPO_RE) if (re.test(n)) { v.tipo = t; break; }
  for (const k of Object.keys(v)) achou.push(k);
  // o que sobrou ajuda a achar o local
  const numeros = [v.inscricao, v.fatura].filter(Boolean).map(String);
  const r = acharLocal(s, locais, numeros.slice(0, 1));
  const out: LeituraConta = {valores: v, avisos: [], numeros, achou};
  if (r.um) { out.local = r.um; v.local = nomeLocal(r.um); v._local = r.um.id; }
  else if (r.varios) out.locais = r.varios;
  return out;
}

/** Texto tirado de uma fatura em PDF (luz, água, telefone…): valor, vencimento, mês, números do cliente. */
export function lerFatura(texto: string, locais: Local[], now = Date.now()): LeituraConta & {fatura: boolean} {
  const t = baixo(String(texto || '')).replace(/[ \t]+/g, ' ');
  const v: Valores = {}, achou: string[] = [];
  const x = (re: RegExp) => t.match(re);
  let m = x(/total\s*(?:a\s*pagar|da\s*fatura|geral|do\s*documento)?\s*(?:\(r\$\)|r\$)?[^\d\n]{0,25}\n?[^\d\n]{0,25}(\d{1,3}(?:\.\d{3})*,\d{2})/)
    || x(/valor\s*(?:a\s*pagar|do\s*documento|cobrado|total)\s*(?:\(r\$\)|r\$)?[^\d]{0,40}(\d{1,3}(?:\.\d{3})*,\d{2})/);
  if (m) v.valor = `R$ ${valorBR(parseValor(m[1]))}`;
  m = x(/venc[a-z]*[^\d]{0,40}(\d{2}\/\d{2}\/\d{4})/);
  if (m) { const d = lerDia(m[1], now); if (d) v.venc = d; }
  m = x(/(?:refer[eê]ncia|ref\.|m[eê]s\s*\/\s*ano|m[eê]s\s*de\s*refer[eê]ncia|compet[eê]ncia|m[eê]s\/ano\s*de\s*refer[eê]ncia)[^\d\n]{0,30}(\d{2})\s*\/\s*(\d{4})/)
    || x(new RegExp(String.raw`(?:refer[eê]ncia|ref\.|compet[eê]ncia|m[eê]s)[^a-z\d\n]{0,20}${NOME_MES}\.?\s*[/-]?\s*(\d{4}|\d{2})`));
  if (m) v.mes = /^\d+$/.test(m[1]) ? okMes(+m[1], +m[2]) : okMes(idxMes(m[1]) + 1, +m[2]);
  if (!v.mes) { delete v.mes; const sozinho = t.match(/(?<![\d/])(0[1-9]|1[0-2])\/(20\d{2})(?![\d/])/); if (sozinho) v.mes = okMes(+sozinho[1], +sozinho[2]); }
  m = x(/(?:nota\s*fiscal|n[º°o]\.?\s*d[ao]\s*(?:fatura|nota|documento)|fatura\s*n[º°o]?)[^\d\n]{0,20}(\d[\d.\-/]{3,20}\d)/); if (m) v.fatura = m[1];
  m = x(/(?:inscri[cç][aã]o|matr[ií]cula|liga[cç][aã]o\s*\(?cdc\)?|\bcdc\b)[^\d\n]{0,25}\n?[^\d\n]{0,10}(\d[\d.\-/]{3,20}\d)/); if (m) v.inscricao = m[1];
  m = x(/(?:leitura\s*atual)[^\d\n]{0,25}(\d[\d.,]*)/); if (m) v.leitura = m[1];
  m = x(/consumo[^\d\n]{0,40}(\d[\d.,]*)\s*(kwh|m3|m³)/) || x(/(\d[\d.,]*)\s*(kwh|m3|m³)/); if (m) v.consumo = `${m[1]} ${m[2].replace('m3', 'm³').replace('kwh', 'kWh')}`;
  const n = ' ' + sem(texto) + ' ';
  for (const [re, f] of FORN_RE) if (re.test(n)) { v.fornecedor = f; break; }
  for (const [re, tp] of TIPO_RE) if (re.test(n)) { v.tipo = tp; break; }
  for (const k of Object.keys(v)) achou.push(k);
  // números do cliente: perto de "conta contrato", "instalação", "matrícula", "código do cliente"…
  const numeros: string[] = [];
  for (const mm of t.matchAll(/(?:conta\s*contrato|liga[cç][aã]o\s*\(?cdc\)?|\bcdc\b|instala[cç][aã]o|inscri[cç][aã]o|matr[ií]cula|c[oó]d(?:igo)?\.?\s*(?:do\s*)?cliente|unidade\s*consumidora|n[º°o]?\s*do\s*cliente|uc)[^\d\n]{0,30}\n?[^\d\n]{0,10}(\d[\d.\-/]{3,20}\d)/g)) numeros.push(mm[1]);
  const todos = (t.match(/\d[\d.\-/]{4,20}\d/g) || []).filter(d => !/^\d{2}\/\d{2}\/\d{4}$/.test(d));
  let r = acharLocal('', locais, numeros);
  if (!r.um) { const r2 = acharLocal('', locais, todos); if (r2.um) r = r2; }
  const out = {valores: v, avisos: [] as string[], numeros, achou, fatura: !!(v.valor && (v.venc || v.mes))} as LeituraConta & {fatura: boolean};
  if (r.um) { out.local = r.um; v.local = nomeLocal(r.um); v._local = r.um.id; }
  else if (r.varios) out.locais = r.varios;
  return out;
}

/** Completa pelo histórico do local (tipo, fornecedor, inscrição, mês e vencimento) e avisa duplicada ou valor estranho. */
export function completar(v: Valores, local: Local | null, hist: Hist[], now = Date.now()): string[] {
  const avisos: string[] = [];
  if (!local) return avisos;
  const doLocal = hist.filter(h => h.sub === local.id && mesNum(h.mes) >= 0);
  if (!v.tipo && doLocal.length) { const c: Record<string, number> = {}; doLocal.forEach(h => { c[h.tipo || 'Outros'] = (c[h.tipo || 'Outros'] || 0) + 1; }); v.tipo = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
  const doTipo = doLocal.filter(h => (h.tipo || 'Outros') === (v.tipo || 'Outros')).sort((a, b) => mesNum(b.mes) - mesNum(a.mes));
  const ultima = doTipo[0];
  const sugeriu: string[] = [];
  if (ultima) {
    if (!v.fornecedor && ultima.forn) v.fornecedor = ultima.forn;
    if (!v.inscricao && ultima.insc) v.inscricao = ultima.insc;
    if (!v.mes) { v.mes = numMes(mesNum(ultima.mes) + 1); sugeriu.push('o mês'); }
  }
  if (!v.venc && v.mes && doTipo.length) {
    const dias = doTipo.slice(0, 6).map(h => (h.venc.match(/^\d{4}-\d{2}-(\d{2})/) || [])[1]).filter(Boolean) as string[];
    const offs = doTipo.slice(0, 6).map(h => { const x = h.venc.match(/^(\d{4})-(\d{2})/); return x ? (+x[1] * 12 + +x[2] - 1) - mesNum(h.mes) : null; }).filter(o => o !== null && o >= -1 && o <= 3) as number[];
    if (dias.length) {
      const dia = Object.entries(dias.reduce((a: Record<string, number>, d) => (a[d] = (a[d] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0][0];
      const off = offs.length ? Math.round(offs.reduce((a, b) => a + b, 0) / offs.length) : 0;
      const nn = mesNum(String(v.mes)) + off, y = Math.floor(nn / 12), mo = nn % 12 + 1, ult = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      v.venc = `${y}-${pad(mo)}-${pad(Math.min(+dia, ult))}`; sugeriu.push('o vencimento');
    }
  }
  if (sugeriu.length) avisos.push(`Coloquei ${sugeriu.join(' e ')} pelo histórico deste local. Confira.`);
  const dup = doTipo.find(h => h.mes === v.mes);
  if (dup) avisos.push(`Já existe uma conta de ${v.tipo} de ${mesCurto(String(v.mes))} neste local (R$ ${valorBR(dup.valor)}). Se salvar, fica uma segunda.`);
  const vals = doTipo.slice(0, 6).map(h => h.valor).filter(x => x > 0), media = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0, val = parseValor(v.valor);
  if (media > 0 && val > 0 && (val > media * 2.5 || val < media * 0.35)) avisos.push(`O valor está bem diferente da média deste local (R$ ${valorBR(media)}).`);
  return avisos;
}

/** Valor digitado para um campo da conta. null = não entendi. */
export function ajustarConta(chave: string, bruto: string, now = Date.now()): string | boolean | null {
  const t = String(bruto || '').trim(); if (!t) return null;
  if (chave === 'mes') return parseMesAno(t, now) || null;
  if (chave === 'valor') { const n = parseValor(t); return Number.isFinite(n) && n >= 0 ? `R$ ${valorBR(n)}` : null; }
  if (chave === 'venc' || chave === 'pagamento') return lerDia(t, now) || null;
  if (chave === 'pago') return /^(nao|n|não|pendente|a pagar)\b/i.test(t) ? false : true;
  if (chave === 'tipo') { const n = sem(t); return TIPOS.find(x => sem(x) === n || (n.length >= 3 && sem(x).startsWith(n))) || TIPO_RE.find(([re]) => re.test(' ' + n + ' '))?.[1] || null; }
  return t.replace(/\s+/g, ' ').slice(0, 300);
}

/** Pedido escrito que é de conta ("lance a conta de luz…", "cadastre fatura…", "nova conta de água"). */
export function ehConta(txt: string) {
  const n = ' ' + sem(txt) + ' ';
  return / (conta|contas|fatura|faturas|boleto|parcela) (de |da |do |dos )?(luz|agua|energia|telefone|internet|aluguel|esgoto|seguro|seguros|apolice)/.test(n) || / (fatura|boleto) /.test(n)
    || / (conta|contas) (da|do|de) /.test(n) && / (vence|vencimento|valor|r|reais|mes|referente|\d+ \d{2}) /.test(n) || / controle de contas /.test(n);
}

/** Conta escrita sem verbo ("conta de luz da escola X, novembro, 230,10"): só quando tem valor e não é pedido de relatório. */
export function ehContaSemVerbo(txt: string) {
  const n = ' ' + sem(txt) + ' ';
  return ehConta(txt) && /^\s*(a |uma )?(conta|fatura|boleto)\b/i.test(sem(txt)) && /(r\$\s*)?\d+,\d{2}\b|\b\d+ reais\b/i.test(txt)
    && !/ (relatorio|relatorios|mostr|quanto|quais|qual|lista|listar|ver|veja|envie|mande|manda|pdf|anexo|anexos|foto|fotos) /.test(n);
}

/** Registro igual ao do site (js/contas-facil.js): colunas valor e atividade_id; o resto em extra_fields. */
export function registroConta(local: Local, v: Valores, hoje = hojeRecife()) {
  const tipo = String(v.tipo || 'Outros'), pago = v.pago === true;
  return {
    atividade_id: local.atividadeId, valor: parseValor(v.valor) || 0,
    extra_fields: {
      item_id: local.itemId, subitem_id: local.id, mes_ano: String(v.mes || ''), tipo,
      data_vencimento: String(v.venc || ''), data_pagamento: pago ? String(v.pagamento || hoje) : '', pago,
      leitura_relogio: String(v.leitura || ''), consumo_kwh: tipo === 'Água' ? '' : String(v.consumo || '').replace(/\s*kwh$/i, ''), consumo_m3: tipo === 'Água' ? String(v.consumo || '').replace(/\s*m[³3]$/i, '') : '',
      numero_fatura: String(v.fatura || ''), inscricao: String(v.inscricao || ''), fornecedor: String(v.fornecedor || ''), observacao: String(v.observacao || ''),
    },
  };
}

// ── PDF com várias contas (fatura agrupada, relação de contratos ou várias faturas no mesmo arquivo) ──
export type ItemLote = {valores: Valores; local?: Local; locais?: Local[]; pagina?: number; num?: string};
const RE_MOEDA = /(?<![\d.,])\d{1,3}(?:\.\d{3})*,\d{2}(?![\d,])/g;
const RE_DATA = /(?<![\d/])(\d{2})\/(\d{2})\/(\d{4})(?![\d/])/g;
const chaveItem = (it: ItemLote) => `${it.local?.id || it.num || '?'}|${it.valores.valor || ''}|${it.valores.mes || ''}`;

/** Uma linha de tabela com número de contrato/inscrição/placa e valor → uma conta. */
function lerLinha(linha: string, locais: Local[], porNum: Map<string, Local[]>, now: number): ItemLote | null {
  const moedas = linha.match(RE_MOEDA) || [];
  if (!moedas.length) return null;
  let resto = linha.replace(RE_MOEDA, ' ');
  const datas = [...resto.matchAll(RE_DATA)];
  resto = resto.replace(RE_DATA, ' ');
  const mesTok = resto.match(/(?<![\d/])(0[1-9]|1[0-2])\/(20\d{2})(?![\d/])/);
  if (mesTok) resto = resto.replace(mesTok[0], ' ');
  const placas = (linha.toUpperCase().match(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/g) || []).map(p => p.replace('-', ''));
  const toks = (resto.match(/\d[\d.\-/]{2,24}\d/g) || []).map(t => ({t, d: digitos(t)})).filter(x => x.d.length >= 4);
  const achados = new Map<string, Local>();
  let num = '';
  for (const x of [...toks.map(t => t.d), ...placas]) for (const l of porNum.get(x) || []) { achados.set(l.id, l); num ||= x; }
  const v: Valores = {valor: `R$ ${valorBR(parseValor(moedas[moedas.length - 1]))}`};
  if (datas.length) { const d = datas[datas.length - 1]; const dia = lerDia(`${d[1]}/${d[2]}/${d[3]}`, now); if (dia) v.venc = dia; }
  if (mesTok) v.mes = okMes(+mesTok[1], +mesTok[2]);
  else { const n = baixo(linha).match(new RegExp(String.raw`\b${NOME_MES}\.?\s*[/-]?\s*(20\d{2}|\d{2})\b`)); if (n) v.mes = okMes(idxMes(n[1]) + 1, +n[2]) || undefined as any; if (!v.mes) delete v.mes; }
  const n = ' ' + sem(linha) + ' ';
  for (const [re, t] of TIPO_RE) if (re.test(n)) { v.tipo = t; break; }
  if (achados.size === 1) { const l = [...achados.values()][0]; v.local = nomeLocal(l); v._local = l.id; return {valores: v, local: l, num}; }
  if (achados.size > 1) return {valores: v, locais: [...achados.values()].slice(0, 6), num};
  const contrato = toks.find(x => x.d.length >= 6 && !/^\d{11}$|^\d{14}$/.test(x.d)); // sem CPF/CNPJ
  return contrato && (datas.length || mesTok) ? {valores: v, num: contrato.t} : null;
}

/** Todas as contas de um PDF. Devolve 0 ou 1 item quando é uma fatura só (aí vale o caminho normal). */
export function lerFaturas(paginas: string[], locais: Local[], now = Date.now()): ItemLote[] {
  const pags = paginas.map(p => String(p || ''));
  const geral = lerFatura(pags.join('\n'), locais, now);
  // 1) tabela: uma linha por contrato
  const porNum = new Map<string, Local[]>();
  for (const l of locais) for (const x of l.numeros) (porNum.get(x) || porNum.set(x, []).get(x)!).push(l);
  const tabela: ItemLote[] = [];
  pags.forEach((p, i) => { for (const linha of p.split(/\n+/)) { if (/\btotal\b/i.test(linha) && !/\d{4,}/.test(linha.replace(RE_MOEDA, ''))) continue; const it = lerLinha(linha, locais, porNum, now); if (it) { it.pagina = i + 1; tabela.push(it); } } });
  const distintos = new Set(tabela.map(t => t.local?.id || (t.locais ? t.locais.map(l => l.id).join('/') : '')).filter(Boolean));
  const tab = distintos.size >= 2 ? tabela : []; // uma fatura só repete o próprio contrato; tabela tem vários
  // 2) uma fatura por página (páginas sem valor e vencimento continuam a anterior)
  const porPag: ItemLote[] = [];
  pags.forEach((p, i) => {
    const f = lerFatura(p, locais, now), ant = porPag[porPag.length - 1];
    if (f.fatura && (f.local || f.locais || f.numeros.length || !ant)) {
      const it: ItemLote = {valores: f.valores, local: f.local, locais: f.locais, pagina: i + 1, num: f.numeros[0]};
      if (ant && chaveItem(ant) === chaveItem(it)) return; // a mesma fatura repetida (canhoto)
      if (ant && f.valores.fatura && ant.valores.fatura === f.valores.fatura) return;
      porPag.push(it);
    } else if (ant) for (const [k, val] of Object.entries(f.valores)) if (ant.valores[k] === undefined && k !== 'local' && k !== '_local') ant.valores[k] = val;
  });
  let itens = tab.length >= porPag.length ? tab : porPag;
  if (itens.length < 2) return itens;
  // sem duplicar a mesma linha (tabelas repetidas em resumo e detalhe)
  const vistos = new Set<string>(); itens = itens.filter(it => { const k = chaveItem(it); if (vistos.has(k)) return false; vistos.add(k); return true; });
  // o que a linha não diz vem do cabeçalho do PDF (mês, vencimento, tipo e fornecedor gerais)
  for (const it of itens) for (const k of ['mes', 'venc', 'tipo', 'fornecedor']) if (it.valores[k] === undefined && geral.valores[k] !== undefined) it.valores[k] = geral.valores[k];
  return itens.slice(0, 40);
}
