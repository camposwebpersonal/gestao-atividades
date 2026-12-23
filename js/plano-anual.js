// 🎯 Plano anual (por secretaria). Regra do Ricardo (13/12/2026):
//  • cada pessoa vê só os itens das secretarias que o login dela enxerga (o banco filtra: RLS);
//  • só quem o administrador delegar por secretaria muda a situação: Em planejamento · Em execução · Executado;
//  • o PDF completo do plano abre só para quem vê tudo (administradores e o acesso "Vê tudo", ex.: a Prefeita);
//  • tudo o que está aqui o PEPE (bot do Telegram) também entrega, com o mesmo acesso.
import {supabase} from '../supabase_compat.js?v=1c60d3c0';
import {gerarPlanoAnualPdf, resumoPlano, STATUS_PLANO} from './plano-anual-pdf.js?v=534ac2c6';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const ORDEM = ['planejamento', 'execucao', 'executado'];
const ICONE = {planejamento: '🗂️', execucao: '⏳', executado: '✅'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const toast = (m, t = 'info', ms) => window.toast?.(m, t, ms);
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const meuId = () => String(window.S?.user?.uid || window.S?.user?.id || '');
const nomeUsuario = u => String(u?.displayName || u?.display_name || u?.name || u?.email || 'Usuário').trim();
const secNome = id => { const s = (window.S?.secretarias || []).find(x => String(x.id) === String(id)); return s?.name || s?.nome || 'Secretaria'; };
const dataHora = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}); };

const state = {planos: [], itens: [], resp: [], docs: [], verTudo: false, carregado: false, erro: '', plano: '', status: '', secao: '', mes: '', q: '', aberto: new Set(), sec: '', ano: 0, origem: ''};

/* ── Anos do plano (Ricardo, 23/12/2026): "Plano anual" é um card grande na página de cada secretaria, com um subcard
 *    por ano (2027, 2028…). Mostra os anos que já têm plano e, sempre, o ano que vem a seguir e o próximo
 *    (de outubro em diante o "ano que vem" já é o próximo), para ficar claro quando um ano ainda não tem plano. ── */
export function anosDoPlano(anosComPlano, hoje = new Date()) {
  const y = hoje.getFullYear(), base = hoje.getMonth() >= 9 ? y + 1 : y;
  const anos = new Set([base, base + 1]);
  anosComPlano.map(Number).filter(a => a >= base - 3).forEach(a => anos.add(a));
  return [...anos].sort((a, b) => a - b);
}
/** Em que fase está o plano daquele ano: ainda vai começar, em andamento ou encerrado (com a frase do subcard). */
export function faseDoAno(ano, r, hoje = new Date()) {
  const y = hoje.getFullYear();
  if (ano > y) {
    const dias = Math.ceil((new Date(ano, 0, 1) - new Date(y, hoje.getMonth(), hoje.getDate())) / 864e5);
    return {fase: 'futuro', frase: dias <= 1 ? 'começa amanhã' : dias <= 62 ? `começa em ${dias} dias` : `começa em janeiro de ${ano}`};
  }
  if (ano < y) return {fase: 'passado', frase: `encerrado · ${String(r.pct).replace('.', ',')}% executado`};
  return {fase: 'atual', frase: `em andamento · ${String(r.pct).replace('.', ',')}% executado`};
}
const planoDe = (secId, ano) => state.planos.find(p => String(p.secretaria_id) === String(secId) && Number(p.ano) === Number(ano));
const anosDe = secId => anosDoPlano(state.planos.filter(p => String(p.secretaria_id) === String(secId)).map(p => p.ano));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Um subcard de ano (no card da secretaria e na faixa de anos da página do plano). */
function subcardAno(secId, ano, atual, naPagina = false) {
  const p = planoDe(secId, ano);
  if (!p) return `<div class="pa-ano is-vazio"><b>${ano}</b><span class="pa-ano-st">Ainda sem plano</span><small>Quando o plano de ${ano} for cadastrado, ele aparece aqui.</small></div>`;
  const its = state.itens.filter(i => i.plano_id === p.id), r = resumoPlano(its), f = faseDoAno(ano, r);
  const mes = new Date().getMonth() + 1, doMes = f.fase === 'atual' ? its.filter(i => i.mes === mes && i.status !== 'executado').length : 0;
  const acao = naPagina ? `planoEscolherAno('${esc(secId)}',${ano})` : `openPlanoAnual({sec:'${esc(secId)}',ano:${ano}})`;
  return `<button type="button" class="pa-ano is-${f.fase}${atual ? ' is-on' : ''}"${atual ? ' aria-current="true"' : ''} onclick="${acao}" title="Abrir o plano anual de ${ano}">
    <b>${ano}</b><span class="pa-ano-st">${esc(f.frase)}</span>
    <small>${plural(r.total, 'item', 'itens')}${r.executado ? ` · ${plural(r.executado, 'executado', 'executados')}` : ''}${doMes ? ` · 📌 ${doMes} para ${MESES[mes - 1].toLowerCase()}` : ''}</small>
    ${barra(r)}<i class="pa-ano-ir" aria-hidden="true">${atual && naPagina ? 'Aberto' : 'Abrir →'}</i></button>`;
}

