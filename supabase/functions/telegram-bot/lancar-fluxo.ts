// Conversa de lançamento pelo bot do Telegram: pedido escrito → ficha com cada campo → Confirmar ou Corrigir →
// gravado no site com autor, fotos (bucket gestao-imagens + entity_images) e localização (extra_fields.geo_location).
// Só nos espaços em que o login do site ligado a este Telegram pode cadastrar (pms_bot_grupos_lancar).
// As regras de leitura do texto ficam em lancar.ts (funções puras, testadas).
import {formulario, lerLancamento, acharEspaco, cabecaDoPedido, ehPedidoDeLancamento, linhasFicha, faltando, registro, geoDoTelegram, ajustar, mostrar, iconeCampo, hojeRecife, type Campo, type Valores, type Espaco} from './lancar.ts';

type Rec = Record<string, any>;
export type Ctx = {
  db: any; tg: (m: string, p?: Rec) => Promise<Rec>; send: (chat: string, text: string, kb?: Rec) => Promise<Rec>;
  show: (chat: string, msgId: number | null, text: string, kb: Rec) => Promise<unknown>; gravarEstado: (chat: string, dest: Rec, data: Rec) => Promise<void>;
  meus: (dest: Rec) => Promise<Rec[]>; menu: Rec; site: string; token: string;
};
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const btn = (text: string, data: string) => ({text, callback_data: data});
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const VALE_MIN = 60; // rascunho aberto por até 1 hora
const FOTO_DEPOIS_MIN = 15; // foto ou localização enviada logo depois de salvar entra no lançamento salvo
const aberto = (st: Rec) => st.lanc?.grp && Date.now() - Number(st.lanc.t || 0) < VALE_MIN * 60_000;
const recente = (st: Rec) => st.lancFeito?.id && Date.now() - Number(st.lancFeito.t || 0) < FOTO_DEPOIS_MIN * 60_000;
const chaveFoto = (chat: string) => `lf:${chat}:`;

export const AJUDA_LANCAR = `📝 <b>Como lançar pelo Telegram</b>

Escreva do seu jeito, começando com <b>cadastre</b>, <b>lance</b> ou <b>registre</b> e o nome do espaço. Por exemplo:
• <i>cadastre em quebra molas na rua Treze de Maio, ao lado do Espetinho dos Amigos, solicitado por João</i>
• <i>lance em barreiros um pedido para Maria no sítio Pinheiro, telefone 87 99999-1234, responsável Antônio</i>
• <i>registre em saneamento: desobstrução de esgoto na rua das Flores 45, bairro Centro, urgente</i>

Eu coloco cada informação no campo certo e mostro a ficha. Você toca em <b>✅ Confirmar e salvar</b> ou em <b>✏️ Corrigir</b>.
📷 Fotos e 📍 localização: envie aqui mesmo, antes ou depois de confirmar.
Só aparecem os espaços em que o seu login do site pode cadastrar.`;

async function espacosLancar(ctx: Ctx, dest: Rec): Promise<Espaco[]> {
  const {data} = await ctx.db.rpc('pms_bot_grupos_lancar', {p_user: dest.user_id});
  const pode = new Set((data || []).map((r: Rec) => String(r.id)));
  return (await ctx.meus(dest)).filter((g: Rec) => pode.has(String(g.id)) && (g.tipo || 'itens') === 'itens').map((g: Rec) => ({id: g.id, name: g.name, secId: g.secId, secName: g.secName}));
}

async function carregar(ctx: Ctx, grpId: string) {
  const [{data: g}, {data: t}] = await Promise.all([
    ctx.db.from('atividades').select('id, name, extra_fields, demanda_secretaria_id').eq('id', grpId).maybeSingle(),
    ctx.db.from('field_templates').select('field_name, field_type, options, scope, order_num').eq('atividade_id', grpId),
  ]);
  if (!g) return null;
  const ef = (() => { try { let v = g.extra_fields; for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v || {}; } catch { return {}; } })();
  const atend = !ef.modulo || ef.modulo === 'atendimentos' || ef.modulo === 'demandas';
  return {g, campos: formulario(g, t || [], atend)};
}

