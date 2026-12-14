// Relatórios personalizados com gráficos e tabelas pelo bot (Ricardo, 13/12/2026):
// "eu peço um PDF personalizado com gráficos baseados nas informações que eu pedir … barras das quantidades de lançamentos
//  de cada secretaria … pizza do percentual de demandas atendidas e pendentes de uma secretaria … tabela com os quantitativos
//  dos extintores de cada lugar, em dia, vencidos e que merecem atenção, com as quantidades totais".
// Tudo por regras (sem IA paga): lê a forma (barras, colunas, pizza, tabela), o "por/de cada X" (secretaria, espaço, mês,
// responsável, lugar, tipo, campo do formulário…), o valor (contas) e o alvo/período/filtros com o mesmo entender() dos relatórios.
// Sempre só com o que o login de quem pede pode ver no site (os grupos chegam já filtrados por acesso()).
import {norm, periodo, hojeRecife, limitesUtc, lerPeriodo, type Periodo, type Filtro} from './periodo.ts';
import {ehPedidoGrafico} from './periodo.ts';
export {ehPedidoGrafico};
import {entender, escolhidos, ehModulo, extraOf, situacao, val, isSensivel, semFone, tudoDaMulher, campoInterno, montar, reais, qtd as qtdTxt, EXTINTORES_ID, MODULOS, type Grupo, type Sel} from './relatorio.ts';

type Rec = Record<string, any>;
export type Forma = 'barras' | 'colunas' | 'pizza' | 'tabela' | 'linha';
export type Dim = 'secretaria' | 'espaco' | 'situacao' | 'mes' | 'responsavel' | 'local' | 'tipo' | 'categoria' | 'setor' | 'fornecedor' | 'campo';
export type PedidoGrafico = {formas: Forma[]; dim: Dim | null; campo?: string; dim2?: Dim | null; campo2?: string; palavra?: string; palavra2?: string; desconhecida?: string; valor: boolean; femininas: boolean; duas: boolean; rot: Partial<Record<string, string>>; resto: string; so: boolean};
export type Serie = {k: string; label: string; cor: [number, number, number]};
export type Cat = {nome: string; pai?: string; v: number[]; total: number; valor?: number};
export type Dados = {
  titulo: string; escopo: string; area: string; tipoRel: string; periodo: Periodo; semPeriodo: boolean; dimLabel: string; dim: Dim;
  formas: Forma[]; series: Serie[]; cats: Cat[]; total: number; somaSeries: number[]; valor: boolean; valorTotal: number; unidade: [string, string];
  filtros: string; notas: string[]; grupos: number;
};


const DIMS: [RegExp, Dim][] = [
  [/^(secretarias?|orgaos?|pastas?)$/, 'secretaria'], [/^(espacos?|grupos?|controles?)$/, 'espaco'],
  [/^(mes|meses|mensal|mensalmente)$/, 'mes'], [/^(responsave(l|is)|equipes?|servidor(es)?|encarregad[oa]s?)$/, 'responsavel'],
  [/^(lugar(es)?|locais|local|escolas?|unidades?|predios?|veiculos?|enderecos?|imoveis|imovel|estabelecimentos?)$/, 'local'],
  [/^(tipos?|modelos?)$/, 'tipo'], [/^(categorias?)$/, 'categoria'], [/^(setor(es)?|departamentos?)$/, 'setor'],
  [/^(fornecedor(es)?|empresas?|concessionarias?)$/, 'fornecedor'], [/^(situac(ao|oes)|status)$/, 'situacao'],
];
// Palavras que costumam ser um campo do formulário ("por bairro", "de cada comunidade").
const CAMPOS = /^(bairros?|localidades?|comunidades?|sitios?|distritos?|ruas?|povoados?|zonas?|regi(ao|oes)|motivos?|servicos?|assuntos?|origem|origens|solicitantes?|prioridades?)$/;
// Num pedido de contas, "localidade", "comunidade", "distrito"… é o lugar da conta (o prédio/unidade do cadastro).
const LOCALIDADE = /^(localidades?|comunidades?|sitios?|distritos?|povoados?|bairros?|ruas?|zonas?|regi(ao|oes))$/;
// Palavras depois de "por" que não são agrupamento ("por favor", "por mês" já é tratado, "por exemplo"…).
const NAO_DIM = /^(favor|exemplo|gentileza|enquanto|isso|ai|aqui|la|ultimo|ultima|completo|completa|inteiro|inteira|extenso|escrito|email|telegram|pdf|whatsapp|ordem|valor|valores|ano|semana|dia|data|periodo|quantidade|total)$/;
const lerDim = (w: string): {dim: Dim | null; campo?: string} => {
  const achado = DIMS.find(([re]) => re.test(w));
  if (achado) return {dim: achado[1]};
  if (CAMPOS.test(w)) return {dim: 'campo', campo: w.replace(/s$/, '').replace(/oe$/, 'ao')};
  return {dim: null};
};

