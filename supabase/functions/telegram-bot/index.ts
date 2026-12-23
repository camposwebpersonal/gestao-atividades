// Bot do Telegram do Gestão de Atividades (Prefeitura de Sertânia).
// Recebe o webhook do Telegram: ativa os avisos (/start <código>) e atende pedidos de relatório
// em texto ou PDF, por botões (área → espaço → período → filtros → formato) ou por frase escrita
// ("saneamento novembro só pendentes pdf"). Só responde a quem já está cadastrado nos avisos.
// Acesso: com /vincular, o Telegram fica ligado ao login do site e o bot mostra o mesmo que o site mostra
// para essa pessoa (contas, frota, extintores…); sem isso, só os espaços de Demandas do alcance dos avisos.
// Lançamentos: "cadastre em saneamento na rua …" vira uma ficha com cada campo no lugar → Confirmar → salvo no site,
// com fotos e localização enviadas na conversa (lancar.ts + lancar-fluxo.ts). Só com o Telegram ligado ao login.
// Segredo: TELEGRAM_BOT_TOKEN (o mesmo dos avisos).
import {createClient} from 'npm:@supabase/supabase-js@2';
import {saudacaoNatal} from './natal.ts';
import {instalarSite, rodarNoSite} from './site-modo.ts';
import {jsPDF} from 'npm:jspdf@2.5.2';
import {periodo, ultimosMeses, lerDatas, filtrosLabel, lerFiltros, lerPeriodo, lerFormato, norm, hojeRecife, type Formato, type Filtro} from './periodo.ts';
import {acesso, contagens, montar, texto, nomeArquivo, frase, isSensivel, entender, escolhidos, ehModulo, SITE, MODULOS, EXTINTORES_ID, type Grupo, type Tipo, type Sel} from './relatorio.ts';
import {gerarPdf, lerLogo, type Logo} from './pdf.ts';
import {codigoDoSite, pdfDemandasDoSite, pdfContasDoSite, pdfPlanoDoSite, pdfAtividadeDoSite, pdfSegurosDoSite, pdfLeiteDoSite, pdfFichasDoSite, pdfCompletoDoSite, pdfVeiculoDoSite, pdfAcoesDoSite, pdfRoteiroDoSite, pdfBairrosDoSite} from './site.ts';
import {pedePlano, lerPedidoPlano, acharPlano, textoAnoSemPlano, filtrarPlano, rotuloFiltro, resumo, textoPlano, statusDeCod, STATUS, type PedidoPlano, type StatusPlano, type FormatoPlano} from './plano.ts';
import {listar, filtrar, remessa, enviar, textoEscolha, contagem, pedeAnexo, lerPedidoAnexo, MAX_POR_VEZ, type Tipo as TipoAnexo} from './anexos.ts';
import {ehPedidoDeLancamento} from './lancar.ts';
import {FL, interpretar, fichaPeloNome, ehContasDePredios, montarFichas, contasDosLocais} from './fichas.ts';
import {ehPerguntaDeValor, respostaDeValor} from './completo.ts';
import {perguntaDeTela, textoTela} from './telas.ts';
import {pedeVeiculo, lerPedidoVeiculo, ehGrupoVeiculo, saidasVeiculo, filtrosVeiculo, textoVeiculo, cbVeiculo, cbAgendaVeiculo, cbRoteiroVeiculo, lerCbVeiculo, textoAgendaVisitas, roteiroVeiculo, filtrosRoteiro, textoRoteiro, type PedidoVeiculo} from './veiculo.ts';
import {pedeAcoes, lerPedidoAcoes, ehGrupoAcoes, eventosAcoes, filtrosAcoes, textoAcoes, cbAcoes, lerCbAcoes, type PedidoAcoes} from './acoes.ts';
import {pedeBairrosMulher, lerPedidoBairrosTg, lancamentosDoPedido, filtrosBairros, textoBairros, cbBairros, lerCbBairros, type PedidoBairros} from './bairros.ts';
import {buscar, textoBusca, textoNaoAchei} from './busca.ts';
import {ehPedidoGrafico, montarGrafico, legendaGrafico, nomeArquivoGrafico, type Forma} from './grafico.ts';
import {gerarPdfGrafico} from './grafico-pdf.ts';
import {anexoRecebido, textoRecebido, botao as botaoLancar, type Ctx as CtxLancar} from './lancar-fluxo.ts';
import {ehPergunta, limparPergunta, perguntaGeral, pedeUsuarios, respostaCurta, textoNaoEntendi, textoUsuarios} from './pergunta.ts';
import {lerUso, nivel, pctDe, deveAvisar, textoAlerta, pedeEspaco, textoUso, TEXTO_SO_ADMIN, LIMITE_ARQUIVOS, LIMITE_BANCO, RICARDO_USER_ID} from './armazenamento.ts';

// Brasão da Prefeitura para o timbre dos PDFs: baixado do site uma vez e guardado enquanto a função estiver de pé.
let logoCache: Logo | null | undefined;
async function brasao(): Promise<Logo | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    const res = await fetch(`${SITE}img/logo_sertania.png`, {signal: AbortSignal.timeout(5000)});
    logoCache = res.ok ? lerLogo(new Uint8Array(await res.arrayBuffer())) : null;
  } catch (_) { logoCache = null; }
  if (!logoCache) logoCache = undefined; // tenta de novo no próximo PDF; este sai sem o brasão, com o resto do timbre
  return logoCache ?? null;
}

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
const MENU_KB = {keyboard: [[{text: '📊 Pedir relatório'}, {text: '📝 Novo lançamento'}], [{text: '❓ Ajuda'}]], resize_keyboard: true, is_persistent: true};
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
const ICONES: [RegExp, string][] = [[/agricult/, '🌾'], [/saude/, '🩺'], [/educa/, '📚'], [/infra/, '🏗️'], [/servicos/, '💡'], [/defesa/, '🛡️'], [/social|assist/, '🤝'], [/cultura|turismo/, '🎭'], [/ambiente/, '🌳'], [/financ/, '💰'], [/desenvolv/, '📈'], [/administ/, '🏛️'], [/gabinete/, '⭐'], [/transport/, '🚌'], [/comunica/, '📣'], [/seguran/, '🚔'], [/cedoca/, '🐐'], [/esporte/, '⚽']];
const icone = (nome: string) => (ICONES.find(([re]) => re.test(norm(nome))) || [null, '🏙️'])[1];

// ── estado da conversa ──
async function lerEstado(chat: string): Promise<Rec> { const {data} = await db.from('telegram_bot_state').select('data').eq('chat_id', chat).maybeSingle(); return data?.data || {}; }
async function gravarEstado(chat: string, dest: Rec, data: Rec) { await db.from('telegram_bot_state').upsert({chat_id: chat, recipient_id: dest.id, data, updated_at: new Date().toISOString()}); }

async function destinatario(chat: string) {
  const {data} = await db.from('whatsapp_recipients').select('*').eq('telegram_chat_id', chat).maybeSingle();
  return data;
}

// ── acesso (lido uma vez por mensagem) ──
const cacheAcesso = new Map<string, {t: number; g: Grupo[]}>();
async function meus(dest: Rec): Promise<Grupo[]> {
  const k = `${dest.id}:${dest.user_id || ''}`, c = cacheAcesso.get(k);
  if (c && Date.now() - c.t < 20_000) return c.g;
  const g = await acesso(db, dest);
  cacheAcesso.set(k, {t: Date.now(), g});
  return g;
}
const lanc: CtxLancar = {db, tg, send, show, gravarEstado, meus, menu: MENU_KB, site: SITE, token: TG_TOKEN};
const iconeArea = (secId: string, nome: string) => ehModulo(secId) ? (MODULOS[secId.slice(4)]?.icone || '📁') : icone(nome);
const nomeArea = (nome: string) => nome.replace(/^SECRETARIA (MUNICIPAL )?(DE |DA |DO |DOS |DAS )?/i, '');
const tipoSel = (todos: Grupo[], sel: Sel): Tipo => escolhidos(todos, sel)[0]?.tipo || 'itens';

// ── passos ──
const primeiroNome = (n: string) => String(n || '').replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || 'olá';
const NO_SITE_LOGADO = '🔐 Aqui no site você já está no seu login: eu mostro exatamente o que você vê no site.';
const DICA_VINCULAR = '\n\n🔐 Para pedir também o que você vê no site (contas, frota, extintores e outros), envie /vincular.';

async function passoSecretaria(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const grupos = await meus(dest);
  const cont = await contagens(db, grupos);
  const porArea = new Map<string, {id: string; name: string; n: number}>();
  for (const g of grupos) { const s = porArea.get(g.secId) || {id: g.secId, name: g.secName, n: 0}; s.n += cont.get(g.id) || 0; porArea.set(g.secId, s); }
  const areas = [...porArea.values()].filter(s => s.n > 0).sort((a, b) => Number(ehModulo(a.id)) - Number(ehModulo(b.id)) || a.name.localeCompare(b.name, 'pt-BR'));
  if (!areas.length) return show(chat, msgId, '🌿 Ainda não há registros nas áreas que você acompanha.' + (dest.user_id ? '' : DICA_VINCULAR), {inline_keyboard: []});
  if (areas.length === 1) { st.sel = {sec: areas[0].id}; await gravarEstado(chat, dest, st); return passoGrupo(chat, msgId, dest, st); }
  const rows: Rec[][] = [];
  if (st.last?.label) rows.push([btn(`🔁 Repetir: ${cut(st.last.label, 40)}`, 'r')]);
  for (let i = 0; i < areas.length; i += 2) rows.push(areas.slice(i, i + 2).map(s => btn(`${iconeArea(s.id, s.name)} ${cut(nomeArea(s.name), 22)}`, `s:${s.id}`)));
  if (areas.filter(a => !ehModulo(a.id)).length > 1) rows.push([btn('🌐 Visão geral das demandas', 's:*')]);
  await show(chat, msgId, `📊 <b>Relatório</b>\nDe qual área, ${esc(primeiroNome(dest.nome))}?\n\n<i>Dica: você também pode escrever o pedido, por exemplo “saneamento novembro só pendentes pdf”.</i>${dest.user_id ? '' : DICA_VINCULAR}`, {inline_keyboard: rows});
}

async function passoGrupo(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const sel: Sel = st.sel || {};
  if (sel.sec === '*') { sel.grp = '*'; return passoPeriodo(chat, msgId, dest, st); }
  const todos = await meus(dest);
  const grupos = todos.filter(g => g.secId === sel.sec);
  if (grupos.some(g => g.id === EXTINTORES_ID)) { sel.grp = EXTINTORES_ID; sel.per = 'tudo'; st.sel = sel; await gravarEstado(chat, dest, st); return passoFormato(chat, msgId, dest, st); }
  const cont = await contagens(db, grupos);
  const lista = grupos.filter(g => cont.get(g.id)).sort((a, b) => (cont.get(b.id)! - cont.get(a.id)!));
  if (!lista.length) return passoSecretaria(chat, msgId, dest, st);
  if (lista.length === 1) { sel.grp = lista[0].id; st.sel = sel; await gravarEstado(chat, dest, st); return passoPeriodo(chat, msgId, dest, st); }
  const rows: Rec[][] = lista.slice(0, 24).map(g => [btn(`${cut(g.name, 44)} · ${cont.get(g.id)}`, `g:${g.id}`)]);
  rows.push([btn(ehModulo(sel.sec) ? '📚 Todos juntos' : '🏛️ Todos os espaços da secretaria', 'g:*')]);
  if (new Set(todos.map(g => g.secId)).size > 1) rows.push([btn('⬅️ Voltar', 'm')]);
  await show(chat, msgId, `${iconeArea(lista[0].secId, lista[0].secName)} <b>${esc(lista[0].secName)}</b>\nQual ${lista[0].tipo === 'contas' ? 'controle' : 'espaço'}?`, {inline_keyboard: rows});
}