async function fotosPendentes(ctx: Ctx, chat: string): Promise<Rec[]> {
  const {data} = await ctx.db.from('telegram_bot_state').select('chat_id, data').like('chat_id', chaveFoto(chat) + '%');
  const vivos = (data || []).filter((r: Rec) => Date.now() - Number(r.data?.t || 0) < VALE_MIN * 60_000);
  return vivos.sort((a: Rec, b: Rec) => Number(a.data.t) - Number(b.data.t));
}
async function limparFotos(ctx: Ctx, chat: string) { await ctx.db.from('telegram_bot_state').delete().like('chat_id', chaveFoto(chat) + '%'); }

function fichaTexto(st: Rec, campos: Campo[], nFotos: number, titulo = '📝 <b>Confira o lançamento</b>') {
  const L = st.lanc, linhas = linhasFicha(campos, L.valores || {});
  const anexos = [nFotos ? `📷 ${nFotos} foto${nFotos > 1 ? 's' : ''}` : '', L.geo ? `📍 <a href="${esc(L.geo.maps_url)}">localização no mapa</a>` : ''].filter(Boolean).join(' · ');
  const falta = faltando(campos, L.valores || {});
  return `${titulo}\n${esc(L.secName || '')} › <b>${esc(L.gname)}</b>\n\n${linhas.join('\n') || '<i>Nenhum campo preenchido ainda.</i>'}${anexos ? '\n\n' + anexos : ''}`
    + `${(L.avisos || []).length ? '\n\n⚠️ ' + L.avisos.map(esc).join('\n⚠️ ') : ''}`
    + (falta.length ? `\n\n✏️ Falta preencher: <b>${falta.map(c => esc(c.rotulo)).join(', ')}</b>.` : '\n\nEstá tudo certo?')
    + '\n<i>Pode mandar fotos e a localização aqui mesmo.</i>';
}
const fichaKb = (campos: Campo[], v: Valores) => ({inline_keyboard: [
  faltando(campos, v).length ? [btn('✏️ Preencher o que falta', 'Lc')] : [btn('✅ Confirmar e salvar', 'Lok')],
  [btn('✏️ Corrigir', 'Lc'), btn('📍 Localização', 'Lgeo')],
  [btn('🔁 Outro espaço', 'Le'), btn('❌ Cancelar', 'Lx')],
]});

async function mostrarFicha(ctx: Ctx, chat: string, dest: Rec, st: Rec, msgId: number | null) {
  const c = await carregar(ctx, st.lanc.grp);
  if (!c) { delete st.lanc; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, 'Esse espaço não existe mais no site. Comece de novo, por favor.', ctx.menu); }
  const n = (await fotosPendentes(ctx, chat)).length;
  if (msgId) { await ctx.show(chat, msgId, fichaTexto(st, c.campos, n), fichaKb(c.campos, st.lanc.valores)); st.lanc.msg = msgId; }
  else { const r = await ctx.send(chat, fichaTexto(st, c.campos, n), fichaKb(c.campos, st.lanc.valores)); st.lanc.msg = r?.result?.message_id || null; }
  await ctx.gravarEstado(chat, dest, st);
}

