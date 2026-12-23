// 📥 mulher-email-entrada (Ricardo, 19/12/2026: "se chegou um e-mail novo que é pra lançar, tem que lançar
// imediatamente sem autorização"). Recebe do Google Apps Script da conta mulher@sertania.pe.gov.br cada e-mail novo
// (a cada minuto) e grava na hora no site: ocorrência na ficha certa ou ficha nova "A CONFERIR", com os PDFs/imagens
// no cofre privado `anexos`. Regras em regras.ts. Script em tools/mulher-email-entrada.gs.
//
// Segurança, sem chave colada em lugar nenhum:
//  • POST {acao:'registrar', segredo}: o script prova que é a conta mulher@ mandando o próprio token do Google
//    (Authorization: Bearer); a função confere no Google (tokeninfo) o e-mail da conta e guarda só o sha256 do segredo
//    que o script gerou sozinho. Registrar de novo (mesma conta) troca o segredo.
//  • POST {acao:'email', …} com o cabeçalho x-mulher-segredo: grava.
// Nunca registra em log o conteúdo do e-mail.
import {createClient} from 'npm:@supabase/supabase-js@2';
import {classificar, acharFicha, textos} from './regras.ts';

const CONTA = 'mulher@sertania.pe.gov.br';
const GRUPO = '7665247b-610b-41d8-94cd-5b0f9c89155a';   // MULHERES CADASTRADAS
const MIMES: Record<string, string> = {'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'};
const MAX = 10 * 1024 * 1024;   // limite do cofre `anexos`

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), {status, headers: {'Content-Type': 'application/json'}});
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async (data: Uint8Array | string) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? new TextEncoder().encode(data) : data));
const b64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;
// o site grava extra_fields como texto JSON (jsonb do tipo string): lê dos dois jeitos
const efObj = (v: unknown): Rec => { let e = v; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e as Rec : {}; };

async function config() {
  const {data} = await db.from('mulher_email_config').select('*').eq('id', 1).maybeSingle();
  return data as Rec | null;
}

async function registrar(req: Request, body: Rec) {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const segredo = String(body.segredo || '');
  if (!tok || segredo.length < 32) return json({ok: false, erro: 'faltou o token do Google ou o segredo'}, 400);
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok));
  const info = r.ok ? await r.json() : {};
  if (String(info.email || '').toLowerCase() !== CONTA || String(info.email_verified) !== 'true') return json({ok: false, erro: `só a conta ${CONTA} pode ligar esta automação`}, 403);
  const {error} = await db.from('mulher_email_config').update({segredo_hash: await sha(segredo), registrado_em: new Date().toISOString(), ultimo_contato: new Date().toISOString(), ligado: true}).eq('id', 1);
  if (error) return json({ok: false, erro: 'não consegui guardar'}, 500);
  return json({ok: true, conta: CONTA});
}