async function rotulo(dest: Rec, sel: Sel) {
  const grupos = await meus(dest);
  if (sel.sec === '*') return '🌐 Todas as demandas';
  if (sel.grp === EXTINTORES_ID) return '🧯 Extintores';
  if (sel.grp && sel.grp !== '*') { const g = grupos.find(x => x.id === sel.grp); return g ? `📁 ${g.name}` : ''; }
  const g = grupos.find(x => x.secId === sel.sec); return g ? `${iconeArea(g.secId, g.secName)} ${ehModulo(g.secId) ? 'Tudo' : 'Todos os espaços'} · ${g.secName}` : '';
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

const SIT_BTN: Record<string, [string, string][]> = {
  itens: [['Todos', ''], ['⏳ Aguardando', 'pend'], ['⏰ Atrasados', 'late'], ['✅ Concluídos', 'done']],
  contas: [['Todas', ''], ['⏳ A pagar', 'pend'], ['⏰ Vencidas', 'late'], ['✅ Pagas', 'done']],
  extintores: [['Todos', ''], ['⚠️ Precisam de cuidado', 'pend'], ['⏰ Vencidos ou recarga', 'late'], ['✅ Em dia', 'done']],
  estoque: [],
};
const filtroTxt = (t: Tipo, f?: Filtro) => filtrosLabel(f, t === 'contas' ? {pend: 'Só as não pagas', done: 'Só as pagas', late: 'Só as vencidas'} : t === 'extintores' ? {pend: 'Só os que precisam de cuidado', done: 'Só os em dia', late: 'Só os vencidos ou para recarga'} : {});

async function passoFormato(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const sel: Sel = st.sel || {}, p = periodo(sel.per || '');
  const t = tipoSel(await meus(dest), sel), ft = filtroTxt(t, sel.f);
  const kb = {inline_keyboard: [[btn('📝 Texto aqui', 'f:t'), btn('📄 PDF', 'f:p')], [btn('📝 + 📄 Os dois', 'f:a')],
    [btn(ft ? '🔎 Mudar os filtros' : '🔎 Filtrar (situação, nome, palavra…)', 'fl')],
    [btn(t === 'extintores' ? '⬅️ Voltar' : '⬅️ Trocar o período', t === 'extintores' ? 'm' : 'bp')]]};
  await show(chat, msgId, `<b>${esc(await rotulo(dest, sel))}</b>\n🗓️ ${esc(t === 'extintores' ? 'Situação atual' : p?.label || '')}${ft ? `\n🔎 ${esc(ft)}` : ''}\nComo prefere receber?`, kb);
}

async function passoFiltro(chat: string, msgId: number | null, dest: Rec, st: Rec) {
  const sel: Sel = st.sel || {}, f: Filtro = sel.f || {};
  const t = tipoSel(await meus(dest), sel), rows: Rec[][] = [];
  const marca = (on: boolean, txt: string) => (on ? '✔️ ' : '') + txt;
  const sits = SIT_BTN[t] || [];
  if (sits.length) { rows.push(sits.slice(0, 2).map(([l, v]) => btn(marca((f.sit || '') === v, l), 'fs:' + v))); rows.push(sits.slice(2).map(([l, v]) => btn(marca((f.sit || '') === v, l), 'fs:' + v))); }
  if (t === 'contas') rows.push([['Luz', 'Luz'], ['Água', 'Água'], ['Seguro', 'Seguro'], ['Todos os tipos', '']].map(([l, v]) => btn(marca((f.tipo || '') === v, l), 'ft:' + v)));
  if (t === 'itens') rows.push([btn(f.resp ? `👤 ${cut(f.resp.toUpperCase(), 18)}` : '👤 Responsável', 'fr')]);
  rows.push([btn(f.busca ? `🔎 “${cut(f.busca, 18)}”` : t === 'itens' ? '🔎 Palavra ou bairro' : '🔎 Palavra', 'fb')]);
  if (t === 'itens' && sel.grp && sel.grp !== '*') rows.push([btn(f.campo && f.valor ? `📋 ${cut(f.campo, 14)}: “${cut(f.valor, 12)}”` : '📋 Campo do formulário', 'fk')]);
  const toggles: Rec[] = [];
  if (t === 'itens') toggles.push(btn(marca(f.subs !== false, 'Subitens'), 'fx:s'));
  toggles.push(btn(marca(!!f.obs, 'Observações'), 'fx:o'));
  if (t === 'estoque') toggles.push(btn(marca(!!f.req, 'Requisições'), 'fx:r'));
  rows.push(toggles);
  rows.push([btn(marca(!!f.aud, 'Quem criou e quem editou'), 'fx:a')]);
  rows.push([btn('🧹 Limpar', 'fc'), btn('✅ Pronto', 'fo')]);
  const ft = filtroTxt(t, f);
  await show(chat, msgId, `<b>${esc(await rotulo(dest, sel))}</b>\n🔎 <b>Filtros</b>${ft ? `\n${esc(ft)}` : '\nNenhum filtro: vem tudo.'}\n\nToque para ligar ou desligar. Depois, ✅ Pronto.`, {inline_keyboard: rows.filter(r => r.length)});
}

async function gerar(chat: string, msgId: number | null, dest: Rec, st: Rec, fmt: Formato) {
  const sel: Sel = st.sel || {}, p = periodo(sel.per || '');
  if (!p) return passoPeriodo(chat, msgId, dest, st);
  const grupos: Grupo[] = escolhidos(await meus(dest), sel);
  if (!grupos.length) return send(chat, 'Essa área não está entre as que você pode ver. Toque em 📊 Pedir relatório para escolher outra.', MENU_KB);
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já pediu muitos relatórios nesta hora. Tente de novo daqui a pouco.');
  if (msgId) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: msgId, reply_markup: {inline_keyboard: []}});
  await tg('sendChatAction', {chat_id: chat, action: fmt === 't' ? 'typing' : 'upload_document'});
  const r = await montar(db, grupos, p, Date.now(), sel.f || {});
  const label = `${r.umGrupo ? r.titulo : r.titulo.replace(/^Todos os espaços · /, '')} · ${r.semPeriodo ? 'agora' : p.curto}${r.filtros ? ' · ' + r.filtros : ''}`;
  st.last = {sel: {...sel, fmt: undefined}, label}; await gravarEstado(chat, dest, st);
  // Anexos (fotos e PDFs) dos lançamentos deste relatório: o botão só aparece quando existe algum.
  const anx = r.total && !r.seg && !r.leite && !r.fichas && !r.completo && (r.tipo === 'itens' || r.tipo === 'contas') ? await listar(db, r).catch(() => null) : null;
  const linhaAnexos = anx && anx.imgs + anx.pdfs ? [[btn(`📎 Ver anexos · ${contagem(anx.imgs, anx.pdfs, false)}`, 'ax')]] : [];
  const depois = (pdf: boolean) => ({inline_keyboard: [...linhaAnexos, [...(pdf ? [btn('📄 Receber em PDF', 'x:p')] : []), ...(r.semPeriodo ? [] : [btn('🗓️ Outro período', 'bp')])], [btn('🔎 Outro filtro', 'fl'), btn('📊 Novo relatório', 'm')]]});
  const titulo = cut(`${r.titulo}${r.filtros ? ' · ' + r.filtros : ''}`, 200);
  let detalhe = '';
  try {
    if (fmt === 't' || fmt === 'a' || !r.total) await send(chat, texto(r, dest.nome), depois(fmt === 't' && r.total > 0));
    if ((fmt === 'p' || fmt === 'a') && r.total) {
      const logo = await brasao();
      // Melhor dos dois mundos (Ricardo, 13/12/2026): visual compacto do bot com a identidade do site.
      // Atendimentos: o "Relatório de demandas" do site. Contas: o PDF da aba Procurar contas do site (mesmo desenho compacto, desde 13/12/2026).
      // Demais áreas, ou se o código do site falhar: pdf.ts, com o mesmo timbre.
      let pdf: Uint8Array | null = null, arquivo = nomeArquivo(r), modelo = 'bot';
      if (r.seg) {
        // Seguros: o mesmo PDF da vigência que o Pepe entrega no site (js/seguros-pdf.js).
        try { const mod = await codigoDoSite(SITE); const doSite = mod ? await pdfSegurosDoSite(mod, jsPDF, logo, r) : null; if (doSite?.bytes?.length) { pdf = doSite.bytes; modelo = 'site'; if (doSite.nome) arquivo = doSite.nome; } }
        catch (e) { console.warn('PDF de seguros do site falhou; vai o do bot:', String((e as Error).message || e)); }
      } else if (r.completo) {
        // Relatório completo de contas: o mesmo PDF da aba 📊 Relatório completo do site (js/contas-completo.js).
        try { const mod = await codigoDoSite(SITE); const doSite = mod ? await pdfCompletoDoSite(mod, jsPDF, logo, r) : null; if (doSite?.bytes?.length) { pdf = doSite.bytes; modelo = 'site'; if (doSite.nome) arquivo = doSite.nome; } }
        catch (e) { console.warn('PDF do relatório completo do site falhou; vai o do bot:', String((e as Error).message || e)); }
      } else if (r.fichas) {
        // Fichas dos locais: o mesmo PDF da aba do site (js/fichas-locais.js).
        try { const mod = await codigoDoSite(SITE); const doSite = mod ? await pdfFichasDoSite(mod, jsPDF, logo, r) : null; if (doSite?.bytes?.length) { pdf = doSite.bytes; modelo = 'site'; if (doSite.nome) arquivo = doSite.nome; } }
        catch (e) { console.warn('PDF das fichas do site falhou; vai o do bot:', String((e as Error).message || e)); }
      } else if (r.leite) {
        // Leite: o PDF da própria tela do Recebimento de Leite (js/controle-leite.js).
        try { const mod = await codigoDoSite(SITE); const doSite = mod ? await pdfLeiteDoSite(mod, jsPDF, logo, r) : null; if (doSite?.bytes?.length) { pdf = doSite.bytes; modelo = 'site'; if (doSite.nome) arquivo = doSite.nome; } }
        catch (e) { console.warn('PDF do leite do site falhou; vai o do bot:', String((e as Error).message || e)); }
      } else if (r.tipo === 'itens' || (r.tipo === 'contas' && !r.cortados)) {
        try {
          const mod = await codigoDoSite(SITE);
          // Um evento só (ex.: "relatório da Expocose 52"): o Relatório institucional de atividade do site (Ricardo, 13/12/2026).
          const doSite = !mod ? null : r.tipo === 'contas' ? await pdfContasDoSite(db, mod, jsPDF, logo, r, grupos, hojeRecife())
            : (await pdfAtividadeDoSite(db, mod, jsPDF, logo, r, grupos, SITE).catch(e => { console.warn('Relatório institucional falhou:', String(e?.message || e)); return null; }))
              || await pdfDemandasDoSite(db, mod, jsPDF, logo, r, grupos, sel.f || {});
          if (doSite?.bytes?.length) { pdf = doSite.bytes; modelo = 'site'; if (doSite.nome) arquivo = doSite.nome; }
        } catch (e) { console.warn('PDF do site falhou; vai o do bot:', String((e as Error).message || e)); }
      }
      if (!pdf) pdf = gerarPdf(jsPDF, r, String(dest.nome || '').replace(/\s*\(teste\)/i, ''), logo);
      const form = new FormData();
      form.append('chat_id', chat);
      form.append('caption', `📄 <b>${esc(cut(r.titulo, 80))}</b>\n🗓️ ${esc(r.periodo.label)}${r.filtros ? `\n🔎 ${esc(cut(r.filtros, 120))}` : ''}\n${esc(cut(frase(r), 600))}`);
      form.append('parse_mode', 'HTML');
      form.append('reply_markup', JSON.stringify(depois(false)));
      form.append('document', new Blob([pdf], {type: 'application/pdf'}), arquivo);
      const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendDocument`, {method: 'POST', body: form});
      const out = await res.json().catch(() => ({}));
      if (!out?.ok) throw new Error('Telegram recusou o PDF: ' + String(out?.description || res.status).slice(0, 160));
      // Botão "Abrir PDF" embaixo do arquivo (Ricardo, 13/12/2026): ajuda quem não sabe onde tocar para abrir.
      const fileId = out.result?.document?.file_id, sentId = out.result?.message_id;
      if (fileId && sentId) {
        const link = await linkPdf(String(fileId), arquivo).catch(() => null);
        if (link) { const kb = depois(false); (kb.inline_keyboard as Rec[][]).unshift([{text: '📄 Abrir PDF', url: link}]); await tg('editMessageReplyMarkup', {chat_id: chat, message_id: sentId, reply_markup: kb}); }
      }
      detalhe = `PDF ${Math.round(pdf.length / 1024)} KB · modelo do ${modelo}`;
    }
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: r.periodo.label, formato: fmt, linhas: r.total, status: 'enviado', detalhe: detalhe || null});
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 220);
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: r.periodo.label, formato: fmt, linhas: r.total, status: 'erro', detalhe: msg});
    await send(chat, '😕 Não consegui montar o PDF agora. O relatório em texto continua disponível: toque abaixo.', {inline_keyboard: [[btn('📝 Receber em texto', 'f:t')]]});
  }
}

// ── anexos dos lançamentos (fotos e PDFs) ──
const SUPA_HOST = new URL(Deno.env.get('SUPABASE_URL') || 'https://x.supabase.co').hostname;
/** Monta de novo o relatório escolhido, sempre com o acesso atual da pessoa (nada sai além do que ela pode ver). */
async function refazer(dest: Rec, sel: Sel) {
  const p = periodo(sel.per || '');
  if (!p) return null;
  const grupos = escolhidos(await meus(dest), sel);
  if (!grupos.length) return null;
  return montar(db, grupos, p, Date.now(), sel.f || {});
}
async function anexos(chat: string, msgId: number | null, dest: Rec, st: Rec, tipo: TipoAnexo | null, inicio = 0, sel?: Sel) {
  sel ||= st.last?.sel;
  if (!sel) return send(chat, '📎 Para ver anexos, primeiro peça um relatório.\nDepois é só tocar em <b>📎 Ver anexos</b> embaixo dele. 🙂', {inline_keyboard: [[btn('📊 Pedir relatório', 'm')]]});
  await tg('sendChatAction', {chat_id: chat, action: 'upload_photo'});
  const r = await refazer(dest, sel);
  if (!r) return send(chat, 'Essa área não está entre as que você pode ver. Toque em 📊 Pedir relatório para escolher outra.', MENU_KB);
  const lista = await listar(db, r).catch(() => null);
  if (!lista) return send(chat, '😕 Não consegui buscar os anexos agora. Tente de novo em instantes.', {inline_keyboard: [[btn('🔁 Tentar de novo', 'ax')]]});
  if (!tipo) {
    if (!lista.pacotes.length || (lista.imgs && lista.pdfs)) {
      const kb = lista.pacotes.length ? [[btn(`🖼️ Só as imagens (${lista.imgs})`, 'ax:i'), btn(`📄 Só os PDFs (${lista.pdfs})`, 'ax:p')], [btn(`📎 Tudo (${lista.imgs + lista.pdfs})`, 'ax:a')], [btn('📊 Novo relatório', 'm')]] : [[btn('📊 Novo relatório', 'm')]];
      return send(chat, textoEscolha(r, lista), {inline_keyboard: kb});
    }
    tipo = 'a'; // só existe um tipo: manda direto
  }
  if (msgId && !inicio) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: msgId, reply_markup: {inline_keyboard: []}}).catch(() => {});
  const ps = filtrar(lista, tipo);
  const nome = tipo === 'i' ? 'imagem' : tipo === 'p' ? 'PDF' : 'anexo';
  if (!ps.length) {
    const outro = tipo === 'i' && lista.pdfs ? [[btn(`📄 Ver os PDFs (${lista.pdfs})`, 'ax:p')]] : tipo === 'p' && lista.imgs ? [[btn(`🖼️ Ver as imagens (${lista.imgs})`, 'ax:i')]] : [];
    return send(chat, `${textoEscolha(r, {...lista, pacotes: []}).split('\n\n')[0]}\n\n🌿 Nenhum ${nome} encontrado nos lançamentos deste relatório.`, {inline_keyboard: [...outro, [btn('📊 Novo relatório', 'm')]]});
  }
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já fez muitos pedidos nesta hora. Tente de novo daqui a pouco.');
  const total = ps.reduce((a, p) => a + p.anexos.length, 0), lote = remessa(ps, inicio);
  const lanc = new Set(ps.flatMap(p => p.linhas.map(l => l.id))).size;
  if (!inicio) await send(chat, `📬 <b>${esc(cut(r.titulo, 70))}</b>\nEnviando ${total === 1 ? `1 ${nome}` : `${total} ${nome === 'PDF' ? 'PDFs' : nome === 'imagem' ? 'imagens' : 'anexos'}`} de ${lanc === 1 ? '1 lançamento' : `${lanc} lançamentos`}, cada um com o nome em cima. ⏳`);
  const res = await enviar(TG_TOKEN, db, chat, r, lote.pacotes, inicio + 1, SUPA_HOST, async (out, arq) => {
    const fileId = out.result?.document?.file_id, sentId = out.result?.message_id;
    const link = fileId && sentId ? await linkPdf(String(fileId), arq) : null;
    if (link) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: sentId, reply_markup: {inline_keyboard: [[{text: '📄 Abrir PDF', url: link}]]}});
  });
  await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: cut(`Anexos · ${r.titulo}`, 200), periodo: r.periodo.label, formato: 'x', linhas: res.ok, status: res.ok ? 'enviado' : 'erro', detalhe: `${res.ok} enviados, ${res.falha} com falha`});
  const enviados = ps.slice(0, lote.proximo ?? ps.length).reduce((a, p) => a + Math.min(p.anexos.length, MAX_POR_VEZ), 0);
  const falta = total - enviados, kb: Rec[][] = [];
  if (lote.proximo !== null && falta > 0) kb.push([btn(`➡️ Enviar os próximos (${falta})`, `ax:${tipo}:${lote.proximo}`)]);
  kb.push([btn('📊 Novo relatório', 'm')]);
  const aviso = res.falha ? `\n⚠️ ${res.falha === 1 ? '1 arquivo não abriu' : `${res.falha} arquivos não abriram`} e ficou de fora. Ele continua no site.` : '';
  const fim = falta > 0 ? `👍 Enviei ${enviados} de ${total}. Quando quiser, toque abaixo para receber o restante.` : `✅ <b>Pronto!</b> Chegou tudo.\nToque numa foto para ampliar, ou num PDF para abrir.`;
  return send(chat, fim + aviso, {inline_keyboard: kb});
}
/** "manda as fotos", "anexos de saneamento novembro", "comprovantes das contas de água vencidas". */
async function pedidoAnexos(chat: string, dest: Rec, st: Rec, txt: string) {
  const {tipo, resto} = lerPedidoAnexo(txt);
  if (resto.split(' ').filter(w => w.length >= 3).length) {
    const e = entender(resto, await meus(dest), !!st.last?.sel);
    if (e.acao === 'pronto') {
      const sel: Sel = {...e.sel, fmt: undefined};
      if (!sel.per) sel.per = 'tudo';
      const r = await refazer(dest, sel);
      if (r) { st.last = {sel, label: r.titulo}; await gravarEstado(chat, dest, st); }
      return anexos(chat, null, dest, st, tipo === 'a' ? null : tipo, 0, sel);
    }
    if (e.acao === 'continuar' && st.last?.sel) {
      const sel: Sel = {...st.last.sel, ...(e.per ? {per: e.per} : {}), ...(e.f ? {f: e.f} : {})};
      return anexos(chat, null, dest, st, tipo === 'a' ? null : tipo, 0, sel);
    }
  }
  return anexos(chat, null, dest, st, tipo === 'a' ? null : tipo);
}

const AJUDA = `❓ <b>PEPE · Como pedir</b>
Eu sou o PEPE. Tudo o que o seu login vê no site eu também mando aqui: relatórios, o plano anual, fotos, faturas e PDFs.

📊 <b>Relatórios</b>

1. Toque em <b>📊 Pedir relatório</b>.
2. Escolha a área, o espaço e o período.
3. Se quiser, toque em <b>🔎 Filtrar</b>: situação, responsável, palavra ou bairro, campo do formulário, subitens, observações e quem criou e editou.
4. Escolha receber em <b>texto</b>, em <b>PDF</b> ou os dois.

Ou escreva o pedido do seu jeito, por exemplo:
• <i>saneamento novembro só pendentes pdf</i>
• <i>água de pipa últimos 7 dias responsável João</i>
• <i>postes este mês bairro Centro</i>
• <i>contas de luz vencidas</i>
• <i>extintores</i>
• <i>saneamento novembro completo</i> (com subitens, observações e quem criou e editou)
• <i>frota este ano quem criou</i>

📊 <b>Gráficos e tabelas</b>: peça do seu jeito e eu mando um PDF com o timbre da Prefeitura, por exemplo:
• <i>gráfico de barras dos lançamentos de cada secretaria</i>
• <i>pizza das demandas atendidas e pendentes da saúde</i>
• <i>tabela dos extintores de cada lugar, em dia, vencidos e que merecem atenção</i>
• <i>colunas mês a mês do saneamento este ano</i> ou <i>barras por bairro dos postes</i>

💬 <b>Perguntas</b>: pergunte do seu jeito, por exemplo <i>quantos pendentes no saneamento?</i>, <i>o que está atrasado?</i> ou <i>quanto deu a conta de luz em novembro?</i> Eu respondo só sobre o que o seu login vê no site.

💾 <b>Espaço do site</b> (só administrador): pergunte <i>quanto espaço o site está usando?</i>

📎 <b>Fotos, faturas e PDFs</b>: depois de um relatório, toque em <b>📎 Ver anexos</b> ou escreva, por exemplo, <i>manda as fotos</i>, <i>faturas das contas de água de novembro</i> ou <i>me dê as faturas desses lançamentos</i>. Eu mando na hora o que estiver anexado e digo quais lançamentos não têm arquivo.

🎯 <b>Plano anual</b>: escreva <i>plano anual</i>, <i>plano da mulher executados</i>, <i>plano de março</i>, <i>plano atrasados</i> ou <i>plano em pdf</i>. Quem vê tudo no site também pode pedir <i>pdf completo do plano</i>.

🚐 <b>Veículo da Secretaria da Mulher</b> (diário de bordo): escreva <i>visitas domiciliares do veículo da mulher</i>, <i>viagens da secmulher de dezembro</i>, <i>cedências do carro da mulher</i>, <i>quais mulheres têm visita vencida</i> ou <i>diário de bordo em pdf</i>. Só para quem tem acesso à Secretaria da Mulher.

🔐 <b>/vincular</b> liga este Telegram ao seu login do site: aí você pede tudo o que vê no site, e só isso.
<b>/desvincular</b> desfaz a ligação.

📝 <b>Lançar pelo Telegram</b>: toque em <b>📝 Novo lançamento</b> ou escreva, por exemplo, <i>cadastre em saneamento na rua das Flores 45, solicitado por Ana</i>. Eu mostro a ficha para você conferir antes de salvar.`;

const EXEMPLO: Record<string, string> = {contas: 'contas de água de Henrique Dias a pagar pdf', frota: 'frota este mês pdf', extintores: 'extintores vencidos', estoque: 'estoque este mês'};

/** Área que o login da pessoa não vê: explica com carinho e, sem login ligado, oferece ligar. */
function semAcesso(chat: string, dest: Rec, modulo: string) {
  const nome = MODULOS[modulo]?.label || modulo, ex = EXEMPLO[modulo] || 'contas de água a pagar pdf';
  if (dest.user_id) return send(chat, `🔒 O seu login do site não tem acesso a <b>${esc(nome)}</b>, por isso o bot também não mostra esses relatórios. Quem administra o site pode liberar esse acesso no seu usuário.`, MENU_KB);
  return send(chat, `🔐 <b>${esc(nome)}</b> só aparece aqui quando este Telegram está ligado ao seu login do site, para o bot mostrar exatamente o que você pode ver lá.\n\nToque no botão abaixo e confirme no site. Depois é só pedir de novo, por exemplo: <i>${esc(ex)}</i>.`, {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
}

// ── Plano anual (Ricardo, 13/12/2026) ──
// Cada login vê o plano das secretarias que vê no site; o PDF original do plano só vai para quem vê tudo (admin ou "Vê tudo").
// Pedidos: "plano anual", "plano da mulher executados", "plano de março", "plano atrasados", "plano em pdf", "pdf completo do plano".
const hojePlano = () => { const [a, m] = hojeRecife().split('-').map(Number); return {ano: a, mes: m}; };
async function enviarPdf(chat: string, bytes: Uint8Array, arquivo: string, caption: string, kb: Rec) {
  const form = new FormData();
  form.append('chat_id', chat);
  form.append('caption', caption);
  form.append('parse_mode', 'HTML');
  form.append('reply_markup', JSON.stringify(kb));
  form.append('document', new Blob([bytes], {type: 'application/pdf'}), arquivo);
  const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendDocument`, {method: 'POST', body: form});
  const out = await res.json().catch(() => ({}));
  if (!out?.ok) throw new Error('Telegram recusou o PDF: ' + String(out?.description || res.status).slice(0, 160));
  const fileId = out.result?.document?.file_id, sentId = out.result?.message_id;
  if (fileId && sentId) {
    const link = await linkPdf(String(fileId), arquivo).catch(() => null);
    if (link) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: sentId, reply_markup: {inline_keyboard: [[{text: '📄 Abrir PDF', url: link}], ...(kb.inline_keyboard || [])]}});
  }
}
const b64bytes = (b64: string) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const cbPlano = (id: string, st: StatusPlano | null, fmt: FormatoPlano, mes: number | null) => `pa:${id}:${st ? STATUS[st].cod : '*'}:${fmt}:${mes || 0}`;

