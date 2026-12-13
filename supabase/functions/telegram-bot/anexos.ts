// Anexos dos lançamentos pelo bot do Telegram (Ricardo, 13/12/2026):
// depois de um relatório, a pessoa pede as fotos e os PDFs ligados àqueles lançamentos e recebe tudo
// arrumado por lançamento: fotos em álbum, PDFs como documento, cada grupo com uma legenda curta.
// Só sai o que está no relatório que a pessoa já pode ver (o relatório é montado de novo com o acesso dela).
// Onde os anexos ficam:
//  • lançamentos (items): entity_images (fotos guardadas no site; i.ibb.co ou o armazenamento do Supabase);
//  • contas: conta_arquivos + conta_arquivo_links (bucket privado contas-comprovantes; um arquivo pode servir várias contas).
import {norm} from './periodo.ts';
import type {Linha, Relatorio} from './relatorio.ts';

type Rec = Record<string, any>;
export type Tipo = 'i' | 'p' | 'a'; // imagens, PDFs, tudo
export type Anexo = {id: string; kind: 'img' | 'pdf'; url?: string; path?: string; nome: string; mime: string; mapa?: string};
export type Pacote = {chave: string; linhas: Linha[]; anexos: Anexo[]};
export type Lista = {pacotes: Pacote[]; imgs: number; pdfs: number};

const BUCKET_CONTAS = 'contas-comprovantes';
export const MAX_POR_VEZ = 30; // arquivos por pedido (o resto vem no botão "Enviar os próximos")

const ehPdf = (mime: string, nome: string) => /pdf/i.test(mime) || /\.pdf$/i.test(nome);
const mimeDaUrl = (u: string) => (/\.png(\?|$)/i.test(u) ? 'image/png' : /\.webp(\?|$)/i.test(u) ? 'image/webp' : /\.pdf(\?|$)/i.test(u) ? 'application/pdf' : 'image/jpeg');
const lotes = async (ids: string[], fn: (l: string[]) => Promise<Rec[]>) => { const out: Rec[] = []; for (let i = 0; i < ids.length; i += 150) out.push(...await fn(ids.slice(i, i + 150))); return out; };

/** Mesma ordem do PDF: primeiro o que aguarda (atrasados no topo), depois os concluídos. */
export function ordem(r: Relatorio) {
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  return [...abertos, ...r.linhas.filter(l => l.concluido)];
}

/** Todos os anexos dos lançamentos do relatório, agrupados (um pacote por lançamento; nas contas, um por arquivo). */
export async function listar(db: any, r: Relatorio): Promise<Lista> {
  const linhas = ordem(r), ids = linhas.map(l => l.id), pos = new Map(linhas.map((l, i) => [l.id, i]));
  const pacotes: Pacote[] = [];
  if (!ids.length) return {pacotes, imgs: 0, pdfs: 0};
  if (!r.tipo || r.tipo === 'itens') {
    const rows = await lotes(ids, async l => {
      const {data, error} = await db.from('entity_images').select('id,entity_id,imgbb_url,title,order_num,maps_url,created_at').eq('entity_type', 'item').in('entity_id', l).limit(5000);
      if (error) throw new Error('Não consegui ler as fotos agora.');
      return data || [];
    });
    const por = new Map<string, Rec[]>();
    for (const x of rows) if (x.imgbb_url && /^https:\/\//i.test(x.imgbb_url)) { const a = por.get(x.entity_id) || []; a.push(x); por.set(x.entity_id, a); }
    for (const l of linhas) {
      const xs = (por.get(l.id) || []).sort((a, b) => (Number(a.order_num) || 0) - (Number(b.order_num) || 0) || String(a.created_at).localeCompare(String(b.created_at)));
      if (!xs.length) continue;
      pacotes.push({chave: l.id, linhas: [l], anexos: xs.map(x => {
        const mime = mimeDaUrl(x.imgbb_url), pdf = ehPdf(mime, x.imgbb_url);
        return {id: String(x.id), kind: pdf ? 'pdf' : 'img', url: x.imgbb_url, nome: String(x.title || '').trim() || (pdf ? 'anexo.pdf' : 'foto.jpg'), mime, mapa: /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl)/i.test(x.maps_url || '') ? x.maps_url : undefined};
      })});
    }
  } else if (r.tipo === 'contas') {
    const links = await lotes(ids, async l => {
      const {data, error} = await db.from('conta_arquivo_links').select('conta_id,arquivo_id,pagina').in('conta_id', l).limit(5000);
      if (error) throw new Error('Não consegui ler os comprovantes agora.');
      return data || [];
    });
    const arqIds = [...new Set(links.map(x => String(x.arquivo_id)))];
    const arqs = arqIds.length ? await lotes(arqIds, async l => { const {data} = await db.from('conta_arquivos').select('id,path,nome,mime').in('id', l); return data || []; }) : [];
    const arq = new Map(arqs.map(a => [String(a.id), a]));
    const contasDe = new Map<string, Linha[]>();
    for (const x of links) {
      const l = linhas[pos.get(String(x.conta_id)) ?? -1];
      if (!l || !arq.has(String(x.arquivo_id))) continue;
      const a = contasDe.get(String(x.arquivo_id)) || [];
      if (!a.includes(l)) a.push(l);
      contasDe.set(String(x.arquivo_id), a);
    }
    for (const [id, ls] of [...contasDe.entries()].sort((a, b) => Math.min(...a[1].map(l => pos.get(l.id)!)) - Math.min(...b[1].map(l => pos.get(l.id)!)))) {
      const a = arq.get(id)!, nome = String(a.nome || 'comprovante').trim(), mime = String(a.mime || '');
      ls.sort((x, y) => pos.get(x.id)! - pos.get(y.id)!);
      pacotes.push({chave: id, linhas: ls, anexos: [{id, kind: ehPdf(mime, nome) ? 'pdf' : 'img', path: String(a.path), nome, mime: mime || mimeDaUrl(nome)}]});
    }
  }
  const todos = pacotes.flatMap(p => p.anexos);
  return {pacotes, imgs: todos.filter(a => a.kind === 'img').length, pdfs: todos.filter(a => a.kind === 'pdf').length};
}

