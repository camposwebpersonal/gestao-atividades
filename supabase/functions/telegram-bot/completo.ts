// 📊 Relatório completo de contas no Pepe do Telegram (Ricardo, 23/12/2026: todas as contas pagas e a pagar, organizadas
// por secretaria e por prédio, separadas por ano, com o ano atual por padrão; resumo completo no topo e depois o detalhe).
// A leitura do pedido e os dados vêm do MESMO arquivo do site (js/contas-completo.js); o PDF é o do site (site.ts).
import '../../../js/contas-completo.js';
import type {Periodo, Filtro} from './periodo.ts';
import {hojeRecife} from './periodo.ts';
import {comoFicha, extraOf, porLotes, todas, reais, SITE, type Grupo, type Linha, type Relatorio, type Rot} from './relatorio.ts';

type Rec = Record<string, any>;
// deno-lint-ignore no-explicit-any
export const CC = (globalThis as any).__contasCompleto as Rec;
const ROT: Rot = {itens: 'contas', um: 'conta', done: 'pagas', pend: 'a pagar', late: 'vencidas', secPend: 'A pagar', secDone: 'Pagas', grupo: 'Secretaria', nome: 'Prédio', criado: 'Mês',
  porGrupo: 'Por secretaria'};

/** "relatório completo das contas", "relatório geral das contas pagas e a pagar de 2025 da saúde em pdf". */
export function pedidoDeCompleto(txt: string, now = Date.now()): Filtro | null { const p = CC.lerPedido(txt, hojeRecife(now)); return p ? {completo: p} : null; }
// o Controle de contas junta os SEGUROS (parcelas) e as multas espelhadas: tudo que o financeiro paga
export const ehContasDoCompleto = (g: Grupo) => g.tipo === 'contas' && (CC.ehControle(g) || CC.ehSeguros(g));

const doSite = (r: Rec): Rec => { const e = extraOf(r), out: Rec = {...r, extra_fields: e}; for (const [k, v] of Object.entries(e)) if (out[k] === undefined || out[k] === null) out[k] = v; return out; };
/** 💬 "qual o valor do aluguel da casa da juventude?": a resposta em texto (a mesma conta do Pepe do site), ou null quando não é pergunta
 *  de valor ou o lugar não existe entre os que o login vê. */
export const ehPerguntaDeValor = (txt: string, now = Date.now()) => !!CC.lerPergunta(txt, hojeRecife(now));
export async function respostaDeValor(db: any, grupos: Grupo[], txt: string, now = Date.now()): Promise<Rec | null> {
  const q = CC.lerPergunta(txt, hojeRecife(now)), gs = grupos.filter(ehContasDoCompleto);
  if (!q || !gs.length) return null;
  return CC.responder({...await lerBase(db, gs), hoje: hojeRecife(now)}, q);
}
async function lerBase(db: any, grupos: Grupo[]): Promise<Rec> {
  const gids = grupos.map(g => g.id);
  const cats = await porLotes(gids, l => todas(() => db.from('items').select('id,atividade_id,description,extra_fields').in('atividade_id', l).order('id'), 5000));
  const locais = await porLotes(cats.map(c => c.id), l => todas(() => db.from('subitems').select('id,item_id,parent_type,description,observacao,extra_fields').in('item_id', l).order('id'), 10000));
  const cadIds = [...new Set(locais.map(l => extraOf(l).cadastro_id).filter(Boolean).map(String))];
  const cads = cadIds.length ? await porLotes(cadIds, l => todas(() => db.from('items').select('id,atividade_id,description,extra_fields').in('id', l), 5000)) : [];
  const contas = await porLotes(gids, l => todas(() => db.from('contas').select('id,atividade_id,valor,extra_fields').in('atividade_id', l).order('id'), 30000));
  // telefone, e-mail e documento pessoal não saem pelo Telegram (o relatório só usa nome, secretaria, conta contrato, relógio e lugar)
  // nomes dos grupos dos cadastros (secretaria dos veículos dos seguros: "VEÍCULOS DA EDUCAÇÃO" → EDUCAÇÃO)
  const gCad = [...new Set(cads.map(c => String(c.atividade_id || '')).filter(Boolean))];
  const gruposCad = gCad.length ? await porLotes(gCad, l => todas(() => db.from('atividades').select('id,name').in('id', l), 500)) : [];
  return {secs: grupos.map(g => ({id: g.id, name: g.name})), gruposCad, gids, items: [...cats, ...cads].map(comoFicha), subitems: locais.map(comoFicha), contas: contas.map(doSite)};
}

export async function montarCompleto(db: any, grupos: Grupo[], p: Periodo, f: Filtro, now = Date.now()): Promise<Relatorio> {
  const q = f.completo || {};
  const d = CC.dados({...await lerBase(db, grupos), hoje: hojeRecife(now), ano: q.ano, mes: q.mes, de: q.de, ate: q.ate, tipo: q.tipo, sit: q.sit, sec: q.sec, secBusca: q.secBusca});
  const s = CC.situacao(d), t = d.tot;
  // uma linha por conta em aberto (vencidas primeiro) e um resumo por secretaria: o texto do bot mostra os dois
  const linhas: Linha[] = d.pendentes.map((x: Rec, i: number) => ({id: 'p' + i, grupo: x.sec, nome: x.predio, criado: x.mes, situacao: x.sit === 'vencida' ? `Vencida há ${x.dias} dia(s)` : 'A pagar',
    tom: x.sit === 'vencida' ? 'late' : 'pending', concluido: false, prazo: CC.br(x.venc), responsavel: '', campos: [x.tipo, '', reais(x.valor), '']}));
  const grp = d.secs.filter((g: Rec) => g.qtd).sort((a: Rec, b: Rec) => b.total - a.total)
    .map((g: Rec) => ({id: g.nome, name: `${g.nome} · ${reais(g.total)}`, total: g.qtd, concluidos: g.qPago, aguardando: g.qApagar + g.qVenc, atrasados: g.qVenc}));
  const extras = t.qtd ? [`${reais(t.total)} no total`, `${reais(t.pago)} pagos`, ...(t.apagar ? [`${reais(t.apagar)} a pagar`] : []), ...(t.vencido ? [`${reais(t.vencido)} vencidos`] : [])] : [];
  const perRot = d.de || d.ate ? `${CC.br(d.de) || 'início'} a ${CC.br(d.ate) || CC.br(d.hoje)}` : '';
  return {tipo: 'contas', rot: ROT, titulo: `Completo de contas · ${perRot || d.ano}${d.sec ? ' · ' + d.sec : ''}`, secretaria: 'Controle de Contas',
    periodo: {...p, label: perRot ? `De ${perRot}` : `Ano ${d.ano}`, curto: perRot || d.ano}, grupos: grp, linhas, colunas: ['Tipo', '', 'Valor', ''], total: t.qtd, concluidos: t.qPago, aguardando: t.qApagar + t.qVenc, atrasados: t.qVenc, andamento: 0,
    antigosConcluidos: 0, cortados: 0, link: SITE, umGrupo: false, extras, semResponsavel: true, semPeriodo: true,
    resumo: `${s.titulo.replace(' ✨', '')}. ${s.frase}${d.secNaoAchada ? ` Não achei a secretaria “${d.secNaoAchada}”; mostrei todas.` : ''}`,
    filtros: d.filtros.filter((x: Rec) => x.rot !== 'Ano').map((x: Rec) => `${x.rot}: ${x.val}`).join(' · '), completo: d};
}
