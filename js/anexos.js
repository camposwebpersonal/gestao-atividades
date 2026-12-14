/* ── 📎 ANEXOS (PDF ou imagem) EM QUALQUER LANÇAMENTO (pedido do Ricardo, 13/12/2026) ───────────────────────────
   "Associar em cada lançamento o PDF ou a imagem, para visualizar na hora… em qualquer lançamento do site."
   • Cada arquivo é guardado UMA vez no cofre privado `anexos` (Supabase Storage) e ligado a quantos lançamentos
     quiser (tabelas public.anexos + public.anexo_links; entidade = 'conta' | 'item' | 'subitem').
     Fatura agrupada com 10 contas = 1 arquivo e 10 ligações; o mesmo arquivo enviado de novo é reconhecido pela
     "impressão digital" (sha256) e reaproveitado, sem ocupar espaço outra vez.
   • Conta tem dois tipos de anexo (pedido do Ricardo, 14/12/2026): 📄 Fatura (a conta a pagar) e 🧾 Comprovante de
     pagamento (relação de empenhos pagos, recibo, PIX…). O tipo fica na ligação (anexo_links.tipo); quem não escolhe
     recebe o tipo pelo nome do arquivo (mesma regra do banco, anexo_tipo_pelo_nome). Dá para trocar no visualizador.
   • Em cada lançamento com anexo aparece o botão "📄 Fatura", "🧾 Comprovante" ou "📎 Anexo". Ele abre o arquivo por link assinado
     que expira em minutos; só quem pode ver aquele espaço consegue (mesma regra do banco: pms_my_group_ids()).
   • No formulário (＋ Lançar conta, ✏️ Editar conta, ✏️ item/subitem): 📄 Escolher PDF ou imagem, 📷 Tirar foto,
     arrastar/colar, ou 📂 Usar um já enviado. Fotos são diminuídas no aparelho antes de subir (≈1600 px, JPEG 0,72).
   • No visualizador: 🔗 Usar em outros lançamentos, nº da página dentro do PDF, ↗ Abrir em tela cheia, ⬇️ Baixar,
     ✂️ Tirar deste lançamento (o arquivo só sai do cofre quando ninguém mais usa).
   • Todo acesso ao armazenamento passa por W.anexosCofre (enviar / link / apagar): para mudar de lugar no futuro
     (ex.: Cloudflare R2) basta trocar esse objeto.
   Não mexe em js/contas-facil.js (o bot do Telegram empacota aquele arquivo para os PDFs): a ligação com o formulário
   de contas é feita aqui, por fora. Testes: tests/anexos.test.cjs e tests/anexos.browser.cjs. */
