// 🌺 SECRETARIA DA MULHER DE PERNAMBUCO · AÇÕES E EVENTOS · dados da agenda (pedido do Ricardo, 23/12/2026).
// Uma só fonte, sem dependências, para o site (js/acoes-mulher.js e js/acoes-mulher-pdf.js) e para o PEPE do Telegram
// (supabase/functions/telegram-bot/acoes.ts): os campos de cada evento, a data/hora, a situação (hoje, próximo, já
// aconteceu, sem data) e a frase da situação. Cada evento é um ITEM do grupo: título = description (o título do item),
// os campos em extra_fields pelos nomes abaixo e a observação livre em observacao.
export const CAMPOS_EV = [
  {k: 'Data', t: 'date'},
  {k: 'Hora', t: 'time'},
  {k: 'Local', t: 'text', full: true, dica: 'Onde vai acontecer (cidade, prédio, endereço)'},
  // Bairro obrigatório em todo lançamento da Secretaria da Mulher (Ricardo, 23/12/2026); distrito também entra aqui, e fora
  // de Sertânia vai o nome da cidade (ex.: Recife). Os relatórios separam por ele. Mesmo nome de campo das fichas, da Sala
  // Lilás e do Veículo ("Bairro / localidade"), para a Secretaria toda contar os bairros do mesmo jeito.
  {k: 'Bairro / localidade', rot: 'Bairro ou distrito', t: 'bairro', req: true, dica: 'Bairro ou distrito (fora de Sertânia, a cidade)', antigos: ['Bairro', 'Distrito']},
  {k: 'Finalidade', t: 'textarea', full: true, dica: 'Para que serve a ação ou o evento'},
  {k: 'Público-alvo', t: 'text', full: true, dica: 'Quem deve participar'},
  {k: 'Parceiros', t: 'parceiros', full: true, dica: 'Separe por vírgula'},
];

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const efEv = r => { let e = r?.extra_fields; for (let i = 0; i < 2 && typeof e === 'string'; i++) { try { e = JSON.parse(e); } catch { e = {}; } } return e && typeof e === 'object' ? e : {}; };
/** O grupo é o de Ações e eventos da Secretaria da Mulher de Pernambuco? (a marca ou, sem ela, o nome) */
export function ehGrupoAcoes(g) {
  if (!g) return false;
  const e = efEv(g), n = norm(g.name);
  return Number(e.acoes_eventos_mulher) === 1 || e.acoes_eventos_mulher === true || /mulher de pernambuco/.test(n) && /(acoes|eventos)/.test(n);
}
/** Valor de um campo (aceita grafias diferentes do mesmo nome: "Publico alvo", "PÚBLICO-ALVO"…). */
export function valEv(r, k) {
  const e = efEv(r);
  if (e[k] != null && e[k] !== '') return e[k];
  const alvo = norm(k).replace(/[^a-z0-9]/g, '');
  for (const [kk, v] of Object.entries(e)) if (!kk.startsWith('_') && norm(kk).replace(/[^a-z0-9]/g, '') === alvo && v != null && v !== '') return v;
  return '';
}
export const parceirosEv = r => { const v = valEv(r, 'Parceiros'); return (Array.isArray(v) ? v : String(v || '').split(/\s*[,;]\s*|\s+\/\s+/)).map(s => String(s).trim()).filter(Boolean); };
/** Bairro ou distrito do evento ("Bairro / localidade"; aceita também os campos Bairro e Distrito antigos). '' quando falta. */
export const bairroEv = r => String(valEv(r, 'Bairro / localidade') || valEv(r, 'Bairro') || valEv(r, 'Distrito') || '').replace(/\s+/g, ' ').trim();
const SEM_BAIRRO = 'Sem bairro informado';
/** Eventos separados por bairro/distrito (mesma grafia junta: "centro" = "Centro"), do bairro com mais eventos para o com menos. */
export function porBairroEv(lista) {
  const m = new Map();
  lista.forEach(e => { const b = bairroEv(e), k = norm(b) || '~'; if (!m.has(k)) m.set(k, {bairro: b || SEM_BAIRRO, sem: !b, lista: []}); m.get(k).lista.push(e); });
  return [...m.values()].sort((a, b) => (a.sem - b.sem) || b.lista.length - a.lista.length || a.bairro.localeCompare(b.bairro, 'pt-BR'));
}
export const tituloEv = r => String(r?.description || '').trim();
const pad = n => String(n).padStart(2, '0');
/** Data do evento (AAAA-MM-DD) ou '' quando ainda não foi definida. */
export function dataEv(r) {
  const v = String(valEv(r, 'Data') || '');
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/) || v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? (m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`) : '';
}
/** Hora (HH:MM) ou ''. Aceita "16h", "16:00", "9h30". */
export function horaEv(r) {
  const m = String(valEv(r, 'Hora') || '').match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/i);
  if (!m) return '';
  const h = +m[1], mi = +(m[2] || 0);
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : '';
}
export const horaBrEv = r => { const h = horaEv(r); return !h ? '' : `${+h.slice(0, 2)}h${h.endsWith(':00') ? '' : h.slice(3)}`; };
export const dataBrEv = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
/** Hoje no fuso de Recife (UTC−3 o ano todo), para o site e o Telegram contarem do mesmo jeito. */
export const hojeEv = (now = Date.now()) => { const d = new Date(now - 3 * 3600_000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const dias = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
/** Situação: 'hoje' | 'proximo' | 'passado' | 'semdata', e quantos dias faltam (negativo = já foi). */
export function situacaoEv(r, now = Date.now()) {
  const d = dataEv(r);
  if (!d) return {s: 'semdata', dias: null};
  const n = dias(hojeEv(now), d);
  return {s: n === 0 ? 'hoje' : n > 0 ? 'proximo' : 'passado', dias: n};
}
/** "hoje", "amanhã", "em 5 dias", "há 3 dias", "data a definir". */
export function quandoEv(r, now = Date.now()) {
  const {s, dias: n} = situacaoEv(r, now);
  if (s === 'semdata') return 'data a definir';
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}
/** Ordem da agenda: hoje e próximos (do mais perto), sem data, e depois os que já aconteceram (do mais recente). */
export function ordenarEv(lista, now = Date.now()) {
  const peso = {hoje: 0, proximo: 1, semdata: 2, passado: 3};
  return [...lista].sort((a, b) => {
    const sa = situacaoEv(a, now), sb = situacaoEv(b, now);
    if (peso[sa.s] !== peso[sb.s]) return peso[sa.s] - peso[sb.s];
    const k = (dataEv(a) + horaEv(a)).localeCompare(dataEv(b) + horaEv(b));
    return sa.s === 'passado' ? -k : k || String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
}
/** Contagens de uma lista já filtrada. */
export function resumoEv(lista, now = Date.now()) {
  const r = {total: lista.length, hoje: 0, proximo: 0, passado: 0, semdata: 0, prox: null};
  ordenarEv(lista, now).forEach(x => { const s = situacaoEv(x, now).s; r[s]++; if (!r.prox && (s === 'hoje' || s === 'proximo')) r.prox = x; });
  return r;
}
const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const diaSemanaEv = iso => iso ? SEMANA[new Date(iso + 'T12:00:00Z').getUTCDay()] : '';
/** Frase da situação (a mesma no site, no PDF e no Telegram). */
export function fraseEv(r, now = Date.now()) {
  if (!r.total) return 'Nenhuma ação ou evento neste recorte.';
  const partes = [r.hoje && plural(r.hoje, 'acontece hoje', 'acontecem hoje'), r.proximo && plural(r.proximo, 'próximo', 'próximos'), r.semdata && plural(r.semdata, 'sem data definida', 'sem data definida'), r.passado && plural(r.passado, 'já aconteceu', 'já aconteceram')].filter(Boolean);
  const lista = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes.at(-1) : partes[0];
  let f = `${plural(r.total, 'ação ou evento', 'ações e eventos')}: ${lista}.`;
  if (r.prox) {
    const p = r.prox, d = dataEv(p), h = horaBrEv(p), q = quandoEv(p, now), loc = String(valEv(p, 'Local') || '').trim();
    f += ` O próximo é ${tituloEv(p)}, ${q === 'hoje' ? 'hoje' : `${q} (${diaSemanaEv(d)}, ${dataBrEv(d)})`}${h ? ` às ${h}` : ''}${loc ? `, em ${loc}` : ''}.`;
  }
  return f;
}
/** Texto de busca de um evento (título, campos e observação). */
export const buscaEv = r => norm([tituloEv(r), bairroEv(r), ...CAMPOS_EV.map(c => valEv(r, c.k)), parceirosEv(r).join(' '), r?.observacao, dataBrEv(dataEv(r))].join(' '));
/** Arquivo .ics (Adicionar à agenda do celular) de um evento com data; sem hora vira evento do dia inteiro. */
export function icsEv(r) {
  const d = dataEv(r); if (!d) return '';
  const h = horaEv(r), D = d.replace(/-/g, '');
  const escI = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  let ini, fim;
  if (h) { ini = `DTSTART;TZID=America/Recife:${D}T${h.replace(':', '')}00`; const [hh, mm] = h.split(':').map(Number), t = hh * 60 + mm + 120; fim = t < 24 * 60 ? `DTEND;TZID=America/Recife:${D}T${pad(Math.floor(t / 60))}${pad(t % 60)}00` : `DTEND;TZID=America/Recife:${D}T235900`; }
  else { const n = new Date(d + 'T12:00:00Z'); n.setUTCDate(n.getUTCDate() + 1); ini = `DTSTART;VALUE=DATE:${D}`; fim = `DTEND;VALUE=DATE:${n.toISOString().slice(0, 10).replace(/-/g, '')}`; }
  const desc = [valEv(r, 'Finalidade') && 'Finalidade: ' + valEv(r, 'Finalidade'), valEv(r, 'Público-alvo') && 'Público-alvo: ' + valEv(r, 'Público-alvo'), parceirosEv(r).length && 'Parceiros: ' + parceirosEv(r).join(', ')].filter(Boolean).join('\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prefeitura de Sertania//Acoes e eventos da Mulher//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${String(r.id || D)}@gestao-atividades`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, ini, fim,
    `SUMMARY:${escI(tituloEv(r))}`, valEv(r, 'Local') && `LOCATION:${escI(valEv(r, 'Local'))}`, desc && `DESCRIPTION:${escI(desc)}`,
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${escI('Amanhã: ' + tituloEv(r))}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
}
