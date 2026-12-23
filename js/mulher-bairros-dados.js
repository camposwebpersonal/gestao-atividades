// 📍 BAIRRO OU DISTRITO em todos os lançamentos da Secretaria da Mulher (pedido do Ricardo, 23/12/2026):
// "o bairro é um campo obrigatório … se não for bairro e for distrito, no campo bairro vai o distrito", e no relatório
// "tudo separado direitinho por bairros". Uma só fonte, sem dependências, para o site (js/mulher-bairros.js e
// js/mulher-bairros-pdf.js) e para o PEPE do Telegram (supabase/functions/telegram-bot/bairros.ts).
// Lista oficial: distritos do IBGE (Sertânia sede, Albuquerque Né, Algodões, Henrique Dias e Rio da Barra), povoados
// dos Correios e do cadastro de locais (js/regiao-local.js) e os bairros da cidade usados nas fichas das mulheres.
// O valor fica em extra_fields['Bairro / localidade'] (o mesmo nome que a ficha e a Sala Lilás já usavam).

export const CAMPO_BAIRRO = 'Bairro / localidade';
export const ROTULO_BAIRRO = 'Bairro ou distrito';

export const TIPOS_LUGAR = {
  bairro: {nome: 'Bairros da cidade', um: 'bairro', ico: '🏙️', ordem: 0},
  distrito: {nome: 'Distritos', um: 'distrito', ico: '🏡', ordem: 1},
  povoado: {nome: 'Povoados e vilas', um: 'povoado', ico: '🌾', ordem: 2},
  rural: {nome: 'Zona rural', um: 'zona rural', ico: '🌵', ordem: 3},
  outro: {nome: 'Outros lugares', um: 'outro lugar', ico: '📍', ordem: 4},
  fora: {nome: 'Outro município', um: 'fora de Sertânia', ico: '🚌', ordem: 5},
};
export const ORDEM_TIPOS = ['bairro', 'distrito', 'povoado', 'rural', 'outro', 'fora'];

// a: outros jeitos de escrever (sem acento, maiúsculas). A comparação é pelo nome inteiro, nunca por pedaço.
export const LUGARES = [
  {nome: 'Centro', tipo: 'bairro', a: ['CENTRO DE SERTANIA', 'CENTRO DA CIDADE', 'SEDE', 'CENTRO SERTANIA']},
  {nome: 'Alto da Conceição', tipo: 'bairro', a: []},
  {nome: 'Alto do Céu', tipo: 'bairro', a: []},
  {nome: 'Alto do Cemitério', tipo: 'bairro', a: []},
  {nome: 'Alto do Rio Branco', tipo: 'bairro', a: ['ALTO RIO BRANCO']},
  {nome: 'Boa Vista', tipo: 'bairro', a: ['LOTEAMENTO BOA VISTA']},
  {nome: 'Centro Social Urbano', tipo: 'bairro', a: ['CSU']},
  {nome: 'Cerâmica', tipo: 'bairro', a: []},
  {nome: 'Ferro Novo', tipo: 'bairro', a: ['VILA FERRO NOVO', 'VILA DO FERRO NOVO', 'LOTEAMENTO PADILHA']},
  {nome: 'Jardim Cocane', tipo: 'bairro', a: ['COCANE']},
  {nome: 'Loteamento Sofia Dantas', tipo: 'bairro', a: ['SOFIA DANTAS']},
  {nome: 'Mário Melo', tipo: 'bairro', a: []},
  {nome: 'Mário Melo Nova', tipo: 'bairro', a: ['MARIO MELO NOVO']},
  {nome: 'Nova Sertânia', tipo: 'bairro', a: []},
  {nome: 'Pedra Grande', tipo: 'bairro', a: []},
  {nome: 'Vila da Caixa', tipo: 'bairro', a: ['ARCILON ALVES FREIRE', 'ASSILON ALVES FREIRE', 'CONJUNTO DA CAIXA']},
  {nome: 'Vila da COHAB', tipo: 'bairro', a: ['COHAB', 'VILA COHAB']},
  {nome: 'Vila Ferro Velho', tipo: 'bairro', a: ['FERRO VELHO', 'VILA DO FERRO VELHO']},
  {nome: 'Albuquerque Né', tipo: 'distrito', a: ['ALBUQUERQUE']},
  {nome: 'Algodões', tipo: 'distrito', a: []},
  {nome: 'Henrique Dias', tipo: 'distrito', a: []},
  {nome: 'Rio da Barra', tipo: 'distrito', a: []},
  {nome: 'Caroalina', tipo: 'povoado', a: []},
  {nome: 'Cruzeiro do Nordeste', tipo: 'povoado', a: ['RESIDENCIAL CRUZEIRO DO NORDESTE']},
  {nome: 'Galeão', tipo: 'povoado', a: []},
  {nome: 'Moderna', tipo: 'povoado', a: []},
  {nome: 'Pernambuquinho', tipo: 'povoado', a: []},
  {nome: 'Várzea Velha', tipo: 'povoado', a: []},
  {nome: 'Waldemar Siqueira', tipo: 'povoado', a: []},
  {nome: 'Zona rural', tipo: 'rural', a: ['ZONA RURAL DE SERTANIA', 'RURAL', 'SITIO', 'FAZENDA']},
  {nome: 'Outro município', tipo: 'fora', a: ['FORA DE SERTANIA', 'OUTRA CIDADE', 'OUTRO MUNICIPIO']},
];

