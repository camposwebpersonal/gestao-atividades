// Monta os relatórios do bot do Telegram a partir do banco (service_role).
// Quem pede só vê o que pode ver:
//  • Telegram ligado ao login do site (/vincular): o mesmo acesso da pessoa no site (pms_bot_grupos).
//  • Sem login ligado: os espaços de Demandas do alcance do cadastro de avisos (mesma regra de noAlcance).
// Dados protegidos nunca saem: cadastros, contatos e documentos pessoais. A Secretaria da Mulher só sai para login ligado com acesso a ela.
import {isSystemKey, isBlankValue} from '../../../js/record-fields.js';
import {montarSeguros, pedidoDeVigencia, pedidoDeContratos, pedidoDeMultas, ehMultas} from './seguros.ts';
import {pedidoDeLeite, ehLeite, montarLeite} from './leite.ts';
import {pedidoDeFichas, ehContasDePredios, montarFichas} from './fichas.ts';
import {pedidoDeCompleto, ehContasDoCompleto, montarCompleto} from './completo.ts';
import {limitesUtc, norm, hojeRecife, br, noPeriodo, filtrosLabel, lerFiltros, lerPeriodo, lerFormato, acharAlvo, palavrasChave, lerCondicoes, CAMPOS_POCOS, valorPoco, type Periodo, type Filtro, type Situacao, type Formato, type CampoFiltro, type Condicao} from './periodo.ts';

type Rec = Record<string, any>;
export const SITE = 'https://camposwebpersonal.github.io/gestao-atividades/';

export type Tipo = 'itens' | 'contas' | 'extintores' | 'estoque';
export type Grupo = {id: string; name: string; secId: string; secName: string; modulo: string; tipo: Tipo; mulher?: boolean};
export type Linha = {id: string; grupo: string; nome: string; criado: string; situacao: string; tom: 'done' | 'late' | 'pending' | 'doing'; concluido: boolean; prazo: string; responsavel: string; campos: string[]; detalhes?: string[]; subs?: SubLinha[]; link?: string};
/** Subitem como linha da tabela: título na coluna do lançamento (recuado pelo nível), situação/data e responsável nas colunas deles. */
export type SubLinha = {nivel: number; nome: string; situacao: string; tom: Linha['tom']; concluido: boolean; prazo: string; responsavel: string};
export type Rot = {itens: string; um: string; done: string; pend: string; late: string; secPend: string; secDone: string; grupo: string; nome: string; criado: string; porGrupo: string};
export type Relatorio = {
  tipo: Tipo; rot: Rot; titulo: string; secretaria: string; periodo: Periodo; grupos: {id: string; name: string; total: number; concluidos: number; aguardando: number; atrasados: number}[];
  linhas: Linha[]; colunas: string[]; total: number; concluidos: number; aguardando: number; atrasados: number; andamento: number;
  antigosConcluidos: number; cortados: number; link: string; umGrupo: boolean;
  extras: string[]; resumo: string; filtros: string; semResponsavel: boolean; semPeriodo: boolean;
  /** Linhas do banco, na ordem do relatório, para o PDF igual ao do site (site.ts). Só no de contas. */
  bruto?: Rec[];
  /** Seguros: os dados da vigência (js/seguros-pdf.js), para o PDF igual ao do site. */
  seg?: Rec;
  /** Recebimento de Leite: o grupo, o período e os dados para o PDF da própria tela do leite (leite.ts). */
  leite?: Rec;
  /** Fichas dos locais: os dados prontos para o PDF igual ao do site (js/fichas-locais.js, fichas.ts). */
  fichas?: Rec;
  /** Relatório completo de contas: os dados prontos para o PDF igual ao do site (js/contas-completo.js, completo.ts). */
  completo?: Rec;
};

export const ROT_ITENS: Rot = {itens: 'lançamentos', um: 'lançamento', done: 'concluídos', pend: 'aguardando', late: 'atrasados', secPend: 'Aguardando', secDone: 'Concluídos', grupo: 'Espaço', nome: 'Lançamento', criado: 'Aberto em', porGrupo: 'Por espaço'};
const ROT_CONTAS: Rot = {itens: 'contas', um: 'conta', done: 'pagas', pend: 'a pagar', late: 'vencidas', secPend: 'A pagar', secDone: 'Pagas', grupo: 'Local', nome: 'Local', criado: 'Mês', porGrupo: 'Por local'};
const ROT_EXT: Rot = {itens: 'extintores', um: 'extintor', done: 'em dia', pend: 'precisam de cuidado', late: 'vencidos ou para recarga', secPend: 'Precisam de cuidado', secDone: 'Em dia', grupo: 'Aba', nome: 'Local', criado: 'Código', porGrupo: 'Por aba'};
const ROT_EST: Rot = {itens: 'movimentações', um: 'movimentação', done: 'registradas', pend: 'pendentes', late: 'atrasadas', secPend: 'Pendentes', secDone: 'Movimentações', grupo: 'Controle', nome: 'Produto', criado: 'Data', porGrupo: 'Por controle'};
const ROT_REQ: Rot = {itens: 'requisições', um: 'requisição', done: 'atendidas', pend: 'abertas', late: 'atrasadas', secPend: 'Abertas', secDone: 'Atendidas', grupo: 'Controle', nome: 'Requisição', criado: 'Data', porGrupo: 'Por controle'};

/** Áreas do site que não são de uma secretaria (módulos), com nome e ícone para os botões. */
export const MODULOS: Record<string, {label: string; icone: string}> = {
  atendimentos: {label: 'Atendimentos', icone: '📞'}, frota: {label: 'Frota e Veículos', icone: '🚗'}, contas: {label: 'Controle de Contas', icone: '💰'},
  projetos: {label: 'Projetos', icone: '📐'}, rh: {label: 'Recursos Humanos', icone: '👥'}, eventos: {label: 'Eventos', icone: '🎉'},
  distribuicao: {label: 'Distribuição', icone: '🍼'}, estoque: {label: 'Estoque', icone: '📦'}, obras: {label: 'Obras', icone: '🏗️'},
  atividades: {label: 'Atividades', icone: '📋'}, alugueis: {label: 'Aluguéis', icone: '🏠'}, agenda_prefeita: {label: 'Agenda', icone: '📅'},
  extintores: {label: 'Extintores', icone: '🧯'},
};
export const EXTINTORES_ID = '@extintores';