// 📍 Cuidado por bairro da Secretaria da Mulher (Ricardo, 23/12/2026): todos os lançamentos da Mulher separados por bairro
// ou distrito. Só sai para o login ligado que tem os espaços da Mulher no site (o mesmo acesso do site); o PDF é o do site.
async function bairrosMulher(chat: string, msgId: number | null, dest: Rec, pedido: PedidoBairros) {
  if (!dest.user_id) return send(chat, '🔐 O cuidado por bairro da Secretaria da Mulher aparece aqui quando este Telegram está ligado ao seu login do site e esse login tem acesso à Secretaria da Mulher.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
  const daMulher = (await meus(dest)).filter(g => g.mulher);
  const {data: ativs} = daMulher.length ? await db.from('atividades').select('id,name,extra_fields,demanda_secretaria_id').in('id', daMulher.map(g => g.id)) : {data: []};
  const conta = new Map<string, number>(); (ativs || []).forEach(a => conta.set(String(a.demanda_secretaria_id), (conta.get(String(a.demanda_secretaria_id)) || 0) + 1));
  const sec = [...conta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const grupos = (ativs || []).filter(a => String(a.demanda_secretaria_id) === sec);
  if (!grupos.length) return send(chat, '🔒 O cuidado por bairro fica na Secretaria da Mulher, e o seu login não tem acesso a esses espaços no site. Peça acesso a quem administra o sistema.', MENU_KB);
  const ids = grupos.map(g => g.id);
  const [{data: items}, {data: subitems}] = await Promise.all([
    db.from('items').select('id,atividade_id,description,extra_fields,start_date,created_at').in('atividade_id', ids).limit(10000),
    db.from('subitems').select('id,atividade_id,item_id,parent_id,description,extra_fields,start_date,created_at').in('atividade_id', ids).limit(20000),
  ]);
  const {lista} = lancamentosDoPedido({grupos, items: items || [], subitems: subitems || []}, sec, pedido);
  const titulo = cut(`Mulher por bairro · ${filtrosBairros(pedido).join(' · ')}`, 200);
  const log = (fmt: string, linhas: number, status: string, detalhe: string | null) => db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: pedido.per, formato: fmt, linhas, status, detalhe});
  const kb = {inline_keyboard: [
    [btn('📄 PDF', cbBairros(pedido.bairro, true, pedido.per)), btn('🗺️ Todos os bairros', cbBairros('', false, pedido.per))],
    [btn('📅 Este mês', cbBairros(pedido.bairro, false, 'mes')), btn('📅 Este ano', cbBairros(pedido.bairro, false, 'ano')), btn('📅 Todas', cbBairros(pedido.bairro, false, 'tudo'))],
  ]};
  if (!pedido.pdf) { await show(chat, msgId, textoBairros(lista, pedido), kb); await log('t', lista.length, 'enviado', null); return; }
  try {
    await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
    const mod = await codigoDoSite(SITE);
    const pdf = mod ? await pdfBairrosDoSite(mod, jsPDF, await brasao(), lista, {filtros: filtrosBairros(pedido), detalhe: !!pedido.bairro || lista.length <= 80, nome: pedido.bairro ? 'MULHER-BAIRRO-' + pedido.bairro : 'MULHER-CUIDADO-POR-BAIRRO'}) : null;
    if (!pdf) { await send(chat, '⚠️ Não consegui montar o PDF agora. Vai em texto, e você pode pedir o PDF de novo daqui a pouco.\n\n' + textoBairros(lista, pedido), kb); await log('p', lista.length, 'erro', 'PDF do site indisponível'); return; }
    await enviarPdf(chat, pdf.bytes, pdf.nome || 'MULHER-POR-BAIRRO.pdf', `📍 <b>Secretaria da Mulher · cuidado por bairro</b>\n🔎 ${esc(filtrosBairros(pedido).join(' · '))}\n${lista.length} lançamento(s)`, kb);
    await log('p', lista.length, 'enviado', null);
  } catch (e) {
    await send(chat, '⚠️ Não consegui mandar o PDF agora: ' + esc(String((e as Error)?.message || e).slice(0, 160)), kb);
    await log('p', lista.length, 'erro', String((e as Error)?.message || e).slice(0, 300));
  }
}

