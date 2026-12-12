// Bot do Telegram do Gestão de Atividades (Prefeitura de Sertânia).
// Recebe o webhook do Telegram: ativa os avisos (/start <código>) e atende pedidos de relatório
// em texto ou PDF, por botões (secretaria → espaço → período → formato) ou por frase escrita
// ("saneamento novembro pdf"). Só responde a quem já está cadastrado nos avisos, e só com os
// espaços que o escopo desse cadastro permite. Segredo: TELEGRAM_BOT_TOKEN (o mesmo dos avisos).
import {createClient} from 'npm:@supabase/supabase-js@2';
import {jsPDF} from 'npm:jspdf@2.5.2';
import {periodo, ultimosMeses, lerDatas, lerPeriodo, lerFormato, acharAlvo, norm, type Formato} from './periodo.ts';
import {gruposPermitidos, contagens, montar, texto, nomeArquivo, frase, SITE, type Grupo} from './relatorio.ts';
import {gerarPdf} from './pdf.ts';

type Rec = Record<string, any>;
const TG_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') || '';
const BOT_URL = `${Deno.env.get('SUPABASE_URL')}/functions/v1/telegram-bot`;
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {auth: {persistSession: false}});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
const LIMITE_HORA = 40; // relatórios por pessoa por hora (evita abuso e protege o plano grátis)

// ── Telegram ──
async function tg(method: string, payload: Rec = {}) {
  const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/${method}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)});
  return await res.json().catch(() => ({ok: false}));
}
// Mesmo cabeçalho secreto da whatsapp-notify (derivado do token; nunca sai do servidor).
async function tgSecret() {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pms-webhook:' + TG_TOKEN));
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 48);
}
const MENU_KB = {keyboard: [[{text: '📊 Pedir relatório'}, {text: '❓ Ajuda'}]], resize_keyboard: true, is_persistent: true};
const send = (chat: string, text: string, kb?: Rec) => tg('sendMessage', {chat_id: chat, text, parse_mode: 'HTML', link_preview_options: {is_disabled: true}, ...(kb ? {reply_markup: kb} : {})});
/** Troca a mensagem dos botões no lugar (conversa limpa); se não der, manda uma nova. */
async function show(chat: string, msgId: number | null, text: string, kb: Rec) {
  if (msgId) { const r = await tg('editMessageText', {chat_id: chat, message_id: msgId, text, parse_mode: 'HTML', link_preview_options: {is_disabled: true}, reply_markup: kb}); if (r?.ok) return; }
  await send(chat, text, kb);
}
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const btn = (text: string, data: string) => ({text, callback_data: data});
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// Ícone de cada secretaria (mesma identidade do "Universo Sertânia" do site).
const ICONES: [RegExp, string][] = [[/agricult/, '🌾'], [/saude/, '🩺'], [/educa/, '📚'], [/infra/, '🏗️'], [/servicos/, '💡'], [/defesa/, '🛡️'], [/social|assist/, '🤝'], [/cultura|turismo/, '🎭'], [/ambiente/, '🌳'], [/financ/, '💰'], [/desenvolv/, '📈'], [/administ/, '🏛️'], [/gabinete/, '⭐'], [/transport/, '🚌'], [/comunica/, '📣'], [/seguran/, '🚔'], [/cedoca/, '🎈'], [/esporte/, '⚽']];
const icone = (nome: string) => (ICONES.find(([re]) => re.test(norm(nome))) || [null, '🏙️'])[1];

// ── estado da conversa ──
async function lerEstado(chat: string): Promise<Rec> { const {data} = await db.from('telegram_bot_state').select('data').eq('chat_id', chat).maybeSingle(); return data?.data || {}; }
async function gravarEstado(chat: string, dest: Rec, data: Rec) { await db.from('telegram_bot_state').upsert({chat_id: chat, recipient_id: dest.id, data, updated_at: new Date().toISOString()}); }

