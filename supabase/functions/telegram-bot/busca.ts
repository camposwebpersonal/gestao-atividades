// Busca em tudo pelo PEPE do Telegram (pedido do Ricardo, 13/12/2026): "qualquer coisa que eu digitar na conversa
// ele já mostrar imediatamente … seja ele lançamento seja ele área seja o que for".
// Mesma regra do Pepe do site (js/ajuda-robo.js → busca do topo): todas as palavras precisam aparecer, sem diferença
// de acento ou maiúscula, só nos espaços que o login da pessoa vê (meus(dest)). Campos sensíveis (telefone, CPF…)
// não entram na busca nem na resposta, e números de telefone saem do texto mostrado.
import {extraOf, isSensivel, semFone, type Grupo} from './relatorio.ts';

type Rec = Record<string, any>;
export type Achado = {tipo: 'item' | 'subitem'; id: string; grupo: string; titulo: string; campo: string; trecho: string; concluido: boolean; pai?: string};
export type Busca = {termo: string; espacos: Grupo[]; lancamentos: Achado[]; total: number};

export const dobra = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Palavras que não ajudam a achar nada ("de", "da", "o") ficam de fora; o resto precisa aparecer.
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'por', 'pra', 'para', 'com', 'me', 'mostra', 'mostre', 'procura', 'procure', 'buscar', 'busca', 'achar', 'ache', 'onde', 'tem', 'quem']);
export const termos = (q: string) => [...new Set(dobra(q).split(' ').filter(w => w && !VAZIAS.has(w)))];

const TEXTO_CAMPO: [string, string][] = [['description', 'Nome'], ['observacao', 'Observação'], ['responsaveis', 'Responsáveis']];
const rotulo = (k: string) => String(k).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
const INTERNO = /^(show_|item_show_|sub_show_|default_|geo_location$|pipa_|attendance|audit|order|sort|layout|view_|cover|resp_url|color$|icon$|_)/i;

/** Campos legíveis de um registro (sem os sensíveis), na ordem em que aparecem no site. */
export function campos(r: Rec): {label: string; valor: string}[] {
  const out: {label: string; valor: string}[] = [];
  const push = (label: string, v: unknown) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'object') return;
    const t = semFone(v);
    if (t) out.push({label, valor: t});
  };
  for (const [k, l] of TEXTO_CAMPO) push(l, r[k]);
  for (const [k, v] of Object.entries(extraOf(r))) if (!INTERNO.test(k) && !isSensivel(k) && !/^https?:\/\//i.test(String(v))) push(rotulo(k), v);
  return out;
}

/** Trecho em volta da palavra, com ela em negrito (HTML do Telegram). */
export function trecho(valor: string, ts: string[], raio = 40) {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // posição de cada letra do texto original no texto sem acento (mesmo tamanho: NFD remove só as marcas)
  const base = [...valor].map(c => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || ' ').join('');
  const marcas: [number, number][] = [];
  for (const t of ts) { let i = 0, p; while ((p = base.indexOf(t, i)) !== -1) { marcas.push([p, p + t.length]); i = p + t.length; } }
  marcas.sort((a, b) => a[0] - b[0]);
  const chars = [...valor];
  const ini = marcas.length ? Math.max(0, marcas[0][0] - raio) : 0, fim = Math.min(chars.length, (marcas.length ? marcas[0][0] : 0) + raio * 2);
  let html = '', aberto = false;
  for (let i = ini; i < fim; i++) {
    const dentro = marcas.some(([a, b]) => i >= a && i < b);
    if (dentro && !aberto) { html += '<b>'; aberto = true; }
    if (!dentro && aberto) { html += '</b>'; aberto = false; }
    html += esc(chars[i]);
  }
  if (aberto) html += '</b>';
  return (ini > 0 ? '…' : '') + html.trim() + (fim < chars.length ? '…' : '');
}

const feito = (r: Rec) => Number(r.concluded) === 1 || dobra(r.status) === 'concluido';

