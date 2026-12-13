// Resumos diário, semanal e mensal pelo Telegram (Gestão de Atividades · Prefeitura de Sertânia).
// Chamada pelo pg_cron (cabeçalho x-cron-secret, ação "run") só quando um resumo venceu, ou pelo
// painel de um administrador (login) para ver a prévia ou mandar um resumo de teste.
import {createClient} from 'npm:@supabase/supabase-js@2';
import {montarResumo, paraTelegram, paraTexto, partes, type Rec, type Tipo} from './resumo.ts';

const SITE = 'https://camposwebpersonal.github.io/gestao-atividades/';
const TIPOS: Tipo[] = ['diario', 'semanal', 'mensal'];
const CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS'};
const TG_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {...CORS, 'Content-Type': 'application/json'}});
const COLS = 'id,nome,telefone,escopo,escopo_id,ativo,modo,resumo_diario,resumo_semanal,resumo_mensal,secretaria_ids,grupo_ids,telegram_chat_id,user_id';
/** Login ligado: o resumo respeita o que esse login vê no site (mesma regra do bot). */
async function comAcesso(dest: Rec): Promise<Rec> {
  if (!dest?.user_id) return dest;
  const {data, error} = await db.rpc('pms_bot_grupos', {p_user: String(dest.user_id)});
  if (error) throw new Error('Não consegui conferir o acesso de ' + (dest.nome || 'um destinatário'));
  return {...dest, permitidos: (data || []).map((g: Rec) => String(g.id))};
}

async function sendTelegram(chatId: string, texto: string): Promise<{ok: boolean; detail: string}> {
  if (!TG_TOKEN) return {ok: false, detail: 'Telegram: falta o segredo TELEGRAM_BOT_TOKEN no Supabase.'};
  let last = '';
  for (const parte of partes(paraTelegram(texto))) {
    const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({chat_id: chatId, text: parte, parse_mode: 'HTML', link_preview_options: {is_disabled: true}})});
    const data = await res.json().catch(() => ({}));
    if (!data?.ok) return {ok: false, detail: `Telegram ${res.status} ${String(data?.description || '').slice(0, 200)}`};
    last = String(data.result?.message_id ?? '');
  }
  return {ok: true, detail: `Telegram entregue (${last})`};
}

async function dados(tipo: Tipo, reservar: boolean) {
  const {data: jan, error} = await db.rpc('pms_resumo_janela', {p_tipo: tipo, p_reservar: reservar});
  if (error) throw new Error(error.message);
  if (!jan) return null;
  const [reg, atr, ant, cfg, secs, grs] = await Promise.all([
    db.rpc('pms_resumo_registros', {p_inicio: jan.inicio, p_fim: jan.fim}),
    db.rpc('pms_resumo_atrasados'),
    db.rpc('pms_resumo_novos', {p_inicio: jan.anterior_inicio, p_fim: jan.inicio}),
    db.from('aviso_resumos_config').select('*').eq('id', 1).maybeSingle(),
    db.from('secretarias').select('id,name').limit(1000),
    db.from('atividades').select('id,name').limit(3000),
  ]);
  for (const r of [reg, atr, ant]) if (r.error) throw new Error(r.error.message);
  return {
    jan, registros: reg.data || [], atrasados: atr.data || [], anteriores: ant.data || [], cfg: cfg.data || {},
    nomes: {secretarias: Object.fromEntries((secs.data || []).map((s: Rec) => [s.id, s.name])), grupos: Object.fromEntries((grs.data || []).map((g: Rec) => [g.id, g.name]))},
  };
}

function texto(tipo: Tipo, d: NonNullable<Awaited<ReturnType<typeof dados>>>, dest: Rec, teste = false) {
  return montarResumo({tipo, inicio: d.jan.inicio, fim: d.jan.fim, registros: d.registros, atrasados: d.atrasados, anteriores: d.anteriores, dest, nomes: d.nomes, site: SITE, teste}, d.cfg.enviar_sem_movimento !== false);
}

