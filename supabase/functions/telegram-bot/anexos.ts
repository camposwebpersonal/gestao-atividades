// Anexos dos lançamentos pelo bot do Telegram (Ricardo, 13/12/2026):
// depois de um relatório, a pessoa pede as fotos e os PDFs ligados àqueles lançamentos e recebe tudo
// arrumado por lançamento: fotos em álbum, PDFs como documento, cada grupo com uma legenda curta.
// Só sai o que está no relatório que a pessoa já pode ver (o relatório é montado de novo com o acesso dela).
// Onde os anexos ficam:
//  • fotos antigas da galeria dos lançamentos: entity_images (i.ibb.co ou o armazenamento do Supabase);
//  • anexos novos (PDF ou imagem) de contas, lançamentos e subitens: anexos + anexo_links, bucket privado "anexos"
//    (um arquivo pode servir vários lançamentos, como uma fatura agrupada). Ver /mnt/project-files/notas/anexos-api.md.
import {norm} from './periodo.ts';
import type {Linha, Relatorio} from './relatorio.ts';

type Rec = Record<string, any>;
export type Tipo = 'i' | 'p' | 'a'; // imagens, PDFs, tudo
export type Anexo = {id: string; kind: 'img' | 'pdf'; url?: string; path?: string; nome: string; mime: string; mapa?: string; sub?: string; pagina?: number};
export type Pacote = {chave: string; linhas: Linha[]; anexos: Anexo[]};
export type Lista = {pacotes: Pacote[]; imgs: number; pdfs: number};

const BUCKET = 'anexos';
export const MAX_POR_VEZ = 30; // arquivos por pedido (o resto vem no botão "Enviar os próximos")

const ehPdf = (mime: string, nome: string) => /pdf/i.test(mime) || /\.pdf$/i.test(nome);
const mimeDaUrl = (u: string) => (/\.png(\?|$)/i.test(u) ? 'image/png' : /\.webp(\?|$)/i.test(u) ? 'image/webp' : /\.pdf(\?|$)/i.test(u) ? 'application/pdf' : 'image/jpeg');
const lotes = async (ids: string[], fn: (l: string[]) => Promise<Rec[]>) => { const out: Rec[] = []; for (let i = 0; i < ids.length; i += 150) out.push(...await fn(ids.slice(i, i + 150))); return out; };

/** Mesma ordem do PDF: primeiro o que aguarda (atrasados no topo), depois os concluídos. */
export function ordem(r: Relatorio) {
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  return [...abertos, ...r.linhas.filter(l => l.concluido)];
}

/** Liga cada anexo do cofre aos lançamentos do relatório (pela própria linha ou por um subitem dela). */
type Ligacao = {linha: string; anexo: string; sub?: string; pagina?: number};
async function ligacoes(db: any, entidade: 'conta' | 'item' | 'subitem', ids: string[]): Promise<Rec[]> {
  if (!ids.length) return [];
  return lotes(ids, async l => {
    const {data, error} = await db.from('anexo_links').select('entidade_id,anexo_id,pagina').eq('entidade', entidade).in('entidade_id', l).limit(5000);
    if (error) throw new Error('Não consegui ler os anexos agora.');
    return data || [];
  });
}