/** Começa um lançamento a partir do texto (o espaço vem do próprio texto ou de um toque). */
async function iniciar(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string, grpId?: string) {
  if (!dest.user_id) return ctx.send(chat, '🔐 Para lançar pelo Telegram, ligue antes este Telegram ao seu login do site. Assim o lançamento sai com o seu nome e só nos espaços em que você pode cadastrar.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
  const espacos = await espacosLancar(ctx, dest);
  if (!espacos.length) return ctx.send(chat, '🔒 O seu login do site não tem nenhum espaço em que possa cadastrar. Quem administra o site pode liberar isso no seu usuário.', ctx.menu);
  let g = grpId ? espacos.find(e => e.id === grpId) : undefined;
  if (!g) {
    const r = acharEspaco(cabecaDoPedido(txt), espacos);
    if (r.varios?.length) {
      st.lancTxt = {txt, t: Date.now()}; delete st.lanc; await ctx.gravarEstado(chat, dest, st);
      return ctx.send(chat, 'Em qual destes espaços eu lanço?', {inline_keyboard: [...r.varios.map(e => [btn(`${cut(e.name, 38)} · ${cut(e.secName.replace(/^SECRETARIA (MUNICIPAL )?(DE |DA |DO |DOS |DAS )?/i, ''), 18)}`, `Lg:${e.id}`)]), [btn('❌ Cancelar', 'Lx')]]});
    }
    g = r.um;
  }
  if (!g) {
    st.lancTxt = {txt, t: Date.now(), espera: true}; delete st.lanc; await ctx.gravarEstado(chat, dest, st);
    return ctx.send(chat, 'Em qual espaço eu lanço? Escreva só o nome dele (por exemplo: <i>saneamento</i>, <i>barreiros</i>, <i>quebra molas</i>).', {force_reply: true, input_field_placeholder: 'Nome do espaço'});
  }
  const c = await carregar(ctx, g.id);
  if (!c) return ctx.send(chat, 'Não consegui abrir esse espaço agora. Tente de novo em instantes.', ctx.menu);
  const l = lerLancamento(txt, c.campos, {nomeGrupo: g.name});
  const geoAntes = st.lancGeo && Date.now() - Number(st.lancGeo.t || 0) < VALE_MIN * 60_000 ? st.lancGeo.geo : null;
  st.lanc = {grp: g.id, gname: g.name, secName: g.secName, txt: txt.slice(0, 1500), valores: l.valores, avisos: l.avisos, geo: geoAntes, t: Date.now()};
  delete st.lancTxt; delete st.lancGeo;
  return mostrarFicha(ctx, chat, dest, st, null);
}

/** Lista os campos para corrigir. */
async function menuCorrigir(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const c = await carregar(ctx, st.lanc.grp); if (!c) return;
  const rows: Rec[][] = [];
  c.campos.forEach((f, i) => { const v = mostrar(f, st.lanc.valores[f.chave]); const b = btn(`${iconeCampo(f)} ${cut(f.rotulo, 22)}${v ? '' : ' ➕'}`, `Lf:${i}`); if (rows.length && rows[rows.length - 1].length < 2) rows[rows.length - 1].push(b); else rows.push([b]); });
  rows.push([btn('⬅️ Voltar à ficha', 'Lv')]);
  return ctx.show(chat, msgId, `✏️ <b>Qual campo você quer corrigir?</b>\nOs que têm ➕ estão vazios.\n\nTambém dá para escrever direto, por exemplo: <i>telefone 87 99999-1234</i> ou <i>responsável Antônio</i>.`, {inline_keyboard: rows});
}

async function opcoes(ctx: Ctx, chat: string, msgId: number | null, st: Rec, campos: Campo[], i: number) {
  const f = campos[i], v = st.lanc.valores[f.chave];
  const ops = f.tipo === 'urgencia' ? ['verde', 'amarelo', 'vermelho'] : f.tipo === 'sim' ? ['Sim', 'Não'] : f.opcoes || [];
  const nome = (o: string) => (f.tipo === 'urgencia' ? mostrar(f, o) : o);
  const marcado = (o: string) => (Array.isArray(v) ? v.includes(o) : f.tipo === 'sim' ? (v === true && o === 'Sim') || (v === false && o === 'Não') : v === o);
  const rows = ops.map((o, j) => [btn(`${marcado(o) ? '✅ ' : ''}${cut(nome(o), 40)}`, `Lo:${i}:${j}`)]);
  rows.push([btn('🧹 Deixar vazio', `Lo:${i}:-`), btn(f.tipo === 'multi' ? '✔️ Pronto' : '⬅️ Voltar', 'Lv')]);
  return ctx.show(chat, msgId, `${iconeCampo(f)} <b>${esc(f.rotulo)}</b>${f.tipo === 'multi' ? '\nToque em uma ou mais opções.' : '\nEscolha uma opção.'}`, {inline_keyboard: rows});
}

async function salvar(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const L = st.lanc;
  const espacos = await espacosLancar(ctx, dest);
  if (!espacos.some(e => e.id === L.grp)) { delete st.lanc; await ctx.gravarEstado(chat, dest, st); return ctx.show(chat, msgId, '🔒 O seu login não pode mais cadastrar nesse espaço. Nada foi salvo.', {inline_keyboard: []}); }
  const c = await carregar(ctx, L.grp); if (!c) return;
  if (faltando(c.campos, L.valores).length) return mostrarFicha(ctx, chat, dest, st, msgId);
  if (L.salvando && Date.now() - L.salvando < 60_000) return; // toque duplo
  L.salvando = Date.now(); await ctx.gravarEstado(chat, dest, st);
  const [{data: u}, {count}] = await Promise.all([
    ctx.db.from('users').select('display_name').eq('id', dest.user_id).maybeSingle(),
    ctx.db.from('items').select('id', {count: 'exact', head: true}).eq('atividade_id', L.grp),
  ]);
  const autor = `${String(u?.display_name || dest.nome || 'Telegram').trim()} · Telegram`;
  const id = crypto.randomUUID();
  const row = {id, ...registro(c.g, c.campos, L.valores, {geo: L.geo, hoje: hojeRecife(), ordem: Number(count) || 0}), updated_by: dest.user_id, updated_by_name: autor};
  const {error} = await ctx.db.from('items').insert(row);
  if (error) { console.error('lançamento', error); delete L.salvando; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, '😕 Não consegui salvar agora. A ficha continua aqui: toque em ✅ Confirmar de novo em instantes.', ctx.menu); }
  const fotos = await fotosPendentes(ctx, chat);
  const nFotos = await gravarFotos(ctx, dest, id, fotos.map(f => f.data), L.geo, autor, 0);
  await limparFotos(ctx, chat);
  const texto = fichaTexto({lanc: {...L, avisos: []}}, c.campos, nFotos, '✅ <b>Cadastrado com sucesso!</b>').replace(/\n\n(✏️ Falta preencher.*|Está tudo certo\?)\n<i>.*<\/i>$/s, '') + `\n\n🕒 ${new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', dateStyle: 'short', timeStyle: 'short'})} · por ${esc(autor.replace(/ · Telegram$/, ''))}\n<i>Quer mandar mais fotos ou a localização? Envie nos próximos ${FOTO_DEPOIS_MIN} minutos que eu anexo neste lançamento.</i>`;
  const kb = {inline_keyboard: [[{text: '🌐 Abrir no site', url: `${ctx.site}#foco/items/${id}`}], [btn('📝 Lançar outro', 'Ln')]]};
  if (msgId) await ctx.show(chat, msgId, texto, kb); else await ctx.send(chat, texto, kb);
  st.lancFeito = {id, t: Date.now(), msg: msgId || L.msg || null, grp: L.grp, gname: L.gname, fotos: nFotos};
  delete st.lanc; await ctx.gravarEstado(chat, dest, st);
}