/** Card grande "🎯 Plano anual" da página de uma secretaria (Casa Lilás, página das secretarias e escolha de áreas). */
function cardHtml(secId) {
  const abre = `data-pa-sec="${esc(secId)}"`;
  if (state.erro) return `<section class="pa-card" ${abre} aria-label="Plano anual"><header class="pa-card-top"><span class="pa-card-ico" aria-hidden="true">🎯</span><div><h3>Plano anual</h3><small>Não consegui ler os planos agora.</small></div></header><button type="button" class="pa-btn small" onclick="planoCardRecarregar()">Tentar de novo</button></section>`;
  if (!state.carregado) return `<section class="pa-card is-carregando" ${abre} aria-label="Plano anual"><header class="pa-card-top"><span class="pa-card-ico" aria-hidden="true">🎯</span><div><h3>Plano anual</h3><small>Carregando os planos desta secretaria…</small></div></header></section>`;
  const anos = anosDe(secId), com = anos.filter(a => planoDe(secId, a));
  const y = new Date().getFullYear(), corrente = planoDe(secId, y) ? y : com.find(a => a > y) || com[com.length - 1];
  const frase = com.length ? `${plural(com.length, 'ano com plano', 'anos com plano')} · toque no ano para abrir metas, ações e a situação de cada item` : 'Esta secretaria ainda não tem plano anual cadastrado.';
  return `<section class="pa-card${com.length ? '' : ' is-sem'}" ${abre} aria-label="Plano anual">
    <header class="pa-card-top"><span class="pa-card-ico" aria-hidden="true">🎯</span><div><h3>Plano anual</h3><small>${esc(frase)}</small></div></header>
    <div class="pa-anos">${anos.map(a => subcardAno(secId, a, a === corrente)).join('')}</div>
  </section>`;
}
let carregando = null;
function garantirDados() {
  if (state.carregado || carregando) return carregando;
  carregando = load().catch(e => { state.erro = e?.message || String(e); state.carregado = true; }).finally(() => { carregando = null; preencherCards(); });
  return carregando;
}
function preencherCards() { document.querySelectorAll('.pa-card[data-pa-sec]').forEach(el => { el.outerHTML = cardHtml(el.dataset.paSec); }); }
// A página da secretaria pode ter sido desenhada antes deste arquivo carregar: preenche o lugar reservado.
if (document.querySelector('.pa-card[data-pa-sec]')) garantirDados();
window.planoAnualCard = secId => { if (!state.carregado) garantirDados(); return cardHtml(secId); };
window.planoCardRecarregar = async () => { state.carregado = false; state.erro = ''; preencherCards(); await garantirDados(); };
// Caminho no topo (js/nav-trail.js): quando o plano foi aberto pelo card de uma secretaria, Voltar leva a ela.
window.planoAnualTrilha = () => ({secretaria: state.origem || '', ano: state.ano || 0});

