// PDF do bot = PDF do site (regra do Ricardo, 13/12/2026: "exatamente o mesmo layout e relatório,
// como se os PDF tivessem sido gerados no mesmo lugar, sem exceção").
// O bot roda o PRÓPRIO código de PDF do site (empacotado por tools/bot-pdf-site.mjs em site-pdf.js):
//  • Contas (água, luz, seguros…)  → o PDF "Contas encontradas" da aba 🔎 Procurar contas (W.ccProcurarPdf);
//  • Atendimentos (demandas)       → o "Relatório de demandas" do grupo (generateDemandPdf).
// O pacote é baixado do site e só roda se a impressão digital bater com site-pdf-hash.ts (gravado na publicação).
// Se algo falhar, quem chama usa o PDF próprio do bot (pdf.ts, com o mesmo timbre).
// Dados sensíveis (contato, documentos…) saem antes de entregar os registros ao código do site.
import {applyPlugin} from 'npm:jspdf-autotable@3.8.2';
import {SITE_PDF_SHA256} from './site-pdf-hash.ts';
import {extraOf, isSensivel, semFone, tudoDaMulher, type Grupo, type Relatorio} from './relatorio.ts';
import type {Logo} from './pdf.ts';

type Rec = Record<string, any>;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

let modulo: Promise<Rec | null> | null = null;
/** Baixa e confere o código de PDF do site (uma vez por instância da função). */
export function codigoDoSite(site: string): Promise<Rec | null> {
  modulo ||= (async () => {
    try {
      const res = await fetch(`${site}supabase/functions/telegram-bot/site-pdf.js?v=${SITE_PDF_SHA256.slice(0, 12)}`, {signal: AbortSignal.timeout(8000)});
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const bytes = await res.arrayBuffer();
      if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== SITE_PDF_SHA256) throw new Error('o site ainda está com outra versão do código de PDF');
      const src = new TextDecoder().decode(bytes);
      try { return new Function(src + '\nreturn __sitePdf;')() as Rec; } catch (_) {
        const b64 = btoa(String.fromCharCode(...new Uint8Array(new TextEncoder().encode(src + '\nexport default __sitePdf;'))));
        return (await import('data:text/javascript;base64,' + b64)).default as Rec;
      }
    } catch (e) { console.warn('PDF do site indisponível:', String((e as Error).message || e)); modulo = null; return null; }
  })();
  return modulo;
}

// ── relógio de Recife enquanto o código do site monta o PDF (o servidor roda em UTC; o site, no navegador daqui) ──
const OFF = 3 * 3600_000; // Recife: UTC-3 o ano todo
function comHoraDeRecife<T>(fn: () => Promise<T>): Promise<T> {
  const P = Date.prototype as any, orig: Rec = {};
  for (const k of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) { orig[k] = P[k]; P[k] = function (this: Date, loc?: any, o?: any) { return orig[k].call(this, loc, {timeZone: 'America/Recife', ...(o || {})}); }; }
  for (const [k, u] of [['getHours', 'getUTCHours'], ['getMinutes', 'getUTCMinutes'], ['getDate', 'getUTCDate'], ['getMonth', 'getUTCMonth'], ['getFullYear', 'getUTCFullYear'], ['getDay', 'getUTCDay']]) {
    orig[k] = P[k]; P[k] = function (this: Date) { return P[u].call(new Date(this.getTime() - OFF)); };
  }
  const volta = () => { for (const k of Object.keys(orig)) P[k] = orig[k]; };
  try { return fn().finally(volta); } catch (e) { volta(); throw e; }
}

let fila: Promise<unknown> = Promise.resolve();
const emFila = <T>(fn: () => Promise<T>): Promise<T> => { const p = fila.then(fn, fn); fila = p.catch(() => {}); return p; };
let comTabela = false;

