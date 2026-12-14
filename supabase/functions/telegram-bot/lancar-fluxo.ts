// Conversa de lançamento pelo bot do Telegram: pedido escrito → ficha com cada campo → Confirmar ou Corrigir →
// gravado no site com autor, fotos (bucket gestao-imagens + entity_images) e localização (extra_fields.geo_location).
// Só nos espaços em que o login do site ligado a este Telegram pode cadastrar (pms_bot_grupos_lancar).
// Contas (luz, água, seguro…): pelo pedido escrito ou pelo PDF da fatura, nos espaços de contas que o login vê (como no site).
// PDFs e os arquivos das contas vão para o lugar comum de anexos do site (lancar-arquivos.ts); as fotos dos lançamentos
// continuam na galeria do site (entity_images), como quando são enviadas pelo site.
// As regras de leitura do texto ficam em lancar.ts e conta.ts (funções puras, testadas).
import {formulario, lerLancamento, acharEspaco, cabecaDoPedido, ehPedidoDeLancamento, linhasFicha, faltando, registro, geoDoTelegram, ajustar, mostrar, iconeCampo, hojeRecife, type Campo, type Valores, type Espaco} from './lancar.ts';
import {CAMPOS_CONTA, ICONE_TIPO, montarLocais, histDe, lerConta, lerFatura, lerFaturas, completar, ajustarConta, acharLocal, nomeLocal, ehConta, ehContaSemVerbo, registroConta, mesCurto, valorBR, type Local, type Hist} from './conta.ts';
import {arquivoDaMsg, baixar, guardarAnexo, paginasPdf, type Pend} from './lancar-arquivos.ts';
import {canal} from './site-modo.ts';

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
const ehContaSt = (st: Rec) => st.lanc?.modo === 'conta';
const rotArq = (f: number, d: number) => [f ? `📷 ${f} foto${f > 1 ? 's' : ''}` : '', d ? `📄 ${d} PDF${d > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
const rotPend = (p: Pend[]) => rotArq(p.filter(x => x.tipo !== 'pdf').length, p.filter(x => x.tipo === 'pdf').length);
const quando = () => new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', dateStyle: 'short', timeStyle: 'short'});
const pedirVinculo = (ctx: Ctx, chat: string) => ctx.send(chat, '🔐 Para lançar pelo Telegram, ligue antes este Telegram ao seu login do site. Assim o lançamento sai com o seu nome e só nos espaços em que você pode cadastrar.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
async function autorDe(ctx: Ctx, dest: Rec) { const {data: u} = await ctx.db.from('users').select('display_name').eq('id', dest.user_id).maybeSingle(); return `${String(u?.display_name || dest.nome || 'Telegram').trim()} · Telegram`; }

export const AJUDA_LANCAR = `📝 <b>Como lançar pelo Telegram</b>

Escreva do seu jeito, começando com <b>cadastre</b>, <b>lance</b> ou <b>registre</b> e o nome do espaço. Por exemplo:
• <i>cadastre em quebra molas na rua Treze de Maio, ao lado do Espetinho dos Amigos, solicitado por João</i>
• <i>lance em barreiros um pedido para Maria no sítio Pinheiro, telefone 87 99999-1234, responsável Antônio</i>
• <i>registre em saneamento: desobstrução de esgoto na rua das Flores 45, bairro Centro, urgente</i>

Eu coloco cada informação no campo certo e mostro a ficha. Você toca em <b>✅ Confirmar e salvar</b> ou em <b>✏️ Corrigir</b>.
📷 Fotos, 📄 PDFs e 📍 localização: envie aqui mesmo, antes ou depois de confirmar.

🧾 <b>Contas</b> (luz, água, telefone, seguro…), se o seu login vê o controle de contas:
• <i>lance a conta de luz da escola Ernani, dezembro, 230,10, vence 28/12</i>
• Ou mande só o <b>PDF da fatura</b>: eu leio, monto a conta e guardo o PDF junto dela.
• Um PDF com <b>várias faturas</b> também serve: eu separo cada conta e lanço cada uma no seu lugar.

Só aparecem os espaços em que o seu login do site pode cadastrar.`;
export const AJUDA_CONTA = `🧾 <b>Lançar uma conta</b>

Escreva do seu jeito, por exemplo:
• <i>lance a conta de água da escola Ernani de dezembro, 15,15, vence 28/12</i>
• <i>conta de luz do posto de saúde do Centro, novembro, R$ 230,10, já paga</i>

Ou mande o <b>PDF da fatura</b> aqui: eu leio o valor, o vencimento e o mês, acho o local pelo número do contrato e guardo o PDF junto da conta.
Se o PDF tiver <b>várias faturas</b>, até de lugares diferentes, eu monto a lista com todas para você conferir e salvar de uma vez.
O que faltar eu completo pelo histórico do próprio local, e você confere antes de salvar. 😉`;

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

/** Arquivos enviados antes de salvar (ficam guardados por até 1 hora). */
async function arquivosPendentes(ctx: Ctx, chat: string): Promise<Pend[]> {
  const {data} = await ctx.db.from('telegram_bot_state').select('chat_id, data').like('chat_id', chaveFoto(chat) + '%');
  const vivos = (data || []).filter((r: Rec) => Date.now() - Number(r.data?.t || 0) < VALE_MIN * 60_000);
  return vivos.sort((a: Rec, b: Rec) => Number(a.data.t) - Number(b.data.t)).map((r: Rec) => ({tipo: 'foto', mime: 'image/jpeg', nome: 'foto.jpg', tam: 0, caption: '', ...r.data}) as Pend);
}
/** Guarda arquivos no lugar comum de anexos, ligados ao lançamento. Devolve quantos guardou. */
async function anexar(ctx: Ctx, grp: string, entidade: 'conta' | 'item', id: string, arqs: Pend[], autor: string) {
  let n = 0;
  for (const a of arqs.slice(0, 10)) {
    const bytes = await baixar(ctx, a.file_id); if (!bytes) continue;
    if (await guardarAnexo(ctx, grp, {bytes, mime: a.mime || 'image/jpeg', nome: a.nome || 'arquivo'}, [{entidade, id}], autor)) n++;
  }
  return n;
}
async function limparFotos(ctx: Ctx, chat: string) { await ctx.db.from('telegram_bot_state').delete().like('chat_id', chaveFoto(chat) + '%'); }

function fichaTexto(st: Rec, campos: Campo[], arqs: string, titulo = '📝 <b>Confira o lançamento</b>') {
  const L = st.lanc, linhas = linhasFicha(campos, L.valores || {});
  const anexos = [arqs, L.geo ? `📍 <a href="${esc(L.geo.maps_url)}">localização no mapa</a>` : ''].filter(Boolean).join(' · ');
  const falta = faltando(campos, L.valores || {});
  return `${titulo}\n${esc(L.secName || '')} › <b>${esc(L.gname)}</b>\n\n${linhas.join('\n') || '<i>Nenhum campo preenchido ainda.</i>'}${anexos ? '\n\n' + anexos : ''}`
    + `${(L.avisos || []).length ? '\n\n⚠️ ' + L.avisos.map(esc).join('\n⚠️ ') : ''}`
    + (falta.length ? `\n\n✏️ Falta preencher: <b>${falta.map(c => esc(c.rotulo)).join(', ')}</b>.` : '\n\nEstá tudo certo?')
    + '\n<i>Pode mandar fotos, PDFs e a localização aqui mesmo.</i>';
}
const fichaKb = (campos: Campo[], v: Valores) => ({inline_keyboard: [
  faltando(campos, v).length ? [btn('✏️ Preencher o que falta', 'Lc')] : [btn('✅ Confirmar e salvar', 'Lok')],
  [btn('✏️ Corrigir', 'Lc'), btn('📍 Localização', 'Lgeo')],
  [btn('🔁 Outro espaço', 'Le'), btn('❌ Cancelar', 'Lx')],
]});

async function mostrarFicha(ctx: Ctx, chat: string, dest: Rec, st: Rec, msgId: number | null, titulo?: string) {
  const arqs = st.lanc?.lote !== undefined ? '' : rotPend(await arquivosPendentes(ctx, chat));
  let texto: string, kb: Rec;
  if (ehContaSt(st)) { texto = fichaContaTexto(st, arqs, titulo); kb = fichaContaKb(st); }
  else {
    const c = await carregar(ctx, st.lanc.grp);
    if (!c) { delete st.lanc; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, 'Esse espaço não existe mais no site. Comece de novo, por favor.', ctx.menu); }
    texto = fichaTexto(st, c.campos, arqs, titulo); kb = fichaKb(c.campos, st.lanc.valores);
  }
  if (msgId) { await ctx.show(chat, msgId, texto, kb); st.lanc.msg = msgId; }
  else { const r = await ctx.send(chat, texto, kb); st.lanc.msg = r?.result?.message_id || null; }
  await ctx.gravarEstado(chat, dest, st);
}

/** Campos da ficha aberta (conta ou lançamento do espaço). */
async function camposDe(ctx: Ctx, st: Rec): Promise<Campo[] | null> { return ehContaSt(st) ? CAMPOS_CONTA : (await carregar(ctx, st.lanc.grp))?.campos || null; }

// ───────────────────────── contas ─────────────────────────
/** Espaços de contas que o login vê (no site, quem vê o controle de contas também lança nele). */
async function espacosConta(ctx: Ctx, dest: Rec): Promise<Espaco[]> {
  if (!dest.user_id) return [];
  return (await ctx.meus(dest)).filter((g: Rec) => g.tipo === 'contas').map((g: Rec) => ({id: g.id, name: g.name, secId: g.secId, secName: g.secName}));
}
const efDe = (v: unknown): Rec => { try { let x = v; for (let i = 0; i < 2 && typeof x === 'string'; i++) x = JSON.parse(x); return x && typeof x === 'object' ? x as Rec : {}; } catch { return {}; } };
const cacheConta = new Map<string, {t: number; locais: Local[]; hist: Hist[]}>();
/** Locais (com o nome do cadastro e os números de contrato) e o histórico de contas do espaço. */
async function dadosConta(ctx: Ctx, grp: string) {
  const c = cacheConta.get(grp); if (c && Date.now() - c.t < 60_000) return c;
  const [{data: cats}, {data: subs}] = await Promise.all([
    ctx.db.from('items').select('id, description').eq('atividade_id', grp).limit(1000),
    ctx.db.from('subitems').select('id, item_id, atividade_id, description, parent_type, extra_fields').eq('atividade_id', grp).limit(3000),
  ]);
  const ids = [...new Set((subs || []).map((x: Rec) => efDe(x.extra_fields).cadastro_id).filter(Boolean).map(String))] as string[];
  const cads: Rec[] = [];
  for (let i = 0; i < ids.length; i += 150) { const {data} = await ctx.db.from('items').select('id, description, extra_fields').in('id', ids.slice(i, i + 150)); cads.push(...(data || [])); }
  const hist: Hist[] = [];
  for (let i = 0; i < 6; i++) {
    const {data, error} = await ctx.db.from('contas').select('id, valor, extra_fields').eq('atividade_id', grp).order('created_at', {ascending: false}).range(i * 1000, i * 1000 + 999);
    if (error || !data?.length) break; hist.push(...data.map(histDe)); if (data.length < 1000) break;
  }
  const d = {t: Date.now(), locais: montarLocais(subs || [], cads, cats || [], hist), hist};
  cacheConta.set(grp, d); return d;
}
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Espaço pela palavra do pedido (seguro, veículo/placa); sem pista, decide pelo local encontrado. */
function espacoPorPalavra(txt: string, espacos: Espaco[]) {
  if (espacos.length === 1) return espacos[0];
  const n = semAcento(txt), nome = (e: Espaco) => semAcento(e.name);
  if (/\b(seguro|seguros|apolice)\b/.test(n)) { const e = espacos.filter(x => /seguro/.test(nome(x))); if (e.length === 1) return e[0]; }
  if (/\b(veiculo|veiculos|placa|carro|moto|onibus|ambulancia|caminhao)\b/.test(n) || /\b[a-z]{3}-?\d[a-z0-9]\d{2}\b/.test(n)) { const e = espacos.filter(x => /veicul/.test(nome(x))); if (e.length === 1) return e[0]; }
  return acharEspaco(cabecaDoPedido(txt), espacos).um;
}
type Leitura = {valores: Valores; avisos: string[]; local?: Local; cand?: Local[]};
/** Junta o PDF (base) com o texto da pessoa (manda mais) e acha o local. */
function lerTudo(txt: string, pdf: string | undefined, locais: Local[]): Leitura {
  const base = pdf ? lerFatura(pdf, locais) : null, l = lerConta(txt || '', locais);
  const valores: Valores = {...(base?.valores || {}), ...l.valores};
  const local = l.local || base?.local;
  delete valores.local; delete valores._local;
  if (local) { valores.local = nomeLocal(local); valores._local = local.id; }
  return {valores, avisos: l.avisos, local, cand: local ? undefined : (l.locais || base?.locais)};
}
/** Começa a ficha de uma conta. Devolve false se o login não vê nenhum espaço de contas. */
async function iniciarConta(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string, opts: {grpId?: string; pdf?: string; titulo?: string; espacos?: Espaco[]; msgId?: number | null} = {}): Promise<boolean> {
  if (!dest.user_id) { await pedirVinculo(ctx, chat); return true; }
  const espacos = opts.espacos || await espacosConta(ctx, dest);
  if (!espacos.length) return false;
  let g = opts.grpId ? espacos.find(e => e.id === opts.grpId) : espacoPorPalavra(txt, espacos);
  let dados: Awaited<ReturnType<typeof dadosConta>> | undefined, lt: Leitura | undefined;
  if (!g) for (const e of espacos) { const d = await dadosConta(ctx, e.id), r = lerTudo(txt, opts.pdf, d.locais); if (r.local) { g = e; dados = d; lt = r; break; } }
  if (!g) { const e = espacos.filter(x => /contas/i.test(semAcento(x.name))); if (e.length === 1) g = e[0]; }
  if (!g) {
    st.lancTxt = {txt, t: Date.now(), modo: 'conta', pdf: opts.pdf?.slice(0, 8000)}; delete st.lanc; await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '🧾 Em qual controle de contas eu lanço?', {inline_keyboard: [...espacos.map(e => [btn(cut(e.name, 50), `Lg:${e.id}`)]), [btn('❌ Cancelar', 'Lx')]]});
    return true;
  }
  dados ||= await dadosConta(ctx, g.id); lt ||= lerTudo(txt, opts.pdf, dados.locais);
  const avisos = [...lt.avisos, ...completar(lt.valores, lt.local || null, dados.hist)];
  st.lanc = {modo: 'conta', grp: g.id, gname: g.name, secName: g.secName, nEsp: espacos.length, txt: String(txt || '').slice(0, 1500), pdf: opts.pdf?.slice(0, 8000), valores: lt.valores, avisos, t: Date.now(),
    cand: lt.cand?.slice(0, 6).map(l => ({id: l.id, nome: nomeLocal(l)}))};
  delete st.lancTxt; delete st.lancGeo;
  await mostrarFicha(ctx, chat, dest, st, opts.msgId || null, opts.titulo);
  return true;
}
/** Valores para mostrar: mês por extenso curto e tipo com o desenho. */
const verConta = (v: Valores): Valores => ({...v, ...(v.mes ? {mes: mesCurto(String(v.mes))} : {}), ...(v.tipo ? {tipo: `${ICONE_TIPO[String(v.tipo)] || ''} ${v.tipo}`.trim()} : {})});
function fichaContaTexto(st: Rec, arqs: string, titulo = '🧾 <b>Confira a conta</b>') {
  const L = st.lanc, v = L.valores || {}, falta = faltando(CAMPOS_CONTA, v);
  const linhas = linhasFicha(CAMPOS_CONTA, verConta(v));
  const cand = !v._local && L.cand?.length ? '\n\n🏢 Achei mais de um local parecido. Toque no certo aqui embaixo.' : '';
  return `${titulo}\n${esc(L.secName || '')} › <b>${esc(L.gname)}</b>\n\n${linhas.join('\n') || '<i>Nenhum campo preenchido ainda.</i>'}${arqs ? '\n\n📎 ' + arqs : ''}`
    + `${(L.avisos || []).length ? '\n\n⚠️ ' + L.avisos.map(esc).join('\n⚠️ ') : ''}${cand}`
    + (falta.length ? `\n\n✏️ Falta preencher: <b>${falta.map(c => esc(c.rotulo)).join(', ')}</b>.` : '\n\nEstá tudo certo?')
    + (L.lote !== undefined ? `\n<i>O PDF já vai junto quando eu salvar a lista.</i>` : '\n<i>Pode mandar a foto ou o PDF da conta aqui mesmo, que eu guardo junto.</i>');
}
function fichaContaKb(st: Rec) {
  const L = st.lanc, v = L.valores || {}, rows: Rec[][] = [];
  if (!v._local && L.cand?.length) L.cand.forEach((c: Rec, i: number) => rows.push([btn(`🏢 ${cut(c.nome, 48)}`, `Ll:${i}`)]));
  if (L.lote !== undefined) {
    rows.push(faltando(CAMPOS_CONTA, v).length ? [btn('✏️ Preencher o que falta', 'Lc')] : [btn('✅ Pronto, voltar à lista', 'Lok')]);
    rows.push([btn('✏️ Corrigir', 'Lc'), btn('🗑️ Tirar da lista', `Lq:d:${L.lote}`)]);
    rows.push([btn('⬅️ Voltar à lista sem mudar', 'Lq:v')]);
    return {inline_keyboard: rows};
  }
  rows.push(faltando(CAMPOS_CONTA, v).length ? [btn('✏️ Preencher o que falta', 'Lc')] : [btn('✅ Confirmar e salvar', 'Lok')]);
  rows.push(Number(L.nEsp) > 1 ? [btn('✏️ Corrigir', 'Lc'), btn('🔁 Outro controle', 'Le')] : [btn('✏️ Corrigir', 'Lc')]);
  rows.push([btn('❌ Cancelar', 'Lx')]);
  return {inline_keyboard: rows};
}
/** Põe o local escolhido e completa o resto pelo histórico dele (só o que está vazio). */
async function porLocal(ctx: Ctx, st: Rec, local: Local) {
  const e = st.lanc.lote !== undefined ? st.lote?.esp?.find((x: Rec) => x.id === local.atividadeId) : null;
  if (e) { st.lanc.grp = e.id; st.lanc.gname = e.name; st.lanc.secName = e.secName; }
  const d = await dadosConta(ctx, st.lanc.grp);
  st.lanc.valores.local = nomeLocal(local); st.lanc.valores._local = local.id; delete st.lanc.cand;
  st.lanc.avisos = completar(st.lanc.valores, local, d.hist);
}
async function salvarConta(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const L = st.lanc;
  if (!(await espacosConta(ctx, dest)).some(e => e.id === L.grp)) { delete st.lanc; await ctx.gravarEstado(chat, dest, st); return ctx.show(chat, msgId, '🔒 O seu login não vê mais esse controle de contas. Nada foi salvo.', {inline_keyboard: []}); }
  if (faltando(CAMPOS_CONTA, L.valores).length) return mostrarFicha(ctx, chat, dest, st, msgId);
  const local = (await dadosConta(ctx, L.grp)).locais.find(l => l.id === L.valores._local);
  if (!local) { delete L.valores.local; delete L.valores._local; return mostrarFicha(ctx, chat, dest, st, msgId); }
  if (L.salvando && Date.now() - L.salvando < 60_000) return; // toque duplo
  L.salvando = Date.now(); await ctx.gravarEstado(chat, dest, st);
  const autor = await autorDe(ctx, dest), id = crypto.randomUUID();
  const {error} = await ctx.db.from('contas').insert({id, ...registroConta(local, L.valores, hojeRecife()), updated_by: dest.user_id, updated_by_name: autor});
  if (error) { console.error('conta', error); delete L.salvando; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, '😕 Não consegui salvar a conta agora. A ficha continua aqui: toque em ✅ Confirmar de novo em instantes.', ctx.menu); }
  cacheConta.delete(L.grp);
  const pend = await arquivosPendentes(ctx, chat);
  const n = await anexar(ctx, L.grp, 'conta', id, pend, autor);
  await limparFotos(ctx, chat);
  const texto = `✅ <b>Conta lançada com sucesso!</b>\n${esc(L.secName || '')} › <b>${esc(L.gname)}</b>\n\n${linhasFicha(CAMPOS_CONTA, verConta(L.valores)).join('\n')}`
    + (n ? `\n\n📎 ${n === 1 ? '1 arquivo guardado' : `${n} arquivos guardados`} junto da conta.` : '')
    + (pend.length > n ? `\n⚠️ ${pend.length - n === 1 ? 'Um arquivo' : `${pend.length - n} arquivos`} não deu para guardar. Mande de novo, por favor.` : '')
    + `\n\n🕒 ${quando()} · por ${esc(autor.replace(/ · Telegram$/, ''))}\n<i>Quer guardar a foto ou o PDF da conta? Envie nos próximos ${FOTO_DEPOIS_MIN} minutos que eu anexo nela.</i>`;
  const kb = {inline_keyboard: [[{text: '🌐 Abrir no site', url: `${ctx.site}#activity/${encodeURIComponent(L.grp)}`}], [btn('🧾 Lançar outra conta', 'Lnc')]]};
  if (msgId) await ctx.show(chat, msgId, texto, kb); else await ctx.send(chat, texto, kb);
  st.lancFeito = {modo: 'conta', id, t: Date.now(), msg: msgId || L.msg || null, grp: L.grp, gname: L.gname};
  delete st.lanc; await ctx.gravarEstado(chat, dest, st);
}
// ───────────────── várias contas no mesmo PDF ─────────────────
const loteAberto = (st: Rec) => !!st.lote?.itens?.length && Date.now() - Number(st.lote.t || 0) < VALE_MIN * 60_000;
/** Locais e histórico de todos os controles de contas que o login vê (um PDF pode ter contas de lugares diferentes). */
async function dadosTodos(ctx: Ctx, espacos: Espaco[]) {
  const ds = await Promise.all(espacos.map(e => dadosConta(ctx, e.id)));
  return {locais: ds.flatMap(d => d.locais), hist: ds.flatMap(d => d.hist)};
}
/** Onde procurar o local: numa conta da lista do PDF, em todos os controles do login; numa conta sozinha, no controle dela. */
async function dadosDe(ctx: Ctx, dest: Rec, st: Rec) { return st.lanc?.lote !== undefined ? dadosTodos(ctx, await espacosConta(ctx, dest)) : dadosConta(ctx, st.lanc.grp); }
const pronto = (it: Rec) => !!it.v?._local && !!it.grp && !faltando(CAMPOS_CONTA, it.v).length;
/** Recalcula o controle de cada conta (pelo local), completa pelo histórico e marca repetidas. */
function revisarLote(st: Rec, todos: {locais: Local[]; hist: Hist[]}) {
  const vistos = new Map<string, number>();
  st.lote.itens.forEach((it: Rec, i: number) => {
    const local = todos.locais.find(l => l.id === it.v._local);
    if (!local) { delete it.v._local; delete it.v.local; delete it.grp; it.av = []; return; }
    it.grp = local.atividadeId; it.v.local = nomeLocal(local); delete it.cand;
    it.av = completar(it.v, local, todos.hist);
    const k = `${local.id}|${it.v.tipo || ''}|${it.v.mes || ''}`;
    if (vistos.has(k)) it.av.push(`Mesmo local e mês da conta ${vistos.get(k)! + 1} desta lista.`); else vistos.set(k, i);
  });
}
const dataBR = (d: unknown) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
function linhaLote(it: Rec, i: number, esp: Rec[], variosControles: boolean) {
  const v = it.v || {}, g = esp.find(e => e.id === it.grp);
  const titulo = v._local ? `🏢 <b>${esc(cut(String(v.local), 60))}</b>${variosControles && g ? ` <i>· ${esc(cut(g.name, 30))}</i>` : ''}`
    : `🔎 <b>Local não encontrado</b>${it.num ? ` (nº ${esc(it.num)})` : ''}${it.cand?.length ? ' · toque ✏️ para escolher' : ''}`;
  const det = [v.tipo ? `${ICONE_TIPO[String(v.tipo)] || '🧾'} ${esc(v.tipo)}` : '', v.mes ? `🗓️ ${esc(mesCurto(String(v.mes)))}` : '', v.valor ? `💰 <b>${esc(v.valor)}</b>` : '💰 <i>sem valor</i>', v.venc ? `⏰ ${dataBR(v.venc)}` : '', v.pago === true ? '✅ paga' : ''].filter(Boolean).join(' · ');
  const falta = v._local ? faltando(CAMPOS_CONTA, v).filter(c => c.chave !== 'local').map(c => c.rotulo.toLowerCase()) : [];
  const avisos = [...(it.av || []), ...(falta.length ? [`Falta ${falta.join(', ')}.`] : [])];
  return `<b>${i + 1}.</b> ${titulo}${it.pag ? ` <i>(pág. ${it.pag})</i>` : ''}\n      ${det}${avisos.length ? '\n      ⚠️ ' + avisos.map(esc).join('\n      ⚠️ ') : ''}`;
}
async function mostrarLote(ctx: Ctx, chat: string, dest: Rec, st: Rec, msgId: number | null, topo = '') {
  const L = st.lote, n = L.itens.length, ok = L.itens.filter(pronto);
  const variosControles = new Set(L.itens.map((it: Rec) => it.grp).filter(Boolean)).size > 1 || L.esp.length > 1;
  const total = L.itens.reduce((a: number, it: Rec) => a + (Number(String(it.v.valor || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0), 0);
  let corpo = L.itens.map((it: Rec, i: number) => linhaLote(it, i, L.esp, variosControles)).join('\n\n');
  if (corpo.length > 3300) corpo = corpo.slice(0, 3300).replace(/\n[^\n]*$/, '') + '\n…';
  const faltam = n - ok.length;
  const texto = `${topo}🧾 <b>Encontrei ${n} contas neste PDF</b> 📄\n<i>Confira com calma antes de salvar:</i>\n\n${corpo}\n\n💰 <b>Total: R$ ${valorBR(total)}</b>`
    + (faltam ? `\n\n✏️ ${faltam === 1 ? 'Uma conta precisa' : `${faltam} contas precisam`} de um ajuste: toque no número dela. Ou escreva, por exemplo: <i>2 valor 230,10</i> ou <i>2 escola Ernani</i>.` : '\n\nEstá tudo certo? 😊')
    + `\n<i>O PDF fica guardado junto de cada conta, com a página de cada uma.</i>`;
  const rows: Rec[][] = [];
  if (ok.length) rows.push([btn(faltam ? `✅ Salvar ${ok.length === 1 ? 'a pronta' : `as ${ok.length} prontas`} (${faltam} fica${faltam > 1 ? 'm' : ''} de fora)` : `✅ Salvar as ${n} contas`, 'Lq:ok')]);
  const eds = L.itens.slice(0, 40).map((it: Rec, i: number) => btn(`${pronto(it) ? '✏️' : '⚠️'} ${i + 1}`, `Lq:e:${i}`));
  for (let i = 0; i < eds.length; i += 5) rows.push(eds.slice(i, i + 5));
  rows.push([btn('❌ Cancelar tudo', 'Lq:x')]);
  const kb = {inline_keyboard: rows};
  if (msgId) { await ctx.show(chat, msgId, texto, kb); L.msg = msgId; }
  else { const r = await ctx.send(chat, texto, kb); L.msg = r?.result?.message_id || null; }
  await ctx.gravarEstado(chat, dest, st);
}
/** PDF com várias contas: monta a lista (cada conta no controle do seu local). false se o PDF tem uma conta só. */
async function iniciarLote(ctx: Ctx, chat: string, dest: Rec, st: Rec, arq: Pend, paginas: string[], espacos: Espaco[]): Promise<boolean> {
  if (!paginas.length || !espacos.length) return false;
  const todos = await dadosTodos(ctx, espacos);
  const lidos = lerFaturas(paginas, todos.locais);
  if (lidos.length < 2) return false;
  st.lote = {t: Date.now(), arq, esp: espacos.map(e => ({id: e.id, name: e.name, secName: e.secName})),
    itens: lidos.map(it => ({v: it.valores, pag: it.pagina, num: it.num, cand: it.locais?.slice(0, 6).map(l => ({id: l.id, nome: nomeLocal(l)}))}))};
  revisarLote(st, todos);
  delete st.lanc; delete st.lancTxt; delete st.lancGeo;
  await mostrarLote(ctx, chat, dest, st, null);
  return true;
}
/** Abre uma conta da lista na ficha de sempre (corrigir, escolher o local, tirar da lista). */
async function editarItemLote(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec, k: number) {
  const it = st.lote.itens[k]; if (!it) return mostrarLote(ctx, chat, dest, st, msgId);
  const g = st.lote.esp.find((e: Rec) => e.id === it.grp) || st.lote.esp[0];
  st.lanc = {modo: 'conta', lote: k, grp: g.id, gname: g.name, secName: g.secName, nEsp: 1, valores: {...it.v}, avisos: it.av || [], cand: it.cand, t: Date.now()};
  await mostrarFicha(ctx, chat, dest, st, msgId, `✏️ <b>Conta ${k + 1} de ${st.lote.itens.length}</b>`);
}
/** Grava as contas prontas, guarda o PDF uma vez em cada controle e liga a todas (com a página). */
async function salvarLote(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const L = st.lote, esp = await espacosConta(ctx, dest), pode = new Set(esp.map(e => e.id));
  const todos = await dadosTodos(ctx, esp.filter(e => L.esp.some((x: Rec) => x.id === e.id)));
  revisarLote(st, todos);
  const salvar = L.itens.filter((it: Rec) => pronto(it) && pode.has(it.grp));
  if (!salvar.length) return mostrarLote(ctx, chat, dest, st, msgId, '⚠️ Nenhuma conta está pronta para salvar ainda.\n\n');
  if (L.salvando && Date.now() - L.salvando < 60_000) return; // toque duplo
  L.salvando = Date.now(); await ctx.gravarEstado(chat, dest, st);
  const autor = await autorDe(ctx, dest);
  const linhas = salvar.map((it: Rec) => ({it, id: crypto.randomUUID(), local: todos.locais.find(l => l.id === it.v._local)!}));
  const {error} = await ctx.db.from('contas').insert(linhas.map((x: Rec) => ({id: x.id, ...registroConta(x.local, x.it.v, hojeRecife()), updated_by: dest.user_id, updated_by_name: autor})));
  if (error) { console.error('contas lote', error); delete L.salvando; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, '😕 Não consegui salvar as contas agora. Nada foi gravado, e a lista continua aqui: toque em ✅ Salvar de novo em instantes.', ctx.menu); }
  const grps = [...new Set(linhas.map((x: Rec) => String(x.it.grp)))] as string[];
  grps.forEach(g => cacheConta.delete(g));
  let guardou = 0;
  const bytes = L.arq?.file_id ? await baixar(ctx, L.arq.file_id) : null;
  if (bytes) for (const g of grps) {
    const links = linhas.filter((x: Rec) => x.it.grp === g).map((x: Rec) => ({entidade: 'conta' as const, id: x.id, pagina: x.it.pag}));
    if (await guardarAnexo(ctx, g, {bytes, mime: 'application/pdf', nome: L.arq.nome || 'faturas.pdf'}, links, autor)) guardou += links.length;
  }
  const fora = L.itens.length - salvar.length, nomeG = (id: string) => L.esp.find((e: Rec) => e.id === id)?.name || '';
  const total = linhas.reduce((a: number, x: Rec) => a + (parseFloat(String(x.it.v.valor).replace(/[^\d,]/g, '').replace(',', '.')) || 0), 0);
  let lista = linhas.map((x: Rec, i: number) => linhaLote({...x.it, av: []}, i, L.esp, grps.length > 1)).join('\n\n');
  if (lista.length > 3200) lista = lista.slice(0, 3200).replace(/\n[^\n]*$/, '') + '\n…';
  const texto = `✅ <b>${linhas.length === 1 ? 'Conta lançada' : `${linhas.length} contas lançadas`} com sucesso!</b> 🎉\n${grps.map(g => `📂 ${esc(nomeG(g))}`).join('\n')}\n\n${lista}\n\n💰 <b>Total: R$ ${valorBR(total)}</b>`
    + (guardou === linhas.length ? `\n📄 O PDF ficou guardado ${grps.length > 1 ? 'em cada controle' : 'uma vez só'} e ligado a todas as contas, com a página de cada uma.` : `\n⚠️ Não consegui guardar o PDF junto ${guardou ? 'de todas as contas' : 'das contas'}. Se quiser, mande o PDF de novo nos próximos ${FOTO_DEPOIS_MIN} minutos.`)
    + (fora ? `\n⚠️ ${fora === 1 ? 'Uma conta ficou' : `${fora} contas ficaram`} de fora porque faltava${fora > 1 ? 'm' : ''} dados.` : '')
    + `\n\n🕒 ${quando()} · por ${esc(autor.replace(/ · Telegram$/, ''))}`;
  const kb = {inline_keyboard: [...grps.slice(0, 3).map(g => [{text: `🌐 Abrir ${cut(nomeG(g), 30)} no site`, url: `${ctx.site}#activity/${encodeURIComponent(g)}`}]), [btn('🧾 Lançar outra conta', 'Lnc')]]};
  if (msgId) await ctx.show(chat, msgId, texto, kb); else await ctx.send(chat, texto, kb);
  st.lancFeito = {modo: 'lote', ids: linhas.map((x: Rec) => ({id: x.id, grp: x.it.grp, pag: x.it.pag})), t: Date.now(), grp: grps[0], gname: nomeG(grps[0]), id: linhas[0].id};
  delete st.lote; delete st.lanc; await ctx.gravarEstado(chat, dest, st);
}
/** Botões da lista do PDF (Lq:…). */
async function botaoLote(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec, d: string) {
  if (d === 'Lq:x') { delete st.lote; delete st.lanc; await ctx.gravarEstado(chat, dest, st); await ctx.show(chat, msgId, '❌ Tudo cancelado. Nenhuma conta foi salva.', {inline_keyboard: []}); return; }
  if (!loteAberto(st)) { await ctx.show(chat, msgId, 'Essa lista expirou e não foi salva. Mande o PDF de novo, por favor. 🙏', {inline_keyboard: []}); return; }
  st.lote.t = Date.now();
  const [, acao, k] = d.split(':');
  if (acao === 'ok') return salvarLote(ctx, chat, msgId, dest, st);
  if (acao === 'e') { delete st.lanc; return editarItemLote(ctx, chat, msgId, dest, st, Number(k)); }
  if (acao === 'v') { delete st.lanc; return mostrarLote(ctx, chat, dest, st, msgId); }
  if (acao === 'd') {
    st.lote.itens.splice(Number(k), 1); delete st.lanc;
    if (!st.lote.itens.length) { delete st.lote; await ctx.gravarEstado(chat, dest, st); await ctx.show(chat, msgId, 'A lista ficou vazia. Nenhuma conta foi salva.', {inline_keyboard: []}); return; }
    revisarLote(st, await dadosTodos(ctx, await espacosConta(ctx, dest)));
    return mostrarLote(ctx, chat, dest, st, msgId, '🗑️ Tirei da lista.\n\n');
  }
}
/** "Pronto" na ficha de uma conta da lista: guarda as mudanças e volta à lista. */
async function voltarLote(ctx: Ctx, chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const it = st.lote?.itens?.[st.lanc.lote];
  if (it) { it.v = st.lanc.valores; it.cand = st.lanc.cand; }
  delete st.lanc;
  revisarLote(st, await dadosTodos(ctx, await espacosConta(ctx, dest)));
  await mostrarLote(ctx, chat, dest, st, msgId);
}
/** "2 valor 230,10" ou "2 escola Ernani" com a lista aberta. */
async function corrigirLotePorTexto(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string): Promise<boolean> {
  const m = txt.match(/^\s*(?:conta\s*)?(\d{1,2})\s*[-.:)ºª]?\s+(.+)$/i); if (!m) return false;
  const k = Number(m[1]) - 1, it = st.lote.itens[k]; if (!it) return false;
  const todos = await dadosTodos(ctx, await espacosConta(ctx, dest));
  const l = lerConta(m[2], todos.locais, {corrigindo: true});
  const novos = Object.entries(l.valores).filter(([kk, v]) => kk !== 'local' && kk !== '_local' && v !== '' && v !== null && v !== undefined);
  for (const [kk, v] of novos) it.v[kk] = v;
  if (l.local) { it.v._local = l.local.id; it.v.local = nomeLocal(l.local); }
  else if (l.locais?.length) it.cand = l.locais.slice(0, 6).map(x => ({id: x.id, nome: nomeLocal(x)}));
  if (!novos.length && !l.local && !l.locais?.length) { await ctx.send(chat, `Não entendi o que mudar na conta ${k + 1}. Tente, por exemplo: <i>${k + 1} valor 230,10</i>, <i>${k + 1} vence 28/12</i> ou <i>${k + 1} escola Ernani</i>.`); return true; }
  st.lote.t = Date.now(); revisarLote(st, todos);
  if (!l.local && l.locais?.length) return editarItemLote(ctx, chat, null, dest, st, k).then(() => true);
  await mostrarLote(ctx, chat, dest, st, null, `✏️ Conta ${k + 1} corrigida.\n\n`);
  return true;
}

