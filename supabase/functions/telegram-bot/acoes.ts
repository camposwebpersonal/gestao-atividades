// 🌺 Agenda de ações e eventos com a Secretaria da Mulher de Pernambuco pelo PEPE (Ricardo, 23/12/2026; site: js/acoes-mulher.js).
// "próximos eventos da mulher", "ações e eventos da mulher em pdf", "agenda da mulher de dezembro", "eventos da mulher que já
// aconteceram". Campos, situação (hoje, próximo, sem data, já aconteceu), frase e bairros são os mesmos do site
// (js/acoes-mulher-dados.js). Aqui nada é buscado: index.ts entrega só os eventos do grupo que o login de quem pede vê.
import {norm, periodo, lerPeriodo, pedeAcoes, type Periodo} from './periodo.ts';
export {pedeAcoes};
import {ehGrupoAcoes, valEv, bairroEv, porBairroEv, parceirosEv, tituloEv, dataEv, horaBrEv, dataBrEv, situacaoEv, quandoEv, ordenarEv, resumoEv, fraseEv} from '../../../js/acoes-mulher-dados.js';
export {ehGrupoAcoes};

type Rec = Record<string, any>;
export type AbaAcoes = 'prox' | 'feitos' | 'tudo';
export type PedidoAcoes = {aba: AbaAcoes; per: string; pdf: boolean};
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ROT: Record<AbaAcoes, string> = {prox: 'próximos', feitos: 'já aconteceram', tudo: 'todos'};

/** Lê a situação, o período e o formato da frase. */
export function lerPedidoAcoes(txt: string, now = Date.now()): PedidoAcoes {
  const t = ' ' + norm(txt) + ' ';
  const p = lerPeriodo(txt, now);
  const aba: AbaAcoes = / (ja aconteceu|ja aconteceram|realizad[oa]s?|passad[oa]s|aconteceram|que houve|anteriores) /.test(t) ? 'feitos'
    : / (proxim[oa]s?|vao acontecer|futur[oa]s?|agendad[oa]s?|que vem) /.test(t) ? 'prox' : p ? 'tudo' : 'prox';
  return {aba, per: p?.code || 'tudo', pdf: / pdf | arquivo | documento | imprimir | impresso /.test(t)};
}
/** Eventos do grupo na situação e período pedidos, na ordem da agenda. */
export function eventosAcoes(itens: Rec[], pedido: PedidoAcoes, now = Date.now()) {
  const p: Periodo | null = periodo(pedido.per, now);
  return ordenarEv(itens.filter(e => {
    const s = situacaoEv(e, now).s, d = dataEv(e);
    if (pedido.aba === 'prox' && s === 'passado') return false;
    if (pedido.aba === 'feitos' && s !== 'passado') return false;
    return !p || p.code === 'tudo' || (!!d && (!p.from || d >= p.from) && (!p.to || d <= p.to));
  }), now);
}
/** Os filtros aplicados, com os nomes do site (vão no topo do PDF e da mensagem). */
export function filtrosAcoes(pedido: PedidoAcoes, now = Date.now()) {
  const p = periodo(pedido.per, now);
  return [`Situação: ${ROT[pedido.aba]}`, `Período: ${!p || p.code === 'tudo' ? 'todas as datas' : p.label}`];
}
const MAX_LINHAS = 12;
/** Mensagem de texto: a frase da situação e os eventos, separados por bairro. */
export function textoAcoes(regs: Rec[], pedido: PedidoAcoes, now = Date.now()) {
  const r = resumoEv(regs, now);
  const linha = (e: Rec) => {
    const s = situacaoEv(e, now).s, d = dataEv(e), h = horaBrEv(e), loc = String(valEv(e, 'Local') || '');
    const quando = d ? `${dataBrEv(d).slice(0, 5)}${h ? ' ' + h : ''}` : 'data a definir';
    const tag = s === 'passado' ? '✓' : s === 'hoje' ? '🌟 hoje' : s === 'proximo' ? '⏰ ' + quandoEv(e, now) : '';
    return `🌺 ${esc(quando)} · <b>${esc(tituloEv(e) || 'sem título')}</b>${tag ? ' · ' + esc(tag) : ''}${loc ? ` · 📍 ${esc(loc.slice(0, 60))}` : ''}${parceirosEv(e).length ? ` · 🤝 ${esc(parceirosEv(e).join(', ').slice(0, 60))}` : ''}`;
  };
  let n = 0;
  const blocos = porBairroEv(regs).map(b => {
    const ls = b.lista.slice(0, Math.max(0, MAX_LINHAS - n)); n += ls.length;
    return ls.length ? `🏘️ <b>${esc(b.sem ? 'Sem bairro informado' : b.bairro)}</b> (${b.lista.length})\n${ls.map(linha).join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
  const mais = regs.length > MAX_LINHAS ? `\n… e mais ${regs.length - MAX_LINHAS}. Toque em 📄 PDF para ver tudo.` : '';
  return `🌺 <b>Secretaria da Mulher de Pernambuco · Ações e eventos</b>\n🔎 ${esc(filtrosAcoes(pedido, now).join(' · '))}\n\n${esc(fraseEv(r, now))}${blocos ? '\n\n' + blocos : ''}${mais}`;
}
/** Código do botão: ae:<aba>:<t|p>:<período>. */
export const cbAcoes = (aba: AbaAcoes, pdf: boolean, per: string) => `ae:${aba}:${pdf ? 'p' : 't'}:${per}`.slice(0, 64);
export function lerCbAcoes(d: string): PedidoAcoes | null {
  const m = d.match(/^ae:(prox|feitos|tudo):([tp]):(.+)$/);
  if (!m) return null;
  return {aba: m[1] as AbaAcoes, pdf: m[2] === 'p', per: periodo(m[3]) ? m[3] : 'tudo'};
}
void bairroEv;