async function destinatario(chat: string) {
  const {data} = await db.from('whatsapp_recipients').select('*').eq('telegram_chat_id', chat).maybeSingle();
  return data;
}

// ── passos ──
type Sel = {sec?: string; grp?: string; per?: string; fmt?: Formato};
const primeiroNome = (n: string) => String(n || '').replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || 'olá';

async function passoSecretaria(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const grupos = await gruposPermitidos(db, dest);
  const cont = await contagens(db, grupos.map(g => g.id));
  const porSec = new Map<string, {id: string; name: string; n: number}>();
  for (const g of grupos) { const s = porSec.get(g.secId) || {id: g.secId, name: g.secName, n: 0}; s.n += cont.get(g.id) || 0; porSec.set(g.secId, s); }
  const secs = [...porSec.values()].filter(s => s.n > 0).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!secs.length) return show(chat, msgId, '🌿 Ainda não há lançamentos nos espaços que você acompanha.', {inline_keyboard: []});
  if (secs.length === 1) { st.sel = {sec: secs[0].id}; await gravarEstado(chat, dest, st); return passoGrupo(chat, msgId, dest, st); }
  const rows: Rec[][] = [];
  if (st.last?.label) rows.push([btn(`🔁 Repetir: ${cut(st.last.label, 40)}`, 'r')]);
  for (let i = 0; i < secs.length; i += 2) rows.push(secs.slice(i, i + 2).map(s => btn(`${icone(s.name)} ${cut(s.name.replace(/^SECRETARIA (DE |DA |DO )?/i, ''), 22)}`, `s:${s.id}`)));
  if (dest.escopo === 'todos') rows.push([btn('🌐 Visão geral (todas as secretarias)', 's:*')]);
  await show(chat, msgId, `📊 <b>Relatório</b>\nDe qual secretaria, ${esc(primeiroNome(dest.nome))}?\n\n<i>Dica: você também pode escrever o pedido, por exemplo “saneamento novembro pdf”.</i>`, {inline_keyboard: rows});
}

async function passoGrupo(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const sel: Sel = st.sel || {};
  if (sel.sec === '*') { sel.grp = '*'; return passoPeriodo(chat, msgId, dest, st); }
  const todos = await gruposPermitidos(db, dest);
  const grupos = todos.filter(g => g.secId === sel.sec);
  const cont = await contagens(db, grupos.map(g => g.id));
  const lista = grupos.filter(g => cont.get(g.id)).sort((a, b) => (cont.get(b.id)! - cont.get(a.id)!));
  if (!lista.length) return passoSecretaria(chat, msgId, dest, st);
  if (lista.length === 1) { sel.grp = lista[0].id; st.sel = sel; await gravarEstado(chat, dest, st); return passoPeriodo(chat, msgId, dest, st); }
  const rows: Rec[][] = lista.slice(0, 24).map(g => [btn(`${cut(g.name, 44)} · ${cont.get(g.id)}`, `g:${g.id}`)]);
  rows.push([btn(`🏛️ Todos os espaços da secretaria`, 'g:*')]);
  const nTotal = todos.length && new Set(todos.map(g => g.secId)).size;
  if (nTotal > 1) rows.push([btn('⬅️ Voltar', 'm')]);
  await show(chat, msgId, `${icone(lista[0].secName)} <b>${esc(lista[0].secName)}</b>\nQual espaço?`, {inline_keyboard: rows});
}

async function rotulo(dest: Rec, sel: Sel) {
  const grupos = await gruposPermitidos(db, dest);
  if (sel.sec === '*') return '🌐 Todas as secretarias';
  if (sel.grp && sel.grp !== '*') { const g = grupos.find(x => x.id === sel.grp); return g ? `📁 ${g.name}` : ''; }
  const g = grupos.find(x => x.secId === sel.sec); return g ? `${icone(g.secName)} Todos os espaços · ${g.secName}` : '';
}