async function load() {
  state.erro = '';
  const [vt, pl, it, rp] = await Promise.all([
    supabase.rpc('pms_plano_ver_tudo'),
    supabase.from('planos').select('id,ano,secretaria_id,titulo,lema,resumo,vigencia,coordenacao').order('ano', {ascending: false}),
    supabase.from('plano_itens').select('id,plano_id,secretaria_id,secao,codigo,titulo,mes,periodo,descricao,meta,parceiras,ordem,status,status_em,status_por,status_por_nome,observacao').order('ordem'),
    supabase.from('plano_responsaveis').select('plano_id,user_id'),
  ]);
  const erro = pl.error || it.error || rp.error;
  if (erro) { state.erro = erro.message || String(erro); return; }
  state.verTudo = vt.data === true || window.S?.isAdmin === true;
  state.planos = pl.data || []; state.itens = it.data || []; state.resp = rp.data || [];
  state.docs = [];
  if (state.verTudo) { const d = await supabase.from('plano_documentos').select('id,ano,plano_id,nome,tamanho,created_at'); state.docs = d.data || []; }
  escolherPlano();
  state.carregado = true;
  atualizarMenu();
}

// Plano aberto: o da secretaria e do ano pedidos; senão o do ano corrente (ou o próximo que existir).
function escolherPlano() {
  const y = new Date().getFullYear();
  const pedido = state.sec && state.ano ? planoDe(state.sec, state.ano) : null;
  const daSec = state.sec ? state.planos.filter(p => String(p.secretaria_id) === String(state.sec)) : state.planos;
  const melhor = lista => lista.find(p => Number(p.ano) === y) || [...lista].filter(p => Number(p.ano) > y).sort((a, b) => a.ano - b.ano)[0] || lista[0];
  const p = pedido || (state.planos.some(x => x.id === state.plano) ? state.planos.find(x => x.id === state.plano) : null) || melhor(daSec) || melhor(state.planos);
  state.plano = p?.id || ''; if (p) { state.sec = String(p.secretaria_id); state.ano = Number(p.ano); }
}

const podeMarcar = planoId => window.S?.isAdmin === true || state.resp.some(r => r.plano_id === planoId && String(r.user_id) === meuId());
const responsaveisDe = planoId => state.resp.filter(r => r.plano_id === planoId).map(r => nomeUsuario((window.S?.users || []).find(u => String(u.id) === String(r.user_id)) || {email: 'Login removido'}));

function filtrados() {
  const q = norm(state.q);
  return state.itens.filter(i => i.plano_id === state.plano
    && (!state.status || i.status === state.status)
    && (!state.secao || i.secao === state.secao)
    && (!state.mes || String(i.mes || '') === state.mes)
    && (!q || norm([i.codigo, i.titulo, i.descricao, i.periodo, i.meta, (i.parceiras || []).join(' ')].join(' ')).includes(q)));
}

function barra(r) {
  const p = k => r.total ? (r[k] * 100 / r.total) : 0;
  return `<div class="pa-bar" role="img" aria-label="${r.executado} executados, ${r.execucao} em execução e ${r.planejamento} em planejamento de ${r.total}">
    <span class="is-executado" style="width:${p('executado')}%"></span><span class="is-execucao" style="width:${p('execucao')}%"></span><span class="is-planejamento" style="width:${p('planejamento')}%"></span></div>`;
}