/** Baixa as fotos do Telegram, guarda no armazenamento do site e liga ao lançamento. */
async function gravarFotos(ctx: Ctx, dest: Rec, itemId: string, fotos: Rec[], geo: Rec | null, autor: string, jaTem: number) {
  let n = 0;
  for (const f of fotos.slice(0, 10)) {
    try {
      const info = await ctx.tg('getFile', {file_id: f.file_id});
      const path = info?.result?.file_path; if (!path) continue;
      const r = await fetch(`https://api.telegram.org/file/bot${ctx.token}/${path}`); if (!r.ok) continue;
      const bytes = new Uint8Array(await r.arrayBuffer());
      const ext = /\.png$/i.test(path) ? 'png' : /\.webp$/i.test(path) ? 'webp' : 'jpg';
      const d = new Date(), dir = `${dest.user_id}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const key = `${dir}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const up = await ctx.db.storage.from('gestao-imagens').upload(key, bytes, {contentType: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext, upsert: false});
      if (up.error) { console.error('foto', up.error); continue; }
      const url = ctx.db.storage.from('gestao-imagens').getPublicUrl(key).data.publicUrl;
      const ordem = jaTem + n;
      await ctx.db.from('entity_images').insert({id: crypto.randomUUID(), entity_type: 'item', entity_id: itemId, is_representative: ordem === 0, imgbb_url: url, title: '', obs: f.caption || 'Enviada pelo Telegram', order_num: ordem,
        latitude: geo?.latitude ?? null, longitude: geo?.longitude ?? null, accuracy_meters: geo?.accuracy ?? null, maps_url: geo?.maps_url ?? null, captured_at: new Date(Number(f.t) || Date.now()).toISOString(),
        created_by: dest.user_id, created_by_name: autor, updated_by: dest.user_id, updated_by_name: autor});
      n++;
    } catch (e) { console.error('foto', e); }
  }
  return n;
}