/** Procura em espaços, lançamentos e subitens já carregados. Puro (testado em tests/telegram-busca.test.mjs). */
export function achar(q: string, grupos: Grupo[], itens: Rec[], subs: Rec[]): Busca {
  const ts = termos(q);
  const vazio = {termo: q, espacos: [], lancamentos: [], total: 0};
  if (!ts.length || ts.every(t => t.length < 2)) return vazio;
  const tem = (txt: string) => ts.every(t => txt.includes(t));
  const ids = new Map(grupos.map(g => [g.id, g]));
  const espacos = grupos.filter(g => tem(dobra(`${g.name} ${g.secName}`)));
  const nomeItem = new Map(itens.map(i => [String(i.id), String(i.description || '')]));
  const lancamentos: (Achado & {peso: number})[] = [];
  const olhar = (r: Rec, tipo: 'item' | 'subitem') => {
    const g = ids.get(String(r.atividade_id));
    if (!g) return;
    const cs = campos(r);
    if (!tem(dobra(cs.map(c => c.valor).join(' ') + ' ' + g.name))) return;
    // o campo que mostra a palavra: o que tem mais termos (o nome primeiro, em empate)
    let melhor = cs[0], n = -1;
    for (const c of cs) { const d = dobra(c.valor), k = ts.filter(t => d.includes(t)).length; if (k > n) { melhor = c; n = k; } }
    const titulo = String(r.description || '').trim() || (tipo === 'subitem' ? 'Subitem sem nome' : 'Lançamento sem nome');
    const noNome = ts.every(t => dobra(titulo).includes(t));
    lancamentos.push({tipo, id: String(r.id), grupo: g.id, titulo: semFone(titulo), campo: melhor && melhor.label !== 'Nome' && n > 0 ? melhor.label : '',
      trecho: melhor && melhor.label !== 'Nome' && n > 0 ? trecho(melhor.valor, ts) : '', concluido: feito(r),
      pai: tipo === 'subitem' ? nomeItem.get(String(r.item_id)) : undefined, peso: (noNome ? 2 : 0) + (feito(r) ? 0 : 1)});
  };
  itens.forEach(r => olhar(r, 'item'));
  subs.forEach(r => olhar(r, 'subitem'));
  lancamentos.sort((a, b) => b.peso - a.peso);
  return {termo: q, espacos, lancamentos: lancamentos.map(({peso: _p, ...a}) => a), total: espacos.length + lancamentos.length};
}

/** Busca no banco (só nos espaços do login). */
export async function buscar(db: any, grupos: Grupo[], q: string): Promise<Busca> {
  const ts = termos(q);
  if (!ts.length) return {termo: q, espacos: [], lancamentos: [], total: 0};
  const ids = grupos.map(g => g.id), itens: Rec[] = [], subs: Rec[] = [];
  const cols = 'id,atividade_id,description,observacao,responsaveis,status,concluded,extra_fields';
  for (let i = 0; i < ids.length; i += 150) {
    const l = ids.slice(i, i + 150);
    const [a, b] = await Promise.all([
      db.from('items').select(cols).in('atividade_id', l).limit(20000),
      db.from('subitems').select(cols + ',item_id').in('atividade_id', l).limit(20000),
    ]);
    if (a.error) throw new Error('items: ' + a.error.message);
    if (b.error) throw new Error('subitems: ' + b.error.message);
    itens.push(...(a.data || [])); subs.push(...(b.data || []));
  }
  return achar(q, grupos, itens, subs);
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const escH = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const corta = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** Resposta do Telegram: tudo o que achou, agrupado, com a palavra em negrito. */
export function textoBusca(b: Busca, grupos: Grupo[], site: string, max = 8) {
  const ts = termos(b.termo), nomeG = new Map(grupos.map(g => [g.id, g.name]));
  const partes = [b.espacos.length && plural(b.espacos.length, 'espaço', 'espaços'), b.lancamentos.length && plural(b.lancamentos.length, 'lançamento', 'lançamentos')].filter(Boolean);
  let t = `🔎 <b>“${escH(corta(b.termo, 60))}”</b> aparece em ${partes.join(' e ')}:`;
  if (b.lancamentos.length) {
    t += '\n\n📝 <b>Lançamentos</b>';
    for (const a of b.lancamentos.slice(0, max)) {
      t += `\n• ${trecho(corta(a.titulo, 90), ts, 90)} ${a.concluido ? '✅' : '⏳'}`;
      if (a.trecho) t += `\n   <i>${escH(a.campo)}:</i> ${a.trecho}`;
      t += `\n   📁 ${escH(corta(nomeG.get(a.grupo) || '', 50))}${a.pai ? ` › ${escH(corta(a.pai, 40))}` : ''}`;
    }
    if (b.lancamentos.length > max) t += `\n<i>E mais ${plural(b.lancamentos.length - max, 'lançamento', 'lançamentos')}. Veja todos no site, na busca do topo.</i>`;
  }
  if (b.espacos.length) {
    t += '\n\n📁 <b>Espaços</b>';
    for (const g of b.espacos.slice(0, 6)) t += `\n• ${trecho(corta(g.name, 70), ts, 70)} <i>· ${escH(corta(g.secName, 40))}</i>`;
  }
  t += `\n\n✅ concluído · ⏳ aguardando\n🌐 No site, o Pepe mostra o mesmo: ${site}`;
  return t;
}