export const normB = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const PREFIXO = /^(DISTRITO|POVOADO|VILA|BAIRRO|LOCALIDADE|COMUNIDADE)( DE| DO| DA| DOS| DAS)? (?=\S)/;
const CHAVES = new Map();
for (const l of LUGARES) for (const k of [l.nome, ...l.a]) CHAVES.set(normB(k), l);
const achar = t => { if (!t) return null; const n = normB(t); return CHAVES.get(n) || CHAVES.get(n.replace(PREFIXO, '')) || null; };
// cidades de fora (a cidade fica no campo, na região "Outro município": "Centro (Triunfo)" → Triunfo, "Recife" → Recife)
const CIDADES = {TRIUNFO: 'Triunfo', ARCOVERDE: 'Arcoverde', CUSTODIA: 'Custódia', RECIFE: 'Recife', CARUARU: 'Caruaru', 'SERRA TALHADA': 'Serra Talhada', MONTEIRO: 'Monteiro',
  SALGUEIRO: 'Salgueiro', 'AFOGADOS DA INGAZEIRA': 'Afogados da Ingazeira', IGUARACI: 'Iguaracy', IGUARACY: 'Iguaracy', IBIMIRIM: 'Ibimirim', INAJA: 'Inajá', 'SAO JOSE DO EGITO': 'São José do Egito',
  OLINDA: 'Olinda', PETROLINA: 'Petrolina', JABOATAO: 'Jaboatão dos Guararapes', 'JABOATAO DOS GUARARAPES': 'Jaboatão dos Guararapes', GARANHUNS: 'Garanhuns', 'SAO PAULO': 'São Paulo', 'CAMPINA GRANDE': 'Campina Grande'};
const CIDADES_FORA = new RegExp('\\b(' + Object.keys(CIDADES).sort((a, b) => b.length - a.length).join('|') + ')\\b');
const cidadeFora = n => { const m = n.match(CIDADES_FORA); return m ? {nome: CIDADES[m[1]], tipo: 'fora', lista: true} : null; };
/** Nome bonito para um lugar novo ("vila são josé" → "Vila São José"). */
export function bonitoB(s) {
  const MIN = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().split(' ')
    .map((w, i) => i && MIN.has(w) ? w : w.replace(/^(\p{L})/u, c => c.toUpperCase())).join(' ').replace(/\bCohab\b/g, 'COHAB');
}

/**
 * Texto escrito no campo → lugar da lista: {nome, tipo, lista: true} (ou {nome, tipo: 'outro'} para um nome novo).
 * "Distrito de Henrique Dias, Centro" → Henrique Dias · "Alto Rio Branco, Centro" → Alto do Rio Branco ·
 * "Sítio Caldeirão" → Zona rural · "Centro (Triunfo)" → Outro município. Vazio → null.
 */
