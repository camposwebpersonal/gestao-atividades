// Painel "Avisos Telegram" (somente administradores; o envio sai pelo bot do Telegram).
// Destinatários por Secretaria/Grupo, ativação da CallMeBot/Telegram, teste, prévia da mensagem e histórico.
// Cada pessoa escolhe como recebe: a cada lançamento, só os resumos (diário, semanal e mensal) ou os dois,
// e de quais secretarias/grupos. Os horários dos resumos ficam no cartão 🗞️ Resumos automáticos.
import {supabase} from '../supabase_compat.js?v=1c60d3c0';

const BOT_PHONE = '34684728023'; // número do bot na página oficial da CallMeBot (pode mudar)
const BOT_PAGE = 'https://www.callmebot.com/blog/free-api-whatsapp-messages/';
const COLS = 'id,nome,telefone,escopo,escopo_id,eventos,ativo,apikey_ok,telegram_code,telegram_ok,modo,resumo_diario,resumo_semanal,resumo_mensal,roteiro_visitas,secretaria_ids,grupo_ids,user_id,created_at,updated_at';
const CFG_PADRAO = {diario_ativo: true, diario_hora: '18:00', semanal_ativo: true, semanal_dia: 5, semanal_hora: '17:00', mensal_ativo: true, mensal_hora: '17:00', enviar_sem_movimento: true};
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const TIPOS = [['diario', '☀️ Diário'], ['semanal', '📅 Semanal'], ['mensal', '🗓️ Mensal']];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const toast = (m, t = 'info', ms) => window.toast?.(m, t, ms);
const state = {recipients: [], log: [], preview: '', provider: 'callmebot', telegram: null, loading: true, error: '', cfg: {...CFG_PADRAO}, execs: [], resumoTipo: 'diario', resumoPrevia: ''};
const isMeta = () => state.provider === 'meta';
const isTg = () => state.provider === 'telegram';
const canSend = r => isMeta() || (isTg() ? r.telegram_ok : r.apikey_ok);
// Logins do site (o administrador liga o Telegram da pessoa ao login dela: o bot mostra só o que esse login vê).
const nomeUsuario = u => String(u?.displayName || u?.display_name || u?.email || 'Usuário').trim();
const usuarios = () => [...(window.S?.users || [])].filter(u => u?.id).sort((a, b) => nomeUsuario(a).localeCompare(nomeUsuario(b), 'pt-BR'));
const loginDe = r => r.user_id ? (window.S?.users || []).find(u => String(u.id) === String(r.user_id)) : null;
const tgLink = r => state.telegram?.username && r.telegram_code ? `https://t.me/${state.telegram.username}?start=${r.telegram_code}` : '';

export function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}
export function formatPhone(d) {
  const m = String(d).match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : '+' + d;
}
// Formatação do WhatsApp (*negrito*, _itálico_) e links clicáveis, para a prévia.
export function whatsappHtml(text) {
  return esc(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<b>$2</b>')
    .replace(/(^|[\s(])_([^_\n]+)_/g, '$1<i>$2</i>')
    .replace(/\n/g, '<br>');
}

const lista = v => Array.isArray(v) ? v.filter(Boolean) : [];
const hhmm = v => String(v || '').slice(0, 5);
const recebeResumo = r => r.modo === 'resumo' || r.modo === 'ambos';
// Nomes das secretarias/grupos escolhidos (quando há), senão o alcance antigo (todos, uma secretaria ou um grupo).
function scopeLabel(r) {
  const ss = lista(r.secretaria_ids), gs = lista(r.grupo_ids);
  if (ss.length || gs.length) {
    const nomes = [...ss.map(i => window.S?.secretarias?.find(s => s.id === i)?.name), ...gs.map(i => window.S?.secs?.find(g => g.id === i)?.name)].filter(Boolean);
    const txt = nomes.length <= 2 ? nomes.join(', ') : `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`;
    return (ss.length ? '🏛️ ' : '📁 ') + (txt || 'Secretarias escolhidas');
  }
  if (r.escopo === 'secretaria') return '🏛️ ' + (window.S?.secretarias?.find(s => s.id === r.escopo_id)?.name || 'Secretaria');
  if (r.escopo === 'grupo') return '📁 ' + (window.S?.secs?.find(g => g.id === r.escopo_id)?.name || 'Grupo');
  return '🌐 Todos os lançamentos';
}
export function modoLabel(r) {
  const res = TIPOS.filter(([k]) => r['resumo_' + k] !== false).map(([, l]) => l.split(' ')[1].toLowerCase());
  const resumos = res.length ? 'resumo ' + (res.length > 1 ? res.slice(0, -1).join(', ') + ' e ' + res.at(-1) : res[0]) : 'nenhum resumo marcado';
  const cada = r.eventos === 'novos' ? 'cada lançamento novo' : 'cada lançamento e atualização';
  if (r.modo === 'resumo') return '🗞️ Só ' + resumos;
  if (r.modo === 'ambos') return `📨 ${cada} + 🗞️ ${resumos}`;
  return '📨 ' + cada.charAt(0).toUpperCase() + cada.slice(1);
}
// Quando sai o próximo resumo de cada tipo (horário de Recife), para mostrar no painel.
export function proximoEnvio(cfg, tipo, agora = new Date()) {
  const h = hhmm(cfg[tipo + '_hora']) || '18:00';
  const [hh, mm] = h.split(':').map(Number);
  const loc = new Date(agora.toLocaleString('en-US', {timeZone: 'America/Recife'}));
  for (let i = 0; i < 40; i++) {
    const d = new Date(loc); d.setDate(loc.getDate() + i); d.setHours(hh, mm, 0, 0);
    if (d <= loc) continue;
    if (tipo === 'semanal' && d.getDay() !== Number(cfg.semanal_dia ?? 5)) continue;
    if (tipo === 'mensal') { const amanha = new Date(d); amanha.setDate(d.getDate() + 1); if (amanha.getDate() !== 1) continue; }
    const quando = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    return `${quando} às ${h}`;
  }
  return '';
}
function statusChip(r) {
  if (!r.ativo) return '<span class="wa-chip is-paused">⏸ Pausado</span>';
  if (isTg()) return r.telegram_ok ? '<span class="wa-chip is-ok">✔ Recebendo no Telegram</span>' : '<span class="wa-chip is-wait">⏳ Ainda não abriu o bot</span>';
  return canSend(r) ? '<span class="wa-chip is-ok">✔ Recebendo avisos</span>' : '<span class="wa-chip is-wait">⏳ Falta a chave de ativação</span>';
}
const LOG_STATUS = {enviado: ['is-ok', '✔ Enviado'], erro: ['is-err', '✖ Erro'], 'aguardando-chave': ['is-wait', '⏳ Sem chave']};
const fmtWhen = v => { const d = new Date(v); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}); };

