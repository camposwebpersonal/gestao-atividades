// 🚐 VEÍCULO DA SECRETARIA DA MULHER · dados do diário de bordo (pedido do Ricardo, 23/12/2026).
// Uma só fonte, sem dependências, para o site (js/veiculo-mulher.js e js/veiculo-mulher-pdf.js) e para o PEPE do
// Telegram (supabase/functions/telegram-bot/veiculo.ts): os três tipos de saída, os campos de cada um e as contas de km.
// Cada saída é um subitem do grupo VEÍCULO SECMULHER, debaixo do item da sua seção (Visitas domiciliares, Viagens,
// Cedência), com os campos em extra_fields pelos nomes abaixo e extra_fields._vm_tipo = 'visita' | 'viagem' | 'cedencia'.
// Bairro ou distrito: obrigatório em todo lançamento da Secretaria da Mulher (Ricardo, 23/12/2026), com o mesmo nome de
// campo das fichas das mulheres e da Sala Lilás ("Bairro / localidade"), para os relatórios separarem por bairro.
export const BAIRRO_VM = 'Bairro / localidade';
export const SEM_BAIRRO = 'Sem bairro informado';
export const QUEM_VISITA = ['Psicóloga', 'Advogada', 'Assistente social', 'Coordenadora de enfrentamento', 'Secretária'];
export const TIPOS_VM = {
  visita: {id: 'visita', secao: 'VISITAS DOMICILIARES', ico: '🏠', nome: 'Visitas domiciliares', um: 'visita domiciliar', novo: 'Nova visita domiciliar',
    data: 'Data da visita', titulo: 'Nome', sigilo: true,
    campos: [
      {k: 'Data da visita', t: 'date', hoje: true, req: true},
      {k: 'Nome', t: 'text', req: true, full: true, dica: 'Nome da mulher visitada'},
      {k: 'Endereço', t: 'text', full: true},
      {k: BAIRRO_VM, rot: 'Bairro ou distrito', t: 'bairro', req: true, dica: 'Ex.: Centro, Cruzeiro do Nordeste'},
      {k: 'Ponto de referência', t: 'text'},
      {k: 'Contato telefônico', t: 'tel'},
      {k: 'Quem fez a visita', t: 'multi', o: QUEM_VISITA, full: true, dica: 'Pode marcar mais de uma'},
      {k: 'Observação situacional', t: 'textarea', full: true},
      {k: 'Encaminhamento', t: 'textarea', full: true},
      {k: 'Data da próxima visita', t: 'proxima', dica: 'Para acompanhar quantos dias faltam'},
      {k: 'Nome do motorista', t: 'motorista'},
      {k: 'KM inicial', t: 'km'}, {k: 'KM final', t: 'km'},
    ]},
  viagem: {id: 'viagem', secao: 'VIAGENS', ico: '🛣️', nome: 'Viagens', um: 'viagem', novo: 'Nova viagem',
    data: 'Data da viagem', titulo: 'Destino',
    campos: [
      {k: 'Data da viagem', t: 'date', hoje: true, req: true},
      {k: 'Destino', t: 'text', req: true, dica: 'Cidade ou lugar'},
      {k: BAIRRO_VM, rot: 'Bairro ou distrito de destino', t: 'bairro', req: true, dica: 'Bairro ou distrito para onde vai'},
      {k: 'Endereço do destino', t: 'text', full: true, dica: 'Rua, prédio ou local do compromisso'},
      {k: 'Finalidade da viagem', t: 'textarea', full: true},
      {k: 'Quem está utilizando', t: 'text', full: true, dica: 'Quem vai no veículo'},
      {k: 'Nome do motorista', t: 'motorista'},
      {k: 'Contato do motorista', t: 'tel'},
      {k: 'CNH do motorista', t: 'cnh', dica: 'Número da carteira de habilitação'},
      {k: 'KM inicial', t: 'km'}, {k: 'KM final', t: 'km'},
      {k: 'Evento', t: 'evento'}, // preenchido sozinho quando a viagem nasce de um evento (ações e eventos da Secretaria)
    ]},
  cedencia: {id: 'cedencia', secao: 'CEDÊNCIA', ico: '🤝', nome: 'Cedência', um: 'cedência', novo: 'Nova cedência',
    data: 'Data da cedência', titulo: 'Solicitante',
    campos: [
      {k: 'Data da cedência', t: 'date', hoje: true, req: true},
      {k: 'Solicitante', t: 'text', req: true, full: true, dica: 'Quem pediu o veículo emprestado'},
      {k: 'Local de destino', t: 'text'},
      {k: BAIRRO_VM, rot: 'Bairro ou distrito de destino', t: 'bairro', req: true, dica: 'Bairro ou distrito para onde vai'},
      {k: 'Finalidade', t: 'textarea', full: true},
      {k: 'Nome do motorista', t: 'motorista'},
      {k: 'CNH do motorista', t: 'cnh', dica: 'Número da carteira de habilitação'},
      {k: 'KM inicial', t: 'km'}, {k: 'KM final', t: 'km'},
    ]},
};
export const ORDEM_VM = ['visita', 'viagem', 'cedencia'];

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const efVm = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
/** Valor de um campo (aceita grafias diferentes do mesmo nome, como o resto do site). */
export function valVm(r, k) {
  const e = efVm(r);
  if (e[k] != null) return e[k];
  const alvo = norm(k).replace(/\s+/g, '');
  for (const [kk, v] of Object.entries(e)) if (norm(kk).replace(/\s+/g, '') === alvo) return v;
  return '';
}
export const listaVm = v => Array.isArray(v) ? v.filter(Boolean) : String(v || '').split(/\s*,\s*/).filter(Boolean);
/** Tipo da saída: pela marca do subitem ou, sem ela, pela seção (item) em que ele está. */
export function tipoVm(r, secaoDoItem = '') {
  const t = efVm(r)._vm_tipo;
  if (TIPOS_VM[t]) return t;
  const s = norm(secaoDoItem);
  return /visita/.test(s) ? 'visita' : /viage/.test(s) ? 'viagem' : /ced/.test(s) ? 'cedencia' : null;
}
/** Número de km digitado ("12.345", "12345,5", "12 345 km") → número, ou null. */
export function kmNum(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,]/g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
}
/** km rodados = final − inicial (null quando falta um dos dois ou quando o final é menor). */
export function kmRodados(r) {
  const a = kmNum(valVm(r, 'KM inicial')), b = kmNum(valVm(r, 'KM final'));
  return a == null || b == null || b < a ? null : Math.round((b - a) * 10) / 10;
}
export const fmtKm = n => n == null ? '' : Number(n).toLocaleString('pt-BR', {maximumFractionDigits: 1});
/** Data da saída (AAAA-MM-DD): o campo de data do tipo; sem ele, o dia em que foi lançada. */
export function dataVm(r, tipo = tipoVm(r)) {
  const v = String(valVm(r, TIPOS_VM[tipo]?.data || '') || '');
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/) || v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`;
  return String(r?.created_at || '').slice(0, 10);
}
export const dataBrVm = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
/** Título do card: nome da visitada, destino da viagem ou solicitante da cedência. */
export const tituloVm = (r, tipo = tipoVm(r)) => String(valVm(r, TIPOS_VM[tipo]?.titulo || '') || r?.description || '').trim();
/** Contagens de uma lista já filtrada. */
export function resumoVm(regs) {
  const r = {total: regs.length, visita: 0, viagem: 0, cedencia: 0, km: 0, semKm: 0, maior: null};
  regs.forEach(x => {
    const t = x._tipo || tipoVm(x); if (r[t] != null) r[t]++;
    const k = kmRodados(x);
    if (k == null) r.semKm++; else { r.km += k; if (!r.maior || k > r.maior.km) r.maior = {km: k, tipo: t, titulo: tituloVm(x, t)}; }
  });
  r.km = Math.round(r.km * 10) / 10;
  return r;
}
const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
/** Frase da situação (a mesma no site, no PDF e no Telegram). */
export function fraseVm(r) {
  if (!r.total) return 'Nenhuma saída do veículo neste recorte.';
  const partes = [r.visita && plural(r.visita, 'visita domiciliar', 'visitas domiciliares'), r.viagem && plural(r.viagem, 'viagem', 'viagens'), r.cedencia && plural(r.cedencia, 'cedência', 'cedências')].filter(Boolean);
  const lista = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes.at(-1) : partes[0];
  let f = `${lista}, com ${fmtKm(r.km)} km rodados.`;
  if (r.maior && r.total > 1) f += ` A maior saída foi de ${fmtKm(r.maior.km)} km (${TIPOS_VM[r.maior.tipo]?.um || 'saída'}${r.maior.titulo ? ': ' + r.maior.titulo : ''}).`;
  if (r.semKm) f += ` ${plural(r.semKm, 'saída está', 'saídas estão')} sem km inicial ou final.`;
  return f;
}
/** Bairro ou distrito da saída, como foi digitado (sem espaços sobrando). */
export const bairroVm = r => String(valVm(r, BAIRRO_VM) || '').replace(/\s+/g, ' ').trim();
/** Mesmo bairro com grafias diferentes ("centro", "Centro ") conta junto: a chave ignora maiúsculas, acentos e espaços. */
export const chaveBairro = b => norm(b).replace(/\s+/g, ' ');
/** Acompanhamento por bairro: uma linha por bairro (o nome mais usado), com as contagens e os km. Sem bairro fica por último. */
export function porBairroVm(regs) {
  const m = new Map();
  regs.forEach(x => {
    const nome = bairroVm(x), k = nome ? chaveBairro(nome) : '';
    const o = m.get(k) || {chave: k, nomes: new Map(), total: 0, visita: 0, viagem: 0, cedencia: 0, km: 0};
    if (nome) o.nomes.set(nome, (o.nomes.get(nome) || 0) + 1);
    o.total++; const t = x._tipo || tipoVm(x); if (o[t] != null) o[t]++; o.km += kmRodados(x) || 0;
    m.set(k, o);
  });
  return [...m.values()].map(o => ({...o, km: Math.round(o.km * 10) / 10, bairro: o.chave ? [...o.nomes.entries()].sort((a, b) => b[1] - a[1])[0][0] : SEM_BAIRRO}))
    .sort((a, b) => (!a.chave) - (!b.chave) || b.total - a.total || a.bairro.localeCompare(b.bairro, 'pt-BR'));
}

// ── acompanhamento das visitas (Ricardo, 23/12/2026): "data da próxima visita… quantos dias falta para visitar essa mesma
// mulher", no estilo do reabastecimento das pipas: vencida (vermelho), faltam até 5 dias (âmbar), em dia (verde).
export const ALERTA_VISITA_DIAS = 5;
export const ESTADOS_VISITA = {
  vencida: {rotulo: 'Visita vencida', ico: '⚠️'},
  alerta: {rotulo: `Visita em até ${ALERTA_VISITA_DIAS} dias`, ico: '⏳'},
  'em-dia': {rotulo: 'Em dia', ico: '✅'},
  'sem-data': {rotulo: 'Sem próxima visita marcada', ico: '📅'},
};
const diaUTC = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
/** Dias entre hoje (AAAA-MM-DD) e a data: negativo = já passou. */
export const diasAte = (iso, hoje) => { const a = diaUTC(hoje), b = diaUTC(iso); return a == null || b == null ? null : Math.round((b - a) / 864e5); };
/** Mulher da visita: a ficha ligada (extra_fields._mulher_id) ou, sem ficha, o nome digitado. */
export const chaveMulherVm = r => { const id = efVm(r)._mulher_id; return id ? 'id:' + id : 'nome:' + norm(valVm(r, 'Nome')).replace(/\s+/g, ' '); };
/** Situação da próxima visita de uma pessoa a partir das visitas dela (a mais recente manda). */
export function situacaoVisita(visitas, hoje) {
  const ord = [...visitas].sort((a, b) => dataVm(b, 'visita').localeCompare(dataVm(a, 'visita')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const ultima = ord[0] || null, prox = ultima ? String(valVm(ultima, 'Data da próxima visita') || '').slice(0, 10) : '';
  const dias = prox ? diasAte(prox, hoje) : null;
  const estado = dias == null ? 'sem-data' : dias < 0 ? 'vencida' : dias <= ALERTA_VISITA_DIAS ? 'alerta' : 'em-dia';
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const texto = dias == null ? (ultima ? 'Sem próxima visita marcada' : 'Nenhuma visita ainda')
    : dias < 0 ? `Visita vencida há ${plural(-dias, 'dia', 'dias')} (era ${dataBrVm(prox)})`
      : dias === 0 ? `Visita marcada para hoje (${dataBrVm(prox)})`
        : `Próxima visita em ${dataBrVm(prox)} · faltam ${plural(dias, 'dia', 'dias')}`;
  return {ultima, proxima: prox, dias, estado, texto, total: visitas.length};
}
/** Agenda das visitas: uma linha por mulher (ficha ou nome), vencidas primeiro e depois as mais próximas. */
export function agendaVisitasVm(visitas, hoje) {
  const m = new Map();
  visitas.forEach(v => { const k = chaveMulherVm(v); m.set(k, [...(m.get(k) || []), v]); });
  const ordem = {vencida: 0, alerta: 1, 'em-dia': 2, 'sem-data': 3};
  return [...m.entries()].map(([k, vs]) => { const s = situacaoVisita(vs, hoje); return {chave: k, mulherId: efVm(s.ultima)._mulher_id || '', nome: tituloVm(s.ultima, 'visita'), ...s}; })
    .sort((a, b) => ordem[a.estado] - ordem[b.estado] || (a.dias ?? 1e9) - (b.dias ?? 1e9) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ── 🗺️ ROTEIRO DE VISITAS DA SEMANA (Ricardo, 23/12/2026): toda segunda o PEPE manda o PDF; também na hora, no site e no
// Telegram ("roteiro de visitas da semana"). Duas listas de no máximo 10 mulheres: zona rural (distritos, sítios) e zona
// urbana, cada uma por bairro ou distrito. Entram as mulheres acompanhadas (ficha não encerrada) com a próxima visita
// marcada até o domingo da semana, vencidas primeiro; se sobrar vaga, quem segue acompanhada sem data marcada
// (medida protetiva primeiro), para a equipe completar o roteiro.
export const ROTEIRO_MAX = 10;
const DISTRITOS_RX = /\b(distrito|sitio|sitios|povoado|fazenda|zona rural|assentamento|albuquerque ne|algodoes|caroalina|carualina|cruzeiro do nordeste|henrique dias|moderna|rio da barra)\b/;
/** Zona da mulher: o campo Zona da ficha manda; sem ele, o bairro (distrito, sítio, povoado → rural). */
export const zonaVm = (zona, bairro) => /rural/i.test(String(zona || '')) ? 'rural' : /urbana/i.test(String(zona || '')) ? 'urbana' : DISTRITOS_RX.test(norm(bairro)) ? 'rural' : 'urbana';
const isoUTC = ms => new Date(ms).toISOString().slice(0, 10);
/** Semana de hoje (AAAA-MM-DD): de segunda a domingo. */
export function semanaVm(hoje) {
  const a = diaUTC(hoje); if (a == null) return {de: '', ate: ''};
  const dow = (new Date(a).getUTCDay() + 6) % 7; // segunda = 0
  return {de: isoUTC(a - dow * 864e5), ate: isoUTC(a + (6 - dow) * 864e5)};
}
const efF = f => { const e = f?.extra_fields; if (!e) return {}; if (typeof e === 'string') { try { return JSON.parse(e) || {}; } catch (_) { return {}; } } return e; };
/**
 * Monta o roteiro. visitas: saídas do tipo visita (com extra_fields) · fichas: itens do grupo MULHERES CADASTRADAS.
 * Devolve {semana, rural: [...], urbana: [...], foraRural, foraUrbana, total}; cada linha:
 * {nome, endereco, bairro, contato, processo, data, dias, estado, marcada, zona, mulherId}.
 */
export function roteiroVisitasVm(visitas, fichas, hoje, opts = {}) {
  const max = opts.max || ROTEIRO_MAX, semana = semanaVm(hoje);
  const porFicha = new Map();
  (fichas || []).forEach(f => porFicha.set(String(f.id), f));
  const ag = agendaVisitasVm(visitas || [], hoje);
  const comVisita = new Set(ag.map(a => String(a.mulherId || '')).filter(Boolean));
  const linhas = [];
  const daFicha = (f, extra = {}) => {
    const e = efF(f);
    const bairro = String(e['Bairro / localidade'] || '').trim();
    return {nome: String(f.description || '').trim(), endereco: [e['Endereço'], e['Ponto de referência'] && 'Ref.: ' + e['Ponto de referência']].filter(Boolean).join(' · '),
      bairro, contato: String(e['Telefone'] || '').trim(), processo: String(e['Nº do processo'] || '').trim(),
      zona: zonaVm(e['Zona'], bairro), mulherId: String(f.id), medida: String(e['Medida protetiva'] || ''), ...extra};
  };
  const encerrada = f => efF(f)['Situação do acompanhamento'] === 'Encerrado';
  ag.forEach(a => {
    if (!a.proxima || a.proxima > semana.ate) return;
    const f = a.mulherId ? porFicha.get(String(a.mulherId)) : null;
    if (f && encerrada(f)) return;
    const base = {data: a.proxima, dias: a.dias, estado: a.estado, marcada: true};
    if (f) { const l = daFicha(f, base); linhas.push({...l, endereco: l.endereco || [valVm(a.ultima, 'Endereço'), valVm(a.ultima, 'Ponto de referência') && 'Ref.: ' + valVm(a.ultima, 'Ponto de referência')].filter(Boolean).join(' · '), bairro: l.bairro || bairroVm(a.ultima), contato: l.contato || valVm(a.ultima, 'Contato telefônico')}); return; }
    if (a.mulherId) return; // ficha apagada ou fora do acesso
    const bairro = bairroVm(a.ultima);
    linhas.push({nome: a.nome, endereco: [valVm(a.ultima, 'Endereço'), valVm(a.ultima, 'Ponto de referência') && 'Ref.: ' + valVm(a.ultima, 'Ponto de referência')].filter(Boolean).join(' · '), bairro,
      contato: valVm(a.ultima, 'Contato telefônico'), processo: '', zona: zonaVm('', bairro), mulherId: '', medida: '', ...base});
  });
  const urg = l => (l.dias ?? 1e9);
  const ordem = (a, b) => urg(a) - urg(b) || a.nome.localeCompare(b.nome, 'pt-BR');
  // vagas que sobram: acompanhadas sem próxima visita marcada (medida protetiva concedida/solicitada primeiro)
  const semData = (fichas || []).filter(f => !encerrada(f) && String(f.description || '').trim() && !linhas.some(l => l.mulherId === String(f.id))
    && !(comVisita.has(String(f.id)) && (situacaoVisita((visitas || []).filter(v => String(efVm(v)._mulher_id || '') === String(f.id)), hoje).proxima || '') > semana.ate))
    .map(f => daFicha(f, {data: '', dias: null, estado: 'sem-data', marcada: false}))
    .sort((a, b) => (['Concedida', 'Solicitada'].includes(b.medida) ? 1 : 0) - (['Concedida', 'Solicitada'].includes(a.medida) ? 1 : 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const monta = z => {
    const marcadas = linhas.filter(l => l.zona === z).sort(ordem);
    const extra = opts.completar === false ? [] : semData.filter(l => l.zona === z);
    const todas = [...marcadas, ...extra];
    const escolhidas = todas.slice(0, max);
    // dentro do roteiro, por bairro ou distrito (o caminho do carro), e no bairro a mais urgente primeiro
    const chaves = [...new Set(escolhidas.map(l => chaveBairro(l.bairro)))];
    const ordB = new Map(chaves.map(k => [k, Math.min(...escolhidas.filter(l => chaveBairro(l.bairro) === k).map(urg))]));
    escolhidas.sort((a, b) => (ordB.get(chaveBairro(a.bairro)) - ordB.get(chaveBairro(b.bairro))) || chaveBairro(a.bairro).localeCompare(chaveBairro(b.bairro)) || (a.marcada === b.marcada ? 0 : a.marcada ? -1 : 1) || ordem(a, b));
    return {lista: escolhidas, fora: Math.max(0, marcadas.length - max), semDataFora: Math.max(0, todas.length - max) - Math.max(0, marcadas.length - max)};
  };
  const rural = monta('rural'), urbana = monta('urbana');
  return {semana, rural: rural.lista, urbana: urbana.lista, foraRural: rural.fora, foraUrbana: urbana.fora,
    marcadas: linhas.length, total: rural.lista.length + urbana.lista.length};
}
/** Uma linha de situação do roteiro (texto, PDF e Telegram). */
export function fraseRoteiroVm(rt) {
  const n = l => l.filter(x => x.marcada).length, v = l => l.filter(x => x.estado === 'vencida').length;
  const tudo = [...rt.rural, ...rt.urbana];
  if (!tudo.length) return 'Nenhuma mulher acompanhada para visitar nesta semana.';
  const p = [`${n(tudo)} visita(s) marcada(s) até ${dataBrVm(rt.semana.ate)}`];
  if (v(tudo)) p.push(`${v(tudo)} vencida(s)`);
  const sem = tudo.length - n(tudo); if (sem) p.push(`${sem} sem data marcada para completar o roteiro`);
  if (rt.foraRural || rt.foraUrbana) p.push(`${rt.foraRural + rt.foraUrbana} visita(s) marcada(s) ficaram fora do limite de ${ROTEIRO_MAX} por lista`);
  return p.join(' · ') + '.';
}
/** Rótulo da data no roteiro. */
export const dataRoteiroVm = l => !l.marcada ? 'A marcar' : l.estado === 'vencida' ? `${dataBrVm(l.data)} (vencida há ${-l.dias} dia${l.dias === -1 ? '' : 's'})` : l.dias === 0 ? `${dataBrVm(l.data)} (hoje)` : dataBrVm(l.data);