/** Só as imagens, só os PDFs ou tudo; pacotes sem nada do tipo pedido saem. */
export function filtrar(l: Lista, t: Tipo): Pacote[] {
  return l.pacotes.map(p => ({...p, anexos: p.anexos.filter(a => t === 'a' || (t === 'i' ? a.kind === 'img' : a.kind === 'pdf'))})).filter(p => p.anexos.length);
}

/** Corta a lista em uma remessa de até MAX_POR_VEZ arquivos, sem partir um lançamento no meio (a não ser que ele sozinho passe do limite). */
export function remessa(ps: Pacote[], inicio: number, max = MAX_POR_VEZ) {
  const out: Pacote[] = []; let n = 0, i = inicio;
  for (; i < ps.length; i++) {
    const k = ps[i].anexos.length;
    if (out.length && n + k > max) break;
    out.push(k > max ? {...ps[i], anexos: ps[i].anexos.slice(0, max)} : ps[i]); n += Math.min(k, max);
  }
  return {pacotes: out, arquivos: n, proximo: i < ps.length ? i : null};
}

// ── pedido escrito: "manda as fotos", "comprovantes das contas de água", "todos os anexos" ──
const RE_ANEXO = /\b(anexos?|anexad[oa]s?|fotos?|fotografias?|imagens?|comprovantes?|prints?)\b/;
export const pedeAnexo = (txt: string) => RE_ANEXO.test(norm(txt));
/** Que tipo de anexo foi pedido e o resto do pedido (sem as palavras de anexo), para achar a área. */
export function lerPedidoAnexo(txt: string): {tipo: Tipo; resto: string} {
  const n = ' ' + norm(txt) + ' ';
  const img = /\b(fotos?|fotografias?|imagens?|prints?)\b/.test(n), pdf = /\bpdfs?\b/.test(n), tudo = /\b(anexos?|anexad[oa]s?|comprovantes?|tudo|todos|ambos|os dois|as duas)\b/.test(n);
  const tipo: Tipo = tudo || (img && pdf) ? 'a' : img ? 'i' : pdf ? 'p' : 'a';
  const resto = n.replace(/\b(anexos?|anexad[oa]s?|fotos?|fotografias?|imagens?|comprovantes?|prints?|pdfs?|vinculad[oa]s?|ligad[oa]s?|dess[ea]s?|dest[ea]s?|ess[ea]s?|est[ea]s?|lancamentos?|relatorio|qualquer|todos?|todas?|ambos|os dois|as duas)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return {tipo, resto};
}

// ── textos (acolhedores, curtos, mesma hierarquia em todas as mensagens) ──
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const TOM_EMOJI: Record<Linha['tom'], string> = {done: '✅', late: '⏰', pending: '⏳', doing: '🔄'};
export const contagem = (i: number, p: number, icones = true) => [i ? `${icones ? '🖼️ ' : ''}${plural(i, 'imagem', 'imagens')}` : '', p ? `${icones ? '📄 ' : ''}${plural(p, 'PDF', 'PDFs')}` : ''].filter(Boolean).join(' · ');

/** Mensagem de escolha (ou de "nada encontrado") depois de tocar em 📎 Ver anexos. */
export function textoEscolha(r: Relatorio, l: Lista) {
  const cab = `📎 <b>Anexos · ${esc(cut(r.titulo, 60))}</b>\n🗓️ ${esc(r.semPeriodo ? 'Situação atual' : r.periodo.label)}`;
  if (!l.pacotes.length) return `${cab}\n\n🌿 Nenhum ${r.tipo === 'contas' ? 'conta' : 'lançamento'} deste relatório tem foto ou PDF anexado ainda.\nQuando alguém anexar no site, aparece aqui também.`;
  const lanc = new Set(l.pacotes.flatMap(p => p.linhas.map(x => x.id))).size;
  return `${cab}\n\nEncontrei anexos em <b>${plural(lanc, r.tipo === 'contas' ? 'conta' : 'lançamento', r.tipo === 'contas' ? 'contas' : 'lançamentos')}</b>:\n${contagem(l.imgs, l.pdfs)}\n\nO que você quer receber?`;
}

/** Legenda de um pacote (vai na primeira foto do álbum ou no PDF). */
export function legenda(p: Pacote, n: number, r: Relatorio) {
  const rot = r.rot;
  if (p.linhas.length === 1) {
    const l = p.linhas[0];
    const quando = !r.tipo || r.tipo === 'itens' ? (l.criado ? ` · ${rot.criado.toLowerCase()} ${l.criado}` : '') : '';
    const extra = r.tipo === 'contas' ? [l.campos[0], l.campos[2]].filter(v => v && v !== '—').join(' · ') : '';
    const mapa = p.anexos.find(a => a.mapa)?.mapa;
    return cut([`<b>${n}. ${esc(cut(l.nome, 120))}</b>`, `${TOM_EMOJI[l.tom]} ${esc(l.situacao)}${esc(quando)}`, extra ? esc(extra) : '',
      p.anexos.length > 1 ? `📎 ${contagem(p.anexos.filter(a => a.kind === 'img').length, p.anexos.filter(a => a.kind === 'pdf').length, false)}` : '',
      mapa ? `📍 <a href="${esc(mapa)}">Ver no mapa</a>` : ''].filter(Boolean).join('\n'), 1000);
  }
  // um comprovante que serve várias contas
  const linhas = p.linhas.slice(0, 6).map(l => `• ${esc(cut(l.nome, 50))}${l.criado ? ' · ' + esc(l.criado) : ''}${l.campos[2] && l.campos[2] !== '—' ? ' · ' + esc(l.campos[2]) : ''}`);
  if (p.linhas.length > 6) linhas.push(`… e mais ${p.linhas.length - 6}`);
  return cut(`<b>${n}. ${esc(cut(p.anexos[0].nome, 80))}</b>\n📎 Comprovante de ${plural(p.linhas.length, 'conta', 'contas')}:\n${linhas.join('\n')}`, 1000);
}

// ── envio ──
const HOSTS = (supa: string) => [/^i\.ibb\.co$/i, /^([a-z0-9-]+\.)?ibb\.co$/i, new RegExp('^' + supa.replace(/\./g, '\\.') + '$', 'i')];
/** Baixa o arquivo só de onde o site guarda anexos (nunca de um endereço qualquer). */
export async function baixar(db: any, a: Anexo, supabaseHost: string): Promise<Blob | null> {
  try {
    if (a.path) { const {data, error} = await db.storage.from(BUCKET_CONTAS).download(a.path); return error ? null : data; }
    if (!a.url) return null;
    const u = new URL(a.url);
    if (u.protocol !== 'https:' || !HOSTS(supabaseHost).some(re => re.test(u.hostname))) return null;
    const res = await fetch(u, {signal: AbortSignal.timeout(15000), redirect: 'error'});
    if (!res.ok) return null;
    const b = await res.blob();
    return b.size > 0 && b.size <= 20 * 1024 * 1024 ? b : null;
  } catch (_) { return null; }
}
const nomeArq = (a: Anexo, i: number) => {
  const ext = a.kind === 'pdf' ? '.pdf' : /png/.test(a.mime) ? '.png' : /webp/.test(a.mime) ? '.webp' : '.jpg';
  const base = norm(a.nome).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || (a.kind === 'pdf' ? 'anexo' : 'foto');
  return base.replace(/_(pdf|jpe?g|png|webp)$/, '') + (i ? `_${i + 1}` : '') + ext;
};
const pausa = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Envia uma remessa: fotos de cada pacote em álbum (até 10), PDFs como documento. Devolve quantos arquivos foram e quantos falharam. */
export async function enviar(token: string, db: any, chat: string, r: Relatorio, ps: Pacote[], numInicial: number, supabaseHost: string,
  aposPdf?: (out: Rec, nome: string) => Promise<void>) {
  const api = (m: string, form: FormData) => fetch(`https://api.telegram.org/bot${token}/${m}`, {method: 'POST', body: form}).then(x => x.json()).catch(() => ({ok: false}));
  let ok = 0, falha = 0;
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k], cap = legenda(p, numInicial + k, r);
    const imgs = p.anexos.filter(a => a.kind === 'img'), pdfs = p.anexos.filter(a => a.kind === 'pdf');
    let legendaUsada = false;
    for (let i = 0; i < imgs.length; i += 10) {
      const lote = imgs.slice(i, i + 10), blobs = await Promise.all(lote.map(a => baixar(db, a, supabaseHost)));
      const prontos = lote.map((a, j) => ({a, b: blobs[j], j})).filter(x => x.b);
      falha += lote.length - prontos.length;
      if (!prontos.length) continue;
      const form = new FormData(); form.append('chat_id', chat);
      let out: Rec;
      if (prontos.length === 1) {
        const x = prontos[0];
        if (!legendaUsada) { form.append('caption', cap); form.append('parse_mode', 'HTML'); }
        form.append('photo', x.b!, nomeArq(x.a, i + x.j));
        out = await api('sendPhoto', form);
        if (!out?.ok) { // foto grande demais ou formato estranho: vai como arquivo
          const f2 = new FormData(); f2.append('chat_id', chat); if (!legendaUsada) { f2.append('caption', cap); f2.append('parse_mode', 'HTML'); }
          f2.append('document', x.b!, nomeArq(x.a, i + x.j)); out = await api('sendDocument', f2);
        }
      } else {
        form.append('media', JSON.stringify(prontos.map((x, q) => ({type: 'photo', media: `attach://f${q}`, ...(q === 0 && !legendaUsada ? {caption: cap, parse_mode: 'HTML'} : {})}))));
        prontos.forEach((x, q) => form.append(`f${q}`, x.b!, nomeArq(x.a, i + x.j)));
        out = await api('sendMediaGroup', form);
        if (!out?.ok) { // tenta um por um, como arquivo, para não perder nada
          for (const [q, x] of prontos.entries()) {
            const f2 = new FormData(); f2.append('chat_id', chat); if (q === 0 && !legendaUsada) { f2.append('caption', cap); f2.append('parse_mode', 'HTML'); }
            f2.append('document', x.b!, nomeArq(x.a, i + x.j)); const o = await api('sendDocument', f2); if (o?.ok) ok++; else falha++; await pausa(300);
          }
          legendaUsada = true; continue;
        }
      }
      if (out?.ok) { ok += prontos.length; legendaUsada = true; } else falha += prontos.length;
      await pausa(400);
    }
    for (const [j, a] of pdfs.entries()) {
      const b = await baixar(db, a, supabaseHost);
      if (!b) { falha++; continue; }
      const form = new FormData(); form.append('chat_id', chat);
      form.append('caption', legendaUsada ? `📄 ${esc(cut(a.nome, 120))}` : cap); form.append('parse_mode', 'HTML');
      const nome = nomeArq(a, j);
      form.append('document', new Blob([b], {type: 'application/pdf'}), nome);
      const out = await api('sendDocument', form);
      if (out?.ok) { ok++; legendaUsada = true; if (aposPdf) await aposPdf(out, nome).catch(() => {}); } else falha++;
      await pausa(400);
    }
  }
  return {ok, falha};
}