async function load() {
  state.loading = true; state.error = '';
  const [r, l] = await Promise.all([
    supabase.from('whatsapp_recipients').select(COLS).order('created_at'),
    supabase.from('whatsapp_log').select('id,created_at,nome,telefone,titulo,mensagem,status,detalhe').order('id', {ascending: false}).limit(30),
  ]);
  if (r.error || l.error) state.error = (r.error || l.error).message;
  state.recipients = r.data || []; state.log = l.data || []; state.loading = false;
  const [c, e] = await Promise.all([
    supabase.from('aviso_resumos_config').select('*').eq('id', 1).maybeSingle(),
    supabase.from('aviso_resumos_execucoes').select('tipo,periodo,criado_em,enviados,falhas').order('id', {ascending: false}).limit(6),
  ]);
  state.cfg = {...CFG_PADRAO, ...(c?.data || {})}; state.execs = e?.data || [];
}

async function loadPreview() {
  const {data, error} = await supabase.functions.invoke('whatsapp-notify', {body: {action: 'preview'}});
  state.preview = error ? 'Não foi possível montar a prévia agora.' : (data?.text || '');
  if (!error && data?.provider && (data.provider !== state.provider || JSON.stringify(data.telegram || null) !== JSON.stringify(state.telegram))) { state.provider = data.provider; state.telegram = data.telegram || null; render(); }
  const box = document.getElementById('wa-preview-text'); if (box) box.innerHTML = whatsappHtml(state.preview);
}

