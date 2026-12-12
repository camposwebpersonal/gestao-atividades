// Monta os relatórios do bot do Telegram a partir do banco (service_role).
// Quem pede só vê o que o seu cadastro de avisos permite (escopo: todos, uma secretaria ou um grupo).
import {limitesUtc, norm, hojeRecife, br, noPeriodo, type Periodo} from './periodo.ts';

type Rec = Record<string, any>;
export const SITE = 'https://camposwebpersonal.github.io/gestao-atividades/';

export type Grupo = {id: string; name: string; secId: string; secName: string};
export type Linha = {id: string; grupo: string; nome: string; criado: string; situacao: string; tom: 'done' | 'late' | 'pending' | 'doing'; concluido: boolean; prazo: string; responsavel: string; campos: string[]};
export type Relatorio = {
  titulo: string; secretaria: string; periodo: Periodo; grupos: {id: string; name: string; total: number; concluidos: number; aguardando: number; atrasados: number}[];
  linhas: Linha[]; colunas: string[]; total: number; concluidos: number; aguardando: number; atrasados: number; andamento: number;
  antigosConcluidos: number; cortados: number; link: string; umGrupo: boolean;
};

export const extraOf = (r: Rec | null): Rec => { try { const v = r?.extra_fields; const p = typeof v === 'string' ? JSON.parse(v) : v; const q = typeof p === 'string' ? JSON.parse(p) : p; return q && typeof q === 'object' && !Array.isArray(q) ? q : {}; } catch { return {}; } };
const cut = (s: unknown, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const day = (v: unknown) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const dayRecife = (v: unknown) => { if (!v) return ''; const t = new Date(String(v)); return isNaN(t.getTime()) ? '' : t.toLocaleDateString('pt-BR', {timeZone: 'America/Recife'}); };
const STATUS: Rec = {pendente: 'Pendente', solicitado: 'Solicitado', recebido: 'Recebido', analisando: 'Analisando', aprovado: 'Aprovado', ressalva: 'Ressalva', reprovado: 'Reprovado', andamento: 'Em andamento', concluido: 'Concluído', cancelado: 'Cancelado'};

// Dados pessoais de contato e documentos nunca saem nos relatórios (só o necessário para acompanhar).
const SENSIVEL = /contato|telefone|fone|celular|whats|cpf|\brg\b|identidade|nis\b|cartao sus|cns\b|e ?mail|nascimento|renda|senha|pix|conta bancaria|agencia/;
const isSensivel = (nome: string) => SENSIVEL.test(norm(nome));

/** Espaços que podem sair em relatório pelo Telegram: só grupos de Demandas; cadastros e Secretaria da Mulher ficam de fora. */
function grupoPermitido(g: Rec, secName: string) {
  if (!g.demanda_secretaria_id || String(g.id).startsWith('cad-')) return false;
  if (norm(secName).includes('mulher')) return false; // atendimentos a mulheres: dados protegidos
  const ef = extraOf(g);
  if (ef.modulo === 'cadastros' || ef.mulher_cadastro || ef.mulher_levantamento) return false;
  return true;
}

const lista = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : [];

export async function gruposPermitidos(db: any, dest: Rec): Promise<Grupo[]> {
  const [{data: gs}, {data: ss}] = await Promise.all([
    db.from('atividades').select('id,name,demanda_secretaria_id,extra_fields').not('demanda_secretaria_id', 'is', null).limit(2000),
    db.from('secretarias').select('id,name').limit(500),
  ]);
  const sec = new Map((ss || []).map((s: Rec) => [s.id, s.name]));
  return (gs || [])
    .filter((g: Rec) => sec.has(g.demanda_secretaria_id) && grupoPermitido(g, String(sec.get(g.demanda_secretaria_id))))
    .filter((g: Rec) => dest.escopo === 'todos' || (dest.escopo === 'secretaria' && g.demanda_secretaria_id === dest.escopo_id) || (dest.escopo === 'grupo' && g.id === dest.escopo_id))
    // Filtro por secretarias/espaços escolhidos no cadastro de avisos (quando existir): só estreita, nunca amplia.
    .filter((g: Rec) => { const ss = lista(dest.secretaria_ids), gs = lista(dest.grupo_ids); return !ss.length && !gs.length || ss.includes(g.demanda_secretaria_id) || gs.includes(g.id); })
    .map((g: Rec) => ({id: g.id, name: String(g.name || 'Sem nome').trim(), secId: g.demanda_secretaria_id, secName: String(sec.get(g.demanda_secretaria_id)).trim()}));
}

/** Quantos lançamentos cada espaço tem (para ordenar os botões e esconder espaços vazios). */
export async function contagens(db: any, ids: string[]) {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const {data} = await db.from('items').select('atividade_id').in('atividade_id', ids).limit(20000);
  for (const r of data || []) out.set(r.atividade_id, (out.get(r.atividade_id) || 0) + 1);
  return out;
}

const situacao = (r: Rec, hoje: string): {txt: string; tom: Linha['tom']} => {
  if (Number(r.concluded) === 1) return {txt: 'Concluído' + (r.conclusion_date ? ' em ' + day(r.conclusion_date) : ''), tom: 'done'};
  const prazo = String(r.deadline_date || '').slice(0, 10);
  if (prazo && prazo < hoje) return {txt: `Atrasado (prazo ${day(prazo)})`, tom: 'late'};
  if (r.status === 'andamento') return {txt: 'Em andamento', tom: 'doing'};
  return {txt: STATUS[r.status] || (r.status ? String(r.status) : 'Pendente'), tom: 'pending'};
};
const val = (ef: Rec, nome: string) => { const k = norm(nome); for (const [kk, v] of Object.entries(ef)) if (norm(kk) === k && v !== null && typeof v !== 'object' && String(v).trim() && !['-', '—'].includes(String(v).trim())) return String(v === true ? 'Sim' : v); return ''; };

const LIMITE = 1500;

export async function montar(db: any, grupos: Grupo[], p: Periodo, now = Date.now()): Promise<Relatorio> {
  const ids = grupos.map(g => g.id), umGrupo = grupos.length === 1;
  const {desde, ate} = limitesUtc(p);
  let q = db.from('items').select('id,atividade_id,description,status,concluded,conclusion_date,deadline_date,responsaveis,extra_fields,created_at').in('atividade_id', ids);
  if (desde) q = q.gte('created_at', desde);
  if (ate) q = q.lt('created_at', ate);
  const {data: rows, error} = await q.order('created_at', {ascending: true}).limit(LIMITE + 1);
  if (error) throw new Error('Não consegui ler os lançamentos agora.');
  const cortados = (rows || []).length > LIMITE ? 1 : 0;
  const lista = (rows || []).slice(0, LIMITE);

  // Concluídos no período que tinham sido abertos antes dele (mostra o trabalho feito em demandas antigas).
  let antigosConcluidos = 0;
  if (p.from) {
    let c = db.from('items').select('id', {count: 'exact', head: true}).in('atividade_id', ids).eq('concluded', 1).gte('conclusion_date', p.from).lt('created_at', desde);
    if (p.to) c = c.lte('conclusion_date', p.to + 'T23:59:59Z');
    const {count} = await c; antigosConcluidos = count || 0;
  }

  // Colunas: no relatório de um espaço, os primeiros campos do formulário (sem contato/documentos).
  let colunas: string[] = [];
  if (umGrupo) {
    const {data: tpl} = await db.from('field_templates').select('field_name,order_num').eq('atividade_id', ids[0]).order('order_num');
    const vistos = new Set<string>();
    for (const t of tpl || []) {
      const k = norm(t.field_name);
      if (!k || vistos.has(k) || isSensivel(t.field_name)) continue;
      vistos.add(k);
      if (lista.some((r: Rec) => val(extraOf(r), t.field_name))) colunas.push(String(t.field_name).trim());
      if (colunas.length >= 5) break;
    }
  }
  const hoje = hojeRecife(now), nomeGrupo = new Map(grupos.map(g => [g.id, g.name]));
  // Quando quase todo lançamento tem o mesmo nome (ex.: o nome de quem lançou), o nome não ajuda:
  // a linha passa a mostrar o solicitante (ou o primeiro campo) e essa coluna sai para não repetir.
  const freq = new Map<string, number>();
  for (const r of lista) { const k = norm(r.description); freq.set(k, (freq.get(k) || 0) + 1); }
  const repetido = lista.length >= 4 && Math.max(0, ...freq.values()) / lista.length >= 0.5;
  const colNome = repetido ? colunas.findIndex(c => /solicitante|nome|requerente|beneficiario/.test(norm(c))) : -1;
  const colNomeNome = colNome >= 0 ? colunas[colNome] : null;
  if (colNome >= 0) colunas = colunas.filter((_, i) => i !== colNome);
  colunas = colunas.slice(0, 4);
  const linhas: Linha[] = lista.map((r: Rec) => {
    const ef = extraOf(r), s = situacao(r, hoje);
    let nome = String(r.description || '').trim();
    if (repetido) nome = (colNome >= 0 && val(ef, colNomeNome!)) || val(ef, 'solicitante') || nome;
    return {id: r.id, grupo: String(nomeGrupo.get(r.atividade_id) || ''), nome: cut(nome || 'Sem nome', 160), criado: dayRecife(r.created_at), situacao: s.txt, tom: s.tom,
      concluido: Number(r.concluded) === 1, prazo: day(r.deadline_date), responsavel: cut(r.responsaveis, 60), campos: colunas.map(c => cut(val(ef, c), 160))};
  });
  const grp = new Map<string, Relatorio['grupos'][number]>();
  for (const g of grupos) grp.set(g.name, {id: g.id, name: g.name, total: 0, concluidos: 0, aguardando: 0, atrasados: 0});
  for (const l of linhas) { const g = grp.get(l.grupo)!; g.total++; if (l.concluido) g.concluidos++; else g.aguardando++; if (l.tom === 'late') g.atrasados++; }
  const secs = [...new Set(grupos.map(g => g.secName))];
  const total = linhas.length, concluidos = linhas.filter(l => l.concluido).length;
  return {
    titulo: umGrupo ? grupos[0].name : (secs.length === 1 ? `Todos os espaços · ${secs[0]}` : 'Todas as secretarias'),
    secretaria: secs.length === 1 ? secs[0] : `${secs.length} secretarias`, periodo: p,
    grupos: [...grp.values()].filter(g => g.total).sort((a, b) => b.total - a.total), linhas, colunas,
    total, concluidos, aguardando: total - concluidos, atrasados: linhas.filter(l => l.tom === 'late').length, andamento: linhas.filter(l => l.tom === 'doing').length,
    antigosConcluidos, cortados, umGrupo, link: umGrupo ? `${SITE}#activity/${encodeURIComponent(grupos[0].id)}` : SITE,
  };
}

const pct = (a: number, b: number) => b ? Math.floor((a / b) * 1000) / 10 : 0; // honesto: 99,96% vira 99,9%
const fmtPct = (n: number) => String(n).replace('.', ',') + '%';

/** Frase humana com a situação (vai no topo do texto e do PDF). */
export function frase(r: Relatorio) {
  if (!r.total) return `Nenhum lançamento novo ${noPeriodo(r.periodo)}.` + (r.antigosConcluidos ? ` Mesmo assim, ${r.antigosConcluidos} ${r.antigosConcluidos === 1 ? 'demanda antiga foi concluída' : 'demandas antigas foram concluídas'} no período.` : '');
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  let s = `${plural(r.total, 'lançamento', 'lançamentos')} no período`;
  if (r.concluidos === r.total) s += r.total === 1 ? ', já concluído. Tudo em dia ✨' : `, todos já concluídos. Tudo em dia ✨`;
  else {
    s += `: ${r.concluidos ? `${r.concluidos} já ${r.concluidos === 1 ? 'concluído' : 'concluídos'} (${fmtPct(pct(r.concluidos, r.total))})` : 'nenhum concluído ainda'} e ${plural(r.aguardando, 'aguarda', 'aguardam')}`;
    s += r.atrasados ? `, ${r.atrasados === 1 ? '1 com prazo vencido' : `${r.atrasados} com prazo vencido`}.` : '.';
  }
  if (r.antigosConcluidos) s += ` Além disso, ${plural(r.antigosConcluidos, 'demanda antiga foi concluída', 'demandas antigas foram concluídas')} no período.`;
  return s;
}
export const percentual = (r: Relatorio) => pct(r.concluidos, r.total);

const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Relatório em texto (HTML do Telegram, até ~4.000 caracteres). */
export function texto(r: Relatorio, pedidoPor: string) {
  const L: string[] = [];
  L.push(`📊 <b>RELATÓRIO · ${esc(r.titulo.toUpperCase())}</b>`);
  if (r.umGrupo) L.push(`🏛️ ${esc(r.secretaria)}`);
  L.push(`🗓️ ${esc(r.periodo.label)}`);
  L.push('━━━━━━━━━━━━━━');
  L.push(esc(frase(r)));
  if (r.total) {
    L.push('');
    const nums = [`🧮 <b>${r.total}</b> lançamentos`, `✅ <b>${r.concluidos}</b> concluídos`, `⏳ <b>${r.aguardando}</b> aguardando`];
    if (r.atrasados) nums.push(`⏰ <b>${r.atrasados}</b> atrasados`);
    L.push(nums.join(' · '));
  }
  if (!r.umGrupo && r.grupos.length) {
    L.push('', '<b>Por espaço</b>');
    for (const g of r.grupos.slice(0, 15)) L.push(`• ${esc(cutStr(g.name, 48))}: <b>${g.total}</b> (${g.concluidos} ✅${g.aguardando ? ` · ${g.aguardando} ⏳` : ''}${g.atrasados ? ` · ${g.atrasados} ⏰` : ''})`);
    if (r.grupos.length > 15) L.push(`… e mais ${r.grupos.length - 15} espaços.`);
  }
  const resumo = (l: Linha) => {
    const extra = r.umGrupo ? l.campos.filter(Boolean).slice(0, 2).map(v => cutStr(v, 40)).join(' · ') : cutStr(l.grupo, 40);
    return `• <a href="${SITE}#foco/items/${encodeURIComponent(l.id)}">${esc(cutStr(l.nome, 50))}</a>${extra ? ' — ' + esc(extra) : ''} <i>(${esc(l.criado.slice(0, 5))}${l.tom === 'late' ? ', ⏰ prazo ' + esc(l.prazo.slice(0, 5)) : ''})</i>`;
  };
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  if (abertos.length) { L.push('', `⏳ <b>Aguardando (${abertos.length})</b>`); abertos.slice(0, 12).forEach(l => L.push(resumo(l))); if (abertos.length > 12) L.push(`… e mais ${abertos.length - 12} no PDF.`); }
  const feitos = r.linhas.filter(l => l.concluido).reverse();
  if (feitos.length) { L.push('', `✅ <b>Concluídos mais recentes</b>`); feitos.slice(0, 6).forEach(l => L.push(resumo(l))); if (feitos.length > 6) L.push(`… e mais ${feitos.length - 6} no PDF.`); }
  if (r.cortados) L.push('', '<i>Muitos lançamentos: mostrei os 1.500 primeiros. Escolha um período menor para ver tudo.</i>');
  L.push('', `🔗 <a href="${r.link}">Abrir no sistema</a>`);
  L.push(`<i>Pedido por ${esc(pedidoPor)} · ${esc(new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}))}</i>`);
  let out = L.join('\n');
  while (out.length > 4000 && L.length > 8) { L.splice(L.length - 4, 1); out = L.join('\n'); }
  return out;
}
const cutStr = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const nomeArquivo = (r: Relatorio) => {
  const base = norm(r.titulo).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'relatorio';
  const per = r.periodo.from ? (r.periodo.from === r.periodo.to ? r.periodo.from : `${r.periodo.from}_a_${r.periodo.to}`) : 'tudo';
  return `Relatorio_${base}_${per}.pdf`;
};
export {br};
