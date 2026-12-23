// 🟣 SALA LILÁS · Secretaria da Mulher (pedido do Ricardo, 15/12/2026)
// Card de lançamentos "SALA LILÁS" (grupo com extra_fields.sala_lilas = 1) com três abas:
//  • 📋 Notificações compulsórias: ficha que a enfermagem/médicos preenchem (modelo da ficha SINAN de violência
//    interpessoal/autoprovocada) = item do grupo. Nº SINAN, situação (Registrada → Conferida → Encaminhada), anexos, PDF.
//  • ➡️ Encaminhamentos: cada encaminhamento = subitem da notificação, para uma secretaria do sistema.
//  • ✉️ E-mails das secretarias: e-mails que recebem o aviso. O aviso sai sozinho por e-mail (função sala-lilas-email)
//    só quando o envio automático estiver LIGADO (sala_lilas_config.envio_auto); desligado, o encaminhamento fica registrado.
// O e-mail nunca leva dados da pessoa atendida: só protocolo, serviço solicitado e o link do sistema (com login).
// Quem vê: administradores e logins com acesso à Secretaria da Mulher (RLS dos itens + pms_sala_lilas_pode()).
// O PEPE (site e Telegram) conhece este módulo: js/pepe-telas.js (id salalilas) e js/ajuda-robo.js.
import {supabase} from '../supabase_compat.js?v=1c60d3c0';
import {drawCompactHeader, drawSituacao, pdfSafe, safePdf} from './pdf-records.js?v=71d7bd18';
import {tabelaCompacta} from './pdf-tabela.js?v=795b600c';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const S = () => window.S || {};
const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
const flag = (g, k) => { const e = ef(g); return Number(g?.[k] ?? e[k]) === 1 || g?.[k] === true || e[k] === true; };
const groupOf = id => (S().secs || []).find(s => s.id === id);
const val = (r, k) => { const v = window._efv ? window._efv(r, k) : (r?.[k] ?? ef(r)[k]); return v == null ? '' : v; };
const arr = v => Array.isArray(v) ? v : String(v || '').split(/\s*,\s*/).filter(Boolean);
const pad = n => String(n).padStart(2, '0');
const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v || ''); };
const idade = nasc => { const m = String(nasc || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const h = new Date(), n = new Date(+m[1], +m[2] - 1, +m[3]); let a = h.getFullYear() - n.getFullYear(); if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) a--; return a >= 0 && a < 130 ? a : null; };
const can = g => S().isAdmin || window.userCanGroup?.(g, 'editar');
// excluir = poder editar a Sala Lilás e ter permissão de excluir lançamentos (vai para a lixeira, dá para restaurar)
const podeExcluir = g => can(g) && (S().isAdmin || window.userCanDeleteItems?.() !== false);
const toast = (m, t, ms) => window.toast?.(m, t, ms);

const isSala = g => flag(g, 'sala_lilas');
window.isSalaLilasGroup = isSala;