const reagir = (ctx: Ctx, chat: string, msgId: number, emoji = '👍') => ctx.tg('setMessageReaction', {chat_id: chat, message_id: msgId, reaction: [{type: 'emoji', emoji}]}).catch(() => {});

/** Foto ou localização enviada na conversa. Devolve true se tratou. */
export async function anexoRecebido(ctx: Ctx, chat: string, dest: Rec, st: Rec, msg: Rec): Promise<boolean> {
  const foto = Array.isArray(msg.photo) && msg.photo.length ? msg.photo[msg.photo.length - 1] : (msg.document && /^image\//.test(String(msg.document.mime_type || '')) ? msg.document : null);
  const loc = msg.location && !msg.venue ? msg.location : msg.venue?.location || null;
  if (!foto && !loc) return false;
  if (!dest.user_id) { await ctx.send(chat, '🔐 Para anexar fotos e localização em lançamentos, ligue antes este Telegram ao seu login do site.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]}); return true; }
  const legenda = String(msg.caption || '').trim();
  if (loc) {
    const geo = geoDoTelegram(loc);
    if (!geo) return true;
    if (aberto(st)) {
      st.lanc.geo = geo; st.lanc.t = Date.now(); await ctx.gravarEstado(chat, dest, st);
      await ctx.send(chat, '📍 Localização anexada à ficha.', ctx.menu);
      await mostrarFicha(ctx, chat, dest, st, st.lanc.msg || null);
      return true;
    }
    if (recente(st)) {
      const {data: it} = await ctx.db.from('items').select('extra_fields').eq('id', st.lancFeito.id).maybeSingle();
      let ef: Rec = {}; try { let v = it?.extra_fields; for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); ef = v && typeof v === 'object' ? v : {}; } catch { /* */ }
      const {data: u} = await ctx.db.from('users').select('display_name').eq('id', dest.user_id).maybeSingle();
      await ctx.db.from('items').update({extra_fields: {...ef, geo_location: geo}, updated_by: dest.user_id, updated_by_name: `${u?.display_name || dest.nome} · Telegram`}).eq('id', st.lancFeito.id);
      await ctx.send(chat, `📍 Localização anexada ao lançamento de <b>${esc(st.lancFeito.gname)}</b>. <a href="${esc(geo.maps_url)}">Ver no mapa</a>`, ctx.menu);
      return true;
    }
    st.lancGeo = {geo, t: Date.now()}; await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '📍 Recebi a localização. Agora escreva o lançamento (por exemplo: <i>cadastre em saneamento …</i>) que eu já coloco ela junto.', ctx.menu);
    return true;
  }
  // foto
  const reg = {file_id: foto.file_id, t: Date.now(), caption: legenda && !ehPedidoDeLancamento(legenda) ? legenda.slice(0, 300) : ''};
  if (!aberto(st) && recente(st) && !(legenda && ehPedidoDeLancamento(legenda))) {
    const {count} = await ctx.db.from('entity_images').select('id', {count: 'exact', head: true}).eq('entity_type', 'item').eq('entity_id', st.lancFeito.id);
    const {data: u} = await ctx.db.from('users').select('display_name').eq('id', dest.user_id).maybeSingle();
    const n = await gravarFotos(ctx, dest, st.lancFeito.id, [reg], null, `${u?.display_name || dest.nome} · Telegram`, Number(count) || 0);
    if (n) await reagir(ctx, chat, msg.message_id); else await ctx.send(chat, '😕 Não consegui guardar essa foto. Tente mandar de novo.', ctx.menu);
    return true;
  }
  await ctx.db.from('telegram_bot_state').upsert({chat_id: chaveFoto(chat) + foto.file_unique_id, recipient_id: dest.id, data: reg, updated_at: new Date().toISOString()});
  await reagir(ctx, chat, msg.message_id);
  if (legenda && ehPedidoDeLancamento(legenda)) { await iniciar(ctx, chat, dest, st, legenda); return true; }
  if (aberto(st)) { await mostrarFicha(ctx, chat, dest, st, st.lanc.msg || null); return true; }
  // foto antes do texto: avisa uma vez só (álbum chega em várias mensagens)
  if (!msg.media_group_id || !st.lancAvisoFoto || Date.now() - st.lancAvisoFoto > 60_000) {
    st.lancAvisoFoto = Date.now(); await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '📷 Recebi. Agora escreva o lançamento (por exemplo: <i>cadastre em quebra molas na rua …</i>) que eu anexo as fotos nele.', ctx.menu);
  }
  return true;
}