function render() {
  const host = document.getElementById('content'); if (!host) return;
  const S = window.S || {};
  const ready = state.recipients.filter(r => r.ativo && canSend(r)).length;
  const last = state.log.find(x => x.status === 'enviado');
  host.innerHTML = `<section class="wa-page">
    <header class="wa-hero"><div><span class="workspace-kicker">COMUNICAÇÃO AUTOMÁTICA</span><h1>🔔 Avisos e resumos ${isTg() ? 'pelo Telegram' : isMeta() ? 'pelo WhatsApp' : 'por WhatsApp'}</h1>
      <p>Cada lançamento novo ou atualizado gera uma mensagem com os dados, quem lançou, data e hora, a localização (Google Maps e mapa do sistema) e o link que abre o lançamento já em destaque. Gestores podem receber só um <b>resumo organizado</b> no fim do dia, toda semana e no último dia do mês.</p>
      <div class="wa-stats"><span><b>${state.recipients.length}</b> destinatário(s)</span><span><b>${ready}</b> recebendo</span><span>${last ? 'Último envio: <b>' + fmtWhen(last.created_at) + '</b>' : 'Nenhum envio ainda'}</span></div></div>
      <button type="button" class="wa-btn ghost" onclick="openActivityOrHome()">← Voltar</button></header>
    ${state.error ? `<p class="wa-alert">Não foi possível carregar: ${esc(state.error)}</p>` : ''}
    <div class="wa-grid">
      <section class="wa-card"><h2>Destinatários</h2>
        <div class="wa-list">${state.recipients.length ? state.recipients.map(r => `<article class="wa-rec ${r.ativo ? '' : 'is-off'}">
          <div class="wa-rec-main"><strong>${esc(r.nome)}</strong><span class="wa-phone">${esc(formatPhone(r.telefone))}</span>
            <span class="wa-scope">${esc(scopeLabel(r))}</span><span class="wa-mode ${recebeResumo(r) ? 'is-resumo' : ''}">${esc(modoLabel(r))}</span>${isTg() ? `<span class="wa-scope">${r.user_id ? '🔐 Relatórios com o acesso de <b>' + esc(nomeUsuario(loginDe(r) || {display_name: 'um login do site'})) + '</b>' : '📊 Relatórios só dos espaços dos avisos'}</span>` : ''}${statusChip(r)}</div>
          <div class="wa-rec-actions">
            ${isTg() ? `<button type="button" class="wa-btn ${r.telegram_ok ? 'ghost' : 'primary'}" onclick="waTelegram('${r.id}')">📲 ${r.telegram_ok ? 'Reativar Telegram' : 'Link do Telegram'}</button>` : isMeta() ? '' : `<button type="button" class="wa-btn ${r.apikey_ok ? 'ghost' : 'primary'}" onclick="waKey('${r.id}')">🔑 ${r.apikey_ok ? 'Trocar chave' : 'Informar chave'}</button>`}
            <button type="button" class="wa-btn ghost" onclick="waTest('${r.id}')" ${canSend(r) ? '' : 'disabled title="Informe a chave antes"'}>🧪 Enviar teste</button>
            ${recebeResumo(r) && isTg() ? `<button type="button" class="wa-btn ghost" onclick="waTestResumo('${r.id}')" ${r.telegram_ok ? '' : 'disabled title="A pessoa ainda não abriu o bot"'}>🗞️ Testar resumo</button>` : ''}
            <button type="button" class="wa-btn ghost" onclick="waToggle('${r.id}')">${r.ativo ? '⏸ Pausar' : '▶ Ativar'}</button>
            <button type="button" class="wa-btn ghost" onclick="waEdit('${r.id}')">✏️ Editar</button>
            <button type="button" class="wa-btn danger" onclick="waRemove('${r.id}')">🗑 Remover</button>
          </div></article>`).join('') : '<p class="wa-empty">Nenhum destinatário ainda.</p>'}</div>
        <button type="button" class="wa-btn primary wa-add" onclick="waEdit()">＋ Adicionar destinatário</button>
      </section>
      ${isTg() ? `<section class="wa-card wa-how"><h2>Ativar no Telegram (uma vez por pessoa)</h2>
        ${state.telegram?.error ? `<p class="wa-alert">${esc(state.telegram.error)}</p>` : ''}
        <ol><li>Toque em <b>📲 Link do Telegram</b> do destinatário e mande o link para ele (pelo WhatsApp, por exemplo).</li>
          <li>A pessoa abre o link no celular com o Telegram instalado e toca em <b>Iniciar</b>.</li>
          <li>O robô responde “Pronto” e aqui aparece <b>✔ Recebendo no Telegram</b>. Depois use <b>🧪 Enviar teste</b>.</li></ol>
        <p class="wa-note">Serviço gratuito do Telegram${state.telegram?.username ? ` · robô <b>@${esc(state.telegram.username)}</b>` : ''}. Cada link vale uma vez; depois de usado, o sistema cria outro.</p></section>` : isMeta() ? `<section class="wa-card wa-how"><h2>Envio pela API oficial do WhatsApp</h2>
        <p class="wa-note">Os avisos saem pelo número oficial da Prefeitura na Meta. Não é preciso chave por destinatário: basta o WhatsApp com DDD. Cada aviso leva o nome do lançamento e o link para abrir no sistema.</p></section>` : `      <section class="wa-card wa-how"><h2>Ativar um número (uma vez por número)</h2>
        <ol><li><b>Salve o número +34 684 728 023 nos contatos</b> (obrigatório). Depois, no celular que vai receber, toque em <b>Abrir conversa com o robô</b>. A mensagem de autorização já vai escrita: só envie.</li>
          <li>Em até 2 minutos o robô responde com <b>“Your APIKEY is …”</b>. Copie esse número.</li>
          <li>Confira o número na resposta do robô (“Activated for 55…”): muitos números de WhatsApp daqui aparecem <b>sem o 9</b> (ex.: 55 87 7400-5690). O destinatário precisa estar com o número <b>exatamente igual</b>; se for diferente, use ✏️ Editar.</li>
          <li>Aqui, toque em <b>🔑 Informar chave</b> do destinatário, cole e salve. Depois use <b>🧪 Enviar teste</b>.</li></ol>
        <a class="wa-btn whatsapp" href="https://wa.me/${BOT_PHONE}?text=${encodeURIComponent('I allow callmebot to send me messages')}" target="_blank" rel="noopener">💬 Abrir conversa com o robô</a>
        <p class="wa-note">Serviço gratuito CallMeBot, para uso pessoal. Se o robô não responder, confira o número atual na <a href="${BOT_PAGE}" target="_blank" rel="noopener">página oficial</a>. A chave fica guardada no servidor e nunca aparece de novo na tela.</p>
      </section>`}
    </div>
    ${resumosCard()}
    ${isTg() ? roteiroCard() : ''}
    <section class="wa-card"><h2>Prévia da mensagem <small>(com o último lançamento)</small></h2>
      <div class="wa-phone-frame"><div class="wa-bubble"><div id="wa-preview-text">${state.preview ? whatsappHtml(state.preview) : 'Montando a prévia…'}</div><span class="wa-time">agora ✓✓</span></div></div>
      <p class="wa-note">Vários lançamentos seguidos no mesmo grupo (ex.: planilha em lote) viram <b>uma única mensagem-resumo</b>, e edições que não mudam nada visível (ordem, fotos) não geram aviso.</p></section>
    <section class="wa-card"><h2>Histórico de envios <button type="button" class="wa-btn ghost small" onclick="waReload()">↻ Atualizar</button></h2>
      ${state.log.length ? `<ul class="wa-log">${state.log.map(x => { const [cls, label] = LOG_STATUS[x.status] || ['', x.status]; return `<li><details><summary><span class="wa-chip ${cls}">${label}</span><span class="wa-log-title">${esc(x.titulo || '')}</span><small>${esc(x.nome || '')} · ${fmtWhen(x.created_at)}</small></summary>${x.detalhe ? `<p class="wa-note">${esc(x.detalhe)}</p>` : ''}<div class="wa-bubble small">${whatsappHtml(x.mensagem || '')}</div></details></li>`; }).join('')}</ul>` : '<p class="wa-empty">Ainda não houve avisos.</p>'}
    </section></section>`;
  bindResumos();
  bindRoteiro();
}

