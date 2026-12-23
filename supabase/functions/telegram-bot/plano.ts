// Plano anual pelo PEPE (bot do Telegram): entende o pedido escrito e monta o texto.
// Os dados chegam prontos e já filtrados pelo acesso do login de quem pede (index.ts): aqui nada é buscado.
import {norm} from './periodo.ts';
import {pedePlano} from './periodo.ts';
export {pedePlano};

type Rec = Record<string, any>;
export type StatusPlano = 'planejamento' | 'execucao' | 'executado';
export type FormatoPlano = 't' | 'p' | 'd' | 'o'; // texto · PDF · PDF com o texto completo · PDF original do plano

export const STATUS: Record<StatusPlano, {rotulo: string; plural: string; icone: string; cod: string}> = {
  planejamento: {rotulo: 'Em planejamento', plural: 'Em planejamento', icone: '🗓️', cod: 'pl'},
  execucao: {rotulo: 'Em execução', plural: 'Em execução', icone: '⚙️', cod: 'ex'},
  executado: {rotulo: 'Executado', plural: 'Executados', icone: '✅', cod: 'ok'},
};
export const statusDeCod = (c: string): StatusPlano | null => (Object.keys(STATUS) as StatusPlano[]).find(k => STATUS[k].cod === c) || null;
const statusDe = (s: unknown): StatusPlano => (s === 'execucao' || s === 'executado' ? s : 'planejamento');

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_N = MESES.map(m => norm(m));
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');


export type PedidoPlano = {status: StatusPlano | null; mes: number | null; atrasados: boolean; fmt: FormatoPlano; ano: number | null};

/** Lê situação, mês, ano e formato da frase. mesAtual: 1..12 (Recife). */
export function lerPedidoPlano(txt: string, mesAtual: number): PedidoPlano {
  const t = norm(txt);
  let status: StatusPlano | null = null;
  if (/\bem execucao\b|\bexecutando\b|\bem andamento\b|\bandamento\b|\bem curso\b/.test(t)) status = 'execucao';
  else if (/\bexecutad[oa]s?\b|\bconcluid[oa]s?\b|\brealizad[oa]s?\b|\bfeit[oa]s?\b|\bentregues?\b/.test(t)) status = 'executado';
  else if (/\bem planejamento\b|\bplanejad[oa]s?\b|\bnao (iniciad|comecad)|\bpendentes?\b|\ba fazer\b|\bfalta(m)? fazer\b/.test(t)) status = 'planejamento';
  let mes: number | null = null;
  const m = MESES_N.findIndex(n => new RegExp(`\\b${n}\\b`).test(t));
  if (m >= 0) mes = m + 1;
  else if (/\b(deste|desse|neste|este|esse|do) mes\b|\bmes atual\b/.test(t)) mes = mesAtual;
  else if (/\bproximo mes\b|\bmes que vem\b/.test(t)) mes = (mesAtual % 12) + 1;
  const atrasados = /\batrasad[oa]s?\b|\bem atraso\b/.test(t);
  const pdf = /\bpdf\b|\bdocumento\b|\barquivo\b/.test(t);
  let fmt: FormatoPlano = 't';
  if (pdf && /\b(original|integral|inteiro|oficial)\b/.test(t)) fmt = 'o';
  else if (pdf && /\bcompleto\b/.test(t) && !/\brelatorio\b/.test(t)) fmt = 'o';
  else if (pdf && /\b(completo|detalhad[oa]|com (o )?texto|descricao|descricoes)\b/.test(t)) fmt = 'd';
  else if (pdf) fmt = 'p';
  const ano = t.match(/\b(20\d\d)\b/);
  return {status, mes, atrasados, fmt, ano: ano ? Number(ano[1]) : null};
}

/** Qual plano a frase pede, pelo nome da secretaria ("plano da mulher") ou pelo ano. null: não deu para saber. */
export function acharPlano(txt: string, planos: Rec[], secNome: (id: string) => string, ano: number | null): Rec | null {
  let lista = ano ? planos.filter(p => Number(p.ano) === ano) : planos;
  if (!lista.length) lista = planos;
  const t = ` ${norm(txt)} `;
  const VAZIAS = new Set(['secretaria', 'municipal', 'de', 'da', 'do', 'das', 'dos', 'e']);
  const comNome = lista.filter(p => norm(secNome(p.secretaria_id)).split(' ').filter(w => w.length >= 4 && !VAZIAS.has(w)).some(w => t.includes(` ${w}`)));
  if (comNome.length === 1) return comNome[0];
  if (lista.length === 1) return lista[0];
  const anos = [...new Set(lista.map(p => p.ano))];
  return comNome.length > 1 && anos.length > 1 ? comNome.sort((a, b) => b.ano - a.ano)[0] : null;
}

/** Ano pedido sem plano cadastrado (Ricardo, 23/12/2026: ano sem plano aparece de forma clara, no site e no PEPE).
 *  null quando o ano tem plano (ou nenhum ano foi pedido). */