/** Decide se o pedido é de conta ou de lançamento comum. */
async function pedido(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string, pdf?: string) {
  if (ehConta(txt) && await iniciarConta(ctx, chat, dest, st, txt, {pdf})) return;
  return iniciar(ctx, chat, dest, st, txt);
}

/** Começa um lançamento a partir do texto (o espaço vem do próprio texto ou de um toque). */
async function iniciar(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string, grpId?: string) {
  if (!dest.user_id) return pedirVinculo(ctx, chat);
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
  const campos = await camposDe(ctx, st); if (!campos) return;
  const rows: Rec[][] = [];
  campos.forEach((f, i) => { const v = mostrar(f, st.lanc.valores[f.chave]); const b = btn(`${iconeCampo(f)} ${cut(f.rotulo, 22)}${v ? '' : ' ➕'}`, `Lf:${i}`); if (rows.length && rows[rows.length - 1].length < 2) rows[rows.length - 1].push(b); else rows.push([b]); });
  rows.push([btn('⬅️ Voltar à ficha', 'Lv')]);
  const ex = ehContaSt(st) ? '<i>valor 15,15</i>, <i>vence 28/12</i> ou <i>já paga</i>' : '<i>telefone 87 99999-1234</i> ou <i>responsável Antônio</i>';
  return ctx.show(chat, msgId, `✏️ <b>Qual campo você quer corrigir?</b>\nOs que têm ➕ estão vazios.\n\nTambém dá para escrever direto, por exemplo: ${ex}.`, {inline_keyboard: rows});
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
  const [autor, {count}] = await Promise.all([
    autorDe(ctx, dest),
    ctx.db.from('items').select('id', {count: 'exact', head: true}).eq('atividade_id', L.grp),
  ]);
  const id = crypto.randomUUID();
  const row = {id, ...registro(c.g, c.campos, L.valores, {geo: L.geo, hoje: hojeRecife(), ordem: Number(count) || 0}), updated_by: dest.user_id, updated_by_name: autor};
  const {error} = await ctx.db.from('items').insert(row);
  if (error) { console.error('lançamento', error); delete L.salvando; await ctx.gravarEstado(chat, dest, st); return ctx.send(chat, '😕 Não consegui salvar agora. A ficha continua aqui: toque em ✅ Confirmar de novo em instantes.', ctx.menu); }
  const pend = await arquivosPendentes(ctx, chat), pdfs = pend.filter(p => p.tipo === 'pdf');
  const nFotos = await gravarFotos(ctx, dest, id, pend.filter(p => p.tipo !== 'pdf'), L.geo, autor, 0);
  const nPdf = await anexar(ctx, L.grp, 'item', id, pdfs, autor);
  await limparFotos(ctx, chat);
  const perdeu = pend.length - nFotos - nPdf;
  const texto = fichaTexto({lanc: {...L, avisos: []}}, c.campos, rotArq(nFotos, nPdf), '✅ <b>Cadastrado com sucesso!</b>').replace(/\n\n(✏️ Falta preencher.*|Está tudo certo\?)\n<i>.*<\/i>$/s, '')
    + (perdeu > 0 ? `\n⚠️ ${perdeu === 1 ? 'Um arquivo' : `${perdeu} arquivos`} não deu para guardar. Mande de novo, por favor.` : '')
    + `\n\n🕒 ${quando()} · por ${esc(autor.replace(/ · Telegram$/, ''))}\n<i>Quer mandar mais fotos, PDFs ou a localização? Envie nos próximos ${FOTO_DEPOIS_MIN} minutos que eu anexo neste lançamento.</i>`;
  const kb = {inline_keyboard: [[{text: '🌐 Abrir no site', url: `${ctx.site}#foco/items/${id}`}], [btn('📝 Lançar outro', 'Ln')]]};
  if (msgId) await ctx.show(chat, msgId, texto, kb); else await ctx.send(chat, texto, kb);
  st.lancFeito = {id, t: Date.now(), msg: msgId || L.msg || null, grp: L.grp, gname: L.gname, fotos: nFotos};
  delete st.lanc; await ctx.gravarEstado(chat, dest, st);
}