// 🗺️ Roteiro de visitas da semana da Secretaria da Mulher (Ricardo, 23/12/2026): toda segunda às 7h o Pepe manda pelo
// Telegram o PDF sigiloso com as mulheres acompanhadas a visitar na semana. Aqui se escolhe quem recebe (liga/desliga).
// O bot confere de novo o acesso: só manda para quem tem login ligado com acesso à Secretaria da Mulher.
function roteiroCard() {
  const podem = state.recipients.filter(r => r.user_id), quem = podem.filter(r => r.roteiro_visitas && r.ativo);
  return `<section class="wa-card wa-roteiro" id="wa-roteiro"><h2>🗺️ Roteiro semanal de visitas · Secretaria da Mulher <small>(${quem.length ? 'ligado' : 'desligado'})</small></h2>
    <p class="wa-note">Toda <b>segunda-feira às 7h</b> (Recife) o Pepe manda pelo Telegram um <b>PDF sigiloso</b> com o roteiro das visitas da semana às mulheres acompanhadas: nome, endereço, contato, nº do processo da medida protetiva e a data da visita marcada. São duas listas de até 10 mulheres, <b>zona urbana</b> e <b>zona rural</b> (distritos e sítios), por bairro ou distrito, vencidas primeiro. A qualquer hora também dá para pedir ao Pepe: “roteiro de visitas da semana”.</p>
    ${podem.length ? `<form id="wa-rt-form"><div class="wa-pick-row">${podem.map(r => `<label class="wa-pick"><input type="checkbox" name="rt" value="${esc(r.id)}" ${r.roteiro_visitas ? 'checked' : ''}><span>${esc(r.nome)}${r.ativo ? '' : ' (pausado)'}${r.telegram_ok ? '' : ' · ainda sem Telegram'}</span></label>`).join('')}</div>
      <div class="wa-form-actions"><button type="submit" class="wa-btn primary">💾 Salvar quem recebe</button></div></form>
      <p class="wa-note">🔒 Só recebe quem estiver marcado aqui <b>e</b> tiver o login do site com acesso à Secretaria da Mulher. Para desligar, desmarque todos e salve.</p>`
      : '<p class="wa-empty">Ninguém pode receber ainda: em ✏️ Editar, ligue o destinatário ao login do site dele.</p>'}
  </section>`;
}
function bindRoteiro() {
  const f = document.getElementById('wa-rt-form'); if (!f) return;
  f.onsubmit = async ev => {
    ev.preventDefault();
    const on = new Set([...f.querySelectorAll('[name=rt]:checked')].map(x => x.value));
    const muda = state.recipients.filter(r => r.user_id && !!r.roteiro_visitas !== on.has(String(r.id)));
    if (!muda.length) { toast('Nada mudou.', 'info'); return; }
    for (const r of muda) {
      const {error} = await supabase.from('whatsapp_recipients').update({roteiro_visitas: on.has(String(r.id)), updated_at: new Date().toISOString()}).eq('id', r.id);
      if (error) { toast('Não consegui salvar: ' + error.message, 'error'); return; }
      r.roteiro_visitas = on.has(String(r.id));
    }
    toast(on.size ? `🗺️ Roteiro semanal ligado para ${on.size} pessoa(s).` : 'Roteiro semanal desligado.', 'success');
    render();
  };
}