async function guardarAnexo(subitemId: string, a: Rec) {
  const mime = String(a.mime || '').toLowerCase(), ext = MIMES[mime];
  if (!ext || !a.base64) return false;
  const bytes = b64(String(a.base64));
  if (!bytes.length || bytes.length > MAX) return false;
  const hash = await sha(bytes);
  let {data: ex} = await db.from('anexos').select('id').eq('atividade_id', GRUPO).eq('sha256', hash).maybeSingle();
  if (!ex) {
    const d = new Date(), path = `${GRUPO}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
    const up = await db.storage.from('anexos').upload(path, bytes, {contentType: mime, upsert: false});
    if (up.error) return false;
    const ins = await db.from('anexos').insert({atividade_id: GRUPO, path, nome: String(a.nome || `anexo.${ext}`).slice(0, 180), mime, tamanho: bytes.length, sha256: hash, created_by: null, created_by_name: '📥 E-mail mulher@ (automático)'}).select('id').single();
    if (ins.error) { await db.storage.from('anexos').remove([path]); ({data: ex} = await db.from('anexos').select('id').eq('atividade_id', GRUPO).eq('sha256', hash).maybeSingle()); if (!ex) return false; }
    else ex = ins.data;
  }
  const lk = await db.from('anexo_links').upsert({entidade: 'subitem', entidade_id: subitemId, anexo_id: ex!.id, created_by: null, created_by_name: '📥 E-mail mulher@ (automático)'}, {onConflict: 'entidade,entidade_id,anexo_id', ignoreDuplicates: true});
  return !lk.error;
}

async function receber(body: Rec, teste: boolean) {
  const msg_id = String(body.msg_id || '').toLowerCase();
  if (!/^[0-9a-f]{8,40}$/.test(msg_id)) return json({ok: false, erro: 'msg_id inválido'}, 400);
  const anexos: Rec[] = Array.isArray(body.anexos) ? body.anexos : [];
  const e = {de: String(body.de || ''), assunto: String(body.assunto || ''), corpo: String(body.corpo || ''), anexos: anexos.map(a => String(a.nome || '')), recebido_em: String(body.recebido_em || new Date().toISOString()), msg_id};
  const c = classificar(e);
  const ok = anexos.filter(a => MIMES[String(a.mime || '').toLowerCase()] && a.base64 && String(a.base64).length * 0.75 <= MAX).map(a => String(a.nome || 'anexo'));
  const fora = anexos.map(a => String(a.nome || 'anexo')).filter(n => !ok.includes(n));
  let item_id: string | null = null, por: string | null = null;
  if (c.relevante) {
    const {data: fichas} = await db.from('items').select('id,description,extra_fields').eq('atividade_id', GRUPO);
    const f = acharFicha(e, (fichas || []).map((r: Rec) => ({id: r.id, description: r.description, cpf: efObj(r.extra_fields).CPF, auto: efObj(r.extra_fields)._email_auto === true && efObj(r.extra_fields)._urgente_conferir === true})));
    if (f && !c.crianca) { item_id = f.id; por = f.por; }
  }
  const t = textos(e, c, ok, fora);
  const {data: g, error} = await db.rpc('pms_mulher_email_gravar', {p: {msg_id, recebido_em: e.recebido_em, origem: c.origem, relevante: c.relevante, item_id, tipo: c.tipo, teste, ...t}});
  if (error) { console.error('gravar falhou', error.code); return json({ok: false, erro: 'não consegui gravar'}, 500); }
  let guardados = 0;
  if (g?.subitem_id && anexos.length) {
    for (const a of anexos) if (await guardarAnexo(g.subitem_id, a)) guardados++;
    await db.from('mulher_email_entrada').update({anexos: guardados}).eq('msg_id', msg_id);
  }
  console.log('e-mail', g?.situacao, c.origem, g?.ja_existia ? 'repetido' : 'novo', `${guardados} anexo(s)`);
  return json({ok: true, situacao: g?.situacao, ja_existia: !!g?.ja_existia, por, anexos: guardados});
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ok: false, erro: 'use POST'}, 405);
  let body: Rec = {};
  try { body = await req.json(); } catch { return json({ok: false, erro: 'corpo inválido'}, 400); }
  try {
    if (body.acao === 'registrar') return await registrar(req, body);
    const cfg = await config(), s = req.headers.get('x-mulher-segredo') || '';
    if (!cfg?.segredo_hash || !s || await sha(s) !== cfg.segredo_hash) return json({ok: false, erro: 'não autorizado'}, 401);
    if (!cfg.ligado) return json({ok: true, pausado: true});
    await db.from('mulher_email_config').update({ultimo_contato: new Date().toISOString()}).eq('id', 1);
    if (body.acao === 'ping') return json({ok: true});
    if (body.acao === 'email') return await receber(body, body.teste === true);
    return json({ok: false, erro: 'ação desconhecida'}, 400);
  } catch (err) { console.error('erro', String((err as Error)?.name || 'erro')); return json({ok: false, erro: 'falha interna'}, 500); }
});