/** Todos os anexos dos lançamentos do relatório, agrupados (um pacote por lançamento; um arquivo que serve vários vira um pacote só). */
export async function listar(db: any, r: Relatorio): Promise<Lista> {
  const linhas = ordem(r), ids = linhas.map(l => l.id), pos = new Map(linhas.map((l, i) => [l.id, i]));
  if (!ids.length || (r.tipo && r.tipo !== 'itens' && r.tipo !== 'contas')) return {pacotes: [], imgs: 0, pdfs: 0};
  const proprios = new Map<string, Anexo[]>(); // linha -> anexos só dela
  const add = (id: string, a: Anexo) => { const xs = proprios.get(id) || []; xs.push(a); proprios.set(id, xs); };
  const lig: Ligacao[] = [];
  if (r.tipo === 'contas') {
    for (const x of await ligacoes(db, 'conta', ids)) lig.push({linha: String(x.entidade_id), anexo: String(x.anexo_id), pagina: x.pagina ?? undefined});
  } else {
    // fotos da galeria do site (entity_images)
    const rows = await lotes(ids, async l => {
      const {data, error} = await db.from('entity_images').select('id,entity_id,imgbb_url,title,order_num,maps_url,created_at').eq('entity_type', 'item').in('entity_id', l).limit(5000);
      if (error) throw new Error('Não consegui ler as fotos agora.');
      return data || [];
    });
    rows.filter(x => x.imgbb_url && /^https:\/\//i.test(x.imgbb_url))
      .sort((a, b) => (Number(a.order_num) || 0) - (Number(b.order_num) || 0) || String(a.created_at).localeCompare(String(b.created_at)))
      .forEach(x => {
        const mime = mimeDaUrl(x.imgbb_url), pdf = ehPdf(mime, x.imgbb_url);
        add(String(x.entity_id), {id: 'img:' + x.id, kind: pdf ? 'pdf' : 'img', url: x.imgbb_url, nome: String(x.title || '').trim() || (pdf ? 'anexo.pdf' : 'foto.jpg'), mime,
          mapa: /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl)/i.test(x.maps_url || '') ? x.maps_url : undefined});
      });
    // anexos novos do lançamento e dos subitens dele
    for (const x of await ligacoes(db, 'item', ids)) lig.push({linha: String(x.entidade_id), anexo: String(x.anexo_id), pagina: x.pagina ?? undefined});
    const subs = await lotes(ids, async l => { const {data} = await db.from('subitems').select('id,item_id,description').in('item_id', l).limit(5000); return data || []; });
    const subDe = new Map(subs.map(s => [String(s.id), s]));
    for (const x of await ligacoes(db, 'subitem', [...subDe.keys()])) {
      const s = subDe.get(String(x.entidade_id));
      if (s) lig.push({linha: String(s.item_id), anexo: String(x.anexo_id), sub: String(s.description || 'Subitem').trim(), pagina: x.pagina ?? undefined});
    }
  }
  // arquivos do cofre
  const anexoIds = [...new Set(lig.map(x => x.anexo))];
  const arqs = anexoIds.length ? await lotes(anexoIds, async l => { const {data} = await db.from('anexos').select('id,path,nome,mime').in('id', l); return data || []; }) : [];
  const arq = new Map(arqs.map(a => [String(a.id), a]));
  const linhasDe = new Map<string, Ligacao[]>();
  for (const x of lig) if (pos.has(x.linha) && arq.has(x.anexo)) { const xs = linhasDe.get(x.anexo) || []; if (!xs.some(y => y.linha === x.linha)) xs.push(x); linhasDe.set(x.anexo, xs); }
  const doCofre = (id: string, x: Ligacao): Anexo => {
    const a = arq.get(id)!, nome = String(a.nome || 'anexo').trim(), mime = String(a.mime || '') || mimeDaUrl(nome);
    return {id, kind: ehPdf(mime, nome) ? 'pdf' : 'img', path: String(a.path), nome, mime, sub: x.sub, pagina: x.pagina};
  };
  const compartilhados: {chave: number; p: Pacote}[] = [];
  for (const [id, xs] of linhasDe) {
    if (xs.length === 1) { add(xs[0].linha, doCofre(id, xs[0])); continue; }
    const ls = xs.map(x => linhas[pos.get(x.linha)!]).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
    compartilhados.push({chave: pos.get(ls[0].id)!, p: {chave: id, linhas: ls, anexos: [doCofre(id, {...xs[0], sub: undefined})]}});
  }
  const pacotes: Pacote[] = [];
  linhas.forEach((l, i) => {
    const xs = proprios.get(l.id);
    if (xs?.length) pacotes.push({chave: l.id, linhas: [l], anexos: xs});
    for (const c of compartilhados.filter(c => c.chave === i)) pacotes.push(c.p);
  });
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
// Faturas, boletos e recibos são os arquivos anexados aos lançamentos (Ricardo, 13/12/2026: "me dê todas as faturas de água desses lançamentos").
// Sozinhas, só valem como pedido de arquivo quando não é um relatório, gráfico ou pergunta de quantidade.
const RE_ARQUIVO = /\b(faturas?|boletos?|recibos?|notas? fiscais|nota fiscal|segundas? vias?|digitalizad[oa]s?|escanead[oa]s?)\b/;
export const pedeAnexo = (txt: string) => { const t = norm(txt); return RE_ANEXO.test(t) || (RE_ARQUIVO.test(t) && !/\b(relatorio|grafico|tabela|quant[oa]s?|total)\b/.test(t)); };
/** Que tipo de anexo foi pedido e o resto do pedido (sem as palavras de anexo), para achar a área. */
export function lerPedidoAnexo(txt: string): {tipo: Tipo; resto: string} {
  const n = ' ' + norm(txt) + ' ';
  const img = /\b(fotos?|fotografias?|imagens?|prints?)\b/.test(n), pdf = /\bpdfs?\b/.test(n), tudo = /\b(anexos?|anexad[oa]s?|comprovantes?|tudo|todos|ambos|os dois|as duas)\b/.test(n) || RE_ARQUIVO.test(n);
  const tipo: Tipo = tudo || (img && pdf) ? 'a' : img ? 'i' : pdf ? 'p' : 'a';
  const resto = n.replace(/\b(anexos?|anexad[oa]s?|fotos?|fotografias?|imagens?|comprovantes?|prints?|pdfs?|faturas?|boletos?|recibos?|notas? fiscais|nota fiscal|segundas? vias?|digitalizad[oa]s?|escanead[oa]s?|vinculad[oa]s?|ligad[oa]s?|associad[oa]s?|atrelad[oa]s?|caso existam?|se existirem|se tiver|que existirem|me de|me manda|manda|mande|envia|envie|quero|dess[ea]s?|dest[ea]s?|ess[ea]s?|est[ea]s?|lancamentos?|relatorio|qualquer|todos?|todas?|ambos|os dois|as duas)\b/g, ' ').replace(/\s+/g, ' ').trim();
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
  return `${cab}\n\nEncontrei anexos em <b>${plural(lanc, r.tipo === 'contas' ? 'conta' : 'lançamento', r.tipo === 'contas' ? 'contas' : 'lançamentos')}</b>:\n${contagem(l.imgs, l.pdfs)}${semArquivo(r, l)}\n\nO que você quer receber?`;
}

/** Quem não tem arquivo nenhum: assim a pessoa sabe que não ficou faltando nada no envio. Secretaria da Mulher: só a quantidade. */
function semArquivo(r: Relatorio, l: Lista) {
  const com = new Set(l.pacotes.flatMap(p => p.linhas.map(x => x.id)));
  const sem = ordem(r).filter(x => !com.has(x.id));
  if (!sem.length) return '';
  const nome = r.tipo === 'contas' ? ['conta', 'contas'] : ['lançamento', 'lançamentos'];
  if (/mulher/.test(norm(`${r.secretaria || ''} ${r.titulo || ''} ${sem.map(x => x.grupo).join(' ')}`))) return `\n\n🌿 ${plural(sem.length, nome[0], nome[1])} sem arquivo anexado.`;
  const MAX = 8, nomes = sem.slice(0, MAX).map(x => `• ${esc(cut(x.nome, 60))}`).join('\n');
  return `\n\n🌿 Sem arquivo anexado (${sem.length}):\n${nomes}${sem.length > MAX ? `\n… e mais ${sem.length - MAX}` : ''}`;
}

const subsDe = (p: Pacote) => [...new Set(p.anexos.map(a => a.sub).filter(Boolean) as string[])].map(x => cut(x, 40)).join(', ');
/** Legenda de um anexo que vai sozinho (depois do primeiro do pacote). */
export const legendaArquivo = (a: Anexo) => `📄 ${esc(cut(a.nome, 100))}${a.sub ? `\n↳ ${esc(cut('Subitem: ' + a.sub, 120))}` : ''}${a.pagina ? `\n📑 Página ${a.pagina}` : ''}`;
/** Legenda de um pacote (vai na primeira foto do álbum ou no PDF). */
export function legenda(p: Pacote, n: number, r: Relatorio) {
  const t = legendaBase(p, n, r);
  // Secretaria da Mulher (liberada em 13/12/2026 para quem tem acesso): a primeira linha, que aparece na notificação, não traz nome.
  return protegido(p, r) ? cut(`🔒 <b>Anexo ${n}</b> · Secretaria da Mulher\n${t}`, 1000) : t;
}
export const protegido = (p: Pacote, r: Relatorio) => /mulher/.test(norm(`${r.secretaria || ''} ${r.titulo || ''} ${p.linhas.map(l => l.grupo).join(' ')}`));
function legendaBase(p: Pacote, n: number, r: Relatorio) {
  const rot = r.rot;
  if (p.linhas.length === 1) {
    const l = p.linhas[0];
    const quando = !r.tipo || r.tipo === 'itens' ? (l.criado ? ` · ${rot.criado.toLowerCase()} ${l.criado}` : '') : '';
    const extra = r.tipo === 'contas' ? [l.campos[0], l.campos[2]].filter(v => v && v !== '—').join(' · ') : '';
    const mapa = p.anexos.find(a => a.mapa)?.mapa;
    return cut([`<b>${n}. ${esc(cut(l.nome, 120))}</b>`, `${TOM_EMOJI[l.tom]} ${esc(l.situacao)}${esc(quando)}`, extra ? esc(extra) : '',
      p.anexos.length > 1 ? `📎 ${contagem(p.anexos.filter(a => a.kind === 'img').length, p.anexos.filter(a => a.kind === 'pdf').length, false)}` : '',
      p.anexos.length === 1 && p.anexos[0].pagina ? `📑 Página ${p.anexos[0].pagina} do PDF` : '',
      subsDe(p) ? `↳ ${esc(cut('Inclui anexos de subitens: ' + subsDe(p), 160))}` : '',
      mapa ? `📍 <a href="${esc(mapa)}">Ver no mapa</a>` : ''].filter(Boolean).join('\n'), 1000);
  }
  // um comprovante que serve várias contas
  const linhas = p.linhas.slice(0, 6).map(l => `• ${esc(cut(l.nome, 50))}${l.criado ? ' · ' + esc(l.criado) : ''}${l.campos[2] && l.campos[2] !== '—' ? ' · ' + esc(l.campos[2]) : ''}`);
  if (p.linhas.length > 6) linhas.push(`… e mais ${p.linhas.length - 6}`);
  return cut(`<b>${n}. ${esc(cut(p.anexos[0].nome, 80))}</b>\n📎 ${r.tipo === 'contas' ? 'Comprovante' : 'Anexo'} de ${plural(p.linhas.length, r.tipo === 'contas' ? 'conta' : 'lançamento', r.tipo === 'contas' ? 'contas' : 'lançamentos')}:\n${linhas.join('\n')}`, 1000);
}

// ── envio ──
const HOSTS = (supa: string) => [/^i\.ibb\.co$/i, /^([a-z0-9-]+\.)?ibb\.co$/i, new RegExp('^' + supa.replace(/\./g, '\\.') + '$', 'i')];
/** Baixa o arquivo só de onde o site guarda anexos (nunca de um endereço qualquer). */
export async function baixar(db: any, a: Anexo, supabaseHost: string): Promise<Blob | null> {
  try {
    if (a.path) { const {data, error} = await db.storage.from(BUCKET).download(a.path); return error ? null : data; }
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
      form.append('caption', legendaUsada ? legendaArquivo(a) : cap); form.append('parse_mode', 'HTML');
      const nome = nomeArq(a, j);
      form.append('document', new Blob([b], {type: 'application/pdf'}), nome);
      const out = await api('sendDocument', form);
      if (out?.ok) { ok++; legendaUsada = true; if (aposPdf) await aposPdf(out, nome).catch(() => {}); } else falha++;
      await pausa(400);
    }
  }
  return {ok, falha};
}
