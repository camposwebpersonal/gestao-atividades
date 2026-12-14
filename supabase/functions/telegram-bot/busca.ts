// Busca em tudo pelo PEPE do Telegram (pedido do Ricardo, 13/12/2026): "qualquer coisa que eu digitar na conversa
// ele já mostrar imediatamente … seja ele lançamento seja ele área seja o que for".
// Mesma regra do Pepe do site (js/ajuda-robo.js → busca do topo): todas as palavras precisam aparecer, sem diferença
// de acento ou maiúscula, só nos espaços que o login da pessoa vê (meus(dest)). Campos sensíveis (telefone, CPF…)
// não entram na busca nem na resposta, e números de telefone saem do texto mostrado.
import {extraOf, isSensivel, semFone, campoInterno, EXTINTORES_ID, type Grupo} from './relatorio.ts';

type Rec = Record<string, any>;
export type Achado = {tipo: string; id: string; grupo: string; titulo: string; campo: string; trecho: string; concluido: boolean; pai?: string; peso: number; extra?: string};
export type Busca = {termo: string; espacos: Grupo[]; lancamentos: Achado[]; outros: Achado[]; total: number; parecidas?: string[]; corrigido?: {de: string; para: string; tipo: 'digitacao' | 'outra'}};
/** Uma linha que o banco achou (pms_busca_geral): de que tabela veio e a linha inteira. */
export type Linha = {fonte: string; row: Rec};

export const dobra = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Palavras que não ajudam a achar nada ("de", "da", "o") ficam de fora; o resto precisa aparecer.
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'por', 'pra', 'para', 'com', 'me', 'mostra', 'mostre', 'procura', 'procure', 'buscar', 'busca', 'achar', 'ache', 'onde', 'tem', 'quem']);
export const termos = (q: string) => [...new Set(dobra(q).split(' ').filter(w => w && !VAZIAS.has(w)))];

const TEXTO_CAMPO: [string, string][] = [['description', 'Nome'], ['observacao', 'Observação'], ['responsaveis', 'Responsáveis']];
const rotulo = (k: string) => String(k).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
const INTERNO = /^(show_|item_show_|sub_show_|default_|geo_location$|pipa_|attendance|audit|order|sort|layout|view_|cover|resp_url|color$|icon$|_)/i;