// 🚐 Diário de bordo do veículo da Secretaria da Mulher (Ricardo, 23/12/2026): visitas domiciliares, viagens e cedência,
// com km rodados. Só sai para o login ligado que tem o grupo no site (o mesmo acesso do site); o PDF é o do site.
async function veiculoMulher(chat: string, msgId: number | null, dest: Rec, pedido: PedidoVeiculo) {
  if (!dest.user_id) return send(chat, '🔐 O diário de bordo do veículo da Secretaria da Mulher aparece aqui quando este Telegram está ligado ao seu login do site e esse login tem acesso à Secretaria da Mulher.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
  const meusG = await meus(dest), daMulher = meusG.filter(g => g.mulher);
  const {data: ativs} = daMulher.length ? await db.from('atividades').select('id,name,extra_fields').in('id', daMulher.map(g => g.id)) : {data: []};
  const grupo = (ativs || []).find(ehGrupoVeiculo);
  if (!grupo) return send(chat, '🔒 O diário de bordo do veículo fica na Secretaria da Mulher, e o seu login não tem acesso a esse espaço no site. Peça acesso a quem administra o sistema.', MENU_KB);
  const [{data: itens}, {data: subs}] = await Promise.all([
    db.from('items').select('id,description,extra_fields').eq('atividade_id', grupo.id).limit(50),
    db.from('subitems').select('*').eq('atividade_id', grupo.id).limit(5000),
  ]);
  const regs = saidasVeiculo(itens || [], subs || [], pedido);
  if (pedido.roteiro) return roteiroDaSemana(chat, dest, daMulher, regs);
  if (pedido.agenda) {
    // quem já teve o acompanhamento encerrado na ficha (MULHERES CADASTRADAS) sai da agenda
    const {data: cads} = await db.from('atividades').select('id,extra_fields').in('id', daMulher.map(g => g.id));
    const cad = (cads || []).find(g => { try { const e = typeof g.extra_fields === 'string' ? JSON.parse(g.extra_fields) : g.extra_fields; return Number(e?.mulher_cadastro) === 1; } catch (_) { return false; } });
    const {data: fichas} = cad ? await db.from('items').select('id,extra_fields').eq('atividade_id', cad.id).limit(5000) : {data: []};
    const enc = new Set((fichas || []).filter(f => { try { const e = typeof f.extra_fields === 'string' ? JSON.parse(f.extra_fields) : f.extra_fields; return e?.['Situação do acompanhamento'] === 'Encerrado'; } catch (_) { return false; } }).map(f => String(f.id)));
    await show(chat, msgId, textoAgendaVisitas(regs, hojeRecife(), enc), {inline_keyboard: [[btn('🗺️ Roteiro da semana', cbRoteiroVeiculo)], [btn('🏠 Visitas registradas', cbVeiculo('visita', false, 'tudo')), btn('🚐 Diário de bordo', cbVeiculo(null, false, 'tudo'))]]});
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: 'Próximas visitas domiciliares', periodo: 'tudo', formato: 't', linhas: regs.length, status: 'enviado', detalhe: null});
    return;
  }
  const titulo = cut(`Veículo da Mulher · ${filtrosVeiculo(pedido).join(' · ')}`, 200);
  const log = (fmt: string, linhas: number, status: string, detalhe: string | null) => db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: pedido.per, formato: fmt, linhas, status, detalhe});
  const kb = {inline_keyboard: [
    [btn('📄 PDF', cbVeiculo(pedido.tipo, true, pedido.per)), btn('🧭 Tudo', cbVeiculo(null, false, pedido.per))],
    [btn('🏠 Visitas', cbVeiculo('visita', false, pedido.per)), btn('🛣️ Viagens', cbVeiculo('viagem', false, pedido.per)), btn('🤝 Cedência', cbVeiculo('cedencia', false, pedido.per))],
    [btn('⏰ Próximas visitas', cbAgendaVeiculo), btn('🗺️ Roteiro da semana', cbRoteiroVeiculo)],
    [btn('📅 Este mês', cbVeiculo(pedido.tipo, false, 'mes')), btn('📅 Mês passado', cbVeiculo(pedido.tipo, false, 'mesp')), btn('📅 Todas', cbVeiculo(pedido.tipo, false, 'tudo'))],
  ]};
  if (!pedido.pdf) { await show(chat, msgId, textoVeiculo(regs, pedido), kb); await log('t', regs.length, 'enviado', null); return; }
  try {
    await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
    // placa do carro (grupo da Frota "VEÍCULO DA MULHER"), quando o login também vê esse espaço
    const frota = meusG.find(g => /veiculo da mulher/.test(norm(g.name)) && g.id !== grupo.id);
    const {data: doc} = frota ? await db.from('items').select('extra_fields').eq('atividade_id', frota.id).limit(5) : {data: []};
    const ef = (doc || []).map(d => { try { return (typeof d.extra_fields === 'string' ? JSON.parse(d.extra_fields || '{}') : d.extra_fields) || {}; } catch (_) { return {}; } }).find(e => e.PLACA);
    const veiculo = ef ? [String(ef.PLACA).toUpperCase(), String(ef.MODELO || '').replace(/^[^/]*\//, ''), String(ef.COR || '').toLowerCase()].filter(Boolean).join(' · ') : '';
    const mod = await codigoDoSite(SITE);
    const pdf = mod ? await pdfVeiculoDoSite(mod, jsPDF, await brasao(), regs, {filtros: filtrosVeiculo(pedido), veiculo, nome: 'VEICULO-MULHER-DIARIO-DE-BORDO'}) : null;
    if (!pdf) { await send(chat, '⚠️ Não consegui montar o PDF agora. Vai em texto, e você pode pedir o PDF de novo daqui a pouco.\n\n' + textoVeiculo(regs, pedido), kb); await log('p', regs.length, 'erro', 'PDF do site indisponível'); return; }
    await enviarPdf(chat, pdf.bytes, pdf.nome || 'VEICULO-MULHER.pdf', `🚐 <b>Veículo da Secretaria da Mulher · diário de bordo</b>\n🔎 ${esc(filtrosVeiculo(pedido).join(' · '))}\n${regs.length} saída(s)`, kb);
    await log('p', regs.length, 'enviado', null);
  } catch (e) {
    await send(chat, '⚠️ Não consegui mandar o PDF agora: ' + esc(String((e as Error)?.message || e).slice(0, 160)), kb);
    await log('p', regs.length, 'erro', String((e as Error)?.message || e).slice(0, 300));
  }
}

// 🗺️ Roteiro de visitas da semana (Ricardo, 23/12/2026): PDF com duas listas de até 10 mulheres (zona urbana e zona rural),
// por bairro ou distrito, com nome, endereço, contato, nº do processo da medida protetiva e a data da visita marcada.
// Na hora ("roteiro de visitas da semana") e toda segunda pela manhã (?roteiro=1, cron roteiro-visitas-mulher), só para
// quem tem acesso à Secretaria da Mulher no site e está no painel Avisos do Telegram com o roteiro ligado.
const efJ = (e: unknown): Rec => { if (!e) return {}; if (typeof e === 'string') { try { return JSON.parse(e) || {}; } catch (_) { return {}; } } return e as Rec; };
async function fichasDaMulher(daMulher: Grupo[]) {
  const {data: cads} = daMulher.length ? await db.from('atividades').select('id,extra_fields').in('id', daMulher.map(g => g.id)) : {data: []};
  const cad = (cads || []).find(g => Number(efJ(g.extra_fields)?.mulher_cadastro) === 1);
  if (!cad) return null;
  const {data: fichas} = await db.from('items').select('id,description,extra_fields').eq('atividade_id', cad.id).limit(5000);
  return fichas || [];
}
async function roteiroDaSemana(chat: string, dest: Rec, daMulher: Grupo[], visitas: Rec[], automatico = false) {
  const fichas = await fichasDaMulher(daMulher);
  if (!fichas) { if (!automatico) await send(chat, '🔒 O roteiro usa as fichas das mulheres (MULHERES CADASTRADAS), e o seu login não vê esse espaço no site. Peça acesso a quem administra o sistema.', MENU_KB); return false; }
  const rt = roteiroVeiculo(visitas, fichas, hojeRecife());
  const titulo = cut(`Roteiro de visitas da semana · ${filtrosRoteiro(rt)[0]}`, 200);
  const log = (fmt: string, status: string, detalhe: string | null) => db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: (automatico ? '⏰ ' : '') + titulo, periodo: 'semana', formato: fmt, linhas: rt.total, status, detalhe});
  const kb = {inline_keyboard: [[btn('⏰ Próximas visitas', cbAgendaVeiculo), btn('🏠 Visitas', cbVeiculo('visita', false, 'tudo'))]]};
  try {
    if (!automatico) await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
    const mod = await codigoDoSite(SITE);
    const pdf = mod ? await pdfRoteiroDoSite(mod, jsPDF, await brasao(), rt, {filtros: filtrosRoteiro(rt), nome: 'ROTEIRO-DE-VISITAS-SECRETARIA-DA-MULHER'}) : null;
    if (!pdf) { await send(chat, '⚠️ Não consegui montar o PDF do roteiro agora. Vai a lista em texto.\n\n' + textoRoteiro(rt), kb); await log('t', 'erro', 'PDF do site indisponível'); return true; }
    const cap = (automatico ? '☀️ Bom dia! Segue o roteiro desta semana.\n' : '') + textoRoteiro(rt, true) + '\n🔒 Documento sigiloso: não repasse.';
    await enviarPdf(chat, pdf.bytes, pdf.nome || 'ROTEIRO-DE-VISITAS.pdf', cut(cap, 1000), kb);
    await log('p', 'enviado', null);
    return true;
  } catch (e) {
    await log('p', 'erro', String((e as Error)?.message || e).slice(0, 300));
    if (!automatico) await send(chat, '⚠️ Não consegui mandar o roteiro agora: ' + esc(String((e as Error)?.message || e).slice(0, 160)), kb);
    return false;
  }
}
/** Toda segunda (cron): manda o roteiro para cada pessoa do painel com o roteiro ligado, uma vez por semana. */
async function roteiroSemanal() {
  if (!TG_TOKEN) return {ok: false};
  const q = db.from('whatsapp_recipients').select('*').eq('ativo', true).eq('telegram_ok', true).eq('roteiro_visitas', true).not('telegram_chat_id', 'is', null).not('user_id', 'is', null);
  const {data: rs} = await q;
  const semana = hojeRecife();
  const res: Rec[] = [];
  for (const dest of rs || []) {
    const chave = `roteiro:${dest.id}:${semana.slice(0, 4)}-${semanaDoAno(semana)}`;
    const {data: ja} = await db.from('pms_bot_alertas').select('chave').eq('chave', chave).maybeSingle();
    if (ja) { res.push({id: dest.id, ja: true}); continue; }
    const daMulher = (await meus(dest)).filter(g => g.mulher);
    const {data: ativs} = daMulher.length ? await db.from('atividades').select('id,name,extra_fields').in('id', daMulher.map(g => g.id)) : {data: []};
    const grupo = (ativs || []).find(ehGrupoVeiculo);
    if (!grupo) { res.push({id: dest.id, sem_acesso: true}); continue; }
    const [{data: itens}, {data: subs}] = await Promise.all([
      db.from('items').select('id,description,extra_fields').eq('atividade_id', grupo.id).limit(50),
      db.from('subitems').select('*').eq('atividade_id', grupo.id).limit(5000),
    ]);
    const visitas = saidasVeiculo(itens || [], subs || [], {tipo: 'visita', per: 'tudo', pdf: true});
    const ok = await roteiroDaSemana(String(dest.telegram_chat_id), dest, daMulher, visitas, true);
    if (ok) await db.from('pms_bot_alertas').upsert({chave, nivel: 1, enviado_em: new Date().toISOString()});
    res.push({id: dest.id, enviado: ok});
  }
  return {ok: true, enviados: res.filter(r => r.enviado).length, res};
}
const semanaDoAno = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); const dow = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - dow + 3); const a = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return String(1 + Math.round(((d.getTime() - a.getTime()) / 864e5 - 3 + ((a.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0'); };

// 🌺 Ações e eventos com a Secretaria da Mulher de Pernambuco (Ricardo, 23/12/2026): a agenda (data, hora, local, bairro,
// finalidade, público-alvo, parceiros). Só para o login ligado que tem o grupo no site; o PDF é o do site (uma tabela por bairro).
async function acoesMulher(chat: string, msgId: number | null, dest: Rec, pedido: PedidoAcoes) {
  if (!dest.user_id) return send(chat, '🔐 A agenda de ações e eventos da Secretaria da Mulher aparece aqui quando este Telegram está ligado ao seu login do site e esse login tem acesso à Secretaria da Mulher.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
  const meusG = await meus(dest), daMulher = meusG.filter(g => g.mulher);
  const {data: ativs} = daMulher.length ? await db.from('atividades').select('id,name,extra_fields').in('id', daMulher.map(g => g.id)) : {data: []};
  const grupo = (ativs || []).find(ehGrupoAcoes);
  if (!grupo) return send(chat, '🔒 A agenda de ações e eventos fica na Secretaria da Mulher, e o seu login não tem acesso a esse espaço no site. Peça acesso a quem administra o sistema.', MENU_KB);
  const {data: itens} = await db.from('items').select('*').eq('atividade_id', grupo.id).limit(2000);
  const regs = eventosAcoes(itens || [], pedido);
  const titulo = cut(`Ações e eventos da Mulher · ${filtrosAcoes(pedido).join(' · ')}`, 200);
  const log = (fmt: string, linhas: number, status: string, detalhe: string | null) => db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: pedido.per, formato: fmt, linhas, status, detalhe});
  const kb = {inline_keyboard: [
    [btn('📄 PDF', cbAcoes(pedido.aba, true, pedido.per)), btn('🌺 Próximos', cbAcoes('prox', false, pedido.per))],
    [btn('✅ Já aconteceram', cbAcoes('feitos', false, pedido.per)), btn('🗓️ Todos', cbAcoes('tudo', false, pedido.per))],
    [btn('📅 Este mês', cbAcoes(pedido.aba, false, 'mes')), btn('📅 Todas as datas', cbAcoes(pedido.aba, false, 'tudo'))],
  ]};
  if (!pedido.pdf) { await show(chat, msgId, textoAcoes(regs, pedido), kb); await log('t', regs.length, 'enviado', null); return; }
  try {
    await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
    const mod = await codigoDoSite(SITE);
    const pdf = mod ? await pdfAcoesDoSite(mod, jsPDF, await brasao(), regs, {filtros: filtrosAcoes(pedido), nome: 'ACOES-E-EVENTOS-MULHER-PE'}) : null;
    if (!pdf) { await send(chat, '⚠️ Não consegui montar o PDF agora. Vai em texto, e você pode pedir o PDF de novo daqui a pouco.\n\n' + textoAcoes(regs, pedido), kb); await log('p', regs.length, 'erro', 'PDF do site indisponível'); return; }
    await enviarPdf(chat, pdf.bytes, pdf.nome || 'ACOES-E-EVENTOS-MULHER.pdf', `🌺 <b>Secretaria da Mulher de Pernambuco · Ações e eventos</b>\n🔎 ${esc(filtrosAcoes(pedido).join(' · '))}\n${regs.length} evento(s)`, kb);
    await log('p', regs.length, 'enviado', null);
  } catch (e) {
    await send(chat, '⚠️ Não consegui mandar o PDF agora: ' + esc(String((e as Error)?.message || e).slice(0, 160)), kb);
    await log('p', regs.length, 'erro', String((e as Error)?.message || e).slice(0, 300));
  }
}

async function planoAnual(chat: string, msgId: number | null, dest: Rec, txt: string, pedido: PedidoPlano, planoId?: string) {
  if (!dest.user_id) return send(chat, '🔐 O plano anual aparece aqui quando este Telegram está ligado ao seu login do site, para eu mostrar só as secretarias que você vê lá.', {inline_keyboard: [[btn('🔐 Ligar ao meu login do site', 'vinc')]]});
  const user = String(dest.user_id);
  const [{data: secs}, {data: verTudo}] = await Promise.all([db.rpc('pms_plano_secretarias_de', {p_user: user}), db.rpc('pms_plano_ver_tudo_de', {p_user: user})]);
  const visiveis: string[] = Array.isArray(secs) ? secs.map(String) : [];
  const {data: planosRaw} = visiveis.length ? await db.from('planos').select('*').in('secretaria_id', visiveis).order('ano', {ascending: false}) : {data: []};
  const planos: Rec[] = planosRaw || [];
  if (!planos.length) return send(chat, '🎯 Ainda não há plano anual cadastrado para as secretarias que o seu login vê no site.', MENU_KB);
  const {data: secRows} = await db.from('secretarias').select('id,name').in('id', [...new Set(planos.map(p => String(p.secretaria_id)))]);
  const nomes = new Map((secRows || []).map((s: Rec) => [String(s.id), String(s.name || '').trim()]));
  const secNome = (id: string) => nomes.get(String(id)) || 'Secretaria';
  const semAno = planoId ? null : textoAnoSemPlano(pedido.ano, planos, secNome);
  if (semAno) return show(chat, msgId, semAno, {inline_keyboard: planos.slice(0, 20).map(p => [btn(cut(`🎯 ${p.ano} · ${secNome(p.secretaria_id)}`, 60), cbPlano(p.id, pedido.status, pedido.fmt, pedido.mes))])});
  const plano = planoId ? planos.find(p => p.id === planoId) : acharPlano(txt, planos, secNome, pedido.ano);
  if (planoId && !plano) return send(chat, '🔒 Esse plano não está entre os que o seu login vê no site.', MENU_KB);
  if (!plano) {
    const kb = {inline_keyboard: planos.slice(0, 20).map(p => [btn(cut(`🎯 ${p.ano} · ${secNome(p.secretaria_id)}`, 60), cbPlano(p.id, pedido.status, pedido.fmt, pedido.mes))])};
    return show(chat, msgId, '🎯 <b>Plano anual</b>\nDe qual secretaria você quer ver?', kb);
  }
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já pediu muitos relatórios nesta hora. Tente de novo daqui a pouco.');
  const sec = secNome(plano.secretaria_id), hoje = hojePlano(), filtro = rotuloFiltro(pedido);
  const titulo = cut(`Plano anual ${plano.ano} · ${sec}${filtro ? ' · ' + filtro : ''}`, 200);
  const log = (fmt: string, linhas: number, status: string, detalhe: string | null) => db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: String(plano.ano), formato: fmt, linhas, status, detalhe});
  const [{data: itensRaw}, {data: respRaw}] = await Promise.all([
    db.from('plano_itens').select('*').eq('plano_id', plano.id).order('ordem').limit(2000),
    db.from('plano_responsaveis').select('user_id').eq('plano_id', plano.id),
  ]);
  const itens: Rec[] = itensRaw || [];
  const respIds = (respRaw || []).map((r: Rec) => String(r.user_id));
  const {data: us} = respIds.length ? await db.from('users').select('id,display_name').in('id', respIds) : {data: []};
  const responsaveis = (us || []).map((u: Rec) => String(u.display_name || '').trim()).filter(Boolean);
  const kbDepois = (pdf: boolean) => ({inline_keyboard: [
    ...(pdf ? [[btn('📄 Relatório em PDF', cbPlano(plano.id, pedido.status, 'p', pedido.mes)), btn('📝 PDF com o texto', cbPlano(plano.id, pedido.status, 'd', pedido.mes))]] : []),
    [btn('✅ Executados', cbPlano(plano.id, 'executado', 't', null)), btn('⚙️ Em execução', cbPlano(plano.id, 'execucao', 't', null))],
    [btn('🗓️ Em planejamento', cbPlano(plano.id, 'planejamento', 't', null)), btn('🎯 Visão geral', cbPlano(plano.id, null, 't', null))],
    ...(verTudo === true ? [[btn('📑 PDF completo do plano', cbPlano(plano.id, null, 'o', null))]] : []),
    ...(planos.length > 1 ? [[btn('🔁 Outro plano', 'pa')]] : []),
  ]});
  if (msgId) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: msgId, reply_markup: {inline_keyboard: []}}).catch(() => {});
  try {
    if (pedido.fmt === 'o') {
      if (verTudo !== true) {
        await send(chat, '🔒 O PDF completo do plano fica só com quem vê tudo no site. Posso mandar o relatório do plano com o texto de cada item da sua secretaria.', {inline_keyboard: [[btn('📝 PDF com o texto', cbPlano(plano.id, null, 'd', null))]]});
        await log('o', 0, 'negado', 'PDF original: só quem vê tudo');
        return;
      }
      const {data: docs} = await db.from('plano_documentos').select('id,nome,plano_id,ano,created_at').or(`plano_id.eq.${plano.id},and(plano_id.is.null,ano.eq.${Number(plano.ano)})`).order('created_at', {ascending: false}).limit(1);
      const doc = docs?.[0];
      if (!doc) return send(chat, '📑 O PDF completo deste plano ainda não foi anexado no site.', kbDepois(true));
      await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
      const {data: arq, error} = await db.rpc('pms_plano_documento_de', {p_user: user, p_id: doc.id});
      if (error || !arq?.base64) throw new Error('não consegui ler o PDF do plano: ' + String(error?.message || 'vazio').slice(0, 120));
      const bytes = b64bytes(String(arq.base64));
      await enviarPdf(chat, bytes, String(arq.nome || doc.nome || 'plano.pdf'), `📑 <b>Plano anual ${esc(plano.ano)} · ${esc(sec)}</b>\nPDF completo, como foi entregue.`, kbDepois(false));
      await log('o', itens.length, 'enviado', `PDF original ${Math.round(bytes.length / 1024)} KB`);
      return;
    }
    const lista = filtro ? filtrarPlano(itens, pedido, Number(plano.ano), hoje) : itens;
    if (pedido.fmt === 'p' || pedido.fmt === 'd') {
      if (!lista.length) { await send(chat, textoPlano(plano, sec, itens, pedido, hoje, responsaveis), kbDepois(false)); await log(pedido.fmt, 0, 'enviado', 'sem itens'); return; }
      await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
      const mod = await codigoDoSite(SITE);
      const doSite = mod ? await pdfPlanoDoSite(mod, jsPDF, await brasao(), [plano], lista, secNome, {completo: pedido.fmt === 'd', filtro, responsaveis: {[plano.id]: responsaveis}}) : null;
      if (!doSite?.bytes?.length) {
        await send(chat, '⚠️ Não consegui montar o PDF agora. Vai em texto, e você pode pedir o PDF de novo daqui a pouco.\n\n' + textoPlano(plano, sec, itens, pedido, hoje, responsaveis), kbDepois(true));
        await log(pedido.fmt, lista.length, 'erro', 'PDF do site indisponível');
        return;
      }
      const r = resumo(lista);
      await enviarPdf(chat, doSite.bytes, doSite.nome || `PLANO-ANUAL-${plano.ano}.pdf`, `🎯 <b>Plano anual ${esc(plano.ano)} · ${esc(sec)}</b>${filtro ? `\n🔎 ${esc(filtro)}` : ''}\n${r.total} item(ns) · ${String(r.pct).replace('.', ',')}% executado`, kbDepois(false));
      await log(pedido.fmt, lista.length, 'enviado', `PDF ${Math.round(doSite.bytes.length / 1024)} KB · modelo do site`);
      return;
    }
    await show(chat, null, textoPlano(plano, sec, itens, pedido, hoje, responsaveis), kbDepois(true));
    await log('t', lista.length, 'enviado', null);
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 220);
    await log(pedido.fmt, 0, 'erro', msg);
    await send(chat, '⚠️ Algo deu errado ao buscar o plano anual. Tente de novo daqui a pouco.', MENU_KB);
  }
}

