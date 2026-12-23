// 🚐 Diário de bordo do veículo da Secretaria da Mulher pelo PEPE (Ricardo, 23/12/2026; site: js/veiculo-mulher.js).
// "visitas domiciliares do veículo da mulher", "viagens da secmulher de dezembro", "cedências do carro da mulher em pdf",
// "km rodados do veículo da mulher este mês". Os tipos, os campos e as contas de km são os mesmos do site
// (js/veiculo-mulher-dados.js). Aqui nada é buscado: index.ts entrega só as saídas do grupo que o login de quem pede vê.
import {norm, periodo, lerPeriodo, pedeVeiculo, type Periodo} from './periodo.ts';
export {pedeVeiculo};
import {TIPOS_VM, ORDEM_VM, efVm, tipoVm, kmRodados, fmtKm, dataVm, dataBrVm, tituloVm, resumoVm, fraseVm, valVm, listaVm} from '../../../js/veiculo-mulher-dados.js';

type Rec = Record<string, any>;
export type TipoVm = 'visita' | 'viagem' | 'cedencia';
export type PedidoVeiculo = {tipo: TipoVm | null; per: string; pdf: boolean};
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Lê o tipo, o período e o formato da frase. */
export function lerPedidoVeiculo(txt: string, now = Date.now()): PedidoVeiculo {
  const t = ' ' + norm(txt) + ' ';
  const tipo: TipoVm | null = / visitas? /.test(t) ? 'visita' : / viage(m|ns) /.test(t) ? 'viagem' : / cedencias? | cedid[oa] | emprest/.test(t) ? 'cedencia' : null;
  const p = lerPeriodo(txt, now);
  return {tipo, per: p?.code || 'tudo', pdf: / pdf | arquivo | documento | imprimir | impresso /.test(t)};
}
/** O grupo é o do veículo da Secretaria da Mulher? (a marca do site ou o nome do grupo de origem) */
export function ehGrupoVeiculo(g: Rec) {
  const e = efVm(g);
  return Number(e.veiculo_mulher) === 1 || e.veiculo_mulher === true || norm(g?.name) === 'veiculo secmulher';
}
/** Saídas do grupo (subitens debaixo das seções), no tipo e período pedidos, da mais nova para a mais antiga. */
export function saidasVeiculo(itens: Rec[], subs: Rec[], pedido: PedidoVeiculo, now = Date.now()) {
  const sec = new Map(itens.map(i => [String(i.id), String(i.description || '')]));
  const p: Periodo | null = periodo(pedido.per, now);
  return subs.filter(s => sec.has(String(s.item_id)))
    .map(s => ({...s, _tipo: tipoVm(s, sec.get(String(s.item_id)))}))
    .filter(s => s._tipo && (!pedido.tipo || s._tipo === pedido.tipo))
    .filter(s => { const d = dataVm(s, s._tipo); return !p || ((!p.from || d >= p.from) && (!p.to || d <= p.to)); })
    .sort((a, b) => dataVm(b, b._tipo).localeCompare(dataVm(a, a._tipo)) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
}
/** Os filtros aplicados, com os nomes do site (vão no topo do PDF e da mensagem). */
export function filtrosVeiculo(pedido: PedidoVeiculo, now = Date.now()) {
  const p = periodo(pedido.per, now);
  return [`Tipo: ${pedido.tipo ? TIPOS_VM[pedido.tipo].nome : 'todos'}`, `Período: ${!p || p.code === 'tudo' ? 'todas as datas' : p.label}`];
}
const MAX_LINHAS = 12;
/** Mensagem de texto: a frase da situação e as últimas saídas. */
export function textoVeiculo(regs: Rec[], pedido: PedidoVeiculo, now = Date.now()) {
  const r = resumoVm(regs);
  const linha = (s: Rec) => {
    const T = TIPOS_VM[s._tipo as TipoVm], km = kmRodados(s);
    const extra = s._tipo === 'visita' ? listaVm(valVm(s, 'Quem fez a visita')).join(', ') : s._tipo === 'viagem' ? valVm(s, 'Finalidade da viagem') : valVm(s, 'Local de destino');
    return `${T.ico} ${esc(dataBrVm(dataVm(s, s._tipo)).slice(0, 5))} · <b>${esc(tituloVm(s, s._tipo) || 'sem nome')}</b>${km != null ? ` · ${esc(fmtKm(km))} km` : ' · sem km final'}${extra ? ` · ${esc(String(extra).slice(0, 60))}` : ''}${valVm(s, 'Nome do motorista') ? ` · 🧑‍✈️ ${esc(valVm(s, 'Nome do motorista'))}` : ''}`;
  };
  const corpo = regs.slice(0, MAX_LINHAS).map(linha).join('\n');
  const mais = regs.length > MAX_LINHAS ? `\n… e mais ${regs.length - MAX_LINHAS}. Toque em 📄 PDF para ver tudo.` : '';
  return `🚐 <b>Veículo da Secretaria da Mulher · diário de bordo</b>\n🔎 ${esc(filtrosVeiculo(pedido, now).join(' · '))}\n\n${esc(fraseVm(r))}${corpo ? '\n\n' + corpo : ''}${mais}`;
}
/** Código do botão: vm:<tipo|*>:<t|p>:<período>. */
export const cbVeiculo = (tipo: TipoVm | null, pdf: boolean, per: string) => `vm:${tipo || '*'}:${pdf ? 'p' : 't'}:${per}`.slice(0, 64);
export function lerCbVeiculo(d: string): PedidoVeiculo | null {
  const m = d.match(/^vm:([a-z*]+):([tp]):(.+)$/);
  if (!m) return null;
  const tipo = (ORDEM_VM as string[]).includes(m[1]) ? m[1] as TipoVm : null;
  return {tipo, pdf: m[2] === 'p', per: periodo(m[3]) ? m[3] : 'tudo'};
}