/** Texto da pessoa. Devolve true se era sobre lançamento. */
export async function textoRecebido(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string): Promise<boolean> {
  if (!txt) return false;
  if (/^\/(lancar|lançar|novo)\b/i.test(txt) || /^📝/.test(txt) || /^(novo )?lan[cç]amento$/i.test(txt)) {
    const resto = txt.replace(/^\/\S+\s*|^📝\s*(novo lan[cç]amento)?\s*/i, '').trim();
    if (resto) { await iniciar(ctx, chat, dest, st, 'cadastre ' + resto); return true; }
    await ctx.send(chat, AJUDA_LANCAR, ctx.menu); return true;
  }
  if (txt.startsWith('/')) return false;
  // valor de um campo que a pessoa escolheu corrigir
  if (aberto(st) && st.lanc.aguarda !== undefined && st.lanc.aguarda !== null) {
    const c = await carregar(ctx, st.lanc.grp); const f = c?.campos[Number(st.lanc.aguarda)];
    delete st.lanc.aguarda;
    if (f) {
      if (/^[-–]$|^(apagar|limpar|vazio|nada)$/i.test(txt)) delete st.lanc.valores[f.chave];
      else { const v = ajustar(f, txt); if (v === null) { await ctx.send(chat, `Não entendi esse valor para <b>${esc(f.rotulo)}</b>.${f.tipo === 'data' ? ' Escreva assim: 20/12/2026.' : ''}`); st.lanc.aguarda = Number(st.lanc.aguarda ?? c!.campos.indexOf(f)); await ctx.gravarEstado(chat, dest, st); return true; } st.lanc.valores[f.chave] = v; }
    }
    st.lanc.t = Date.now();
    await mostrarFicha(ctx, chat, dest, st, null); return true;
  }
  // nome do espaço pedido depois de um lançamento sem espaço
  if (st.lancTxt?.espera && Date.now() - Number(st.lancTxt.t || 0) < 30 * 60_000 && !ehPedidoDeLancamento(txt)) {
    const espacos = await espacosLancar(ctx, dest);
    const r = acharEspaco(txt, espacos);
    if (r.um) { const base = st.lancTxt.txt; delete st.lancTxt; await iniciar(ctx, chat, dest, st, base, r.um.id); return true; }
    if (r.varios) { st.lancTxt = {txt: st.lancTxt.txt, t: Date.now()}; await ctx.gravarEstado(chat, dest, st); await ctx.send(chat, 'Em qual destes espaços eu lanço?', {inline_keyboard: [...r.varios.map(e => [btn(cut(`${e.name} · ${e.secName}`, 56), `Lg:${e.id}`)]), [btn('❌ Cancelar', 'Lx')]]}); return true; }
    delete st.lancTxt; await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, 'Não achei esse espaço entre os que o seu login pode cadastrar. Escreva o lançamento de novo com o nome do espaço, por exemplo: <i>cadastre em saneamento …</i>', ctx.menu); return true;
  }
  if (ehPedidoDeLancamento(txt)) { await iniciar(ctx, chat, dest, st, txt); return true; }
  // ficha aberta: "telefone 8799…", "responsável é Antônio" corrigem os campos
  if (aberto(st)) {
    const c = await carregar(ctx, st.lanc.grp);
    if (c) {
      const l = lerLancamento(txt, c.campos, {nomeGrupo: st.lanc.gname, corrigindo: true});
      const novos = Object.entries(l.valores).filter(([, v]) => v !== '' && v !== null && v !== undefined);
      if (novos.length) { for (const [k, v] of novos) st.lanc.valores[k] = v; st.lanc.t = Date.now(); st.lanc.avisos = l.avisos; await mostrarFicha(ctx, chat, dest, st, null); return true; }
    }
  }
  return false;
}