async function passoPeriodo(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const kb = {inline_keyboard: [
    [btn('Hoje', 'p:hoje'), btn('Ontem', 'p:ontem')],
    [btn('Últimos 7 dias', 'p:7d'), btn('Últimos 30 dias', 'p:30d')],
    [btn('Este mês', 'p:mes'), btn('Mês passado', 'p:mesp')],
    [btn('📅 Escolher o mês', 'pm'), btn('✍️ Escolher as datas', 'pd')],
    [btn('Este ano', 'p:ano'), btn('Desde o início', 'p:tudo')],
    [btn('⬅️ Voltar', 'm')],
  ]};
  await show(chat, msgId, `<b>${esc(await rotulo(dest, st.sel || {}))}</b>\nDe qual período?`, kb);
}

async function passoFormato(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const p = periodo(st.sel?.per || '');
  const kb = {inline_keyboard: [[btn('📝 Texto aqui', 'f:t'), btn('📄 PDF', 'f:p')], [btn('📝 + 📄 Os dois', 'f:a')], [btn('⬅️ Trocar o período', 'bp')]]};
  await show(chat, msgId, `<b>${esc(await rotulo(dest, st.sel || {}))}</b>\n🗓️ ${esc(p?.label || '')}\nComo prefere receber?`, kb);
}