function resumosCard() {
  const c = state.cfg, quem = state.recipients.filter(r => r.ativo && recebeResumo(r));
  const ultimo = t => state.execs.find(x => x.tipo === t);
  const linha = ([k, label]) => `<div class="wa-sum-row ${c[k + '_ativo'] ? '' : 'is-off'}">
      <label class="wa-check"><input type="checkbox" name="${k}_ativo" ${c[k + '_ativo'] ? 'checked' : ''}><span>${label}</span></label>
      <div class="wa-sum-when">${k === 'semanal' ? `<select name="semanal_dia" aria-label="Dia da semana">${DIAS.map((d, i) => `<option value="${i}" ${Number(c.semanal_dia) === i ? 'selected' : ''}>${d}</option>`).join('')}</select>` : k === 'mensal' ? '<span class="wa-sum-fixed">último dia do mês</span>' : '<span class="wa-sum-fixed">todo dia</span>'}
        <span class="wa-sum-at">às</span><input type="time" name="${k}_hora" value="${esc(hhmm(c[k + '_hora']))}" aria-label="Horário do resumo ${label.split(' ')[1].toLowerCase()}"></div>
      <small class="wa-sum-next">${c[k + '_ativo'] ? 'Próximo: <b>' + esc(proximoEnvio(c, k)) + '</b>' : 'Desligado'}${ultimo(k) ? ` · último: ${fmtWhen(ultimo(k).criado_em)} (${ultimo(k).enviados} enviado${ultimo(k).enviados === 1 ? '' : 's'})` : ''}</small></div>`;
  return `<section class="wa-card wa-sum"><h2>🗞️ Resumos automáticos <small>(horário de Recife)</small></h2>
    <p class="wa-note">Quem está marcado para receber resumos ganha uma mensagem com os <b>números do período</b> (novos, atualizados e concluídos), o movimento por secretaria, os grupos mais movimentados, os lançamentos com <b>prazo vencido</b> e links para abrir cada um. Cada pessoa vê só as secretarias dela.</p>
    <form id="wa-sum-form" class="wa-sum-form">${TIPOS.map(linha).join('')}
      <label class="wa-check"><input type="checkbox" name="enviar_sem_movimento" ${c.enviar_sem_movimento ? 'checked' : ''}><span>Mandar mesmo quando não houver movimento (“dia tranquilo”)</span></label>
      <div class="wa-form-actions"><button type="submit" class="wa-btn primary">💾 Salvar horários</button></div></form>
    <p class="wa-note"><b>${quem.length}</b> pessoa(s) recebem resumos${quem.length ? ': ' + quem.map(r => esc(r.nome)).join(', ') : '. Em ✏️ Editar, escolha “Só os resumos” ou “Cada lançamento e os resumos”.'}</p>
    <div class="wa-sum-preview"><div class="wa-tabs" role="tablist">${TIPOS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${state.resumoTipo === k}" class="wa-tab ${state.resumoTipo === k ? 'is-on' : ''}" onclick="waResumoPrevia('${k}')">${l}</button>`).join('')}</div>
      <div class="wa-phone-frame tg"><div class="wa-bubble"><div id="wa-resumo-text">${state.resumoPrevia ? whatsappHtml(state.resumoPrevia) : 'Toque em um resumo acima para ver a prévia com os lançamentos de agora.'}</div><span class="wa-time">prévia</span></div></div></div>
  </section>`;
}
function bindResumos() {
  const f = document.getElementById('wa-sum-form'); if (!f) return;
  f.onsubmit = async e => {
    e.preventDefault();
    const row = {updated_at: new Date().toISOString(), updated_by: window.S?.user?.displayName || window.S?.user?.email || null};
    for (const [k] of TIPOS) { row[k + '_ativo'] = f[k + '_ativo'].checked; row[k + '_hora'] = f[k + '_hora'].value || CFG_PADRAO[k + '_hora']; }
    row.semanal_dia = Number(f.semanal_dia.value); row.enviar_sem_movimento = f.enviar_sem_movimento.checked;
    const {error} = await supabase.from('aviso_resumos_config').update(row).eq('id', 1);
    if (error) return toast('Não foi possível salvar: ' + error.message, 'error', 8000);
    state.cfg = {...state.cfg, ...row}; render(); loadPreview();
    toast('Horários dos resumos salvos.', 'success');
  };
}

async function open() {
  if (!window.S?.isAdmin) { toast('Somente administradores podem configurar os avisos.', 'error'); return; }
  window.rememberWorkspace?.({kind: 'page', id: 'whatsapp-avisos'});
  const host = document.getElementById('content'); if (host) host.innerHTML = '<div class="wa-page"><p class="wa-empty">Carregando…</p></div>';
  await load(); render(); loadPreview();
}

function modal(title, html, onSave) {
  window.openModal(title, '', `<form id="wa-form" class="wa-form" novalidate>${html}<p class="wa-form-msg" role="alert"></p><div class="wa-form-actions"><button type="button" class="wa-btn ghost" onclick="closeModal()">Cancelar</button><button type="submit" class="wa-btn primary">Salvar</button></div></form>`);
  const form = document.getElementById('wa-form'), msg = form.querySelector('.wa-form-msg');
  form.onsubmit = async e => {
    e.preventDefault(); msg.textContent = '';
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Salvando…';
    try { await onSave(form); window.closeModal(); await load(); render(); loadPreview(); }
    catch (err) { msg.textContent = err.message || String(err); btn.disabled = false; btn.textContent = 'Salvar'; }
  };
  form.querySelector('input')?.focus();
}

window.waEdit = id => {
  const r = state.recipients.find(x => x.id === id) || {nome: '', telefone: '', escopo: 'todos', escopo_id: '', eventos: 'todos', ativo: true, modo: 'cada', resumo_diario: true, resumo_semanal: true, resumo_mensal: true, secretaria_ids: [], grupo_ids: []};
  const S = window.S || {};
  const secs = [...(S.secretarias || [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const groups = [...(S.secs || [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  // Alcance antigo (uma secretaria ou um grupo) aparece já marcado na lista.
  const selS = new Set(lista(r.secretaria_ids).length || lista(r.grupo_ids).length ? lista(r.secretaria_ids) : (r.escopo === 'secretaria' && r.escopo_id ? [r.escopo_id] : []));
  const selG = new Set(lista(r.secretaria_ids).length || lista(r.grupo_ids).length ? lista(r.grupo_ids) : (r.escopo === 'grupo' && r.escopo_id ? [r.escopo_id] : []));
  const alcance = selS.size || selG.size ? (selS.size ? 'secretarias' : 'grupos') : 'todos';
  const modo = r.modo || 'cada';
  const chk = (name, id, label, on) => `<label class="wa-pick"><input type="checkbox" name="${name}" value="${esc(id)}" ${on ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  modal(id ? '✏️ Editar destinatário' : '＋ Novo destinatário', `
    <label>Nome<input name="nome" value="${esc(r.nome)}" required maxlength="80" placeholder="Ex.: Secretário de Infraestrutura"></label>
    <label>${isTg() ? 'Telefone' : 'WhatsApp'} (com DDD)<input name="telefone" inputmode="tel" value="${r.telefone ? esc(formatPhone(r.telefone)) : ''}" required placeholder="(87) 97400-5690"></label>
    ${isTg() ? `<label>Login do site (relatórios pelo Telegram)<select name="user_id"><option value="">Nenhum: só os espaços escolhidos abaixo</option>${usuarios().map(u => `<option value="${esc(u.id)}" ${String(r.user_id || '') === String(u.id) ? 'selected' : ''}>${esc(nomeUsuario(u))}${u.email && u.email !== nomeUsuario(u) ? ' · ' + esc(u.email) : ''}</option>`).join('')}</select>
      <small class="wa-note">Escolha o login desta pessoa no site. O bot passa a usar o acesso dela: ela pede pelo Telegram os relatórios de tudo o que esse login vê no site (contas, frota, extintores…), e só isso.</small></label>` : ''}
    <fieldset class="wa-fs"><legend>Como recebe</legend>
      <label class="wa-radio"><input type="radio" name="modo" value="cada" ${modo === 'cada' ? 'checked' : ''}><span><b>📨 A cada lançamento</b><small>Uma mensagem para cada lançamento novo ou atualizado.</small></span></label>
      <label class="wa-radio"><input type="radio" name="modo" value="resumo" ${modo === 'resumo' ? 'checked' : ''}><span><b>🗞️ Só os resumos</b><small>Ideal para secretários, coordenadores, prefeita e vice: tudo organizado, sem uma mensagem por lançamento.</small></span></label>
      <label class="wa-radio"><input type="radio" name="modo" value="ambos" ${modo === 'ambos' ? 'checked' : ''}><span><b>📨 + 🗞️ Os dois</b><small>Cada lançamento e também os resumos.</small></span></label>
    </fieldset>
    <fieldset class="wa-fs wa-only-resumo"><legend>Quais resumos</legend><div class="wa-pick-row">
      ${TIPOS.map(([k, l]) => chk('resumos', k, l, r['resumo_' + k] !== false)).join('')}</div>
      <small class="wa-note">Os horários ficam no cartão 🗞️ Resumos automáticos.</small></fieldset>
    <label class="wa-only-cada">Quando avisar<select name="eventos"><option value="todos" ${r.eventos === 'todos' ? 'selected' : ''}>Lançamentos novos e atualizações</option><option value="novos" ${r.eventos === 'novos' ? 'selected' : ''}>Somente lançamentos novos</option></select></label>
    <label>De quais lançamentos<select name="escopo"><option value="todos" ${alcance === 'todos' ? 'selected' : ''}>Todos (todas as secretarias)</option><option value="secretarias" ${alcance === 'secretarias' ? 'selected' : ''}>Só das secretarias que eu escolher</option><option value="grupos" ${alcance === 'grupos' ? 'selected' : ''}>Só dos grupos que eu escolher</option></select></label>
    <div class="wa-only" data-for="secretarias"><input type="search" class="wa-filter" placeholder="🔎 Procurar secretaria" aria-label="Procurar secretaria"><div class="wa-pick-list">${secs.map(x => chk('secretaria', x.id, x.name, selS.has(x.id))).join('')}</div></div>
    <div class="wa-only" data-for="grupos"><input type="search" class="wa-filter" placeholder="🔎 Procurar grupo" aria-label="Procurar grupo"><div class="wa-pick-list">${groups.map(x => chk('grupo', x.id, x.name, selG.has(x.id))).join('')}</div></div>`, async form => {
    const nome = form.nome.value.trim(), telefone = normalizePhone(form.telefone.value), alc = form.escopo.value;
    const modoSel = form.querySelector('[name=modo]:checked')?.value || 'cada';
    if (!nome) throw new Error('Informe o nome.');
    if (!telefone) throw new Error((isTg() ? 'Telefone' : 'WhatsApp') + ' inválido. Use DDD + número, ex.: (87) 97400-5690.');
    const marcados = n => [...form.querySelectorAll(`[name=${n}]:checked`)].map(x => x.value);
    const sIds = alc === 'secretarias' ? marcados('secretaria') : [], gIds = alc === 'grupos' ? marcados('grupo') : [];
    if (alc === 'secretarias' && !sIds.length) throw new Error('Marque pelo menos uma secretaria.');
    if (alc === 'grupos' && !gIds.length) throw new Error('Marque pelo menos um grupo.');
    const res = marcados('resumos');
    if (modoSel !== 'cada' && !res.length) throw new Error('Marque pelo menos um resumo (diário, semanal ou mensal).');
    // Uma secretaria ou um grupo também vai no alcance antigo, para quem ainda lê só escopo/escopo_id.
    const um = sIds.length + gIds.length === 1;
    const row = {nome, telefone, eventos: form.eventos.value, modo: modoSel, secretaria_ids: sIds, grupo_ids: gIds,
      escopo: um ? (sIds.length ? 'secretaria' : 'grupo') : 'todos', escopo_id: um ? (sIds[0] || gIds[0]) : null,
      resumo_diario: res.includes('diario'), resumo_semanal: res.includes('semanal'), resumo_mensal: res.includes('mensal')};
    if (form.user_id) row.user_id = form.user_id.value || null;
    const {error} = id ? await supabase.from('whatsapp_recipients').update({...row, updated_at: new Date().toISOString()}).eq('id', id) : await supabase.from('whatsapp_recipients').insert({...row, ativo: true});
    if (error) throw new Error(error.message);
    toast(id ? 'Destinatário atualizado.' : (isTg() ? 'Destinatário adicionado. Agora mande o link do Telegram para a pessoa.' : 'Destinatário adicionado. Agora informe a chave de ativação.'), 'success');
  });
  const form = document.getElementById('wa-form');
  const sync = () => {
    form.querySelectorAll('.wa-only').forEach(el => { el.hidden = el.dataset.for !== form.escopo.value; });
    const m = form.querySelector('[name=modo]:checked')?.value || 'cada';
    form.querySelectorAll('.wa-only-resumo').forEach(el => { el.hidden = m === 'cada'; });
    form.querySelectorAll('.wa-only-cada').forEach(el => { el.hidden = m === 'resumo'; });
  };
  form.escopo.onchange = sync; form.querySelectorAll('[name=modo]').forEach(x => { x.onchange = sync; }); sync();
  form.querySelectorAll('.wa-filter').forEach(inp => { inp.oninput = () => { const q = inp.value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); inp.nextElementSibling.querySelectorAll('.wa-pick').forEach(l => { l.hidden = !!q && !l.textContent.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(q); }); }; });
};