// ── relatório personalizado em gráficos e tabelas (Ricardo, 13/12/2026) ──
// "gráfico de barras dos lançamentos de cada secretaria", "pizza das demandas atendidas e pendentes da saúde",
// "tabela dos extintores de cada lugar em dia, vencidos e que merecem atenção, com os totais". Sempre só com o acesso do login.
const FORMA_BTN: [Forma, string, string][] = [['barras', '📊 Ver em barras', 'gf:b'], ['pizza', '🥧 Ver em pizza', 'gf:p'], ['colunas', '📶 Ver em colunas', 'gf:c'], ['linha', '📈 Ver em linha', 'gf:l'], ['tabela', '📋 Só a tabela', 'gf:t']];
async function pedidoGrafico(chat: string, dest: Rec, st: Rec, txt: string, outraForma?: Forma[]) {
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já pediu muitos relatórios nesta hora. Tente de novo daqui a pouco.');
  await tg('sendChatAction', {chat_id: chat, action: 'upload_document'});
  const grupos = await meus(dest);
  const r = await montarGrafico(db, grupos, txt, Date.now(), outraForma).catch(e => { console.warn('gráfico falhou:', String((e as Error)?.message || e)); return null; });
  if (!r) return send(chat, '😕 Não consegui juntar os números agora. Tente de novo daqui a pouco, por favor.', MENU_KB);
  if (!r.ok) {
    if (r.motivo === 'sem_acesso') return semAcesso(chat, dest, r.modulo || '');
    if (r.motivo === 'agrupamento') return send(chat, `🤔 Não entendi como separar por <b>${esc(r.palavra || '')}</b>.\n\nPosso separar por: ${(r.opcoes || []).map(o => `<b>${esc(o)}</b>`).join(', ')}.\nEscreva de novo, por exemplo: <i>gráfico de barras ${esc(norm(txt).includes('conta') ? 'dos custos de contas por localidade e secretaria' : 'dos lançamentos por secretaria')}</i>.`, MENU_KB);
    return send(chat, '🤔 Não encontrei essa área entre as que o seu login vê.\n\nTente, por exemplo:\n• <i>gráfico de barras dos lançamentos de cada secretaria</i>\n• <i>pizza das demandas atendidas e pendentes do saneamento</i>\n• <i>tabela dos extintores de cada lugar</i>', MENU_KB);
  }
  const d = r.dados;
  st.graf = {txt: cut(txt, 400)}; st.await = null; await gravarEstado(chat, dest, st);
  const titulo = cut(`Gráfico · ${d.titulo} · ${d.escopo}`, 200);
  if (!d.total) {
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: d.periodo.label, formato: 'g', linhas: 0, status: 'enviado', detalhe: 'sem registros'});
    return send(chat, `🔎 Não encontrei registros para <b>${esc(cut(d.titulo, 80))}</b> (${esc(d.escopo)} · ${esc(d.periodo.label)}).\n\nQue tal um período maior? Por exemplo: <i>${esc(cut(txt, 80))} este ano</i>.`, MENU_KB);
  }
  const atual = d.formas[0], outras = FORMA_BTN.filter(([f]) => f !== atual && ((f !== 'colunas' && f !== 'linha') || d.dim === 'mes'));
  const kb = (link?: string | null) => ({inline_keyboard: [...(link ? [[{text: '📄 Abrir PDF', url: link}]] : []), ...chunk(outras.map(([, t, c]) => btn(t, c)), 2), [btn('📊 Novo relatório', 'm')]]});
  try {
    const pdf = gerarPdfGrafico(jsPDF, d, String(dest.nome || '').replace(/\s*\(teste\)/i, ''), await brasao());
    const arquivo = nomeArquivoGrafico(d);
    const form = new FormData();
    form.append('chat_id', chat);
    form.append('caption', legendaGrafico(d));
    form.append('parse_mode', 'HTML');
    form.append('reply_markup', JSON.stringify(kb()));
    form.append('document', new Blob([pdf], {type: 'application/pdf'}), arquivo);
    const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendDocument`, {method: 'POST', body: form});
    const out = await res.json().catch(() => ({}));
    if (!out?.ok) throw new Error('Telegram recusou o PDF: ' + String(out?.description || res.status).slice(0, 160));
    const fileId = out.result?.document?.file_id, sentId = out.result?.message_id;
    if (fileId && sentId) { const link = await linkPdf(String(fileId), arquivo).catch(() => null); if (link) await tg('editMessageReplyMarkup', {chat_id: chat, message_id: sentId, reply_markup: kb(link)}); }
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: d.periodo.label, formato: 'g', linhas: d.total, status: 'enviado', detalhe: `${d.formas.join('+')} por ${d.dimLabel} · PDF ${Math.round(pdf.length / 1024)} KB`});
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 220);
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo, periodo: d.periodo.label, formato: 'g', linhas: d.total, status: 'erro', detalhe: msg});
    await send(chat, '😕 Não consegui montar o PDF agora. Tente de novo daqui a pouco, por favor.', MENU_KB);
  }
}

// ── qualquer palavra: o Pepe mostra na hora tudo onde ela aparece, em todas as tabelas do site, dentro do acesso do login ──
// Nunca responde "não entendi": se nada aparece, diz onde procurou e sugere grafias parecidas (botões que procuram de novo).
async function mostrarTudo(chat: string, dest: Rec, grupos: Grupo[], txt: string): Promise<boolean> {
  if (!txt.trim()) return false;
  const secretarias = dest.user_id ? ((await db.rpc('pms_plano_secretarias_de', {p_user: String(dest.user_id)})).data || []).map(String) : [];
  const b = await buscar(db, grupos, txt, {globais: !!dest.user_id, secretarias}).catch(e => { console.error('busca', e); return null; });
  if (!b) return false;
  if (!b.total) {
    const kb = b.parecidas?.length ? {inline_keyboard: b.parecidas.map(p => [btn(`🔎 ${cut(p, 40)}`, `bq:${p.slice(0, 55)}`)])} : MENU_KB;
    await send(chat, textoNaoAchei(b), kb);
    return true;
  }
  const ids = [...new Set([...b.espacos.map(g => g.id), ...b.lancamentos.map(a => a.grupo), ...b.outros.map(a => a.grupo)].filter(Boolean))].slice(0, 4);
  const porId = new Map(grupos.map(g => [g.id, g]));
  const rows = ids.map(id => porId.get(id)).filter(Boolean).map(g => [btn(`📊 Relatório: ${cut(g!.name, 36)}`, `g:${g!.id}`)]);
  await send(chat, textoBusca(b, grupos, SITE), rows.length ? {inline_keyboard: rows} : MENU_KB);
  return true;
}

// ── pedido escrito ("saneamento novembro só pendentes pdf") ──
async function pedidoEscrito(chat: string, dest: Rec, st: Rec, txt: string) {
  const grupos = await meus(dest);
  const e = entender(txt, grupos, !!st.sel?.sec);
  if (e.acao === 'nao_achei' && await mostrarTudo(chat, dest, grupos, txt)) return;
  if (e.acao === 'nao_achei') return send(chat, textoNaoEntendi(grupos, await ehAdmin(dest), !dest.user_id) + '\n\nOu toque em <b>📊 Pedir relatório</b> para escolher pelos botões.', MENU_KB);
  if (e.acao === 'sem_acesso') return semAcesso(chat, dest, e.modulo);
  if (e.acao === 'continuar') {
    if (e.per) st.sel.per = e.per; if (e.f) st.sel.f = e.f; await gravarEstado(chat, dest, st);
    return st.sel.per ? (e.fmt ? gerar(chat, null, dest, st, e.fmt) : passoFormato(chat, null, dest, st)) : passoPeriodo(chat, null, dest, st);
  }
  if (e.acao === 'qual') {
    st.sel = {per: e.per, fmt: e.fmt || undefined, f: e.f}; st.pend = true; await gravarEstado(chat, dest, st);
    const cont = await contagens(db, e.grupos);
    return send(chat, 'Encontrei mais de um espaço com esse nome. Qual deles?', {inline_keyboard: e.grupos.slice(0, 10).map(g => [btn(`${cut(g.name, 40)}${ehModulo(g.secId) ? '' : ' · ' + cut(g.secName, 16)} · ${cont.get(g.id) || 0}`, `g:${g.id}`)])});
  }
  st.sel = e.sel; st.pend = false; await gravarEstado(chat, dest, st);
  if (!st.sel.per) return passoPeriodo(chat, null, dest, st);
  return gerar(chat, null, dest, st, e.fmt || 't');
}

// ── ligar o Telegram ao login do site ──
async function vincular(chat: string, dest: Rec, st: Rec) {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  st.vinc = code; st.vinc_exp = new Date(Date.now() + 15 * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z'); delete st.vinc_ok;
  await gravarEstado(chat, dest, st);
  const ja = dest.user_id ? '\n\nEste Telegram já está ligado a um login. Se abrir o link com outro login, a ligação passa para ele.' : '';
  return send(chat, `🔐 <b>Ligar ao seu login do site</b>\n\n1. Toque no botão abaixo.\n2. Entre no site com o <b>seu</b> login, se pedir.\n3. Confirme na janela que aparece.\n\nDepois disso, os relatórios mostram exatamente o que você vê no site. O link vale por 15 minutos e só funciona uma vez.${ja}`,
    {inline_keyboard: [[{text: '🔐 Abrir o site e confirmar', url: `${SITE}?telegram=${code}`}]]});
}

// ── roteamento ──
async function aoReceber(update: Rec, destFixo?: Rec) {
  const cb = update.callback_query, msg = update.message;
  const chat = String(cb?.message?.chat?.id || msg?.chat?.id || '');
  if (!chat || (msg && msg.chat?.type !== 'private')) return;
  if (cb) tg('answerCallbackQuery', {callback_query_id: cb.id}).catch(() => {});
  let txt = String(msg?.text || '').trim();

  // Ativação dos avisos pelo link t.me/<bot>?start=<código> (o código troca depois de usado).
  const start = txt.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{8,64})$/);
  if (start && !destFixo) {
    const {data: r} = await db.from('whatsapp_recipients').update({telegram_chat_id: chat, telegram_code: crypto.randomUUID().replace(/-/g, '').slice(0, 24), updated_at: new Date().toISOString()}).eq('telegram_code', start[1]).select('nome').maybeSingle();
    if (r) return send(chat, `✅ Pronto, ${esc(r.nome)}! A partir de agora você recebe aqui os avisos do Gestão de Atividades da Prefeitura de Sertânia.\n\nQuando quiser um relatório, toque em <b>📊 Pedir relatório</b> ou escreva, por exemplo, <i>saneamento novembro pdf</i>.`, MENU_KB);
  }
  const dest = destFixo || await destinatario(chat);
  if (!dest) return send(chat, saudacaoNatal() + 'Olá! 👋 Eu sou o PEPE, o assistente do Gestão de Atividades.\n\nPara começar a receber os avisos do Gestão de Atividades, abra o link de ativação que o administrador enviou para você.');
  if (!dest.ativo) return send(chat, '⏸️ Seus avisos estão pausados no sistema, por isso os relatórios também ficam pausados por enquanto.\nO administrador pode reativar quando precisar.');
  const st = await lerEstado(chat);
  const msgId: number | null = cb?.message?.message_id || null;
  // o jeito de falar vira o comando que o Pepe conhece (banco de palavras: js/pepe-palavras.js). Nunca mexe no que está sendo lançado nem em resposta que ele pediu.
  if (txt && !st.await && !st.lanc && !st.lote && !st.lancTxt?.espera && !ehPedidoDeLancamento(txt)) txt = interpretar(txt);
  if (st.vinc_ok) {
    delete st.vinc_ok; await gravarEstado(chat, dest, st);
    await send(chat, '✅ Telegram ligado ao seu login do site. Agora os relatórios mostram tudo o que você vê no site, e só isso.', MENU_KB);
  }

  if (cb) {
    const d = String(cb.data || '');
    if (await botaoLancar(lanc, chat, msgId, dest, st, d)) return;
    if (d === 'm') { st.sel = {}; st.await = null; await gravarEstado(chat, dest, st); return passoSecretaria(chat, msgId, dest, st); }
    if (d === 'r' && st.last?.sel) { st.sel = {...st.last.sel}; await gravarEstado(chat, dest, st); return st.sel.grp === EXTINTORES_ID ? passoFormato(chat, msgId, dest, st) : passoPeriodo(chat, msgId, dest, st); }
    if (d.startsWith('s:')) { st.sel = {sec: d.slice(2)}; await gravarEstado(chat, dest, st); return passoGrupo(chat, msgId, dest, st); }
    if (d.startsWith('bq:')) { await mostrarTudo(chat, dest, await meus(dest), d.slice(3)); return; }
    if (d.startsWith('g:')) {
      const id = d.slice(2), sel: Sel = st.sel || {};
      if (id !== '*') { const g = (await meus(dest)).find(x => x.id === id); if (!g) return passoSecretaria(chat, msgId, dest, st); sel.sec = g.secId; }
      sel.grp = id; st.sel = sel;
      const pend = st.pend; st.pend = false; await gravarEstado(chat, dest, st);
      if (pend && sel.per) return gerar(chat, msgId, dest, st, sel.fmt || 't');
      return passoPeriodo(chat, msgId, dest, st);
    }
    if (d === 'vinc') return destFixo ? send(chat, NO_SITE_LOGADO, MENU_KB) : vincular(chat, dest, st);
    if (d.startsWith('ae:')) { const p = lerCbAcoes(d); if (p) return acoesMulher(chat, p.pdf ? null : msgId, dest, p); return; }
    if (d.startsWith('vm:')) { const p = lerCbVeiculo(d); if (p) return veiculoMulher(chat, p.pdf ? null : msgId, dest, p); return; }
    if (d.startsWith('mb:')) { const p = lerCbBairros(d); if (p) return bairrosMulher(chat, p.pdf ? null : msgId, dest, p); return; }
    if (d === 'pa') return planoAnual(chat, msgId, dest, '', {status: null, mes: null, atrasados: false, fmt: 't', ano: null});
    if (d.startsWith('pa:')) {
      const [, id, s, f, m] = d.split(':');
      const fmt = (['t', 'p', 'd', 'o'].includes(f) ? f : 't') as FormatoPlano;
      return planoAnual(chat, msgId, dest, '', {status: statusDeCod(s), mes: Number(m) || null, atrasados: false, fmt, ano: null}, id);
    }
    if (d === 'ax' || d.startsWith('ax:')) { const [, t, ini] = d.split(':'); return anexos(chat, msgId, dest, st, (['i', 'p', 'a'].includes(t) ? t : null) as TipoAnexo | null, Number(ini) || 0); }
    if (d.startsWith('gf:')) {
      const f = ({b: 'barras', p: 'pizza', c: 'colunas', l: 'linha', t: 'tabela'} as Record<string, Forma>)[d.slice(3)];
      if (!st.graf?.txt || !f) return send(chat, 'Esse gráfico já não está guardado. Escreva o pedido de novo, por favor.', MENU_KB);
      return pedidoGrafico(chat, dest, st, st.graf.txt, [f]);
    }
    if (d === 'bp') return passoPeriodo(chat, msgId, dest, st);
    if (d === 'pm') return show(chat, msgId, '📅 Qual mês?', {inline_keyboard: [...chunk(ultimosMeses(12).map(m => btn(m.label, 'p:' + m.code)), 3), [btn('⬅️ Voltar', 'bp')]]});
    if (d === 'pd') {
      st.await = 'datas'; await gravarEstado(chat, dest, st);
      return send(chat, '✍️ Escreva as datas assim:\n<b>01/11/2026 a 15/11/2026</b>\n(ou só um dia, como 05/12/2026)', {force_reply: true, input_field_placeholder: '01/11/2026 a 15/11/2026'});
    }
    if (d.startsWith('p:')) { if (!periodo(d.slice(2))) return passoPeriodo(chat, msgId, dest, st); st.sel = {...(st.sel || {}), per: d.slice(2)}; await gravarEstado(chat, dest, st); return passoFormato(chat, msgId, dest, st); }
    if (d.startsWith('f:')) return gerar(chat, msgId, dest, st, d.slice(2) as Formato);
    if (d === 'x:t') { if (st.last?.sel) st.sel = {...st.last.sel}; return gerar(chat, null, dest, st, 't'); }
    if (d === 'x:p') { if (st.last?.sel) st.sel = {...st.last.sel}; return gerar(chat, null, dest, st, 'p'); }
    // filtros
    if (d === 'fl' || d === 'fo' || d === 'fc' || /^f[stx]:/.test(d)) {
      if (!st.sel?.per && st.last?.sel) st.sel = {...st.last.sel};
      if (!st.sel?.per) return passoSecretaria(chat, msgId, dest, st);
      const f: Filtro = {...(st.sel.f || {})};
      if (d === 'fo') { st.sel.f = Object.keys(f).length ? f : undefined; await gravarEstado(chat, dest, st); return passoFormato(chat, msgId, dest, st); }
      if (d === 'fc') st.sel.f = undefined;
      else if (d.startsWith('fs:')) { const v = d.slice(3); if (['pend', 'done', 'late', 'doing'].includes(v)) f.sit = v as Filtro['sit']; else delete f.sit; st.sel.f = f; }
      else if (d.startsWith('ft:')) { const v = d.slice(3); if (v) f.tipo = v.slice(0, 20); else delete f.tipo; st.sel.f = f; }
      else if (d === 'fx:s') { f.subs = f.subs === false ? undefined : false; st.sel.f = f; }
      else if (d === 'fx:o') { f.obs = !f.obs || undefined; st.sel.f = f; }
      else if (d === 'fx:r') { f.req = !f.req || undefined; st.sel.f = f; }
      else if (d === 'fx:a') { f.aud = !f.aud || undefined; st.sel.f = f; }
      await gravarEstado(chat, dest, st);
      return passoFiltro(chat, msgId, dest, st);
    }
    // campo do formulário: lista os campos do espaço (sem contato e documentos) e pede o valor
    if (d === 'fk' || d.startsWith('fk:')) {
      if (!st.sel?.grp || st.sel.grp === '*' || !(await meus(dest)).some(g => g.id === st.sel.grp)) return passoFiltro(chat, msgId, dest, st);
      if (d === 'fk:x') { const f: Filtro = {...(st.sel.f || {})}; delete f.campo; delete f.valor; st.sel.f = f; await gravarEstado(chat, dest, st); return passoFiltro(chat, msgId, dest, st); }
      if (d === 'fk') {
        const {data: tpl} = await db.from('field_templates').select('field_name,order_num').eq('atividade_id', st.sel.grp).order('order_num').limit(200);
        const libM = !!(await meus(dest)).find(g => g.id === st.sel.grp)?.mulher;
        const vistos = new Set<string>(), campos: string[] = [];
        for (const t of tpl || []) { const nome = String(t.field_name || '').trim(), k = norm(nome); if (!k || vistos.has(k) || isSensivel(nome, libM)) continue; vistos.add(k); campos.push(nome); if (campos.length >= 16) break; }
        if (!campos.length) return show(chat, msgId, 'Este espaço não tem campos de formulário para filtrar. Use 🔎 Palavra ou bairro.', {inline_keyboard: [[btn('⬅️ Voltar aos filtros', 'fl')]]});
        st.campos = campos; await gravarEstado(chat, dest, st);
        const rows: Rec[][] = chunk(campos.map((c, i) => btn(cut(c, 30), 'fk:' + i)), 2);
        if (st.sel.f?.campo) rows.push([btn('🧹 Tirar este filtro', 'fk:x')]);
        rows.push([btn('⬅️ Voltar aos filtros', 'fl')]);
        return show(chat, msgId, '📋 <b>Qual campo do formulário?</b>\nDepois você escreve o valor que quer (ou parte dele).', {inline_keyboard: rows});
      }
      const nome = (st.campos || [])[Number(d.slice(3))];
      if (!nome) return passoFiltro(chat, msgId, dest, st);
      st.await = 'campo'; st.campoNome = nome; await gravarEstado(chat, dest, st);
      return send(chat, `📋 Escreva o valor de <b>${esc(nome)}</b> (ou parte dele). Para tirar este filtro, escreva <b>todos</b>.`, {force_reply: true, input_field_placeholder: 'Ex.: Centro'});
    }
    if (d === 'fr' || d === 'fb') {
      st.await = d === 'fr' ? 'resp' : 'busca'; await gravarEstado(chat, dest, st);
      return send(chat, d === 'fr' ? '👤 Escreva o nome do responsável (ou parte dele). Para tirar este filtro, escreva <b>todos</b>.' : '🔎 Escreva a palavra, o bairro ou a localidade. Para tirar este filtro, escreva <b>todos</b>.',
        {force_reply: true, input_field_placeholder: d === 'fr' ? 'Ex.: João' : 'Ex.: Centro'});
    }
    return;
  }

  if (msg && !txt && await anexoRecebido(lanc, chat, dest, st, msg)) return;
  if (st.await === 'campo' && txt && !txt.startsWith('/')) {
    const v = norm(txt).slice(0, 60), f: Filtro = {...(st.sel?.f || {})};
    if (!v || v === 'todos' || v === 'tudo' || !st.campoNome) { delete f.campo; delete f.valor; } else { f.campo = String(st.campoNome).slice(0, 60); f.valor = v; }
    st.await = null; delete st.campoNome; st.sel = {...(st.sel || {}), f}; await gravarEstado(chat, dest, st);
    return passoFiltro(chat, null, dest, st);
  }
  if ((st.await === 'resp' || st.await === 'busca') && txt && !txt.startsWith('/')) {
    const v = norm(txt).slice(0, 60), f: Filtro = {...(st.sel?.f || {})};
    if (!v || v === 'todos' || v === 'tudo') delete f[st.await === 'resp' ? 'resp' : 'busca']; else f[st.await === 'resp' ? 'resp' : 'busca'] = v;
    st.await = null; st.sel = {...(st.sel || {}), f}; await gravarEstado(chat, dest, st);
    return passoFiltro(chat, null, dest, st);
  }
  if (destFixo && /^\/(des)?vincular\b/i.test(txt)) return send(chat, NO_SITE_LOGADO, MENU_KB);
  if (/^\/vincular\b/i.test(txt)) return vincular(chat, dest, st);
  if (/^\/desvincular\b/i.test(txt)) {
    if (!dest.user_id) return send(chat, 'Este Telegram não está ligado a nenhum login. Para ligar, envie /vincular.', MENU_KB);
    await db.from('whatsapp_recipients').update({user_id: null, updated_at: new Date().toISOString()}).eq('id', dest.id);
    cacheAcesso.clear();
    return send(chat, 'Pronto: este Telegram não está mais ligado ao seu login. Os relatórios voltam a mostrar só os espaços dos seus avisos.', MENU_KB);
  }
  if (st.await === 'datas' && !txt.startsWith('/')) {
    const p = lerDatas(txt);
    if (!p) return send(chat, '🤔 Não consegui entender as datas.\nEscreva assim: <b>01/11/2026 a 15/11/2026</b>', {force_reply: true});
    st.await = null; st.sel = {...(st.sel || {}), per: p.code}; await gravarEstado(chat, dest, st);
    return passoFormato(chat, null, dest, st);
  }
  if (txt && !txt.startsWith('/') && pedeEspaco(txt)) return respostaEspaco(chat, dest);
  // (não interrompe um lançamento que espera o valor de um campo)
  const esperaLancar = (st.lanc && st.lanc.aguarda != null) || !!st.lancTxt?.espera;
  if (!st.await && !esperaLancar && txt && (/^\/plano\b|^🎯/i.test(txt) || (!txt.startsWith('/') && pedePlano(txt) && !ehPedidoDeLancamento(txt)))) {
    const t = txt.replace(/^\/plano\S*\s*/i, 'plano ');
    return planoAnual(chat, null, dest, t, lerPedidoPlano(t, hojePlano().mes));
  }
  if (!st.await && !esperaLancar && txt && ehPedidoGrafico(txt) && !pedeAnexo(txt) && !ehPedidoDeLancamento(txt)) return pedidoGrafico(chat, dest, st, txt);
  // "onde fica a auditoria?", "como uso o controle de extintores?": o mapa das telas (o mesmo do Pepe do site).
  const tela = !st.await && !esperaLancar ? perguntaDeTela(txt) : null;
  if (tela) return send(chat, textoTela(tela), MENU_KB);
  // "próximos eventos da mulher", "ações e eventos da mulher em pdf": a agenda de Ações e eventos (a mesma do site).
  if (!st.await && !esperaLancar && txt && !txt.startsWith('/') && pedeAcoes(txt) && !pedeVeiculo(txt) && !ehPedidoDeLancamento(txt)) return acoesMulher(chat, null, dest, lerPedidoAcoes(txt));
  // "visitas domiciliares do veículo da mulher", "viagens da secmulher em pdf": o diário de bordo do veículo (o mesmo do site).
  if (!st.await && !esperaLancar && txt && !txt.startsWith('/') && pedeVeiculo(txt) && !ehPedidoDeLancamento(txt)) return veiculoMulher(chat, null, dest, lerPedidoVeiculo(txt));
  // "atendimentos da mulher por bairro", "mulheres do bairro Centro", "mapa do cuidado em pdf": o cuidado por bairro (o mesmo do site).
  if (!st.await && !esperaLancar && txt && !txt.startsWith('/') && pedeBairrosMulher(txt) && !ehPedidoDeLancamento(txt)) return bairrosMulher(chat, null, dest, lerPedidoBairrosTg(txt));
  // 💬 "qual o valor do aluguel da casa da juventude?", "luz de agosto de 2026 do conselho tutelar": o valor lançado (js/contas-completo.js).
  if (!st.await && !esperaLancar && txt && !txt.startsWith('/') && ehPerguntaDeValor(txt) && !pedeAnexo(txt) && !ehPedidoDeLancamento(txt) && await valorDaConta(chat, dest, txt)) return;
  // "quero todas as informações cadastradas do mercado público": a ficha do local dito pelo nome (js/fichas-locais.js).
  if (!st.await && !esperaLancar && txt && !txt.startsWith('/') && FL.lerNome(txt) && !pedeAnexo(txt) && await tudoSobre(chat, dest, st, txt)) return;
  if (!st.await && ehPergunta(txt) && !pedeAnexo(txt) && !ehPedidoDeLancamento(txt)) return responderPergunta(chat, dest, st, txt);
  if (!st.await && await textoRecebido(lanc, chat, dest, st, txt)) return;
  if (/^\/(relatorio|relatório)\b/i.test(txt) && txt.split(/\s+/).length > 1) return pedidoEscrito(chat, dest, st, txt.replace(/^\/\S+\s*/, ''));
  if (/^\/(relatorio|relatório|menu)\b|^📊|^(menu|relat[oó]rios?)$/i.test(txt) || /^\/start\b/.test(txt)) {
    st.sel = {}; st.await = null; await gravarEstado(chat, dest, st);
    if (/^\/start\b/.test(txt)) await send(chat, `${saudacaoNatal()}Olá, ${esc(primeiroNome(dest.nome))}! 👋 Eu sou o <b>PEPE</b>, o assistente do Gestão de Atividades.\nPor aqui você recebe os avisos e me pede relatórios, o plano anual, fotos, faturas e PDFs a qualquer hora, sempre dentro do que o seu login vê no site.`, MENU_KB);
    return passoSecretaria(chat, null, dest, st);
  }
  if (/^\/(ajuda|help)\b|^❓|^ajuda$/i.test(txt)) return send(chat, AJUDA, MENU_KB);
  if (!txt) return;
  if (/^(oi|ol[aá]|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|ok|👍)[.! ]*$/i.test(txt)) return send(chat, `${saudacaoNatal()}Olá, ${esc(primeiroNome(dest.nome))}! 😊 Aqui é o PEPE. Quando precisar, toque em <b>📊 Pedir relatório</b> ou em <b>📝 Novo lançamento</b>, ou escreva o que quer, como <i>plano anual</i>.`, MENU_KB);
  if (pedeAnexo(txt)) return pedidoAnexos(chat, dest, st, txt);
  return pedidoEscrito(chat, dest, st, txt);
}
const chunk = <T,>(a: T[], n: number) => { const out: T[][] = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; };

// ── botão "Abrir PDF" ──
// O link aponta para esta função com o arquivo que o Telegram já guarda e uma assinatura derivada do token (o token nunca sai daqui).
// Vale 30 dias; quem não tem o link assinado não abre nada.
const PDF_DIAS = 30;
async function assinar(txt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('pms-pdf:' + TG_TOKEN), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(txt));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
const nomePdf = (n: string) => (String(n || 'relatorio').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 90) || 'relatorio').replace(/(\.pdf)?$/i, '.pdf');
async function linkPdf(fileId: string, nome: string) {
  if (!TG_TOKEN) return null;
  const e = String(Math.floor(Date.now() / 1000) + PDF_DIAS * 86400), n = nomePdf(nome);
  const s = await assinar(`${fileId}|${e}|${n}`);
  return `${BOT_URL}?pdf=${encodeURIComponent(fileId)}&e=${e}&n=${encodeURIComponent(n)}&s=${s}`;
}
const texto200 = (t: string, status = 200) => new Response(t, {status, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
async function abrirPdf(url: URL) {
  const f = url.searchParams.get('pdf') || '', e = url.searchParams.get('e') || '', n = nomePdf(url.searchParams.get('n') || ''), s = url.searchParams.get('s') || '';
  if (!TG_TOKEN || !f || !/^\d+$/.test(e) || s !== await assinar(`${f}|${e}|${n}`)) return texto200('Link inválido. Peça o relatório de novo pelo bot do Telegram.', 403);
  if (Date.now() / 1000 > Number(e)) return texto200('Este link venceu. No Telegram, toque no próprio arquivo PDF ou peça o relatório de novo.', 410);
  const info = await tg('getFile', {file_id: f});
  const caminho = info?.result?.file_path;
  if (!info?.ok || !caminho) return texto200('Não consegui abrir este PDF agora. No Telegram, toque no próprio arquivo PDF.', 502);
  const res = await fetch(`https://api.telegram.org/file/bot${TG_TOKEN}/${caminho}`);
  if (!res.ok || !res.body) return texto200('Não consegui abrir este PDF agora. No Telegram, toque no próprio arquivo PDF.', 502);
  return new Response(res.body, {headers: {'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${n}"`, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff'}});
}