/** Campos legíveis de um registro (sem os sensíveis), na ordem em que aparecem no site. */
export function campos(r: Rec, liberado = false): {label: string; valor: string}[] {
  const out: {label: string; valor: string}[] = [];
  const push = (label: string, v: unknown) => {
    if (v == null || typeof v === 'boolean' || typeof v === 'object') return;
    const t = semFone(v);
    if (t) out.push({label, valor: t});
  };
  for (const [k, l] of TEXTO_CAMPO) push(l, r[k]);
  for (const [k, v] of Object.entries(extraOf(r))) if (!INTERNO.test(k) && !campoInterno(k) && !isSensivel(k, liberado) && !/^https?:\/\//i.test(String(v))) push(rotulo(k), v);
  return out;
}

/** Trecho em volta da palavra, com ela em negrito (HTML do Telegram). */
export function trecho(valor: string, ts: string[], raio = 40) {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // posição de cada letra do texto original no texto sem acento (mesmo tamanho: NFD remove só as marcas)
  const base = [...valor].map(c => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || ' ').join('');
  const marcas: [number, number][] = [];
  for (const t of ts) { let i = 0, p; while ((p = base.indexOf(t, i)) !== -1) { marcas.push([p, p + t.length]); i = p + t.length; } }
  marcas.sort((a, b) => a[0] - b[0]);
  const chars = [...valor];
  const ini = marcas.length ? Math.max(0, marcas[0][0] - raio) : 0, fim = Math.min(chars.length, (marcas.length ? marcas[0][0] : 0) + raio * 2);
  let html = '', aberto = false;
  for (let i = ini; i < fim; i++) {
    const dentro = marcas.some(([a, b]) => i >= a && i < b);
    if (dentro && !aberto) { html += '<b>'; aberto = true; }
    if (!dentro && aberto) { html += '</b>'; aberto = false; }
    html += esc(chars[i]);
  }
  if (aberto) html += '</b>';
  return (ini > 0 ? '…' : '') + html.trim() + (fim < chars.length ? '…' : '');
}

const feito = (r: Rec) => Number(r.concluded) === 1 || r.concluded === true || dobra(r.status) === 'concluido' || dobra(r.status) === 'executado';

// Onde cada tabela aparece na resposta. Tabela nova (com espaço) cai em "Outros registros" sozinha.
export const FONTES: Record<string, {rotulo: string; icone: string}> = {
  contatos: {rotulo: 'Contato', icone: '☎️'}, responsaveis: {rotulo: 'Responsável', icone: '👤'}, secretarias: {rotulo: 'Secretaria', icone: '🏛️'},
  water_collection_points: {rotulo: 'Captação de água', icone: '💧'}, extintores: {rotulo: 'Extintor', icone: '🧯'}, plano_itens: {rotulo: 'Plano anual', icone: '🎯'},
  contas: {rotulo: 'Conta', icone: '💰'}, anexos: {rotulo: 'Anexo', icone: '📎'}, estoque: {rotulo: 'Estoque', icone: '📦'}, requisicoes: {rotulo: 'Requisição', icone: '📦'},
  galeria: {rotulo: 'Foto', icone: '📷'}, chamados: {rotulo: 'Chamado', icone: '📞'},
};
const NOME_CAMPO: Record<string, string> = {description: 'Nome', nome: 'Nome', name: 'Nome', titulo: 'Título', observacao: 'Observação', observacoes: 'Observações',
  responsaveis: 'Responsáveis', cargo: 'Cargo', setor: 'Setor', descricao: 'Descrição', meta: 'Meta', parceiras: 'Parceiras', produto: 'Produto', destino: 'Destino',
  origem: 'Origem', local_nome: 'Local', locality: 'Localidade', reference: 'Referência', setor_responsavel: 'Setor', inventory_code: 'Código', numero: 'Número', notas: 'Notas', local: 'Local'};
const TITULO = ['description', 'nome', 'name', 'titulo', 'produto', 'local_nome', 'inventory_code', 'numero'];
// Chaves que nunca entram (técnicas, links, senha, documentos internos).
const TECNICO = /^(id|.*_id|.*_url|url|path|sha256|mime|tamanho|token|pin_hash|pin_falhas|senha|password.*|conteudo|photos|latitude|longitude|accuracy.*|created_by.*|updated_by.*|audit_.*|sync_at|created_at|updated_at|order_num|extra_fields|concluded|auto_concluded|status_por.*|status_em|active|valor|fator|qtd_base|quantidade|preco_unitario|valor_total|ordem|ano|mes|_ano|codigo|is_representative|visits|.*_date|data.*|start_date|end_date|deadline_date|captured_at)$/;

/** Campos legíveis de qualquer tabela (sem os técnicos e os sensíveis). */
export function camposGerais(r: Rec, liberado = false): {label: string; valor: string}[] {
  const out: {label: string; valor: string}[] = [];
  for (const [k, v] of Object.entries(r)) {
    if (v == null || typeof v === 'object' || typeof v === 'boolean' || TECNICO.test(k) || isSensivel(k, liberado)) continue;
    const t = semFone(v);
    if (t && !/^https?:\/\//i.test(t)) out.push({label: NOME_CAMPO[k] || rotulo(k), valor: t});
  }
  for (const [k, v] of Object.entries(extraOf(r))) if (!INTERNO.test(k) && !campoInterno(k) && !isSensivel(k, liberado) && !/^https?:\/\//i.test(String(v)) && v != null && typeof v !== 'object') {
    const t = semFone(v); if (t) out.push({label: rotulo(k), valor: t});
  }
  return out;
}

/** Peso da busca: nome igual ao que foi digitado primeiro, depois nome com tudo, depois outro campo; pendentes antes. */
export function peso(titulo: string, ts: string[], pendente: boolean) {
  const t = dobra(titulo), frase = ts.join(' ');
  return (t === frase ? 100 : t.startsWith(frase) ? 90 : t.includes(frase) ? 80 : ts.every(w => t.includes(w)) ? 60 + Math.round(10 * Math.min(1, ts.join('').length / (t.replace(/ /g, '').length || 1))) : 30) + (pendente ? 1 : 0);
}

/** Procura em espaços e em todas as linhas que o banco trouxe. Puro (testado em tests/telegram-busca.test.mjs). */
export function achar(q: string, grupos: Grupo[], itens: Rec[], subs: Rec[], outras: Linha[] = []): Busca {
  const ts = termos(q);
  const vazio: Busca = {termo: q, espacos: [], lancamentos: [], outros: [], total: 0};
  if (!ts.length || ts.every(t => t.length < 2)) return vazio;
  const tem = (txt: string) => ts.every(t => txt.includes(t));
  const ids = new Map(grupos.map(g => [g.id, g]));
  const espacos = grupos.filter(g => tem(dobra(`${g.name} ${g.secName}`)))
    .sort((a, b) => peso(b.name, ts, true) - peso(a.name, ts, true));
  const nomeItem = new Map(itens.map(i => [String(i.id), String(i.description || '')]));
  const achados = (r: Rec, tipo: string, cs: {label: string; valor: string}[], g: Grupo | undefined, pai?: string, extra?: string): Achado | null => {
    if (!tem(dobra(cs.map(c => c.valor).join(' ') + ' ' + (g?.name || '')))) return null;
    // o campo que mostra a palavra: o que tem mais termos (o nome primeiro, em empate)
    let melhor = cs[0], n = -1;
    for (const c of cs) { const d = dobra(c.valor), k = ts.filter(t => d.includes(t)).length; if (k > n) { melhor = c; n = k; } }
    const tk = TITULO.find(k => r[k] != null && String(r[k]).trim());
    const titulo = semFone(tk ? String(r[tk]).trim() : '') || (tipo === 'subitem' ? 'Subitem sem nome' : 'Sem nome');
    const noNome = melhor && melhor.label === 'Nome';
    return {tipo, id: String(r.id), grupo: g?.id || '', titulo, campo: melhor && !noNome && n > 0 ? melhor.label : '',
      trecho: melhor && !noNome && n > 0 ? trecho(melhor.valor, ts) : '', concluido: feito(r), pai, extra, peso: peso(titulo, ts, !feito(r))};
  };
  const lancamentos: Achado[] = [], outros: Achado[] = [];
  const vistos = new Set<string>();
  const olhar = (r: Rec, tipo: 'item' | 'subitem') => {
    const g = ids.get(String(r.atividade_id));
    if (!g || vistos.has(tipo + r.id)) return;
    vistos.add(tipo + r.id);
    const a = achados(r, tipo, campos(r, !!g.mulher), g, tipo === 'subitem' ? nomeItem.get(String(r.item_id)) : undefined);
    if (a) lancamentos.push(a);
  };
  itens.forEach(r => olhar(r, 'item'));
  subs.forEach(r => olhar(r, 'subitem'));
  for (const {fonte, row} of outras) {
    if (fonte === 'items' || fonte === 'subitems') { olhar(row, fonte === 'items' ? 'item' : 'subitem'); continue; }
    if (vistos.has(fonte + row.id)) continue;
    vistos.add(fonte + row.id);
    let g: Grupo | undefined;
    if ('atividade_id' in row) { g = ids.get(String(row.atividade_id)); if (!g) continue; }
    if (fonte === 'extintores') g = ids.get(EXTINTORES_ID);
    const extra = fonte === 'plano_itens' && row._ano ? `Plano ${row._ano}` : fonte === 'contatos' || fonte === 'responsaveis' ? [row.cargo, row.setor].filter(Boolean).map(semFone).join(' · ') : undefined;
    const a = achados(row, fonte, camposGerais(row, !!g?.mulher), g, undefined, extra || undefined);
    if (a) outros.push(a);
  }
  const ordem = (a: Achado, b: Achado) => b.peso - a.peso;
  lancamentos.sort(ordem); outros.sort(ordem);
  return {termo: q, espacos, lancamentos, outros, total: espacos.length + lancamentos.length + outros.length};
}

/** Busca no banco em tudo o que o login vê (pms_busca_geral). opts: Telegram ligado ao site, secretarias do plano anual. */
export async function buscar(db: any, grupos: Grupo[], q: string, opts: {globais?: boolean; secretarias?: string[]} = {}): Promise<Busca> {
  const ts = termos(q);
  if (!ts.length || ts.every(t => t.length < 2)) return {termo: q, espacos: [], lancamentos: [], outros: [], total: 0};
  const ids = grupos.map(g => g.id).filter(id => id !== EXTINTORES_ID);
  const {data, error} = await db.rpc('pms_busca_geral', {p_grupos: ids, p_termos: ts, p_globais: !!opts.globais,
    p_extintores: grupos.some(g => g.id === EXTINTORES_ID), p_secretarias: opts.secretarias || [], p_limite: 300});
  if (error) throw new Error('busca: ' + error.message);
  const b = achar(q, grupos, [], [], (data || []) as Linha[]);
  if (!b.total) {
    const {data: sug} = await db.rpc('pms_busca_parecidas', {p_grupos: ids, p_termos: ts, p_globais: !!opts.globais});
    b.parecidas = parecidas(ts, sug || {});
    // Pepe esperto (Ricardo, 14/12/2026): "postez" já procura "postes"; se nada, tenta o singular/plural e sinônimos.
    const tentativas: [string, 'digitacao' | 'outra'][] = [...b.parecidas.slice(0, 2).map(p => [p, 'digitacao'] as [string, 'digitacao']), ...outrasFormas(q).map(f => [f, 'outra'] as [string, 'outra'])];
    for (const [alt, tipo] of tentativas.slice(0, 5)) {
      const {data: d2, error: e2} = await db.rpc('pms_busca_geral', {p_grupos: ids, p_termos: termos(alt), p_globais: !!opts.globais,
        p_extintores: grupos.some(g => g.id === EXTINTORES_ID), p_secretarias: opts.secretarias || [], p_limite: 300});
      if (e2) break;
      const b2 = achar(alt, grupos, [], [], (d2 || []) as Linha[]);
      if (b2.total) return {...b2, corrigido: {de: q, para: alt, tipo}};
    }
  }
  return b;
}

// Palavras do dia a dia que querem dizer a mesma coisa no site (iguais às do Pepe do site, js/ajuda-robo.js).
export const SINONIMOS: Record<string, string[]> = {luz: ['iluminacao', 'luminaria', 'lampada'], luzes: ['iluminacao', 'luminaria'], lampada: ['luminaria', 'iluminacao'], lampadas: ['luminaria', 'iluminacao'],
  iluminacao: ['luminaria', 'lampada'], luminaria: ['iluminacao', 'lampada'], buraco: ['pavimentacao', 'calcamento'], asfalto: ['pavimentacao'], lixo: ['limpeza', 'coleta'],
  entulho: ['limpeza'], agua: ['abastecimento', 'pipa'], carro: ['veiculo'], carros: ['veiculos'], remedio: ['medicamento'], remedios: ['medicamentos'], escola: ['educacao', 'creche'],
  colegio: ['escola'], posto: ['saude', 'ubs'], medico: ['saude'], funcionario: ['servidor', 'efetivo'], funcionarios: ['servidores', 'efetivos'], estrada: ['estradas', 'via'], energia: ['luz', 'neoenergia'],
  conta: ['contas', 'fatura'], boleto: ['fatura', 'conta'], fatura: ['conta', 'contas'], cano: ['encanamento', 'agua'], vazamento: ['agua', 'encanamento']};
export const singular = (w: string) => w.length > 4 ? w.replace(/oes$/, 'ao').replace(/aes$/, 'ao').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/(?<=[aeiou])s$/, '') : w;
/** Outras formas de dizer o mesmo, na ordem em que vale tentar: singular/plural, depois sinônimos. */
export function outrasFormas(q: string) {
  const ws = dobra(q).split(' ').filter(Boolean), out: string[] = [];
  const sing = ws.map(singular).join(' ');
  if (sing !== ws.join(' ')) out.push(sing);
  ws.forEach((w, i) => (SINONIMOS[w] || SINONIMOS[singular(w)] || []).forEach(s => out.push(ws.map((x, j) => (j === i ? s : x)).join(' '))));
  return [...new Set(out)].slice(0, 6);
}

/** Monta até 3 frases parecidas trocando cada palavra pela grafia mais próxima que existe no site. */
export function parecidas(ts: string[], sug: Record<string, string[]>) {
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    let mudou = false;
    const f = ts.map(t => { const s = (sug[t] || [])[i] ?? (sug[t] || [])[0]; if (s && s !== t) { mudou = true; return s; } return t; });
    const frase = f.join(' ');
    if (mudou && !out.includes(frase) && frase !== ts.join(' ')) out.push(frase);
  }
  return out;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const escH = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const corta = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const ONDE = 'lançamentos, subitens, espaços, pessoas e contatos, responsáveis, secretarias, contas, anexos, estoque, fotos, plano anual e extintores';

/** Resposta do Telegram: tudo o que achou, agrupado, o mais parecido primeiro, com a palavra em negrito. */
export function textoBusca(b: Busca, grupos: Grupo[], site: string, max = 8) {
  const ts = termos(b.termo), nomeG = new Map(grupos.map(g => [g.id, g.name]));
  const partes = [b.lancamentos.length && plural(b.lancamentos.length, 'lançamento', 'lançamentos'), b.outros.length && plural(b.outros.length, 'registro', 'registros'),
    b.espacos.length && plural(b.espacos.length, 'espaço', 'espaços')].filter(Boolean);
  let t = b.corrigido ? (b.corrigido.tipo === 'digitacao'
    ? `✨ Você quis dizer <b>${escH(corta(b.corrigido.para, 60))}</b>? Procurei pela palavra mais próxima de “${escH(corta(b.corrigido.de, 60))}”.\n\n`
    : `✨ Não achei “${escH(corta(b.corrigido.de, 60))}” escrito assim, então procurei por <b>${escH(corta(b.corrigido.para, 60))}</b>.\n\n`) : '';
  t += `🔎 <b>“${escH(corta(b.termo, 60))}”</b> aparece em ${partes.join(', ').replace(/, ([^,]*)$/, ' e $1')}:`;
  const linha = (a: Achado, icone: string) => {
    let s = `\n${icone} ${trecho(corta(a.titulo, 90), ts, 90)}${a.tipo === 'item' || a.tipo === 'subitem' || a.tipo === 'plano_itens' ? (a.concluido ? ' ✅' : ' ⏳') : ''}`;
    if (a.extra) s += ` <i>· ${escH(corta(a.extra, 50))}</i>`;
    if (a.trecho) s += `\n   <i>${escH(a.campo)}:</i> ${a.trecho}`;
    const onde = a.grupo && nomeG.get(a.grupo);
    if (onde) s += `\n   📁 ${escH(corta(onde, 50))}${a.pai ? ` › ${escH(corta(a.pai, 40))}` : ''}`;
    return s;
  };
  // Regra da busca (Ricardo, 14/12/2026): quando o que foi digitado faz parte do nome de um grupo, ele vem primeiro.
  // Palavra inteira (ou começo dela) no nome do grupo, sem plural: "poços" acha "Perfuração de Poços", não "EXPOCOSE".
  const raiz = (w: string) => w.length > 3 ? w.replace(/(oes|aes|ais|eis|ns|s)$/, '') : w;
  const noNome = (g: Grupo) => { const ps = dobra(g.name).split(' ').map(raiz); return ts.every(w => ps.some(x => x.startsWith(raiz(w)))); };
  const espacos = [...b.espacos].sort((x, y) => Number(noNome(y)) - Number(noNome(x)));
  const espacosPrimeiro = espacos.some(noNome);
  if (espacosPrimeiro) t = t.replace(/aparece em (.*):$/, () => `aparece em ${[partes.at(-1), ...partes.slice(0, -1)].join(', ').replace(/, ([^,]*)$/, ' e $1')}:`);
  const blocoEspacos = () => {
    if (!espacos.length) return '';
    let e = espacosPrimeiro ? '\n\n📁 <b>Grupos com esse nome</b>' : '\n\n📁 <b>Espaços</b>';
    for (const g of espacos.slice(0, 6)) e += `\n• ${noNome(g) ? '📂 ' : ''}${trecho(corta(g.name, 70), ts, 70)} <i>· ${escH(corta(g.secName, 40))}</i>`;
    return e;
  };
  if (espacosPrimeiro) t += blocoEspacos();
  if (b.lancamentos.length) {
    t += '\n\n📝 <b>Lançamentos</b>';
    for (const a of b.lancamentos.slice(0, max)) t += linha(a, '•');
    if (b.lancamentos.length > max) t += `\n<i>E mais ${plural(b.lancamentos.length - max, 'lançamento', 'lançamentos')}. Veja todos no site, na busca do topo.</i>`;
  }
  // Os outros, por tipo, na ordem do melhor resultado de cada um.
  const porFonte = new Map<string, Achado[]>();
  for (const a of b.outros) porFonte.set(a.tipo, [...(porFonte.get(a.tipo) || []), a]);
  for (const [fonte, lista] of [...porFonte].sort((x, y) => y[1][0].peso - x[1][0].peso)) {
    const f = FONTES[fonte] || {rotulo: 'Outros registros', icone: '🗂️'};
    t += `\n\n${f.icone} <b>${escH(f.rotulo === 'Outros registros' ? f.rotulo : lista.length === 1 ? f.rotulo : plurais(f.rotulo))}</b>`;
    for (const a of lista.slice(0, 5)) t += linha(a, '•');
    if (lista.length > 5) t += `\n<i>E mais ${lista.length - 5}.</i>`;
  }
  if (!espacosPrimeiro) t += blocoEspacos();
  t += `\n\n✅ concluído · ⏳ aguardando\n🌐 No site, o Pepe mostra o mesmo: ${site}`;
  return t.length > 4000 ? t.slice(0, 3990).replace(/<[^>]*$/, '').replace(/\n[^\n]*$/, '') + '\n<i>…</i>' : t;
}
const plurais = (r: string) => ({Conta: 'Contas', Anexo: 'Anexos', Foto: 'Fotos', Chamado: 'Chamados', Requisição: 'Requisições', Contato: 'Contatos', 'Responsável': 'Responsáveis',
  Secretaria: 'Secretarias', Extintor: 'Extintores', 'Captação de água': 'Captação de água', 'Plano anual': 'Plano anual', Estoque: 'Estoque'} as Record<string, string>)[r] || r;

/** Quando nada aparece: diz onde procurou e sugere grafias parecidas (nunca "não entendi"). */
export function textoNaoAchei(b: Busca) {
  let t = `🔎 Procurei <b>“${escH(corta(b.termo, 60))}”</b> em tudo o que o seu login vê no site (${ONDE}) e não achei nada com todas essas palavras.`;
  if (b.parecidas?.length) t += `\n\nSerá que é ${b.parecidas.map(p => `<b>${escH(p)}</b>`).join(' ou ')}? Toque abaixo para procurar.`;
  else t += '\n\nTente com menos palavras ou outra grafia.';
  t += '\n\nPara relatório, escreva por exemplo: <i>pendentes de estradas em novembro em PDF</i>.';
  return t;
}