/** Prepara a "janela" do site (jsPDF com autoTable, logomarca, dados) e roda o gerador; devolve os bytes do PDF. */
function gerarNoSite(mod: Rec, JsPDF: any, logo: Logo | null, S: Rec, nav: string, gera: (W: Rec) => Promise<unknown>): Promise<{nome: string; bytes: Uint8Array} | null> {
  return emFila(() => comHoraDeRecife(async () => {
    const W = mod.W as Rec;
    if (!comTabela) { applyPlugin(JsPDF); comTabela = true; }
    let salvo: {nome: string; bytes: Uint8Array} | null = null;
    W.jspdf = {jsPDF: function (...a: any[]) { const d = new JsPDF(...a); d.save = (nome: string) => { salvo = {nome, bytes: new Uint8Array(d.output('arraybuffer'))}; return d; }; return d; }};
    W.loadB64 = async () => logo; W.toast = () => {}; W.S = S; W.__navTrail = nav; W.pdfPicker = undefined;
    W.pdfRodape?.usarLogo?.(logo);
    W.cadastroLinks?.hydrate?.(S);
    try { await gera(W); } finally { W.S = undefined; W.__ccProcurar = undefined; }
    return salvo;
  }));
}

/** Registro como o site o enxerga (supabase_compat.mergeExtraFields), sem campos sensíveis.
 *  semTelefone: tira números de telefone do responsável/solicitante/observação (como o bot já fazia nos lançamentos).
 *  liberado: Secretaria da Mulher para quem tem acesso a ela no site (CPF, contato e documentos saem; senha e banco nunca). */
function comoSite(row: Rec, semTelefone = false, liberado = false): Rec {
  if (liberado) semTelefone = false; // Secretaria da Mulher para quem tem acesso: tudo, como no site
  const ex: Rec = {};
  for (const [k, v] of Object.entries(extraOf(row))) if (!isSensivel(k, liberado)) ex[k] = v;
  const out: Rec = {};
  for (const [k, v] of Object.entries(row)) if (k !== 'extra_fields' && !isSensivel(k, liberado)) out[k] = v;
  for (const [k, v] of Object.entries(ex)) if (out[k] === null || out[k] === undefined) out[k] = v;
  if (semTelefone) {
    for (const k of ['responsaveis', 'observacao', 'solicitante']) if (typeof out[k] === 'string') out[k] = semFone(out[k]);
    if (typeof ex.solicitante === 'string') ex.solicitante = semFone(ex.solicitante);
  }
  out.extra_fields = ex;
  return out;
}
const lotes = async (db: any, tabela: string, campo: string, ids: string[], cols = '*') => {
  const out: Rec[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const {data, error} = await db.from(tabela).select(cols).in(campo, ids.slice(i, i + 150)).limit(5000);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...(data || []));
  }
  return out;
};
const unicos = (xs: unknown[]) => [...new Set(xs.filter(Boolean).map(String))];
const money = (v: number) => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

/** Contas → o mesmo PDF da aba 🔎 Procurar contas do site. */
export async function pdfContasDoSite(db: any, mod: Rec, JsPDF: any, logo: Logo | null, r: Relatorio, grupos: Grupo[], hojeISO: string) {
  const contas = (r.bruto || []).map(x => comoSite(x));
  if (!contas.length) return null;
  const locais = await lotes(db, 'subitems', 'id', unicos(contas.map(c => c.subitem_id)));
  const cadIds = unicos(locais.map(l => extraOf(l).cadastro_id));
  const items = await lotes(db, 'items', 'id', unicos([...contas.map(c => c.item_id), ...locais.map(l => l.item_id), ...cadIds]));
  const S = {secs: grupos.map(g => ({id: g.id, name: g.name})), items: items.map(x => comoSite(x)), subitems: locais.map(x => comoSite(x)), secretarias: [], fieldTemplates: []};
  const secId = grupos.length === 1 ? grupos[0].id : '@contas';
  const isPago = (c: Rec) => c.pago === true || c.pago === 'true' || c.pago === 1;
  return gerarNoSite(mod, JsPDF, logo, S, '', async W => {
    const locMap = new Map(S.subitems.map((l: Rec) => [l.id, l])), cats = new Map(S.items.map((i: Rec) => [i.id, i]));
    const lista = contas.map(c => {
      const local = locMap.get(c.subitem_id) as Rec | undefined, cat = cats.get(local?.item_id || c.item_id);
      const venc = String(c.data_vencimento || '').slice(0, 10);
      return {c, local, cat, sit: isPago(c) ? 'pago' : venc && venc < hojeISO ? 'vencida' : 'pendente'};
    });
    const total = lista.reduce((a, x) => a + (Number(x.c.valor) || 0), 0), pago = lista.filter(x => x.sit === 'pago').reduce((a, x) => a + (Number(x.c.valor) || 0), 0);
    const nVenc = lista.filter(x => x.sit === 'vencida').length;
    // "Filtros: …" no subtítulo, como a tela mostra o que está aplicado
    const filtrosTxt = [r.semPeriodo ? '' : r.periodo.label, r.filtros].filter(Boolean);
    W.__ccProcurar = {[secId]: {lista, total, pago, nVenc, filtrosTxt, titulo: `${lista.length} conta(s) encontrada(s)`, frase: money(total)}};
    await W.ccProcurarPdf(secId);
  });
}