function cartaoItem(i, marca) {
  const st = STATUS_PLANO[i.status] || STATUS_PLANO.planejamento;
  const quando = i.periodo || (i.mes ? MESES[i.mes - 1] : '');
  const aberto = state.aberto.has(i.id);
  const botoes = marca
    ? `<div class="pa-seg" role="group" aria-label="Situação do item ${esc(i.codigo)}">${ORDEM.map(s => `<button type="button" class="pa-seg-btn is-${s}${i.status === s ? ' is-on' : ''}" aria-pressed="${i.status === s}" onclick="planoMarcar('${i.id}','${s}')">${ICONE[s]} ${STATUS_PLANO[s].rotulo}</button>`).join('')}</div>`
    : `<span class="pa-pill is-${esc(i.status)}">${ICONE[i.status] || ''} ${esc(st.rotulo)}</span>`;
  const mud = i.status_em && i.status_por_nome ? `<small class="pa-mud">Marcado por ${esc(i.status_por_nome)} em ${esc(dataHora(i.status_em))}</small>` : '';
  return `<article class="pa-item is-${esc(i.status)}" id="pa-${i.id}">
    <div class="pa-item-top"><span class="pa-cod">${esc(i.codigo)}</span><h3>${esc(i.titulo)}</h3></div>
    <div class="pa-tags">${quando ? `<span class="pa-tag">📅 ${esc(quando)}</span>` : ''}${i.meta ? `<span class="pa-tag is-meta">🎯 Meta: ${esc(i.meta)}</span>` : ''}${(i.parceiras || []).map(p => `<span class="pa-tag is-parc">${esc(p)}</span>`).join('')}</div>
    ${i.descricao ? `<details class="pa-desc"${aberto ? ' open' : ''} ontoggle="planoToggle('${i.id}',this.open)"><summary>Ver o texto completo do item</summary><p>${esc(i.descricao)}</p></details>` : ''}
    ${i.observacao ? `<p class="pa-obs">📝 ${esc(i.observacao)}</p>` : ''}
    <div class="pa-item-foot">${botoes}<div class="pa-item-links">${marca ? `<button type="button" class="pa-link" onclick="planoNota('${i.id}')">📝 Observação</button>` : ''}<button type="button" class="pa-link" onclick="planoHistorico('${i.id}')">🕘 Histórico</button></div></div>
    ${mud}
  </article>`;
}

