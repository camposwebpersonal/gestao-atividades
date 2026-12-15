// Pepe do site falando com o mesmo Pepe do Telegram (Ricardo, 14/12/2026: "tudo que o Pepe do telegram faz,
// o do site tem que fazer a mesma coisa até porque é o mesmo robô").
// O site manda a frase (ou o toque num botão) para a função telegram-bot com o login de quem está no site; a função roda
// o mesmo código do Telegram e devolve as mensagens: texto, botões, PDFs (gráficos, relatórios, plano anual) e fotos.
// As regras de "o que a pessoa quer" são as mesmas dos dois lados (js/bot-periodo.js, gerado do código do bot).
import {ehPedidoGrafico, pedePlano, ehPedidoDeLancamento, ehPergunta, pedeUsuarios, pedeAnexo, pedeEspaco, norm} from './bot-periodo.js?v=da805a70';

const W = window, D = document;
const URL_BOT = 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/telegram-bot';
const COMO = /^(como|onde|pra que|para que|por que|porque|posso|pode|da pra|da para|me explica|explica|me ensina|ensina|tem como|e possivel)\b/;
const NUMEROS = /\b(quant[oa]s?|qtd|qtos|qtas|total|totais|soma|valor|valores|custo|custos|gasto|gastos|media|percentual|porcentagem)\b/;
let espera = false, ui = null, fila = Promise.resolve();
const porId = new Map(); // id da mensagem do bot → elemento do chat (o bot troca mensagens no lugar)

/** Que tipo de pedido é, pelas mesmas regras do Pepe do Telegram. null = o próprio site responde. */
export function intencao(q) {
  const t = String(q || '').trim(), n = norm(t);
  if (!t) return null;
  if (/^\/(plano|lancar|lançar|conta|relatorio|relatório|menu|ajuda|help|start)\b/i.test(t)) return 'comando';
  if (pedeEspaco(t)) return 'espaco';
  if (pedeUsuarios(t) && (ehPergunta(t) || NUMEROS.test(n))) return 'usuarios';
  if (ehPedidoDeLancamento(t)) return 'lancar';
  if (pedePlano(t)) return 'plano';
  if (ehPedidoGrafico(t) && !pedeAnexo(t)) return 'grafico';
  if (pedeAnexo(t) && !COMO.test(n)) return 'anexos';
  // Relatório dos extintores (Ricardo, 15/12/2026: o Pepe sabe tudo): o Pepe do servidor monta o mesmo do Telegram.
  if (/\bextintor(es)?\b/.test(n) && !COMO.test(n) && !/\b(caminho|onde|tela|menu|botao)\b/.test(n)) return 'extintores';
  if (ehPergunta(t) && !COMO.test(n) && !/^(o que|oque|qual|quais)\b/.test(n)) return 'pergunta';
  if (/^(o que|oque|qual|quais)\b/.test(n) && NUMEROS.test(n)) return 'pergunta';
  return null;
}
/** Os pedidos que vão para o Pepe do servidor antes dos relatórios do site (o site ainda não faz gráfico, plano, lançamento por texto…). */
export const antes = q => espera || ['comando', 'espaco', 'usuarios', 'lancar', 'plano', 'grafico', 'anexos', 'extintores'].includes(intencao(q));
export const depois = q => intencao(q) === 'pergunta';
export const aguardando = () => espera;