/** Liga o webhook nesta função (mensagens + botões) e o menu de comandos do bot. Sem dados: pode ser chamado por qualquer um. */
async function configurar() {
  if (!TG_TOKEN) return {ok: false, erro: 'Falta o segredo TELEGRAM_BOT_TOKEN.'};
  const me = await tg('getMe');
  if (!me?.ok) return {ok: false, erro: 'Token do Telegram recusado.'};
  const info = await tg('getWebhookInfo'), cur = info?.result || {};
  const precisa = cur.url !== BOT_URL || !(cur.allowed_updates || []).includes('callback_query');
  const set = precisa ? await tg('setWebhook', {url: BOT_URL, secret_token: await tgSecret(), allowed_updates: ['message', 'callback_query']}) : {ok: true};
  await tg('setMyCommands', {commands: [{command: 'relatorio', description: 'Pedir um relatório (texto ou PDF)'}, {command: 'lancar', description: 'Fazer um lançamento no site'}, {command: 'plano', description: 'Plano anual da sua secretaria'}, {command: 'ajuda', description: 'Como pedir ao PEPE'}, {command: 'menu', description: 'Abrir o menu'}, {command: 'vincular', description: 'Ligar ao seu login do site'}]});
  return {ok: !!set?.ok, bot: me.result.username, webhook: set?.ok ? 'telegram-bot' : 'falhou'};
}

