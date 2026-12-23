// 🚐 Diário de bordo do veículo da Secretaria da Mulher pelo PEPE (Ricardo, 23/12/2026; site: js/veiculo-mulher.js).
// "visitas domiciliares do veículo da mulher", "viagens da secmulher de dezembro", "cedências do carro da mulher em pdf",
// "km rodados do veículo da mulher este mês". Os tipos, os campos e as contas de km são os mesmos do site
// (js/veiculo-mulher-dados.js). Aqui nada é buscado: index.ts entrega só as saídas do grupo que o login de quem pede vê.
import {norm, periodo, lerPeriodo, pedeVeiculo, type Periodo} from './periodo.ts';
export {pedeVeiculo};
import {TIPOS_VM, ORDEM_VM, ESTADOS_VISITA, ALERTA_VISITA_DIAS, agendaVisitasVm, roteiroVisitasVm, fraseRoteiroVm, dataRoteiroVm, ROTEIRO_MAX, efVm, tipoVm, kmRodados, fmtKm, dataVm, dataBrVm, tituloVm, resumoVm, fraseVm, valVm, listaVm} from '../../../js/veiculo-mulher-dados.js';

type Rec = Record<string, any>;
export type TipoVm = 'visita' | 'viagem' | 'cedencia';
export type PedidoVeiculo = {tipo: TipoVm | null; per: string; pdf: boolean; agenda?: boolean; roteiro?: boolean};
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Lê o tipo, o período e o formato da frase. */
export function lerPedidoVeiculo(txt: string, now = Date.now()): PedidoVeiculo {
  const t = ' ' + norm(txt) + ' ';
  const tipo: TipoVm | null = / visitas? /.test(t) ? 'visita' : / viage(m|ns) /.test(t) ? 'viagem' : / cedencias? | cedid[oa] | emprest/.test(t) ? 'cedencia' : null;
  const p = lerPeriodo(txt, now);
  if (/ roteiros? (de |das |da )?visitas? | visitas? (da|desta|dessa|nesta|na) semana /.test(t)) return {tipo: 'visita', per: 'tudo', pdf: true, roteiro: true};
  const agenda = / (visitas? (vencid[ao]s?|atrasad[ao]s?|marcad[ao]s?)|proxim[ao]s? visitas?|agenda (de|das) visitas|quantos dias falta) /.test(t);
  if (agenda) return {tipo: 'visita', per: 'tudo', pdf: false, agenda: true};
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
export const cbAgendaVeiculo = 'vm:ag';
export const cbRoteiroVeiculo = 'vm:rt';
export const cbVeiculo = (tipo: TipoVm | null, pdf: boolean, per: string) => `vm:${tipo || '*'}:${pdf ? 'p' : 't'}:${per}`.slice(0, 64);
export function lerCbVeiculo(d: string): PedidoVeiculo | null {
  if (d === cbAgendaVeiculo) return {tipo: 'visita', per: 'tudo', pdf: false, agenda: true};
  if (d === cbRoteiroVeiculo) return {tipo: 'visita', per: 'tudo', pdf: true, roteiro: true};
  const m = d.match(/^vm:([a-z*]+):([tp]):(.+)$/);
  if (!m) return null;
  const tipo = (ORDEM_VM as string[]).includes(m[1]) ? m[1] as TipoVm : null;
  return {tipo, pdf: m[2] === 'p', per: periodo(m[3]) ? m[3] : 'tudo'};
}
/** "quais mulheres têm visita vencida", "próximas visitas": uma linha por mulher, vencidas primeiro (só quem segue acolhida). */
export function textoAgendaVisitas(visitas: Rec[], hoje: string, encerradas: Set<string> = new Set()) {
  const ag = agendaVisitasVm(visitas, hoje).filter((a: Rec) => a.estado !== 'sem-data' && !(a.mulherId && encerradas.has(String(a.mulherId))));
  const n = (e: string) => ag.filter((a: Rec) => a.estado === e).length;
  const topo = `🏠 <b>Próximas visitas domiciliares · Secretaria da Mulher</b>\n⚠️ ${n('vencida')} vencida(s) · ⏳ ${n('alerta')} em até ${ALERTA_VISITA_DIAS} dias · ✅ ${n('em-dia')} em dia`;
  if (!ag.length) return `${topo}\n\nNenhuma visita marcada. Ao registrar uma visita no diário de bordo do veículo, marque a data da próxima.`;
  const linha = (a: Rec) => `${(ESTADOS_VISITA as Rec)[a.estado].ico} <b>${esc(a.nome || 'sem nome')}</b> · ${esc(a.texto)}`;
  return `${topo}\n\n${ag.slice(0, 15).map(linha).join('\n')}${ag.length > 15 ? `\n… e mais ${ag.length - 15}.` : ''}`;
}

/** 🗺️ Roteiro da semana (Ricardo, 23/12/2026): as visitas do veículo + as fichas das mulheres (só quem segue acompanhada). */
export function roteiroVeiculo(visitas: Rec[], fichas: Rec[], hoje: string) {
  return roteiroVisitasVm(visitas.filter(v => v._tipo === 'visita'), fichas, hoje);
}
export const filtrosRoteiro = (rt: Rec) => [`Semana: ${dataBrVm(rt.semana.de)} a ${dataBrVm(rt.semana.ate)}`, 'Mulheres em acompanhamento (fichas não encerradas)', `Até ${ROTEIRO_MAX} por zona · urbana e rural (distritos e sítios)`];
/** Texto curto do roteiro (legenda do PDF ou resposta sem PDF): nomes por zona, sem endereço nem processo. */
export function textoRoteiro(rt: Rec, curto = false) {
  const zona = (nome: string, l: Rec[]) => l.length ? `\n\n<b>${nome} (${l.length})</b>\n${l.map((x: Rec, i: number) => `${i + 1}. ${esc(x.nome || 'sem nome')} · ${esc(x.bairro || 'sem bairro')} · ${esc(dataRoteiroVm(x))}`).join('\n')}` : `\n\n<b>${nome}</b>: ninguém nesta semana.`;
  const topo = `🗺️ <b>Roteiro de visitas da semana · Secretaria da Mulher</b>\n📅 ${esc(dataBrVm(rt.semana.de))} a ${esc(dataBrVm(rt.semana.ate))}\n${esc(fraseRoteiroVm(rt))}`;
  return curto ? topo : topo + zona('🏙️ Zona urbana', rt.urbana) + zona('🌵 Zona rural', rt.rural);
}