// ── ficha (modelo SINAN v5: violência interpessoal/autoprovocada), 7 passos curtos para o celular ──
const SNI = ['Sim', 'Não', 'Ignorado'];
const SITUACOES = ['Registrada', 'Conferida', 'Encaminhada'];
const SIT_ICO = {Registrada: '📝', Conferida: '🔎', Encaminhada: '➡️'};
const FICHA = [
  {passo: 'Notificação', ico: '🏥', campos: [
    {k: 'Data da notificação', t: 'date', hoje: true},
    {k: 'Nº da notificação no SINAN', t: 'text', mode: 'numeric', dica: 'Número gerado no SINAN (pode completar depois)'},
    {k: 'Unidade notificadora', t: 'pills', o: ['Unidade de Saúde', 'Hospital', 'Sala Lilás / Centro de Atendimento à Mulher', 'Assistência Social', 'Estabelecimento de Ensino', 'Conselho Tutelar', 'Outra']},
    {k: 'Nome da unidade', t: 'text'},
    {k: 'Data da ocorrência', t: 'date'}, {k: 'Hora da ocorrência', t: 'time'},
    {k: 'Chegou acompanhada por', t: 'pills', o: ['Polícia Militar', 'Guarda Municipal', 'Veio espontaneamente', 'Familiar ou conhecido', 'Conselho Tutelar', 'Outro']},
    {k: 'Nome de quem acompanhou', t: 'text', se: ['Chegou acompanhada por', 'Polícia Militar|Guarda Municipal|Familiar ou conhecido|Conselho Tutelar|Outro']},
    {k: 'Telefone de quem acompanhou', t: 'text', mode: 'tel', se: ['Chegou acompanhada por', 'Polícia Militar|Guarda Municipal|Familiar ou conhecido|Conselho Tutelar|Outro']},
  ]},
  {passo: 'Pessoa atendida', ico: '👤', campos: [
    {k: 'Nome social', t: 'text'}, {k: 'Data de nascimento', t: 'date'},
    {k: 'Sexo', t: 'pills', o: ['Feminino', 'Masculino', 'Ignorado']},
    {k: 'Gestante', t: 'pills', o: ['1º trimestre', '2º trimestre', '3º trimestre', 'Idade gestacional ignorada', 'Não', 'Não se aplica', 'Ignorado']},
    {k: 'Raça / cor', t: 'pills', o: ['Branca', 'Preta', 'Parda', 'Amarela', 'Indígena', 'Ignorado']},
    {k: 'Escolaridade', t: 'select', o: ['Analfabeta', 'Fundamental incompleto', 'Fundamental completo', 'Médio incompleto', 'Médio completo', 'Superior incompleto', 'Superior completo', 'Não se aplica', 'Ignorado']},
    {k: 'Cartão SUS', t: 'text', mode: 'numeric'}, {k: 'Nome da mãe', t: 'text'}, {k: 'Ocupação', t: 'text'},
    {k: 'Situação conjugal', t: 'select', o: ['Solteira(o)', 'Casada(o) / união consensual', 'Viúva(o)', 'Separada(o)', 'Não se aplica', 'Ignorado']},
    {k: 'Orientação sexual', t: 'select', o: ['Heterossexual', 'Homossexual (gay / lésbica)', 'Bissexual', 'Não se aplica', 'Ignorado']},
    {k: 'Identidade de gênero', t: 'select', o: ['Mulher cisgênero', 'Homem cisgênero', 'Travesti', 'Mulher transexual', 'Homem transexual', 'Não se aplica', 'Ignorado']},
    {k: 'Possui deficiência ou transtorno', t: 'pills', o: SNI},
    {k: 'Qual deficiência ou transtorno', t: 'multi', o: ['Física', 'Intelectual', 'Visual', 'Auditiva', 'Transtorno mental', 'Transtorno de comportamento', 'Outra'], se: ['Possui deficiência ou transtorno', 'Sim']},
  ]},
  {passo: 'Residência', ico: '🏠', campos: [
    {k: 'Município de residência', t: 'text', padrao: 'Sertânia'}, {k: 'Bairro / localidade', t: 'bairro', rot: '📍 Bairro ou distrito *'},
    {k: 'Endereço (rua e número)', t: 'text', full: true}, {k: 'Zona', t: 'pills', o: ['Urbana', 'Rural', 'Periurbana', 'Ignorado']},
    {k: 'Telefone', t: 'text', mode: 'tel'}, {k: 'Ponto de referência', t: 'text'},
  ]},
  {passo: 'Violência', ico: '⚠️', campos: [
    {k: 'Local de ocorrência', t: 'select', o: ['Residência', 'Habitação coletiva', 'Escola', 'Local de prática esportiva', 'Bar ou similar', 'Via pública', 'Comércio / serviços', 'Indústria / construção', 'Outro', 'Ignorado']},
    {k: 'Ocorreu outras vezes', t: 'pills', o: SNI}, {k: 'Lesão autoprovocada', t: 'pills', o: SNI},
    {k: 'Tipo de violência', t: 'multi', o: ['Física', 'Psicológica / moral', 'Sexual', 'Financeira / econômica', 'Tortura', 'Tráfico de seres humanos', 'Negligência / abandono', 'Trabalho infantil', 'Intervenção legal', 'Outra']},
    {k: 'Meio de agressão', t: 'multi', o: ['Força corporal / espancamento', 'Enforcamento', 'Objeto contundente', 'Objeto perfurocortante', 'Substância / objeto quente', 'Envenenamento / intoxicação', 'Arma de fogo', 'Ameaça', 'Outro']},
    {k: 'Violência sexual', t: 'multi', o: ['Assédio sexual', 'Estupro', 'Exploração sexual', 'Pornografia infantil', 'Outra'], se: ['Tipo de violência', 'Sexual']},
    {k: 'Procedimentos realizados', t: 'multi', o: ['Profilaxia IST', 'Profilaxia HIV', 'Profilaxia hepatite B', 'Coleta de sangue', 'Coleta de sêmen', 'Coleta de secreção vaginal', 'Contracepção de emergência', 'Aborto previsto em lei'], se: ['Tipo de violência', 'Sexual']},
    {k: 'Motivação', t: 'select', o: ['Sexismo', 'LGBTfobia', 'Racismo', 'Intolerância religiosa', 'Xenofobia', 'Conflito geracional', 'Situação de rua', 'Deficiência', 'Outra', 'Não se aplica', 'Ignorado']},
  ]},
  {passo: 'Provável autor', ico: '🧍', campos: [
    {k: 'Número de envolvidos', t: 'pills', o: ['Um', 'Dois ou mais', 'Ignorado']},
    {k: 'Vínculo com a pessoa atendida', t: 'multi', o: ['Cônjuge', 'Ex-cônjuge', 'Namorado(a)', 'Ex-namorado(a)', 'Pai', 'Mãe', 'Padrasto', 'Madrasta', 'Filho(a)', 'Irmão(ã)', 'Amigo(a) / conhecido(a)', 'Desconhecido(a)', 'Cuidador(a)', 'Patrão / chefe', 'Relação institucional', 'Policial / agente da lei', 'Própria pessoa', 'Outro']},
    {k: 'Sexo do provável autor', t: 'pills', o: ['Masculino', 'Feminino', 'Ambos', 'Ignorado']},
    {k: 'Suspeita de uso de álcool', t: 'pills', o: SNI},
    {k: 'Ciclo de vida do provável autor', t: 'select', o: ['Criança (0 a 9 anos)', 'Adolescente (10 a 19 anos)', 'Jovem (20 a 24 anos)', 'Adulto (25 a 59 anos)', 'Idoso (60 anos ou mais)', 'Ignorado']},
  ]},
  {passo: 'Encaminhamento (SINAN)', ico: '🧭', campos: [
    {k: 'Encaminhamentos indicados na ficha', t: 'multi', o: ['Rede da Assistência Social', 'Rede da Saúde', 'Rede da Educação', 'Rede de Atendimento à Mulher', 'Conselho Tutelar', 'Conselho do Idoso', 'Centro de Referência dos Direitos Humanos', 'Delegacia de Atendimento à Mulher', 'Outras delegacias', 'Ministério Público', 'Defensoria Pública', 'Justiça da Infância e Juventude']},
    {k: 'Violência relacionada ao trabalho', t: 'pills', o: SNI},
    {k: 'Informações complementares', t: 'textarea'},
  ]},
  {passo: 'Quem preencheu', ico: '✍️', campos: [
    {k: 'Profissional que notificou', t: 'text'},
    {k: 'Função', t: 'pills', o: ['Enfermeira(o)', 'Médica(o)', 'Técnica(o) de enfermagem', 'Assistente social', 'Psicóloga(o)', 'Outra']},
    {k: 'Unidade do profissional', t: 'text'},
    {k: 'Situação da notificação', t: 'pills', o: SITUACOES},
  ]},
];
const SERVICOS = ['Acolhimento e acompanhamento', 'Atendimento psicológico', 'Atendimento de saúde', 'Benefício / assistência social', 'Vaga escolar / creche', 'Abrigamento', 'Orientação jurídica', 'Outro'];
const ENC = [
  {k: 'Serviço solicitado', t: 'pills', o: SERVICOS},
  {k: 'Data do encaminhamento', t: 'date', hoje: true},
  {k: 'Prazo para retorno', t: 'date'},
  {k: 'Situação do encaminhamento', t: 'pills', o: ['Aguardando retorno', 'Atendido pela secretaria', 'Sem retorno']},
  {k: 'Observação interna', t: 'textarea', dica: 'Fica só no sistema: não vai no e-mail'},
];
const ENVIO = {registrado: ['🗂️', 'Registrado (envio automático desligado)', 'calm'], pendente: ['⏳', 'Na fila: o e-mail sai sozinho', 'amber'], enviando: ['⏳', 'Enviando', 'amber'], enviado: ['✅', 'E-mail enviado', 'ok'], falhou: ['⚠️', 'E-mail não saiu', 'red'], sem_email: ['⏳', 'Esperando o e-mail da secretaria: sai sozinho quando cadastrar', 'amber'], cancelado: ['🚫', 'Aviso cancelado (encaminhamento excluído)', 'calm']};