/** Lê forma, "por X", valor e rótulos; devolve o texto que sobra para achar o alvo e o período. */
const ACENTO: Record<string, string> = {responsavel: 'responsável', predio: 'prédio', espaco: 'espaço', situacao: 'situação', mes: 'mês', regiao: 'região', servico: 'serviço', orgao: 'órgão'};
/** "lugares" → "lugar", "responsavel" → "responsável": como a palavra aparece no título */
const rotulo = (w: string) => SINGULAR[w] || ACENTO[w] || ((x: string) => ACENTO[x] || x)(w.replace(/oes$/, 'ao').replace(/res$/, 'r').replace(/s$/, ''));
const SINGULAR: Record<string, string> = {lugares: 'lugar', locais: 'local', localidades: 'localidade', predios: 'prédio', comunidades: 'comunidade', escolas: 'escola', unidades: 'unidade', setores: 'setor', fornecedores: 'fornecedor', empresas: 'empresa', responsaveis: 'responsável', equipes: 'equipe', espacos: 'espaço', grupos: 'grupo', tipos: 'tipo', bairros: 'bairro'};
export function lerGrafico(txt: string): PedidoGrafico {
  let n = ' ' + norm(txt) + ' ';
  const formas: Forma[] = [];
  const tem = (re: RegExp) => re.test(n);
  if (tem(/ (barras?|ranking|comparativo|histograma) /) && !tem(/ colunas /)) formas.push('barras');
  if (tem(/ colunas /)) formas.push('colunas');
  if (tem(/ (pizza|torta|rosca|donut|percentua(l|is)|porcentage[mn]s?) /)) formas.push('pizza');
  if (tem(/ (tabelas?|quadro|planilha|quantitativos?) /)) formas.push('tabela');
  if (tem(/ (linhas?|curvas?|tendencia|grafico de evolucao) /)) formas.unshift('linha'); // "gráfico de linha" (Ricardo, 14/12/2026)
  // "por X" / "de cada X" / "em cada X" / "separado por X"
  let dim: Dim | null = null, campo: string | undefined, dim2: Dim | null = null, campo2: string | undefined, palavra: string | undefined, palavra2: string | undefined, desconhecida: string | undefined;
  const m = n.match(/ (?:por|de cada|em cada|para cada|cada|separad[oa]s? por|dividid[oa]s? por|agrupad[oa]s? por|conforme)(?: (?:o|a|os|as|um|uma))? ([a-z]+)( [a-z]+)? /);
  if (m) {
    const w = m[1], r = lerDim(w);
    dim = r.dim; campo = r.campo;
    if (dim) {
      palavra = w;
      const ini = m.index!, fim = ini + m[0].length - 1; // m[0] termina num espaço
      let depois = ' ' + (m[2] ? m[2].trim() + ' ' : '') + n.slice(fim + 1);
      // segundo agrupamento: "por localidade e secretaria", "por lugar e por setor", "por secretaria e depois por local"
      const m2 = depois.match(/^ (?:e depois|e tambem|e dentro de cada|dentro de cada|e separad[oa]s?|e agrupad[oa]s?|separad[oa]s?|agrupad[oa]s?|dividid[oa]s?|e|depois|com|separando|agrupando)(?: (?:por|de cada|cada|pela|pelo|em))?(?: (?:o|a|os|as|sua|seu))? ([a-z]+) /);
      if (m2) { const r2 = lerDim(m2[1]); if (r2.dim && r2.dim !== dim) { dim2 = r2.dim; campo2 = r2.campo; palavra2 = m2[1]; depois = ' ' + depois.slice(m2[0].length); } }
      n = n.slice(0, ini) + depois;
    } else if (!NAO_DIM.test(w) && w.length > 3) desconhecida = w;
  }
  if (!dim && / (mes a mes|evolucao|ao longo d[oa]s? meses|por mes|mensal) /.test(n)) dim = 'mes';
  if (!dim && / (das|de todas as|entre as) secretarias /.test(n)) dim = 'secretaria';
  // "ranking dos lugares que mais gastam", "quais prédios gastam mais": o substantivo já diz como separar
  let tiraNome = '';
  if (!dim) { const m3 = n.match(/ (?:dos|das|os|as|quais|qual|entre os|entre as|nos|nas) (lugares|locais|localidades|predios|comunidades|escolas|unidades|setores|fornecedores|empresas|responsaveis|equipes|espacos|grupos|tipos|bairros) /); if (m3) { const r3 = lerDim(m3[1]); if (r3.dim) { dim = r3.dim; campo = r3.campo; palavra = SINGULAR[m3[1]] || m3[1]; tiraNome = m3[1]; } } }
  if (!dim && formas.includes('linha')) dim = 'mes'; // linha é a evolução no tempo
  const valor = / (valor(es)?|gastos?|gasto total|custos?|reais|quanto (custou|custaram|gastou|gastamos|pagamos|deu)|soma|somatorio|dinheiro|gastam|gastaram|gastou|gasta|custam|custaram|custa|consome|consomem) /.test(n);
  const femininas = / (demandas?|solicitac[a-z]*|ocorrencias?|requisic[a-z]*|contas?|faturas?) /.test(n);
  const atend = / atendid[oa]s? /.test(n), pend = / pendentes? /.test(n), late = / (atrasad[oa]s?|em atraso|vencid[oa]s?) /.test(n);
  const rot: Partial<Record<string, string>> = {};
  if (atend) rot.done = femininas ? 'Atendidas' : 'Atendidos';
  else if (/ resolvid[oa]s? /.test(n)) rot.done = femininas ? 'Resolvidas' : 'Resolvidos';
  if (pend) rot.pend = 'Pendentes';
  if (/ merece[mr]? atencao /.test(n)) rot.atencao = 'Merecem atenção';
  // "atendidas e pendentes" sem falar de atraso: duas fatias (pendentes inclui as atrasadas)
  const duas = (atend || / conclu[a-z]* /.test(n)) && pend && !late;
  // "só os pendentes" filtra; "atendidas e pendentes" é a divisão do gráfico, não um filtro
  const so = / (so|somente|apenas|unicamente) (?:(?:os|as|o|a|dos|das|do|da) )?(pendentes?|atrasad|vencid|conclu|atendid|em dia|pagas?|a pagar|abert|aguardando|em andamento)/.test(n);
  // tira as palavras do gráfico para não atrapalhar a procura do espaço
  let resto = n.replace(/ (quero|queria|gostaria|preciso|me|manda|mande|envia|envie|faz|faca|fazer|gera|gere|gerar|cria|crie|criar|monta|monte|montar|mostra|mostre|um|uma|uns|umas|o|a|os|as|com|de|do|da|dos|das|em|no|na|nos|nas|e|ou|por favor|pdf|relatorio|relatorios|personalizado|personalizada|grafico|graficos|barras?|colunas?|verticais|horizontais|pizza|torta|rosca|donut|tabelas?|quadro|planilha|formato|quantitativos?|quantidades?|qtd|numeros?|totais|total|geral|subtotais?|percentual|percentuais|porcentagem|porcentagens|ranking|comparativo|visual|linhas?|curvas?|tendencia|evolucao|mais|menos|gastam|gastaram|gasta|custam|custa|consome|consomem|quais|qual|cada|todos?|todas?|lancamentos?|demandas?|registros?|itens|que|quantos|quantas|mostrando|mostre|separando|separado|com os|sobre|referente|valor|valores|gastos?|custos?|reais|soma|incendio|merecem|merece|atencao|atendid[oa]s?|pendentes?|conclu[a-z]*|atrasad[oa]s?|em atraso|vencid[oa]s?|em dia|resolvid[oa]s?|aguardando|ate hoje|lugar|lugares|locais)(?= )/g, ' ');
  if (dim === 'secretaria') resto = resto.replace(/ secretarias? /g, ' ');
  if (tiraNome) resto = (' ' + resto + ' ').replace(' ' + tiraNome + ' ', ' ');
  resto = resto.replace(/\s+/g, ' ').trim();
  if (dim2 === 'secretaria' || dim === 'secretaria') resto = resto.replace(/ secretarias? /g, ' ');
  resto = resto.replace(/\s+/g, ' ').trim();
  return {formas, dim, campo, dim2, campo2, palavra, palavra2, desconhecida, valor, femininas, duas, rot, resto, so};
}