/** Baixa as fotos do Telegram, guarda no armazenamento do site e liga ao lançamento. */
async function gravarFotos(ctx: Ctx, dest: Rec, itemId: string, fotos: (Pend | Rec)[], geo: Rec | null, autor: string, jaTem: number) {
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
      await ctx.db.from('entity_images').insert({id: crypto.randomUUID(), entity_type: 'item', entity_id: itemId, is_representative: ordem === 0, imgbb_url: url, title: '', obs: f.caption || 'Enviada pelo ' + canal(), order_num: ordem,
        latitude: geo?.latitude ?? null, longitude: geo?.longitude ?? null, accuracy_meters: geo?.accuracy ?? null, maps_url: geo?.maps_url ?? null, captured_at: new Date(Number(f.t) || Date.now()).toISOString(),
        created_by: dest.user_id, created_by_name: autor, updated_by: dest.user_id, updated_by_name: autor});
      n++;
    } catch (e) { console.error('foto', e); }
  }
  return n;
}

const reagir = (ctx: Ctx, chat: string, msgId: number, emoji = '👍') => ctx.tg('setMessageReaction', {chat_id: chat, message_id: msgId, reaction: [{type: 'emoji', emoji}]}).catch(() => {});

/** Foto, imagem, PDF ou localização enviada na conversa. Devolve true se tratou. */
export async function anexoRecebido(ctx: Ctx, chat: string, dest: Rec, st: Rec, msg: Rec): Promise<boolean> {
  const arq = arquivoDaMsg(msg);
  const loc = msg.location && !msg.venue ? msg.location : msg.venue?.location || null;
  if (!arq && !loc) return false;
  if (arq && 'erro' in arq) {
    if (arq.erro === 'grande') { await ctx.send(chat, `📦 O arquivo <b>${esc(cut(arq.nome, 60))}</b> passa de 10 MB, e o site guarda até 10 MB por arquivo. Se puder, mande uma versão menor. 🙏`, ctx.menu); return true; }
    if (!aberto(st) && !recente(st)) return false;
    await ctx.send(chat, '📎 Por aqui eu guardo fotos, imagens (JPG, PNG ou WEBP) e PDF. Esse tipo de arquivo eu ainda não consigo anexar.', ctx.menu); return true;
  }
  if (!dest.user_id) { await ctx.send(chat, '🔐 Para anexar fotos, PDFs e localização em lançamentos, ligue antes este Telegram ao seu login do site.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]}); return true; }
  const legenda = String(msg.caption || '').trim();
  if (loc) {
    const geo = geoDoTelegram(loc);
    if (!geo) return true;
    if ((aberto(st) && ehContaSt(st)) || (!aberto(st) && recente(st) && ['conta', 'lote'].includes(st.lancFeito.modo))) { await ctx.send(chat, '📍 A conta não guarda localização, então deixei essa de lado.', ctx.menu); return true; }
    if (aberto(st)) {
      st.lanc.geo = geo; st.lanc.t = Date.now(); await ctx.gravarEstado(chat, dest, st);
      await ctx.send(chat, '📍 Localização anexada à ficha.', ctx.menu);
      await mostrarFicha(ctx, chat, dest, st, st.lanc.msg || null);
      return true;
    }
    if (recente(st)) {
      const {data: it} = await ctx.db.from('items').select('extra_fields').eq('id', st.lancFeito.id).maybeSingle();
      await ctx.db.from('items').update({extra_fields: {...efDe(it?.extra_fields), geo_location: geo}, updated_by: dest.user_id, updated_by_name: await autorDe(ctx, dest)}).eq('id', st.lancFeito.id);
      await ctx.send(chat, `📍 Localização anexada ao lançamento de <b>${esc(st.lancFeito.gname)}</b>. <a href="${esc(geo.maps_url)}">Ver no mapa</a>`, ctx.menu);
      return true;
    }
    st.lancGeo = {geo, t: Date.now()}; await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '📍 Recebi a localização. Agora escreva o lançamento (por exemplo: <i>cadastre em saneamento …</i>) que eu já coloco ela junto.', ctx.menu);
    return true;
  }
  // arquivo (foto, imagem ou PDF)
  const A = arq as {f: Rec; tipo: Pend['tipo']; mime: string; nome: string; tam: number};
  const contas = await espacosConta(ctx, dest);
  const pedeConta = !!legenda && contas.length > 0 && ehConta(legenda), pedeItem = !!legenda && ehPedidoDeLancamento(legenda);
  const reg: Pend = {file_id: A.f.file_id, t: Date.now(), caption: legenda && !pedeConta && !pedeItem ? legenda.slice(0, 300) : '', tipo: A.tipo, mime: A.mime, nome: A.nome, tam: A.tam};
  // logo depois de salvar: entra no lançamento que acabou de ser salvo
  if (!aberto(st) && recente(st) && !pedeConta && !pedeItem) {
    const F = st.lancFeito, autor = await autorDe(ctx, dest);
    let ok = false;
    if (F.modo === 'lote') { // várias contas salvas do mesmo PDF: o arquivo vai para todas
      const b = await baixar(ctx, reg.file_id);
      if (b) for (const g of [...new Set((F.ids || []).map((x: Rec) => String(x.grp)))] as string[]) ok = (await guardarAnexo(ctx, g, {bytes: b, mime: reg.mime, nome: reg.nome}, F.ids.filter((x: Rec) => x.grp === g).map((x: Rec) => ({entidade: 'conta' as const, id: x.id})), autor)) || ok;
    } else if (F.modo === 'conta' || reg.tipo === 'pdf') ok = (await anexar(ctx, F.grp, F.modo === 'conta' ? 'conta' : 'item', F.id, [reg], autor)) > 0;
    else { const {count} = await ctx.db.from('entity_images').select('id', {count: 'exact', head: true}).eq('entity_type', 'item').eq('entity_id', F.id); ok = (await gravarFotos(ctx, dest, F.id, [reg], null, autor, Number(count) || 0)) > 0; }
    if (ok) await reagir(ctx, chat, msg.message_id); else await ctx.send(chat, '😕 Não consegui guardar esse arquivo. Tente mandar de novo.', ctx.menu);
    return true;
  }
  // PDF: leio o texto para ver se é uma fatura (só quando pode virar conta)
  let paginas: string[] = [];
  if (reg.tipo === 'pdf' && contas.length && (aberto(st) ? ehContaSt(st) : !pedeItem || pedeConta)) { const b = await baixar(ctx, reg.file_id); if (b) paginas = await paginasPdf(b); }
  const texto = paginas.join('\n').slice(0, 20000);
  await reagir(ctx, chat, msg.message_id);
  // PDF com várias contas (até de lugares diferentes): lista para conferir, cada uma no controle do seu local
  if (paginas.length && !aberto(st) && await iniciarLote(ctx, chat, dest, st, reg, paginas, contas)) return true;
  await ctx.db.from('telegram_bot_state').upsert({chat_id: chaveFoto(chat) + A.f.file_unique_id, recipient_id: dest.id, data: reg, updated_at: new Date().toISOString()});
  if (pedeConta && await iniciarConta(ctx, chat, dest, st, legenda, {pdf: texto || undefined, espacos: contas})) return true;
  if (pedeItem) { await iniciar(ctx, chat, dest, st, legenda); return true; }
  if (aberto(st)) {
    if (ehContaSt(st) && texto) { // completa a ficha da conta com o que está no PDF (sem apagar o que já tem)
      const d = await dadosConta(ctx, st.lanc.grp), f = lerFatura(texto, d.locais);
      let n = 0;
      for (const [k, v] of Object.entries(f.valores)) if (k !== 'local' && k !== '_local' && (st.lanc.valores[k] === undefined || st.lanc.valores[k] === '')) { st.lanc.valores[k] = v; n++; }
      if (!st.lanc.valores._local && f.local) { await porLocal(ctx, st, f.local); n++; }
      if (n) st.lanc.avisos = [...(st.lanc.avisos || []), 'Completei com o que li no PDF. Confira.'];
      st.lanc.pdf ||= texto.slice(0, 8000); st.lanc.t = Date.now();
    }
    await mostrarFicha(ctx, chat, dest, st, st.lanc.msg || null); return true;
  }
  // nada aberto: PDF de fatura vira uma conta pronta para conferir
  if (texto && lerFatura(texto, []).fatura && await iniciarConta(ctx, chat, dest, st, legenda, {pdf: texto, espacos: contas, titulo: '🧾 <b>Li a fatura e montei a conta.</b> Confira:'})) return true;
  // arquivo antes do texto: avisa uma vez só (álbum chega em várias mensagens)
  if (!msg.media_group_id || !st.lancAvisoFoto || Date.now() - st.lancAvisoFoto > 60_000) {
    st.lancAvisoFoto = Date.now(); await ctx.gravarEstado(chat, dest, st);
    const ex = contas.length ? '<i>cadastre em quebra molas na rua …</i> ou <i>conta de luz da escola …</i>' : '<i>cadastre em quebra molas na rua …</i>';
    await ctx.send(chat, `${reg.tipo === 'pdf' ? '📄' : '📷'} Recebi! Agora escreva o lançamento (por exemplo: ${ex}) que eu anexo ${reg.tipo === 'pdf' ? 'o arquivo' : 'as fotos'} nele.`, ctx.menu);
  }
  return true;
}

/** Texto da pessoa. Devolve true se era sobre lançamento. */
export async function textoRecebido(ctx: Ctx, chat: string, dest: Rec, st: Rec, txt: string): Promise<boolean> {
  if (!txt) return false;
  if (/^\/(lancar|lançar|novo)\b/i.test(txt) || /^📝/.test(txt) || /^(novo )?lan[cç]amento$/i.test(txt)) {
    const resto = txt.replace(/^\/\S+\s*|^📝\s*(novo lan[cç]amento)?\s*/i, '').trim();
    if (resto) { await pedido(ctx, chat, dest, st, 'cadastre ' + resto); return true; }
    await ctx.send(chat, AJUDA_LANCAR, ctx.menu); return true;
  }
  if (/^\/conta\b/i.test(txt)) {
    const resto = txt.replace(/^\/\S+\s*/, '').trim();
    if (resto && await iniciarConta(ctx, chat, dest, st, resto)) return true;
    await ctx.send(chat, AJUDA_CONTA, ctx.menu); return true;
  }
  if (txt.startsWith('/')) return false;
  // lista de contas do PDF aberta: "2 valor 230,10"
  if (!aberto(st) && loteAberto(st) && await corrigirLotePorTexto(ctx, chat, dest, st, txt)) return true;
  // valor de um campo que a pessoa escolheu corrigir
  if (aberto(st) && st.lanc.aguarda !== undefined && st.lanc.aguarda !== null) {
    const i = Number(st.lanc.aguarda), campos = await camposDe(ctx, st), f = campos?.[i];
    delete st.lanc.aguarda;
    const deNovo = async (m: string) => { st.lanc.aguarda = i; await ctx.gravarEstado(chat, dest, st); await ctx.send(chat, m); return true; };
    if (f) {
      if (/^[-–]$|^(apagar|limpar|vazio|nada)$/i.test(txt)) { delete st.lanc.valores[f.chave]; if (f.chave === 'local' && ehContaSt(st)) delete st.lanc.valores._local; }
      else if (ehContaSt(st) && f.chave === 'local') {
        const d = await dadosDe(ctx, dest, st), r = acharLocal(txt, d.locais);
        if (r.um) await porLocal(ctx, st, r.um);
        else if (r.varios) { delete st.lanc.valores.local; delete st.lanc.valores._local; st.lanc.cand = r.varios.slice(0, 6).map(l => ({id: l.id, nome: nomeLocal(l)})); }
        else return deNovo(`🔎 Não achei esse local em <b>${esc(st.lanc.gname)}</b>. Tente outra parte do nome ou o número do contrato, da inscrição ou da matrícula.`);
      } else {
        const v = ehContaSt(st) ? ajustarConta(f.chave, txt) : ajustar(f, txt);
        if (v === null) return deNovo(`Não entendi esse valor para <b>${esc(f.rotulo)}</b>.${f.tipo === 'data' ? ' Escreva assim: 20/12/2026.' : f.chave === 'mes' ? ' Escreva assim: dezembro ou 12/2026.' : f.chave === 'valor' ? ' Escreva assim: 15,15.' : ''}`);
        st.lanc.valores[f.chave] = v;
      }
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
  if (ehPedidoDeLancamento(txt)) { await pedido(ctx, chat, dest, st, txt); return true; }
  if (!aberto(st) && ((/^\s*(nova|outra|mais uma)\s+(conta|fatura)\b/i.test(txt) && ehConta(txt)) || ehContaSemVerbo(txt)) && await iniciarConta(ctx, chat, dest, st, txt)) return true;
  // ficha aberta: o que a pessoa escreve corrige os campos
  if (aberto(st) && ehContaSt(st)) {
    const d = await dadosDe(ctx, dest, st), l = lerConta(txt, d.locais, {corrigindo: true});
    const novos = Object.entries(l.valores).filter(([k, v]) => k !== 'local' && k !== '_local' && v !== '' && v !== null && v !== undefined);
    if (novos.length || l.local) {
      for (const [k, v] of novos) st.lanc.valores[k] = v;
      if (l.local) await porLocal(ctx, st, l.local); else st.lanc.avisos = l.avisos;
      st.lanc.t = Date.now(); await mostrarFicha(ctx, chat, dest, st, null); return true;
    }
    return false;
  }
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
  if (!/^L(ok|c|v|x|e|n|geo|f:|o:|g:|l:|q:)/.test(d)) return false;
  if (d.startsWith('Lq:')) { await botaoLote(ctx, chat, msgId, dest, st, d); return true; }
  if (d === 'Ln') { await ctx.send(chat, AJUDA_LANCAR, ctx.menu); return true; }
  if (d === 'Lnc') { await ctx.send(chat, AJUDA_CONTA, ctx.menu); return true; }
  if (d.startsWith('Lg:')) {
    const id = d.slice(3), base = st.lancTxt?.txt;
    if (st.lancTxt?.modo === 'conta') { // controle de contas escolhido no botão
      const pdf = st.lancTxt.pdf; delete st.lancTxt;
      if (!await iniciarConta(ctx, chat, dest, st, base || '', {grpId: id, pdf, msgId})) await ctx.show(chat, msgId, '🔒 O seu login não vê esse controle de contas.', {inline_keyboard: []});
      return true;
    }
    if (aberto(st) && ehContaSt(st) && base === undefined) { // trocar o controle de uma ficha de conta aberta
      await iniciarConta(ctx, chat, dest, st, st.lanc.txt || '', {grpId: id, pdf: st.lanc.pdf, msgId}); return true;
    }
    if (aberto(st) && !base) { // trocar o espaço de uma ficha aberta: relê o mesmo pedido no novo espaço
      const esp = (await espacosLancar(ctx, dest)).find(e => e.id === id); if (!esp) return true;
      const c = await carregar(ctx, id); if (!c) return true;
      const l = lerLancamento(st.lanc.txt || '', c.campos, {nomeGrupo: esp.name});
      st.lanc = {...st.lanc, grp: id, gname: esp.name, secName: esp.secName, valores: st.lanc.txt ? l.valores : {}, avisos: l.avisos, t: Date.now()};
      await mostrarFicha(ctx, chat, dest, st, msgId); return true;
    }
    if (!base) { await ctx.show(chat, msgId, 'Esse pedido expirou. Escreva o lançamento de novo, por favor.', {inline_keyboard: []}); return true; }
    delete st.lancTxt;
    if (msgId) await ctx.show(chat, msgId, '👍 Certo.', {inline_keyboard: []});
    await iniciar(ctx, chat, dest, st, base, id); return true;
  }
  if (d === 'Lx' && st.lanc?.lote !== undefined && loteAberto(st)) { delete st.lanc; await mostrarLote(ctx, chat, dest, st, msgId); return true; }
  if (d === 'Lx') { delete st.lanc; delete st.lancTxt; await limparFotos(ctx, chat); await ctx.gravarEstado(chat, dest, st); await ctx.show(chat, msgId, '❌ Lançamento cancelado. Nada foi salvo.', {inline_keyboard: []}); return true; }
  if (!aberto(st)) { await ctx.show(chat, msgId, 'Essa ficha expirou e não foi salva. Escreva o lançamento de novo, por favor.', {inline_keyboard: []}); return true; }
  st.lanc.t = Date.now();
  const conta = ehContaSt(st);
  if (d === 'Lok' && conta && st.lanc.lote !== undefined) { if (!loteAberto(st)) { delete st.lanc; await ctx.show(chat, msgId, 'Essa lista expirou e não foi salva. Mande o PDF de novo, por favor. 🙏', {inline_keyboard: []}); return true; } if (faltando(CAMPOS_CONTA, st.lanc.valores).length || !st.lanc.valores._local) { await mostrarFicha(ctx, chat, dest, st, msgId); return true; } await voltarLote(ctx, chat, msgId, dest, st); return true; }
  if (d === 'Lok') { await (conta ? salvarConta : salvar)(ctx, chat, msgId, dest, st); return true; }
  if (d === 'Lv') { await mostrarFicha(ctx, chat, dest, st, msgId); return true; }
  if (d === 'Lc') { await ctx.gravarEstado(chat, dest, st); await menuCorrigir(ctx, chat, msgId, dest, st); return true; }
  if (d.startsWith('Ll:')) {
    const c = st.lanc.cand?.[Number(d.slice(3))]; if (!c) return true;
    const local = (await dadosDe(ctx, dest, st)).locais.find(l => l.id === c.id);
    if (local) await porLocal(ctx, st, local);
    await mostrarFicha(ctx, chat, dest, st, msgId); return true;
  }
  if (d === 'Lgeo') {
    await ctx.gravarEstado(chat, dest, st);
    await ctx.send(chat, '📍 Toque no botão abaixo para mandar a sua localização atual. Se estiver longe do lugar, use 📎 → <b>Localização</b> e arraste o mapa até o ponto certo.', {keyboard: [[{text: '📍 Enviar minha localização atual', request_location: true}], [{text: '📊 Pedir relatório'}, {text: '❓ Ajuda'}]], resize_keyboard: true, one_time_keyboard: true});
    return true;
  }
  if (d === 'Le') {
    if (conta) {
      const lista = (await espacosConta(ctx, dest)).filter(e => e.id !== st.lanc.grp).slice(0, 8);
      await ctx.gravarEstado(chat, dest, st);
      await ctx.show(chat, msgId, '🔁 Para qual controle de contas eu levo esta conta?', {inline_keyboard: [...lista.map(e => [btn(cut(e.name, 50), `Lg:${e.id}`)]), [btn('⬅️ Voltar à ficha', 'Lv')]]});
      return true;
    }
    const espacos = await espacosLancar(ctx, dest);
    const r = acharEspaco(st.lanc.txt ? cabecaDoPedido(st.lanc.txt) : st.lanc.gname, espacos);
    const lista = (r.varios || []).concat(espacos.filter(e => e.secName === st.lanc.secName)).filter((e, i, a) => e.id !== st.lanc.grp && a.findIndex(x => x.id === e.id) === i).slice(0, 8);
    await ctx.gravarEstado(chat, dest, st);
    await ctx.show(chat, msgId, `🔁 Para qual espaço eu levo esta ficha?\n<i>Se não estiver na lista, cancele e escreva o lançamento com o nome do espaço.</i>`, {inline_keyboard: [...lista.map(e => [btn(cut(e.name, 50), `Lg:${e.id}`)]), [btn('⬅️ Voltar à ficha', 'Lv')]]});
    return true;
  }
  const campos = await camposDe(ctx, st); if (!campos) return true;
  if (d.startsWith('Lf:')) {
    const i = Number(d.slice(3)), f = campos[i]; if (!f) return true;
    if (['opcoes', 'multi', 'urgencia', 'sim'].includes(f.tipo)) { await ctx.gravarEstado(chat, dest, st); await opcoes(ctx, chat, msgId, st, campos, i); return true; }
    st.lanc.aguarda = i; await ctx.gravarEstado(chat, dest, st);
    const atual = mostrar(f, conta ? verConta(st.lanc.valores)[f.chave] : st.lanc.valores[f.chave]);
    const dica = f.tipo === 'data' ? ' Ex.: 20/12/2026 ou amanhã.' : f.chave === 'mes' && conta ? ' Ex.: dezembro ou 12/2026.' : f.chave === 'valor' && conta ? ' Ex.: 15,15.' : f.chave === 'local' && conta ? ' Pode ser parte do nome ou o número do contrato.' : '';
    await ctx.send(chat, `${iconeCampo(f)} Escreva ${atual ? 'o novo valor de' : 'o valor de'} <b>${esc(f.rotulo)}</b>${atual ? ` (agora: <i>${esc(cut(atual, 80))}</i>)` : ''}.${dica}\nPara apagar, envie <b>-</b>.`, {force_reply: true, input_field_placeholder: cut(f.rotulo, 60)});
    return true;
  }
  if (d.startsWith('Lo:')) {
    const [, si, sj] = d.split(':'), i = Number(si), f = campos[i]; if (!f) return true;
    if (sj === '-') delete st.lanc.valores[f.chave];
    else {
      const ops = f.tipo === 'urgencia' ? ['verde', 'amarelo', 'vermelho'] : f.tipo === 'sim' ? ['Sim', 'Não'] : f.opcoes || [], o = ops[Number(sj)];
      if (o === undefined) return true;
      if (f.tipo === 'multi') { const cur = Array.isArray(st.lanc.valores[f.chave]) ? [...st.lanc.valores[f.chave] as string[]] : []; st.lanc.valores[f.chave] = cur.includes(o) ? cur.filter(x => x !== o) : [...cur, o]; }
      else st.lanc.valores[f.chave] = f.tipo === 'sim' ? o === 'Sim' : o;
    }
    if (conta && f.chave === 'tipo' && st.lanc.valores._local) { const dd = await dadosDe(ctx, dest, st), loc = dd.locais.find(l => l.id === st.lanc.valores._local); if (loc) st.lanc.avisos = completar(st.lanc.valores, loc, dd.hist); }
    if (f.tipo === 'multi') { await ctx.gravarEstado(chat, dest, st); await opcoes(ctx, chat, msgId, st, campos, i); return true; }
    await mostrarFicha(ctx, chat, dest, st, msgId); return true;
  }
  return true;
}

export {iniciar};