// ── peças de formulário (mesmo visual da ficha das mulheres: classes mu-*) ──
const fid = k => 'sl-' + norm(k).replace(/[^a-z0-9]+/g, '-');
function input(c, v) {
  const id = fid(c.k), dk = `data-mk="${esc(c.k)}"`;
  if (c.t === 'pills') return `<div class="mu-pills" role="radiogroup" aria-label="${esc(c.k)}" ${dk} data-t="pills">${c.o.map(o => `<label><input type="radio" name="${id}" value="${esc(o)}" ${String(v) === o ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
  if (c.t === 'multi') { const set = new Set(arr(v)); return `<div class="mu-pills is-multi" role="group" aria-label="${esc(c.k)}" ${dk} data-t="multi">${c.o.map(o => `<label><input type="checkbox" value="${esc(o)}" ${set.has(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`; }
  if (c.t === 'select') return `<select id="${id}" ${dk}><option value="">—</option>${c.o.map(o => `<option ${String(v) === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (c.t === 'textarea') return `<textarea id="${id}" ${dk} rows="3" ${c.dica ? `placeholder="${esc(c.dica)}"` : ''}>${esc(v)}</textarea>`;
  // 📍 bairro ou distrito: lista com busca e obrigatório (js/mulher-bairros.js, 23/12/2026)
  if (c.t === 'bairro') return `<input id="${id}" ${dk} type="text" data-mb="1" data-mb-req="1" autocomplete="off" value="${esc(window.mbPadronizar?.(v) || v)}" placeholder="Toque e escolha o bairro, distrito ou povoado">`;
  const tipo = c.t === 'date' ? 'date' : c.t === 'time' ? 'time' : c.mode === 'tel' ? 'tel' : 'text';
  return `<input id="${id}" ${dk} type="${tipo}" ${c.mode && c.mode !== 'tel' ? `inputmode="${c.mode}"` : ''} value="${esc(v)}" ${c.dica ? `placeholder="${esc(c.dica)}"` : ''}>`;
}
const field = (c, v) => { const tag = c.t === 'pills' || c.t === 'multi' ? 'div' : 'label'; return `<${tag} class="mu-f ${c.full || c.t === 'multi' || c.t === 'textarea' || c.t === 'pills' && c.o.length > 4 ? 'is-full' : ''}" ${c.se ? `data-se="${esc(c.se[0])}" data-se-v="${esc(c.se[1])}"` : ''}><span>${esc(c.rot || c.k)}</span>${input(c, v)}</${tag}>`; };
function collect(root) {
  const out = {};
  root.querySelectorAll('[data-mk]').forEach(el => {
    if (el.closest('[hidden][data-se]')) return; // campo condicional escondido não grava
    const k = el.dataset.mk;
    if (el.dataset.t === 'pills') out[k] = el.querySelector('input:checked')?.value || '';
    else if (el.dataset.t === 'multi') out[k] = [...el.querySelectorAll('input:checked')].map(i => i.value);
    else out[k] = el.value.trim();
  });
  return out;
}
// condicional que entende pílula, lista e múltipla escolha (ex.: "Violência sexual" só quando "Sexual" está marcado)
function bindConditional(root) {
  const upd = () => root.querySelectorAll('[data-se]').forEach(l => {
    const src = root.querySelector(`[data-mk="${CSS.escape(l.dataset.se)}"]`);
    const cur = src?.dataset.t === 'multi' ? [...src.querySelectorAll('input:checked')].map(i => i.value) : [src?.querySelector('input:checked')?.value ?? src?.value];
    const ok = String(l.dataset.seV).split('|');
    l.hidden = !cur.some(v => ok.includes(v));
  });
  root.addEventListener('change', upd); upd();
}
const limpar = o => Object.fromEntries(Object.entries(o).filter(([, v]) => Array.isArray(v) ? v.length : v !== '' && v != null));

// ── dados ──
const notificacoes = gid => (S().items || []).filter(i => i.atividade_id === gid)
  .sort((a, b) => String(val(b, 'Data da notificação') || b.created_at || '').localeCompare(String(val(a, 'Data da notificação') || a.created_at || '')));
const encaminhamentos = item => (S().subitems || []).filter(s => s.item_id === item.id)
  .sort((a, b) => String(val(b, 'Data do encaminhamento') || b.created_at || '').localeCompare(String(val(a, 'Data do encaminhamento') || a.created_at || '')));
const situacao = n => SITUACOES.includes(val(n, 'Situação da notificação')) ? val(n, 'Situação da notificação') : 'Registrada';
const secretarias = () => (S().secretarias || []).slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
const secNome = id => (S().secretarias || []).find(s => s.id === id)?.name || '';
const resumoViolencia = n => arr(val(n, 'Tipo de violência')).join(', ');

const st = {};
const cache = {envios: {}, destinos: {}, config: null, smtp: null, carregado: 0};
// aviso quando o envio está ligado mas o e-mail remetente do site ainda não foi configurado (os avisos esperam na fila)
const avisoSmtp = () => cache.config?.envio_auto && cache.smtp === false ? `<p class="sl-auto is-warn">⚠️ Falta configurar o e-mail que envia os avisos (Usuários e acessos › ✉️ E-mail para “Esqueci minha senha”). Até lá os avisos ficam na fila e saem sozinhos depois.</p>` : '';
async function carregarApoio(force) {
  if (!force && Date.now() - cache.carregado < 20000) return;
  const [e, d, c, m] = await Promise.all([
    supabase.from('sala_lilas_envios').select('encaminhamento_id,protocolo,situacao,emails,erro,enviado_em,secretaria_id,secretaria_nome,created_at'),
    supabase.from('sala_lilas_destinos').select('secretaria_id,emails,updated_by_name,updated_at'),
    supabase.from('sala_lilas_config').select('envio_auto,contato_retorno').eq('id', 1).maybeSingle(),
    supabase.rpc('pms_sala_lilas_smtp_ok'),
  ]);
  cache.envios = Object.fromEntries((e.data || []).map(x => [x.encaminhamento_id, x]));
  cache.destinos = Object.fromEntries((d.data || []).map(x => [x.secretaria_id, x]));
  cache.config = c.data || {envio_auto: false, contato_retorno: 'Secretaria da Mulher de Sertânia'};
  cache.smtp = m.error ? null : !!m.data; // null = não deu para saber
  cache.carregado = Date.now();
}

// ════════════ TELA ════════════
window.renderSalaLilas = async function (gid) {
  const s = st[gid] ||= {tab: 'not', q: '', f: 'todas', ef: 'todos'};
  desenhar(gid);
  try { await carregarApoio(); } catch { /* a tela funciona sem o apoio */ }
  if (document.querySelector(`.sl[data-gid="${CSS.escape(gid)}"]`)) desenhar(gid);
  void s;
};

function desenhar(gid) {
  const g = groupOf(gid), s = st[gid], list = notificacoes(gid);
  const cont = {Registrada: 0, Conferida: 0, Encaminhada: 0}; list.forEach(n => cont[situacao(n)]++);
  const encs = list.flatMap(n => encaminhamentos(n).map(e => ({e, n})));
  const auto = cache.config?.envio_auto;
  const nome = String(S().me?.display_name || '').split(/\s+/)[0];
  const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const tab = (id, ico, t, n) => `<button type="button" role="tab" aria-selected="${s.tab === id}" class="${s.tab === id ? 'on' : ''}" onclick="slAba('${gid}','${id}')">${ico} ${t}${n != null ? ` <b>${n}</b>` : ''}</button>`;
  let corpo = '';
  if (s.tab === 'not') corpo = telaNotificacoes(gid, g, list, cont);
  else if (s.tab === 'enc') corpo = telaEncaminhamentos(gid, encs);
  else corpo = telaEmails(gid);
  window.setC(`<div class="mu sl" data-gid="${esc(gid)}">
    <section class="mu-hero sl-hero"><div><span class="mu-hello">${saud}${nome ? ', ' + esc(nome) : ''} 🟣</span>
      <h2>Sala Lilás</h2>
      <p>${list.length ? `${list.length} notificaç${list.length === 1 ? 'ão' : 'ões'} compulsória${list.length === 1 ? '' : 's'} · ${cont.Registrada} a conferir · ${encs.length} encaminhamento${encs.length === 1 ? '' : 's'}` : 'Aqui ficam as fichas de notificação compulsória (SINAN) e os encaminhamentos para as secretarias.'}</p>
      <p class="sl-auto ${auto ? 'is-on' : 'is-off'}">${auto ? '✉️ Envio automático de e-mails ligado' : '✉️ Envio automático de e-mails desligado: os encaminhamentos ficam registrados'}</p>${avisoSmtp()}</div>
      ${can(g) ? `<button type="button" class="mu-cta" onclick="slFicha('${gid}')">＋ Nova notificação</button>` : ''}</section>
    <nav class="mu-tabs sl-tabs" role="tablist" aria-label="Sala Lilás">${tab('not', '📋', 'Notificações compulsórias', list.length)}${tab('enc', '➡️', 'Encaminhamentos', encs.length)}${tab('mail', '✉️', 'E-mails das secretarias')}</nav>
    ${corpo}
  </div>`);
  const b = document.getElementById('sl-busca'); if (s.focus && b) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); s.focus = false; }
}
window.slAba = (gid, t) => { st[gid].tab = t; desenhar(gid); };

function filtrar(gid, list) {
  const s = st[gid];
  return list.filter(n => (s.f === 'todas' || situacao(n) === s.f)
    && (!s.q || norm([n.description, val(n, 'Nome social'), val(n, 'Nº da notificação no SINAN'), val(n, 'Bairro / localidade'), resumoViolencia(n), val(n, 'Chegou acompanhada por'), val(n, 'Profissional que notificou')].join(' ')).includes(norm(s.q))));
}
function telaNotificacoes(gid, g, list, cont) {
  const s = st[gid], vis = filtrar(gid, list);
  const kpi = (cls, ico, l, v, f) => `<button type="button" class="mu-kpi ${cls} ${s.f === f ? 'on' : ''}" onclick="slFiltro('${gid}','${f}')"><span aria-hidden="true">${ico}</span><b>${v}</b><small>${l}</small></button>`;
  return `<div class="mu-kpis">${kpi('', '📋', 'notificações', list.length, 'todas')}${kpi('is-amber', '📝', 'registradas (a conferir)', cont.Registrada, 'Registrada')}${kpi('is-teal', '🔎', 'conferidas', cont.Conferida, 'Conferida')}${kpi('is-calm', '➡️', 'encaminhadas', cont.Encaminhada, 'Encaminhada')}</div>
    <div class="mu-tools"><input type="search" id="sl-busca" value="${esc(s.q)}" placeholder="🔍 Buscar por nome, nº SINAN, bairro, violência…" aria-label="Buscar notificação" oninput="slBusca('${gid}',this.value)"><span class="mu-count">${vis.length} de ${list.length}</span>
      <button type="button" class="btn-action" onclick="slPdfLista('${gid}')">📄 PDF da lista</button></div>
    <section class="mu-list">${vis.map(n => linha(gid, g, n)).join('') || `<p class="mu-empty">${list.length ? 'Nenhuma notificação com esse filtro.' : '🟣 Ainda não há notificações. Toque em “＋ Nova notificação”: a ficha tem 7 passos curtos.'}</p>`}</section>`;
}
function linha(gid, g, n) {
  const a = idade(val(n, 'Data de nascimento')), sit = situacao(n), encs = encaminhamentos(n);
  return `<article class="mu-row sl-row" data-id="${esc(n.id)}">
    <button type="button" class="mu-row-main" onclick="slVer('${gid}','${esc(n.id)}')">
      <span class="mu-av sl-av" aria-hidden="true">${SIT_ICO[sit]}</span>
      <span class="mu-row-txt"><b>${esc(n.description || 'Sem nome')}${val(n, 'Nome social') ? ` <i>(${esc(val(n, 'Nome social'))})</i>` : ''}</b>
        <small>${[dBR(val(n, 'Data da notificação') || n.created_at), a != null ? a + ' anos' : '', resumoViolencia(n), val(n, 'Chegou acompanhada por')].filter(Boolean).map(esc).join(' · ') || 'Ficha sem detalhes ainda'}</small></span>
      <span class="mu-chips"><em class="sl-sit sl-sit-${norm(sit)}">${SIT_ICO[sit]} ${esc(sit)}</em>${val(n, 'Nº da notificação no SINAN') ? `<em class="c-oc">SINAN ${esc(val(n, 'Nº da notificação no SINAN'))}</em>` : '<em class="c-oc">sem nº SINAN</em>'}${encs.length ? `<em class="c-oc">➡️ ${encs.map(e => esc(val(e, 'Secretaria de destino'))).join(', ')}</em>` : ''}</span>
    </button>
    ${can(g) ? `<button type="button" class="mu-row-add" onclick="slEncaminhar('${gid}','${esc(n.id)}')" title="Encaminhar para uma secretaria">➡️ Encaminhar</button>` : ''}
    ${podeExcluir(g) ? `<button type="button" class="mu-row-add sl-del" onclick="slExcluir('${gid}','${esc(n.id)}')" title="Excluir esta notificação" aria-label="Excluir a notificação de ${esc(n.description || 'sem nome')}">🗑️ Excluir</button>` : ''}
  </article>`;
}
window.slFiltro = (gid, f) => { st[gid].f = st[gid].f === f && f !== 'todas' ? 'todas' : f; desenhar(gid); };
let buscaT; window.slBusca = (gid, q) => { clearTimeout(buscaT); buscaT = setTimeout(() => { st[gid].q = q; st[gid].focus = true; desenhar(gid); }, 220); };

function chipEnvio(e) {
  const v = cache.envios[e.id], k = v?.situacao || 'registrado', [ico, txt, tom] = ENVIO[k] || ENVIO.registrado;
  return `<em class="sl-env sl-env-${tom}" title="${esc(v?.erro || (v?.emails || []).join(', '))}">${ico} ${esc(txt)}${v?.protocolo ? ` · ${esc(v.protocolo)}` : ''}</em>`;
}
function telaEncaminhamentos(gid, encs) {
  const s = st[gid], g = groupOf(gid);
  const vis = encs.filter(({e}) => s.ef === 'todos' || (cache.envios[e.id]?.situacao || 'registrado') === s.ef || s.ef === 'aguardando' && val(e, 'Situação do encaminhamento') !== 'Atendido pela secretaria');
  const f = (id, t) => `<button type="button" class="${s.ef === id ? 'on' : ''}" onclick="slFiltroEnc('${gid}','${id}')">${t}</button>`;
  return `<div class="sl-filtros" role="group" aria-label="Filtrar encaminhamentos">${f('todos', 'Todos')}${f('aguardando', '⏳ Aguardando retorno')}${f('sem_email', '⏳ Esperando e-mail')}${f('registrado', '🗂️ Só registrados')}${f('enviado', '✅ E-mail enviado')}</div>
    <section class="mu-list">${vis.map(({e, n}) => `<article class="mu-row sl-row">
      <button type="button" class="mu-row-main" onclick="slVer('${gid}','${esc(n.id)}')">
        <span class="mu-av sl-av" aria-hidden="true">➡️</span>
        <span class="mu-row-txt"><b>${esc(val(e, 'Secretaria de destino') || 'Secretaria')}</b>
          <small>${[esc(n.description || ''), esc(val(e, 'Serviço solicitado')), dBR(val(e, 'Data do encaminhamento') || e.created_at), val(e, 'Prazo para retorno') ? 'retorno até ' + dBR(val(e, 'Prazo para retorno')) : ''].filter(Boolean).join(' · ')}</small></span>
        <span class="mu-chips">${val(e, 'Situação do encaminhamento') ? `<em class="c-oc">${esc(val(e, 'Situação do encaminhamento'))}</em>` : ''}${chipEnvio(e)}</span>
      </button>
      ${can(g) ? `<button type="button" class="mu-row-add" onclick="slEncaminhar('${gid}','${esc(n.id)}','${esc(e.id)}')">✏️ Editar</button>` : ''}
      ${podeExcluir(g) ? `<button type="button" class="mu-row-add sl-del" onclick="slApagarEnc('${gid}','${esc(n.id)}','${esc(e.id)}',true)" title="Excluir este encaminhamento" aria-label="Excluir o encaminhamento para ${esc(val(e, 'Secretaria de destino') || 'a secretaria')}">🗑️ Excluir</button>` : ''}
    </article>`).join('') || `<p class="mu-empty">${encs.length ? 'Nenhum encaminhamento com esse filtro.' : 'Nenhum encaminhamento ainda. Abra uma notificação e toque em “➡️ Encaminhar”.'}</p>`}</section>`;
}
window.slFiltroEnc = (gid, f) => { st[gid].ef = f; desenhar(gid); };

function telaEmails(gid) {
  const g = groupOf(gid), ed = can(g), c = cache.config || {};
  const linhas = secretarias().map(sc => {
    const d = cache.destinos[sc.id], lista = (d?.emails || []).join(', ');
    const esperando = Object.values(cache.envios).filter(v => v.secretaria_id === sc.id && v.situacao === 'sem_email').length;
    return `<div class="sl-mail-row"><label for="slm-${esc(sc.id)}"><b>${esc(sc.name)}</b>${esperando ? `<small class="sl-espera">⏳ ${esperando} aviso${esperando === 1 ? '' : 's'} esperando este e-mail</small>` : ''}${d?.updated_by_name ? `<small>atualizado por ${esc(d.updated_by_name)}</small>` : ''}</label>
      <input id="slm-${esc(sc.id)}" type="text" inputmode="email" data-sec="${esc(sc.id)}" value="${esc(lista)}" placeholder="email@sertania.pe.gov.br, outro@…" ${ed ? '' : 'readonly'} aria-label="E-mails da ${esc(sc.name)}"></div>`;
  }).join('');
  return `<section class="sl-box">
      <h3>✉️ Para onde vai o aviso de cada encaminhamento</h3>
      <p>Coloque um ou mais e-mails por secretaria, separados por vírgula. O e-mail leva só o protocolo, o serviço solicitado e o link do sistema: os dados da pessoa atendida não saem por e-mail.</p>
      <p class="sl-auto ${c.envio_auto ? 'is-on' : 'is-off'}">${c.envio_auto ? '✅ Envio automático ligado: cada encaminhamento manda o e-mail em até 1 minuto. Se a secretaria ainda não tem e-mail, o aviso espera e sai sozinho quando você cadastrar.' : '⏸️ Envio automático desligado: os encaminhamentos ficam registrados, sem e-mail.'}</p>${avisoSmtp()}
      ${S().isAdmin ? `<div class="sl-admin"><label><span>Contato para retorno (vai no e-mail)</span><input type="text" id="sl-contato" value="${esc(c.contato_retorno || '')}"></label>
        <button type="button" class="btn-action ${c.envio_auto ? '' : 'primary'}" onclick="slAuto(${c.envio_auto ? 'false' : 'true'})">${c.envio_auto ? '⏸️ Desligar envio automático' : '▶️ Ligar envio automático'}</button></div>` : ''}
      <div class="sl-mails">${linhas}</div>
      ${ed ? `<div class="mu-foot"><button type="button" class="btn-action primary" onclick="slSalvarEmails('${gid}')">💾 Salvar e-mails</button></div>` : ''}
    </section>`;
}
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
window.slSalvarEmails = async function (gid) {
  const ups = [], dels = [], ruins = [];
  document.querySelectorAll('.sl-mails input[data-sec]').forEach(i => {
    const lista = [...new Set(i.value.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
    lista.filter(x => !EMAIL.test(x)).forEach(x => ruins.push(x));
    const antes = (cache.destinos[i.dataset.sec]?.emails || []).join(',');
    if (lista.join(',') === antes) return;
    if (lista.length) ups.push({secretaria_id: i.dataset.sec, emails: lista, updated_at: new Date().toISOString(), updated_by_name: S().me?.display_name || null});
    else dels.push(i.dataset.sec);
  });
  if (ruins.length) { toast('Confira estes e-mails: ' + ruins.join(', '), 'error', 7000); return; }
  if (!ups.length && !dels.length) { toast('Nada mudou.', 'info'); return; }
  try {
    if (ups.length) { const {error} = await supabase.from('sala_lilas_destinos').upsert(ups); if (error) throw error; }
    if (dels.length) { const {error} = await supabase.from('sala_lilas_destinos').delete().in('secretaria_id', dels); if (error) throw error; }
    const espera = Object.values(cache.envios).filter(v => v.situacao === 'sem_email' && ups.some(u => u.secretaria_id === v.secretaria_id)).length;
    await carregarApoio(true); toast(espera && cache.config?.envio_auto ? `✉️ E-mails salvos! ${espera} aviso${espera === 1 ? '' : 's'} que esperava${espera === 1 ? '' : 'm'} entr${espera === 1 ? 'ou' : 'aram'} na fila e sa${espera === 1 ? 'i' : 'em'} sozinho${espera === 1 ? '' : 's'}.` : '✉️ E-mails salvos!', 'success', 7000); desenhar(gid);
  } catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};
window.slAuto = async function (ligar) {
  if (!S().isAdmin) return;
  if (!confirm(ligar ? 'Ligar o envio automático? A partir de agora cada encaminhamento manda um e-mail para a secretaria de destino.' : 'Desligar o envio automático? Os encaminhamentos passam a ficar só registrados.')) return;
  const contato = document.getElementById('sl-contato')?.value.trim();
  const {error} = await supabase.from('sala_lilas_config').update({envio_auto: ligar, ...(contato ? {contato_retorno: contato} : {}), updated_at: new Date().toISOString(), updated_by_name: S().me?.display_name || null}).eq('id', 1);
  if (error) { toast(window.friendlyDbError?.(error) || error.message, 'error'); return; }
  await carregarApoio(true); toast(ligar ? 'Envio automático ligado.' : 'Envio automático desligado.', 'success');
  const gid = document.querySelector('.sl')?.dataset.gid; if (gid) desenhar(gid);
};

// ════════════ FICHA (criar/editar) — um passo por vez, com barra de progresso ════════════
window.slFicha = function (gid, id) {
  const n = id ? (S().items || []).find(i => i.id === id) : null;
  const v = c => n ? (c.k === 'Situação da notificação' ? situacao(n) : val(n, c.k)) : c.hoje ? hojeIso() : c.padrao || (c.k === 'Situação da notificação' ? 'Registrada' : '');
  const passos = FICHA.map((p, i) => `<fieldset class="mu-step sl-step" data-passo="${i}" ${i ? 'hidden' : ''}><legend><i>${i + 1}</i>${p.ico} ${esc(p.passo)}</legend><div class="mu-grid">
      ${i === 1 ? `<label class="mu-f is-full mu-nome"><span>Nome completo da pessoa atendida *</span><input type="text" id="sl-nome" value="${esc(n?.description || '')}" autocomplete="off" required></label>` : ''}
      ${p.campos.map(c => field(c, v(c))).join('')}
      ${i === FICHA.length - 1 ? `<div class="mu-f is-full sl-anexo">${window.anexoFormHtml?.('item', n, gid) || ''}</div>` : ''}
    </div></fieldset>`).join('');
  const html = `<form class="mu-form sl-form" onsubmit="return false" data-passo="0">
    <div class="sl-prog" aria-hidden="true"><span style="width:${100 / FICHA.length}%"></span></div>
    <nav class="sl-passos" aria-label="Passos da ficha">${FICHA.map((p, i) => `<button type="button" class="${i ? '' : 'on'}" onclick="slPasso(${i})" aria-label="Passo ${i + 1}: ${esc(p.passo)}">${p.ico}<small>${esc(p.passo)}</small></button>`).join('')}</nav>
    ${passos}
    <div class="mu-foot sl-foot"><button type="button" class="btn-action" id="sl-voltar" onclick="slPasso(-1,true)">← Voltar</button>
      <button type="button" class="btn-action" id="sl-prox" onclick="slPasso(1,true)">Próximo →</button>
      <button type="button" class="btn-action primary" id="sl-salvar" onclick="slSalvar('${gid}','${esc(id || '')}')">💾 ${n ? 'Salvar' : 'Salvar notificação'}</button></div>
  </form>`;
  window.openModal(n ? '✏️ Editar notificação compulsória' : '🟣 Nova notificação compulsória', 'Secretaria da Mulher · Sala Lilás · modelo da ficha SINAN', html);
  const f = document.querySelector('.sl-form'); bindConditional(f); window.slPasso(0);
};
window.slPasso = function (alvo, rel) {
  const f = document.querySelector('.sl-form'); if (!f) return;
  const atual = +f.dataset.passo || 0, total = FICHA.length;
  const novo = Math.max(0, Math.min(total - 1, rel ? atual + alvo : alvo));
  f.dataset.passo = novo;
  f.querySelectorAll('.sl-step').forEach(s => { s.hidden = +s.dataset.passo !== novo; });
  f.querySelectorAll('.sl-passos button').forEach((b, i) => { b.classList.toggle('on', i === novo); b.classList.toggle('feito', i < novo); b.setAttribute('aria-current', i === novo ? 'step' : 'false'); });
  f.querySelector('.sl-prog span').style.width = `${(novo + 1) * 100 / total}%`;
  document.getElementById('sl-voltar').disabled = novo === 0;
  document.getElementById('sl-prox').hidden = novo === total - 1;
  f.querySelector(`.sl-step[data-passo="${novo}"]`)?.scrollIntoView?.({block: 'start', behavior: 'smooth'});
};
window.slSalvar = async function (gid, id) {
  const f = document.querySelector('.sl-form'), nome = document.getElementById('sl-nome')?.value.trim();
  if (!nome) { window.slPasso(1); document.getElementById('sl-nome')?.focus(); toast('Escreva o nome da pessoa atendida.', 'error'); return; }
  if (window.mbConferir && !window.mbConferir(f)) return; // 📍 bairro ou distrito é obrigatório
  const n = id ? (S().items || []).find(i => i.id === id) : null;
  const base = n ? Object.fromEntries(Object.entries(ef(n)).filter(([k]) => k.startsWith('_'))) : {};
  const extra = {...base, ...limpar(collect(f))};
  if (!extra['Situação da notificação']) extra['Situação da notificação'] = 'Registrada';
  const btn = document.getElementById('sl-salvar'); btn.disabled = true;
  try {
    let novoId = id;
    if (n) await window.updateDoc(window.doc(window.db, 'items', id), {description: nome, extra_fields: extra, updated_at: window.serverTimestamp()});
    else { const r = await window.addDoc(window.collection(window.db, 'items'), {atividade_id: gid, description: nome, observacao: '', extra_fields: extra, item_icon: '🟣', item_color: '#7c3aed', order_num: notificacoes(gid).length, concluded: 0, created_at: window.serverTimestamp()}); novoId = r.id; }
    await window.anexoDepoisDeSalvar?.('item', novoId, gid);
    await window.loadData(); window.closeModal();
    toast(n ? '🟣 Notificação atualizada!' : '🟣 Notificação registrada!', 'success');
    window.slVer(gid, novoId);
  } catch (err) { btn.disabled = false; toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};

// ════════════ VER A FICHA ════════════
window.slVer = async function (gid, id) {
  const n = (S().items || []).find(i => i.id === id); if (!n) return;
  try { await carregarApoio(); } catch { /* */ }
  const g = groupOf(gid), ed = can(g), sit = situacao(n), encs = encaminhamentos(n), a = idade(val(n, 'Data de nascimento'));
  const secao = p => { const linhas = p.campos.map(c => [c.k, arr(val(n, c.k)).join(', ') || (c.t === 'multi' ? '' : String(val(n, c.k)))]).filter(([, v]) => v);
    return linhas.length ? `<section class="sl-sec"><h4>${p.ico} ${esc(p.passo)}</h4><dl>${linhas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>` : ''; };
  const proxima = sit === 'Registrada' ? 'Conferida' : '';
  const html = `<div class="sl-ver">
    <div class="sl-ver-top"><div><b class="sl-ver-nome">${esc(n.description || 'Sem nome')}</b><small>${[a != null ? a + ' anos' : '', 'notificada em ' + dBR(val(n, 'Data da notificação') || n.created_at), val(n, 'Nº da notificação no SINAN') ? 'SINAN ' + val(n, 'Nº da notificação no SINAN') : 'sem nº SINAN'].filter(Boolean).map(esc).join(' · ')}</small></div>
      <em class="sl-sit sl-sit-${norm(sit)}">${SIT_ICO[sit]} ${esc(sit)}</em></div>
    <div class="sl-ver-acoes">${ed && proxima ? `<button type="button" class="btn-action primary" onclick="slMarcar('${gid}','${esc(id)}','${proxima}')">🔎 Marcar como conferida</button>` : ''}
      ${ed ? `<button type="button" class="btn-action" onclick="slEncaminhar('${gid}','${esc(id)}')">➡️ Encaminhar</button><button type="button" class="btn-action" onclick="slFicha('${gid}','${esc(id)}')">✏️ Editar</button>` : ''}
      <button type="button" class="btn-action" onclick="slPdfFicha('${gid}','${esc(id)}')">📄 PDF da ficha</button>${window.anexoSlot?.('item', id) || ''}
      ${podeExcluir(g) ? `<button type="button" class="btn-action sl-btn-del" onclick="slExcluir('${gid}','${esc(id)}')">🗑️ Excluir notificação</button>` : ''}</div>
    <section class="sl-sec"><h4>➡️ Encaminhamentos (${encs.length})</h4>${encs.length ? `<ul class="sl-encs">${encs.map(e => `<li><b>${esc(val(e, 'Secretaria de destino'))}</b><small>${[val(e, 'Serviço solicitado'), dBR(val(e, 'Data do encaminhamento') || e.created_at), val(e, 'Situação do encaminhamento')].filter(Boolean).map(esc).join(' · ')}</small>${chipEnvio(e)}${ed ? `<button type="button" class="sl-mini" onclick="slEncaminhar('${gid}','${esc(id)}','${esc(e.id)}')" aria-label="Editar encaminhamento">✏️</button>` : ''}${podeExcluir(g) ? `<button type="button" class="sl-mini sl-mini-del" onclick="slApagarEnc('${gid}','${esc(id)}','${esc(e.id)}')" aria-label="Excluir encaminhamento" title="Excluir encaminhamento">🗑️</button>` : ''}</li>`).join('')}</ul>` : '<p class="sl-vazio">Ainda não foi encaminhada.</p>'}</section>
    ${FICHA.map(secao).join('')}
    <div class="mu-foot"><button type="button" class="btn-action" onclick="closeModal()">Fechar</button></div></div>`;
  window.openModal('🟣 Notificação compulsória', 'Secretaria da Mulher · Sala Lilás', html);
};
window.slMarcar = async function (gid, id, sit) {
  const n = (S().items || []).find(i => i.id === id); if (!n) return;
  try {
    await window.updateDoc(window.doc(window.db, 'items', id), {extra_fields: {...ef(n), 'Situação da notificação': sit}, updated_at: window.serverTimestamp()});
    await window.loadData(); toast(`${SIT_ICO[sit]} Notificação marcada como ${sit.toLowerCase()}.`, 'success'); window.slVer(gid, id);
    if (document.querySelector('.sl')) desenhar(gid);
  } catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error'); }
};

// ════════════ ENCAMINHAR ════════════
window.slEncaminhar = async function (gid, nid, eid) {
  const n = (S().items || []).find(i => i.id === nid); if (!n) return;
  try { await carregarApoio(); } catch { /* */ }
  const e = eid ? (S().subitems || []).find(s => s.id === eid) : null;
  const atual = e ? val(e, '_sl_secretaria_id') : '';
  const enviado = e && cache.envios[e.id]?.situacao === 'enviado';
  const opts = secretarias().map(sc => { const tem = cache.destinos[sc.id]?.emails?.length; return `<option value="${esc(sc.id)}" ${sc.id === atual ? 'selected' : ''}>${esc(sc.name)}${tem ? '' : ' (sem e-mail cadastrado)'}</option>`; }).join('');
  const v = c => e ? val(e, c.k) : c.hoje ? hojeIso() : c.k === 'Situação do encaminhamento' ? 'Aguardando retorno' : '';
  const html = `<form class="mu-form sl-enc-form" onsubmit="return false">
    <p class="sl-quem">Notificação de <b>${esc(n.description || '')}</b></p>
    <label class="mu-f is-full"><span>Secretaria de destino *</span><select id="sl-dest" ${enviado ? 'disabled' : ''}><option value="">— escolha —</option>${opts}</select></label>
    <div class="mu-grid">${ENC.map(c => field(c, v(c))).join('')}</div>
    <p class="sl-aviso">${cache.config?.envio_auto ? '✉️ Ao salvar, a secretaria recebe um e-mail com o protocolo e o serviço solicitado (sem dados da pessoa atendida).' : '🗂️ O envio automático de e-mails está desligado: o encaminhamento fica registrado no sistema.'}</p>
    <div class="mu-foot">${e && podeExcluir(groupOf(gid)) ? `<button type="button" class="btn-action sl-btn-del" onclick="slApagarEnc('${gid}','${esc(nid)}','${esc(e.id)}')">🗑️ Excluir</button>` : ''}<button type="button" class="btn-action" onclick="slVer('${gid}','${esc(nid)}')">Cancelar</button><button type="button" class="btn-action primary" id="sl-enc-salvar" onclick="slSalvarEnc('${gid}','${esc(nid)}','${esc(eid || '')}')">💾 ${e ? 'Salvar' : 'Encaminhar'}</button></div>
  </form>`;
  window.openModal(e ? '✏️ Editar encaminhamento' : '➡️ Encaminhar para uma secretaria', 'Sala Lilás · Secretaria da Mulher', html);
};
window.slSalvarEnc = async function (gid, nid, eid) {
  const n = (S().items || []).find(i => i.id === nid), f = document.querySelector('.sl-enc-form');
  const e = eid ? (S().subitems || []).find(s => s.id === eid) : null;
  const dest = document.getElementById('sl-dest').value || (e ? val(e, '_sl_secretaria_id') : '');
  if (!dest) { toast('Escolha a secretaria de destino.', 'error'); return; }
  const dados = {...(e ? Object.fromEntries(Object.entries(ef(e)).filter(([k]) => k.startsWith('_'))) : {}), ...limpar(collect(f)), _sl_secretaria_id: dest, 'Secretaria de destino': secNome(dest)};
  const btn = document.getElementById('sl-enc-salvar'); btn.disabled = true;
  try {
    let sid = eid;
    if (e) await window.updateDoc(window.doc(window.db, 'subitems', eid), {description: `Encaminhamento: ${secNome(dest)}`, extra_fields: dados, updated_at: window.serverTimestamp()});
    else {
      const r = await window.addDoc(window.collection(window.db, 'subitems'), {description: `Encaminhamento: ${secNome(dest)}`, extra_fields: dados, atividade_id: gid, item_id: nid, parent_type: 'item', parent_id: nid, order_num: encaminhamentos(n).length, concluded: 0, created_at: window.serverTimestamp()});
      sid = r.id;
    }
    if (situacao(n) !== 'Encaminhada') await window.updateDoc(window.doc(window.db, 'items', nid), {extra_fields: {...ef(n), 'Situação da notificação': 'Encaminhada'}, updated_at: window.serverTimestamp()});
    const {data: env, error} = await supabase.rpc('pms_sala_lilas_registrar_envio', {p_sub: String(sid)});
    await window.loadData(); await carregarApoio(true);
    const msg = error ? 'Encaminhamento salvo, mas o aviso por e-mail não foi registrado: ' + error.message
      : env?.situacao === 'sem_email' ? `➡️ Encaminhado. A ${secNome(dest)} ainda não tem e-mail: o aviso fica esperando e sai sozinho quando você cadastrar o e-mail na aba ✉️.`
        : env?.situacao === 'pendente' ? `➡️ Encaminhado! O e-mail para a ${secNome(dest)} sai em até 1 minuto (protocolo ${env.protocolo}).`
          : env?.situacao === 'enviado' ? '➡️ Encaminhamento atualizado (o e-mail já tinha sido enviado).'
            : `➡️ Encaminhado e registrado (protocolo ${env?.protocolo || ''}).`;
    toast(msg, error ? 'warning' : 'success', 8000);
    window.slVer(gid, nid);
    if (document.querySelector('.sl')) desenhar(gid);
  } catch (err) { btn.disabled = false; toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};
// ════════════ EXCLUIR (vai para a lixeira do sistema: o administrador pode restaurar) ════════════
// O aviso de e-mail que ainda estava na fila é cancelado no banco (gatilho), para não sair e-mail de algo excluído.
window.slApagarEnc = async function (gid, nid, eid, daLista) {
  const g = groupOf(gid), e = (S().subitems || []).find(x => x.id === eid);
  if (!e || !podeExcluir(g)) { toast('Você não pode excluir este encaminhamento.', 'error'); return; }
  const env = cache.envios[eid], jaFoi = env?.situacao === 'enviado';
  if (!confirm(`Excluir o encaminhamento para ${val(e, 'Secretaria de destino') || 'a secretaria'}?\n\n${jaFoi ? 'O e-mail dele já foi enviado.' : 'O aviso por e-mail que ainda não saiu é cancelado.'} Ele vai para a lixeira do sistema e pode ser restaurado.`)) return;
  try {
    await window.deleteDoc(window.doc(window.db, 'subitems', eid));
    const n = (S().items || []).find(i => i.id === nid);
    if (n && situacao(n) === 'Encaminhada' && !encaminhamentos(n).some(x => x.id !== eid))
      await window.updateDoc(window.doc(window.db, 'items', nid), {extra_fields: {...ef(n), 'Situação da notificação': 'Conferida'}, updated_at: window.serverTimestamp()});
    await window.loadData(); await carregarApoio(true);
    toast('🗑️ Encaminhamento enviado para a lixeira.', 'success');
    if (daLista) { window.closeModal?.(); desenhar(gid); } else { window.slVer(gid, nid); if (document.querySelector('.sl')) desenhar(gid); }
  } catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); }
};
window.slExcluir = async function (gid, id) {
  const g = groupOf(gid), n = (S().items || []).find(i => i.id === id);
  if (!n || !podeExcluir(g)) { toast('Você não pode excluir esta notificação.', 'error'); return; }
  const encs = encaminhamentos(n);
  if (!confirm(`Excluir a notificação de ${n.description || 'sem nome'}?\n\n${encs.length ? `Os ${encs.length} encaminhamento(s) dela também saem, e os avisos por e-mail que ainda não saíram são cancelados. ` : ''}Tudo vai para a lixeira do sistema e pode ser restaurado.`)) return;
  const batchId = crypto.randomUUID?.() || String(Date.now());
  try {
    for (const e of encs) await window.deleteDoc(window.doc(window.db, 'subitems', e.id), {batchId});
    await window.deleteDoc(window.doc(window.db, 'items', id), {batchId});
    await window.loadData(); await carregarApoio(true);
    window.closeModal?.(); toast('🗑️ Notificação enviada para a lixeira.', 'success'); desenhar(gid);
  } catch (err) { toast(window.friendlyDbError?.(err) || err.message, 'error', 7000); await window.loadData?.(); desenhar(gid); }
};

// ════════════ PDFs (timbre da Prefeitura; filtros no topo) ════════════
async function novoPdf(orientation) {
  if (!window.jspdf?.jsPDF) { toast('O gerador de PDF ainda não carregou. Recarregue a página.', 'error'); return null; }
  const {jsPDF} = window.jspdf, doc = new jsPDF({orientation, unit: 'mm', format: 'a4', compress: true}); safePdf(doc);
  const W = orientation === 'landscape' ? 297 : 210, H = orientation === 'landscape' ? 210 : 297, mx = 10, band = 9;
  const logo = await window.loadB64?.('img/logo_sertania.png', 'png', 120).catch(() => null);
  const emitido = new Date().toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  const fonte = (s, b = false, c = [27, 45, 61]) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(s); doc.setTextColor(...c); };
  const faixa = () => {
    doc.setFillColor(250, 247, 255); doc.rect(0, 0, W, band, 'F');
    doc.setFillColor(124, 58, 237); doc.rect(0, band - 0.6, W * 0.6, 0.6, 'F'); doc.setFillColor(236, 72, 153); doc.rect(W * 0.6, band - 0.6, W * 0.4, 0.6, 'F');
    let lx = mx;
    if (logo) { const h = 6.4, w = h * logo.w / logo.h; doc.addImage(logo.d, 'PNG', mx, 1.1, w, h, 'sl-logo', 'FAST'); lx += w + 2.5; }
    fonte(7.4, true, [46, 16, 101]); doc.text(pdfSafe('PREFEITURA MUNICIPAL DE SERTÂNIA  ·  SECRETARIA DA MULHER  ·  SALA LILÁS'), lx, 5.6);
    fonte(6.8, false, [84, 84, 110]); doc.text('Emitido em ' + emitido, W - mx, 5.6, {align: 'right'});
  };
  faixa();
  return {doc, W, H, mx, cw: W - mx * 2, topo: band + 3.5, fundo: H - 8 - 3, faixa, fonte};
}
const arquivo = s => String(s || 'SALA-LILAS').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toUpperCase();
const TOM = {Registrada: 'pend', Conferida: 'calm', Encaminhada: 'done'};

window.slPdfFicha = async function (gid, id) {
  const n = (S().items || []).find(i => i.id === id); if (!n) return;
  const p = await novoPdf('portrait'); if (!p) return;
  const {doc, mx, cw, topo, fundo, faixa, fonte} = p, sit = situacao(n), encs = encaminhamentos(n);
  let y = drawCompactHeader(doc, mx, topo, cw, `NOTIFICAÇÃO COMPULSÓRIA · ${String(n.description || '').toUpperCase()}`, [
    {value: sit, label: '', color: [76, 29, 149]},
    {value: val(n, 'Nº da notificação no SINAN') || 'sem nº', label: 'SINAN', color: [8, 81, 71]},
    {value: encs.length, label: encs.length === 1 ? 'encaminhamento' : 'encaminhamentos', color: [12, 74, 128]},
  ]) - 0.6;
  fonte(7.2, true, [153, 27, 27]); doc.text(pdfSafe('DOCUMENTO SIGILOSO · notificação compulsória (Lei 10.778/2003) · uso restrito da rede de atendimento'), mx, y + 2.6); y += 5;
  FICHA.forEach(ps => {
    const rows = [...(ps.passo === 'Pessoa atendida' ? [{cells: ['Nome completo', n.description || '']}] : []),
      ...ps.campos.map(c => ({cells: [c.k, arr(val(n, c.k)).join(', ') || (c.t === 'multi' ? '' : String(val(n, c.k)))]})).filter(r => r.cells[1])];
    if (!rows.length) return;
    y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: ps.passo, tom: 'calm', cols: [{h: 'Campo', bold: true, keep: true}, {h: 'Informação', maxLinhas: 12}], rows, novaFolha: faixa}) + 2.5;
  });
  if (encs.length) y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, titulo: `Encaminhamentos (${encs.length})`, tom: 'done',
    cols: [{h: 'Secretaria', bold: true}, {h: 'Serviço solicitado'}, {h: 'Data'}, {h: 'Retorno até'}, {h: 'Situação', pill: true}, {h: 'Protocolo / e-mail'}],
    rows: encs.map(e => { const v = cache.envios[e.id]; return {tom: val(e, 'Situação do encaminhamento') === 'Atendido pela secretaria' ? 'done' : 'pend', cells: [val(e, 'Secretaria de destino'), val(e, 'Serviço solicitado'), dBR(val(e, 'Data do encaminhamento')), dBR(val(e, 'Prazo para retorno')), val(e, 'Situação do encaminhamento'), v ? `${v.protocolo} · ${ENVIO[v.situacao]?.[1] || ''}` : '']}; }), novaFolha: faixa}) + 2;
  window.pdfRodape?.todas(doc, {h: 8, cor: [76, 29, 149], secretaria: 'Secretaria da Mulher'});
  doc.save(arquivo(`NOTIFICACAO-${n.description}`) + '-' + hojeIso() + '.pdf');
  toast('📄 PDF da ficha gerado!', 'success');
};

window.slPdfLista = async function (gid) {
  const s = st[gid], list = notificacoes(gid), vis = filtrar(gid, list);
  const p = await novoPdf('landscape'); if (!p) return;
  const {doc, mx, cw, topo, fundo, faixa, fonte} = p;
  const cont = {Registrada: 0, Conferida: 0, Encaminhada: 0}; vis.forEach(n => cont[situacao(n)]++);
  let y = drawCompactHeader(doc, mx, topo, cw, 'SALA LILÁS · NOTIFICAÇÕES COMPULSÓRIAS', [
    {value: vis.length, label: vis.length === 1 ? 'notificação' : 'notificações', color: [76, 29, 149]},
    {value: cont.Registrada, label: 'a conferir', color: [122, 72, 0]},
    {value: cont.Conferida, label: 'conferidas', color: [12, 74, 128]},
    {value: cont.Encaminhada, label: 'encaminhadas', color: [15, 95, 50]},
  ], vis.length ? Math.round(cont.Encaminhada * 1000 / vis.length) / 10 : null) - 0.6;
  const filtro = [s.f !== 'todas' ? 'Situação: ' + s.f : 'Situação: todas', s.q ? `Busca: "${s.q}"` : ''].filter(Boolean).join('  ·  ');
  fonte(7.4, false, [70, 70, 95]); doc.text(pdfSafe('Filtro: ' + filtro + `  ·  ${vis.length} de ${list.length} notificações`), mx, y + 2.4); y += 4.8;
  fonte(7, true, [153, 27, 27]); doc.text(pdfSafe('DOCUMENTO SIGILOSO · uso restrito da rede de atendimento'), mx, y + 2.2); y += 4.2;
  y = drawSituacao(doc, mx, y, cw, !vis.length ? 'Nenhuma notificação neste filtro.' : cont.Registrada ? `${cont.Registrada} notificaç${cont.Registrada === 1 ? 'ão' : 'ões'} ainda a conferir.` : 'Todas as notificações deste recorte já foram conferidas.', cont.Registrada ? 'focus' : 'done');
  y = tabelaCompacta(doc, {x: mx, y, w: cw, top: topo, bottom: fundo, tom: 'calm',
    cols: [{h: 'Data', keep: true}, {h: 'Pessoa atendida', bold: true}, {h: 'Idade'}, {h: 'Tipo de violência'}, {h: 'Chegou acompanhada por'}, {h: 'Nº SINAN'}, {h: 'Situação', pill: true, keep: true}, {h: 'Encaminhada para'}],
    rows: vis.map(n => ({tom: TOM[situacao(n)], cells: [dBR(val(n, 'Data da notificação') || n.created_at), n.description || '', idade(val(n, 'Data de nascimento')) ?? '', resumoViolencia(n), val(n, 'Chegou acompanhada por'), val(n, 'Nº da notificação no SINAN'), situacao(n), encaminhamentos(n).map(e => val(e, 'Secretaria de destino')).join(', ')]})),
    novaFolha: faixa});
  window.pdfRodape?.todas(doc, {h: 8, cor: [76, 29, 149], secretaria: 'Secretaria da Mulher'});
  doc.save(arquivo('SALA-LILAS-NOTIFICACOES') + '-' + hojeIso() + '.pdf');
  toast('📄 PDF da lista gerado!', 'success');
};