export function canonBairro(txt) {
  const bruto = String(txt ?? '').trim();
  if (!bruto) return null;
  const n = normB(bruto);
  if (!n) return null;
  const direto = achar(bruto);
  if (direto) return {nome: direto.nome, tipo: direto.tipo, lista: true};
  if (/^(SITIO|FAZENDA|ASSENTAMENTO|ZONA RURAL)\b/.test(n)) return {nome: 'Zona rural', tipo: 'rural', lista: true};
  const cid = cidadeFora(n); if (cid) return cid;
  // pedaços: "Distrito de Henrique Dias, Centro", "Arcilon Alves Freire, Vila da Caixa", "Centro (Mário Melo)"
  const partes = bruto.split(/\s*[,;/()–—-]\s*|\s+-\s+/).map(p => p.trim()).filter(Boolean);
  const achados = partes.map(achar).filter(Boolean);
  if (achados.length) {
    const fora = achados.find(l => l.tipo !== 'bairro') || achados.find(l => l.nome !== 'Centro') || achados[0];
    return {nome: fora.nome, tipo: fora.tipo, lista: true};
  }
  return {nome: bonitoB(bruto.replace(/^bairro\s+/i, '')), tipo: 'outro', lista: false};
}

export const efB = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
const CAMPOS_ACEITOS = [CAMPO_BAIRRO, 'Bairro', 'Bairro / distrito', 'Bairro ou distrito', 'Bairro/Distrito', 'Bairro / Localidade'];
/** O que está escrito no campo do bairro do registro (aceita grafias antigas do nome do campo). */
export function bairroEscrito(r) {
  const e = efB(r);
  for (const k of CAMPOS_ACEITOS) if (e[k] != null && String(e[k]).trim()) return String(e[k]).trim();
  for (const [k, v] of Object.entries(e)) if (/^bairro\b/i.test(normB(k)) && v != null && String(v).trim() && typeof v !== 'object') return String(v).trim();
  return '';
}

/**
 * Pistas no endereço quando o campo está vazio (só o que dá para ter certeza): "Povoado Moderna", "Povoado de Algodões",
 * "Distrito de Rio da Barra", nome de distrito ou povoado no endereço, "Sítio …"/"Fazenda …" no começo e o nome de um
 * bairro entre parênteses. Devolve {nome, tipo, por} ou null.
 */
export function bairroPeloEndereco(endereco, zona = '') {
  const n = ' ' + normB(endereco) + ' ';
  if (!n.trim()) return null;
  // nome de rua não conta: "Rua Cruzeiro do Nordeste" fica na cidade
  const RUA = '(RUA|AVENIDA|AV|TRAVESSA|TV|PRACA|ESTRADA|RODOVIA|LOTEAMENTO|RESIDENCIAL|CONJUNTO)( DE| DO| DA)?';
  for (const l of LUGARES) if ((l.tipo === 'distrito' || l.tipo === 'povoado') && [l.nome, ...l.a].some(k => { const kk = normB(k); return kk.length > 4 && n.includes(' ' + kk + ' ') && !new RegExp(' ' + RUA + ' ' + kk + ' ').test(n); })) return {nome: l.nome, tipo: l.tipo, por: 'endereço'};
  if (/^ (SITIO|FAZENDA|ASSENTAMENTO)\b/.test(n)) return {nome: 'Zona rural', tipo: 'rural', por: 'endereço'};
  const cid = cidadeFora(n); if (cid) return {nome: cid.nome, tipo: 'fora', por: 'endereço'};
  const par = String(endereco || '').match(/\(([^)]+)\)/); const p = par && achar(par[1]);
  if (p) return {nome: p.nome, tipo: p.tipo, por: 'endereço'};
  return null;
}