/** Atendimentos (demandas) → o mesmo "Relatório de demandas" do site. Vários espaços viram uma lista só, com o espaço de cada pedido. */
export async function pdfDemandasDoSite(db: any, mod: Rec, JsPDF: any, logo: Logo | null, r: Relatorio, grupos: Grupo[], f: Rec) {
  if (!grupos.length || grupos.some(g => g.modulo !== 'atendimentos')) return null;
  const lib = tudoDaMulher(grupos);
  const secs = (await lotes(db, 'atividades', 'id', grupos.map(g => g.id))).map(x => comoSite(x, false, lib));
  if (secs.length !== grupos.length || secs.some(s => Number(s.controle_pocos) === 1)) return null; // poços têm PDF próprio no site
  const ids = r.linhas.map(l => l.id);
  if (!ids.length) return null;
  const ordem = new Map(ids.map((id, i) => [id, i]));
  const items = (await lotes(db, 'items', 'id', ids)).map(x => comoSite(x, true, lib)).sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0));
  const subitems = f.subs !== false ? (await lotes(db, 'subitems', 'item_id', ids)).map(x => comoSite(x, true, lib)) : [];
  const templates = (await lotes(db, 'field_templates', 'atividade_id', grupos.map(g => g.id))).filter(t => !isSensivel(t.field_name, lib));
  const {data: secretarias} = await db.from('secretarias').select('id,name').limit(500);
  let sec: Rec, secId: string;
  if (secs.length === 1) { sec = secs[0]; secId = sec.id; }
  else {
    // vários espaços: um grupo "de relatório" com todos os pedidos; o espaço de cada um vira um campo da linha
    secId = '@varios';
    const s1 = unicos(secs.map(s => s.demanda_secretaria_id));
    sec = {id: secId, name: r.titulo, demanda_secretaria_id: s1.length === 1 ? s1[0] : null, extra_fields: {}};
    const nome = new Map(secs.map(s => [s.id, String(s.name || '').trim()])), pos = new Map(secs.map((s, i) => [s.id, i]));
    for (const it of items) { it.order_num = (pos.get(it.atividade_id) ?? 0) * 1e6 + (Number(it.order_num) || 0); it.extra_fields = {...it.extra_fields, 'Espaço': nome.get(it.atividade_id) || ''}; it.atividade_id = secId; }
    templates.forEach(t => { t.atividade_id = secId; });
  }
  const S = {secs: [sec], items, subitems, fieldTemplates: templates, secretarias: secretarias || []};
  const filterLabel = [r.semPeriodo ? '' : 'Período: ' + r.periodo.label, r.filtros].filter(Boolean).join(' · ');
  return gerarNoSite(mod, JsPDF, logo, S, '', W => mod.generateDemandPdf(secId, {scope: 'todos', pickIds: null, filters: null, filterLabel,
    includeSubitems: f.subs !== false, includeDone: true, includeNotes: !!f.obs, showCreated: !!f.aud, showUpdated: !!f.aud}));
}

/** Plano anual → o mesmo "Relatório do plano anual" do site (dados já filtrados pelo acesso de quem pediu). */
export async function pdfPlanoDoSite(mod: Rec, JsPDF: any, logo: Logo | null, planos: Rec[], itens: Rec[], secNome: (id: string) => string, opts: Rec) {
  if (!planos.length || typeof mod.gerarPlanoAnualPdf !== 'function') return null;
  return gerarNoSite(mod, JsPDF, logo, {}, '', W => mod.gerarPlanoAnualPdf(planos, itens, secNome, opts));
}