async function enviar(dest: Rec, r: {titulo: string; texto: string}) {
  const out = await sendTelegram(dest.telegram_chat_id, r.texto);
  await db.from('whatsapp_log').insert({recipient_id: dest.id, nome: dest.nome, telefone: dest.telefone, titulo: r.titulo, mensagem: paraTexto(r.texto), status: out.ok ? 'enviado' : 'erro', detalhe: out.detail});
  return out;
}

async function rodar() {
  const {data: pend} = await db.rpc('pms_resumos_pendentes');
  const feitos: Rec[] = [];
  for (const tipo of TIPOS.filter(t => (pend || []).includes(t))) {
    const d = await dados(tipo, true);
    if (!d) continue; // outro disparo já reservou este período
    const {data: dests} = await db.from('whatsapp_recipients').select(COLS).eq('ativo', true).in('modo', ['resumo', 'ambos']).eq(`resumo_${tipo}`, true);
    let enviados = 0, falhas = 0, pulados = 0;
    for (const dest of dests || []) {
      if (!dest.telegram_chat_id) { falhas++; await db.from('whatsapp_log').insert({recipient_id: dest.id, nome: dest.nome, telefone: dest.telefone, titulo: `Resumo ${tipo}`, mensagem: '', status: 'erro', detalhe: 'Telegram ainda não ligado para esta pessoa.'}); continue; }
      const dd = await comAcesso(dest).catch(() => null);
      if (!dd) { falhas++; continue; }
      const r = texto(tipo, d, dd);
      if (r.pular) { pulados++; continue; }
      const out = await enviar(dest, r).catch(e => ({ok: false, detail: String(e)}));
      out.ok ? enviados++ : falhas++;
    }
    if (d.jan.id) await db.from('aviso_resumos_execucoes').update({enviados, falhas}).eq('id', d.jan.id);
    feitos.push({tipo, periodo: d.jan.periodo, enviados, falhas, pulados});
  }
  return {ok: true, feitos};
}

async function adminFrom(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const {data} = await db.auth.getUser(token);
  if (!data?.user) return null;
  const {data: u} = await db.from('users').select('id,role,is_admin').eq('id', data.user.id).maybeSingle();
  return u && (u.role === 'admin' || u.is_admin === true) ? data.user : null;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', {headers: CORS});
  let body: Rec = {};
  try { body = await req.json(); } catch { /* sem corpo */ }
  try {
    const secret = req.headers.get('x-cron-secret');
    if (secret) {
      const {data: ok} = await db.rpc('pms_whatsapp_check_secret', {candidate: secret});
      if (!ok) return json({error: 'não autorizado'}, 401);
      if (body.action !== 'preview' && body.action !== 'test') return json(await rodar());
    } else if (!await adminFrom(req)) return json({error: 'Somente administradores.'}, 401);
    const tipo: Tipo = TIPOS.includes(body.tipo) ? body.tipo : 'diario';
    const {data: dest0} = body.recipient_id ? await db.from('whatsapp_recipients').select(COLS).eq('id', body.recipient_id).maybeSingle() : {data: {nome: 'Prévia', escopo: 'todos'}};
    const dest = dest0 ? await comAcesso(dest0) : null;
    if (!dest) return json({ok: false, detail: 'Destinatário não encontrado.'}, 404);
    const d = await dados(tipo, false);
    if (!d) return json({ok: false, detail: 'Não foi possível montar o resumo.'}, 500);
    if (body.action === 'preview') { const r = texto(tipo, d, dest); return json({ok: true, titulo: r.titulo, text: paraTexto(r.texto)}); }
    if (body.action === 'test') {
      if (!dest.telegram_chat_id) return json({ok: false, detail: 'Esta pessoa ainda não ligou o Telegram.'}, 400);
      const r = texto(tipo, d, dest, true);
      const out = await enviar(dest, {titulo: '🧪 Teste · ' + r.titulo, texto: r.texto});
      return json(out, out.ok ? 200 : 502);
    }
    return json({error: 'ação desconhecida'}, 400);
  } catch (e) {
    console.error('avisos-resumos', e);
    return json({ok: false, detail: String((e as Error)?.message || e)}, 500);
  }
});
