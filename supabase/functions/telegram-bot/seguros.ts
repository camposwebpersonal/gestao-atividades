// Seguros no Pepe do Telegram (Ricardo, 15/12/2026: "PDF de todos os seguros vencidos").
// A leitura do pedido, a vigência de cada veículo e o PDF vêm do MESMO arquivo do site (js/seguros-pdf.js):
// o que o Pepe responde aqui é igual ao que ele responde no site.
import '../../../js/seguros-pdf.js';
import {hojeRecife, type Periodo, type Filtro} from './periodo.ts';
import type {Grupo, Linha, Relatorio, Rot} from './relatorio.ts';

type Rec = Record<string, any>;
// deno-lint-ignore no-explicit-any
export const SV = (globalThis as any).__segurosVig as Rec;
const ROT_SEG: Rot = {itens: 'veículos', um: 'veículo', done: 'em dia', pend: 'a vencer', late: 'com seguro vencido', secPend: 'Vencidos e a vencer', secDone: 'Em dia',
  grupo: 'Apólice', nome: 'Veículo', criado: 'Vigência', porGrupo: 'Por apólice'};
const SEG_CONTA = / (contas?|faturas?|boletos?|pag[oa]s?|a pagar|quitad[oa]s?|valor|valores|gastos?|custos?) /;
export const ehSeguro = (g: Grupo) => SV.norm(g.name).includes('seguro');
/** "PDF dos seguros vencidos", "apólices a vencer", "seguro da frota": é a vigência, e não as contas (faturas) dos seguros. */
/** "contratos vencidos", "licitações a vencer", "vigência dos contratos": a vigência dos contratos da Licitação. */
export function pedidoDeContratos(txt: string): Filtro | null {
  const n = ' ' + SV.norm(txt) + ' ';
  if (!/ (contratos?|licitac(ao|oes)|atas? de registro) /.test(n)) return null;
  const sit = SV.lerSituacao(txt);
  if (!sit && !/ (vigencias?|relatorios?|pdf|lista|quais|quantos) /.test(n)) return null;
  return {vig: sit || 'todos', dias: SV.lerDias(txt), termos: SV.termos(txt), contratos: true};
}
/** "multas vencidas", "multas a vencer", "prazos das multas", "multas da saúde": o prazo das multas em aberto (as pagas seguem pelo espaço). */
export function pedidoDeMultas(txt: string): Filtro | null {
  const n = ' ' + SV.norm(txt) + ' ';
  if (!/ (multas?|infrac(ao|oes)|autuac(ao|oes)) /.test(n) || / (pag[oa]s?|quitad[oa]s?|canceladas?) /.test(n)) return null;
  const sit = SV.lerSituacao(txt);
  if (!sit && !/ (prazos?|vencimentos?|em aberto|abertas?|pendentes?|a pagar|relatorios?|pdf|lista|quais|quantas) /.test(n) && !/^ *multas? /.test(n)) return null;
  return {vig: sit || 'todos', dias: SV.lerDias(txt), termos: SV.termos(txt), multas: true};
}
export const ehMultas = (g: Grupo) => /multa/.test(SV.norm(g.name));
export function pedidoDeVigencia(txt: string): Filtro | null {
  const n = ' ' + SV.norm(txt) + ' ';
  if (!/ (seguros?|apolices?|segurad[oa]s?) /.test(n) || SEG_CONTA.test(n)) return null;
  return {vig: SV.lerSituacao(txt) || 'todos', dias: SV.lerDias(txt), termos: SV.termos(txt)};
}
const lotes = async (db: any, tabela: string, campo: string, ids: string[], cols: string) => {
  const out: Rec[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const {data, error} = await db.from(tabela).select(cols).in(campo, ids.slice(i, i + 150)).limit(5000);
    if (error) throw new Error('Não consegui ler os seguros agora.');
    out.push(...(data || []));
  }
  return out;
};
/** Lê as apólices e os veículos e devolve o que o site também usaria (dados) e o relatório do bot. */
export async function montarSeguros(db: any, grupos: Grupo[], p: Periodo, now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const items = await lotes(db, 'items', 'atividade_id', grupos.map(g => g.id), 'id,atividade_id,description,concluded,extra_fields');
  const subitems = await lotes(db, 'subitems', 'item_id', items.map(i => i.id), 'id,item_id,parent_id,parent_type,description,extra_fields');
  const tipo = f.multas ? 'multas' : f.contratos ? 'contratos' : 'seguros', T = SV.TIPOS[tipo];
  const o: Rec = {tipo, secs: grupos.map(g => ({id: g.id, name: g.name})), items, subitems, hoje: hojeRecife(now), sit: f.vig === 'todos' ? '' : f.vig || '', dias: f.dias || 30, termos: f.termos || []};
  let d = SV.dados(o), aviso = '';
  if (d.semBusca) { aviso = `Não achei “${o.termos.join(' ')}” ${tipo === 'multas' ? 'na placa, no veículo, na infração, no auto nem na secretaria das multas' : tipo === 'contratos' ? 'no objeto, no número, no fornecedor nem na secretaria dos contratos' : 'no nome das apólices, nas placas, nos veículos nem nas seguradoras'}. Mostrei todos.`; o.termos = []; d = SV.dados(o); }
  const tom = {venc: 'late', avencer: 'pending', emdia: 'done'} as const;
  const linhas: Linha[] = d.lista.map((x: Rec) => ({id: x.id, grupo: x.apolice.nome, nome: x.nome, criado: x.vig, situacao: x.situacao, tom: tom[x.sit as keyof typeof tom], concluido: x.sit === 'emdia',
    prazo: String(x.fim || '').split('-').reverse().join('/'), responsavel: '', campos: [x.placa || '—', x.vig], link: undefined}));
  const grp = new Map<string, Relatorio['grupos'][number]>();
  for (const l of linhas) { const g = grp.get(l.grupo) || {id: l.grupo, name: l.grupo, total: 0, concluidos: 0, aguardando: 0, atrasados: 0}; g.total++; if (l.concluido) g.concluidos++; else g.aguardando++; if (l.tom === 'late') g.atrasados++; grp.set(l.grupo, g); }
  const B = tipo === 'multas' ? 'Multas' : tipo === 'contratos' ? 'Contratos' : 'Seguros', fem = tipo === 'multas';
  const titulo = d.sit === 'venc' ? `${B} ${fem ? 'vencidas' : 'vencidos'}` : d.sit === 'avencer' ? `${B} a vencer` : d.sit === 'emdia' ? `${B} ${fem ? 'no prazo' : 'em dia'}` : tipo === 'multas' ? 'Multas em aberto · prazos' : tipo === 'contratos' ? 'Contratos · vigência' : 'Seguros · vigência das apólices';
  const rot: Rot = tipo === 'multas' ? {...ROT_SEG, itens: 'multas', um: 'multa', done: 'no prazo', late: 'vencidas', secPend: 'Vencidas e a vencer', secDone: 'No prazo', grupo: 'Secretaria', nome: 'Multa', criado: 'Vencimento', porGrupo: 'Por secretaria'}
    : tipo === 'contratos' ? {...ROT_SEG, itens: 'contratos', um: 'contrato', late: 'vencidos', grupo: 'Secretaria', nome: 'Contrato', porGrupo: 'Por secretaria'} : ROT_SEG;
  return {tipo: 'contas', rot, titulo, secretaria: (tipo === 'seguros' ? 'Controle de Contas · ' : '') + grupos.map(g => g.name).join(', '), periodo: {...p, label: 'Situação atual', curto: 'hoje'},
    grupos: [...grp.values()], linhas, colunas: [T.ref, T.col || 'Vigência'], total: linhas.length, concluidos: linhas.filter(l => l.concluido).length, aguardando: linhas.filter(l => !l.concluido).length,
    atrasados: linhas.filter(l => l.tom === 'late').length, andamento: 0, antigosConcluidos: 0, cortados: 0, link: 'https://camposwebpersonal.github.io/gestao-atividades/', umGrupo: grupos.length === 1,
    extras: [], resumo: SV.frase(d) + (aviso ? ' ' + aviso : ''), filtros: d.filtro, semResponsavel: true, semPeriodo: true, seg: d};
}