/** Bairro do registro: o próprio campo; sem ele, o da ficha da mulher (ocorrência, atendimento). {nome, tipo, herdado} ou null. */
export function bairroDe(r, ficha = null) {
  const c = canonBairro(bairroEscrito(r));
  if (c) return {...c, herdado: false};
  if (ficha) { const f = canonBairro(bairroEscrito(ficha)); if (f) return {...f, herdado: true}; }
  return null;
}

/** Opções da lista: os lugares oficiais + os nomes novos que a equipe já escreveu (sem repetir). */
export function opcoesBairro(usados = []) {
  const out = LUGARES.map(l => ({nome: l.nome, tipo: l.tipo, chave: normB([l.nome, ...l.a].join(' '))}));
  const ja = new Set(out.map(o => normB(o.nome)));
  for (const u of usados) { const c = canonBairro(u); if (c && !ja.has(normB(c.nome))) { ja.add(normB(c.nome)); out.push({nome: c.nome, tipo: c.tipo, chave: normB(c.nome)}); } }
  return out.sort((a, b) => TIPOS_LUGAR[a.tipo].ordem - TIPOS_LUGAR[b.tipo].ordem || (a.nome === 'Centro' ? -1 : b.nome === 'Centro' ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')));
}

// ── quais lançamentos da Secretaria da Mulher entram (e de que tipo) ──
const flagB = (g, k) => { const e = efB(g); return Number(g?.[k] ?? e[k]) === 1 || g?.[k] === true || e[k] === true; };
const nomeG = g => normB(g?.name).toLowerCase();
/** Grupos que NÃO são lançamentos de uma pessoa ou de um lugar (o levantamento da rede é do município inteiro). */
export const grupoSemBairro = g => flagB(g, 'mulher_levantamento');
export const ehVeiculoB = g => flagB(g, 'veiculo_mulher') || nomeG(g) === 'veiculo secmulher';
export const ehSalaLilasB = g => flagB(g, 'sala_lilas') || nomeG(g) === 'sala lilas';
export const ehCadastroB = g => flagB(g, 'mulher_cadastro');
const VM_SECOES = /^(visitas domiciliares|viagens|cedencia)$/;
const VM_TIPOS = {visita: 'Visitas do veículo', viagem: 'Viagens do veículo', cedencia: 'Cedências do veículo'};

/** Categoria do lançamento no relatório: {cat, ico} — ou null quando não é um lançamento (seções do veículo, levantamento). */
export function categoriaB(grupo, rec, isSub) {
  if (!grupo || grupoSemBairro(grupo)) return null;
  if (ehCadastroB(grupo)) return isSub ? {cat: 'Ocorrências', ico: '🕊️'} : {cat: 'Mulheres cadastradas', ico: '👩'};
  if (ehSalaLilasB(grupo)) return isSub ? {cat: 'Encaminhamentos (Sala Lilás)', ico: '➡️'} : {cat: 'Notificações (Sala Lilás)', ico: '🟣'};
  if (ehVeiculoB(grupo)) {
    if (!isSub) return VM_SECOES.test(normB(rec?.description).toLowerCase()) ? null : {cat: 'Veículo', ico: '🚐'};
    const t = efB(rec)._vm_tipo; return {cat: VM_TIPOS[t] || 'Veículo', ico: t === 'viagem' ? '🛣️' : t === 'cedencia' ? '🤝' : '🏠'};
  }
  const nome = bonitoB(String(grupo.name || 'Lançamentos'));
  return {cat: nome, ico: /atendiment/i.test(nome) ? '🗣️' : /curso/i.test(nome) ? '🎓' : /palestra|roda/i.test(nome) ? '💬' : /patrulha/i.test(nome) ? '🚓' : /monitorad/i.test(nome) ? '📡' : /rede/i.test(nome) ? '🤲' : /a[cç][oõ]es|evento|pernambuco/i.test(nome) ? '🌺' : '💜'};
}
/** Data do lançamento (a data do fato, não a da digitação, quando existe). */
export function dataB(r) {
  const e = efB(r);
  for (const k of ['Data', 'Data da visita', 'Data da viagem', 'Data da cedência', 'Data da notificação', 'Data do atendimento', 'Data do evento', 'Data da ação', 'Data da ocorrência']) {
    const v = String(e[k] || '').match(/^\d{4}-\d{2}-\d{2}/); if (v) return v[0];
  }
  return String(r?.start_date || r?.created_at || '').slice(0, 10);
}
/** Título curto do lançamento (para as listas e o PDF). */
export const tituloB = r => String(r?.description || efB(r).Nome || efB(r).Destino || efB(r).Solicitante || 'Sem título').trim();

/**
 * Todos os lançamentos da Secretaria da Mulher que o login vê, cada um com o seu bairro.
 * dados = {grupos, items, subitems} (já filtrados pelo acesso de quem pede) · secId = a Secretaria da Mulher.
 * Devolve [{id, tabela, grupoId, grupo, cat, ico, titulo, data, bairro: {nome,tipo,herdado}|null, mulherId}].
 */
export function lancamentosMulher(dados, secId) {
  const grupos = (dados.grupos || []).filter(g => g.demanda_secretaria_id === secId && !grupoSemBairro(g));
  const porG = new Map(grupos.map(g => [String(g.id), g]));
  const itens = (dados.items || []).filter(i => porG.has(String(i.atividade_id)));
  const porItem = new Map(itens.map(i => [String(i.id), i]));
  const cad = grupos.find(ehCadastroB);
  const fichas = new Map(itens.filter(i => cad && String(i.atividade_id) === String(cad.id)).map(i => [String(i.id), i]));
  const out = [];
  for (const i of itens) {
    const g = porG.get(String(i.atividade_id)), c = categoriaB(g, i, false); if (!c) continue;
    const ficha = fichas.get(String(efB(i)._mulher_id || '')) || null;
    out.push({id: i.id, tabela: 'items', grupoId: g.id, grupo: g.name, ...c, titulo: tituloB(i), data: dataB(i), bairro: bairroDe(i, ficha), mulherId: fichas.has(String(i.id)) ? i.id : ficha?.id || null, rec: i});
  }
  for (const s of dados.subitems || []) {
    const pai = porItem.get(String(s.item_id)); if (!pai) continue;
    const g = porG.get(String(pai.atividade_id)), c = categoriaB(g, s, true); if (!c) continue;
    // a ocorrência herda o bairro da ficha; o subitem de outros grupos herda o do item de cima
    const ficha = fichas.get(String(pai.id)) || fichas.get(String(efB(s)._mulher_id || '')) || (VM_SECOES.test(normB(pai.description).toLowerCase()) ? null : pai);
    out.push({id: s.id, tabela: 'subitems', grupoId: g.id, grupo: g.name, ...c, titulo: tituloB(s), data: dataB(s), bairro: bairroDe(s, ficha), mulherId: fichas.has(String(pai.id)) ? pai.id : null, rec: s, paiId: pai.id});
  }
  return out;
}

/** Filtra por período {from,to} (AAAA-MM-DD), categorias, tipos de lugar e bairro. */
export function filtrarB(lista, f = {}) {
  return lista.filter(l => (!f.from || l.data >= f.from) && (!f.to || l.data <= f.to)
    && (!f.cats?.length || f.cats.includes(l.cat))
    && (!f.tipos?.length || f.tipos.includes(l.bairro?.tipo || 'sem'))
    && (!f.bairro || (f.bairro === '∅' ? !l.bairro : normB(l.bairro?.nome) === normB(f.bairro))));
}

/**
 * Agrupa por bairro: [{nome, tipo, total, cats: {cat: n}, mulheres, ultimo}] do maior para o menor, e o resumo.
 */
export function agruparB(lista) {
  const m = new Map();
  for (const l of lista) {
    if (!l.bairro) continue;
    const k = normB(l.bairro.nome);
    const b = m.get(k) || {nome: l.bairro.nome, tipo: l.bairro.tipo, total: 0, cats: {}, mulheresSet: new Set(), ultimo: ''};
    b.total++; b.cats[l.cat] = (b.cats[l.cat] || 0) + 1; if (l.mulherId) b.mulheresSet.add(String(l.mulherId)); if (l.data > b.ultimo) b.ultimo = l.data;
    m.set(k, b);
  }
  const bairros = [...m.values()].map(({mulheresSet, ...b}) => ({...b, mulheres: mulheresSet.size}))
    .sort((a, b) => b.total - a.total || TIPOS_LUGAR[a.tipo].ordem - TIPOS_LUGAR[b.tipo].ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
  const cats = [...new Set(lista.map(l => l.cat))];
  const porTipo = Object.fromEntries(ORDEM_TIPOS.map(t => [t, bairros.filter(b => b.tipo === t).reduce((s, b) => s + b.total, 0)]));
  const sem = lista.filter(l => !l.bairro).length;
  return {bairros, cats, porTipo, total: lista.length, comBairro: lista.length - sem, sem, lugares: bairros.length};
}

/** Frase da situação (topo da tela, do PDF e da mensagem do Telegram). */
export function fraseB(r) {
  if (!r.total) return 'Nenhum lançamento da Secretaria da Mulher com esses filtros.';
  const top = r.bairros[0];
  const cidade = r.porTipo.bairro, fora = r.comBairro - cidade;
  const partes = [`${r.total} lançamento${r.total === 1 ? '' : 's'} em ${r.lugares} lugar${r.lugares === 1 ? '' : 'es'}`];
  if (top) partes.push(`${top.nome} concentra ${top.total} (${Math.round(top.total * 100 / Math.max(1, r.comBairro))}%)`);
  if (r.comBairro) partes.push(`${cidade} na cidade e ${fora} nos distritos, povoados e zona rural`);
  return partes.join(' · ') + '.' + (r.sem ? ` Falta o bairro em ${r.sem} lançamento${r.sem === 1 ? '' : 's'} para a equipe completar.` : ' Todos os lançamentos têm bairro. ✨');
}

// ── pedido em frase livre (PEPE do site e do Telegram, a mesma regra dos dois lados) ──
const CONTEXTO_MULHER = / (mulher|mulheres|secmulher|secretaria da mulher|lilas|sala lilas|atendimentos?|fichas? das mulheres|ocorrencias?|acolhimentos?|maria da penha|patrulha|violencia) /;
const PEDE_LUGAR = / (bairros?|distritos?|povoados?|localidades?|zona rural|onde moram|por lugar|por regiao|regioes|mapa do cuidado|cuidado por bairro) /;
const LUGARES_POR_TAMANHO = [...LUGARES].sort((a, b) => b.nome.length - a.nome.length);
/**
 * "atendimentos da mulher por bairro", "mapa do cuidado em pdf", "mulheres do bairro Centro", "lançamentos da secmulher
 * em Henrique Dias este ano", "quais bairros estão sem bairro na mulher" → {bairro, pdf, completar} ou null.
 */
export function lerPedidoBairros(txt) {
  const n = ' ' + normB(txt).toLowerCase() + ' ';
  if (/^ (como|onde fica|onde|pra que|para que|o que e|me explica|explica) /.test(n)) return null; // pergunta de ajuda: a ajuda do site responde
  if (/ mapa do cuidado | cuidado por bairro /.test(n)) return pedidoB(n);
  if (!CONTEXTO_MULHER.test(n)) return null;
  const lugar = LUGARES_POR_TAMANHO.find(l => l.tipo !== 'rural' && l.tipo !== 'fora' && [l.nome, ...l.a].some(k => normB(k).length > 3 && n.includes(' ' + normB(k).toLowerCase() + ' ')));
  if (!PEDE_LUGAR.test(n) && !lugar) return null;
  return pedidoB(n, lugar && PEDE_LUGAR.test(n) || lugar && / (do|da|de|no|na|em) /.test(n) ? lugar.nome : '');
}
const pedidoB = (n, bairro = '') => ({bairro, pdf: / pdf | arquivo | documento | imprimir | impresso /.test(n), completar: / sem bairro | completar | falta(m)? (o )?bairro /.test(n)});
