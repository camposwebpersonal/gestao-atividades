// 📍 Cuidado por bairro da Secretaria da Mulher pelo PEPE (Ricardo, 23/12/2026; site: js/mulher-bairros.js).
// "atendimentos da mulher por bairro", "mulheres do bairro Centro", "lançamentos da secmulher em Henrique Dias este ano",
// "mapa do cuidado em pdf". A leitura da frase, os lugares, o bairro de cada lançamento e as contas são os mesmos do site
// (js/mulher-bairros-dados.js). Aqui nada é buscado: index.ts entrega só os lançamentos dos grupos que o login vê.
import {norm, periodo, lerPeriodo} from './periodo.ts';
import {LUGARES, TIPOS_LUGAR, lerPedidoBairros, lancamentosMulher, filtrarB, agruparB, fraseB, normB} from '../../../js/mulher-bairros-dados.js';

type Rec = Record<string, any>;
export type PedidoBairros = {bairro: string; per: string; pdf: boolean; completar?: boolean};
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** É pedido do cuidado por bairro? (a mesma regra do Pepe do site) */
export const pedeBairrosMulher = (txt: string) => !!lerPedidoBairros(txt);
/** Lê o bairro, o período e o formato da frase. */
export function lerPedidoBairrosTg(txt: string, now = Date.now()): PedidoBairros {
  const q = lerPedidoBairros(txt) || {bairro: '', pdf: false, completar: false};
  const p = lerPeriodo(txt, now);
  return {bairro: q.bairro, per: p?.code || 'tudo', pdf: q.pdf, completar: q.completar};
}
/** Os lançamentos da Secretaria da Mulher que o login vê, no período e no bairro pedidos. */
export function lancamentosDoPedido(dados: {grupos: Rec[]; items: Rec[]; subitems: Rec[]}, secId: string, pedido: PedidoBairros, now = Date.now()) {
  const p = periodo(pedido.per, now);
  const todos = filtrarB(lancamentosMulher(dados, secId), p && p.code !== 'tudo' ? {from: p.from || '', to: p.to || ''} : {});
  return {todos, lista: pedido.bairro ? filtrarB(todos, {bairro: pedido.bairro}) : todos};
}
/** Os filtros aplicados, com os nomes da tela do site (vão no topo do PDF e da mensagem). */
export function filtrosBairros(pedido: PedidoBairros, now = Date.now()) {
  const p = periodo(pedido.per, now);
  return [`Período: ${!p || p.code === 'tudo' ? 'todas as datas' : p.label}`, 'Região: todas', 'Tipo de lançamento: todos', pedido.bairro ? `Bairro: ${pedido.bairro}` : ''].filter(Boolean);
}
const MAX = 12;
/** Mensagem de texto: a frase da situação e o ranking dos lugares (ou a lista do bairro pedido). */
export function textoBairros(lista: Rec[], pedido: PedidoBairros, now = Date.now()) {
  const r = agruparB(lista);
  const corpo = pedido.bairro
    ? [...lista].sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, MAX).map(l => `${l.ico} ${esc(String(l.data).split('-').reverse().slice(0, 2).join('/'))} · <b>${esc(l.titulo)}</b> · ${esc(l.cat)}`).join('\n')
    : r.bairros.slice(0, MAX).map((b, i) => `${i + 1}. ${TIPOS_LUGAR[b.tipo as keyof typeof TIPOS_LUGAR].ico} <b>${esc(b.nome)}</b>: ${b.total}${b.mulheres ? ` · ${b.mulheres} mulher${b.mulheres === 1 ? '' : 'es'}` : ''}`).join('\n');
  const mais = (pedido.bairro ? lista.length : r.bairros.length) > MAX ? `\n… e mais. Toque em 📄 PDF para ver tudo.` : '';
  return `📍 <b>Secretaria da Mulher · cuidado por bairro</b>\n🔎 ${esc(filtrosBairros(pedido, now).join(' · '))}\n\n${esc(fraseB(r))}${corpo ? '\n\n' + corpo : ''}${mais}`;
}
/** Código do botão: mb:<t|p>:<período>:<índice do lugar em LUGARES ou *>. */
export function cbBairros(bairro: string, pdf: boolean, per: string) {
  const i = bairro ? LUGARES.findIndex(l => normB(l.nome) === normB(bairro)) : -1;
  return `mb:${pdf ? 'p' : 't'}:${per}:${i >= 0 ? i : '*'}`.slice(0, 64);
}
export function lerCbBairros(d: string): PedidoBairros | null {
  const m = d.match(/^mb:([tp]):([^:]+):(\*|\d+)$/);
  if (!m) return null;
  return {pdf: m[1] === 'p', per: periodo(m[2]) ? m[2] : 'tudo', bairro: m[3] === '*' ? '' : LUGARES[Number(m[3])]?.nome || ''};
}
