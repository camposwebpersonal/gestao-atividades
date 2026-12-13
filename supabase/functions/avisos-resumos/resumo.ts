// Monta o texto dos resumos diário, semanal e mensal (sem acesso ao banco, para poder testar).
// O texto usa *negrito*, _itálico_ e [texto](link); paraTelegram() e paraTexto() convertem.

export type Rec = Record<string, any>;
export type Tipo = 'diario' | 'semanal' | 'mensal';
export interface Registro { t: string; id: string; d: string; g: string | null; gn: string | null; s: string | null; sn: string | null; m: string | null; novo: boolean; atualizado: boolean; concluido: boolean; autor: string | null; em: string | null }
export interface Contagem { g: string | null; s: string | null; n: number }
export interface Destinatario { nome?: string; escopo?: string; escopo_id?: string | null; secretaria_ids?: string[] | null; grupo_ids?: string[] | null;
  /** Grupos que o login ligado vê no site (pms_bot_grupos). Sem login ligado: undefined, vale só o alcance dos avisos. */
  permitidos?: string[] | null }
export interface Entrada {
  tipo: Tipo; inicio: string; fim: string; agora?: number;
  registros: Registro[]; atrasados: Contagem[]; anteriores: Contagem[];
  dest: Destinatario; nomes?: {secretarias?: Rec; grupos?: Rec};
  site: string; teste?: boolean;
}

const TZ = 'America/Recife';
const SISTEMA = /^sistema\b/i;
const MODULOS: Rec = {contas: 'Controle de contas', frota: 'Frota', rh: 'Recursos humanos', cadastros: 'Cadastros', projetos: 'Projetos', eventos: 'Eventos', estoque: 'Estoque', distribuicao: 'Distribuição', atendimentos: 'Atendimentos'};
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const PEQ = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'para', 'por', 'com']);