window.waKey = id => {
  const r = state.recipients.find(x => x.id === id); if (!r) return;
  modal('🔑 Chave de ativação', `<p class="wa-note">Cole a chave que o robô CallMeBot enviou para <b>${esc(formatPhone(r.telefone))}</b> (“Your APIKEY is …”).</p>
    <label>Chave (APIKEY)<input name="apikey" inputmode="numeric" autocomplete="off" required placeholder="Ex.: 1234567"></label>`, async form => {
    const apikey = form.apikey.value.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(apikey)) throw new Error('Chave inválida. Copie só o número enviado pelo robô.');
    const {error} = await supabase.from('whatsapp_recipients').update({apikey, updated_at: new Date().toISOString()}).eq('id', id);
    if (error) throw new Error(error.message);
    toast('Chave salva. Toque em “Enviar teste” para conferir.', 'success', 6000);
  });
};

window.waTelegram = id => {
  const r = state.recipients.find(x => x.id === id); if (!r) return;
  const link = tgLink(r);
  if (!link) return toast(state.telegram?.error || 'O robô do Telegram ainda não está configurado.', 'error', 8000);
  // No Telegram o link vai à parte (o próprio Telegram junta link e texto na mensagem).
  const conviteTg = `Olá, ${r.nome}! Para receber os avisos do Gestão de Atividades da Prefeitura de Sertânia aqui no Telegram, abra o link acima e toque em Iniciar.`;
  const convite = `Olá, ${r.nome}! Para receber os avisos do Gestão de Atividades da Prefeitura de Sertânia no Telegram, abra este link e toque em Iniciar: ${link}`;
  window.openModal('📲 Link do Telegram', '', `<div class="wa-form"><p class="wa-note">Mande este link para <b>${esc(r.nome)}</b>. Ao abrir e tocar em <b>Iniciar</b>, a pessoa passa a receber os avisos.</p>
    <label>Link de ativação<input readonly value="${esc(link)}" onclick="this.select()"></label>
    <div class="wa-form-actions"><button type="button" class="wa-btn ghost" onclick="navigator.clipboard?.writeText(${esc(JSON.stringify(link))}).then(()=>window.toast?.('Link copiado.','success'))">📋 Copiar</button>
    <div class="wa-envio"><a class="wa-btn whatsapp" href="https://wa.me/${esc(r.telefone)}?text=${encodeURIComponent(convite)}" target="_blank" rel="noopener">💬 Mandar pelo WhatsApp</a>
    <a class="wa-btn telegram" href="https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(conviteTg)}" target="_blank" rel="noopener">✈️ Mandar pelo Telegram</a></div>
    <p class="wa-note">No Telegram, escolha <b>${esc(r.nome)}</b> na lista de conversas e toque em Enviar.</p></div></div>`);
};