export function textoAnoSemPlano(ano: number | null, planos: Rec[], secNome: (id: string) => string): string | null {
  if (!ano || planos.some(p => Number(p.ano) === ano)) return null;
  const anos = [...new Set(planos.map(p => Number(p.ano)))].sort((a, b) => a - b);
  return `🎯 <b>Plano anual ${ano}</b>\nAinda não há plano de ${ano} cadastrado para as secretarias que o seu login vê no site.`
    + (anos.length ? `\nJá existe${planos.length > 1 ? 'm' : ''}: ${planos.map(p => `${p.ano} · ${secNome(String(p.secretaria_id))}`).slice(0, 8).join('; ')}. Toque abaixo para abrir.` : '');
}

export function resumo(itens: Rec[]) {
  const n = {planejamento: 0, execucao: 0, executado: 0} as Record<StatusPlano, number>;
  for (const it of itens) n[statusDe(it.status)]++;
  const total = itens.length;
  return {...n, total, pct: total ? Math.round((n.executado / total) * 1000) / 10 : 0};
}
export const barra = (pct: number) => { const c = Math.max(0, Math.min(10, Math.round(pct / 10))); return '▰'.repeat(c) + '▱'.repeat(10 - c); };

/** Itens atrasados: previstos para um mês que já passou e ainda não executados. */
export function atrasado(it: Rec, ano: number, hoje: {ano: number; mes: number}) {
  if (statusDe(it.status) === 'executado' || !it.mes) return false;
  return ano < hoje.ano || (ano === hoje.ano && Number(it.mes) < hoje.mes);
}

export function filtrarPlano(itens: Rec[], p: PedidoPlano, ano: number, hoje: {ano: number; mes: number}) {
  return itens.filter(it => (!p.status || statusDe(it.status) === p.status) && (!p.mes || Number(it.mes) === p.mes) && (!p.atrasados || atrasado(it, ano, hoje)));
}

export function rotuloFiltro(p: PedidoPlano) {
  return [p.status ? STATUS[p.status].plural : '', p.mes ? `previstos para ${MESES[p.mes - 1]}` : '', p.atrasados ? 'atrasados' : ''].filter(Boolean).join(' · ');
}

const linhaItem = (it: Rec) => {
  const s = STATUS[statusDe(it.status)];
  const quando = it.mes ? MESES[Number(it.mes) - 1] : String(it.periodo || '').trim();
  return `${s.icone} <b>${esc(it.codigo)}</b> ${esc(it.titulo)}${quando ? ` · <i>${esc(quando)}</i>` : ''}`;
};

/** Texto do plano: visão geral, ou a lista do filtro pedido. */
export function textoPlano(plano: Rec, sec: string, itens: Rec[], p: PedidoPlano, hoje: {ano: number; mes: number}, responsaveis: string[]) {
  const r = resumo(itens), filtro = rotuloFiltro(p);
  const out = [`🎯 <b>Plano anual ${esc(plano.ano)} · ${esc(sec)}</b>`];
  if (plano.lema) out.push(`<i>${esc(plano.lema)}</i>`);
  out.push('', `${barra(r.pct)} <b>${String(r.pct).replace('.', ',')}%</b> executado`,
    `✅ ${r.executado} executado(s) · ⚙️ ${r.execucao} em execução · 🗓️ ${r.planejamento} em planejamento`,
    `👤 Quem marca a situação: ${responsaveis.length ? esc(responsaveis.join(', ')) : 'ainda não escolhido'}`);
  const MAX = 30;
  if (filtro) {
    const lista = filtrarPlano(itens, p, Number(plano.ano), hoje);
    out.push('', `🔎 <b>${esc(filtro)}</b>: ${lista.length} item(ns)`);
    if (!lista.length) out.push('Nenhum item com esse filtro.');
    for (const it of lista.slice(0, MAX)) out.push(linhaItem(it));
    if (lista.length > MAX) out.push(`… e mais ${lista.length - MAX}. Toque em 📄 Relatório em PDF para ver todos.`);
    return out.join('\n');
  }
  // Visão geral: o que vem pela frente (mês atual se o plano é deste ano; senão, o primeiro mês com itens).
  const meses = [...new Set(itens.map(it => Number(it.mes)).filter(Boolean))].sort((a, b) => a - b);
  const mesFoco = Number(plano.ano) === hoje.ano ? hoje.mes : Number(plano.ano) > hoje.ano ? meses[0] : null;
  const doMes = mesFoco ? itens.filter(it => Number(it.mes) === mesFoco) : [];
  if (doMes.length) {
    out.push('', `📌 <b>Previstos para ${MESES[mesFoco! - 1]} de ${esc(plano.ano)}</b>`);
    for (const it of doMes.slice(0, 12)) out.push(linhaItem(it));
    if (doMes.length > 12) out.push(`… e mais ${doMes.length - 12}.`);
  }
  const atr = itens.filter(it => atrasado(it, Number(plano.ano), hoje));
  if (atr.length) out.push('', `⏰ ${atr.length} item(ns) com mês já passado e ainda não executado(s). Peça <i>plano atrasados</i> para ver.`);
  out.push('', 'Peça do seu jeito, por exemplo: <i>plano executados</i>, <i>plano de março</i> ou <i>plano em pdf</i>.');
  return out.join('\n');
}