function render() {
  const host = document.getElementById('content'); if (!host) return;
  if (!state.carregado) { host.innerHTML = '<div class="pa-page"><p class="pa-empty">Carregando o plano anual…</p></div>'; return; }
  if (state.erro) { host.innerHTML = `<div class="pa-page"><p class="pa-alert">Não foi possível abrir o plano anual: ${esc(state.erro)}</p><button class="pa-btn" onclick="planoRecarregar()">Tentar de novo</button></div>`; return; }
  if (!state.planos.length) { host.innerHTML = '<div class="pa-page"><section class="pa-hero"><h1>🎯 Plano anual</h1><p>Seu login ainda não tem plano anual de nenhuma secretaria para ver. Se precisar, peça ao administrador.</p></section></div>'; return; }
  const p = state.planos.find(x => x.id === state.plano) || state.planos[0];
  const secsComPlano = [...new Set(state.planos.map(x => String(x.secretaria_id)))];
  const todos = state.itens.filter(i => i.plano_id === p.id), r = resumoPlano(todos), lista = filtrados(), marca = podeMarcar(p.id);
  const secoes = [...new Set(todos.map(i => i.secao))];
  const mesAtual = new Date().getMonth() + 1, doMes = todos.filter(i => i.mes === mesAtual && i.status !== 'executado');
  const resp = responsaveisDe(p.id), docs = state.docs.filter(d => d.plano_id === p.id || (!d.plano_id && d.ano === p.ano));
  const grupos = []; lista.forEach(i => { let g = grupos.find(x => x.nome === i.secao); if (!g) grupos.push(g = {nome: i.secao, itens: []}); g.itens.push(i); });

  host.innerHTML = `<div class="pa-page">
  ${secsComPlano.length > 1 ? `<nav class="pa-tabs" aria-label="Planos por secretaria">${secsComPlano.map(sid => { const ps = state.planos.filter(x => String(x.secretaria_id) === sid), anosS = ps.map(x => x.ano).sort((a, b) => a - b); return `<button type="button" class="pa-tab${sid === String(p.secretaria_id) ? ' is-on' : ''}" onclick="planoEscolherSec('${esc(sid)}')"><b>${esc(secNome(sid))}</b><small>${ps.length === 1 ? 'plano de ' + anosS[0] : 'planos de ' + anosS.join(', ')}</small></button>`; }).join('')}</nav>` : ''}
  <section class="pa-faixa-anos" aria-label="Anos do plano de ${esc(secNome(p.secretaria_id))}"><h2>📅 Anos do plano <small>${esc(secNome(p.secretaria_id))}</small></h2><div class="pa-anos">${anosDe(p.secretaria_id).map(a => subcardAno(p.secretaria_id, a, Number(a) === Number(p.ano), true)).join('')}</div></section>
  <section class="pa-hero">
    <div class="pa-hero-txt">
      <span class="pa-kicker">🎯 Plano anual ${esc(p.ano)} · ${esc(secNome(p.secretaria_id))}</span>
      <h1>${esc(p.titulo)}</h1>
      ${p.lema ? `<p class="pa-lema">“${esc(p.lema)}”</p>` : ''}
      <p class="pa-meta">${[p.vigencia, p.coordenacao].filter(Boolean).map(esc).join(' · ')}</p>
    </div>
    <div class="pa-score"><strong>${r.pct}%</strong><span>executado</span></div>
    <div class="pa-hero-bar">${barra(r)}
      <div class="pa-counts">${ORDEM.map(s => `<button type="button" class="pa-count is-${s}${state.status === s ? ' is-on' : ''}" onclick="planoFiltro('status','${state.status === s ? '' : s}')"><b>${r[s]}</b> ${STATUS_PLANO[s].rotulo}</button>`).join('')}<span class="pa-count is-total"><b>${r.total}</b> itens</span></div>
    </div>
    <div class="pa-actions">
      <button type="button" class="pa-btn primary" onclick="planoRelatorio()">🖨️ Relatório em PDF</button>
      ${state.verTudo ? (docs.length ? docs.map(d => `<button type="button" class="pa-btn" onclick="planoDocumento('${d.id}')">📄 PDF completo do plano</button>`).join('') : '') : ''}
      ${window.S?.isAdmin ? `<button type="button" class="pa-btn" onclick="planoAnexarPdf('${p.id}')">📎 ${docs.length ? 'Trocar' : 'Anexar'} o PDF completo</button>` : ''}
    </div>
  </section>

  <section class="pa-resp">
    <div><b>👤 Quem marca a situação:</b> ${resp.length ? esc(resp.join(', ')) : 'ninguém delegado ainda (só administradores)'}${marca ? ' <span class="pa-voce">Você pode marcar</span>' : ' <span class="pa-voce is-ver">Você acompanha</span>'}</div>
    ${window.S?.isAdmin ? `<button type="button" class="pa-btn small" onclick="planoResponsaveis('${p.id}')">Escolher responsáveis</button>` : ''}
  </section>

  ${doMes.length ? `<section class="pa-mes"><h2>📌 Previstos para ${MESES[mesAtual - 1].toLowerCase()} <small>${doMes.length} ainda não ${doMes.length === 1 ? 'executado' : 'executados'}</small></h2><div class="pa-mes-list">${doMes.map(i => `<a href="#pa-${i.id}" class="pa-mes-item is-${esc(i.status)}" onclick="event.preventDefault();planoIr('${i.id}')"><span>${esc(i.codigo)}</span> ${esc(i.titulo)}</a>`).join('')}</div></section>` : ''}

  <section class="pa-filtros" aria-label="Filtros">
    <input type="search" placeholder="Buscar no plano (ex.: Outubro Rosa, Sala Lilás)" value="${esc(state.q)}" oninput="planoBusca(this.value)" aria-label="Buscar no plano">
    <select onchange="planoFiltro('secao',this.value)" aria-label="Seção"><option value="">Todas as seções</option>${secoes.map(s => `<option${state.secao === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
    <select onchange="planoFiltro('mes',this.value)" aria-label="Mês"><option value="">Todos os meses</option>${MESES.map((m, k) => `<option value="${k + 1}"${state.mes === String(k + 1) ? ' selected' : ''}>${m}</option>`).join('')}</select>
    <select onchange="planoFiltro('status',this.value)" aria-label="Situação"><option value="">Todas as situações</option>${ORDEM.map(s => `<option value="${s}"${state.status === s ? ' selected' : ''}>${STATUS_PLANO[s].rotulo}</option>`).join('')}</select>
    ${state.status || state.secao || state.mes || state.q ? '<button type="button" class="pa-btn small" onclick="planoLimpar()">Limpar filtros</button>' : ''}
  </section>

  <div id="pa-lista">${grupos.length ? grupos.map(g => { const rg = resumoPlano(state.itens.filter(i => i.plano_id === p.id && i.secao === g.nome)); return `<section class="pa-secao"><header><h2>${esc(g.nome)}</h2><small>${rg.executado} de ${rg.total} executados</small>${barra(rg)}</header><div class="pa-grid">${g.itens.map(i => cartaoItem(i, marca)).join('')}</div></section>`; }).join('') : '<p class="pa-empty">Nenhum item com esses filtros.</p>'}</div>
  </div>`;
}

// open() pelo menu; open({sec, ano}) pelo subcard do ano no card da secretaria (Voltar leva à secretaria).
async function open(pedido) {
  const ok = pedido && typeof pedido === 'object' && pedido.sec;
  state.origem = ok ? String(pedido.sec) : '';
  if (ok) { state.sec = String(pedido.sec); state.ano = Number(pedido.ano) || 0; state.plano = ''; state.status = state.secao = state.mes = state.q = ''; }
  window.rememberWorkspace?.({kind: 'page', id: 'plano-anual'});
  if (ok && state.carregado) escolherPlano();
  render();
  window.scrollTo?.({top: 0});
  await load(); render();
}

function atualizarMenu() {
  const b = document.getElementById('nav-plano'); if (b) b.style.display = state.planos.length || window.S?.isAdmin ? '' : 'none';
}

window.planoRecarregar = async () => { await load(); render(); };
window.planoEscolher = id => { const x = state.planos.find(q => q.id === id); if (!x) return; state.plano = id; state.sec = String(x.secretaria_id); state.ano = Number(x.ano); state.secao = ''; render(); };
window.planoEscolherAno = (sid, ano) => { const x = planoDe(sid, ano); if (x) window.planoEscolher(x.id); };
window.planoEscolherSec = sid => { state.sec = sid; state.ano = 0; state.plano = ''; state.secao = ''; if (state.origem) state.origem = sid; escolherPlano(); render(); };
window.planoFiltro = (k, v) => { state[k] = v; render(); };
window.planoLimpar = () => { state.status = state.secao = state.mes = state.q = ''; render(); };
let tBusca;
window.planoBusca = v => { state.q = v; clearTimeout(tBusca); tBusca = setTimeout(() => { const el = document.activeElement, pos = el?.selectionStart; render(); const inp = document.querySelector('.pa-filtros input'); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (_) { /* sem cursor */ } } }, 250); };
window.planoToggle = (id, aberto) => { if (aberto) state.aberto.add(id); else state.aberto.delete(id); };
window.planoIr = id => { const el = document.getElementById('pa-' + id); if (el) { el.scrollIntoView({behavior: 'smooth', block: 'center'}); el.classList.add('is-flash'); setTimeout(() => el.classList.remove('is-flash'), 1600); } };

window.planoMarcar = async (id, status, obs = null) => {
  const it = state.itens.find(i => i.id === id); if (!it) return;
  if (it.status === status && obs === null) return;
  const antes = {...it};
  Object.assign(it, {status, status_em: new Date().toISOString(), status_por_nome: nomeUsuario(window.S?.me || window.S?.user)}); render();
  const {data, error} = await supabase.rpc('pms_plano_marcar', {p_item: id, p_status: status, p_obs: obs});
  if (error) { Object.assign(it, antes); render(); return toast(error.message || 'Não foi possível mudar a situação.', 'error', 8000); }
  Object.assign(it, data || {});
  render();
  toast(obs !== null ? 'Observação salva.' : `Item ${it.codigo}: ${STATUS_PLANO[status].rotulo}.`, 'success');
};

window.planoNota = id => {
  const it = state.itens.find(i => i.id === id); if (!it) return;
  window.openModal('📝 Observação do item ' + it.codigo, '', `<form id="pa-nota" class="pa-form"><p class="pa-note">${esc(it.titulo)}</p><label>Observação (aparece para todos que veem este plano)<textarea name="obs" rows="4" maxlength="600">${esc(it.observacao || '')}</textarea></label><div class="pa-form-actions"><button type="button" class="pa-btn" onclick="closeModal()">Cancelar</button><button type="submit" class="pa-btn primary">Salvar</button></div></form>`);
  const f = document.getElementById('pa-nota');
  f.onsubmit = async e => { e.preventDefault(); window.closeModal(); await window.planoMarcar(id, it.status, f.obs.value.trim()); };
  f.obs.focus();
};

window.planoHistorico = async id => {
  const it = state.itens.find(i => i.id === id); if (!it) return;
  const {data, error} = await supabase.from('plano_historico').select('de,para,observacao,user_nome,created_at').eq('item_id', id).order('created_at', {ascending: false}).limit(50);
  if (error) return toast(error.message, 'error');
  const linhas = (data || []).map(h => `<li><b>${esc(STATUS_PLANO[h.para]?.rotulo || h.para)}</b>${h.de && h.de !== h.para ? ` <small>(antes: ${esc(STATUS_PLANO[h.de]?.rotulo || h.de)})</small>` : ''}<br><small>${esc(h.user_nome || '')} · ${esc(dataHora(h.created_at))}</small>${h.observacao ? `<p>${esc(h.observacao)}</p>` : ''}</li>`).join('');
  window.openModal('🕘 Histórico do item ' + it.codigo, '', `<div class="pa-form"><p class="pa-note">${esc(it.titulo)}</p>${linhas ? `<ul class="pa-hist">${linhas}</ul>` : '<p class="pa-empty">Ainda não houve mudança de situação neste item.</p>'}<div class="pa-form-actions"><button type="button" class="pa-btn" onclick="closeModal()">Fechar</button></div></div>`);
};

window.planoResponsaveis = planoId => {
  if (!window.S?.isAdmin) return;
  const p = state.planos.find(x => x.id === planoId); if (!p) return;
  const atuais = new Set(state.resp.filter(r => r.plano_id === planoId).map(r => String(r.user_id)));
  const users = [...(window.S?.users || [])].filter(u => u?.id).sort((a, b) => nomeUsuario(a).localeCompare(nomeUsuario(b), 'pt-BR'));
  window.openModal('👤 Quem marca o plano da ' + secNome(p.secretaria_id), '', `<form id="pa-resp" class="pa-form">
    <p class="pa-note">Quem você marcar aqui muda a situação dos itens (Em planejamento, Em execução, Executado). Os outros logins com acesso a esta secretaria só acompanham.</p>
    <input type="search" placeholder="Procurar pessoa" oninput="document.querySelectorAll('#pa-resp .pa-user').forEach(l=>l.hidden=!l.textContent.toLowerCase().includes(this.value.toLowerCase()))">
    <div class="pa-users">${users.map(u => `<label class="pa-user"><input type="checkbox" name="u" value="${esc(u.id)}"${atuais.has(String(u.id)) ? ' checked' : ''}> ${esc(nomeUsuario(u))}</label>`).join('')}</div>
    <p class="pa-form-msg" role="alert"></p>
    <div class="pa-form-actions"><button type="button" class="pa-btn" onclick="closeModal()">Cancelar</button><button type="submit" class="pa-btn primary">Salvar</button></div></form>`);
  const f = document.getElementById('pa-resp');
  f.onsubmit = async e => {
    e.preventDefault();
    const novos = new Set([...f.querySelectorAll('input[name=u]:checked')].map(i => i.value));
    const sai = [...atuais].filter(u => !novos.has(u)), entra = [...novos].filter(u => !atuais.has(u));
    if (sai.length) { const {error} = await supabase.from('plano_responsaveis').delete().eq('plano_id', planoId).in('user_id', sai); if (error) { f.querySelector('.pa-form-msg').textContent = error.message; return; } }
    if (entra.length) { const {error} = await supabase.from('plano_responsaveis').insert(entra.map(u => ({plano_id: planoId, user_id: u, created_by: meuId()}))); if (error) { f.querySelector('.pa-form-msg').textContent = error.message; return; } }
    window.closeModal(); await load(); render(); toast('Responsáveis salvos.', 'success');
  };
};

window.planoDocumento = async id => {
  // A aba do PDF é aberta já no toque (depois do await o navegador bloquearia a aba nova).
  const aba = window.preAbrirPdf?.() || null;
  toast('Abrindo o PDF completo…', 'info', 3000);
  const {data, error} = await supabase.rpc('pms_plano_documento', {p_id: id});
  if (error || !data?.base64) { window.cancelarAbaPdf?.(aba); return toast(error?.message || 'O PDF não foi encontrado.', 'error', 7000); }
  const bin = atob(data.base64), bytes = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  const blob = new Blob([bytes], {type: data.mime || 'application/pdf'}), nome = data.nome || 'plano-anual.pdf';
  // Abre em outra aba que continua mostrando o PDF se o navegador reabrir a aba (js/pdf-viewer.js).
  if (window.verPdf) return window.verPdf(blob, nome, aba);
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
};

window.planoAnexarPdf = planoId => {
  if (!window.S?.isAdmin) return;
  const p = state.planos.find(x => x.id === planoId); if (!p) return;
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf';
  inp.onchange = async () => {
    const f = inp.files?.[0]; if (!f) return;
    if (f.size > 8 * 1024 * 1024) return toast('O PDF passa de 8 MB. Reduza o arquivo e tente de novo.', 'error', 7000);
    const buf = new Uint8Array(await f.arrayBuffer()); let hex = '\\x'; for (const b of buf) hex += b.toString(16).padStart(2, '0');
    toast('Guardando o PDF completo…', 'info', 4000);
    const velhos = state.docs.filter(d => d.plano_id === planoId).map(d => d.id);
    const {error} = await supabase.from('plano_documentos').insert({ano: p.ano, plano_id: planoId, nome: f.name, mime: 'application/pdf', tamanho: f.size, conteudo: hex});
    if (error) return toast(error.message, 'error', 8000);
    if (velhos.length) await supabase.from('plano_documentos').delete().in('id', velhos);
    await load(); render(); toast('PDF completo guardado. Só quem vê tudo consegue abrir.', 'success', 6000);
  };
  inp.click();
};

window.planoRelatorio = async () => {
  const p = state.planos.find(x => x.id === state.plano); if (!p) return;
  const itens = filtrados();
  const filtro = [state.status && STATUS_PLANO[state.status].rotulo, state.secao, state.mes && MESES[Number(state.mes) - 1], state.q && `busca "${state.q}"`].filter(Boolean).join(' · ');
  window.openModal('🖨️ Relatório do plano anual', '', `<form id="pa-rel" class="pa-form">
    <p class="pa-note">${itens.length} ${itens.length === 1 ? 'item' : 'itens'}${filtro ? ' com o filtro: ' + esc(filtro) : ' (o plano inteiro)'}.</p>
    <label class="pa-check"><input type="checkbox" name="completo"> Incluir o texto completo de cada item</label>
    <div class="pa-form-actions"><button type="button" class="pa-btn" onclick="closeModal()">Cancelar</button><button type="submit" class="pa-btn primary">Gerar PDF</button></div></form>`);
  const f = document.getElementById('pa-rel');
  f.onsubmit = async e => { e.preventDefault(); const completo = f.completo.checked; window.closeModal(); await gerarPlanoAnualPdf([p], itens, secNome, {completo, filtro, responsaveis: {[p.id]: responsaveisDe(p.id)}}); };
};

window.workspacePages = window.workspacePages || {};
window.workspacePages['plano-anual'] = open;
window.openPlanoAnual = open;

// Mostra o botão do menu só para quem tem algum plano para ver (ou é administrador).
(async function verificarMenu(t = 0) {
  if (!window.S?.user) { if (t < 60) setTimeout(() => verificarMenu(t + 1), 1000); return; }
  if (window.S?.isAdmin) { const b = document.getElementById('nav-plano'); if (b) b.style.display = ''; return; }
  const {data} = await supabase.from('planos').select('id').limit(1);
  const b = document.getElementById('nav-plano'); if (b && data?.length) b.style.display = '';
})();