/** Partes da data no fuso de Recife. */
export function local(v: string | number | Date) {
  const d = new Date(v);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'}).formatToParts(d).map(x => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(String(p.weekday));
  return {y: +p.year, m: +p.month, d: +p.day, hh: p.hour, mm: p.minute, dow};
}
const dd = (n: number) => String(n).padStart(2, '0');
export const data = (v: string | number | Date) => { const l = local(v); return `${dd(l.d)}/${dd(l.m)}/${l.y}`; };
const hora = (v: string | number | Date) => { const l = local(v); return `${l.hh}:${l.mm}`; };
export const nomeBonito = (s: unknown) => String(s ?? '').trim().toLowerCase().split(/\s+/).map((w, i) => i > 0 && PEQ.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const cut = (s: unknown, n: number) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const lista = (v: unknown): string[] => Array.isArray(v) ? v.filter(Boolean).map(String) : [];

const semAcento = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Dado protegido: Secretaria da Mulher ou cadastros. */
export const protegido = (r: Pick<Registro, 'g' | 'gn' | 'sn' | 'm'>) => /mulher/.test(semAcento(`${r.sn || ''} ${r.gn || ''}`)) || r.m === 'cadastros' || String(r.g || '').startsWith('cad-');

/** O lançamento (secretaria + grupo) está no alcance da pessoa? Mesma regra de pms_aviso_no_alcance. */
export function noAlcance(dest: Destinatario, s: string | null, g: string | null): boolean {
  // Login ligado (13/12/2026): além do alcance dos avisos, só o que esse login vê no site.
  if (Array.isArray(dest.permitidos) && !(g && dest.permitidos.includes(g))) return false;
  const ss = lista(dest.secretaria_ids), gs = lista(dest.grupo_ids);
  if (ss.length || gs.length) return (!!s && ss.includes(s)) || (!!g && gs.includes(g));
  if (!dest.escopo || dest.escopo === 'todos') return true;
  return !!dest.escopo_id && (dest.escopo_id === s || dest.escopo_id === g);
}

/** Texto curto do alcance: "todas as secretarias" ou os nomes escolhidos. */
export function alcanceTexto(dest: Destinatario, nomes: {secretarias?: Rec; grupos?: Rec} = {}): string {
  const ss = lista(dest.secretaria_ids), gs = lista(dest.grupo_ids);
  const ids = ss.length || gs.length ? [...ss.map(i => ['s', i]), ...gs.map(i => ['g', i])] : (dest.escopo && dest.escopo !== 'todos' && dest.escopo_id ? [[dest.escopo === 'grupo' ? 'g' : 's', dest.escopo_id]] : []);
  if (!ids.length) return 'todas as secretarias';
  const nm = ids.map(([k, i]) => nomeBonito((k === 's' ? nomes.secretarias : nomes.grupos)?.[i] || '')).filter(Boolean);
  if (!nm.length) return 'secretarias escolhidas';
  return nm.length <= 3 ? nm.join(', ') : `${nm.slice(0, 2).join(', ')} e mais ${nm.length - 2}`;
}

const TITULO: Record<Tipo, string> = {diario: 'RESUMO DO DIA', semanal: 'RESUMO DA SEMANA', mensal: 'RESUMO DO MÊS'};
const ANTERIOR: Record<Tipo, string> = {diario: 'ontem', semanal: 'a semana anterior', mensal: 'o mês anterior'};

/** Linha de título com a data/período por extenso. */
export function cabecalho(tipo: Tipo, inicio: string, fim: string): string {
  const f = local(fim);
  if (tipo === 'diario') return `${DIAS[f.dow]}, ${data(fim)}`;
  if (tipo === 'mensal') return `${MESES[f.m - 1]} de ${f.y}`;
  return `${data(inicio).slice(0, 5)} a ${data(fim)}`;
}

function conta(regs: Registro[]) {
  return {novos: regs.filter(r => r.novo).length, atualizados: regs.filter(r => r.atualizado).length, concluidos: regs.filter(r => r.concluido).length};
}
const area = (r: {s: string | null; sn?: string | null; m?: string | null}) => r.sn ? nomeBonito(r.sn) : (MODULOS[String(r.m || '')] || 'Outras áreas');
const nums = (c: {novos: number; atualizados: number; concluidos: number}) => [c.novos && `🆕 ${c.novos}`, c.atualizados && `✏️ ${c.atualizados}`, c.concluidos && `✅ ${c.concluidos}`].filter(Boolean).join(' · ');

function comparar(atual: number, antes: number, tipo: Tipo): string {
  if (!antes && !atual) return '';
  if (!antes) return `📈 Nenhum lançamento novo em ${ANTERIOR[tipo]}; agora foram ${atual}.`;
  const p = Math.round((atual - antes) / antes * 100);
  if (p === 0) return `➖ Mesmo número de lançamentos novos que ${ANTERIOR[tipo]} (${antes}).`;
  return p > 0 ? `📈 ${p}% a mais de lançamentos novos que ${ANTERIOR[tipo]} (${antes}).` : `📉 ${-p}% a menos de lançamentos novos que ${ANTERIOR[tipo]} (${antes}).`;
}

/** Monta o resumo de uma pessoa. pular = nada no alcance dela e o envio sem movimento está desligado. */
export function montarResumo(e: Entrada, enviarSemMovimento = true): {titulo: string; texto: string; vazio: boolean; pular: boolean} {
  const regs = e.registros.filter(r => noAlcance(e.dest, r.s, r.g));
  const atras = e.atrasados.filter(r => noAlcance(e.dest, r.s, r.g));
  const antes = e.anteriores.filter(r => noAlcance(e.dest, r.s, r.g)).reduce((a, r) => a + Number(r.n || 0), 0);
  const total = conta(regs);
  const vencidos = atras.reduce((a, r) => a + Number(r.n || 0), 0);
  const vazio = !regs.length;
  const quando = cabecalho(e.tipo, e.inicio, e.fim);
  const titulo = `🗞️ ${TITULO[e.tipo].charAt(0) + TITULO[e.tipo].slice(1).toLowerCase()} · ${quando}`;
  const L: string[] = [];
  if (e.teste) L.push('🧪 _Teste: é assim que o resumo chega._', '');
  L.push(`🗞️ *${TITULO[e.tipo]}*`, `📅 ${quando.charAt(0).toUpperCase() + quando.slice(1)}`);
  L.push(`🏛️ ${alcanceTexto(e.dest, e.nomes).replace(/^./, c => c.toUpperCase())}`);
  L.push('━━━━━━━━━━━━━━');

  if (vazio) {
    L.push('', `🌿 *${e.tipo === 'diario' ? 'Dia tranquilo' : e.tipo === 'semanal' ? 'Semana tranquila' : 'Mês tranquilo'}*`, 'Nenhum lançamento novo, alterado ou concluído neste período.');
  } else {
    L.push('', '📊 *EM NÚMEROS*');
    L.push(`🆕 Novos: *${total.novos}*`, `✏️ Atualizados: *${total.atualizados}*`, `✅ Concluídos: *${total.concluidos}*`);
    if (e.tipo !== 'diario' || antes) { const c = comparar(total.novos, antes, e.tipo); if (c) L.push(c); }
    if (e.tipo !== 'diario') {
      const porDia = new Map<string, number>();
      for (const r of regs) if (r.novo && r.em) { const k = data(r.em); porDia.set(k, (porDia.get(k) || 0) + 1); }
      const top = [...porDia].sort((a, b) => b[1] - a[1])[0];
      if (top && porDia.size > 1) { const [d1, m1, y1] = top[0].split('/').map(Number); L.push(`🔥 Dia de mais lançamentos: ${DIAS[new Date(Date.UTC(y1, m1 - 1, d1, 12)).getUTCDay()]}, ${top[0].slice(0, 5)} (${top[1]})`); }
    }

    // Por secretaria (ou área do sistema, quando o grupo não é de uma secretaria).
    const porArea = new Map<string, {novos: number; atualizados: number; concluidos: number; n: number}>();
    for (const r of regs) { const k = area(r); const v = porArea.get(k) || {novos: 0, atualizados: 0, concluidos: 0, n: 0}; v.novos += +r.novo; v.atualizados += +r.atualizado; v.concluidos += +r.concluido; v.n++; porArea.set(k, v); }
    if (porArea.size > 1) {
      L.push('', '🏛️ *POR SECRETARIA*');
      const ord = [...porArea].sort((a, b) => b[1].n - a[1].n);
      for (const [k, v] of ord.slice(0, 8)) L.push(`• ${k}: ${nums(v)}`);
      if (ord.length > 8) L.push(`_… e mais ${plural(ord.length - 8, 'área', 'áreas')}_`);
    }

    // Grupos com mais movimento.
    const porGrupo = new Map<string, number>();
    for (const r of regs) { const k = nomeBonito(r.gn || 'Sem grupo'); porGrupo.set(k, (porGrupo.get(k) || 0) + 1); }
    const grupos = [...porGrupo].sort((a, b) => b[1] - a[1]);
    if (grupos.length > 1) {
      L.push('', '📁 *ONDE TEVE MAIS MOVIMENTO*');
      grupos.slice(0, 5).forEach(([k, n], i) => L.push(`${['🥇', '🥈', '🥉', '4️⃣', '5️⃣'][i]} ${cut(k, 50)}: ${n}`));
    }

    // Lista dos lançamentos (o do dia mostra cada um; semana e mês só os concluídos mais recentes).
    const link = (r: Registro) => `[abrir](${e.site}#foco/${r.t}/${encodeURIComponent(r.id)})`;
    // Secretaria da Mulher e cadastros: o resumo automático conta, mas não mostra o nome (só no site ou se a pessoa pedir ao bot).
    const item = (r: Registro) => `• ${protegido(r) ? '🔒 Registro protegido' : cut(r.d || 'Sem nome', 70)} _(${cut(nomeBonito(r.gn || area(r)), 40)})_ ${link(r)}`;
    const novos = regs.filter(r => r.novo);
    if (e.tipo === 'diario' && novos.length) {
      L.push('', `🆕 *NOVOS HOJE*`);
      novos.slice(0, 8).forEach(r => L.push(item(r)));
      if (novos.length > 8) L.push(`_… e mais ${plural(novos.length - 8, 'lançamento', 'lançamentos')} no site_`);
    }
    const alt = regs.filter(r => r.atualizado && !r.concluido);
    if (e.tipo === 'diario' && alt.length) {
      L.push('', `✏️ *ATUALIZADOS HOJE*`);
      alt.slice(0, 5).forEach(r => L.push(item(r)));
      if (alt.length > 5) L.push(`_… e mais ${plural(alt.length - 5, 'lançamento', 'lançamentos')} no site_`);
    }
    const concl = regs.filter(r => r.concluido);
    if (concl.length && e.tipo === 'diario') {
      L.push('', '✅ *CONCLUÍDOS HOJE*');
      concl.slice(0, 6).forEach(r => L.push(item(r)));
      if (concl.length > 6) L.push(`_… e mais ${concl.length - 6}_`);
    } else if (concl.length) {
      // Na semana e no mês, onde mais se concluiu (uma lista de nomes repetidos não ajuda o gestor).
      const porG = new Map<string, number>();
      for (const r of concl) { const k = nomeBonito(r.gn || area(r)); porG.set(k, (porG.get(k) || 0) + 1); }
      const ord = [...porG].sort((a, b) => b[1] - a[1]);
      L.push('', `✅ *CONCLUÍDOS: ${concl.length}*`);
      ord.slice(0, 5).forEach(([k, n]) => L.push(`• ${cut(k, 50)}: ${n}`));
      if (ord.length > 5) L.push(`_… e mais ${plural(ord.length - 5, 'grupo', 'grupos')}_`);
    }

    // Quem mais lançou (pessoas; importações do sistema ficam de fora).
    const autores = new Map<string, number>();
    for (const r of regs) if (r.novo && r.autor && !SISTEMA.test(r.autor)) autores.set(nomeBonito(r.autor), (autores.get(nomeBonito(r.autor)) || 0) + 1);
    const aut = [...autores].sort((a, b) => b[1] - a[1]);
    if (aut.length) L.push('', `👥 *QUEM MAIS LANÇOU*`, aut.slice(0, 3).map(([k, n]) => `${cut(k, 30)} (${n})`).join(' · '));
  }

  if (vencidos) {
    L.push('', `⏰ *PRAZO VENCIDO AGORA: ${vencidos}*`);
    const porArea = new Map<string, number>();
    for (const r of atras) { const k = area({s: r.s, sn: e.nomes?.secretarias?.[r.s || ''] || null, m: null}); porArea.set(k, (porArea.get(k) || 0) + Number(r.n || 0)); }
    const ord = [...porArea].sort((a, b) => b[1] - a[1]);
    if (ord.length > 1) ord.slice(0, 4).forEach(([k, n]) => L.push(`• ${k}: ${n}`));
    L.push('_Vale a pena olhar esses primeiro._');
  }

  L.push('', `🔗 [Abrir o Gestão de Atividades](${e.site})`);
  L.push(`_Período: ${data(e.inicio)} ${hora(e.inicio)} até ${data(e.fim)} ${hora(e.fim)}_`);
  L.push('_Gestão de Atividades · Prefeitura de Sertânia_');
  return {titulo, texto: L.join('\n'), vazio, pular: vazio && !vencidos && !enviarSemMovimento};
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Texto → HTML do Telegram (negrito, itálico e links). */
export function paraTelegram(texto: string): string {
  return texto.split('\n').map(l => {
    const links: string[] = [];
    let s = l.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_m, t, u) => { links.push(`<a href="${esc(u).replace(/"/g, '&quot;')}">${esc(t)}</a>`); return `\u0000${links.length - 1}\u0000`; });
    s = esc(s).replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<b>$2</b>').replace(/(^|[\s(])_([^_\n]+)_/g, '$1<i>$2</i>');
    return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => links[+i]);
  }).join('\n');
}
/** Texto → texto simples (para o histórico e a prévia no painel). */
export const paraTexto = (texto: string) => texto.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1');

/** Corta no limite do Telegram sem quebrar linha nem tag. */
export function partes(html: string, max = 3900): string[] {
  const out: string[] = []; let cur = '';
  for (const l of html.split('\n')) { if ((cur + '\n' + l).length > max && cur) { out.push(cur); cur = l; } else cur = cur ? cur + '\n' + l : l; }
  if (cur) out.push(cur);
  return out;
}