// ── cores calmas (docs/NEURO-UX.md): verde feito, azul aguardando, âmbar atenção, vermelho só para problema real ──
// tons médios: texto branco ou escuro sempre com bom contraste (o PDF escolhe a cor do texto pela luminância)
const VERDE: Serie['cor'] = [30, 128, 84], AZUL: Serie['cor'] = [52, 116, 178], AMBAR: Serie['cor'] = [230, 165, 50], CORAL: Serie['cor'] = [196, 74, 62], LARANJA: Serie['cor'] = [222, 120, 60];
// paleta para fatias de categorias (pizza por secretaria/local): tons de água e folha, sem vermelho
export const PALETA: Serie['cor'][] = [[30, 128, 84], [52, 116, 178], [22, 140, 150], [230, 165, 50], [118, 100, 186], [96, 168, 78], [190, 100, 150], [110, 140, 160], [176, 140, 80], [70, 110, 140]];
const MES_ABR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesLabel = (ym: string) => { const [y, m] = ym.split('-'); return m ? `${MES_ABR[Number(m) - 1]}/${y.slice(2)}` : ym; };
const ymRecife = (v: unknown) => { const t = Date.parse(String(v || '')); if (isNaN(t)) return ''; return new Date(t - 3 * 3600_000).toISOString().slice(0, 7); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CATEG: Rec = {educacao_rural: 'Educação · zona rural', educacao_sede: 'Educação · sede', transporte: 'Transporte', saude: 'Saúde'};
const prettyCat = (s: unknown) => { const t = String(s || '').trim(); return CATEG[t] || cap(t.replace(/_/g, ' ')) || 'Outros'; };

/** Lê de 1.000 em 1.000 (limite do banco por vez). */
async function ler(mk: () => any, max = 20000): Promise<Rec[]> {
  const out: Rec[] = [];
  for (let i = 0; i < max; i += 1000) {
    const {data, error} = await mk().range(i, Math.min(i + 999, max - 1));
    if (error) throw new Error('Não consegui ler os dados agora.');
    out.push(...(data || []));
    if ((data || []).length < 1000) break;
  }
  return out;
}

type Reg = {k: Partial<Record<Dim, string>>; pai?: Partial<Record<Dim, string>>; s: number; valor?: number};

const DIM_LABEL: Record<Dim, string> = {secretaria: 'secretaria', espaco: 'espaço', situacao: 'situação', mes: 'mês', responsavel: 'responsável', local: 'lugar', tipo: 'tipo', categoria: 'categoria', setor: 'setor', fornecedor: 'fornecedor', campo: 'campo'};

export type Resultado = {ok: true; dados: Dados} | {ok: false; motivo: 'nao_achei' | 'sem_acesso' | 'vazio' | 'agrupamento'; modulo?: string; palavra?: string; opcoes?: string[]};

/** Monta os números do gráfico com o acesso da pessoa (grupos já filtrados). */
export async function montarGrafico(db: any, grupos: Grupo[], txt: string, now = Date.now(), outraForma?: Forma[]): Promise<Resultado> {
  const pg = lerGrafico(txt);
  if (outraForma?.length) pg.formas = outraForma; // botões "ver em barras / pizza / tabela"
  // alvo, período e filtros: o mesmo entender() dos relatórios
  let e = pg.resto ? entender(pg.resto, grupos, false, now) : ({acao: 'nao_achei'} as const);
  if (e.acao === 'sem_acesso') return {ok: false, motivo: 'sem_acesso', modulo: e.modulo};
  let sel: Sel | null = null;
  if (e.acao === 'pronto') sel = e.sel;
  else if (e.acao === 'qual') sel = {sec: e.grupos[0].secId, grp: '#', per: e.per, f: e.f};
  // "os prédios que mais gastam": dinheiro sem área dita é das contas
  if (!sel && pg.valor && grupos.some(g => g.modulo === 'contas')) {
    const e2 = entender((pg.resto || '') + ' contas', grupos, false, now);
    if (e2.acao === 'pronto') { e = e2; sel = e2.sel; }
  }
  // sem área no pedido: todas as secretarias que a pessoa vê
  if (!sel && / extintor/.test(' ' + norm(txt))) return {ok: false, motivo: 'sem_acesso', modulo: 'extintores'};
  if (!sel) {
    if (!grupos.some(g => g.tipo === 'itens' && !ehModulo(g.secId))) return {ok: false, motivo: 'nao_achei'};
    sel = {sec: '*', grp: '*'};
  }
  const per = lerPeriodo(txt, now);
  const p = periodo(sel.per || per?.code || 'tudo', now)!;
  let gs = sel.grp === '#' && e.acao === 'qual' ? e.grupos : escolhidos(grupos, sel);
  if (!gs.length) return {ok: false, motivo: 'nao_achei'};
  // situação vira filtro só com "só/somente/apenas"
  const f: Filtro = {...(sel.f || {})};
  if (!pg.so) delete f.sit;
  delete f.subs; delete f.obs; delete f.aud;

  const ext = gs.some(g => g.id === EXTINTORES_ID), contas = !ext && gs.every(g => g.tipo === 'contas'), itens = !ext && !contas && gs.every(g => g.tipo === 'itens');
  const secs = [...new Set(gs.map(g => g.secName))];
  // "por <palavra>" que não é um agrupamento conhecido: pergunta em vez de entregar um gráfico errado
  if (pg.desconhecida && !pg.dim) return {ok: false, motivo: 'agrupamento', palavra: pg.desconhecida,
    opcoes: ext ? ['lugar', 'categoria', 'setor', 'tipo', 'situação'] : contas ? ['localidade', 'secretaria', 'tipo de conta', 'fornecedor', 'mês', 'situação'] : ['secretaria', 'espaço', 'mês', 'responsável', 'bairro', 'situação']};
  const hoje = hojeRecife(now);
  let series: Serie[], regs: Reg[] = [], unidade: [string, string], titulo0: string, escopo: string, area: string, tipoRel: string, semPeriodo = false;
  const notas: string[] = [];
  let campoLabel = 'campo';

  // dimensão padrão quando o pedido não diz "por X"
  let dim: Dim | null = pg.dim, dim2: Dim | null = pg.dim2 || null;
  const temPizza = pg.formas.includes('pizza');
  const fem = pg.femininas;

  if (ext) {
    // ── extintores (situação atual, de todos os lugares) ──
    semPeriodo = true;
    const rows = await ler(() => db.from('extintores').select('id,categoria,setor_responsavel,local_nome,local_tipo,placa,veiculo_modelo,tipo_extintor,agente_extintor,capacidade,unidade_capacidade,data_vencimento,status').order('local_nome'), 5000);
    series = [{k: 'ok', label: 'Em dia', cor: VERDE}, {k: 'atencao', label: pg.rot.atencao || 'Atenção', cor: AMBAR}, {k: 'venc', label: 'Vencidos', cor: CORAL}, {k: 'recarga', label: 'Para recarga', cor: LARANJA}];
    regs = rows.map(r => {
      const venc = String(r.data_vencimento || '').slice(0, 10), st = String(r.status || '');
      const s = st === 'vencido' || (venc && venc < hoje) ? 2 : st === 'necessita_recarga' ? 3 : st === 'atencao' ? 1 : 0;
      const local = r.placa ? `${String(r.local_nome || r.veiculo_modelo || 'Veículo').trim()} · ${r.placa}` : String(r.local_nome || r.local_tipo || 'Sem local').trim();
      const tipo = [r.tipo_extintor, r.agente_extintor, r.capacidade ? `${r.capacidade}${r.unidade_capacidade ? ' ' + r.unidade_capacidade : ''}` : ''].filter(Boolean).join(' · ') || 'Sem tipo';
      const categ = prettyCat(r.categoria);
      return {k: {local, tipo, categoria: categ, setor: String(r.setor_responsavel || '').trim() || 'Sem setor', espaco: categ, secretaria: categ, mes: ymRecife(venc ? venc + 'T12:00:00Z' : '')}, pai: {local: categ, tipo: '', setor: ''}, s};
    });
    if (f.busca) regs = regs.filter(r => [r.k.local, r.k.tipo, r.k.setor, r.k.categoria].some(v => norm(v).includes(norm(f.busca!))));
    if (f.sit && pg.so) regs = regs.filter(r => (f.sit === 'done' ? r.s === 0 : f.sit === 'late' ? r.s >= 2 : r.s > 0));
    if (!dim || dim === 'espaco' || dim === 'secretaria') dim = temPizza && !pg.dim ? 'situacao' : pg.dim === 'espaco' || pg.dim === 'secretaria' ? 'categoria' : 'local';
    unidade = ['extintor', 'extintores']; titulo0 = 'Extintores'; escopo = 'Controle de Extintores'; area = 'CONTROLE DE EXTINTORES'; tipoRel = 'RELATÓRIO DE EXTINTORES';
  } else if (contas) {
    // ── contas: usa o mesmo relatório de contas (mesmas regras de mês, tipo, local e situação) ──
    const r = await montar(db, gs, p, now, f);
    series = [{k: 'done', label: 'Pagas', cor: VERDE}, {k: 'pend', label: 'A pagar', cor: AZUL}, {k: 'late', label: 'Vencidas', cor: CORAL}];
    const nomeG = new Map(gs.map(g => [g.id, g.name]));
    // No cadastro de contas, o item é a secretaria/setor (SECRETARIAS, ESCOLAS, UNIDADES DE SAÚDE…) e o subitem é o lugar
    // (o prédio, a unidade, a localidade). O relatório junta os dois no nome: "SETOR · LUGAR".
    regs = r.linhas.map((l, i) => {
      const b = r.bruto?.[i] || {}, e2 = extraOf(b);
      const partes = l.nome.split(' · '), setor = partes[0] || 'Sem secretaria', local = partes.length > 1 ? partes.slice(1).join(' · ') : setor;
      const mm = String(l.criado || '').match(/^(\d{1,2})\/(\d{4})$/);
      const k: Partial<Record<Dim, string>> = {local, setor, secretaria: setor, categoria: setor, tipo: l.campos[0] || 'Sem tipo', fornecedor: l.campos[1] || 'Sem fornecedor', espaco: String(nomeG.get(b.atividade_id) || l.grupo || ''), mes: mm ? `${mm[2]}-${mm[1].padStart(2, '0')}` : String(e2.data_vencimento || '').slice(0, 7)};
      return {k, s: l.concluido ? 0 : l.tom === 'late' ? 2 : 1, valor: Number(b.valor) || 0};
    });
    // "localidade", "comunidade", "distrito"… numa conta é o lugar; "categoria" e "secretaria" são o setor
    const paraConta = (d: Dim | null, w?: string): Dim | null => d === 'campo' ? (w && LOCALIDADE.test(norm(w)) ? 'local' : 'local') : d === 'categoria' || d === 'secretaria' ? 'setor' : d === 'responsavel' ? null : d;
    if (pg.dim === 'campo' && !LOCALIDADE.test(norm(pg.palavra || ''))) notas.push(`As contas não têm o campo "${pg.palavra}": mostrei por lugar.`);
    dim = paraConta(dim, pg.palavra); dim2 = paraConta(dim2, pg.palavra2);
    if (r.cortados) notas.push('Muitas contas: o gráfico considera as 3.000 primeiras. Peça um período menor para ver todas.');
    // um tipo só ("contas de água"): separar por tipo daria uma barra só; vai por lugar
    if (!dim) dim = temPizza ? (pg.valor && !f.tipo ? 'tipo' : 'situacao') : f.tipo || !(p.code === 'tudo' || !p.from) ? 'local' : 'tipo';
    if (dim === 'tipo' && f.tipo && !pg.dim) dim = 'local';
    unidade = ['conta', 'contas']; titulo0 = pg.valor ? 'Valor das contas' : 'Contas'; escopo = r.titulo === 'Controle de Contas' ? (r.secretaria || 'Contas') : r.titulo; area = 'CONTROLE DE CONTAS'; tipoRel = 'RELATÓRIO DE CONTAS';
  } else if (itens) {
    // ── lançamentos (demandas e áreas com lançamentos) ──
    const ids = gs.map(g => g.id), byId = new Map(gs.map(g => [g.id, g]));
    const libM = tudoDaMulher(gs); // Secretaria da Mulher para quem tem acesso: campos pessoais também contam
    const {desde, ate} = limitesUtc(p);
    const precisaExtra = dim === 'campo' || !!f.busca || !!(f.campo && f.valor);
    const cols = 'id,atividade_id,status,concluded,deadline_date,created_at,responsaveis' + (precisaExtra ? ',description,observacao,extra_fields' : '');
    const rows: Rec[] = [];
    for (let i = 0; i < ids.length; i += 150) {
      const l = ids.slice(i, i + 150);
      rows.push(...await ler(() => { let q = db.from('items').select(cols).in('atividade_id', l); if (desde) q = q.gte('created_at', desde); if (ate) q = q.lt('created_at', ate); return q.order('created_at', {ascending: true}); }, 30000));
    }
    // campo do formulário pedido ("por bairro"): acha o nome real do campo nos formulários desses espaços
    let campoNome = '';
    if (dim === 'campo' && pg.campo) {
      const {data: tpl} = await db.from('field_templates').select('field_name').in('atividade_id', ids.slice(0, 150)).limit(2000);
      const alvo = norm(pg.campo);
      const nomes = [...new Set((tpl || []).map((t: Rec) => String(t.field_name || '').trim()).filter((x: string) => x && !campoInterno(x) && !isSensivel(x, libM)))] as string[];
      campoNome = nomes.find(x => norm(x) === alvo) || nomes.find(x => norm(x).startsWith(alvo)) || nomes.find(x => norm(x).includes(alvo)) || '';
      if (!campoNome) {
        // sem formulário com esse nome: procura nas chaves gravadas nos lançamentos
        const chaves = new Map<string, number>();
        for (const r of rows.slice(0, 3000)) for (const k of Object.keys(extraOf(r))) if (norm(k).includes(alvo) && !campoInterno(k) && !isSensivel(k, libM)) chaves.set(k, (chaves.get(k) || 0) + 1);
        campoNome = [...chaves.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      }
      if (!campoNome) { notas.push(`Não achei o campo "${pg.campo}" nos formulários: mostrei por espaço.`); dim = 'espaco'; }
    }
    const busca = f.busca ? norm(f.busca) : '', resp = f.resp ? norm(f.resp) : '';
    series = pg.duas
      ? [{k: 'done', label: pg.rot.done || (fem ? 'Concluídas' : 'Concluídos'), cor: VERDE}, {k: 'pend', label: pg.rot.pend || 'Pendentes', cor: AZUL}]
      : [{k: 'done', label: pg.rot.done || (fem ? 'Concluídas' : 'Concluídos'), cor: VERDE}, {k: 'pend', label: pg.rot.pend || 'Aguardando', cor: AZUL}, {k: 'late', label: fem ? 'Atrasadas' : 'Atrasados', cor: CORAL}];
    for (const r of rows) {
      const ef = precisaExtra ? extraOf(r) : {};
      if (busca && ![r.description, r.observacao, r.responsaveis, ...Object.entries(ef).filter(([k, v]) => !isSensivel(k, libM) && typeof v !== 'object').map(([, v]) => v)].some(t => norm(t).includes(busca))) continue;
      if (resp && !norm(r.responsaveis).includes(resp)) continue;
      if (f.campo && f.valor && !norm(val(ef, f.campo)).includes(norm(f.valor))) continue;
      const s0 = situacao(r, hoje), s = Number(r.concluded) === 1 ? 0 : s0.tom === 'late' ? 2 : 1;
      if (f.sit && pg.so && !(f.sit === 'done' ? s === 0 : f.sit === 'late' ? s === 2 : f.sit === 'doing' ? s0.tom === 'doing' : s > 0)) continue;
      const g = byId.get(r.atividade_id)!;
      const respNome = semFone(r.responsaveis).split(/[,;/]| e /)[0]?.trim().toUpperCase() || 'Sem responsável';
      regs.push({k: {secretaria: ehModulo(g.secId) ? g.secName : g.secName.replace(/^SECRETARIA (MUNICIPAL )?(DE |DA |DO |DOS |DAS )?/i, ''), espaco: g.name, mes: ymRecife(r.created_at), responsavel: respNome || 'Sem responsável', campo: campoNome ? (val(ef, campoNome).trim().toUpperCase() || 'Não informado') : ''},
        pai: {espaco: secs.length > 1 ? g.secName.replace(/^SECRETARIA (MUNICIPAL )?(DE |DA |DO |DOS |DAS )?/i, '') : ''}, s: pg.duas && s === 2 ? 1 : s});
    }
    if (!dim) dim = temPizza ? 'situacao' : secs.length > 1 ? 'secretaria' : gs.length > 1 ? 'espaco' : (p.from ? 'situacao' : 'mes');
    if ((dim === 'local' || dim === 'tipo' || dim === 'categoria' || dim === 'setor' || dim === 'fornecedor') && !campoNome) {
      // "por local" num espaço de demandas: tenta um campo com esse nome; senão, por espaço
      dim = secs.length > 1 ? 'secretaria' : 'espaco'; notas.push('Esse agrupamento é de contas ou extintores; aqui mostrei por ' + DIM_LABEL[dim] + '.');
    }
    const um = gs.length === 1;
    unidade = fem ? ['demanda', 'demandas'] : ['lançamento', 'lançamentos']; titulo0 = fem ? 'Demandas' : 'Lançamentos';
    escopo = um && sel.grp !== '*' ? gs[0].name : secs.length === 1 ? secs[0] : 'Todas as secretarias';
    area = secs.length === 1 ? secs[0] : ''; tipoRel = 'RELATÓRIO DE DEMANDAS';
    if (campoNome) campoLabel = campoNome.toLowerCase();
  } else {
    // ── estoque, requisições e outras áreas: pelo relatório comum ──
    const r = await montar(db, gs, p, now, f);
    series = [{k: 'done', label: cap(r.rot.done), cor: VERDE}, {k: 'pend', label: cap(r.rot.pend), cor: AZUL}, {k: 'late', label: cap(r.rot.late), cor: CORAL}];
    regs = r.linhas.map(l => {
      const m2 = String(l.criado || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      return {k: {espaco: l.grupo, secretaria: l.grupo, mes: m2 ? `${m2[3]}-${m2[2]}` : '', local: l.campos[2] || l.grupo, tipo: l.situacao}, s: l.concluido ? 0 : l.tom === 'late' ? 2 : 1};
    });
    if (!dim) dim = temPizza ? 'situacao' : 'espaco';
    unidade = [r.rot.um, r.rot.itens]; titulo0 = cap(r.rot.itens); escopo = r.titulo; area = r.secretaria.toUpperCase(); tipoRel = 'RELATÓRIO DE ' + r.secretaria.toUpperCase();
  }

  // ── agrupa ──
  const D = dim!, nS = series.length;
  // segundo agrupamento ("por localidade e secretaria"): vira o bloco/subtotal de cada linha
  let D2: Dim | null = dim2 && dim2 !== D && D !== 'situacao' && D !== 'mes' ? dim2 : null;
  if (D2 && !regs.some(r => r.k[D2!])) { notas.push(`Não há ${DIM_LABEL[D2]} nesses registros para separar; mostrei só por ${D === 'campo' ? campoLabel : DIM_LABEL[D]}.`); D2 = null; }
  const mapa = new Map<string, Cat>();
  let valorTotal = 0;
  const somaSeries = new Array(nS).fill(0);
  for (const r of regs) {
    somaSeries[r.s]++; valorTotal += r.valor || 0;
    if (D === 'situacao') continue;
    const nome = String(r.k[D] || '').trim() || (D === 'mes' ? 'Sem data' : 'Não informado');
    const pai = D2 ? String(r.k[D2] || '').trim() || 'Não informado' : r.pai?.[D] || undefined;
    const chave = D2 ? pai + '\u0000' + nome : nome;
    const c = mapa.get(chave) || {nome, pai, v: new Array(nS).fill(0), total: 0, valor: 0};
    c.v[r.s]++; c.total++; c.valor! += r.valor || 0;
    mapa.set(chave, c);
  }
  let cats: Cat[];
  if (D === 'situacao') {
    cats = series.map((s, i) => { const v = new Array(nS).fill(0); v[i] = somaSeries[i]; const valor = regs.filter(r => r.s === i).reduce((a, r) => a + (r.valor || 0), 0); return {nome: s.label, v, total: somaSeries[i], valor}; });
  } else {
    cats = [...mapa.values()];
    const medida = (c: Cat) => (pg.valor && contas ? c.valor || 0 : c.total);
    if (D === 'mes') cats.sort((a, b) => a.nome.localeCompare(b.nome)).forEach(c => { if (/^\d{4}-\d{2}$/.test(c.nome)) c.nome = mesLabel(c.nome); });
    else if (cats.some(c => c.pai) && new Set(cats.map(c => c.pai)).size > 1) {
      // com subtotais: grupos (pai) pelo total, e dentro de cada um, do maior para o menor
      const tp = new Map<string, number>(); cats.forEach(c => tp.set(c.pai || '', (tp.get(c.pai || '') || 0) + medida(c)));
      cats.sort((a, b) => (tp.get(b.pai || '')! - tp.get(a.pai || '')!) || String(a.pai).localeCompare(String(b.pai)) || medida(b) - medida(a) || a.nome.localeCompare(b.nome));
    } else { cats.forEach(c => delete c.pai); cats.sort((a, b) => medida(b) - medida(a) || a.nome.localeCompare(b.nome)); }
  }
  // séries que nunca aparecem saem da legenda (ex.: nenhum extintor em atenção)
  const usadas = series.map((_, i) => somaSeries[i] > 0);
  const manter = usadas.some(Boolean) ? usadas : series.map(() => true);
  if (!ext) manter[0] = true; // concluídos/pagos ficam sempre (0% também é informação)
  const idx = series.map((_, i) => i).filter(i => manter[i]);
  series = idx.map(i => series[i]);
  cats = cats.map(c => ({...c, v: idx.map(i => c.v[i])})).filter(c => D !== 'situacao' || c.total > 0 || idx.length <= 3);
  const somaS = idx.map(i => somaSeries[i]);

  const total = regs.length;
  let formas = pg.formas.length ? pg.formas : [];
  if (!formas.length) formas = D === 'situacao' ? ['pizza', 'tabela'] : D === 'mes' ? ['colunas', 'tabela'] : ext ? ['tabela'] : ['barras', 'tabela'];
  // a tabela com os números entra sempre (é o "quantitativo" do gráfico), menos quando já é só tabela
  if (!formas.includes('tabela')) formas.push('tabela');
  // o rótulo repete a palavra do pedido ("localidade", "secretaria") quando ela é a mesma coisa
  const palavraDe = (dd: Dim, w?: string, pd?: Dim | null) => (w && pd && (pd === dd || (pd === 'campo' && dd === 'local') || (pd === 'secretaria' && dd === 'setor') || (pd === 'categoria' && dd === 'setor')) ? rotulo(w) : '');
  const dimLabel = D === 'campo' ? campoLabel : (palavraDe(D, pg.palavra, pg.dim) || DIM_LABEL[D]) + (D2 ? ` e ${palavraDe(D2, pg.palavra2, pg.dim2) || DIM_LABEL[D2]}` : '');
  const titulo = D === 'situacao' ? `${titulo0} · ${series.map(s => s.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1')}` : `${titulo0} por ${dimLabel}`;
  const filtros = [f.resp ? `Responsável: ${f.resp.toUpperCase()}` : '', f.busca ? `Com “${f.busca}”` : '', f.campo && f.valor ? `${f.campo}: “${f.valor}”` : '', f.tipo && contas ? `Tipo: ${f.tipo}` : '', f.sit && pg.so ? `Só ${series.find(s => s.k === (f.sit === 'late' ? 'late' : f.sit === 'done' ? 'done' : 'pend'))?.label.toLowerCase() || ''}` : ''].filter(Boolean).join(' · ');
  if (pg.duas && !ext) notas.push(`${series[1]?.label || 'Pendentes'} inclui as que passaram do prazo.`);
  return {ok: true, dados: {titulo, escopo, area, tipoRel, periodo: semPeriodo ? {...p, label: 'Situação atual'} : p, semPeriodo: semPeriodo || !p.from, dimLabel, dim: D, formas,
    series, cats, total, somaSeries: somaS, valor: pg.valor && contas, valorTotal, unidade, filtros, notas, grupos: gs.length}};
}

const fmtN = (n: number) => n.toLocaleString('pt-BR');
export const qtdSerie = (n: number, label: string) => qtdTxt(n, label.toLowerCase()).replace(/^1 merecem/, '1 merece').replace(/^\d+/, n.toLocaleString('pt-BR'));
export const fmtPct = (a: number, b: number) => (b ? (Math.round((a / b) * 1000) / 10).toLocaleString('pt-BR', {minimumFractionDigits: 0, maximumFractionDigits: 1}) : '0') + '%';
const qt = (n: number, u: [string, string]) => `${fmtN(n)} ${n === 1 ? u[0] : u[1]}`;

/** Frase humana da situação (vai no PDF e na mensagem). */
export function fraseGrafico(d: Dados) {
  if (!d.total) return `Nenhum registro encontrado ${d.semPeriodo ? 'agora' : 'neste período'}.`;
  const partes = d.series.map((s, i) => d.somaSeries[i] ? `${qtdTxt(d.somaSeries[i], s.label.toLowerCase()).replace(/^\d+/, fmtN(d.somaSeries[i]))} (${fmtPct(d.somaSeries[i], d.total)})` : '').filter(Boolean);
  const lista = partes.length > 1 ? partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1] : partes[0] || '';
  const valor = d.valor && d.valorTotal ? `, somando ${reais(d.valorTotal)}` : '';
  return `${qt(d.total, d.unidade)} no total${valor}: ${lista}.`;
}

const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
/** Legenda curta do PDF no Telegram: título, período e os 3 maiores. */
export function legendaGrafico(d: Dados) {
  const L = [`📊 <b>${esc(cut(d.titulo, 90))}</b>`, `📍 ${esc(cut(d.escopo, 80))} · 🗓️ ${esc(d.periodo.label)}${d.filtros ? `\n🔎 ${esc(cut(d.filtros, 120))}` : ''}`, '', esc(fraseGrafico(d))];
  if (d.dim !== 'situacao' && d.cats.length > 1) {
    const top = d.cats.filter(c => !c.pai || true).slice().sort((a, b) => (d.valor ? (b.valor || 0) - (a.valor || 0) : b.total - a.total)).slice(0, 3);
    L.push('', `🏅 <b>Maiores</b>`);
    top.forEach((c, i) => L.push(`${['1º', '2º', '3º'][i]} ${esc(cut(c.nome, 40))}: ${d.valor ? reais(c.valor || 0) : qt(c.total, d.unidade)}`));
  }
  for (const n of d.notas) L.push('', `ℹ️ ${esc(n)}`);
  return L.join('\n').slice(0, 1000);
}

export const nomeArquivoGrafico = (d: Dados) => `Grafico_${d.titulo}_${d.escopo}_${d.periodo.curto || ''}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 90) + '.pdf';
export {MODULOS};
