// 🚐 VEÍCULO DA SECRETARIA DA MULHER · dados do diário de bordo (pedido do Ricardo, 23/12/2026).
// Uma só fonte, sem dependências, para o site (js/veiculo-mulher.js e js/veiculo-mulher-pdf.js) e para o PEPE do
// Telegram (supabase/functions/telegram-bot/veiculo.ts): os três tipos de saída, os campos de cada um e as contas de km.
// Cada saída é um subitem do grupo VEÍCULO SECMULHER, debaixo do item da sua seção (Visitas domiciliares, Viagens,
// Cedência), com os campos em extra_fields pelos nomes abaixo e extra_fields._vm_tipo = 'visita' | 'viagem' | 'cedencia'.
export const QUEM_VISITA = ['Psicóloga', 'Advogada', 'Assistente social', 'Coordenadora de enfrentamento', 'Secretária'];
export const TIPOS_VM = {
  visita: {id: 'visita', secao: 'VISITAS DOMICILIARES', ico: '🏠', nome: 'Visitas domiciliares', um: 'visita domiciliar', novo: 'Nova visita domiciliar',
    data: 'Data da visita', titulo: 'Nome', sigilo: true,
    campos: [
      {k: 'Data da visita', t: 'date', hoje: true, req: true},
      {k: 'Nome', t: 'text', req: true, full: true, dica: 'Nome da mulher visitada'},
      {k: 'Endereço', t: 'text', full: true},
      {k: 'Ponto de referência', t: 'text'},
      {k: 'Contato telefônico', t: 'tel'},
      {k: 'Quem fez a visita', t: 'multi', o: QUEM_VISITA, full: true, dica: 'Pode marcar mais de uma'},
      {k: 'Observação situacional', t: 'textarea', full: true},
      {k: 'Encaminhamento', t: 'textarea', full: true},
      {k: 'Nome do motorista', t: 'motorista'},
      {k: 'KM inicial', t: 'km'}, {k: 'KM final', t: 'km'},
    ]},
  viagem: {id: 'viagem', secao: 'VIAGENS', ico: '🛣️', nome: 'Viagens', um: 'viagem', novo: 'Nova viagem',
    data: 'Data da viagem', titulo: 'Destino',
    campos: [
      {k: 'Data da viagem', t: 'date', hoje: true, req: true},
      {k: 'Destino', t: 'text', req: true, dica: 'Cidade ou lugar'},
      {k: 'Finalidade da viagem', t: 'textarea', full: true},
      {k: 'Quem está utilizando', t: 'text', full: true, dica: 'Quem vai no veículo'},
      {k: 'Nome do motorista', t: 'motorista'},
      {k: 'Contato do motorista', t: 'tel'},
      {k: 'CNH do motorista', t: 'cnh', dica: 'Número da carteira de habilitação'},
      {k: 'KM inicial', t: 'km'}, {k: 'KM final', t: 'km'},
    ]},
  cedencia: {id: 'cedencia', secao: 'CEDÊNCIA', ico: '🤝', nome: 'Cedência', um: 'cedência', novo: 'Nova cedência',
    data: 'Data da cedência', titulo: 'Solicitante',
    campos: [
      {k: 'Data da cedência', t: 'date', hoje: true, req: true},
      {k: 'Solicitante', t: 'text', req: true, full: true, dica: 'Quem pediu o veículo emprestado'},
      {k: 'Local de destino', t: 'text'},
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