// IA grátis do Pepe (Ricardo, 15/12/2026): quando o servidor tem a IA ligada, conversa e frases que o site não entendeu vão
// para o Pepe do servidor, que entende com a IA e busca os dados com o código de sempre. Assunto da Secretaria da Mulher
// nunca vai para a IA (o servidor confere de novo). Sem IA: o site segue exatamente como antes.
let iaOn = false;
// (só no site publicado; nos testes locais a IA fica desligada, a não ser que o teste ligue com pepeBot._iaTeste)
try { if (W.fetch && W.location?.origin === 'https://camposwebpersonal.github.io') W.fetch(URL_BOT + '?ia=1').then(r => r.json()).then(j => { iaOn = !!j?.ia; }).catch(() => {}); } catch (_) { /* sem rede */ }
const SENS = /\b(mulher(es)?|lilas|atendid[ao]s?|atendimentos?|acolhid[ao]s?|vitimas?|violencias?|agress\w*|agredid[ao]s?|protetivas?|abrigos?|denuncias?|cpf)\b/;
const PAPO = /^(oi+|ola|opa|e ai|eai|tudo (bem|bom|certo|joia)|como (vai|voce esta|vc esta|esta)|quem (e|eh) voce|quem e vc|qual (e |eh )?(o )?seu nome|voce (e|eh|pode|consegue|sabe|faz)|vc (e|pode|consegue|sabe|faz)|me (conta|fala|diz)|preciso|quero|queria|gostaria|sera que|por favor)\b/;
/** Conversa clara ("tudo bem?", "quem é você?", "preciso de…"): vai direto ao Pepe com IA. */
export const papo = q => { const n = norm(q); return iaOn && !espera && !!n && !SENS.test(n) && PAPO.test(n) && !COMO.test(n); };
/** Frase que o site não achou em lugar nenhum: o Pepe com IA tenta entender antes de dizer "não encontrei". */
export const conversa = q => { const n = norm(q); return iaOn && !!n && !SENS.test(n) && (PAPO.test(n) || String(q).includes('?') || n.split(' ').length >= 3); };
export const iaLigada = () => iaOn;
const _iaTeste = v => { iaOn = !!v; };

// ── texto do Telegram → HTML seguro do site ──
const TAGS = {B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', PRE: 'pre', BLOCKQUOTE: 'blockquote'};
const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function seguro(html) {
  const tpl = D.createElement('template');
  tpl.innerHTML = String(html || '');
  const walk = node => [...node.childNodes].map(c => {
    if (c.nodeType === 3) return esc(c.nodeValue);
    if (c.nodeType !== 1) return '';
    const dentro = walk(c), tag = TAGS[c.tagName];
    if (c.tagName === 'A') {
      const href = c.getAttribute('href') || '';
      return /^https:\/\//i.test(href) && !/\?pdf=/.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${dentro}</a>` : dentro;
    }
    return tag ? `<${tag}>${dentro}</${tag}>` : dentro;
  }).join('');
  return walk(tpl.content);
}
function teclado(kb, id) {
  const linhas = (kb || []).map(l => l.map(b => {
    if (b.callback_data) return `<button type="button" class="pepe-b" data-pepe="${esc(b.callback_data)}" data-pepe-msg="${esc(id)}">${esc(b.text)}</button>`;
    if (b.url && /^https:\/\//i.test(b.url) && !/\?pdf=/.test(b.url)) return `<a class="pepe-b" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.text)}</a>`;
    return '';
  }).filter(Boolean)).filter(l => l.length);
  return linhas.length ? `<div class="pepe-kb">${linhas.map(l => `<div class="pepe-kb-l">${l.join('')}</div>`).join('')}</div>` : '';
}
const blobDe = (b64, mime) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], {type: mime}); };
function htmlDe(m, el) {
  if (m.tipo === 'texto') return `<div class="pepe-tg">${seguro(m.html)}</div>${teclado(m.kb, m.id)}`;
  const blob = blobDe(m.b64, m.mime), url = URL.createObjectURL(blob);
  el._pepe = {blob, nome: m.nome, url};
  const leg = m.legenda ? `<div class="pepe-tg">${seguro(m.legenda)}</div>` : '';
  if (m.tipo === 'foto') return `<figure class="pepe-foto"><img src="${url}" alt="${esc(m.nome || 'foto')}" loading="lazy"></figure>${leg}${teclado(m.kb, m.id)}`;
  const kb = Math.max(1, Math.round(blob.size / 1024)), pdf = /pdf/.test(m.mime);
  return `<div class="ajr-res ajr-res--pdf"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">📄</span><div><small>${pdf ? 'PDF PRONTO' : 'ARQUIVO'}</small><h4>${esc(m.nome || 'arquivo')}</h4></div></div>
    <div class="ajr-file"><span class="ajr-file-ic" aria-hidden="true">${pdf ? 'PDF' : '📎'}</span><span class="ajr-file-txt"><b>${esc(m.nome || 'arquivo')}</b><small>${pdf ? 'Com o timbre da Prefeitura · ' : ''}${kb} KB</small></span></div>
    ${leg}<div class="ajr-actions">${pdf ? '<button type="button" class="ajr-btn" data-pepe-ver="1">👁️ Ver o PDF</button>' : ''}<a class="ajr-btn soft" href="${url}" download="${esc(m.nome || 'arquivo')}">⬇️ Baixar</a></div></div>${teclado(m.kb, m.id)}`;
}
function aplicar(msgs, primeiro) {
  let usado = !primeiro, ultimo = primeiro;
  for (const m of msgs || []) {
    if (m.tipo === 'apagar') { const el = porId.get(m.id); if (el) { el.remove(); porId.delete(m.id); } continue; }
    let el = porId.get(m.id);
    if (el && !el.isConnected) { porId.delete(m.id); el = null; }
    if (el && m.tipo === 'texto' && m.html === undefined) { // só os botões mudaram
      el.querySelector('.pepe-kb')?.remove();
      el.querySelector('.ajr-card').insertAdjacentHTML('beforeend', teclado(m.kb, m.id));
      continue;
    }
    if (!el) {
      if (!usado) { el = primeiro; usado = true; }
      else el = ui.say('');
      porId.set(m.id, el);
    }
    el.querySelector('.ajr-card').innerHTML = htmlDe(m, el);
    ultimo = el;
  }
  if (!usado && primeiro) primeiro.remove();
  if (ultimo) ui.show(ultimo);
}

