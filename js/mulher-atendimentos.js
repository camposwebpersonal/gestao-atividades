/* ── SECRETARIA DA MULHER › ATENDIMENTOS: escolher a mulher atendida (13/12/2026) ──
 * Pedido da Micheline (via Ricardo): ao registrar um atendimento, o PRIMEIRO campo é uma lista buscável das
 * mulheres acompanhadas (grupo MULHERES CADASTRADAS), por nome, CPF ou data de nascimento. Se ela não estiver
 * na lista, a própria lista oferece "＋ Cadastrar nova mulher": o cadastro novo vai para MULHERES CADASTRADAS
 * (ficha com token do QR, como as demais) e o atendimento fica ligado a ela.
 * O grupo ATENDIMENTOS mostra só os atendimentos lançados ali: a ficha NUNCA é copiada para cá; o atendimento
 * guarda só a ligação (extra_fields._mulher_id, campo interno: o "_" o esconde de cards, colunas e PDFs) e o nome dela como título do lançamento.
 * Ganchos em index.html: openItemModal → mulherAtendDecorar; saveItem → mulherAtendAntesSalvar.
 * Na ficha (secretaria-mulher.js → mulherVer) aparece "🗣️ Atendimentos" com os lançamentos ligados a ela.
 */
(function () {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const dig = s => String(s ?? '').replace(/\D/g, '');
  const S = () => window.S || {};
  const ef = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
  const flag = (g, k) => { const e = ef(g); return Number(g?.[k] ?? e[k]) === 1 || g?.[k] === true || e[k] === true; };
  const val = (r, k) => { const v = window._efv ? window._efv(r, k) : (r?.[k] ?? ef(r)[k]); return v == null ? '' : String(v); };
  const dBR = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const idade = nasc => { const m = String(nasc || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const h = new Date(), n = new Date(+m[1], +m[2] - 1, +m[3]); let a = h.getFullYear() - n.getFullYear(); if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) a--; return a >= 0 && a < 130 ? a : null; };
  const cpfFmt = s => { const d = dig(s); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : String(s || '').trim(); };
  // na lista, o CPF aparece só no fim (o bastante para diferenciar duas mulheres de mesmo nome)
  const cpfCurto = s => { const d = dig(s); return d.length === 11 ? `•••.•••.${d.slice(6, 9)}-${d.slice(9)}` : ''; };
  const token = () => { const b = new Uint8Array(24); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

  const cadGroup = () => (S().secs || []).find(g => flag(g, 'mulher_cadastro'));
  const mulherSecId = () => cadGroup()?.demanda_secretaria_id || window.mulherSecretariaId?.() || '';
  /** Grupo "ATENDIMENTOS" da Secretaria da Mulher (ou qualquer grupo marcado com extra_fields.mulher_atendimento = 1). */
  window.isMulherAtendGroup = g => {
    if (!g || flag(g, 'mulher_cadastro') || flag(g, 'mulher_levantamento')) return false;
    if (flag(g, 'mulher_atendimento')) return true;
    const sec = mulherSecId();
    return !!sec && g.demanda_secretaria_id === sec && /^atendimentos?$/.test(norm(g.name));
  };
  const mulheres = () => { const c = cadGroup(); return c ? (S().items || []).filter(i => i.atividade_id === c.id).sort((a, b) => String(a.description || '').localeCompare(String(b.description || ''), 'pt-BR')) : []; };
  const podeCadastrar = () => { const c = cadGroup(); return !!c && (S().isAdmin || (window.userCanGroup?.(c, 'editar') && window.userCanCreateItems?.() !== false)); };

  // ── busca: nome (palavras em qualquer ordem, sem acento), CPF (só números) ou nascimento (10/05/1990, 10/05, 1990…) ──
  function chave(m) {
    const n = val(m, 'Data de nascimento').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return {nome: norm(`${m.description || ''} ${val(m, 'Nome social')}`), cpf: dig(val(m, 'CPF')), nasc: n ? `${n[3]}${n[2]}${n[1]}` : ''};
  }
  function casa(m, q) {
    const qn = norm(q); if (!qn) return 1;
    const k = chave(m), qd = dig(q);
    if (!/[a-z]/.test(qn)) return qd && (k.cpf.includes(qd) || k.nasc.includes(qd) || (qd.length === 8 && k.nasc === qd)) ? 2 : 0;
    const partes = qn.split(' ');
    if (!partes.every(p => k.nome.includes(p))) return 0;
    return k.nome.startsWith(qn) ? 3 : 2;
  }
  const filtrar = q => mulheres().map(m => [m, casa(m, q)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([m]) => m);

  const linhaInfo = m => [idade(val(m, 'Data de nascimento')) != null ? `${idade(val(m, 'Data de nascimento'))} anos` : '', dBR(val(m, 'Data de nascimento')) ? 'nasc. ' + dBR(val(m, 'Data de nascimento')) : '', cpfCurto(val(m, 'CPF')) ? 'CPF ' + cpfCurto(val(m, 'CPF')) : '', val(m, 'Bairro / localidade')].filter(Boolean).join(' · ');
  const ini = m => String(m.description || '?').trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();

  // estado do formulário aberto (um por vez)
  let st = null;
  const LIMITE = 60;

  /** Chamado por openItemModal depois de abrir a janela. */
  window.mulherAtendDecorar = function (sec, it, isSub) {
    st = null;
    if (isSub || !window.isMulherAtendGroup(sec)) return;
    const box = document.querySelector('#modal-ov .form-grid'), nome = document.getElementById('it-name');
    if (!box || !nome) return;
    const ligada = it ? (S().items || []).find(i => i.id === ef(it)._mulher_id) : null;
    st = {sel: ligada?.id || '', nova: null, criada: '', antigo: it && !ef(it)._mulher_id ? String(it.description || '') : '', q: '', ativo: -1, aberto: false};
    nome.closest('.form-group')?.setAttribute('hidden', '');
    const cad = cadGroup();
    box.insertAdjacentHTML('afterbegin', `<div class="form-group full ma" id="ma">
      <input type="hidden" id="ma-id" data-ef-key="_mulher_id" value="${esc(st.sel)}">
      <label for="ma-busca" class="ma-tit">💜 Mulher atendida *</label>
      <p class="ma-dica">Busque por <b>nome</b>, <b>CPF</b> ou <b>data de nascimento</b>. Se ela ainda não tiver ficha, cadastre por aqui mesmo.</p>
      <div class="ma-escolhida" id="ma-escolhida" hidden></div>
      <div class="ma-combo" id="ma-combo">
        <input type="search" id="ma-busca" class="ma-input" role="combobox" aria-expanded="false" aria-controls="ma-lista" aria-autocomplete="list" autocomplete="off" placeholder="🔍 Nome, CPF ou nascimento (ex.: 10/05/1990)">
        <ul class="ma-lista" id="ma-lista" role="listbox" aria-label="Mulheres acompanhadas" hidden></ul>
      </div>
      <div class="ma-nova" id="ma-nova" hidden></div>
      ${cad ? '' : '<p class="ma-aviso">O grupo MULHERES CADASTRADAS não foi encontrado para o seu usuário. Peça acesso a quem administra o site.</p>'}
    </div>`);
    const inp = document.getElementById('ma-busca');
    inp.addEventListener('input', () => { st.q = inp.value; st.ativo = -1; abrir(true); });
    inp.addEventListener('focus', () => abrir(true));
    inp.addEventListener('keydown', teclado);
    document.getElementById('ma-lista').addEventListener('mousedown', e => e.preventDefault()); // não perde o foco ao tocar
    inp.addEventListener('blur', () => setTimeout(() => { if (st && document.activeElement !== inp) abrir(false); }, 120));
    pintar();
    if (!st.sel && !st.antigo) setTimeout(() => inp.focus({preventScroll: true}), 60);
  };

  function montar(lista, comNova) {
    const ops = lista.slice(0, LIMITE).map(m => ({m}));
    if (comNova) ops.push({nova: true});
    return {ops, total: lista.length};
  }
  function abrir(on) {
    const ul = document.getElementById('ma-lista'), inp = document.getElementById('ma-busca'); if (!ul || !inp) return;
    st.aberto = !!on; ul.hidden = !on; inp.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (on) desenharLista();
  }
  function desenharLista() {
    const ul = document.getElementById('ma-lista'); if (!ul) return;
    const {ops, total} = montar(filtrar(st.q), podeCadastrar());
    st.ops = ops;
    const q = st.q.trim();
    // o aviso vem antes da opção "＋ Cadastrar nova mulher", que fica sempre no fim
    const aviso = (!total && q ? `<li class="ma-vazio" role="presentation">Nenhuma mulher encontrada com “${esc(q)}”.</li>` : '')
      + (!total && !q ? '<li class="ma-vazio" role="presentation">Ainda não há mulheres cadastradas.</li>' : '')
      + (total > LIMITE ? `<li class="ma-mais" role="presentation">Mostrando ${LIMITE} de ${total}. Digite mais para encontrar.</li>` : '');
    ul.innerHTML = aviso + ops.map((o, i) => o.nova
      ? `<li role="option" id="ma-op-${i}" class="ma-op is-nova ${st.ativo === i ? 'on' : ''}" aria-selected="${st.ativo === i}" data-i="${i}"><span class="ma-av" aria-hidden="true">＋</span><span class="ma-op-txt"><b>Cadastrar nova mulher${q && /[a-zà-ú]/i.test(q) ? `: “${esc(q.toUpperCase())}”` : ''}</b><small>A ficha vai para Mulheres cadastradas</small></span></li>`
      : `<li role="option" id="ma-op-${i}" class="ma-op ${st.ativo === i ? 'on' : ''}" aria-selected="${st.ativo === i}" data-i="${i}"><span class="ma-av" aria-hidden="true">${esc(ini(o.m))}</span><span class="ma-op-txt"><b>${esc(o.m.description || 'Sem nome')}${val(o.m, 'Nome social') ? ` <i>(${esc(val(o.m, 'Nome social'))})</i>` : ''}</b><small>${esc(linhaInfo(o.m) || 'Ficha sem nascimento e CPF')}</small></span></li>`).join('')
;
    ul.querySelectorAll('.ma-op').forEach(li => li.addEventListener('click', () => escolher(Number(li.dataset.i))));
    document.getElementById('ma-busca')?.setAttribute('aria-activedescendant', st.ativo >= 0 ? `ma-op-${st.ativo}` : '');
  }
  function teclado(e) {
    const n = st.ops?.length || 0;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!st.aberto) abrir(true); st.ativo = n ? (st.ativo + 1) % n : -1; desenharLista(); rolar(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); st.ativo = n ? (st.ativo <= 0 ? n - 1 : st.ativo - 1) : -1; desenharLista(); rolar(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (st.ativo >= 0) escolher(st.ativo); else if (n === 1 || (n === 2 && st.ops[1].nova && st.q.trim())) escolher(0); }
    else if (e.key === 'Escape') { if (st.aberto) { e.stopPropagation(); abrir(false); } }
  }
  const rolar = () => document.getElementById(`ma-op-${st.ativo}`)?.scrollIntoView({block: 'nearest'});

  function escolher(i) {
    const o = st.ops?.[i]; if (!o) return;
    if (o.nova) { novaMulher(st.q); return; }
    st.sel = o.m.id; st.nova = null; abrir(false); pintar();
  }
  window.mulherAtendTrocar = () => { st.sel = ''; st.nova = null; st.criada = ''; st.antigo = ''; pintar(); const inp = document.getElementById('ma-busca'); if (inp) { inp.value = st.q = ''; inp.focus(); } };

  function novaMulher(q) {
    const t = String(q || '').trim(), d = dig(t), letras = /[a-zà-ú]/i.test(t);
    st.sel = ''; st.nova = {nome: letras ? t.toUpperCase() : '', nasc: '', cpf: !letras && d.length === 11 ? cpfFmt(d) : '', tel: ''};
    abrir(false); pintar();
    setTimeout(() => document.getElementById(st.nova.nome ? 'ma-n-nasc' : 'ma-n-nome')?.focus(), 30);
  }
  window.mulherAtendCancelarNova = () => { st.nova = null; pintar(); document.getElementById('ma-busca')?.focus(); };

  // mostra o que está escolhido: a mulher (cartão), o formulário curto da nova mulher ou a busca
  function pintar() {
    const m = st.sel ? (S().items || []).find(i => i.id === st.sel) : null;
    const cartao = document.getElementById('ma-escolhida'), combo = document.getElementById('ma-combo'), nova = document.getElementById('ma-nova'), hid = document.getElementById('ma-id');
    if (!cartao || !combo || !nova) return;
    if (hid) hid.value = m ? m.id : '';
    nomeDoLancamento(m ? m.description : st.antigo);
    cartao.hidden = !(m || st.antigo); combo.hidden = !!(m || st.antigo || st.nova); nova.hidden = !st.nova;
    if (m) cartao.innerHTML = `<span class="ma-av lg" aria-hidden="true">${esc(ini(m))}</span><span class="ma-op-txt"><b>${esc(m.description)}</b><small>${esc(linhaInfo(m) || 'Ficha em Mulheres cadastradas')}</small></span><button type="button" class="ma-trocar" onclick="mulherAtendTrocar()">Trocar</button>`;
    else if (st.antigo) cartao.innerHTML = `<span class="ma-av lg" aria-hidden="true">💜</span><span class="ma-op-txt"><b>${esc(st.antigo)}</b><small>Atendimento antigo, ainda sem ligação com uma ficha</small></span><button type="button" class="ma-trocar" onclick="mulherAtendTrocar()">Escolher ficha</button>`;
    if (st.nova) {
      const n = st.nova;
      nova.innerHTML = `<div class="ma-nova-top"><b>＋ Nova mulher</b><small>Fica em Mulheres cadastradas. Os outros dados da ficha podem ser completados depois.</small></div>
        <div class="ma-nova-grid">
          <label class="is-full"><span>Nome completo *</span><input type="text" id="ma-n-nome" value="${esc(n.nome)}" autocomplete="off" autocapitalize="characters"></label>
          <label><span>Data de nascimento</span><input type="date" id="ma-n-nasc" value="${esc(n.nasc)}"></label>
          <label><span>CPF</span><input type="text" id="ma-n-cpf" inputmode="numeric" value="${esc(n.cpf)}" placeholder="000.000.000-00" maxlength="14"></label>
          <label class="is-full"><span>Telefone</span><input type="text" id="ma-n-tel" inputmode="tel" value="${esc(n.tel)}"></label>
        </div>
        <p class="ma-repetida" id="ma-repetida" hidden></p>
        <button type="button" class="ma-voltar" onclick="mulherAtendCancelarNova()">← Voltar para a lista</button>`;
      const lerNova = () => { n.nome = document.getElementById('ma-n-nome').value; n.nasc = document.getElementById('ma-n-nasc').value; n.cpf = document.getElementById('ma-n-cpf').value; n.tel = document.getElementById('ma-n-tel').value; nomeDoLancamento(n.nome.toUpperCase()); avisoRepetida(); };
      nova.querySelectorAll('input').forEach(i => i.addEventListener('input', lerNova));
      document.getElementById('ma-n-cpf').addEventListener('blur', e => { e.target.value = n.cpf = cpfFmt(e.target.value); avisoRepetida(); });
      nomeDoLancamento(n.nome); avisoRepetida();
    }
  }
  // evita ficha repetida: mesmo CPF, ou mesmo nome com a mesma data de nascimento
  function repetida(n) {
    const cpf = dig(n?.cpf), nome = norm(n?.nome);
    return mulheres().find(m => (cpf.length === 11 && dig(val(m, 'CPF')) === cpf) || (nome && n.nasc && norm(m.description) === nome && val(m, 'Data de nascimento') === n.nasc));
  }
  function avisoRepetida() {
    const p = document.getElementById('ma-repetida'), r = repetida(st.nova); if (!p) return;
    p.hidden = !r;
    if (r) { p.innerHTML = `Já existe uma ficha com esses dados: <b>${esc(r.description)}</b>. <button type="button" onclick="mulherAtendUsar('${esc(r.id)}')">Usar esta ficha</button>`; }
  }
  window.mulherAtendUsar = id => { st.sel = id; st.nova = null; pintar(); };
  function nomeDoLancamento(v) { const el = document.getElementById('it-name'); if (!el || el.value === (v || '')) return; el.value = v || ''; el.dispatchEvent(new Event('input', {bubbles: true})); }

  /** Chamado por saveItem antes de gravar. Devolve false para não salvar. Cria a ficha nova, se for o caso. */
  window.mulherAtendAntesSalvar = async function (group, isSub) {
    if (isSub || !st || !window.isMulherAtendGroup(group) || !document.getElementById('ma')) return true;
    if (st.sel) { const m = (S().items || []).find(i => i.id === st.sel); if (m) { nomeDoLancamento(m.description); return true; } }
    if (!st.nova) {
      if (st.antigo) return true; // atendimento antigo sem ficha ligada: continua editável
      window.toast('Escolha a mulher atendida na lista (ou cadastre uma nova).', 'error');
      abrir(true); document.getElementById('ma-busca')?.focus(); return false;
    }
    const n = st.nova, nome = String(n.nome || '').trim().replace(/\s+/g, ' ').toUpperCase();
    if (nome.length < 3) { window.toast('Informe o nome completo da nova mulher.', 'error'); document.getElementById('ma-n-nome')?.focus(); return false; }
    const cpf = dig(n.cpf);
    if (cpf && cpf.length !== 11) { window.toast('O CPF precisa ter 11 números (ou deixe em branco).', 'error'); document.getElementById('ma-n-cpf')?.focus(); return false; }
    const dup = repetida(n); if (dup) { window.toast(`Já existe a ficha de ${dup.description}. Toque em “Usar esta ficha”.`, 'error', 6000); return false; }
    const cad = cadGroup();
    if (!cad || !podeCadastrar()) { window.toast('Seu usuário não pode cadastrar mulheres. Peça acesso a Mulheres cadastradas.', 'error', 7000); return false; }
    if (!st.criada) {
      const extra = {mulher_token: token()};
      if (n.nasc) extra['Data de nascimento'] = n.nasc;
      if (cpf) extra.CPF = cpfFmt(cpf);
      if (String(n.tel || '').trim()) extra.Telefone = String(n.tel).trim();
      const bairro = window.mbPadronizar?.(document.getElementById('it-bairro')?.value || ''); if (bairro) extra['Bairro / localidade'] = bairro; // 📍 o bairro do atendimento vai para a ficha nova
      try {
        const r = await window.addDoc(window.collection(window.db, 'items'), {atividade_id: cad.id, description: nome, observacao: '', extra_fields: extra, item_icon: '💜', item_color: '#7c3aed', order_num: mulheres().length, concluded: 0, created_at: window.serverTimestamp()});
        st.criada = r.id;
        // já entra na lista local: se o atendimento falhar, a ficha não é criada duas vezes
        // (o aviso de gravação local do site às vezes já pôs a ficha na lista: não repete o mesmo id)
        const lista = S().items || [];
        if (!lista.some(i => i.id === r.id)) lista.push({id: r.id, atividade_id: cad.id, description: nome, extra_fields: extra, ...extra});
      } catch (e) { window.toast('Não foi possível cadastrar a mulher: ' + (window.friendlyDbError?.(e) || e.message || e), 'error', 8000); return false; }
    }
    st.sel = st.criada; st.nova = null;
    const hid = document.getElementById('ma-id'); if (hid) hid.value = st.criada;
    nomeDoLancamento(nome);
    window.toast('💜 Ficha criada em Mulheres cadastradas.', 'success');
    return true;
  };

  /** Atendimentos ligados a uma ficha (usado na ficha da mulher). */
  window.mulherAtendDaFicha = function (m) {
    if (!m) return '';
    const grupos = new Map((S().secs || []).filter(window.isMulherAtendGroup).map(g => [g.id, g]));
    if (!grupos.size) return '';
    const lista = (S().items || []).filter(i => grupos.has(i.atividade_id) && ef(i)._mulher_id === m.id)
      .sort((a, b) => String(b.start_date || b.created_at || '').localeCompare(String(a.start_date || a.created_at || '')));
    if (!lista.length) return '';
    return `<section class="mu-sec"><h4>🗣️ Atendimentos <em>${lista.length}</em></h4><ul class="ma-ficha-lista">${lista.map(a => `<li><button type="button" onclick="closeModal();openActivity('${esc(a.atividade_id)}');setTimeout(()=>window.maVer?maVer('${esc(a.atividade_id)}','${esc(a.id)}'):openItemModal('${esc(a.id)}','${esc(a.atividade_id)}',false,null),80)"><b>${esc(dBR(a.start_date || a.created_at) || 'Sem data')}</b><span>${esc(a.observacao || 'Atendimento registrado')}</span></button></li>`).join('')}</ul></section>`;
  };
})();