(function(){
  const W = window;
  const BUCKET = 'anexos';
  const MAX_BYTES = 10 * 1024 * 1024;     // limite do cofre (igual ao bucket)
  const AVISO_PDF = 4 * 1024 * 1024;       // PDF acima disso: avisa que ocupa muito espaço
  const FOTO_LADO = 1600;                  // maior lado da foto depois de diminuída (lê bem uma fatura)
  const FOTO_QUALIDADE = 0.72;
  const LINK_SEGUNDOS = 600;               // link assinado vale 10 minutos
  const ENT = {conta: {um: 'fatura ou comprovante', tab: 'contas'}, item: {um: 'anexo', tab: 'items'}, subitem: {um: 'anexo', tab: 'subitems'}};

  const e = s => (typeof W.esc === 'function' ? W.esc(s) : String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'));
  const js = s => e(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
  const money = v => 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const st = () => W.S || {contas: [], subitems: [], items: []};
  const db = () => W.db;
  const toast = (msg, tipo = 'success', ms = 4000) => (W.toast ? W.toast(msg, tipo, ms) : console.log(msg));
  const quem = () => { const S = st(); return S.me?.displayName || S.user?.displayName || String(S.user?.email || '').split('@')[0] || 'Usuário'; };
  const chave = (ent, id) => `${ent}:${id}`;
  // tipo do anexo de conta: igual à função do banco anexo_tipo_pelo_nome (supabase/migrations/20261214100000_…)
  const TIPOS = {
    fatura: {ico: '📄', um: 'fatura', ums: 'faturas', Um: 'Fatura', titulo: 'Fatura da conta', outro: 'comprovante'},
    comprovante: {ico: '🧾', um: 'comprovante', ums: 'comprovantes', Um: 'Comprovante', titulo: 'Comprovante de pagamento', outro: 'fatura'}
  };
  const tipoPeloNome = nome => /(empenhos? pagos?|comprovante|recibo|pagamento|transferencia|\bpix\b|\bted\b|quitad|\bpago\b|\bpaga\b)/
    .test(String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) ? 'comprovante' : 'fatura';
  W.anexoTipoPeloNome = tipoPeloNome;
  const doTipo = (l, tipo) => tipo ? l.filter(x => x.tipo === tipo) : l;
  const lista = ent => ent === 'conta' ? (st().contas || []) : ent === 'item' ? (st().items || []) : (st().subitems || []);
  // anexo de um CAMPO do cadastro (ex.: foto do relógio): entidade_id = '<id do local>#<CAMPO sem acento e espaço>'
  const campoNorm = k => norm(k).replace(/[^A-Z0-9]/g, '');
  const baseId = id => String(id == null ? '' : id).split('#')[0];
  const campoDoId = id => { const i = String(id || '').indexOf('#'); return i < 0 ? '' : String(id).slice(i + 1); };
  const registro = (ent, id) => lista(ent).find(r => r.id === baseId(id)) || null;
  const rotulos = new Map(); // CAMPO → nome como aparece na tela (campo ainda vazio não está no cadastro)
  function campoNome(ent, id){
    const cn = campoDoId(id); if (!cn) return '';
    const r = registro(ent, id);
    const campos = r ? (W.cadastroLinks?.fields ? W.cadastroLinks.fields(r) : (r.extra_fields || {})) : {};
    const k = Object.keys(campos || {}).find(x => campoNorm(x) === cn);
    const nome = k || rotulos.get(cn) || cn;
    return nome.charAt(0) + nome.slice(1).toLowerCase();
  }

  /* ── peças puras ── */
  function tamanhoTxt(bytes){
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return (n / 1024 / 1024).toLocaleString('pt-BR', {maximumFractionDigits: 1}) + ' MB';
  }
  function tipoArquivo(mime, nome){
    const m = String(mime || '').toLowerCase(), n = String(nome || '').toLowerCase();
    if (m === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
    if (/^image\/(jpeg|png|webp)$/.test(m) || /\.(jpe?g|png|webp)$/.test(n)) return 'imagem';
    if (m.startsWith('image/') || /\.(heic|heif|gif|bmp|avif)$/.test(n)) return 'imagem-outra'; // vira JPEG no aparelho
    return '';
  }
  function extensao(mime){ return mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'; }
  function caminho(espaco, mime, agora = new Date(), id = (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`)){
    const pasta = String(espaco || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!pasta) throw new Error('Lançamento sem espaço definido.');
    return `${pasta}/${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, '0')}/${id}.${extensao(mime)}`;
  }
  function nomeLimpo(nome, mime){
    let n = String(nome || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!n) n = mime === 'application/pdf' ? 'anexo.pdf' : 'anexo.jpg';
    return n;
  }
  // Contas que provavelmente estão no mesmo arquivo: mesmo espaço; pontos por mesmo fornecedor, mesmo mês,
  // mesmo vencimento, mesma inscrição, mesmo local e lançadas juntas. As já ligadas ficam de fora.
  function sugerirContas(base, contas, jaLigadas = new Set(), limite = 12){
    if (!base) return [];
    const forn = norm(base.fornecedor), mes = base.mes_ano || '', venc = base.data_vencimento || '', insc = norm(base.inscricao), tipo = base.tipo || '';
    const criada = Date.parse(base.created_at || '') || 0;
    return contas.filter(c => c.id !== base.id && c.atividade_id === base.atividade_id && !jaLigadas.has(c.id))
      .map(c => {
        let p = 0;
        if (forn && norm(c.fornecedor) === forn) p += 3;
        if (mes && c.mes_ano === mes) p += 3;
        if (venc && c.data_vencimento === venc) p += 2;
        if (tipo && c.tipo === tipo) p += 1;
        if (insc && norm(c.inscricao) === insc) p += 2;
        if (base.subitem_id && c.subitem_id === base.subitem_id) p += 1;
        const t = Date.parse(c.created_at || '') || 0;
        if (criada && t && Math.abs(t - criada) < 5 * 60 * 1000) p += 2;
        return {c, p};
      })
      .filter(x => x.p >= 5)
      .sort((a, b) => b.p - a.p || String(a.c.mes_ano).localeCompare(String(b.c.mes_ano)))
      .slice(0, limite).map(x => x.c);
  }
  async function sha256Hex(blob){
    const buf = await blob.arrayBuffer();
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  W.anexosPuras = {tamanhoTxt, tipoArquivo, caminho, nomeLimpo, sugerirContas, extensao};

  /* ── onde os arquivos moram (troque só este objeto para mudar de serviço) ── */
  const Cofre = W.anexosCofre = {
    async enviar(path, blob, mime){ const r = await db().storage.from(BUCKET).upload(path, blob, {contentType: mime, cacheControl: '31536000', upsert: false}); if (r.error) throw r.error; },
    async link(path, segundos = LINK_SEGUNDOS, baixarComo = null){
      const r = await db().storage.from(BUCKET).createSignedUrl(path, segundos, baixarComo ? {download: baixarComo} : undefined);
      if (r.error) throw r.error; return r.data.signedUrl;
    },
    async apagar(paths){ await db().storage.from(BUCKET).remove(paths); }
  };

  /* ── foto: diminui no aparelho (mantém legível) ── */
  async function diminuirImagem(file){
    const tipo = tipoArquivo(file.type, file.name);
    let bmp = null;
    try { bmp = await createImageBitmap(file, {imageOrientation: 'from-image'}); }
    catch (err) {
      try { bmp = await createImageBitmap(file); } catch (err2) { if (tipo === 'imagem') return {blob: file, mime: file.type || 'image/jpeg'}; throw new Error('Esta imagem não pôde ser aberta neste aparelho. Tente uma foto JPG ou um PDF.'); }
    }
    const lado = Math.max(bmp.width, bmp.height);
    if (tipo === 'imagem' && file.size <= 300 * 1024 && lado <= FOTO_LADO) { bmp.close?.(); return {blob: file, mime: file.type}; }
    const k = Math.min(1, FOTO_LADO / lado), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h); bmp.close?.();
    const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', FOTO_QUALIDADE));
    if (!blob) { if (tipo === 'imagem') return {blob: file, mime: file.type || 'image/jpeg'}; throw new Error('Não deu para converter esta imagem.'); }
    return blob.size < file.size || tipo !== 'imagem' ? {blob, mime: 'image/jpeg'} : {blob: file, mime: file.type};
  }
  async function prepararArquivo(file){
    const tipo = tipoArquivo(file.type, file.name);
    if (!tipo) throw new Error('Escolha um PDF ou uma imagem (JPG, PNG, WEBP).');
    if (tipo === 'pdf') {
      if (file.size > MAX_BYTES) throw new Error(`Este PDF tem ${tamanhoTxt(file.size)}. O limite é 10 MB. Dá para enviar só as páginas da conta ou uma foto.`);
      return {blob: file, mime: 'application/pdf', nome: nomeLimpo(file.name, 'application/pdf'), grande: file.size > AVISO_PDF};
    }
    const r = await diminuirImagem(file);
    if (r.blob.size > MAX_BYTES) throw new Error('Esta imagem ficou maior que 10 MB mesmo depois de diminuída.');
    let nome = nomeLimpo(file.name, r.mime);
    if (r.mime === 'image/jpeg' && !/\.jpe?g$/i.test(nome)) nome = nome.replace(/\.[a-z0-9]{2,5}$/i, '') + '.jpg';
    return {blob: r.blob, mime: r.mime, nome, original: file.size};
  }

  /* ── dados: lançamento → anexos (lidos uma vez, relidos depois de cada mudança) ── */
  const M = new Map();            // 'ent:id' → [{arquivo, pagina}]
  const A = new Map();            // anexo_id → {…anexo, lancs: Set('ent:id')}
  let carregado = false, carregando = null, falhouEm = 0, ultimaLeitura = 0;
  async function carregar(forcar = false){
    if (carregando) return carregando;
    if (carregado && !forcar) return;
    if (!forcar && Date.now() - falhouEm < 60000) return; // sem internet/erro: tenta de novo daqui a 1 min
    if (!db() || !st().user) return;
    carregando = (async () => {
      // duas leituras simples: ligações e arquivos; a segurança do banco só devolve o que o login pode ver
      const tudo = async (tabela, cols) => {
        const out = [];
        for (let de = 0; de < 50000; de += 1000) {
          const {data, error} = await db().from(tabela).select(cols).order('created_at', {ascending: true}).range(de, de + 999);
          if (error) throw error;
          out.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        return out;
      };
      const [arqs, links] = await Promise.all([
        tudo('anexos', 'id,atividade_id,path,nome,mime,tamanho,created_at,created_by_name'),
        tudo('anexo_links', 'entidade,entidade_id,anexo_id,pagina,tipo,created_at')
      ]);
      M.clear(); A.clear();
      for (const a of arqs) A.set(a.id, {...a, lancs: new Set()});
      for (const l of links) {
        const a = A.get(l.anexo_id); if (!a) continue;
        const k = chave(l.entidade, l.entidade_id);
        a.lancs.add(k);
        if (!M.has(k)) M.set(k, []);
        M.get(k).push({arquivo: a, pagina: l.pagina || null, tipo: l.entidade === 'conta' ? (l.tipo || tipoPeloNome(a.nome)) : null});
      }
      // fatura antes do comprovante, para a ordem ser sempre a mesma
      for (const [k, l] of M) if (k.startsWith('conta:')) l.sort((x, y) => (x.tipo === y.tipo ? 0 : x.tipo === 'fatura' ? -1 : 1));
      carregado = true; ultimaLeitura = Date.now();
    })().catch(err => { falhouEm = Date.now(); console.warn('[anexos] não carregou', err); }).finally(() => { carregando = null; });
    await carregando;
    if (carregado) { preencher(document); try { W.dispatchEvent(new CustomEvent('anexos-prontos')); } catch (_) {} }
  }
  W.anexosRecarregar = () => carregar(true);
  W.anexosCarregar = () => carregar();
  W.anexosProntos = () => carregado;
  W.anexosDe = (ent, id) => (M.get(chave(ent, id)) || []).map(x => ({id: x.arquivo.id, nome: x.arquivo.nome, mime: x.arquivo.mime, path: x.arquivo.path, pagina: x.pagina, tipo: x.tipo}));
  // outra pessoa pode ter anexado algo enquanto a aba estava parada: ao voltar, relê (no máx. a cada 2 min)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && carregado && Date.now() - ultimaLeitura > 120000) carregar(true); });

  /* ── botão em cada lançamento ── */
  W.anexoSlot = (ent, id) => `<span class="cca-slot" data-ent="${e(ent)}" data-cca="${e(id)}"></span>`;
  W.ccaSlot = id => W.anexoSlot('conta', id);
  function botaoHtml(ent, id){
    const l = M.get(chave(ent, id)) || [];
    if (!l.length) return '';
    if (ent === 'conta') { // um botão para cada tipo: 📄 Fatura · 🧾 Comprovante
      return ['fatura', 'comprovante'].map(t => {
        const n = l.filter(x => x.tipo === t).length; if (!n) return '';
        const T = TIPOS[t], txt = n > 1 ? `${n} ${T.ums}` : T.Um;
        return `<button type="button" class="cca-ver cca-ver-${t}" onclick="event.stopPropagation();anexoVer('conta','${js(id)}',0,'${t}')" title="Ver ${n > 1 ? 'as ' + T.ums : (t === 'fatura' ? 'a ' : 'o ') + T.um} desta conta" aria-label="Ver ${T.titulo.toLowerCase()}"><span aria-hidden="true">${T.ico}</span> ${txt}</button>`;
      }).join('');
    }
    const ico = l.every(x => tipoArquivo(x.arquivo.mime) === 'pdf') ? '📄' : l.every(x => tipoArquivo(x.arquivo.mime) === 'imagem') ? '🖼️' : '📎';
    const um = ENT[ent]?.um || 'anexo', Um = um[0].toUpperCase() + um.slice(1);
    const txt = l.length > 1 ? `${l.length} ${um}s` : Um;
    return `<button type="button" class="cca-ver" onclick="event.stopPropagation();anexoVer('${js(ent)}','${js(id)}')" title="Ver o ${um} (PDF ou imagem) deste lançamento" aria-label="Ver ${um} deste lançamento"><span aria-hidden="true">${ico}</span> ${txt}</button>`;
  }
  function slotsProcurar(root){
    (root || document).querySelectorAll?.('.ccf-row[data-conta] .ccf-acts:not([data-cca-ok])').forEach(acts => {
      acts.dataset.ccaOk = '1';
      acts.insertAdjacentHTML('afterbegin', W.anexoSlot('conta', acts.closest('.ccf-row').dataset.conta));
    });
  }
  function preencher(root){
    slotsProcurar(root);
    const slots = (root || document).querySelectorAll?.('.cca-slot') || [];
    if (!slots.length) return;
    if (!carregado) { carregar(); return; }
    slots.forEach(s => {
      if (s.dataset.mini != null) { miniPreencher(s); return; }
      const h = botaoHtml(s.dataset.ent || 'conta', s.dataset.cca); if (s.__cca !== h) { s.innerHTML = h; s.__cca = h; s.classList.toggle('has-cca', !!h); }
    });
  }
  let agendado = 0;
  const agendar = () => { if (agendado) return; agendado = (W.requestAnimationFrame || setTimeout)(() => { agendado = 0; preencher(document); }); };
  if (typeof MutationObserver === 'function') {
    const obs = new MutationObserver(muts => { for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches?.('.cca-slot,.ccf-row') || n.querySelector?.('.cca-slot,.ccf-row'))) { agendar(); return; } });
    const ligarObs = () => obs.observe(document.body, {childList: true, subtree: true});
    if (document.body) ligarObs(); else document.addEventListener('DOMContentLoaded', ligarObs, {once: true});
  }

  /* ── envio e ligação ── */
  const COLS = 'id,atividade_id,path,nome,mime,tamanho,created_at,created_by_name';
  async function enviar(prep, espaco){
    const sha = await sha256Hex(prep.blob);
    const ja = await db().from('anexos').select(COLS).eq('atividade_id', espaco).eq('sha256', sha).maybeSingle();
    if (ja.error) throw ja.error;
    if (ja.data) return {arquivo: ja.data, reaproveitado: true};
    const path = caminho(espaco, prep.mime);
    await Cofre.enviar(path, prep.blob, prep.mime);
    const ins = await db().from('anexos').insert({atividade_id: espaco, path, nome: prep.nome, mime: prep.mime, tamanho: prep.blob.size, sha256: sha, created_by_name: quem()}).select(COLS).single();
    if (ins.error) {
      await Cofre.apagar([path]).catch(() => {});
      if (ins.error.code === '23505') { // alguém enviou o mesmo arquivo ao mesmo tempo
        const de = await db().from('anexos').select(COLS).eq('atividade_id', espaco).eq('sha256', sha).single();
        if (!de.error) return {arquivo: de.data, reaproveitado: true};
      }
      throw ins.error;
    }
    return {arquivo: ins.data, reaproveitado: false};
  }
  async function ligar(anexoId, alvos){ // alvos: [{ent, id, pagina, tipo}] (tipo só em conta; vazio = o banco decide pelo nome)
    const linhas = alvos.map(x => ({entidade: x.ent, entidade_id: x.id, anexo_id: anexoId, pagina: x.pagina || null, tipo: x.ent === 'conta' && TIPOS[x.tipo] ? x.tipo : null, created_by_name: quem()}));
    if (!linhas.length) return;
    const {error} = await db().from('anexo_links').upsert(linhas, {onConflict: 'entidade,entidade_id,anexo_id', ignoreDuplicates: false});
    if (error) throw error;
  }
  async function desligar(anexoId, ent, id){
    const {error} = await db().from('anexo_links').delete().eq('anexo_id', anexoId).eq('entidade', ent).eq('entidade_id', id);
    if (error) throw error;
    // arquivo que ficou sem nenhum lançamento sai do cofre (não ocupa espaço à toa)
    const rest = await db().from('anexo_links').select('anexo_id', {count: 'exact', head: true}).eq('anexo_id', anexoId);
    if (!rest.error && rest.count === 0) {
      const a = A.get(anexoId);
      const del = await db().from('anexos').delete().eq('id', anexoId);
      if (!del.error && a?.path) await Cofre.apagar([a.path]).catch(() => {});
      return true;
    }
    return false;
  }
  const erroTxt = err => {
    const m = String(err?.message || err || '');
    if (W.navigator?.onLine === false || /failed to fetch|network/i.test(m)) return 'Sem internet agora. O arquivo precisa de internet para subir; tente de novo quando a conexão voltar.';
    if (/row-level security|permission|not authorized|403/i.test(m)) return 'Seu login não pode mexer nos anexos deste espaço.';
    if (/exceeded|too large|413|maximum allowed size/i.test(m)) return 'Arquivo grande demais. O limite é 10 MB.';
    if (/mime|not supported|invalid_mime/i.test(m)) return 'Tipo de arquivo não aceito. Use PDF, JPG, PNG ou WEBP.';
    return (typeof W.friendlyDbError === 'function' && W.friendlyDbError(err)) || m;
  };

  /* ── visualizador (janela própria, por cima de tudo, inclusive do formulário) ── */
  const V = {ent: null, id: null, idx: 0, tipo: '', url: '', urlArquivo: '', urlBaixar: ''};
  function descLanc(ent, r){
    if (!r) return 'Lançamento fora do seu acesso ou excluído';
    if (ent === 'conta') {
      const local = st().subitems.find(l => l.id === r.subitem_id);
      return [local?.description || 'Conta', r.tipo, r.mes_ano, money(r.valor)].filter(Boolean).join(' · ');
    }
    const pai = ent === 'subitem' ? (st().items.find(i => i.id === (r.item_id || r.parent_id)) || st().subitems.find(s => s.id === r.parent_id)) : null;
    return [r.description || (ent === 'item' ? 'Lançamento' : 'Subitem'), pai?.description].filter(Boolean).join(' · ');
  }
  function descDe(ent, id){ const r = registro(ent, id), c = campoNome(ent, id); return (c ? `Campo "${c}" · ` : '') + descLanc(ent, r); }
  function fechar(){ const o = document.getElementById('cca-ov'); if (o) o.remove(); document.removeEventListener('keydown', teclaV, true); V.ent = V.id = null; } // mesma fase (true) do addEventListener: senão o Esc continua preso e não fecha a ficha da conta
  function teclaV(ev){ if (ev.key === 'Escape' && document.getElementById('cca-ov')) { ev.preventDefault(); ev.stopPropagation(); fechar(); } }
  W.ccaFechar = W.anexoFechar = fechar;
  const atual = () => { const l = doTipo(M.get(chave(V.ent, V.id)) || [], V.tipo); return l[V.idx] || null; };
  const reabrir = (idx = V.idx) => W.anexoVer(V.ent, V.id, idx, V.tipo);
  W.anexoVer = async function(ent, id, idx = 0, qualTipo = ''){
    await carregar();
    const todos = M.get(chave(ent, id)) || [];
    qualTipo = ent === 'conta' && TIPOS[qualTipo] && todos.some(x => x.tipo === qualTipo) ? qualTipo : '';
    const l = doTipo(todos, qualTipo);
    const um = ENT[ent]?.um || 'anexo';
    if (!l.length) { toast(`Este lançamento ainda não tem ${um}.`, 'info', 3000); return; }
    V.ent = ent; V.id = id; V.tipo = qualTipo; V.idx = Math.max(0, Math.min(idx, l.length - 1));
    const r = registro(ent, id);
    let o = document.getElementById('cca-ov');
    if (!o) {
      o = document.createElement('div'); o.id = 'cca-ov'; o.className = 'cca-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'cca-ttl');
      o.addEventListener('click', ev => { if (ev.target === o) fechar(); });
      document.body.appendChild(o); document.addEventListener('keydown', teclaV, true);
    }
    const sel = l[V.idx], a = sel.arquivo, tipo = tipoArquivo(a.mime);
    const outras = [...a.lancs].filter(k => k !== chave(ent, id));
    const T = ent === 'conta' ? TIPOS[sel.tipo] || TIPOS.fatura : null;
    const titulo = campoDoId(id) ? 'Foto ou arquivo do campo' : T ? T.titulo : 'Anexo do lançamento';
    const nTipo = t => todos.filter(x => x.tipo === t).length;
    // conta com fatura E comprovante: duas abas grandes, uma para cada tipo
    const abasTipo = T && nTipo('fatura') && nTipo('comprovante')
      ? `<div class="cca-tipos" role="tablist" aria-label="Tipo de anexo">${['fatura', 'comprovante'].map(t => `<button type="button" role="tab" class="cca-tipo ${sel.tipo === t ? 'is-on' : ''}" aria-selected="${sel.tipo === t}" onclick="anexoVer('conta','${js(id)}',0,'${t}')"><span aria-hidden="true">${TIPOS[t].ico}</span> ${nTipo(t) > 1 ? nTipo(t) + ' ' + TIPOS[t].ums : TIPOS[t].Um}</button>`).join('')}</div>` : '';
    o.innerHTML = `<div class="cca-box">
      <header class="cca-head"><div class="cca-head-txt"><b id="cca-ttl">${T ? T.ico : '📎'} ${titulo}</b><small>${e(descDe(ent, id))}</small></div><button type="button" class="cca-x" onclick="anexoFechar()" aria-label="Fechar">✕</button></header>
      ${abasTipo}
      ${l.length > 1 ? `<div class="cca-tabs" role="tablist">${l.map((x, i) => `<button type="button" role="tab" class="cca-tab ${i === V.idx ? 'is-on' : ''}" aria-selected="${i === V.idx}" onclick="anexoVer('${js(ent)}','${js(id)}',${i},'${js(V.tipo)}')">${tipoArquivo(x.arquivo.mime) === 'pdf' ? '📄' : '🖼️'} ${e(x.arquivo.nome)}</button>`).join('')}</div>` : ''}
      <div class="cca-view" id="cca-view"><div class="cca-load" role="status">Abrindo o arquivo…</div></div>
      <div class="cca-info" id="cca-info"><span>${tipo === 'pdf' ? '📄 PDF' : '🖼️ Imagem'} · ${e(tamanhoTxt(a.tamanho))}${sel.pagina ? ` · este lançamento está na <b>página ${sel.pagina}</b>` : ''}</span>
        <span>Enviado${a.created_by_name ? ' por ' + e(a.created_by_name) : ''}${a.created_at ? ' em ' + new Date(a.created_at).toLocaleDateString('pt-BR') : ''}</span>
        ${outras.length ? `<button type="button" class="cca-outras" onclick="anexoMostrarOutras()">🧾 O mesmo arquivo serve a mais ${outras.length} lançamento${outras.length > 1 ? 's' : ''}</button>` : ''}</div>
      <div class="cca-acts" id="cca-acts">
        <button type="button" class="cca-b cca-b-main" onclick="anexoAbrir()">↗ Abrir em tela cheia</button>
        ${tipo !== 'pdf' ? '<button type="button" class="cca-b" onclick="anexoAmpliar()">🔍 Ampliar</button>' : ''}
        <button type="button" class="cca-b" onclick="anexoBaixar()">⬇️ Baixar</button>
        <button type="button" class="cca-b" onclick="anexoUsarEmOutros()">🔗 Usar em outros lançamentos</button>
        ${tipo === 'pdf' ? `<button type="button" class="cca-b" onclick="anexoPagina()">${sel.pagina ? '📑 Mudar página' : '📑 Marcar página'}</button>` : ''}
        ${T ? `<button type="button" class="cca-b" onclick="anexoTrocarTipo()" title="Este arquivo está como ${T.um}. Toque se ele for ${TIPOS[T.outro].titulo.toLowerCase()}.">${TIPOS[T.outro].ico} É ${T.outro === 'comprovante' ? 'comprovante de pagamento' : 'fatura'}</button>` : ''}
        <button type="button" class="cca-b cca-b-tirar" onclick="anexoTirar()">✂️ Tirar deste lançamento</button>
      </div>
      <div class="cca-links" id="cca-links" hidden></div>
    </div>`;
    try {
      const [ver, baixar] = await Promise.all([Cofre.link(a.path), Cofre.link(a.path, LINK_SEGUNDOS, a.nome || true).catch(() => '')]);
      if (V.id !== id || V.ent !== ent) return;
      V.urlArquivo = ver; V.urlBaixar = baixar || ver;
      V.url = ver + (tipo === 'pdf' && sel.pagina ? `#page=${sel.pagina}` : '');
      const toque = W.matchMedia?.('(pointer: coarse)')?.matches;
      const view = document.getElementById('cca-view');
      if (tipo === 'pdf') {
        view.innerHTML = toque
          ? `<button type="button" class="cca-pdfcard" onclick="anexoAbrir()"><span class="cca-pdf-ico" aria-hidden="true">📄</span><b>${e(a.nome)}</b><small>Toque para abrir o PDF${sel.pagina ? ` (página ${sel.pagina})` : ''}</small></button>`
          : `<iframe class="cca-frame" src="${e(V.url)}" title="${e(a.nome)}"></iframe>`;
      } else {
        view.innerHTML = `<img class="cca-img" src="${e(ver)}" alt="${e(a.nome)}" onclick="anexoAmpliar()" title="Toque para ampliar">`;
      }
    } catch (err) {
      const view = document.getElementById('cca-view');
      if (view) view.innerHTML = `<div class="cca-erro" role="alert">Não deu para abrir o arquivo agora. ${e(erroTxt(err))}</div>`;
    }
  };
  W.ccaVer = (id, idx = 0, tipo = '') => W.anexoVer('conta', id, idx, tipo);
  // "Fatura" ⇄ "Comprovante de pagamento" (uma fatura que só mostra o que já foi pago vai para comprovante)
  W.anexoTrocarTipo = async function(){
    const sel = atual(); if (!sel || V.ent !== 'conta') return;
    const novo = TIPOS[sel.tipo]?.outro || 'comprovante';
    const {error} = await db().from('anexo_links').update({tipo: novo}).eq('anexo_id', sel.arquivo.id).eq('entidade', 'conta').eq('entidade_id', V.id);
    if (error) { toast(erroTxt(error), 'error', 6000); return; }
    sel.tipo = novo;
    const l = M.get(chave('conta', V.id)) || []; l.sort((x, y) => (x.tipo === y.tipo ? 0 : x.tipo === 'fatura' ? -1 : 1));
    toast(`${TIPOS[novo].ico} Agora está como ${TIPOS[novo].titulo.toLowerCase()}.`, 'success', 3000);
    preencher(document); formAtualizar();
    try { W.dispatchEvent(new CustomEvent('anexos-prontos')); } catch (_) {}
    W.anexoVer('conta', V.id, doTipo(l, novo).indexOf(sel), novo);
  };
  W.anexoAbrir = () => { if (V.url) W.open(V.url, '_blank', 'noopener'); };
  W.anexoBaixar = () => { if (V.urlBaixar) { const a = document.createElement('a'); a.href = V.urlBaixar; a.rel = 'noopener'; a.download = atual()?.arquivo?.nome || ''; document.body.appendChild(a); a.click(); a.remove(); } };
  W.anexoAmpliar = () => { if (V.urlArquivo && typeof W.openImageViewer === 'function') W.openImageViewer([{src: V.urlArquivo, alt: atual()?.arquivo?.nome || ''}], 0, 'Anexo'); else W.anexoAbrir(); };
  W.anexoMostrarOutras = function(){
    const box = document.getElementById('cca-links'), sel = atual(); if (!box || !sel) return;
    if (!box.hidden && box.dataset.modo === 'outras') { box.hidden = true; return; }
    const ks = [...sel.arquivo.lancs].filter(k => k !== chave(V.ent, V.id));
    box.dataset.modo = 'outras'; box.hidden = false;
    box.innerHTML = `<b class="cca-links-ttl">Lançamentos que usam este mesmo arquivo</b><ul class="cca-lista">${ks.map(k => { const [ent, id] = k.split(/:(.+)/); const pg = (M.get(k) || []).find(x => x.arquivo.id === sel.arquivo.id)?.pagina; return `<li>${e(descDe(ent, id))}${pg ? ` <small>· pág. ${pg}</small>` : ''}</li>`; }).join('')}</ul>`;
  };
  W.anexoPagina = async function(){
    const sel = atual(); if (!sel) return;
    const r = W.prompt('Em que página do PDF está este lançamento? (deixe vazio para tirar)', sel.pagina || '');
    if (r === null) return;
    const n = parseInt(String(r).replace(/\D/g, ''), 10);
    const pagina = Number.isFinite(n) && n > 0 ? n : null;
    const {error} = await db().from('anexo_links').update({pagina}).eq('anexo_id', sel.arquivo.id).eq('entidade', V.ent).eq('entidade_id', V.id);
    if (error) { toast(erroTxt(error), 'error', 6000); return; }
    sel.pagina = pagina; toast(pagina ? `Página ${pagina} marcada.` : 'Página tirada.', 'success', 2500);
    reabrir();
  };
  W.anexoTirar = async function(){
    const sel = atual(); if (!sel) return;
    const ent = V.ent, id = V.id;
    const outras = [...sel.arquivo.lancs].filter(k => k !== chave(ent, id)).length;
    const ok = W.confirm(outras ? `Tirar o arquivo deste lançamento? Ele continua em ${outras === 1 ? 'outro lançamento' : `outros ${outras} lançamentos`}.` : 'Tirar o arquivo deste lançamento? Como nenhum outro lançamento usa este arquivo, ele também sai do cofre.');
    if (!ok) return;
    try {
      const apagado = await desligar(sel.arquivo.id, ent, id);
      await carregar(true);
      toast(apagado ? 'Arquivo tirado e apagado do cofre.' : 'Arquivo tirado deste lançamento.', 'success', 3500);
      const tipo = V.tipo;
      if ((M.get(chave(ent, id)) || []).length) W.anexoVer(ent, id, 0, tipo); else fechar();
      formAtualizar();
    } catch (err) { toast(erroTxt(err), 'error', 6000); }
  };
  // 🔗 Usar em outros lançamentos do mesmo espaço: sugestões (contas) + busca, marcar e ligar
  const marcadas = new Set();
  function candidatos(ent, base, jaLigados){
    const espaco = base?.atividade_id, S = st();
    const locais = new Map((S.subitems || []).map(l => [l.id, l]));
    const fontes = ent === 'conta' ? [['conta', S.contas]] : [['item', S.items], ['subitem', S.subitems]];
    const out = [];
    for (const [en, arr] of fontes) for (const r of arr || []) {
      if (r.atividade_id !== espaco || jaLigados.has(chave(en, r.id))) continue;
      if (en === ent && r.id === base.id) continue;
      const txt = en === 'conta'
        ? [locais.get(r.subitem_id)?.description, r.tipo, r.mes_ano, r.numero_fatura, r.inscricao, r.fornecedor, r.observacao, money(r.valor), String(r.valor)].join(' ')
        : [r.description, r.observacao, r.status, ...Object.values(r.extra_fields || {}).filter(v => typeof v === 'string')].join(' ');
      out.push({ent: en, id: r.id, r, txt: norm(txt)});
    }
    return out;
  }
  function linhaEscolha(x){
    const k = chave(x.ent, x.id), r = x.r;
    const extra = x.ent === 'conta' ? `${r.numero_fatura ? ` <small>· fatura ${e(r.numero_fatura)}</small>` : ''}${r.inscricao ? ` <small>· insc. ${e(r.inscricao)}</small>` : ''}` : (x.ent === 'subitem' ? ' <small>· subitem</small>' : '');
    return `<label class="cca-opt"><input type="checkbox" value="${e(k)}" ${marcadas.has(k) ? 'checked' : ''} onchange="anexoMarcar(this)"><span>${e(descLanc(x.ent, r))}${extra}</span></label>`;
  }
  W.anexoUsarEmOutros = function(){
    const box = document.getElementById('cca-links'), sel = atual(); if (!box || !sel) return;
    const base = registro(V.ent, V.id); if (!base) return;
    marcadas.clear();
    const sug = V.ent === 'conta' ? sugerirContas(base, st().contas, new Set([...sel.arquivo.lancs].filter(k => k.startsWith('conta:')).map(k => k.slice(6)))).map(r => ({ent: 'conta', id: r.id, r})) : [];
    box.dataset.modo = 'usar'; box.hidden = false;
    box.innerHTML = `<b class="cca-links-ttl">🔗 Em quais outros lançamentos este arquivo também vale?</b>
      <p class="cca-help">Para faturas, avisos ou documentos que servem a vários lançamentos. O arquivo não é copiado: os marcados passam a apontar para ele.</p>
      <input type="search" id="cca-busca" class="cca-busca" placeholder="${V.ent === 'conta' ? 'Procurar conta: local, mês (12/2026), fatura, inscrição, valor…' : 'Procurar lançamento pelo nome ou por qualquer campo…'}" oninput="anexoBuscar()" autocomplete="off" aria-label="Procurar lançamento">
      <div id="cca-res" class="cca-res">${sug.length ? '<small class="cca-sug">Sugestões (mesmo fornecedor, mês ou vencimento):</small>' + sug.map(linhaEscolha).join('') : '<small class="cca-sug">Procure os lançamentos acima.</small>'}</div>
      <div class="cca-links-acts"><button type="button" class="cca-b" onclick="anexoMarcarTodas()">☑️ Marcar todos da lista</button><button type="button" class="cca-b cca-b-main" id="cca-ligar" onclick="anexoLigarMarcadas()" disabled>🔗 Ligar aos marcados</button></div>`;
    setTimeout(() => document.getElementById('cca-busca')?.focus(), 30);
  };
  W.anexoMarcar = el => { if (el.checked) marcadas.add(el.value); else marcadas.delete(el.value); const b = document.getElementById('cca-ligar'); if (b) { b.disabled = !marcadas.size; b.textContent = marcadas.size ? `🔗 Ligar a ${marcadas.size} marcado${marcadas.size > 1 ? 's' : ''}` : '🔗 Ligar aos marcados'; } };
  W.anexoMarcarTodas = () => document.querySelectorAll('#cca-res input[type=checkbox]').forEach(el => { if (!el.checked) { el.checked = true; W.anexoMarcar(el); } });
  W.anexoBuscar = function(){
    const q = norm(document.getElementById('cca-busca')?.value || ''), sel = atual(), res = document.getElementById('cca-res'); if (!res || !sel) return;
    const base = registro(V.ent, V.id);
    if (!q) { res.innerHTML = '<small class="cca-sug">Procure os lançamentos acima.</small>'; return; }
    const toks = q.split(/\s+/).filter(Boolean);
    const achados = candidatos(V.ent, base, sel.arquivo.lancs).filter(x => toks.every(t => x.txt.includes(t))).slice(0, 40);
    res.innerHTML = achados.length ? achados.map(linhaEscolha).join('') : '<small class="cca-sug">Nenhum lançamento encontrado com isso.</small>';
  };
  W.anexoLigarMarcadas = async function(){
    const sel = atual(); if (!sel || !marcadas.size) return;
    const alvos = [...marcadas].map(k => { const [ent, id] = k.split(/:(.+)/); return {ent, id, tipo: sel.tipo}; }); // mesmo tipo (fatura/comprovante)
    const b = document.getElementById('cca-ligar'); if (b) b.disabled = true;
    try {
      await ligar(sel.arquivo.id, alvos);
      marcadas.clear();
      await carregar(true);
      toast(`✓ Arquivo ligado a mais ${alvos.length} lançamento${alvos.length > 1 ? 's' : ''}.`, 'success', 4000);
      reabrir();
    } catch (err) { toast(erroTxt(err), 'error', 6000); if (b) b.disabled = false; }
  };

  /* ── no formulário: escolher o arquivo; ele sobe quando o lançamento é salvo ── */
  /* ── 📷 foto/arquivo em CADA CAMPO do cadastro do local (pedido do Ricardo, 13/12/2026) ──
     "cada campo de cada cadastro eu posso inserir a imagem … referente àquele campo" (relógio, hidrômetro, matrícula…).
     Mesmo cofre e mesmas tabelas: a ligação usa entidade 'subitem' (ou 'item') e entidade_id '<id>#<CAMPO>'.
     Ao lado do campo aparecem as miniaturas (toque abre o visualizador) e os botões 📎 Arquivo / 📷 Foto. */
  const urlCache = new Map(); // path → {url, ate}
  async function urlMini(path){
    const c = urlCache.get(path); if (c && c.ate > Date.now()) return c.url;
    const url = await Cofre.link(path, LINK_SEGUNDOS);
    urlCache.set(path, {url, ate: Date.now() + (LINK_SEGUNDOS - 60) * 1000});
    return url;
  }
  function miniPreencher(s){
    const ent = s.dataset.ent || 'subitem', id = s.dataset.cca;
    const l = M.get(chave(ent, id)) || [];
    const assin = l.map(x => x.arquivo.id).join(',');
    if (s.__mini === assin) return;
    s.__mini = assin; s.classList.toggle('has-cca', !!l.length);
    s.innerHTML = l.map((x, i) => {
      const pdf = tipoArquivo(x.arquivo.mime) === 'pdf';
      return `<button type="button" class="cca-mini ${pdf ? 'is-pdf' : ''}" onclick="event.stopPropagation();anexoVer('${js(ent)}','${js(id)}',${i})" title="Ver ${e(x.arquivo.nome)}" aria-label="Ver ${pdf ? 'PDF' : 'foto'} ${e(x.arquivo.nome)}">${pdf ? '<span aria-hidden="true">📄</span>' : `<img alt="" data-path="${e(x.arquivo.path)}" loading="lazy">`}</button>`;
    }).join('');
    s.querySelectorAll('img[data-path]').forEach(img => { urlMini(img.dataset.path).then(u => { img.src = u; }).catch(() => { img.replaceWith(Object.assign(document.createElement('span'), {textContent: '🖼️'})); }); });
  }
  W.anexoCampoSlot = (ent, id, campo) => `<span class="cca-slot cca-minis" data-mini="" data-ent="${e(ent)}" data-cca="${e(baseId(id) + '#' + campoNorm(campo))}"></span>`;
  W.anexoCampoPodeEnviar = (ent, id) => {
    const S = st(); if (S.isAdmin) return true;
    const r = registro(ent, id); if (!r) return false;
    return typeof W.userCanGroup === 'function' ? !!W.userCanGroup(r.atividade_id, 'editar') : false;
  };
  // botões + miniaturas para colocar ao lado de um campo
  W.anexoCampoHtml = function(ent, id, campo, podeEnviar){
    if (!id || !campo) return '';
    const alvo = baseId(id) + '#' + campoNorm(campo);
    if (!rotulos.has(campoNorm(campo))) rotulos.set(campoNorm(campo), String(campo));
    const pode = podeEnviar == null ? W.anexoCampoPodeEnviar(ent, id) : podeEnviar;
    const rot = e(String(campo).charAt(0) + String(campo).slice(1).toLowerCase());
    return `<span class="cca-campo">${W.anexoCampoSlot(ent, id, campo)}${pode ? `<label class="cca-campo-b" title="Anexar PDF ou imagem a ${rot}"><span aria-hidden="true">📎</span><span class="sr-only">Anexar arquivo a ${rot}</span><input type="file" accept="application/pdf,image/*,.pdf" onchange="anexoCampoEnviar(this,'${js(ent)}','${js(alvo)}')"></label><label class="cca-campo-b" title="Tirar foto de ${rot}"><span aria-hidden="true">📷</span><span class="sr-only">Tirar foto de ${rot}</span><input type="file" accept="image/*" capture="environment" onchange="anexoCampoEnviar(this,'${js(ent)}','${js(alvo)}')"></label>` : ''}</span>`;
  };
  W.anexoCampoEnviar = async function(el, ent, alvo){
    const f = el.files?.[0]; el.value = ''; if (!f) return;
    const r = registro(ent, alvo);
    if (!r) { toast('Salve o cadastro primeiro; depois anexe a foto do campo.', 'warning', 5000); return; }
    const bt = el.closest('.cca-campo-b'); bt?.classList.add('is-busy');
    try {
      const prep = await prepararArquivo(f);
      const {arquivo, reaproveitado} = await enviar(prep, r.atividade_id);
      await ligar(arquivo.id, [{ent, id: alvo}]);
      await carregar(true);
      toast(reaproveitado ? '📎 Foto ligada ao campo (o mesmo arquivo já estava guardado, nada foi duplicado).' : `📷 Guardado no campo "${campoNome(ent, alvo)}".`, 'success', 4500);
    } catch (err) {
      toast('Não deu para guardar o arquivo: ' + erroTxt(err), 'error', 8000);
    } finally { bt?.classList.remove('is-busy'); }
  };

  let P = null;  // arquivo escolhido (ainda não enviado) ou já existente {existente: anexo}
  function formHtml(ent, reg, espaco, numero){
    P = null;
    const um = ENT[ent]?.um || 'anexo', Um = um[0].toUpperCase() + um.slice(1);
    const corpo = `<label>📎 ${ent === 'conta' ? 'Fatura ou comprovante de pagamento' : Um} <em>PDF ou foto (opcional)</em></label>
      <div id="cca-form-atuais" class="cca-form-atuais" data-ent="${e(ent)}" data-id="${e(reg?.id || '')}" data-sec="${e(espaco || reg?.atividade_id || '')}">${atuaisHtml(ent, reg?.id)}</div>
      <div class="cca-pick">
        <label class="cca-pick-btn"><span aria-hidden="true">📄</span> Escolher PDF ou imagem<input type="file" accept="application/pdf,image/*,.pdf" class="cca-file" onchange="anexoEscolher(this)"></label>
        <label class="cca-pick-btn cca-cam"><span aria-hidden="true">📷</span> Tirar foto<input type="file" accept="image/*" capture="environment" class="cca-file" onchange="anexoEscolher(this)"></label>
        <button type="button" class="cca-pick-btn" onclick="anexoJaEnviados()"><span aria-hidden="true">📂</span> Usar um já enviado</button>
      </div>
      <div id="cca-form-novo" class="cca-form-novo" role="status"></div>
      <small class="ccf-help cca-dica">Dá também para arrastar o arquivo para cá ou colar (Ctrl+V) uma imagem. O arquivo sobe quando você salvar. Vale para vários lançamentos? Depois use 🔗 "Usar em outros lançamentos".</small>`;
    const drag = `ondragover="anexoArrastando(event,true)" ondragleave="anexoArrastando(event,false)" ondrop="anexoSoltar(event)"`;
    return numero
      ? `<div class="ccf-step cca-step" id="cca-step" ${drag}><span class="ccf-n" aria-hidden="true">${numero}</span><div class="ccf-field ccf-grow">${corpo}</div></div>`
      : `<div class="cca-sec cca-step" id="cca-step" ${drag}>${corpo}</div>`;
  }
  W.anexoFormHtml = formHtml;
  function atuaisHtml(ent, id){
    const l = id ? (M.get(chave(ent, id)) || []) : [];
    if (!l.length) return '';
    return `<div class="cca-atuais">${l.map((x, i) => { const T = TIPOS[x.tipo]; const idx = T ? doTipo(l, x.tipo).indexOf(x) : i; return `<button type="button" class="cca-chip-ver" onclick="anexoVer('${js(ent)}','${js(id)}',${idx},'${T ? x.tipo : ''}')">${T ? `${T.ico} <b>${T.Um}:</b>` : (tipoArquivo(x.arquivo.mime) === 'pdf' ? '📄' : '🖼️')} ${e(x.arquivo.nome)}${x.pagina ? ` · pág. ${x.pagina}` : ''}</button>`; }).join('')}</div>`;
  }
  function formAtualizar(){
    const box = document.getElementById('cca-form-atuais'); if (!box) return;
    box.innerHTML = atuaisHtml(box.dataset.ent, box.dataset.id);
  }
  function mostrarPendente(){
    const box = document.getElementById('cca-form-novo'); if (!box) return;
    if (!P) { box.innerHTML = ''; return; }
    const nome = P.existente ? P.existente.nome : P.nome, mime = P.existente ? P.existente.mime : P.mime;
    const extra = P.existente ? 'já está no cofre: só vai ser ligado' : `${tamanhoTxt(P.blob.size)}${P.original && P.original > P.blob.size ? ` (era ${tamanhoTxt(P.original)})` : ''} · sobe quando você salvar${P.grande ? ' · PDF grande: se der, envie só as páginas que importam' : ''}`;
    const ehConta = document.getElementById('cca-form-atuais')?.dataset.ent === 'conta';
    if (ehConta && !TIPOS[P.tipo]) P.tipo = tipoPeloNome(nome);
    const escolhaTipo = ehConta ? `<div class="cca-tipo-esc" role="radiogroup" aria-label="Este arquivo é">${['fatura', 'comprovante'].map(t => `<label class="cca-tipo-op ${P.tipo === t ? 'is-on' : ''}"><input type="radio" name="cca-tipo" value="${t}" ${P.tipo === t ? 'checked' : ''} onchange="anexoTipoPend('${t}')"><span aria-hidden="true">${TIPOS[t].ico}</span> ${t === 'fatura' ? 'Fatura' : 'Comprovante de pagamento'}</label>`).join('')}</div>` : '';
    box.innerHTML = `${escolhaTipo}<div class="cca-pend"><span class="cca-pend-ico" aria-hidden="true">${tipoArquivo(mime) === 'pdf' ? '📄' : '🖼️'}</span><span class="cca-pend-txt"><b>${e(nome)}</b><small>${e(extra)}</small></span>
      ${tipoArquivo(mime) === 'pdf' ? `<label class="cca-pg">Página <input type="number" min="1" inputmode="numeric" id="cca-pg" placeholder="—" value="${P.pagina || ''}" oninput="anexoPg(this.value)" title="Em que página do PDF está este lançamento (opcional)"></label>` : ''}
      <button type="button" class="cca-pend-x" onclick="anexoDescartar()" aria-label="Não anexar este arquivo">✕</button></div>`;
  }
  W.anexoDescartar = () => { P = null; mostrarPendente(); };
  W.anexoTipoPend = t => { if (P && TIPOS[t]) { P.tipo = t; mostrarPendente(); } };
  W.anexoPg = v => { if (!P) return; const n = parseInt(String(v).replace(/\D/g, ''), 10); P.pagina = Number.isFinite(n) && n > 0 ? n : null; };
  async function aceitarArquivo(file){
    const box = document.getElementById('cca-form-novo');
    try {
      if (box) box.innerHTML = '<div class="cca-pend"><span class="cca-pend-txt"><b>Preparando o arquivo…</b></span></div>';
      P = await prepararArquivo(file);
      mostrarPendente();
    } catch (err) { P = null; if (box) box.innerHTML = `<div class="cca-erro" role="alert">${e(err.message || err)}</div>`; }
  }
  W.anexoEscolher = el => { const f = el.files?.[0]; el.value = ''; if (f) aceitarArquivo(f); };
  W.anexoArrastando = (ev, on) => { ev.preventDefault(); document.getElementById('cca-step')?.classList.toggle('is-drag', on); };
  W.anexoSoltar = ev => { ev.preventDefault(); document.getElementById('cca-step')?.classList.remove('is-drag'); const f = ev.dataTransfer?.files?.[0]; if (f) aceitarArquivo(f); };
  document.addEventListener('paste', ev => {
    if (!document.getElementById('cca-step')) return;
    const f = [...(ev.clipboardData?.files || [])].find(x => tipoArquivo(x.type, x.name));
    if (f) { ev.preventDefault(); aceitarArquivo(f); }
  });
  W.anexoJaEnviados = async function(){
    await carregar();
    const box = document.getElementById('cca-form-novo'); if (!box) return;
    const sec = document.getElementById('cca-form-atuais')?.dataset.sec || '';
    const l = [...A.values()].filter(a => !sec || a.atividade_id === sec).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 30);
    if (!l.length) { box.innerHTML = '<div class="cca-erro">Nenhum arquivo enviado ainda neste espaço.</div>'; return; }
    box.innerHTML = `<div class="cca-ja"><b>Escolha o arquivo (os mais recentes primeiro):</b>${l.map(a => `<button type="button" class="cca-ja-b" onclick="anexoUsarExistente('${js(a.id)}')">${tipoArquivo(a.mime) === 'pdf' ? '📄' : '🖼️'} ${e(a.nome)} <small>· ${a.lancs.size} lançamento${a.lancs.size === 1 ? '' : 's'} · ${a.created_at ? new Date(a.created_at).toLocaleDateString('pt-BR') : ''}</small></button>`).join('')}</div>`;
  };
  W.anexoUsarExistente = id => { const a = A.get(id); if (!a) return; P = {existente: a}; mostrarPendente(); };
  // depois que o lançamento foi gravado: sobe (ou reaproveita) o arquivo e liga
  W.anexoDepoisDeSalvar = async function(ent, id, espaco){
    if (!P || !id) { P = null; return; }
    const pend = P;
    P = null;
    if (W.navigator?.onLine === false) { toast('Lançamento salvo. Sem internet agora: abra de novo e anexe o arquivo quando a conexão voltar.', 'warning', 8000); return; }
    try {
      let arquivo = pend.existente, reap = !!pend.existente;
      if (!arquivo) { const r = await enviar(pend, espaco); arquivo = r.arquivo; reap = r.reaproveitado; }
      if (arquivo.atividade_id !== espaco) throw new Error('Este arquivo é de outro espaço.');
      await ligar(arquivo.id, [{ent, id, pagina: pend.pagina, tipo: pend.tipo}]);
      await carregar(true);
      toast(reap ? '📎 Arquivo ligado (o mesmo arquivo já estava guardado, nada foi duplicado).' : '📎 Arquivo guardado no lançamento.', 'success', 4500);
    } catch (err) {
      toast('O lançamento foi salvo, mas o arquivo não subiu: ' + erroTxt(err), 'error', 9000);
    } finally { mostrarPendente(); formAtualizar(); }
  };
  W.anexoTemPendente = () => !!P;

  /* ── espaço do armazenamento: avisa quem administra quando passar de 70% do plano grátis (1 vez por dia) ── */
  async function conferirEspaco(){
    try {
      if (!st().isAdmin || !db()?.rpc) return;
      const hoje = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem('anexos-espaco-visto') === hoje) return;
      const {data, error} = await db().rpc('get_supabase_status');
      if (error || !data) return;
      localStorage.setItem('anexos-espaco-visto', hoje);
      const usado = Number(data.storage_bytes) || 0, limite = Number(data.storage_limit_bytes) || 1e9;
      const pct = Math.round(usado / limite * 100);
      if (pct >= 70) toast(`📦 Os arquivos guardados já usam ${pct}% do espaço grátis (${tamanhoTxt(usado)} de ${tamanhoTxt(limite)}). Dá para mudar os anexos para um cofre maior sem perder nada; peça ao Claude quando quiser.`, pct >= 90 ? 'error' : 'warning', 12000);
    } catch (err) { /* sem armazenamento local ou sem internet: tenta outro dia */ }
  }
  W.anexosConferirEspaco = conferirEspaco;
  setTimeout(conferirEspaco, 15000);

  /* ── ligação com as telas, por fora dos arquivos originais ── */
  // Embrulha uma função de salvar: descobre o lançamento salvo (o editado, ou o novo que apareceu na lista) e anexa.
  function embrulharSalvar(nome, ent, idEditado){
    const orig = W[nome];
    if (typeof orig !== 'function' || orig.__anexo) return;
    W[nome] = async function(){
      const box = document.getElementById('cca-form-atuais');
      const entF = (typeof ent === 'function' ? ent(arguments) : ent) || box?.dataset.ent;
      const editando = idEditado(arguments, box), sec = box?.dataset.sec || '';
      const antes = P && !editando ? new Set(lista(entF).map(r => r.id)) : null;
      const foto = () => { try { return JSON.stringify(registro(entF, editando) || null); } catch (err) { return ''; } };
      const antesTxt = P && editando ? foto() : null;
      const r = await orig.apply(this, arguments);
      if (!P) return r;
      // salvou se a janela fechou ou se o registro mudou; se a janela continua aberta e nada mudou, faltou algo no formulário
      const aberta = document.getElementById('modal-ov')?.style.display !== 'none';
      if (editando && aberta && foto() === antesTxt) return r;
      let id = editando;
      if (!id && antes) {
        const novos = lista(entF).filter(x => !antes.has(x.id) && (!sec || x.atividade_id === sec));
        if (novos.length) id = novos.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0].id;
      }
      if (!id) return r; // não salvou (faltou algo no formulário): o arquivo continua esperando
      await W.anexoDepoisDeSalvar(entF, id, registro(entF, id)?.atividade_id || sec);
      return r;
    };
    W[nome].__anexo = true;
  }
  function instalar(){
    // Contas: formulário ＋ Lançar conta / ✏️ Editar (js/contas-facil.js)
    if (typeof W.ccLancar === 'function' && !W.ccLancar.__anexo) {
      const orig = W.ccLancar;
      W.ccLancar = function(opts = {}){
        const r = orig.apply(this, arguments);
        try {
          const S = st(), conta = opts.id ? S.contas.find(c => c.id === opts.id) : null;
          const alerta = document.getElementById('ccf-alerta');
          if (alerta && !document.getElementById('cca-step')) {
            const local = S.subitems.find(l => l.id === (opts.localId || conta?.subitem_id));
            const sec = opts.secId || conta?.atividade_id || local?.atividade_id || W.curSecId || '';
            alerta.insertAdjacentHTML('beforebegin', formHtml('conta', conta, sec, 5));
            carregar().then(formAtualizar);
          }
        } catch (err) { console.warn('[anexos] formulário de contas', err); }
        return r;
      };
      W.ccLancar.__anexo = true;
    }
    embrulharSalvar('ccLancarSalvar', 'conta', (args, box) => box?.dataset.ent === 'conta' ? box.dataset.id : '');
    // Itens e subitens: modal ✏️ de lançamento (index.html openItemModal/saveItem)
    if (typeof W.openItemModal === 'function' && !W.openItemModal.__anexo) {
      const orig = W.openItemModal;
      W.openItemModal = function(id, secId, isSub){
        const r = orig.apply(this, arguments);
        try {
          const ent = isSub ? 'subitem' : 'item';
          const imgs = document.querySelector('#modal-body .img-section');
          if (imgs && !document.getElementById('cca-step')) {
            const reg = id ? registro(ent, id) : null;
            imgs.insertAdjacentHTML('afterend', formHtml(ent, reg, reg?.atividade_id || secId || W.curSecId || '', 0));
            carregar().then(formAtualizar);
          }
        } catch (err) { console.warn('[anexos] formulário de lançamento', err); }
        return r;
      };
      W.openItemModal.__anexo = true;
    }
    embrulharSalvar('saveItem', args => (args[2] ? 'subitem' : 'item'), args => args[0] || '');
  }
  instalar();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar, {once: true});
  W.addEventListener?.('load', instalar, {once: true});
  // o formulário de itens (openItemModal/saveItem) nasce num script de módulo que pode terminar depois do load: confere por 1 minuto
  let voltas = 0;
  (function vigiar(){
    instalar();
    if (!(W.openItemModal?.__anexo && W.saveItem?.__anexo) && ++voltas <= 120) setTimeout(vigiar, 500);
  })();
  W.anexosInstalar = instalar;
})();