async function chamar(corpo) {
  const sess = await W.db?.auth?.getSession?.().catch(() => null);
  const tok = sess?.data?.session?.access_token;
  if (!tok) return {ok: false, erro: 'login'};
  const r = await fetch(URL_BOT, {method: 'POST', headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok, 'x-pms-site': '1'}, body: JSON.stringify(corpo)});
  const j = await r.json().catch(() => ({ok: false}));
  if (!r.ok || !j.ok) return {ok: false, erro: j.erro || String(r.status)};
  espera = !!j.espera;
  return j;
}
const falha = e => `<div class="ajr-res ajr-res--warn"><div class="ajr-res-head"><span class="ajr-res-ic" aria-hidden="true">⚠️</span><div><small>PEPE</small><h4>${e === 'login' ? 'Entre no site para eu buscar isso' : 'Não consegui falar com o Pepe agora'}</h4></div></div><p>${e === 'login' ? 'Faça o login e escreva de novo.' : 'Confira a internet e tente de novo em alguns segundos.'}</p></div>`;

/** Pergunta ao Pepe do servidor. Devolve {html, after} para o robô do site (mesmo formato das outras respostas). */
export function perguntar(q) {
  return {
    html: '<p class="pepe-tg">⏳ Um instante, estou montando isso para você…</p>',
    after: (el, api) => (fila = fila.then(async () => {
      ui = api;
      const j = await chamar({text: q}).catch(() => ({ok: false}));
      if (!j.ok) { el.querySelector('.ajr-card').innerHTML = falha(j.erro); api.show(el); return; }
      if (!j.msgs?.length) { el.remove(); return; }
      aplicar(j.msgs, el);
    }))
  };
}
async function tocar(btn) {
  const id = Number(btn.dataset.pepeMsg) || 0, el = btn.closest('.ajr-msg');
  if (!ui || !el) return;
  el.querySelectorAll('.pepe-b').forEach(b => { b.disabled = true; });
  btn.classList.add('is-busy');
  fila = fila.then(async () => {
    const j = await chamar({data: btn.dataset.pepe, message_id: id}).catch(() => ({ok: false}));
    el.querySelectorAll('.pepe-b').forEach(b => { b.disabled = false; });
    btn.classList.remove('is-busy');
    if (!j.ok) { ui.say(falha(j.erro)); return; }
    aplicar(j.msgs, null);
  });
}
D.addEventListener('click', ev => {
  const ver = ev.target.closest('[data-pepe-ver]');
  if (ver) { const p = ver.closest('.ajr-msg')?._pepe; if (p && W.verPdf) W.verPdf(p.blob, p.nome); return; }
  const b = ev.target.closest('button[data-pepe]');
  if (b && !b.disabled) tocar(b);
});
W.pepeBot = {intencao, antes, depois, aguardando, perguntar, seguro, papo, conversa, iaLigada, _iaTeste};