// Teste do administrador (Claude/Ricardo): token de uso temporário guardado no banco, linha '__teste__'.
async function testeAutorizado(req: Request) {
  const h = req.headers.get('x-pms-teste');
  if (!h) return false;
  const {data} = await db.from('telegram_bot_state').select('data').eq('chat_id', '__teste__').maybeSingle();
  return !!data?.data?.token && h === data.data.token && Date.now() < Date.parse(data.data.exp || '');
}

/** Chamado uma vez por dia pelo agendador do banco: avisa o Ricardo quando o espaço do plano grátis passa de 70%.
 *  Pode ser chamado por qualquer um sem risco: só manda mensagem quando o nível sobe ou uma vez por semana, e não devolve dados. */
/** Responde a pergunta de valor das contas. false = não achei o lugar; a mensagem segue o caminho normal. */
async function valorDaConta(chat: string, dest: Rec, txt: string): Promise<boolean> {
  try {
    const r = await respostaDeValor(db, await meus(dest), txt);
    if (!r) return false;
    await send(chat, `💬 <b>Controle de contas</b>\n${esc(r.texto)}\n\n<i>Para o relatório com PDF, peça por exemplo: “relatório de 22 de agosto a 14 de outubro de 2026 da luz da saúde”.</i>`, MENU_KB);
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: cut(`Valor das contas · ${txt}`, 200), periodo: 'Situação atual', formato: 'q', linhas: r.itens?.length || 0, status: 'enviado', detalhe: null});
    return true;
  } catch (e) { console.error('valorDaConta', e); return false; }
}
const ehAdmin = async (dest: Rec) => !!dest.user_id && (await db.rpc('pms_bot_user_is_admin', {p_user: String(dest.user_id)})).data === true;

/** Pergunta livre: responde com os números, dentro do que o login de quem pergunta pode ver no site. */
/** "Bom dia Pepe, me dê aí todas as informações do cedoca": junta o que o site sabe do lugar — a ficha, as contas e as áreas da
 *  secretaria com esse nome —, só do que o login de quem pergunta pode ver. false = não é um lugar; o pedido segue o caminho normal. */