export const extraOf = (r: Rec | null): Rec => { try { const v = r?.extra_fields; const p = typeof v === 'string' ? JSON.parse(v) : v; const q = typeof p === 'string' ? JSON.parse(p) : p; return q && typeof q === 'object' && !Array.isArray(q) ? q : {}; } catch { return {}; } };
const cut = (s: unknown, n = 140) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const day = (v: unknown) => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const dayRecife = (v: unknown) => { if (!v) return ''; const t = new Date(String(v)); return isNaN(t.getTime()) ? '' : t.toLocaleDateString('pt-BR', {timeZone: 'America/Recife'}); };
const STATUS: Rec = {pendente: 'Pendente', solicitado: 'Solicitado', recebido: 'Recebido', analisando: 'Analisando', aprovado: 'Aprovado', ressalva: 'Ressalva', reprovado: 'Reprovado', andamento: 'Em andamento', concluido: 'Concluído', cancelado: 'Cancelado'};
/** Números de telefone escritos junto do nome do responsável não saem. */
export const semFone = (s: unknown) => String(s ?? '').replace(/\+?\(?\d[\d\s().-]{6,}\d/g, ' ').replace(/\s{2,}/g, ' ').replace(/[\s/–-]+$/, '').trim();
export const reais = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

/** Campo que o site mostra ao usuário: nada de marcações internas (verbas_list, show_conclusion_date, ids…),
 *  mesma lista do site (js/record-fields.js). Vale para colunas, filtros e buscas do bot. */
const SITE_MOSTRA_A_PARTE = new Set(['solicitante', 'urgencia', 'prioritario']); // o site mostra esses fora dos campos personalizados
export const campoInterno = (k: string) => (isSystemKey(k) && !SITE_MOSTRA_A_PARTE.has(String(k).toLowerCase())) || /^_|(^|_)id$/i.test(String(k)) || /^(show|item_show|import|pipa|geo)_/i.test(String(k));
const vazioOuInterno = (v: unknown) => isBlankValue(v) || /^\s*(\[\s*\]|\{\s*\}|null|undefined)\s*$/.test(String(v));
// Dados pessoais de contato e documentos não saem nos relatórios (só o necessário para acompanhar).
// Exceção (Ricardo, 13/12/2026, "sim para tudo"): na Secretaria da Mulher, quem tem acesso a ela no site recebe tudo
// (CPF, contato, documentos) quando pede. Senha e dados bancários nunca saem.
const SEMPRE_FORA = /senha|pix|conta bancaria|agencia/;
const PESSOAL = /contato|telefone|fone|celular|whats|cpf|\brg\b|identidade|nis\b|cartao sus|cns\b|e ?mail|nascimento|renda|documentos? drive|endereco residencial/;
export const isSensivel = (nome: string, liberado = false) => { const k = norm(nome); return SEMPRE_FORA.test(k) || (!liberado && PESSOAL.test(k)); };
/** Registro do cadastro sem telefone, e-mail nem documento pessoal (fichas dos locais). */
// aqui os números de relógio e de conta (10 dígitos corridos) ficam; só sai o que tem cara de telefone
const FONE = /\(\d{2}\)\s*9?[\s.]?\d{4}[-\s.]?\d{4}|\b\d{2}[\s.]?9[\s.]?\d{4}[-\s.]?\d{4}\b|\b9[\s.]?\d{4}[-.\s]\d{4}\b|\b\d{4}-\d{4}\b/g;
export const comoFicha = (r: Rec): Rec => ({...r, observacao: r.observacao ? String(r.observacao).replace(FONE, '(telefone: veja no site)') : r.observacao, extra_fields: Object.fromEntries(Object.entries(extraOf(r)).filter(([k]) => !isSensivel(k)))});
/** Espaço da Secretaria da Mulher (pelo nome da secretaria, do módulo, do espaço ou pela marca do formulário). */
export function daMulher(g: Rec, secName: string, modulo: string) {
  const ef = extraOf(g);
  return norm(secName).includes('mulher') || norm(modulo).includes('mulher') || norm(g.name).includes('mulher') || !!ef.mulher_cadastro || !!ef.mulher_levantamento;
}
/** Todos esses espaços são da Secretaria da Mulher (só chegam aqui para quem tem acesso a ela no site). */
export const tudoDaMulher = (gs: Grupo[]) => gs.length > 0 && gs.every(g => g.mulher);

/** Espaços que não saem pelo Telegram: cadastros sempre; a Secretaria da Mulher só sem login ligado.
 *  Desde 13/12/2026 (Ricardo): com login ligado, a Secretaria da Mulher sai inteira para quem tem acesso a ela no site
 *  (pms_bot_grupos aplica a mesma permissão do site), com CPF, contato e documentos (isSensivel liberado só para ela). */
export function bloqueado(g: Rec, secName: string, modulo: string, comLogin = false) {
  if (String(g.id).startsWith('cad-') || modulo === 'cadastros') return true;
  const ef = extraOf(g);
  if (ef.modulo === 'cadastros') return true;
  if (comLogin) return false;
  // nome do espaço também conta: "VEÍCULO DA MULHER" fica na Frota, sem secretaria ligada, e é da Secretaria da Mulher.
  return daMulher(g, secName, modulo);
}
const tipoDo = (modulo: string): Tipo => (modulo === 'contas' ? 'contas' : modulo === 'estoque' ? 'estoque' : 'itens');

const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
/** Mesma regra de public.pms_aviso_no_alcance / noAlcance: secretarias e espaços escolhidos decidem quando existem. */
export function noAlcance(r: Rec, sec?: string | null, grupo?: string | null) {
  const ss = lista(r.secretaria_ids), gs = lista(r.grupo_ids);
  if (ss.length || gs.length) return (!!sec && ss.includes(sec)) || (!!grupo && gs.includes(grupo));
  return r.escopo === 'todos' || (!!r.escopo_id && (r.escopo_id === sec || r.escopo_id === grupo));
}

/** Tudo o que essa pessoa pode pedir pelo bot. */
export async function acesso(db: any, dest: Rec): Promise<Grupo[]> {
  const [{data: gs, error: e1}, {data: ss}] = await Promise.all([
    db.from('atividades').select('id,name,demanda_secretaria_id,extra_fields').limit(5000),
    db.from('secretarias').select('id,name').limit(500),
  ]);
  if (e1) throw new Error('Não consegui ler os espaços agora.');
  const sec = new Map<string, string>((ss || []).map((s: Rec) => [s.id, String(s.name || '').trim()]));
  const out: Grupo[] = [];
  const add = (g: Rec, modulo: string) => {
    const secName = g.demanda_secretaria_id ? sec.get(g.demanda_secretaria_id) || '' : '';
    if (bloqueado(g, secName, modulo, !!dest.user_id)) return;
    const porSec = modulo === 'atendimentos' && g.demanda_secretaria_id && secName;
    out.push({id: g.id, name: String(g.name || 'Sem nome').trim(), modulo, tipo: tipoDo(modulo),
      secId: porSec ? g.demanda_secretaria_id : 'mod:' + modulo, secName: porSec ? secName : (MODULOS[modulo]?.label || modulo),
      ...(daMulher(g, secName, modulo) ? {mulher: true} : {})});
  };
  if (dest.user_id) {
    const {data: meus, error} = await db.rpc('pms_bot_grupos', {p_user: dest.user_id});
    if (error) throw new Error('Não consegui conferir o seu acesso no site agora.');
    const mod = new Map<string, string>((meus || []).map((m: Rec) => [m.id, String(m.modulo || 'atividades')]));
    for (const g of gs || []) if (mod.has(g.id)) add(g, mod.get(g.id)!);
    const {data: ext} = await db.rpc('pms_bot_module_allows', {p_user: dest.user_id, p_module: 'extintores'});
    if (ext === true) out.push({id: EXTINTORES_ID, name: 'Extintores', secId: 'mod:extintores', secName: 'Extintores', modulo: 'extintores', tipo: 'extintores'});
  } else {
    for (const g of gs || []) if (g.demanda_secretaria_id && sec.has(g.demanda_secretaria_id) && noAlcance(dest, g.demanda_secretaria_id, g.id)) add(g, 'atendimentos');
  }
  return out;
}
/** Nome antigo (fase 1): continua valendo. */
export const gruposPermitidos = acesso;

/** Lê todas as linhas de uma consulta, de 1.000 em 1.000 (o banco entrega no máximo 1.000 por vez). */
export async function todas(mk: () => any, max = 6000): Promise<Rec[]> {
  const out: Rec[] = [];
  for (let i = 0; i < max; i += 1000) {
    const {data, error} = await mk().range(i, Math.min(i + 999, max - 1));
    if (error) throw new Error('Não consegui ler os dados agora.');
    out.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return out;
}
export const porLotes = async (ids: string[], fn: (lote: string[]) => Promise<Rec[]>) => { const out: Rec[] = []; for (let i = 0; i < ids.length; i += 150) out.push(...await fn(ids.slice(i, i + 150))); return out; };

export const ehModulo = (secId?: string) => String(secId || '').startsWith('mod:');
// Palavras que ajudam a achar uma área de módulo pelo pedido escrito ("contas de luz", "extintores vencidos").
export const APELIDOS: Record<string, string> = {contas: 'contas conta agua luz energia seguro seguros faturas', extintores: 'extintor extintores', frota: 'frota veiculos veiculo carros carro',
  estoque: 'estoque requisicoes requisicao', distribuicao: 'distribuicao leite', rh: 'rh pessoal servidores', eventos: 'eventos evento', projetos: 'projetos projeto', obras: 'obras obra'};
export type Sel = {sec?: string; grp?: string; per?: string; fmt?: Formato; f?: Filtro};
/** Os espaços que a seleção atual cobre. */
export function escolhidos(todos: Grupo[], sel: Sel): Grupo[] {
  if (sel.sec === '*') return todos.filter(g => g.tipo === 'itens' && !ehModulo(g.secId));
  if (sel.grp && sel.grp !== '*') return todos.filter(g => g.id === sel.grp);
  return todos.filter(g => g.secId === sel.sec);
}
const RE_CONTAS = / (contas?|faturas?|boletos?|seguros?|apolices?) /;
const RE_MODULOS: [string, RegExp][] = [['frota', / (frota|multas?|abastecimentos?) /], ['extintores', / extintor(es)? /], ['estoque', / (estoque|requisic[a-z]*) /]];
// Palavras que fazem parte do pedido de contas, e não do lugar.
const DA_CONTA = /^(contas?|faturas?|boletos?|carros?|veiculos?|frota|agua|luz|energia|telefone|internet|seguros?|apolices?|vigencias?|aluguel|gas|controle|pagar|pagas?|pagos?|vencid[oa]s?|abert[oa]s?|pendentes?|atrasad[oa]s?|relatorio|pdf|texto)$/;
/** O lugar escrito num pedido de contas ("de Henrique Dias", "da escola") vira a palavra procurada. */
export function localDoPedido(resto: string) {
  const ws = resto.split(' ').filter(Boolean), chave = new Set(palavrasChave(resto).filter(w => !DA_CONTA.test(w)));
  const idx = ws.map((w, i) => (chave.has(w) ? i : -1)).filter(i => i >= 0);
  if (!idx.length) return '';
  let fim = idx[idx.length - 1];
  if (ws[fim + 1] === 'dias' && !/^\d/.test(ws[fim] || '')) fim++; // "Henrique Dias"
  return ws.slice(idx[0], fim + 1).join(' ').slice(0, 60);
}
export type Entendido =
  | {acao: 'nao_achei'}
  | {acao: 'sem_acesso'; modulo: string}
  | {acao: 'continuar'; per?: string; f?: Filtro; fmt: Formato | null}
  | {acao: 'qual'; grupos: Grupo[]; per?: string; f?: Filtro; fmt: Formato | null}
  | {acao: 'pronto'; sel: Sel; fmt: Formato | null};
const pedidoDe = (txt: string) => String(txt || '').slice(0, 300);
/** Entende um pedido escrito ("saneamento novembro só pendentes pdf") só com o que a pessoa pode ver. Sem banco: testável. */
export function entender(txt: string, grupos: Grupo[], temUltima = false, now = Date.now()): Entendido {
  const {f, resto} = lerFiltros(txt);
  const per0 = lerPeriodo(txt, now), fmt0 = lerFormato(txt);
  // "contas de água de Henrique Dias a pagar": vai direto para o Controle de Contas (e não para espaços de demandas com "água").
  // "Seguro" sozinho só vai para as contas quando o pedido não aponta outro espaço ("veículos da educação sem seguro" é o
  // campo SEGURO dos veículos, não o Controle de Contas).
  const nTxt = ' ' + norm(txt) + ' ';
  const seguroDeOutro = !/ (contas?|faturas?|boletos?) /.test(nTxt) && / seguros? /.test(nTxt)
    && acharAlvo(resto, grupos.filter(g => g.tipo !== 'contas').map(g => ({id: g.id, name: g.name, secId: g.secId})), []).grupos.length === 1;
  // "contratos vencidos", "licitações a vencer": a vigência dos contratos (grupo Licitação), 15/12/2026.
  const ctr = pedidoDeContratos(txt), gLic = ctr ? grupos.filter(g => g.tipo !== 'contratos' && g.tipo !== 'contas' && /licita/.test(norm(g.name))) : [];
  // "multas vencidas", "multas a vencer da saúde": o prazo das multas em aberto (Controle de Multas), 15/12/2026.
  const lte = pedidoDeLeite(txt, now), gLei = lte ? grupos.filter(ehLeite) : [];
  if (lte && gLei.length) { const nomeado = gLei.filter(g => norm(txt).includes(norm(g.name))); const g = (nomeado.length ? nomeado : gLei)[0];
    return {acao: 'pronto', sel: {sec: g.secId, grp: g.id, per: 'tudo', f: lte}, fmt: fmt0}; }
  // "relatório completo das contas", "relatório geral das contas pagas e a pagar de 2025" (23/12/2026): o PDF importa mais,
  // então vai o resumo escrito e o PDF juntos, a não ser que a pessoa peça só um dos dois.
  const cmp = pedidoDeCompleto(txt, now), gCmp = cmp ? grupos.filter(ehContasDoCompleto) : [];
  if (cmp && gCmp.length) return {acao: 'pronto', sel: {sec: gCmp[0].secId, grp: gCmp.length === 1 ? gCmp[0].id : '*', per: 'tudo', f: cmp}, fmt: fmt0 || 'a'};
  // "PDF das fichas dos locais", "relógios da Celpe", "qual o relógio do mercado público" (17/12/2026).
  const fic = pedidoDeFichas(txt), gFic = fic ? grupos.filter(ehContasDePredios) : [];
  if (fic && gFic.length) return {acao: 'pronto', sel: {sec: gFic[0].secId, grp: gFic.length === 1 ? gFic[0].id : '*', per: 'tudo', f: fic}, fmt: fmt0};
  const mlt = pedidoDeMultas(txt), gMul = mlt ? grupos.filter(ehMultas) : [];
  if (mlt && gMul.length) return {acao: 'pronto', sel: {sec: gMul[0].secId, grp: gMul[0].id, per: 'tudo', f: mlt}, fmt: fmt0};
  if (ctr && gLic.length) return {acao: 'pronto', sel: {sec: gLic[0].secId, grp: gLic[0].id, per: 'tudo', f: ctr}, fmt: fmt0};
  if (RE_CONTAS.test(nTxt) && !seguroDeOutro) {
    const contas = grupos.filter(g => g.tipo === 'contas');
    if (!contas.length) return {acao: 'sem_acesso', modulo: 'contas'};
    const ff: Filtro = {...f};
    if (!ff.busca) { const l = localDoPedido(resto); if (l) ff.busca = l; }
    const seguro = /\b(seguros?|apolices?)\b/.test(norm(txt)), ehSeg = (g: Grupo) => norm(g.name).includes('seguro');
    let alvoC = seguro ? contas.filter(ehSeg) : ff.tipo ? contas.filter(g => !ehSeg(g)) : contas;
    if (!alvoC.length) alvoC = contas;
    if (alvoC.every(ehSeg)) delete ff.tipo; // seguros não têm tipo gravado
    // "PDF dos seguros vencidos", "apólices a vencer": a vigência de cada veículo, e não as faturas (Ricardo, 15/12/2026).
    const vig = seguro && alvoC.every(ehSeg) ? pedidoDeVigencia(txt) : null;
    if (vig) return {acao: 'pronto', sel: {sec: contas[0].secId, grp: alvoC.length === 1 ? alvoC[0].id : '*', per: 'tudo', f: vig}, fmt: fmt0};
    const um = alvoC.length === 1 ? alvoC[0] : null;
    // "a pagar" / "vencidas" sem período: todas as que estão em aberto, de qualquer mês.
    // um lugar dito ("contas pagas e a pagar de Henrique Dias"): todas as contas dele, de qualquer mês.
    const perC = per0?.code || (ff.sit === 'pend' || ff.sit === 'late' || ff.busca ? 'tudo' : undefined);
    return {acao: 'pronto', sel: {sec: contas[0].secId, grp: um ? um.id : '*', per: perC, f: Object.keys(ff).length ? ff : undefined}, fmt: fmt0};
  }
  // "visão geral", "todas as secretarias", "geral de tudo": todas as demandas que a pessoa vê.
  if (/\b(visao geral|panorama|todas as (secretarias|demandas|areas)|tudo de todas|geral de tudo|relatorio geral|todas secretarias)\b/.test(norm(txt)) && grupos.some(g => g.tipo === 'itens' && !ehModulo(g.secId)))
    return {acao: 'pronto', sel: {sec: '*', grp: '*', per: per0?.code, f: Object.keys(f).length ? f : undefined}, fmt: fmt0};
  const areas = [...new Map(grupos.map(g => [g.secId, {id: g.secId, name: ehModulo(g.secId) ? `${g.secName} ${APELIDOS[g.secId.slice(4)] || ''}` : g.secName}])).values()];
  const alvo = acharAlvo(resto, grupos.map(g => ({id: g.id, name: g.name, secId: g.secId})), areas);
  const per = lerPeriodo(txt, now), fmt = lerFormato(txt);
  const temF = Object.keys(f).length > 0; let ff: Filtro | undefined = temF ? f : undefined;
  if (!alvo.grupos.length && !alvo.secretaria) {
    // "e o mês passado?" / "só os atrasados": sem área nova no pedido, vale a última escolha. Área desconhecida não reaproveita nada.
    if ((per || temF) && temUltima && !palavrasChave(resto).length) return {acao: 'continuar', per: per?.code, f: ff ? {...ff, pedido: pedidoDe(txt)} : ff, fmt};
    // Pediu uma área que existe no site, mas que esta pessoa ainda não vê pelo bot (frota, extintores, estoque).
    const n = ' ' + norm(txt) + ' ';
    for (const [mod, re] of RE_MODULOS) if (re.test(n) && !grupos.some(g => g.secId === 'mod:' + mod)) return {acao: 'sem_acesso', modulo: mod};
    return {acao: 'nao_achei'};
  }
  if (alvo.grupos.length > 1) {
    const gs = alvo.grupos.map(a => grupos.find(g => g.id === a.id)!).filter(Boolean);
    if (ff && ff.tipo && !gs.some(x => x.tipo === 'contas')) { delete ff.tipo; if (!Object.keys(ff).length) ff = undefined; }
    return {acao: 'qual', grupos: gs, per: per?.code, f: ff, fmt};
  }
  const g = alvo.grupos[0];
  // Filtros que só valem num tipo de espaço ("água" só filtra contas; "requisições" só estoque).
  const tipos = new Set((g ? [g] : grupos.filter(x => x.secId === alvo.secretaria!.id)).map(x => x.tipo));
  if (ff && ff.tipo && !tipos.has('contas')) delete ff.tipo;
  if (ff && ff.req && !tipos.has('estoque')) delete ff.req;
  if (ff && !Object.keys(ff).length) ff = undefined;
  // Um espaço só: a frase vai junto para as condições pelos campos dele ("perfurados e não pagos") — lidas ao montar.
  if (g && (grupos.find(x => x.id === g.id)?.tipo || 'itens') === 'itens') ff = {...(ff || {}), pedido: pedidoDe(txt)};
  const sel: Sel = g ? {sec: g.secId || undefined, grp: g.id, per: per?.code, f: ff} : {sec: alvo.secretaria!.id, grp: '*', per: per?.code, f: ff};
  // Extintores: sempre a situação atual.
  if (escolhidos(grupos, sel).some(x => x.id === EXTINTORES_ID)) { sel.grp = EXTINTORES_ID; sel.per = 'tudo'; }
  return {acao: 'pronto', sel, fmt};
}

/** Quantos registros cada espaço tem (para ordenar os botões e esconder espaços vazios). */
export async function contagens(db: any, grupos: Grupo[] | string[]) {
  const gs = (grupos as any[]).map(g => (typeof g === 'string' ? {id: g, tipo: 'itens'} : g)) as Grupo[];
  const out = new Map<string, number>();
  const contar = async (tabela: string, ids: string[]) => {
    if (!ids.length) return;
    const rows = await porLotes(ids, l => todas(() => db.from(tabela).select('atividade_id').in('atividade_id', l), 20000));
    for (const r of rows) out.set(r.atividade_id, (out.get(r.atividade_id) || 0) + 1);
  };
  await contar('items', gs.filter(g => g.tipo === 'itens').map(g => g.id));
  await contar('contas', gs.filter(g => g.tipo === 'contas').map(g => g.id));
  const est = gs.filter(g => g.tipo === 'estoque').map(g => g.id);
  await contar('estoque', est); await contar('requisicoes', est);
  if (gs.some(g => g.tipo === 'extintores')) { const {count} = await db.from('extintores').select('id', {count: 'exact', head: true}); out.set(EXTINTORES_ID, count || 0); }
  return out;
}

export const situacao = (r: Rec, hoje: string): {txt: string; tom: Linha['tom']} => {
  if (Number(r.concluded) === 1) return {txt: 'Concluído' + (r.conclusion_date ? ' em ' + day(r.conclusion_date) : ''), tom: 'done'};
  const prazo = String(r.deadline_date || '').slice(0, 10);
  if (prazo && prazo < hoje) return {txt: `Atrasado (prazo ${day(prazo)})`, tom: 'late'};
  if (r.status === 'andamento') return {txt: 'Em andamento', tom: 'doing'};
  return {txt: STATUS[r.status] || (r.status ? String(r.status) : 'Pendente'), tom: 'pending'};
};
export const val = (ef: Rec, nome: string) => { const k = norm(nome); for (const [kk, v] of Object.entries(ef)) if (norm(kk) === k && v !== null && typeof v !== 'object' && String(v).trim() && !['-', '—'].includes(String(v).trim())) return String(v === true ? 'Sim' : v); return ''; };
const numBR = (v: unknown) => { const s = String(v ?? '').replace(/[^\d,.-]/g, ''); if (!s) return NaN; return s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s); };
const casaSit = (tom: Linha['tom'], concluido: boolean, sit?: Situacao) => !sit || (sit === 'done' ? concluido : sit === 'pend' ? !concluido : sit === 'late' ? tom === 'late' : tom === 'doing');
const contem = (alvo: string, txts: unknown[]) => { const k = norm(alvo); return !k || txts.some(t => norm(t).includes(k)); };

export const LIMITE = 3000;

/** "Criado por Fulano em 01/12/2026 · Última edição por Beltrano em 05/12/2026" (opção "quem criou e editou"). */
function auditoria(r: Rec, f: Filtro) {
  if (!f.aud) return undefined;
  const partes: string[] = [];
  if (r.created_at || r.created_by_name) partes.push(`Criado${r.created_by_name ? ' por ' + cut(semFone(r.created_by_name), 40) : ''}${r.created_at ? ' em ' + dayRecife(r.created_at) : ''}`);
  const editou = r.updated_at && (!r.created_at || Math.abs(Date.parse(r.updated_at) - Date.parse(r.created_at)) > 60_000);
  if (editou) partes.push(`Última edição${r.updated_by_name ? ' por ' + cut(semFone(r.updated_by_name), 40) : ''} em ${dayRecife(r.updated_at)}`);
  return partes.length ? partes.join(' · ') : undefined;
}
const dets = (xs: (string | undefined | false)[]) => { const d = xs.filter(Boolean) as string[]; return d.length ? d : undefined; };
const AUD = ',created_at,created_by_name,updated_at,updated_by_name';

function base(tipo: Tipo, rot: Rot, p: Periodo, f: Filtro | undefined) {
  return {tipo, rot, periodo: p, extras: [] as string[], resumo: '', antigosConcluidos: 0, cortados: 0, semResponsavel: false, semPeriodo: false,
    filtros: filtrosLabel(f, tipo === 'contas' ? {pend: 'Só as não pagas', done: 'Só as pagas', late: 'Só as vencidas'} : tipo === 'extintores' ? {pend: 'Só os que precisam de cuidado', done: 'Só os em dia', late: 'Só os vencidos ou para recarga'} : {})};
}
function fechar(r: Omit<Relatorio, 'grupos' | 'total' | 'concluidos' | 'aguardando' | 'atrasados' | 'andamento'>): Relatorio {
  const grp = new Map<string, Relatorio['grupos'][number]>();
  for (const l of r.linhas) {
    const g = grp.get(l.grupo) || {id: l.grupo, name: l.grupo, total: 0, concluidos: 0, aguardando: 0, atrasados: 0};
    g.total++; if (l.concluido) g.concluidos++; else g.aguardando++; if (l.tom === 'late') g.atrasados++;
    grp.set(l.grupo, g);
  }
  const total = r.linhas.length, concluidos = r.linhas.filter(l => l.concluido).length;
  return {...r, grupos: [...grp.values()].sort((a, b) => b.total - a.total), total, concluidos, aguardando: total - concluidos,
    atrasados: r.linhas.filter(l => l.tom === 'late').length, andamento: r.linhas.filter(l => l.tom === 'doing').length};
}

/** Escolhe o relatório certo para o que foi pedido (lançamentos, contas, extintores ou estoque). */
export async function montar(db: any, grupos: Grupo[], p: Periodo, now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const gs = grupos.map(g => ({...g, tipo: g.tipo || 'itens'})) as Grupo[];
  if (gs.some(g => g.tipo === 'extintores')) return montarExtintores(db, p, now, f);
  if (f.vig && (f.contratos || f.multas)) return montarSeguros(db, gs, p, now, f);
  if (f.leite && gs.length === 1) { const r = await montarLeite(db, gs, p, f); if (r) return r; }
  const contas = gs.filter(g => g.tipo === 'contas');
  if (contas.length && contas.length === gs.length) {
    if (f.completo) return montarCompleto(db, contas.filter(ehContasDoCompleto), p, f, now);
    if (f.fichas) return montarFichas(db, contas.filter(ehContasDePredios), p, f);
    if (f.vig) { const seg = contas.filter(g => norm(g.name).includes('seguro')); return montarSeguros(db, seg.length ? seg : contas, p, now, f); }
    return montarContas(db, contas, p, now, f);
  }
  const est = gs.filter(g => g.tipo === 'estoque');
  if (est.length && est.length === gs.length) return f.req ? montarRequisicoes(db, est, p, now, f) : montarEstoque(db, est, p, now, f);
  return montarItens(db, gs.filter(g => g.tipo === 'itens'), p, now, f);
}

// ── lançamentos (demandas, frota, projetos, RH, eventos…) ──
/** Subitens de cada lançamento em árvore (nível 0 = filho do lançamento; 1+ = subitem de subitem), na ordem do site.
 *  Cada subitem vira uma linha da tabela, com a situação e o responsável nas próprias colunas (nada colado no título). */
export function arvoreSubitens(ss: Rec[], hoje: string): Map<string, SubLinha[]> {
  const out = new Map<string, SubLinha[]>(), filhos = new Map<string, Rec[]>(), ids = new Set(ss.map(s => s.id));
  const ordem = (a: Rec, b: Rec) => (Number(a.order_num) || 0) - (Number(b.order_num) || 0);
  for (const s of ss) {
    const pai = s.parent_type === 'subitem' && s.parent_id && ids.has(s.parent_id) ? 'sub:' + s.parent_id : 'item:' + s.item_id;
    const a = filhos.get(pai) || []; a.push(s); filhos.set(pai, a);
  }
  const linha = (s: Rec, nivel: number): SubLinha => {
    const st = situacao(s, hoje);
    return {nivel, nome: cut(s.description || 'Subitem', 300), situacao: st.txt, tom: st.tom, concluido: Number(s.concluded) === 1, prazo: day(s.deadline_date), responsavel: cut(semFone(s.responsaveis), 200)};
  };
  const desce = (chave: string, nivel: number, acc: SubLinha[], vistos: Set<string>) => {
    for (const s of (filhos.get(chave) || []).sort(ordem)) {
      if (vistos.has(s.id)) continue; vistos.add(s.id);
      acc.push(linha(s, nivel));
      if (nivel < 4) desce('sub:' + s.id, nivel + 1, acc, vistos);
    }
  };
  for (const itemId of new Set(ss.map(s => s.item_id))) { const acc: SubLinha[] = []; desce('item:' + itemId, 0, acc, new Set()); if (acc.length) out.set(itemId, acc); }
  return out;
}

export async function montarItens(db: any, grupos: Grupo[], p: Periodo, now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const ids = grupos.map(g => g.id), umGrupo = grupos.length === 1;
  // Perfuração de Poços: o relatório é dos poços, com os filtros da tela de poços (Ricardo, 13/12/2026).
  if (umGrupo && await ehPocos(db, ids[0])) return montarPocos(db, grupos[0], p, now, f);
  // Condições pelos campos de escolha do espaço ("água desligada", "seguro em aberto"): todas juntas (E).
  const conds = umGrupo && f.pedido ? lerCondicoes(f.pedido, await camposDoGrupo(db, ids[0], !!grupos[0].mulher)) : [];
  if (conds.length) f = {...f, conds, sit: f.sit === 'late' ? 'late' : undefined}; // "não pagos" vira a condição do campo, não "pendentes"
  const {desde, ate} = limitesUtc(p);
  const filtrado = !!(f.sit || f.resp || f.busca || (f.campo && f.valor) || conds.length);
  const daMulherId = new Set(grupos.filter(g => g.mulher).map(g => g.id)), lib = (r: Rec) => daMulherId.has(r.atividade_id);
  const ler = (l: string[]) => todas(() => {
    let q = db.from('items').select('id,atividade_id,description,status,concluded,conclusion_date,deadline_date,responsaveis,observacao,extra_fields' + AUD).in('atividade_id', l);
    if (desde) q = q.gte('created_at', desde);
    if (ate) q = q.lt('created_at', ate);
    return q.order('created_at', {ascending: true});
  }, filtrado ? 8000 : LIMITE + 1);
  let rows = ids.length ? await porLotes(ids, ler) : [];
  rows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const hoje = hojeRecife(now);
  if (filtrado) rows = rows.filter(r => {
    const ef = extraOf(r);
    if (!casaSit(situacao(r, hoje).tom, Number(r.concluded) === 1, f.sit)) return false;
    if (f.resp && !contem(f.resp, [r.responsaveis])) return false;
    if (f.campo && f.valor && !contem(f.valor, [val(ef, f.campo)])) return false;
    if (conds.length && !batemTodas(conds, c => valoresCampo(ef, c.key.slice(3)))) return false;
    if (f.busca && !contem(f.busca, [r.description, r.observacao, r.responsaveis, ...Object.entries(ef).filter(([k, v]) => !isSensivel(k, lib(r)) && typeof v !== 'object').map(([, v]) => v)])) return false;
    return true;
  });
  const cortados = rows.length > LIMITE ? 1 : 0;
  const lista = rows.slice(0, LIMITE);

  // Concluídos no período que tinham sido abertos antes dele (mostra o trabalho feito em demandas antigas).
  let antigosConcluidos = 0;
  if (p.from && !filtrado && ids.length) {
    let c = db.from('items').select('id', {count: 'exact', head: true}).in('atividade_id', ids).eq('concluded', 1).gte('conclusion_date', p.from).lt('created_at', desde);
    if (p.to) c = c.lte('conclusion_date', p.to + 'T23:59:59Z');
    const {count} = await c; antigosConcluidos = count || 0;
  }

  // Colunas: no relatório de um espaço, os primeiros campos do formulário (sem contato/documentos);
  // sem formulário, os campos que mais aparecem nos lançamentos.
  let colunas: string[] = [];
  if (umGrupo) {
    const {data: tpl} = await db.from('field_templates').select('field_name,order_num').eq('atividade_id', ids[0]).order('order_num');
    const vistos = new Set<string>();
    for (const t of tpl || []) {
      const k = norm(t.field_name);
      if (!k || vistos.has(k) || campoInterno(t.field_name) || isSensivel(t.field_name, tudoDaMulher(grupos))) continue;
      vistos.add(k);
      if (lista.some((r: Rec) => val(extraOf(r), t.field_name))) colunas.push(String(t.field_name).trim());
      if (colunas.length >= 5) break;
    }
    if (!colunas.length && lista.length) {
      const freq = new Map<string, number>();
      for (const r of lista) for (const [k, v] of Object.entries(extraOf(r))) if (!campoInterno(k) && !isSensivel(k, tudoDaMulher(grupos)) && typeof v !== 'object' && !vazioOuInterno(v)) freq.set(k, (freq.get(k) || 0) + 1);
      colunas = [...freq.entries()].filter(([, n]) => n >= lista.length * 0.3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
    }
  }
  const nomeGrupo = new Map(grupos.map(g => [g.id, g.name]));
  // Quando quase todo lançamento tem o mesmo nome (ex.: o nome de quem lançou), o nome não ajuda:
  // a linha passa a mostrar o solicitante (ou o primeiro campo) e essa coluna sai para não repetir.
  const freq = new Map<string, number>();
  for (const r of lista) { const k = norm(r.description); freq.set(k, (freq.get(k) || 0) + 1); }
  const repetido = lista.length >= 4 && Math.max(0, ...freq.values()) / lista.length >= 0.5;
  const colNome = repetido ? colunas.findIndex(c => /solicitante|nome|requerente|beneficiario/.test(norm(c))) : -1;
  const colNomeNome = colNome >= 0 ? colunas[colNome] : null;
  if (colNome >= 0) colunas = colunas.filter((_, i) => i !== colNome);
  colunas = colunas.slice(0, 4);

  // Subitens: sempre (desde 13/12/2026, pedido do Ricardo), a não ser que a pessoa desligue em 🔎 Filtrar.
  // Cada subitem numa linha embaixo do seu lançamento; os subitens de um subitem (filhos) vêm logo abaixo, recuados.
  const subs = new Map<string, SubLinha[]>();
  if (f.subs !== false && lista.length) {
    const ss = await porLotes(lista.map(r => r.id), l => todas(() => db.from('subitems').select('id,item_id,parent_id,parent_type,description,status,concluded,conclusion_date,deadline_date,responsaveis,order_num').in('item_id', l).order('order_num'), 8000));
    subs.clear();
    for (const [k, v] of arvoreSubitens(ss, hoje)) subs.set(k, v);
  }
  const linhas: Linha[] = lista.map((r: Rec) => {
    const ef = extraOf(r), s = situacao(r, hoje), sb = subs.get(r.id) || [];
    let nome = String(r.description || '').trim();
    if (repetido) nome = (colNome >= 0 && val(ef, colNomeNome!)) || val(ef, 'solicitante') || nome;
    const det: string[] = [];
    if (sb.length > 80) det.push(`Mais ${sb.length - 80} subitens no site`);
    if (f.obs && String(r.observacao || '').trim()) det.push('Obs.: ' + cut(lib(r) ? r.observacao : semFone(r.observacao), 300));
    const au = auditoria(r, f); if (au) det.push(au);
    return {id: r.id, grupo: String(nomeGrupo.get(r.atividade_id) || ''), nome: cut(nome || 'Sem nome', 300), criado: dayRecife(r.created_at), situacao: s.txt, tom: s.tom,
      concluido: Number(r.concluded) === 1, prazo: day(r.deadline_date), responsavel: cut(semFone(r.responsaveis), 200), campos: colunas.map(c => cut(val(ef, c), 300)),
      detalhes: det.length ? det : undefined, subs: sb.length ? sb.slice(0, 80) : undefined, link: `${SITE}#foco/items/${encodeURIComponent(r.id)}`};
  });

  // Soma de valores (verba, custo…) quando o espaço tem esse campo.
  const extras: string[] = [];
  const c = new Map<string, number>();
  for (const r of lista) for (const k of Object.keys(extraOf(r))) if (/^(valor|verba|custo|orcamento)/.test(norm(k))) c.set(k, (c.get(k) || 0) + 1);
  const chaveValor = [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (chaveValor) { const soma = lista.reduce((a, r) => { const n = numBR(extraOf(r)[chaveValor]); return a + (isFinite(n) ? n : 0); }, 0); if (soma > 0) extras.push(`${reais(soma)} em ${String(chaveValor).toLowerCase()}`); }

  const secs = [...new Set(grupos.map(g => g.secName))];
  return fechar({
    ...base('itens', ROT_ITENS, p, f), antigosConcluidos, cortados, extras,
    titulo: umGrupo ? grupos[0].name : (secs.length === 1 ? `Todos os espaços · ${secs[0]}` : 'Todas as secretarias'),
    secretaria: secs.length === 1 ? secs[0] : `${secs.length} áreas`, linhas, colunas, umGrupo,
    link: umGrupo ? `${SITE}#activity/${encodeURIComponent(grupos[0].id)}` : SITE,
  });
}

// ── condições pelos campos do espaço (mesma leitura do Pepe do site: js/ajuda-relatorio.js › camposDo) ──
const opcoesTpl = (o: unknown): string[] => {
  for (let k = 0; k < 3 && typeof o === 'string'; k++) { try { o = JSON.parse(o as string); } catch (_) { break; } }
  return Array.isArray(o) ? [...new Set(o.map(v => String(v ?? '').trim()).filter(Boolean))] : [];
};
/** Campos de escolha (lista/caixinhas) do espaço, com 2 a 30 opções: são os filtros que o sistema oferece. */
export function camposDeModelos(tpl: Rec[], lib = false, ja: Set<string> = new Set()): CampoFiltro[] {
  const out: CampoFiltro[] = [];
  for (const t of tpl) {
    if (!/combobox|checkbox|select|radio/.test(String(t.field_type || ''))) continue;
    const k = norm(t.field_name), valores = opcoesTpl(t.options);
    if (!k || ja.has(k) || isSensivel(t.field_name, lib) || valores.length < 2 || valores.length > 30) continue;
    ja.add(k); out.push({key: 'ef:' + t.field_name, rotulo: String(t.field_name).trim(), valores});
  }
  return out;
}
async function camposDoGrupo(db: any, id: string, lib = false, ja?: Set<string>): Promise<CampoFiltro[]> {
  const {data} = await db.from('field_templates').select('field_name,field_type,options,order_num').eq('atividade_id', id).order('order_num');
  return camposDeModelos(data || [], lib, ja);
}
/** Valores gravados num campo (lista de caixinhas vira vários; nome do campo sem diferença de acento/maiúscula). */
export function valoresCampo(ef: Rec, nome: string): string[] {
  const k = norm(nome);
  for (const [kk, v0] of Object.entries(ef || {})) {
    if (norm(kk) !== k || v0 === null || v0 === undefined) continue;
    let v: any = v0;
    if (typeof v === 'string' && /^\s*\[/.test(v)) { try { v = JSON.parse(v); } catch (_) { /* texto comum */ } }
    const l = Array.isArray(v) ? v : typeof v === 'object' ? [v.label ?? v.value ?? ''] : [v];
    return l.map(x => String(x ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  return [];
}
export const batemTodas = (conds: Condicao[], valores: (c: Condicao) => string[]) =>
  conds.every(c => valores(c).some(v => c.valores.some(x => norm(x) === norm(v))));

// ── Perfuração de Poços: um poço por linha, com os filtros da tela de poços ──
const ROT_POCOS: Rot = {itens: 'perfurações', um: 'perfuração', done: 'executadas', pend: 'solicitadas', late: 'atrasadas', secPend: 'Solicitadas (a executar)', secDone: 'Executadas', grupo: 'Perfurador', nome: 'Poço', criado: 'Data', porGrupo: 'Por perfurador'};
async function ehPocos(db: any, id: string) {
  try {
    const {data} = await db.from('atividades').select('*').eq('id', id).maybeSingle();
    return !!data && (Number(data.controle_pocos) === 1 || Number(extraOf(data).controle_pocos) === 1);
  } catch (_) { return false; }
}
/** Ordem dos poços na tela (poco_order; sem ela, data de início e ordem de lançamento). */
export const ordemPocos = (a: Rec, b: Rec) => {
  const ao = extraOf(a).poco_order, bo = extraOf(b).poco_order, an = ao === null || ao === undefined ? Infinity : Number(ao), bn = bo === null || bo === undefined ? Infinity : Number(bo);
  return (an === bn ? 0 : an - bn) || String(a.start_date || '').localeCompare(String(b.start_date || '')) || (Number(a.order_num) || 0) - (Number(b.order_num) || 0) || String(a.id).localeCompare(String(b.id));
};
/** Os poços do pedido, filtrados como no Pepe do site (js/ajuda-relatorio.js › pocosDoPedido). Sem banco: testável. */
export function filtrarPocos(wells: Rec[], p: Periodo, f: Filtro, campos: CampoFiltro[]) {
  const conds = f.pedido ? lerCondicoes(f.pedido, campos) : [];
  const dia = (w: Rec) => String(w.start_date || w.created_at || '').slice(0, 10);
  let lista = wells.filter(w => extraOf(w).registro_tipo === 'poco').sort(ordemPocos);
  const numero = new Map(lista.map((w, i) => [w.id, String(extraOf(w).numero || `POÇO ${i + 1}`)]));
  if (p.from) lista = lista.filter(w => { const d = dia(w); return d && d >= p.from! && (!p.to || d <= p.to); });
  lista = lista.filter(w => batemTodas(conds, c => { const ef = extraOf(w); const v = c.key.startsWith('ef:') ? valoresCampo(ef, c.key.slice(3)) : [valorPoco(ef, c.key)]; return v.filter(Boolean); }));
  if (f.busca) lista = lista.filter(w => contem(f.busca!, [w.description, w.responsaveis, w.observacao, numero.get(w.id), ...Object.entries(extraOf(w)).filter(([k, v]) => !isSensivel(k) && typeof v !== 'object').map(([, v]) => v)]));
  if (f.resp) lista = lista.filter(w => contem(f.resp!, [w.responsaveis, extraOf(w).solicitante]));
  // Nos poços a "situação" é a da tela (perfuração e pagamento): "pendentes"/"concluídos" soltos não filtram (igual ao site).
  return {lista, conds, numero, f: {...f, sit: undefined, conds} as Filtro};
}
async function montarPocos(db: any, g: Grupo, p: Periodo, now: number, f0: Filtro): Promise<Relatorio> {
  const lib = !!g.mulher;
  const its = await todas(() => db.from('items').select('id,description').eq('atividade_id', g.id).order('order_num'), 2000);
  const nomeItem = new Map(its.map((i: Rec) => [i.id, String(i.description || '').trim()]));
  const ws = its.length ? await porLotes(its.map((i: Rec) => i.id), l => todas(() => db.from('subitems').select('id,item_id,description,responsaveis,observacao,order_num,start_date,created_at,extra_fields').in('item_id', l).order('order_num'), 8000)) : [];
  const campos = [...CAMPOS_POCOS, ...await camposDoGrupo(db, g.id, lib, new Set(CAMPOS_POCOS.map(c => norm(c.rotulo))))];
  const {lista, numero, f} = filtrarPocos(ws, p, f0, campos);
  const temStatus = lista.some(w => val(extraOf(w), 'STATUS DO POÇO')), temVazao = lista.some(w => val(extraOf(w), 'VAZÃO (LITROS / HORA)'));
  const colunas = ['Solicitante', ...(temStatus ? ['Status do poço'] : []), ...(temVazao ? ['Vazão (L/h)'] : [])];
  const linhas: Linha[] = lista.slice(0, LIMITE).map(w => {
    const ef = extraOf(w), perf = valorPoco(ef, 'status_perfuracao'), pag = valorPoco(ef, 'status_pagamento');
    const situacao = perf === 'solicitada' ? 'Solicitada (a executar)' : pag === 'pago' ? (day(ef.data_pagamento) ? `Pagamento realizado em ${day(ef.data_pagamento)}` : 'Pagamento realizado') : 'Pagamento pendente';
    return {id: w.id, grupo: String(nomeItem.get(w.item_id) || ''), nome: cut(`${numero.get(w.id)} · ${String(w.description || '').trim() || 'Sem local'}`, 300),
      criado: day(w.start_date) || dayRecife(w.created_at), situacao, tom: pag === 'pago' ? 'done' : perf === 'executada' ? 'doing' : 'pending',
      concluido: perf === 'executada', prazo: day(ef.data_pagamento), responsavel: cut(semFone(w.responsaveis), 200),
      campos: [cut(semFone(ef.solicitante), 120), ...(temStatus ? [cut(val(ef, 'STATUS DO POÇO'), 60)] : []), ...(temVazao ? [cut(val(ef, 'VAZÃO (LITROS / HORA)'), 30)] : [])],
      link: `${SITE}#activity/${encodeURIComponent(g.id)}`};
  });
  const exec = lista.filter(w => valorPoco(extraOf(w), 'status_perfuracao') === 'executada').length;
  const pend = lista.filter(w => valorPoco(extraOf(w), 'status_pagamento') === 'pendente').length;
  const b = base('itens', ROT_POCOS, p, f);
  return fechar({...b, filtros: b.filtros || 'Todas as perfurações', cortados: lista.length > LIMITE ? 1 : 0, semResponsavel: !linhas.some(l => l.responsavel),
    extras: lista.length ? [`${exec} executada(s)`, `${pend} com pagamento pendente`] : [],
    titulo: g.name, secretaria: g.secName, linhas, colunas, umGrupo: true, link: `${SITE}#activity/${encodeURIComponent(g.id)}`});
}

// ── controle de contas (água, luz, seguros) ──
/** O período cobre meses inteiros? Então vale o mês de referência da conta; senão, a data de vencimento. */
const mesesInteiros = (p: Periodo) => !!(p.from && p.to && p.from.endsWith('-01') && new Date(Date.parse(p.to + 'T12:00:00Z') + 86400000).toISOString().slice(8, 10) === '01');
export async function montarContas(db: any, grupos: Grupo[], p: Periodo, now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const ids = grupos.map(g => g.id), hoje = hojeRecife(now), umGrupo = grupos.length === 1;
  const rows = await porLotes(ids, l => todas(() => db.from('contas').select('id,atividade_id,valor,extra_fields' + AUD).in('atividade_id', l).order('id'), 20000));
  const locaisIds = new Set<string>(), unidIds = new Set<string>();
  const dados = rows.map(r => { const e = extraOf(r); if (e.item_id) locaisIds.add(String(e.item_id)); if (e.subitem_id) unidIds.add(String(e.subitem_id)); return {r, e}; });
  const ref = (e: Rec) => { const m = String(e.mes_ano || '').match(/^(\d{1,2})\/(\d{4})$/); return m ? `${m[2]}-${m[1].padStart(2, '0')}-01` : ''; };
  const porMes = mesesInteiros(p);
  const noPer = (e: Rec) => {
    if (!p.from) return true;
    const d = porMes ? ref(e) || String(e.data_vencimento || '').slice(0, 10) : String(e.data_vencimento || '').slice(0, 10) || ref(e);
    return !!d && d >= p.from && d <= (p.to || '9999');
  };
  const sel = dados.filter(({e}) => noPer(e) && (!f.tipo || norm(e.tipo) === norm(f.tipo)));
  const nomes = new Map<string, string>();
  const precisa = (set: Set<string>, campo: string) => [...set].filter(id => sel.some(x => String(x.e[campo]) === id));
  for (const [t, ids2] of [['items', precisa(locaisIds, 'item_id')], ['subitems', precisa(unidIds, 'subitem_id')]] as const) {
    const ns = ids2.length ? await porLotes(ids2, l => todas(() => db.from(t).select('id,description').in('id', l), 20000)) : [];
    for (const n of ns) nomes.set(n.id, String(n.description || '').trim());
  }
  const nomeGrupo = new Map(grupos.map(g => [g.id, g.name]));
  const conta = ({r, e}: {r: Rec; e: Rec}) => {
    const venc = String(e.data_vencimento || '').slice(0, 10), pago = e.pago === true || e.pago === 'true';
    const s: {txt: string; tom: Linha['tom']} = pago ? {txt: 'Paga' + (e.data_pagamento ? ' em ' + day(e.data_pagamento) : ''), tom: 'done'}
      : venc && venc < hoje ? {txt: `Vencida em ${day(venc)}`, tom: 'late'} : {txt: venc ? `A pagar até ${day(venc)}` : 'A pagar', tom: 'pending'};
    const local = nomes.get(String(e.item_id)) || 'Sem local', unid = nomes.get(String(e.subitem_id)) || '';
    const valor = Number(r.valor) || 0;
    const l: Linha = {id: r.id, grupo: umGrupo ? local : String(nomeGrupo.get(r.atividade_id) || ''), nome: cut(unid && norm(unid) !== norm(local) ? `${local} · ${unid}` : local, 160),
      criado: String(e.mes_ano || '').trim() || (venc ? day(venc).slice(3) : ''), situacao: s.txt, tom: s.tom, concluido: pago, prazo: day(venc), responsavel: '',
      campos: [String(e.tipo || '').trim(), cut(e.fornecedor || '', 60), valor ? reais(valor) : '—', cut(e.numero_fatura || e.inscricao || '', 40)],
      detalhes: dets([f.obs && String(e.observacao || '').trim() && 'Obs.: ' + cut(e.observacao, 200), auditoria(r, f)]), link: `${SITE}#activity/${encodeURIComponent(r.atividade_id)}`};
    return {valor, e, l, r};
  };
  const itens = sel.map(conta).filter(x => casaSit(x.l.tom, x.l.concluido, f.sit) && (!f.busca || contem(f.busca, [x.l.nome, x.l.campos[1], x.l.campos[3], x.e.observacao])));
  const chave = (l: Linha) => l.prazo.split('/').reverse().join('');
  itens.sort((a, b) => (a.l.concluido === b.l.concluido ? 0 : a.l.concluido ? 1 : -1) || chave(a.l).localeCompare(chave(b.l)));
  const somar = (fn: (l: Linha) => boolean) => itens.filter(x => fn(x.l)).reduce((a, x) => a + x.valor, 0);
  const total = somar(() => true), pago = somar(l => l.concluido), aPagar = total - pago, vencido = somar(l => l.tom === 'late');
  const extras = total ? [`${reais(total)} no total`, `${reais(pago)} pagos`] : [];
  if (aPagar > 0.004) extras.push(`${reais(aPagar)} a pagar`);
  if (vencido > 0.004) extras.push(`${reais(vencido)} vencidos`);
  const tipos = [...new Set(sel.map(x => String(x.e.tipo || '').trim()).filter(Boolean))];
  return fechar({
    ...base('contas', ROT_CONTAS, p, f), semResponsavel: true, cortados: itens.length > LIMITE ? 1 : 0, extras, linhas: itens.slice(0, LIMITE).map(x => x.l), umGrupo, bruto: itens.slice(0, LIMITE).map(x => x.r),
    resumo: total ? `Valor total ${reais(total)}: ${reais(pago)} já pagos${aPagar > 0.004 ? ` e ${reais(aPagar)} a pagar` : ''}${vencido > 0.004 ? `, sendo ${reais(vencido)} com vencimento passado` : ''}.` : '',
    titulo: umGrupo ? grupos[0].name : 'Controle de Contas', secretaria: f.tipo ? `Contas de ${f.tipo.toLowerCase()}` : (tipos.length ? 'Contas de ' + tipos.join(', ').toLowerCase() : 'Contas'),
    colunas: ['Tipo', 'Fornecedor', 'Valor', 'Fatura'], link: umGrupo ? `${SITE}#activity/${encodeURIComponent(grupos[0].id)}` : SITE,
  });
}

// ── extintores (situação atual) ──
export async function montarExtintores(db: any, p: Periodo, now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const hoje = hojeRecife(now);
  const [rows, {data: abas}] = await Promise.all([
    todas(() => db.from('extintores').select('id,inventory_code,registro_tipo,categoria,setor_responsavel,local_nome,local_tipo,placa,veiculo_modelo,tipo_extintor,agente_extintor,capacidade,unidade_capacidade,data_vencimento,status,observacao,aba_id,created_at,updated_at').order('local_nome'), 5000),
    db.from('extintor_abas').select('id,nome').limit(500),
  ]);
  const aba = new Map<string, string>((abas || []).map((a: Rec) => [a.id, String(a.nome || '').trim()]));
  const todasLinhas: Linha[] = rows.map(r => {
    const venc = String(r.data_vencimento || '').slice(0, 10), st = String(r.status || '');
    const s: {txt: string; tom: Linha['tom']} = st === 'vencido' || (venc && venc < hoje) ? {txt: `Vencido${venc ? ' em ' + day(venc) : ''}`, tom: 'late'}
      : st === 'necessita_recarga' ? {txt: 'Precisa de recarga', tom: 'late'} : st === 'atencao' ? {txt: `Atenção${venc ? ': vence ' + day(venc) : ''}`, tom: 'pending'} : {txt: 'Em dia', tom: 'done'};
    const local = r.placa ? `${r.placa}${r.veiculo_modelo ? ' · ' + r.veiculo_modelo : ''}` : r.local_nome || r.local_tipo || 'Sem local';
    const tipo = [r.tipo_extintor, r.agente_extintor, r.capacidade ? `${r.capacidade}${r.unidade_capacidade ? ' ' + r.unidade_capacidade : ''}` : ''].filter(Boolean).join(' · ');
    return {id: r.id, grupo: aba.get(r.aba_id) || String(r.categoria || r.registro_tipo || 'Outros'), nome: cut(local, 120), criado: String(r.inventory_code || '—'),
      situacao: s.txt, tom: s.tom, concluido: s.tom === 'done', prazo: day(venc), responsavel: '', campos: [cut(tipo, 60), day(venc) || '—', cut(r.setor_responsavel || '', 60)],
      detalhes: dets([f.obs && String(r.observacao || '').trim() && 'Obs.: ' + cut(r.observacao, 200), auditoria(r, f)]), link: SITE} as Linha;
  });
  const linhas = todasLinhas.filter(l => casaSit(l.tom, l.concluido, f.sit) && (!f.busca || contem(f.busca, [l.nome, l.grupo, l.campos.join(' ')])));
  return fechar({...base('extintores', ROT_EXT, {...p, label: 'Situação atual', curto: 'hoje'}, f), semPeriodo: true, semResponsavel: true,
    titulo: 'Extintores', secretaria: 'Controle de Extintores', linhas, colunas: ['Tipo', 'Vencimento', 'Setor'], umGrupo: false, link: SITE});
}

// ── estoque e requisições ──
export async function montarEstoque(db: any, grupos: Grupo[], p: Periodo, _now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const ids = grupos.map(g => g.id), nomeGrupo = new Map(grupos.map(g => [g.id, g.name]));
  const rows = await porLotes(ids, l => todas(() => { let q = db.from('estoque').select('id,atividade_id,produto,tipo,quantidade,unidade,valor_total,data,destino,observacao' + AUD).in('atividade_id', l); if (p.from) q = q.gte('data', p.from); if (p.to) q = q.lte('data', p.to); return q.order('data'); }, 6000));
  const filtrados = rows.filter(r => !f.busca || contem(f.busca, [r.produto, r.destino, r.observacao]));
  const linhas: Linha[] = filtrados.map(r => ({
    id: r.id, grupo: String(nomeGrupo.get(r.atividade_id) || ''), nome: cut(r.produto || 'Produto', 120), criado: day(r.data), situacao: String(r.tipo || 'Movimentação'), tom: /sai|said/i.test(norm(r.tipo)) ? 'doing' : 'done',
    concluido: true, prazo: '', responsavel: '', campos: [`${r.quantidade ?? ''} ${r.unidade || ''}`.trim(), Number(r.valor_total) ? reais(Number(r.valor_total)) : '—', cut(r.destino || '', 60)],
    detalhes: dets([f.obs && String(r.observacao || '').trim() && 'Obs.: ' + cut(r.observacao, 200), auditoria(r, f)])}));
  const soma = filtrados.reduce((a, r) => a + (Number(r.valor_total) || 0), 0);
  return fechar({...base('estoque', ROT_EST, p, f), semResponsavel: true, extras: soma ? [`${reais(soma)} movimentados`] : [], titulo: grupos.length === 1 ? grupos[0].name : 'Estoque', secretaria: 'Estoque',
    linhas: linhas.slice(0, LIMITE), cortados: linhas.length > LIMITE ? 1 : 0, colunas: ['Quantidade', 'Valor', 'Destino'], umGrupo: grupos.length === 1, link: SITE});
}
export async function montarRequisicoes(db: any, grupos: Grupo[], p: Periodo, _now = Date.now(), f: Filtro = {}): Promise<Relatorio> {
  const ids = grupos.map(g => g.id), nomeGrupo = new Map(grupos.map(g => [g.id, g.name]));
  const rows = await porLotes(ids, l => todas(() => { let q = db.from('requisicoes').select('id,atividade_id,numero,data,origem,destino,observacao,itens,status' + AUD).in('atividade_id', l); if (p.from) q = q.gte('data', p.from); if (p.to) q = q.lte('data', p.to); return q.order('data'); }, 6000));
  const linhas: Linha[] = rows.map(r => {
    const feito = /atendid|entreg|conclu|finaliz/.test(norm(r.status));
    const itens = Array.isArray(r.itens) ? r.itens : [];
    return {id: r.id, grupo: String(nomeGrupo.get(r.atividade_id) || ''), nome: `Nº ${r.numero ?? '—'}`, criado: day(r.data), situacao: String(r.status || 'Aberta'), tom: feito ? 'done' : 'pending', concluido: feito,
      prazo: '', responsavel: '', campos: [cut(r.origem || '', 50), cut(r.destino || '', 50), `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`],
      detalhes: dets([f.obs && String(r.observacao || '').trim() && 'Obs.: ' + cut(r.observacao, 200), auditoria(r, f)])} as Linha;
  }).filter(l => casaSit(l.tom, l.concluido, f.sit) && (!f.busca || contem(f.busca, [l.nome, ...l.campos])));
  return fechar({...base('estoque', ROT_REQ, p, f), semResponsavel: true, titulo: 'Requisições', secretaria: 'Estoque', linhas: linhas.slice(0, LIMITE), cortados: linhas.length > LIMITE ? 1 : 0,
    colunas: ['Origem', 'Destino', 'Itens'], umGrupo: grupos.length === 1, link: SITE});
}

const pct = (a: number, b: number) => b ? Math.floor((a / b) * 1000) / 10 : 0; // honesto: 99,96% vira 99,9%
const fmtPct = (n: number) => String(n).replace('.', ',') + '%';
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** "1 pagas" → "1 paga"; "1 precisam de cuidado" → "1 precisa de cuidado". */
export const qtd = (n: number, txt: string) => `${n} ${n === 1 ? txt.replace('precisam', 'precisa').split(' ').map(w => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ') : txt}`;

/** Frase humana com a situação (vai no topo do texto e do PDF). */
export function frase(r: Relatorio) {
  const rot = r.rot || ROT_ITENS;
  if (r.seg || r.fichas || r.completo) return r.resumo;
  if (r.tipo && r.tipo !== 'itens') {
    if (!r.total) return `Nenhum registro${r.semPeriodo ? '' : ' ' + noPeriodo(r.periodo)}${r.filtros ? ' com esses filtros' : ''}.`;
    const pend = r.aguardando - r.atrasados;
    let s = `${plural(r.total, rot.um, rot.itens)}${r.semPeriodo ? '' : ' no período'}: ${qtd(r.concluidos, rot.done)}`;
    if (pend) s += `, ${qtd(pend, rot.pend)}`;
    if (r.atrasados) s += `${pend ? ' e' : ','} ${qtd(r.atrasados, rot.late)}`;
    s += r.aguardando ? '.' : '. Tudo em dia.';
    return r.resumo ? `${s} ${r.resumo}` : s;
  }
  if (!r.total) return `Nenhum lançamento${r.filtros ? ' com esses filtros' : ' novo'} ${noPeriodo(r.periodo)}.` + (r.antigosConcluidos ? ` Mesmo assim, ${r.antigosConcluidos} ${r.antigosConcluidos === 1 ? 'demanda antiga foi concluída' : 'demandas antigas foram concluídas'} no período.` : '');
  let s = `${plural(r.total, 'lançamento', 'lançamentos')} no período`;
  if (r.concluidos === r.total) s += r.total === 1 ? ', já concluído. Tudo em dia.' : `, todos já concluídos. Tudo em dia.`;
  else {
    s += `: ${r.concluidos ? `${r.concluidos} já ${r.concluidos === 1 ? 'concluído' : 'concluídos'} (${fmtPct(pct(r.concluidos, r.total))})` : 'nenhum concluído ainda'} e ${plural(r.aguardando, 'aguarda', 'aguardam')}`;
    s += r.atrasados ? `, ${r.atrasados === 1 ? '1 com prazo vencido' : `${r.atrasados} com prazo vencido`}.` : '.';
  }
  if (r.antigosConcluidos) s += ` Além disso, ${plural(r.antigosConcluidos, 'demanda antiga foi concluída', 'demandas antigas foram concluídas')} no período.`;
  if (r.resumo) s += ' ' + r.resumo;
  return s;
}
export const percentual = (r: Relatorio) => pct(r.concluidos, r.total);

const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Relatório em texto (HTML do Telegram, até ~4.000 caracteres). */
export function texto(r: Relatorio, pedidoPor: string) {
  const rot = r.rot || ROT_ITENS, itens = !r.tipo || r.tipo === 'itens', L: string[] = [];
  L.push(`📊 <b>RELATÓRIO · ${esc(r.titulo.toUpperCase())}</b>`);
  if (r.umGrupo || !itens) L.push(`🏛️ ${esc(r.secretaria)}`);
  L.push(`🗓️ ${esc(r.periodo.label)}`);
  if (r.filtros) L.push(`🔎 ${esc(r.filtros)}`);
  L.push('━━━━━━━━━━━━━━');
  L.push(esc(frase(r)) + (r.total && r.concluidos === r.total ? ' ✨' : ''));
  if (r.total) {
    L.push('');
    const pend = itens ? r.aguardando : r.aguardando - r.atrasados;
    const b = (n: number, t: string) => qtd(n, t).replace(/^(\d+)/, '<b>$1</b>');
    const nums = [`🧮 ${b(r.total, rot.itens)}`, `✅ ${b(r.concluidos, rot.done)}`];
    if (pend || itens) nums.push(`⏳ ${b(pend, rot.pend)}`);
    if (r.atrasados) nums.push(`⏰ ${b(r.atrasados, rot.late)}`);
    L.push(nums.join(' · '));
    if (r.extras?.length) L.push('💵 ' + r.extras.map(esc).join(' · '));
  }
  if ((!r.umGrupo || !itens) && r.grupos.length > 1) {
    L.push('', `<b>${esc(rot.porGrupo)}</b>`);
    for (const g of r.grupos.slice(0, 15)) { const pg = itens ? g.aguardando : g.aguardando - g.atrasados; L.push(`• ${esc(cutStr(g.name, 48))}: <b>${g.total}</b> (${g.concluidos} ✅${pg ? ` · ${pg} ⏳` : ''}${g.atrasados ? ` · ${g.atrasados} ⏰` : ''})`); }
    if (r.grupos.length > 15) L.push(`… e mais ${r.grupos.length - 15}.`);
  }
  const resumo = (l: Linha) => {
    const extra = !itens ? l.campos.filter(v => v && v !== '—').slice(0, 2).map(v => cutStr(v, 32)).join(' · ') : r.umGrupo ? l.campos.filter(Boolean).slice(0, 2).map(v => cutStr(v, 40)).join(' · ') : cutStr(l.grupo, 40);
    const quando = itens ? `<i>(${esc(l.criado.slice(0, 5))}${l.tom === 'late' ? ', ⏰ prazo ' + esc(l.prazo.slice(0, 5)) : ''})</i>` : `<i>(${esc(l.situacao)})</i>`;
    const nome = l.link && itens ? `<a href="${l.link}">${esc(cutStr(l.nome, 50))}</a>` : esc(cutStr(l.nome, 50));
    const out = [`• ${nome}${extra ? ' — ' + esc(extra) : ''} ${quando}`];
    const ic = {done: '✅', late: '⏰', doing: '🔄', pending: '⏳'} as const;
    for (const sb of (l.subs || []).slice(0, 3)) out.push(`   ${'  '.repeat(sb.nivel)}↳ ${esc(cutStr(sb.nome, 70))} ${ic[sb.tom] || ''}`.trimEnd());
    if ((l.subs || []).length > 3) out.push(`   <i>e mais ${l.subs!.length - 3} subitens no PDF</i>`);
    for (const d of (l.detalhes || []).slice(0, l.subs?.length ? 1 : 3)) out.push(`   <i>${esc(cutStr(d, 90))}</i>`);
    return out.join('\n');
  };
  const abertos = r.linhas.filter(l => !l.concluido).sort((a, b) => (a.tom === 'late' ? 0 : 1) - (b.tom === 'late' ? 0 : 1));
  const nA = r.linhas.some(l => l.detalhes || l.subs) ? 6 : 12;
  if (abertos.length) { L.push('', `⏳ <b>${esc(rot.secPend)} (${abertos.length})</b>`); abertos.slice(0, nA).forEach(l => L.push(resumo(l))); if (abertos.length > nA) L.push(`… e mais ${abertos.length - nA} no PDF.`); }
  const feitos = r.linhas.filter(l => l.concluido).reverse();
  if (feitos.length) { L.push('', `✅ <b>${esc(itens ? 'Concluídos mais recentes' : rot.secDone)}</b>`); feitos.slice(0, 6).forEach(l => L.push(resumo(l))); if (feitos.length > 6) L.push(`… e mais ${feitos.length - 6} no PDF.`); }
  if (r.cortados) L.push('', `<i>Muitos registros: mostrei os ${LIMITE.toLocaleString('pt-BR')} primeiros. Escolha um período menor ou um filtro para ver tudo.</i>`);
  L.push('', `🔗 <a href="${r.link}">Abrir no sistema</a>`);
  L.push(`<i>Pedido por ${esc(pedidoPor)} · ${esc(new Date().toLocaleString('pt-BR', {timeZone: 'America/Recife', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}))}</i>`);
  let out = L.join('\n');
  while (out.length > 4000 && L.length > 8) { L.splice(L.length - 4, 1); out = L.join('\n'); }
  return out;
}
const cutStr = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const nomeArquivo = (r: Relatorio) => {
  const base = norm(r.titulo).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'relatorio';
  const per = r.semPeriodo ? 'situacao_atual' : r.periodo.from ? (r.periodo.from === r.periodo.to ? r.periodo.from : `${r.periodo.from}_a_${r.periodo.to}`) : 'tudo';
  return `Relatorio_${base}_${per}.pdf`;
};
export {br};