async function gerar(chat: string, msgId: number | null, dest: Rec, st: Rec, fmt: Formato) {
  const sel: Sel = st.sel || {}, p = periodo(sel.per || '');
  if (!p) return passoPeriodo(chat, msgId, dest, st);
  const todos = await gruposPermitidos(db, dest);
  const grupos: Grupo[] = sel.sec === '*' ? todos : sel.grp && sel.grp !== '*' ? todos.filter(g => g.id === sel.grp) : todos.filter(g => g.secId === sel.sec);
  if (!grupos.length) return send(chat, 'Esse espaço não está entre os que você acompanha. Toque em 📊 Pedir relatório para escolher outro.', MENU_KB);
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já pediu muitos relatórios nesta hora. Tente de novo daqui a pouco.');
  if (msgId) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: msgId, reply_markup: {inline_keyboard: []}});
  await tg('sendChatAction', {chat_id: chat, action: fmt === 't' ? 'typing' : 'upload_document'});
  const r = await montar(db, grupos, p);
  const label = `${r.umGrupo ? r.titulo : r.titulo.replace(/^Todos os espaços · /, '')} · ${p.curto}`;
  st.last = {sel: {...sel, fmt: undefined}, label}; await gravarEstado(chat, dest, st);
  const depois = (pdf: boolean) => ({inline_keyboard: [[...(pdf ? [btn('📄 Receber em PDF', 'x:p')] : []), btn('🗓️ Outro período', 'bp')], [btn('📊 Novo relatório', 'm')]]});
  let detalhe = '';
  try {
    if (fmt === 't' || fmt === 'a' || !r.total) await send(chat, texto(r, dest.nome), depois(fmt === 't' && r.total > 0));
    if ((fmt === 'p' || fmt === 'a') && r.total) {
      const pdf = gerarPdf(jsPDF, r, String(dest.nome || '').replace(/\s*\(teste\)/i, ''));
      const form = new FormData();
      form.append('chat_id', chat);
      form.append('caption', `📄 <b>${esc(cut(r.titulo, 80))}</b>\n🗓️ ${esc(p.label)}\n${esc(cut(frase(r), 700))}`);
      form.append('parse_mode', 'HTML');
      form.append('reply_markup', JSON.stringify(depois(false)));
      form.append('document', new Blob([pdf], {type: 'application/pdf'}), nomeArquivo(r));
      const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendDocument`, {method: 'POST', body: form});
      const out = await res.json().catch(() => ({}));
      if (!out?.ok) throw new Error('Telegram recusou o PDF: ' + String(out?.description || res.status).slice(0, 160));
      detalhe = `PDF ${Math.round(pdf.length / 1024)} KB`;
    }
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: r.titulo, periodo: p.label, formato: fmt, linhas: r.total, status: 'enviado', detalhe: detalhe || null});
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 220);
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: r.titulo, periodo: p.label, formato: fmt, linhas: r.total, status: 'erro', detalhe: msg});
    await send(chat, '😕 Não consegui montar o PDF agora. O relatório em texto continua disponível: toque abaixo.', {inline_keyboard: [[btn('📝 Receber em texto', 'f:t')]]});
  }
}

const AJUDA = `❓ <b>Como pedir um relatório</b>

1. Toque em <b>📊 Pedir relatório</b>.
2. Escolha a secretaria, o espaço e o período.
3. Escolha receber em <b>texto</b>, em <b>PDF</b> ou os dois.

Ou escreva o pedido do seu jeito, por exemplo:
• <i>saneamento novembro pdf</i>
• <i>água de pipa últimos 7 dias</i>
• <i>infraestrutura mês passado</i>
• <i>saneamento 01/11/2026 a 15/11/2026 pdf</i>

Você recebe só os espaços que acompanha nos avisos. O PDF sai no mesmo padrão dos relatórios do site.`;

// ── pedido escrito ("saneamento novembro pdf") ──
async function pedidoEscrito(chat: string, dest: Rec, st: Rec, txt: string) {
  const grupos = await gruposPermitidos(db, dest);
  const secs = [...new Map(grupos.map(g => [g.secId, {id: g.secId, name: g.secName}])).values()];
  const alvo = acharAlvo(txt, grupos.map(g => ({id: g.id, name: g.name, secId: g.secId})), secs);
  const per = lerPeriodo(txt), fmt = lerFormato(txt);
  if (!alvo.grupos.length && !alvo.secretaria) {
    if (per && st.sel?.sec) { st.sel.per = per.code; await gravarEstado(chat, dest, st); return fmt ? gerar(chat, null, dest, st, fmt) : passoFormato(chat, null, dest, st); }
    return send(chat, `Não encontrei esse espaço entre os que você acompanha. 🙂\nToque em <b>📊 Pedir relatório</b> para escolher pelos botões, ou escreva, por exemplo: <i>saneamento novembro pdf</i>.`, MENU_KB);
  }
  if (alvo.grupos.length > 1) {
    st.sel = {per: per?.code, fmt: fmt || undefined}; st.pend = true; await gravarEstado(chat, dest, st);
    const cont = await contagens(db, alvo.grupos.map(g => g.id));
    return send(chat, 'Encontrei mais de um espaço com esse nome. Qual deles?', {inline_keyboard: alvo.grupos.slice(0, 10).map(g => [btn(`${cut(g.name, 40)} · ${cont.get(g.id) || 0}`, `g:${g.id}`)])});
  }
  const g = alvo.grupos[0];
  st.sel = g ? {sec: g.secId || undefined, grp: g.id, per: per?.code} : {sec: alvo.secretaria!.id, grp: '*', per: per?.code};
  st.pend = false; await gravarEstado(chat, dest, st);
  if (!per) return passoPeriodo(chat, null, dest, st);
  return gerar(chat, null, dest, st, fmt || 't');
}

// ── roteamento ──
async function aoReceber(update: Rec) {
  const cb = update.callback_query, msg = update.message;
  const chat = String(cb?.message?.chat?.id || msg?.chat?.id || '');
  if (!chat || (msg && msg.chat?.type !== 'private')) return;
  if (cb) tg('answerCallbackQuery', {callback_query_id: cb.id}).catch(() => {});
  const txt = String(msg?.text || '').trim();

  // Ativação dos avisos pelo link t.me/<bot>?start=<código> (o código troca depois de usado).
  const start = txt.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{8,64})$/);
  if (start) {
    const {data: r} = await db.from('whatsapp_recipients').update({telegram_chat_id: chat, telegram_code: crypto.randomUUID().replace(/-/g, '').slice(0, 24), updated_at: new Date().toISOString()}).eq('telegram_code', start[1]).select('nome').maybeSingle();
    if (r) return send(chat, `✅ Pronto, ${esc(r.nome)}! A partir de agora você recebe aqui os avisos do Gestão de Atividades da Prefeitura de Sertânia.\n\nQuando quiser um relatório, toque em <b>📊 Pedir relatório</b> ou escreva, por exemplo, <i>saneamento novembro pdf</i>.`, MENU_KB);
  }
  const dest = await destinatario(chat);
  if (!dest) return send(chat, 'Olá! Para receber os avisos do Gestão de Atividades, abra o link de ativação que o administrador enviou para você.');
  if (!dest.ativo) return send(chat, 'Seus avisos estão pausados no sistema, por isso os relatórios também ficam pausados. Fale com o administrador.');
  const st = await lerEstado(chat);
  const msgId: number | null = cb?.message?.message_id || null;

  if (cb) {
    const d = String(cb.data || '');
    if (d === 'm') { st.sel = {}; st.await = null; await gravarEstado(chat, dest, st); return passoSecretaria(chat, msgId, dest, st); }
    if (d === 'r' && st.last?.sel) { st.sel = {...st.last.sel}; await gravarEstado(chat, dest, st); return passoPeriodo(chat, msgId, dest, st); }
    if (d.startsWith('s:')) { st.sel = {sec: d.slice(2)}; await gravarEstado(chat, dest, st); return passoGrupo(chat, msgId, dest, st); }
    if (d.startsWith('g:')) {
      const id = d.slice(2), sel: Sel = st.sel || {};
      if (id !== '*') { const g = (await gruposPermitidos(db, dest)).find(x => x.id === id); if (!g) return passoSecretaria(chat, msgId, dest, st); sel.sec = g.secId; }
      sel.grp = id; st.sel = sel;
      const pend = st.pend; st.pend = false; await gravarEstado(chat, dest, st);
      if (pend && sel.per) return gerar(chat, msgId, dest, st, sel.fmt || 't');
      return passoPeriodo(chat, msgId, dest, st);
    }
    if (d === 'bp') return passoPeriodo(chat, msgId, dest, st);
    if (d === 'pm') return show(chat, msgId, '📅 Qual mês?', {inline_keyboard: [...chunk(ultimosMeses(12).map(m => btn(m.label, 'p:' + m.code)), 3), [btn('⬅️ Voltar', 'bp')]]});
    if (d === 'pd') {
      st.await = 'datas'; await gravarEstado(chat, dest, st);
      return send(chat, '✍️ Escreva as datas assim:\n<b>01/11/2026 a 15/11/2026</b>\n(ou só um dia, como 05/12/2026)', {force_reply: true, input_field_placeholder: '01/11/2026 a 15/11/2026'});
    }
    if (d.startsWith('p:')) { if (!periodo(d.slice(2))) return passoPeriodo(chat, msgId, dest, st); st.sel = {...(st.sel || {}), per: d.slice(2)}; await gravarEstado(chat, dest, st); return passoFormato(chat, msgId, dest, st); }
    if (d.startsWith('f:')) return gerar(chat, msgId, dest, st, d.slice(2) as Formato);
    if (d === 'x:p') { if (st.last?.sel) st.sel = {...st.last.sel}; return gerar(chat, null, dest, st, 'p'); }
    return;
  }

  if (st.await === 'datas' && !txt.startsWith('/')) {
    const p = lerDatas(txt);
    if (!p) return send(chat, 'Não entendi as datas. Escreva assim: <b>01/11/2026 a 15/11/2026</b>', {force_reply: true});
    st.await = null; st.sel = {...(st.sel || {}), per: p.code}; await gravarEstado(chat, dest, st);
    return passoFormato(chat, null, dest, st);
  }
  if (/^\/(relatorio|relatório)\b/i.test(txt) && txt.split(/\s+/).length > 1) return pedidoEscrito(chat, dest, st, txt.replace(/^\/\S+\s*/, ''));
  if (/^\/(relatorio|relatório|menu)\b|^📊|^(menu|relat[oó]rios?)$/i.test(txt) || /^\/start\b/.test(txt)) {
    st.sel = {}; st.await = null; await gravarEstado(chat, dest, st);
    if (/^\/start\b/.test(txt)) await send(chat, `Olá, ${esc(primeiroNome(dest.nome))}! 👋 Aqui você recebe os avisos e pode pedir relatórios a qualquer hora.`, MENU_KB);
    return passoSecretaria(chat, null, dest, st);
  }
  if (/^\/(ajuda|help)\b|^❓|^ajuda$/i.test(txt)) return send(chat, AJUDA, MENU_KB);
  if (!txt) return;
  if (/^(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|👍)[.! ]*$/i.test(txt)) return send(chat, `Olá, ${esc(primeiroNome(dest.nome))}! 😊 Quando precisar, toque em <b>📊 Pedir relatório</b>.`, MENU_KB);
  return pedidoEscrito(chat, dest, st, txt);
}
const chunk = <T,>(a: T[], n: number) => { const out: T[][] = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };

/** Liga o webhook nesta função (mensagens + botões) e o menu de comandos do bot. Sem dados: pode ser chamado por qualquer um. */
async function configurar() {
  if (!TG_TOKEN) return {ok: false, erro: 'Falta o segredo TELEGRAM_BOT_TOKEN.'};
  const me = await tg('getMe');
  if (!me?.ok) return {ok: false, erro: 'Token do Telegram recusado.'};
  const info = await tg('getWebhookInfo'), cur = info?.result || {};
  const precisa = cur.url !== BOT_URL || !(cur.allowed_updates || []).includes('callback_query');
  const set = precisa ? await tg('setWebhook', {url: BOT_URL, secret_token: await tgSecret(), allowed_updates: ['message', 'callback_query']}) : {ok: true};
  await tg('setMyCommands', {commands: [{command: 'relatorio', description: 'Pedir um relatório (texto ou PDF)'}, {command: 'ajuda', description: 'Como pedir relatórios'}, {command: 'menu', description: 'Abrir o menu'}]});
  return {ok: !!set?.ok, bot: me.result.username, webhook: set?.ok ? 'telegram-bot' : 'falhou'};
}

// Teste do administrador (Claude/Ricardo): token de uso temporário guardado no banco, linha '__teste__'.
async function testeAutorizado(req: Request) {
  const h = req.headers.get('x-pms-teste');
  if (!h) return false;
  const {data} = await db.from('telegram_bot_state').select('data').eq('chat_id', '__teste__').maybeSingle();
  return !!data?.data?.token && h === data.data.token && Date.now() < Date.parse(data.data.exp || '');
}

Deno.serve(async req => {
  const url = new URL(req.url);
  if (url.searchParams.get('setup') === '1') return json(await configurar());
  let body: Rec = {};
  try { body = await req.json(); } catch { /* sem corpo */ }
  const tgHeader = req.headers.get('x-telegram-bot-api-secret-token');
  if (tgHeader !== null) {
    if (!TG_TOKEN || tgHeader !== await tgSecret()) return json({error: 'não autorizado'}, 401);
    const job = aoReceber(body).catch(e => console.error('telegram-bot', e));
    // Responde logo ao Telegram e termina o relatório em segundo plano.
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(job); else await job;
    return json({ok: true});
  }
  if (await testeAutorizado(req)) {
    const {data: r} = await db.from('whatsapp_recipients').select('telegram_chat_id').eq('id', body.recipient_id).maybeSingle();
    if (!r?.telegram_chat_id) return json({ok: false, erro: 'destinatário sem Telegram'}, 400);
    const chat = {id: r.telegram_chat_id, type: 'private'};
    const update = body.data ? {callback_query: {id: 'teste', data: String(body.data), message: {chat, message_id: 0}}} : {message: {chat, text: String(body.text || '')}};
    try { await aoReceber(update); return json({ok: true}); } catch (e) { return json({ok: false, erro: String((e as Error).message || e)}, 500); }
  }
  return json({error: 'não encontrado'}, 404);
});
export {SITE};
