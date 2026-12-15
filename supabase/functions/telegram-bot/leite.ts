// Recebimento de Leite no Pepe do Telegram (Ricardo, 15/12/2026: "o Pepe tem que saber de tudo do site").
// O cálculo (litros, valor a pagar, produtores) e a leitura do pedido vêm do MESMO arquivo do site
// (js/leite-dados.js), e o PDF é o da própria tela do leite (js/controle-leite.js, via site-pdf.js).
import '../../../js/leite-dados.js';
import {hojeRecife, type Periodo, type Filtro} from './periodo.ts';
import type {Grupo, Linha, Relatorio, Rot} from './relatorio.ts';

type Rec = Record<string, any>;
// deno-lint-ignore no-explicit-any
export const LD = (globalThis as any).__leiteDados as Rec;
const ROT_LEITE: Rot = {itens: 'produtores', um: 'produtor', done: 'entregaram', pend: 'sem entrega', late: 'sem entrega', secPend: 'Sem entrega', secDone: 'Entregaram',
  grupo: 'Período', nome: 'Produtor', criado: 'Litros', porGrupo: 'Por período'};

/** "leite da quinzena", "quanto leite recebemos esta semana", "PDF do leite de novembro". */
export function pedidoDeLeite(txt: string, now = Date.now()): Filtro | null {
  const p = LD.lerPedido(txt, hojeRecife(now));
  return p ? {leite: p} : null;
}
/** Grupo de recebimento de leite pelo nome (a marca controle_leite é conferida ao montar). */
export const ehLeite = (g: Grupo) => { const n = LD.norm(g.name); return n.includes('LEITE') && !n.includes('DISTRIBUI'); };

export async function montarLeite(db: any, grupos: Grupo[], p: Periodo, f: Filtro): Promise<Relatorio | null> {
  const g = grupos[0];
  const {data: sec, error} = await db.from('atividades').select('id,name,extra_fields').eq('id', g.id).maybeSingle();
  if (error || !sec || !LD.isLeiteGroup(sec)) return null;
  const prodId = LD.ef(sec).produtores_grupo;
  const {data: items, error: e2} = await db.from('items').select('id,atividade_id,description,order_num,start_date,observacao,extra_fields').in('atividade_id', [sec.id, prodId].filter(Boolean)).limit(5000);
  if (e2) throw new Error('Não consegui ler o recebimento de leite agora.');
  const {kind, anchor} = f.leite as Rec, per = LD.period(kind, anchor), s = LD.summarize(sec, items || [], per);
  const rows = (s.rows as Rec[]).filter(x => x.litros > 0).sort((a, b) => b.litros - a.litros);
  const linhas: Linha[] = rows.map(x => ({id: String(x.p.id), grupo: per.short, nome: `${x.p.n ? x.p.n + ' · ' : ''}${x.p.nome}`, criado: `${LD.L(x.litros)} L`, situacao: LD.money(x.valor),
    tom: 'done', concluido: true, prazo: '', responsavel: '', campos: [`${LD.L(x.litros)} L`, LD.money(x.valor)]}));
  const semEntrega = Math.max(0, s.ativos - s.entregaram);
  return {tipo: 'itens', rot: ROT_LEITE, titulo: `Leite recebido · ${per.short}`, secretaria: sec.name, periodo: {...p, label: per.label, curto: per.short},
    grupos: [{id: per.short, name: per.label, total: linhas.length, concluidos: linhas.length, aguardando: 0, atrasados: 0}], linhas, colunas: ['Litros', 'A pagar'],
    total: linhas.length, concluidos: linhas.length, aguardando: 0, atrasados: 0, andamento: 0, antigosConcluidos: 0, cortados: 0,
    link: 'https://camposwebpersonal.github.io/gestao-atividades/', umGrupo: true, extras: semEntrega ? [`${semEntrega} produtor${semEntrega === 1 ? '' : 'es'} ativo${semEntrega === 1 ? '' : 's'} sem entrega no período.`] : [],
    resumo: LD.frase(per, s), filtros: `Período: ${per.label}`, semResponsavel: true, semPeriodo: true,
    leite: {gid: sec.id, kind, anchor, S: {secs: [{...sec, ...LD.ef(sec)}], items: items || [], subitems: []}}};
}