async function tudoSobre(chat: string, dest: Rec, st: Rec, txt: string): Promise<boolean> {
  try {
    const grupos = await meus(dest), lido = FL.lerNome(txt), nome = lido.termos.join(' ');
    const f = await fichaPeloNome(db, grupos, txt);
    const semSec = (s: string) => norm(s).replace(/^secretaria (municipal |especial )?(de |da |do )?/, '');
    const areas = lido.soNumeros ? [] : grupos.filter(g => (!ehModulo(g.secId) && semSec(g.secName) === nome) || (nome.length > 4 && ` ${norm(g.name)} `.includes(` ${nome} `) && g.tipo !== 'contas'));
    if (!f && !areas.length) return false;
    const gC = grupos.filter(ehContasDePredios), p = periodo('tudo')!;
    const ff: Filtro = f || {fichas: {sit: '', modo: 'fichas', termos: lido.termos}};
    const r = gC.length ? await montarFichas(db, gC, p, ff) : null;
    const L: string[] = [];
    if (f && r) {
      const c = lido.soNumeros ? null : await contasDosLocais(db, f.fichas!.ids || []);
      if (c) L.push('🧾 <b>Contas</b> · ' + esc(c.frase), ...c.linhas.map((t: string) => '• ' + esc(t)));
      st.sel = {sec: gC[0].secId, grp: gC.length === 1 ? gC[0].id : '*', per: 'tudo', f};
      if (lerFormato(txt) === 'p') { st.pend = false; await gravarEstado(chat, dest, st); await gerar(chat, null, dest, st, 'p'); return true; }
      st.last = {sel: {...st.sel}, label: r.titulo}; st.pend = false; await gravarEstado(chat, dest, st);
    }
    if (areas.length) {
      const n = await contagens(db, areas), com = areas.map(g => ({g, n: n.get(g.id) || 0})).sort((a, b) => b.n - a.n);
      L.push(...(L.length ? [''] : []), `🏛️ <b>${esc(nome.toUpperCase())} no site</b> · ${com.length} ${com.length === 1 ? 'área' : 'áreas'}`, ...com.slice(0, 12).map(x => `• ${esc(cut(x.g.name, 60))}: ${x.n} ${x.n === 1 ? 'registro' : 'registros'}`));
      if (com.length > 12) L.push(`… e mais ${com.length - 12}.`);
      if (!f && r && r.total && !/Não achei/.test(r.resumo)) L.push('', `🗃️ <b>Locais</b> · ${esc(r.resumo)}`);
    }
    const texto1 = f && r ? respostaCurta(r, '') : `📌 <b>Tudo sobre ${esc(nome.toUpperCase())}</b>`;
    const rows = [...(f ? [[btn('📄 Ficha em PDF', 'x:p')]] : []), ...areas.slice(0, 3).map(g => [btn(`📊 ${cut(g.name, 36)}`, `g:${g.id}`)]), [btn('🔎 Onde mais aparece', `bq:${nome.slice(0, 55)}`)]];
    const junto = [texto1, L.join('\n')].filter(Boolean).join('\n\n');
    if (junto.length < 4000) await send(chat, junto, {inline_keyboard: rows});
    else { await send(chat, texto1); await send(chat, L.join('\n'), {inline_keyboard: rows}); }
    await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: cut(`Tudo sobre · ${nome}`, 200), periodo: 'Situação atual', formato: 'q', linhas: r?.total || areas.length, status: 'enviado', detalhe: null});
    return true;
  } catch (e) { console.error('tudo sobre', e); return false; }
}
async function responderPergunta(chat: string, dest: Rec, st: Rec, txt: string) {
  const grupos = await meus(dest), admin = await ehAdmin(dest);
  if (pedeUsuarios(txt)) {
    if (!admin) return send(chat, '🔒 A lista de usuários do site fica só com o administrador. 🙂', MENU_KB);
    // Mesma regra de pms_bot_user_is_admin: role 'admin' ou is_admin.
    const {data: us} = await db.from('users').select('display_name,role,is_admin').limit(2000);
    const lista = (us || []).map((u: Rec) => ({nome: u.display_name, admin: u.role === 'admin' || u.is_admin === true}));
    return send(chat, textoUsuarios(lista, SITE), MENU_KB);
  }
  const limpo = limparPergunta(txt) || txt;
  // "qual o relógio do mercado público?": a pergunta inteira diz que é a ficha do local (js/fichas-locais.js)
  const inteiro = entender(txt, grupos, false);
  const e = inteiro.acao === 'pronto' && inteiro.sel.f?.fichas ? inteiro : entender(limpo, grupos, false);
  let sel: Sel | null = null;
  if (e.acao === 'pronto') sel = e.sel;
  else if (e.acao === 'sem_acesso' || e.acao === 'qual') return pedidoEscrito(chat, dest, st, limpo);
  else if (perguntaGeral(txt) && grupos.some(g => g.tipo === 'itens' && !ehModulo(g.secId))) {
    const f = lerFiltros(limpo).f;
    sel = {sec: '*', grp: '*', per: lerPeriodo(txt)?.code, f: Object.keys(f).length ? f : undefined};
  }
  if (!sel && await mostrarTudo(chat, dest, grupos, limpo)) return;
  if (!sel) return send(chat, textoNaoEntendi(grupos, admin, !dest.user_id), MENU_KB);
  if (!sel.per) sel.per = 'tudo';
  const p = periodo(sel.per), gs = p ? escolhidos(grupos, sel) : [];
  if (!p || !gs.length) return send(chat, textoNaoEntendi(grupos, admin, !dest.user_id), MENU_KB);
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const {count} = await db.from('telegram_relatorios_log').select('id', {count: 'exact', head: true}).eq('recipient_id', dest.id).gte('created_at', umaHora);
  if ((count || 0) >= LIMITE_HORA) return send(chat, '⏳ Você já fez muitas perguntas nesta hora. Tente de novo daqui a pouco.');
  await tg('sendChatAction', {chat_id: chat, action: 'typing'});
  const r = await montar(db, gs, p, Date.now(), sel.f || {});
  const label = `${r.umGrupo ? r.titulo : r.titulo.replace(/^Todos os espaços · /, '')} · ${r.semPeriodo ? 'agora' : p.curto}${r.filtros ? ' · ' + r.filtros : ''}`;
  st.sel = {...sel}; st.last = {sel: {...sel, fmt: undefined}, label}; st.pend = false; await gravarEstado(chat, dest, st);
  const kb = r.fichas && r.total && r.total <= 6 ? {inline_keyboard: [[btn('📄 Em PDF', 'x:p'), btn('📊 Novo relatório', 'm')]]} : {inline_keyboard: r.total ? [[btn('📝 Ver a lista', 'x:t'), btn('📄 Em PDF', 'x:p')], [btn('🔎 Filtrar', 'fl'), btn('🗓️ Outro período', 'bp')]] : [[btn('🗓️ Outro período', 'bp'), btn('📊 Novo relatório', 'm')]]};
  await send(chat, respostaCurta(r, r.semPeriodo || sel.per === 'tudo' ? 'Situação de agora (todo o período)' : p.label), kb);
  await db.from('telegram_relatorios_log').insert({recipient_id: dest.id, nome: dest.nome, titulo: cut(`Pergunta · ${r.titulo}`, 200), periodo: r.periodo.label, formato: 'q', linhas: r.total, status: 'enviado', detalhe: null});
}

/** Pergunta escrita sobre o espaço do site: só para quem é administrador no site (ex.: RCAMPOS). */
async function respostaEspaco(chat: string, dest: Rec) {
  const {data: adm} = dest.user_id ? await db.rpc('pms_bot_user_is_admin', {p_user: String(dest.user_id)}) : {data: false};
  if (adm !== true) return send(chat, TEXTO_SO_ADMIN, MENU_KB);
  const {data, error} = await db.rpc('pms_armazenamento_uso');
  const uso = error ? null : lerUso(data as Rec);
  if (!uso) return send(chat, '😕 Não consegui ler o espaço do site agora. Tente de novo daqui a pouco.', MENU_KB);
  return send(chat, textoUso(uso, SITE, dest.nome ? primeiroNome(dest.nome) : ''), MENU_KB);
}

async function alertaArmazenamento() {
  const {data, error} = await db.rpc('pms_armazenamento_uso');
  const uso = lerUso(error ? null : data);
  if (!uso || !TG_TOKEN) return {ok: false};
  const n = nivel(Math.max(pctDe(uso.arquivos, LIMITE_ARQUIVOS), pctDe(uso.banco, LIMITE_BANCO)));
  const {data: ult} = await db.from('pms_bot_alertas').select('nivel,enviado_em').eq('chave', 'armazenamento').maybeSingle();
  if (!n) { if (ult) await db.from('pms_bot_alertas').delete().eq('chave', 'armazenamento'); return {ok: true, avisou: false}; }
  if (!deveAvisar(n, ult ? {nivel: ult.nivel, em: ult.enviado_em} : null)) return {ok: true, avisou: false};
  const {data: rs} = await db.from('whatsapp_recipients').select('telegram_chat_id').eq('user_id', RICARDO_USER_ID).eq('telegram_ok', true).not('telegram_chat_id', 'is', null);
  let enviados = 0;
  for (const r of rs || []) { const o = await tg('sendMessage', {chat_id: r.telegram_chat_id, text: textoAlerta(uso, SITE), parse_mode: 'HTML', disable_web_page_preview: true}); if (o?.ok) enviados++; }
  if (enviados) await db.from('pms_bot_alertas').upsert({chave: 'armazenamento', nivel: n, enviado_em: new Date().toISOString()});
  return {ok: true, avisou: enviados > 0};
}

// ── Pepe do site: o site manda o texto ou o toque num botão e recebe as mesmas mensagens que o Telegram receberia ──
instalarSite();
const ORIGENS = ['https://camposwebpersonal.github.io'];
const cors = (req: Request) => { const o = req.headers.get('origin') || ''; return {'Access-Control-Allow-Origin': ORIGENS.includes(o) ? o : ORIGENS[0], 'Access-Control-Allow-Headers': 'authorization, x-pms-site, content-type, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin'}; };
const jsonSite = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', ...cors(req)}});
async function noSite(req: Request, body: Rec) {
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!tok) return jsonSite(req, {ok: false, erro: 'entre no site primeiro'}, 401);
  const {data: u, error} = await db.auth.getUser(tok);
  if (error || !u?.user?.id) return jsonSite(req, {ok: false, erro: 'login expirado'}, 401);
  const uid = u.user.id;
  const {data: pessoa} = await db.from('users').select('id,display_name,email').eq('id', uid).maybeSingle();
  if (!pessoa) return jsonSite(req, {ok: false, erro: 'login sem cadastro no site'}, 403);
  return jsonSite(req, ...await conversaSite(uid, pessoa, body));
}
/** Uma vez a conversa do site (também usada pelo teste do administrador, sem mandar nada ao Telegram). */
async function conversaSite(uid: string, pessoa: Rec, body: Rec): Promise<[Rec, number]> {
  const {data: recs} = await db.from('whatsapp_recipients').select('*').eq('user_id', uid).order('ativo', {ascending: false}).limit(1);
  const rec = recs?.[0] || null, chatId = 'site:' + uid;
  const dest: Rec = {...(rec || {}), id: rec?.id ?? null, nome: rec?.nome || pessoa.display_name || pessoa.email || 'você', user_id: uid, ativo: true, telegram_chat_id: chatId};
  const chat = {id: chatId, type: 'private'};
  const update = body.data
    ? {callback_query: {id: 'site', data: String(body.data).slice(0, 64), message: {chat, message_id: Number(body.message_id) || 0}}}
    : {message: {chat, text: String(body.text || '').slice(0, 2000)}};
  try {
    const msgs = await rodarNoSite(Date.now() * 100, () => aoReceber(update, dest));
    const st = await lerEstado(chatId);
    return [{ok: true, msgs, espera: !!(st.await || st.lanc || st.lote || st.lancTxt?.espera)}, 200];
  } catch (e) {
    console.error('telegram-bot site', e);
    return [{ok: false, erro: String((e as Error).message || e).slice(0, 200)}, 500];
  }
}

Deno.serve(async req => {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
  if (url.searchParams.get('setup') === '1') return json(await configurar());
  if (url.searchParams.get('pdf')) return abrirPdf(url);
  if (url.searchParams.get('armazenamento') === '1') return json(await alertaArmazenamento());
  if (url.searchParams.get('roteiro') === '1') return json(await roteiroSemanal());
  let body: Rec = {};
  try { body = await req.json(); } catch { /* sem corpo */ }
  if (req.headers.get('x-pms-site') !== null) return noSite(req, body);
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
    if (body.site) { // como o Pepe do site responderia a este login (nada vai ao Telegram)
      const {data: r} = await db.from('whatsapp_recipients').select('user_id').eq('id', body.recipient_id).maybeSingle();
      const {data: pessoa} = r?.user_id ? await db.from('users').select('id,display_name,email').eq('id', r.user_id).maybeSingle() : {data: null};
      if (!pessoa) return json({ok: false, erro: 'destinatário sem login'}, 400);
      const [out, st] = await conversaSite(String(r!.user_id), pessoa, body);
      // deno-lint-ignore no-explicit-any
      if (!body.b64) for (const m of (out.msgs || []) as any[]) if (m.b64) { m.bytes = Math.round(m.b64.length * 3 / 4); m.inicio = atob(m.b64.slice(0, 12)); delete m.b64; }
      return json(out, st);
    }
    const {data: r} = await db.from('whatsapp_recipients').select('telegram_chat_id').eq('id', body.recipient_id).maybeSingle();
    if (!r?.telegram_chat_id) return json({ok: false, erro: 'destinatário sem Telegram'}, 400);
    const chat = {id: r.telegram_chat_id, type: 'private'};
    const update = body.data ? {callback_query: {id: 'teste', data: String(body.data), message: {chat, message_id: 0}}} : {message: {chat, text: String(body.text || '')}};
    try { await aoReceber(update); return json({ok: true}); } catch (e) { return json({ok: false, erro: String((e as Error).message || e)}, 500); }
  }
  return json({error: 'não encontrado'}, 404);
});
export {SITE};
