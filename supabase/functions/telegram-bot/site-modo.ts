// Pepe do site = o mesmo Pepe do Telegram (Ricardo, 14/12/2026: "tudo que o Pepe do telegram faz, o do site tem que fazer a mesma coisa até porque é o mesmo robô").
// O site manda o texto (ou o toque num botão) para esta mesma função; o bot roda igualzinho e, em vez de falar com o Telegram,
// as mensagens dele são guardadas aqui e devolvidas ao site (texto, botões, PDFs e fotos).
import {AsyncLocalStorage} from 'node:async_hooks';

type Rec = Record<string, any>; // deno-lint-ignore no-explicit-any
export type Saida = {tipo: 'texto' | 'arquivo' | 'foto' | 'apagar'; id: number; html?: string; kb?: Rec[][]; nome?: string; mime?: string; b64?: string; url?: string; legenda?: string};
type Caixa = {msgs: Saida[]; seq: number; bytes: number};

const LIMITE_BYTES = 18 * 1024 * 1024; // o que passar disso fica de fora (o site avisa); protege o plano grátis
const als = new AsyncLocalStorage<Caixa>();
const fetchOriginal = globalThis.fetch.bind(globalThis);
const RE_TG = /^https:\/\/api\.telegram\.org\/bot[^/]+\/(\w+)$/;

function base64(u: Uint8Array) {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
const kbDe = (rm: unknown): Rec[][] | undefined => {
  const o = typeof rm === 'string' ? (() => { try { return JSON.parse(rm); } catch { return null; } })() : rm;
  return Array.isArray((o as Rec)?.inline_keyboard) ? (o as Rec).inline_keyboard : undefined;
};
async function corpo(init?: RequestInit): Promise<{p: Rec; arquivos: Map<string, File>}> {
  const arquivos = new Map<string, File>(), b = init?.body;
  if (b instanceof FormData) {
    const p: Rec = {};
    for (const [k, v] of b.entries()) { if (typeof v === 'string') p[k] = v; else arquivos.set(k, v as File); }
    return {p, arquivos};
  }
  try { return {p: typeof b === 'string' ? JSON.parse(b) : {}, arquivos}; } catch { return {p: {}, arquivos}; }
}
async function arquivo(cx: Caixa, f: File | undefined, tipo: 'arquivo' | 'foto', legenda: string | undefined, kb: Rec[][] | undefined, id: number): Promise<Saida | null> {
  if (!f) return null;
  const u = new Uint8Array(await f.arrayBuffer());
  const nome = f.name || (tipo === 'foto' ? 'foto.jpg' : 'arquivo.pdf'), mime = f.type || (tipo === 'foto' ? 'image/jpeg' : 'application/pdf');
  if (cx.bytes + u.length > LIMITE_BYTES) return {tipo: 'texto', id, html: `⚠️ <b>${nome}</b> ficou de fora: o pedido passou do tamanho que o chat do site recebe de uma vez. Peça em partes ou pelo Telegram.`};
  cx.bytes += u.length;
  return {tipo, id, nome, mime, b64: base64(u), legenda, kb};
}
const acha = (cx: Caixa, id: number) => cx.msgs.find(m => m.id === id && m.tipo !== 'apagar');

async function capturar(cx: Caixa, metodo: string, init?: RequestInit): Promise<Rec> {
  const {p, arquivos} = await corpo(init), novo = () => ++cx.seq;
  switch (metodo) {
    case 'sendMessage': { const id = novo(); cx.msgs.push({tipo: 'texto', id, html: String(p.text || ''), kb: kbDe(p.reply_markup)}); return {ok: true, result: {message_id: id}}; }
    case 'editMessageText': {
      const id = Number(p.message_id), m = acha(cx, id);
      if (m) { m.html = String(p.text || ''); m.kb = kbDe(p.reply_markup); } else if (id) cx.msgs.push({tipo: 'texto', id, html: String(p.text || ''), kb: kbDe(p.reply_markup)});
      return {ok: !!id, result: {message_id: id}};
    }
    case 'editMessageReplyMarkup': {
      const id = Number(p.message_id), m = acha(cx, id), kb = kbDe(p.reply_markup);
      if (m) m.kb = kb; else if (id) cx.msgs.push({tipo: 'texto', id, kb});
      return {ok: !!id, result: {message_id: id}};
    }
    case 'sendDocument': case 'sendPhoto': {
      const id = novo(), tipo = metodo === 'sendPhoto' ? 'foto' : 'arquivo';
      const s = await arquivo(cx, arquivos.get(tipo === 'foto' ? 'photo' : 'document'), tipo, p.caption, kbDe(p.reply_markup), id);
      if (!s) return {ok: false, description: 'sem arquivo'};
      cx.msgs.push(s);
      return {ok: true, result: {message_id: id}}; // sem file_id: o link "Abrir PDF" do Telegram não se aplica ao site
    }
    case 'sendMediaGroup': {
      let media: Rec[] = []; try { media = JSON.parse(String(p.media || '[]')); } catch { /* vazio */ }
      const out: Rec[] = [];
      for (const m of media) {
        const id = novo(), chave = String(m.media || '').replace(/^attach:\/\//, '');
        const s = await arquivo(cx, arquivos.get(chave), m.type === 'document' ? 'arquivo' : 'foto', m.caption, undefined, id);
        if (s) { cx.msgs.push(s); out.push({message_id: id}); }
      }
      return {ok: out.length > 0, result: out};
    }
    case 'deleteMessage': { const id = Number(p.message_id); cx.msgs = cx.msgs.filter(m => m.id !== id); if (id) cx.msgs.push({tipo: 'apagar', id}); return {ok: true, result: true}; }
    case 'getFile': case 'getMe': return {ok: false, description: 'não disponível no site'};
    default: return {ok: true, result: true}; // answerCallbackQuery, sendChatAction, setMyCommands…
  }
}

/** Troca o fetch uma vez: só as chamadas ao Telegram feitas DENTRO de rodarNoSite são desviadas. */
export function instalarSite() {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const cx = als.getStore();
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    const m = cx ? url.match(RE_TG) : null;
    if (!cx || !m) return fetchOriginal(input as RequestInfo, init);
    const r = await capturar(cx, m[1], init);
    return new Response(JSON.stringify(r), {headers: {'Content-Type': 'application/json'}});
  };
}
export async function rodarNoSite(base: number, fn: () => Promise<unknown>) {
  const cx: Caixa = {msgs: [], seq: base, bytes: 0};
  await als.run(cx, fn);
  return cx.msgs;
}
/** De onde veio o pedido, para o PDF e o lançamento dizerem "pelo site" ou "pelo Telegram". */
export const canal = () => (als.getStore() ? 'site' : 'Telegram');
export const _teste = {capturar, base64};