window.waTest = async id => {
  toast('Enviando teste…', 'info', 4000);
  const {data, error} = await supabase.functions.invoke('whatsapp-notify', {body: {action: 'test', recipient_id: id}});
  if (error || !data?.ok) {
    let detail = data?.detail;
    try { detail ||= (await error?.context?.json?.())?.detail; } catch { /* resposta sem corpo */ }
    toast('O teste não foi entregue: ' + (detail || error?.message || 'erro desconhecido'), 'error', 9000);
  } else toast(`Teste enviado! Confira o ${isTg() ? 'Telegram' : 'WhatsApp'}.`, 'success', 6000);
  await load(); render(); loadPreview();
};

window.waResumoPrevia = async tipo => {
  state.resumoTipo = tipo; state.resumoPrevia = 'Montando a prévia…'; render();
  const {data, error} = await supabase.functions.invoke('avisos-resumos', {body: {action: 'preview', tipo}});
  state.resumoPrevia = error || !data?.ok ? 'Não foi possível montar a prévia agora.' : (data.text || '');
  const box = document.getElementById('wa-resumo-text'); if (box) box.innerHTML = whatsappHtml(state.resumoPrevia);
};

window.waTestResumo = async id => {
  const tipo = state.resumoTipo || 'diario';
  toast('Enviando um resumo de teste…', 'info', 4000);
  const {data, error} = await supabase.functions.invoke('avisos-resumos', {body: {action: 'test', recipient_id: id, tipo}});
  if (error || !data?.ok) {
    let detail = data?.detail;
    try { detail ||= (await error?.context?.json?.())?.detail; } catch { /* resposta sem corpo */ }
    toast('O resumo de teste não foi entregue: ' + (detail || error?.message || 'erro desconhecido'), 'error', 9000);
  } else toast('Resumo de teste enviado! Confira o Telegram.', 'success', 6000);
  await load(); render(); loadPreview();
};

window.waToggle = async id => {
  const r = state.recipients.find(x => x.id === id); if (!r) return;
  const {error} = await supabase.from('whatsapp_recipients').update({ativo: !r.ativo, updated_at: new Date().toISOString()}).eq('id', id);
  if (error) return toast(error.message, 'error');
  toast(r.ativo ? 'Avisos pausados para ' + r.nome + '.' : 'Avisos reativados para ' + r.nome + '.', 'success');
  await load(); render(); loadPreview();
};

window.waRemove = async id => {
  const r = state.recipients.find(x => x.id === id); if (!r) return;
  if (!confirm(`Remover ${r.nome} dos avisos${isTg() ? ' pelo Telegram' : ' por WhatsApp'}?`)) return;
  const {error} = await supabase.from('whatsapp_recipients').delete().eq('id', id);
  if (error) return toast(error.message, 'error');
  toast('Destinatário removido.', 'success'); await load(); render(); loadPreview();
};
window.waReload = async () => { await load(); render(); loadPreview(); };
window.openActivityOrHome = () => window.setView?.('mod');

window.workspacePages = window.workspacePages || {};
window.workspacePages['whatsapp-avisos'] = open;
window.openWhatsappAvisos = open;
