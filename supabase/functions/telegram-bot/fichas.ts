// Fichas dos locais no Pepe do Telegram (Ricardo, 17/12/2026: cada prédio numa tabelinha, com Celpe, Compesa e todo o cadastro).
// A leitura do pedido, os dados e o PDF vêm do MESMO arquivo do site (js/fichas-locais.js).
import '../../../js/pepe-palavras.js';
import '../../../js/fichas-locais.js';
import type {Periodo, Filtro} from './periodo.ts';
import {comoFicha, extraOf, isSensivel, type Grupo, type Linha, type Relatorio, type Rot} from './relatorio.ts';

type Rec = Record<string, any>;
// deno-lint-ignore no-explicit-any
export const FL = (globalThis as any).__fichasLocais as Rec;
// deno-lint-ignore no-explicit-any
export const interpretar = (globalThis as any).__pepePalavras.interpretar as (t: string) => string;
const ROT: Rot = {itens: 'locais', um: 'local', done: 'com número', pend: 'sem número', late: 'sem número', secPend: 'Sem número da Celpe nem da água', secDone: 'Com número da Celpe ou da água',
  grupo: 'Secretaria', nome: 'Local', criado: 'Números', porGrupo: 'Por secretaria'};

/** "PDF das fichas dos locais", "relógios da Celpe", "qual o relógio do mercado público". */
export function pedidoDeFichas(txt: string): Filtro | null { const p = FL.lerPedido(txt); return p ? {fichas: p} : null; }
export const ehContasDePredios = (g: Grupo) => g.tipo === 'contas' && FL.ehControle(g);

const lotes = async (db: any, tabela: string, campo: string, ids: string[]) => {
  const out: Rec[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const {data, error} = await db.from(tabela).select(tabela === 'items' ? 'id,atividade_id,description,observacao,extra_fields' : 'id,item_id,parent_type,description,observacao,extra_fields').in(campo, ids.slice(i, i + 150)).limit(5000);
    if (error) throw new Error('Não consegui ler o cadastro dos locais agora.');
    out.push(...(data || []));
  }
  return out;
};
async function lerBase(db: any, grupos: Grupo[]): Promise<Rec> {
  const cats = await lotes(db, 'items', 'atividade_id', grupos.map(g => g.id));
  const locais = await lotes(db, 'subitems', 'item_id', cats.map(i => i.id));
  const idCad = (l: Rec) => comoFicha(l).extra_fields.cadastro_id;
  const cads = [...await lotes(db, 'items', 'id', [...new Set(locais.map(idCad).filter(Boolean).map(String))]),
    ...await lotes(db, 'items', 'extra_fields->>contas_local_id', locais.filter(l => !idCad(l)).map(l => l.id))]; // prédio com mais de um cadastro
  // telefone, e-mail e documentos pessoais não saem pelo Telegram (mesma regra dos outros relatórios do bot)
  const o: Rec = {secs: grupos.map(g => ({id: g.id, name: g.name})), gids: grupos.map(g => g.id), items: [...cats, ...cads].map(comoFicha), subitems: locais.map(comoFicha)};
  // locais com telefone, e-mail ou documento guardado: a resposta avisa que essa parte fica no site
  const temPessoal = (r: Rec) => Object.entries(extraOf(r)).some(([k, v]) => isSensivel(k) && String(v ?? '').trim());
  const cadPessoal = new Set(cads.filter(temPessoal).map(c => c.id)), porLocal = new Set(cads.filter(temPessoal).map(c => extraOf(c).contas_local_id));
  o.protegidos = new Set(locais.filter(l => temPessoal(l) || cadPessoal.has(idCad(l)) || porLocal.has(l.id)).map(l => l.id));
  return o;
}
/** "todas as informações cadastradas do mercado público": só quando existe um local com esse nome entre os que a pessoa vê. */
export async function fichaPeloNome(db: any, grupos: Grupo[], txt: string): Promise<Filtro | null> {
  const gs = grupos.filter(ehContasDePredios);
  if (!gs.length || !FL.lerNome(txt)) return null;
  const p = FL.acharPeloNome(txt, await lerBase(db, gs));
  return p ? {fichas: p} : null;
}
/** As contas lançadas nesses locais (uma linha por tipo), com a mesma conta do Pepe do site. */
export async function contasDosLocais(db: any, ids: string[]): Promise<Rec | null> {
  if (!ids.length) return null;
  const {data, error} = await db.from('contas').select('valor,extra_fields').in('extra_fields->>subitem_id', ids).limit(5000);
  return error ? null : FL.resumoContas(data || [], ids);
}
export async function montarFichas(db: any, grupos: Grupo[], p: Periodo, f: Filtro): Promise<Relatorio> {
  const o: Rec = {...await lerBase(db, grupos), ...f.fichas};
  let d = FL.dados(o), aviso = '';
  if (d.semBusca) { aviso = ` Não achei “${o.termos.join(' ')}” nos locais; mostrei todos.`; o.termos = []; d = FL.dados(o); }
  const linhas: Linha[] = d.lista.map((x: Rec) => {
    const nums = x.campos.filter((c: Rec) => c.serv).map((c: Rec) => `${c.rot}: ${c.valor}`), tem = x.celpe || x.agua;
    return {id: x.id, grupo: x.sec, nome: x.nome, criado: '', situacao: x.sec, tom: tem ? 'done' : 'pending', concluido: tem, prazo: '', responsavel: '', campos: nums,
      detalhes: d.lista.length <= 6 ? [...FL.linhas(x).map((c: Rec) => `${c.rot}: ${c.valor}`), ...(o.protegidos.has(x.id) ? ['Telefone, e-mail ou documento pessoal: só no site'] : [])] : undefined};
  });
  const grp = new Map<string, Relatorio['grupos'][number]>();
  for (const l of linhas) { const g = grp.get(l.grupo) || {id: l.grupo, name: l.grupo, total: 0, concluidos: 0, aguardando: 0, atrasados: 0}; g.total++; if (l.concluido) g.concluidos++; else g.aguardando++; grp.set(l.grupo, g); }
  const com = linhas.filter(l => l.concluido).length;
  return {tipo: 'contas', rot: ROT, titulo: 'Fichas dos locais', secretaria: 'Controle de Contas', periodo: {...p, label: 'Situação atual', curto: 'hoje'}, grupos: [...grp.values()].sort((a, b) => b.total - a.total), linhas,
    colunas: ['Celpe', 'Água'], total: linhas.length, concluidos: com, aguardando: linhas.length - com, atrasados: 0, andamento: 0, antigosConcluidos: 0, cortados: 0, link: 'https://camposwebpersonal.github.io/gestao-atividades/',
    umGrupo: true, extras: [], resumo: FL.frase(d) + aviso, filtros: d.filtro, semResponsavel: true, semPeriodo: true, fichas: d};
}