/** Botões da ficha (dados que começam com L). Devolve true se tratou. */
export async function botao(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec, d: string): Promise<boolean> {
  if (!/^L(ok|c|v|x|e|n|geo|f:|o:|g:)/.test(d)) return false;
  if (d === 'Ln') { await ctx.send(chat, AJUDA_LANCAR, ctx.menu); return true; }
  if (d.startsWith('Lg:')) {
    const base = st.lancTxt?.txt || (aberto(st) ? null : null);
    if (aberto(st) && !base) { // trocar o espaço de uma ficha aberta: relê o mesmo pedido no novo espaço
      const id = d.slice(3), esp = (await espacosLancar(ctx, dest)).find(e => e.id === id); if (!esp) return true;
      const c = await carregar(ctx, id); if (!c) return true;
      const l = lerLancamento(st.lanc.txt || '', c.campos, {nomeGrupo: esp.name});
      st.lanc = {...st.lanc, grp: id, gname: esp.name, secName: esp.secName, valores: st.lanc.txt ? l.valores : {}, avisos: l.avisos, t: Date.now()};
      await mostrarFicha(ctx, chat, dest, st, msgId); return true;
    }
    if (!base) { await ctx.show(chat, msgId, 'Esse pedido expirou. Escreva o lançamento de novo, por favor.', {inline_keyboard: []}); return true; }
    delete st.lancTxt;
    if (msgId) await ctx.show(chat, msgId, '👍 Certo.', {inline_keyboard: []});
    await iniciar(ctx, chat, dest, st, base, d.slice(3)); return true;
  }
  if (d === 'Lx') { delete st.lanc; delete st.lancTxt; await limparFotos(ctx, chat); await ctx.gravarEstado(chat, dest, st); await ctx.show(chat, msgId, '❌ Lançamento cancelado. Nada foi salvo.', {inline_keyboard: []}); return true; }
  if (!aberto(st)) { await ctx.show(chat, msgId, 'Essa ficha expirou e não foi salva. Escreva o lançamento de novo, por favor.', {inline_keyboard: []}); return true; }
  st.lanc.t = Date.now();
  if (d === 'Lok') { await salvar(ctx, chat, msgId, dest, st); return true; }
  if (d === 'Lv') { await mostrarFicha(ctx, chat, dest, st, msgId); return true; }
  if (d === 'Lc') { await ctx.gravarEstado(chat, dest, st); await menuCorrigir(ctx, chat, msgId, dest, st); return true; }
  if (d === 'Lgeo') {
    await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '📍 Toque no botão abaixo para mandar a sua localização atual. Se estiver longe do lugar, use 📎 → <b>Localização</b> e arraste o mapa até o ponto certo.', {keyboard: [[{text: '📍 Enviar minha localização atual', request_location: true}], [{text: '📊 Pedir relatório'}, {text: '❓ Ajuda'}]], resize_keyboard: true, one_time_keyboard: true});
    return true;
  }
  if (d === 'Le') {
    const espacos = await espacosLancar(ctx, dest);
    const r = acharEspaco(st.lanc.txt ? cabecaDoPedido(st.lanc.txt) : st.lanc.gname, espacos);
    const lista = (r.varios || []).concat(espacos.filter(e => e.secName === st.lanc.secName)).filter((e, i, a) => e.id !== st.lanc.grp && a.findIndex(x => x.id === e.id) === i).slice(0, 8);
    await ctx.gravarEstado(chat, dest, st);
    await ctx.show(chat, msgId, `🔁 Para qual espaço eu levo esta ficha?\n<i>Se não estiver na lista, cancele e escreva o lançamento com o nome do espaço.</i>`, {inline_keyboard: [...lista.map(e => [btn(cut(e.name, 50), `Lg:${e.id}`)]), [btn('⬅️ Voltar à ficha', 'Lv')]]});
    return true;
  }
  const c = await carregar(ctx, st.lanc.grp); if (!c) return true;
  if (d.startsWith('Lf:')) {
    const i = Number(d.slice(3)), f = c.campos[i]; if (!f) return true;
    if (['opcoes', 'multi', 'urgencia', 'sim'].includes(f.tipo)) { await ctx.gravarEstado(chat, dest, st); await opcoes(ctx, chat, msgId, st, c.campos, i); return true; }
    st.lanc.aguarda = i; await ctx.gravarEstado(chat, dest, st);
    const atual = mostrar(f, st.lanc.valores[f.chave]);
    await ctx.send(chat, `${iconeCampo(f)} Escreva ${atual ? 'o novo valor de' : 'o valor de'} <b>${esc(f.rotulo)}</b>${atual ? ` (agora: <i>${esc(cut(atual, 80))}</i>)` : ''}.${f.tipo === 'data' ? ' Ex.: 20/12/2026 ou amanhã.' : ''}\nPara apagar, envie <b>-</b>.`, {force_reply: true, input_field_placeholder: cut(f.rotulo, 60)});
    return true;
  }
  if (d.startsWith('Lo:')) {
    const [, si, sj] = d.split(':'), i = Number(si), f = c.campos[i]; if (!f) return true;
    if (sj === '-') delete st.lanc.valores[f.chave];
    else {
      const ops = f.tipo === 'urgencia' ? ['verde', 'amarelo', 'vermelho'] : f.tipo === 'sim' ? ['Sim', 'Não'] : f.opcoes || [], o = ops[Number(sj)];
      if (o === undefined) return true;
      if (f.tipo === 'multi') { const cur = Array.isArray(st.lanc.valores[f.chave]) ? [...st.lanc.valores[f.chave] as string[]] : []; st.lanc.valores[f.chave] = cur.includes(o) ? cur.filter(x => x !== o) : [...cur, o]; }
      else st.lanc.valores[f.chave] = f.tipo === 'sim' ? o === 'Sim' : o;
    }
    if (f.tipo === 'multi') { await ctx.gravarEstado(chat, dest, st); await opcoes(ctx, chat, msgId, st, c.campos, i); return true; }
    await mostrarFicha(ctx, chat, dest, st, msgId); return true;
  }
  return true;
}

/** Guarda o texto original na ficha (para reler quando a pessoa troca o espaço). */
export {iniciar};
