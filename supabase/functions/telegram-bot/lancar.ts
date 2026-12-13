// Lançamentos pelo bot do Telegram: entende o pedido escrito do jeito da pessoa e monta a ficha do lançamento.
// "cadastre no lançamento de Barreiros mais um pedido para Maria no sítio Pinheiro, telefone 87 99999-1234,
//  o responsável é Antônio e o solicitante é João" → cada informação no campo certo do formulário daquele espaço.
// Tudo por regras (sem inteligência artificial paga): rótulos dos campos do próprio espaço + jeitos comuns de falar.
// Funções puras (sem banco), testadas em tests/telegram-lancar.test.mjs.
import {norm, hojeRecife, br, palavrasChave, pontuar} from './periodo.ts';

type Rec = Record<string, any>;
export type TipoCampo = 'texto' | 'data' | 'numero' | 'opcoes' | 'multi' | 'sim' | 'urgencia';
/** chave: 'description' | 'solicitante' | 'responsaveis' | 'observacao' | 'start_date' | 'deadline_date' | 'urgencia' | 'prioritario' | 'ef:<nome do campo>' */
export type Campo = {chave: string; rotulo: string; tipo: TipoCampo; opcoes?: string[]; classe?: Classe | null; obrigatorio?: boolean};
export type Valores = Record<string, string | string[] | boolean>;
type Classe = 'telefone' | 'endereco' | 'referencia' | 'bairro' | 'solicitante' | 'responsavel' | 'observacao' | 'prazo' | 'inicio' | 'nome';

export const URGENCIAS: Record<string, string> = {verde: '🟢 Pode aguardar', amarelo: '🟡 Necessita de atenção', vermelho: '🔴 Urgente'};
const BUILTIN: Campo[] = [
  {chave: 'description', rotulo: 'Nome / descrição', tipo: 'texto', classe: 'nome', obrigatorio: true},
  {chave: 'solicitante', rotulo: 'Solicitante', tipo: 'texto', classe: 'solicitante'},
  {chave: 'responsaveis', rotulo: 'Responsável', tipo: 'texto', classe: 'responsavel'},
  {chave: 'start_date', rotulo: 'Data da solicitação', tipo: 'data', classe: 'inicio'},
  {chave: 'deadline_date', rotulo: 'Prazo', tipo: 'data', classe: 'prazo'},
  {chave: 'urgencia', rotulo: 'Urgência', tipo: 'urgencia'},
  {chave: 'prioritario', rotulo: 'Prioritário', tipo: 'sim'},
  {chave: 'observacao', rotulo: 'Observação', tipo: 'texto', classe: 'observacao'},
];
const REMOVIVEIS = new Set(['start_date', 'responsaveis', 'solicitante', 'urgencia', 'prioritario', 'deadline_date', 'observacao']);
/** Campos do sistema que nunca viram pergunta nem campo do bot. */
const INTERNOS = /^(show_|item_show_|sub_show_|default_|geo_location$|pipa_|registro_tipo$|origem$|modulo$|contas_local_id$|mulher_|old_id$)/i;

const extra = (r: Rec | null): Rec => { try { const v = r?.extra_fields; const p = typeof v === 'string' ? JSON.parse(v) : v; const q = typeof p === 'string' ? JSON.parse(p) : p; return q && typeof q === 'object' && !Array.isArray(q) ? q : {}; } catch { return {}; } };

/** Em que "tipo de informação" um campo personalizado se encaixa, pelo nome dele. */
export function classeDoRotulo(rotulo: string): Classe | null {
  const n = norm(rotulo);
  if (/solicitante|requerente/.test(n)) return 'solicitante';
  if (/telefone|\bfone|celular|contato|whats/.test(n)) return 'telefone';
  if (/referencia/.test(n)) return 'referencia';
  if (/endereco|logradouro|\brua\b/.test(n)) return 'endereco';
  if (/bairro|localidade|comunidade|\bsitio\b|povoado|distrito|\bzona\b/.test(n)) return 'bairro';
  if (/responsavel|encarregad/.test(n)) return 'responsavel';
  if (/^(nome|beneficiari|nome do beneficiari|nome da pessoa|nome do produtor|nome completo)/.test(n)) return 'nome';
  if (/prazo/.test(n)) return 'prazo';
  return null;
}

/** O formulário de lançamento do espaço: campos fixos que o espaço usa + campos personalizados (escopo item). */
export function formulario(grupo: Rec, templates: Rec[], atendimento = true): Campo[] {
  const ef = extra(grupo), labels: Rec = ef.field_labels || {}, removidos = new Set<string>(Array.isArray(ef.removed_fields) ? ef.removed_fields : []);
  const campos: Campo[] = [];
  for (const b of BUILTIN) {
    if (REMOVIVEIS.has(b.chave) && removidos.has(b.chave)) continue;
    if (!atendimento && ['solicitante', 'urgencia', 'prioritario'].includes(b.chave)) continue;
    const rot = typeof labels[b.chave] === 'string' && labels[b.chave].trim() ? labels[b.chave].trim() : b.rotulo;
    campos.push({...b, rotulo: rot, classe: b.chave === 'description' ? (classeDoRotulo(rot) === 'nome' || b.classe) as Classe : b.classe});
  }
  const vistos = new Set<string>();
  for (const t of [...templates].sort((a, b) => (Number(a.order_num) || 0) - (Number(b.order_num) || 0))) {
    if (t.scope && t.scope !== 'item') continue;
    const nome = String(t.field_name || '').trim(), k = norm(nome);
    if (!k || vistos.has(k) || INTERNOS.test(nome)) continue;
    vistos.add(k);
    const tp = String(t.field_type || 'text'), ops = Array.isArray(t.options) ? t.options.map((o: unknown) => String(typeof o === 'object' && o ? (o as Rec).label ?? (o as Rec).value ?? '' : o)).filter(Boolean) : [];
    const tipo: TipoCampo = tp === 'date' ? 'data' : tp === 'number' ? 'numero' : tp === 'checkboxes' ? (ops.length ? 'multi' : 'sim') : (tp === 'combobox' || tp === 'select' || tp === 'radio') && ops.length ? 'opcoes' : 'texto';
    campos.push({chave: 'ef:' + nome, rotulo: nome, tipo, opcoes: ops.length ? ops : undefined, classe: classeDoRotulo(nome)});
  }
  // Campo personalizado do mesmo tipo de informação vem antes do fixo (ex.: "NOME DO SOLICITANTE" do espaço).
  return campos;
}

// ── jeitos de falar cada informação ──
// keep = a própria palavra faz parte do valor ("ao lado do posto", "Rua Treze de Maio", "Sítio Pinheiro").
type Pista = {palavras: string[]; classe?: Classe; chave?: string; keep?: boolean; nome?: boolean};
const PISTAS_CLASSE: [Classe, string[], boolean?][] = [
  ['telefone', ['telefone', 'telefones', 'fone', 'celular', 'contato', 'whatsapp', 'whats', 'zap', 'numero de telefone', 'numero do telefone', 'numero do celular', 'numero para contato', 'tel']],
  ['endereco', ['endereco', 'mora', 'mora na', 'mora no', 'reside', 'residente']],
  ['endereco', ['rua', 'avenida', 'av', 'travessa', 'rodovia', 'estrada', 'praca', 'loteamento', 'conjunto', 'alameda', 'br'], true],
  ['referencia', ['ponto de referencia', 'referencia']],
  ['referencia', ['ao lado', 'perto', 'proximo', 'proxima', 'em frente', 'vizinho', 'vizinha', 'atras', 'depois', 'antes', 'na esquina', 'esquina', 'junto', 'defronte', 'por tras'], true],
  ['bairro', ['bairro', 'localidade', 'comunidade', 'distrito']],
  ['bairro', ['sitio', 'fazenda', 'povoado', 'vila', 'assentamento', 'vilarejo'], true],
  ['solicitante', ['solicitante', 'solicitado por', 'solicitada por', 'pedido por', 'pedida por', 'a pedido de', 'a pedido do', 'a pedido da', 'quem pediu', 'quem solicitou', 'quem esta pedindo', 'requerente', 'requerido por', 'requerida por']],
  ['solicitante', ['pedido da', 'pedido do', 'pedida pela', 'pedido pela', 'pedido pelo', 'solicitado pela', 'solicitado pelo', 'solicitada pela', 'solicitada pelo', 'solicitacao da', 'solicitacao do', 'indicacao da', 'indicacao do', 'indicado por', 'indicada por', 'indicado pela', 'indicado pelo']],
  ['responsavel', ['responsavel', 'responsaveis', 'encarregado', 'encarregada', 'quem vai fazer', 'quem vai executar', 'quem vai resolver', 'sob responsabilidade de', 'designado', 'designada']],
  ['observacao', ['observacao', 'observacoes', 'obs', 'detalhes', 'detalhe', 'descricao do servico', 'servico']],
  ['prazo', ['prazo', 'ate o dia', 'ate dia', 'para o dia', 'data limite']],
  ['inicio', ['data da solicitacao', 'data do pedido', 'data de abertura', 'solicitado em', 'pedido em', 'feito em']],
  ['nome', ['nome da pessoa', 'nome do beneficiario', 'nome da beneficiaria', 'beneficiario', 'beneficiaria', 'nome do morador', 'nome da moradora', 'morador', 'moradora', 'nome', 'descricao', 'titulo']],
];
// Palavras soltas que vêm antes do valor ("o responsável POR ESSA SOLICITAÇÃO É Antônio").
const PULA = new Set(['e', 'eh', 'é', 'o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'por', 'essa', 'esta', 'este', 'esse', 'dessa', 'desta', 'deste', 'desse', 'nessa', 'neste',
  'solicitacao', 'pedido', 'lancamento', 'demanda', 'servico', 'pessoa', 'dela', 'dele', 'sera', 'vai', 'ser', 'fica', 'sao', 'seu', 'sua', 'numero', 'n', 'no', 'na', 'em', 'que', 'esta', 'sendo', 'atual', 'eh', 'ficou', 'vai ser', 'dono', 'dona']);
const PULA_DEPOIS_PISTA_NOME = new Set(['completo', 'completa']);
// Palavras que sobram no fim de um valor ("Antônio e o" → "Antônio").
const FIM_FRACO = new Set(['e', 'o', 'a', 'os', 'as', 'no', 'na', 'nos', 'nas', 'do', 'da', 'de', 'dos', 'das', 'com', 'que', 'para', 'pra', 'pro', 'mais', 'tambem', 'ainda', 'seu', 'sua', 'ele', 'ela', 'em', 'onde', 'cujo', 'cuja', 'quem', 'por']);
// Palavras do pedido em si (não são informação do lançamento).
const COMANDO = new Set(['cadastre', 'cadastrar', 'cadastra', 'cadastro', 'cadastra', 'lance', 'lanca', 'lancar', 'lancamento', 'lancamentos', 'registre', 'registrar', 'registra', 'registro', 'adicione', 'adicionar', 'adiciona', 'inclua', 'incluir', 'inclui',
  'anote', 'anotar', 'anota', 'crie', 'criar', 'cria', 'abra', 'abrir', 'abre', 'coloque', 'colocar', 'coloca', 'bota', 'bote', 'botar', 'insira', 'inserir', 'insere', 'salve', 'salvar', 'faca', 'fazer', 'faz', 'por', 'favor', 'pfv', 'pf', 'porfavor',
  'mais', 'um', 'uma', 'novo', 'nova', 'outro', 'outra', 'pedido', 'pedidos', 'solicitacao', 'solicitacoes', 'demanda', 'demandas', 'atendimento', 'atendimentos', 'espaco', 'grupo', 'controle', 'lista', 'fila', 'na', 'no', 'nos', 'nas', 'em', 'de', 'do', 'da', 'dos', 'das',
  'para', 'pra', 'pro', 'o', 'a', 'os', 'as', 'e', 'ai', 'aqui', 'ali', 'la', 'sistema', 'site', 'me', 'voce', 'vc', 'pode', 'poderia', 'quero', 'queria', 'preciso', 'precisamos', 'gostaria', 'ola', 'oi', 'bom', 'dia', 'boa', 'tarde', 'noite', 'claude', 'bot', 'tem', 'temos', 'chegou', 'segue', 'seguinte', 'que', 'com']);

/** O texto é um pedido para cadastrar algo (e não um pedido de relatório)? */
export function ehPedidoDeLancamento(txt: string) {
  const n = ' ' + norm(txt) + ' ';
  if (/^ ?\/(lancar|lançar|novo|cadastrar)\b/i.test(String(txt).trim())) return true;
  if (/ (relatorio|pdf|quantos|quantas|listar|lista de|mostre|mostrar|me mostra|me manda|ver os|ver as) /.test(n) && !/ (cadastr|lanc[ae] |registr[ae] |adicion|inclu[ai])/.test(n)) return false;
  return /^ (por favor |pfv |pf |claude |bot )?(cadastr[a-z]*|lanc[ae]|lancar|registr[ae]|registrar|adicion[ae]|adicionar|inclu[ai]|incluir|anot[ae]|anotar|cri[ae]|criar|abr[ae]|abrir|coloqu?e|colocar|bot[ae]|botar|insir[ae]|inserir|salv[ae]|salvar|nov[oa] (pedido|solicitacao|demanda|lancamento|atendimento|registro)|mais (um|uma) (pedido|solicitacao|demanda|lancamento|atendimento|registro|cadastro)|tenho (um|uma) (pedido|solicitacao|demanda)|chegou (um|uma) (pedido|solicitacao|demanda)|preciso (cadastrar|lancar|registrar)|quero (cadastrar|lancar|registrar)|pode (cadastrar|lancar|registrar)|(registre|cadastre|lance) ) /.test(n)
    || / (cadastre|cadastrar|lance|lancar|registre|registrar|adicione|adicionar|inclua|incluir) (no|na|nos|nas|em|um|uma|mais|o|a|este|esse|essa|esta|isso|isto) /.test(n);
}

// ── palavras do texto, com posição no original ──
type Tok = {o: string; n: string; ini: number; fim: number; corte: '' | ',' | '.'};
function tokens(txt: string): Tok[] {
  const out: Tok[] = [];
  for (const m of String(txt).matchAll(/\S+/g)) {
    const o = m[0], ini = m.index!, n = norm(o).replace(/\//g, ' ').trim();
    const corte = /[.;!?]$/.test(o) && !/^\d+[.,]\d*$/.test(o) && !/^(av|n|nº|r|dr|dra|sr|sra|st|sto|sta)\.$/i.test(o) ? '.' : /[,]$/.test(o) ? ',' : '';
    if (!n) { if (out.length && /^[.;!?]+$/.test(o)) out[out.length - 1].corte = '.'; else if (out.length && /^,+$/.test(o)) out[out.length - 1].corte ||= ','; continue; }
    if (n.includes(' ')) { // "87/99999" vira duas palavras, mantendo a posição
      for (const p of n.split(' ')) out.push({o: p, n: p, ini, fim: ini + o.length, corte: ''});
      out[out.length - 1].corte = corte; continue;
    }
    out.push({o, n, ini, fim: ini + o.length, corte});
  }
  if (out.length) out[out.length - 1].corte = '.';
  return out;
}
const textoDe = (txt: string, toks: Tok[], a: number, b: number) => (a >= b ? '' : String(txt).slice(toks[a].ini, toks[b - 1].fim)).replace(/^[\s,;:.\-–=]+|[\s,;:\-–=]+$/g, '').replace(/[.;!?]+$/, '').trim();

type Achado = {ini: number; fim: number; pista: Pista};
/** Acha as pistas no texto (a mais longa vence; sem sobreposição). */
function acharPistas(toks: Tok[], pistas: Pista[]): Achado[] {
  const lista = pistas.flatMap(p => p.palavras.map(w => ({w: w.split(' '), p}))).sort((a, b) => b.w.length - a.w.length);
  const usado = new Array(toks.length).fill(false), out: Achado[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (usado[i]) continue;
    for (const {w, p} of lista) {
      if (i + w.length > toks.length) continue;
      if (!w.every((x, j) => toks[i + j].n === x && !usado[i + j])) continue;
      // pista de lugar só vale quando vem seguida de algo ("perto" sozinho no fim não conta)
      if (i + w.length >= toks.length && !p.keep) continue;
      if (p.keep && ['depois', 'antes', 'junto', 'perto', 'proximo', 'proxima', 'atras'].includes(w[0]) && !/^(de|do|da|dos|das|a|ao|aos|à|as)$/.test(toks[i + w.length]?.n || '')) continue;
      if (p.keep && w[0] === 'ao' && !/^(do|da|de|dos|das)$/.test(toks[i + w.length]?.n || '')) continue;
      if (p.keep && w.length === 1 && ['vila', 'conjunto', 'br', 'av', 'estrada'].includes(w[0]) && !toks[i + 1]) continue;
      if (p.nome && !(/^[A-ZÀ-Ý]/.test(toks[i + w.length]?.o || '') || /^(vereador|vereadora|dona|seu|sr|sra|dr|dra|doutor|doutora|prefeito|prefeita|secretario|secretaria|presidente|pastor|padre|professor|professora|agente|associacao|igreja|escola|comunidade|moradores|morador|moradora)$/.test(toks[i + w.length]?.n || ''))) continue;
      if (w[0] === 'servico' && !/^(a|de|e|:)$/.test(toks[i + 1]?.n || '')) continue;
      if (w[0] === 'mora' && !toks[i + 1]) continue;
      for (let j = 0; j < w.length; j++) usado[i + j] = true;
      out.push({ini: i, fim: i + w.length, pista: p});
      i += w.length - 1;
      break;
    }
  }
  return out.sort((a, b) => a.ini - b.ini);
}

const RE_FONE = /(?:\+?55\s*)?(?:\(?0?\d{2}\)?[\s.-]*)?9?\s?\d{4}[\s.-]?\d{4}\b/;
export function soFone(v: string) { const m = String(v).match(RE_FONE); return m ? m[0].replace(/\s+/g, ' ').trim() : ''; }
const MESES_N = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "05/12", "5/12/2026", "hoje", "amanhã", "sexta", "10 de janeiro" → AAAA-MM-DD */
export function lerData(v: string, now = Date.now()): string {
  const n = ' ' + norm(v) + ' ', hoje = hojeRecife(now), [y] = hoje.split('-').map(Number);
  const add = (d: number) => { const t = new Date(hoje + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
  if (/ hoje /.test(n)) return hoje;
  if (/ amanha /.test(n)) return add(1);
  if (/ depois de amanha /.test(n)) return add(2);
  const m = n.match(/ (\d{1,2})\s*[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{2,4}))? /);
  if (m) { const d = +m[1], mo = +m[2], yy = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : y; if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) return `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
  const e = n.match(/ (\d{1,2}) de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de (\d{4}))? /);
  if (e) { const mo = MESES_N.indexOf(e[2]) + 1; let yy = e[3] ? +e[3] : y; const iso = `${yy}-${String(mo).padStart(2, '0')}-${String(+e[1]).padStart(2, '0')}`; if (!e[3] && iso < hoje && /prazo|ate/.test(n)) yy++; return `${yy}-${String(mo).padStart(2, '0')}-${String(+e[1]).padStart(2, '0')}`; }
  const dias = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  const w = dias.findIndex(d => n.includes(' ' + d));
  if (w >= 0) { const hojeW = new Date(hoje + 'T00:00:00Z').getUTCDay(); let diff = (w - hojeW + 7) % 7; if (diff === 0) diff = 7; return add(diff); }
  const s = n.match(/ (?:em|daqui a|dentro de) (\d{1,3}) dias? /);
  if (s) return add(+s[1]);
  return '';
}
const RE_URG: [RegExp, string][] = [[/ (muito urgente|urgentissim[oa]|urgente|urgencia|emergencia|emergencial|com urgencia) /, 'vermelho'], [/ (necessita de atencao|precisa de atencao|requer atencao|atencao|importante) /, 'amarelo'], [/ (pode aguardar|sem pressa|nao e urgente|nao urgente|pode esperar) /, 'verde']];
const RE_PRIOR = / (prioritari[oa]|com prioridade|prioridade|idos[oa]|gestante|deficiente|pcd) /;

function casaOpcao(v: string, ops: string[]): string {
  const n = norm(v);
  if (!n) return '';
  const ex = ops.find(o => norm(o) === n); if (ex) return ex;
  const contem = ops.filter(o => { const on = norm(o); return on && (n.includes(on) || on.includes(n)); });
  return contem.sort((a, b) => norm(b).length - norm(a).length)[0] || '';
}
const ehSim = (v: string) => /^(sim|s|tem|possui|yes|x|ok|marcad[oa]|verdade)\b/.test(norm(v));
const ehNao = (v: string) => /^(nao|n|nenhum|sem|no)\b/.test(norm(v));

/** Escreve o valor para o campo (data em AAAA-MM-DD, opção do formulário, número, sim/não). */
export function ajustar(campo: Campo, bruto: string, now = Date.now()): string | string[] | boolean | null {
  const v = String(bruto ?? '').trim();
  if (!v) return null;
  if (campo.tipo === 'data') return lerData(v, now) || null;
  if (campo.tipo === 'numero') { const m = v.replace(/\./g, '').match(/-?\d+(?:,\d+)?/); return m ? m[0].replace(',', '.') : null; }
  if (campo.tipo === 'urgencia') { const n = ' ' + norm(v) + ' '; for (const [re, u] of RE_URG) if (re.test(n)) return u; if (/ (verde|baixa) /.test(n)) return 'verde'; if (/ (amarel[oa]|media) /.test(n)) return 'amarelo'; if (/ (vermelh[oa]|alta) /.test(n)) return 'vermelho'; return null; }
  if (campo.tipo === 'sim') return ehNao(v) ? false : true;
  if (campo.tipo === 'opcoes') return casaOpcao(v, campo.opcoes || []) || null;
  if (campo.tipo === 'multi') {
    const ops = campo.opcoes || [];
    if (ehNao(v) && ops.some(o => /^n[aã]o$/i.test(o))) return [ops.find(o => /^n[aã]o$/i.test(o))!];
    if (ehSim(v) && ops.some(o => /^sim$/i.test(o))) return [ops.find(o => /^sim$/i.test(o))!];
    const out = ops.filter(o => (' ' + norm(v) + ' ').includes(' ' + norm(o) + ' '));
    return out.length ? out : null;
  }
  if (campo.classe === 'telefone') return soFone(v) || v.replace(/[^\d()+\s-]/g, '').trim() || null;
  return v.replace(/\s+/g, ' ').slice(0, 500);
}

/** Primeira letra maiúscula em nomes escritos todo em minúsculo ("joão da silva" → "João da Silva"). */
export function capitalizar(v: string) {
  if (/[A-ZÀ-Ý]/.test(v)) return v;
  return v.replace(/(^|\s)([a-zà-ÿ])([a-zà-ÿ]*)/g, (m, s, a, b) => (/^(de|da|do|dos|das|e)$/.test(a + b) && s ? m : s + a.toUpperCase() + b));
}
const comecaMaiuscula = (v: string) => /^[A-ZÀ-Ý]/.test(v);

export type Leitura = {valores: Valores; grupoTxt: string; avisos: string[]; foraDoForm: [string, string][]};

/** Lê o pedido e preenche os campos do formulário. `cabeca` = parte do texto antes da primeira informação (onde vem o espaço). */
export function lerLancamento(txt: string, campos: Campo[], opts: {now?: number; nomeGrupo?: string; corrigindo?: boolean} = {}): Leitura {
  const now = opts.now ?? Date.now();
  const original = String(txt || '').replace(/^\/\S+\s*/, '');
  const toks = tokens(original);
  const pistas: Pista[] = [];
  const porClasse = (c: Classe) => campos.filter(x => x.classe === c);
  // 1) rótulos exatos dos campos do espaço ("tipo de equipamento", "horas trabalhadas")
  for (const c of campos) {
    const r = norm(c.rotulo).replace(/\//g, ' ');
    if (r && r.length >= 3 && !['nome descricao'].includes(r)) pistas.push({palavras: [r, ...(c.chave.startsWith('ef:') && r.includes(' ') ? [] : [])], chave: c.chave});
  }
  // 2) jeitos comuns de falar cada tipo de informação
  for (const [classe, palavras, keep] of PISTAS_CLASSE) pistas.push({palavras, classe, keep: !!keep, nome: classe === 'solicitante' && /^(pedid|solicitad|solicitacao|indicac|indicad)/.test(palavras[0]) && !palavras[0].endsWith('por')});
  const achados = acharPistas(toks, pistas);

  // Trechos: cada pista vai até a próxima pista ou até um ponto final.
  type Trecho = {destino: string | null; classe?: Classe; valor: string; keep: boolean};
  const trechos: Trecho[] = [];
  const sobras: string[] = [];
  const cabecaFim = achados.length ? achados[0].ini : toks.length;
  for (let k = 0; k < achados.length; k++) {
    const a = achados[k], prox = k + 1 < achados.length ? achados[k + 1].ini : toks.length;
    let i = a.pista.keep ? a.ini : a.fim;
    if (!a.pista.keep) while (i < prox && (PULA.has(toks[i].n) || PULA_DEPOIS_PISTA_NOME.has(toks[i].n) || /^[:=–-]+$/.test(toks[i].o))) i++;
    // fim do valor: próxima pista, ponto final; vírgula encerra (menos no endereço seguido de número)
    let f = i;
    const classe = a.pista.classe || campos.find(c => c.chave === a.pista.chave)?.classe || undefined;
    while (f < prox) {
      const t = toks[f]; f++;
      if (t.corte === '.') break;
      if (t.corte === ',') {
        const nx = toks[f]?.n || '';
        if ((classe === 'endereco' || classe === 'bairro') && /^(\d|n$|no$|numero|casa|apto|apartamento|lote|quadra|bloco|s n|sn|km)/.test(nx)) continue;
        break;
      }
    }
    let g = f;
    while (g > i && FIM_FRACO.has(toks[g - 1].n) && toks[g - 1].corte !== '.') g--;
    // "telefone 8799..." pega só o número; o que vem depois vira sobra
    let valor = textoDe(original, toks, i, g);
    if (classe === 'telefone') { const fone = soFone(valor); if (fone) { const resto = valor.replace(fone, ' ').replace(/\s+/g, ' ').trim(); if (resto && norm(resto).split(' ').length > 2) sobras.push(resto); valor = fone; } }
    if (valor) trechos.push({destino: a.pista.chave || null, classe, valor, keep: !!a.pista.keep});
    if (f < prox) { const s = textoDe(original, toks, f, prox); if (s) sobras.push(s); }
  }
  const cabeca = textoDe(original, toks, 0, cabecaFim);

  const valores: Valores = {}, avisos: string[] = [], foraDoForm: [string, string][] = [];
  const set = (c: Campo, bruto: string, juntar = true) => {
    const v = ajustar(c, bruto, now);
    if (v === null || v === '' || (Array.isArray(v) && !v.length)) { if (bruto && c.tipo !== 'texto') avisos.push(`Não entendi “${bruto}” para ${c.rotulo}.`); return false; }
    const atual = valores[c.chave];
    if (juntar && typeof atual === 'string' && typeof v === 'string' && atual && c.tipo === 'texto' && !norm(atual).includes(norm(v))) valores[c.chave] = `${atual}, ${v}`;
    else valores[c.chave] = v;
    return true;
  };
  const NOMES_CLASSE: Record<Classe, string> = {telefone: 'Telefone', endereco: 'Endereço', referencia: 'Referência', bairro: 'Localidade', solicitante: 'Solicitante', responsavel: 'Responsável', observacao: 'Observação', prazo: 'Prazo', inicio: 'Data', nome: 'Nome'};
  for (const t of trechos) {
    let alvo = t.destino ? campos.find(c => c.chave === t.destino) : undefined;
    if (!alvo && t.classe) {
      const lista = porClasse(t.classe);
      // personalizado primeiro ("NOME DO SOLICITANTE" do espaço), depois o fixo
      alvo = lista.find(c => c.chave.startsWith('ef:')) || lista[0];
      // sítio/fazenda sem campo de localidade vai para o endereço; rua sem endereço vai para a localidade
      if (!alvo && t.classe === 'bairro') alvo = porClasse('endereco').find(c => c.chave.startsWith('ef:'));
      if (!alvo && t.classe === 'endereco') alvo = porClasse('bairro').find(c => c.chave.startsWith('ef:'));
      if (!alvo && t.classe === 'referencia') alvo = undefined;
    }
    if (alvo) {
      if (['solicitante', 'responsavel', 'nome'].includes(String(alvo.classe)) && alvo.tipo === 'texto') t.valor = capitalizar(t.valor);
      if (t.keep) t.valor = t.valor.charAt(0).toUpperCase() + t.valor.slice(1);
      set(alvo, t.valor);
      // "solicitado por João": o campo fixo Solicitante também recebe, quando o espaço tem os dois
      if (alvo.classe === 'solicitante' && alvo.chave.startsWith('ef:')) { const fixo = campos.find(c => c.chave === 'solicitante'); if (fixo && !valores.solicitante) set(fixo, t.valor); }
    } else if (t.classe) {
      const v = t.keep ? t.valor.charAt(0).toUpperCase() + t.valor.slice(1) : t.valor;
      foraDoForm.push([NOMES_CLASSE[t.classe], v]);
    }
  }

  // 3) informações sem rótulo: telefone solto, urgência, prioridade
  const tudo = ' ' + norm(original) + ' ';
  const fone = porClasse('telefone')[0];
  if (fone && !valores[fone.chave]) { const pedacos = [cabeca, ...sobras].join(' '); const m = soFone(pedacos); if (m) { valores[fone.chave] = m; for (let i = 0; i < sobras.length; i++) sobras[i] = sobras[i].replace(m, ' ').trim(); } }
  const urg = campos.find(c => c.chave === 'urgencia');
  if (urg && !valores.urgencia) for (const [re, u] of RE_URG) if (re.test(tudo)) { valores.urgencia = u; break; }
  const pri = campos.find(c => c.chave === 'prioritario');
  if (pri && valores.prioritario === undefined && RE_PRIOR.test(tudo) && !/ (sem|nao e|nao tem) prioridade /.test(tudo)) valores.prioritario = true;

  // 4) a cabeça do pedido: tira o comando e o nome do espaço; "para Maria" vira o nome
  const grupoPal = new Set(norm(opts.nomeGrupo || '').split(' ').flatMap(w => [w, w.replace(/(es|s)$/, '')]).filter(w => w.length >= 3));
  const limpa = (s: string) => {
    const ws = s.split(/\s+/).filter(Boolean);
    const ok = (w: string) => { const n = norm(w); return n && !COMANDO.has(n) && !grupoPal.has(n) && !grupoPal.has(n.replace(/(es|s)$/, '')) && !/^(urgente|urgencia|prioritari[oa]|prioridade|atencao)$/.test(n); };
    let a = 0, b = ws.length;
    while (a < b && !ok(ws[a])) a++;
    while (b > a && !ok(ws[b - 1])) b--;
    return ws.slice(a, b).join(' ').replace(/^[\s,;:.\-–]+|[\s,;:.\-–]+$/g, '');
  };
  const nome = campos.find(c => c.chave === 'description')!;
  let cab = cabeca;
  // "pedido de barreiro para Maria Souza" / "pedido para Maria" / "da Maria"
  const para = cab.match(/(?:^|\s)(?:para|pra|pro|p\/)\s+(?:o |a |dona |seu |sr\.? |sra\.? )?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'.]*(?:\s+(?:de |da |do |dos |das |e )?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'.]*){0,5})\s*$/i);
  let nomePara = '';
  if (para && !/^(a|o|rua|avenida|av|sitio|fazenda|bairro|localidade|fila|lista|o espaco|espaco|secretaria|setor|amanha|hoje|semana)\b/i.test(norm(para[1]))) {
    const cand = limpa(para[1]);
    if (cand && cand.split(' ').length <= 6 && !grupoPal.has(norm(cand)) && !grupoPal.has(norm(cand).replace(/(es|s)$/, ''))) { nomePara = cand; cab = cab.slice(0, para.index).trim(); }
  }
  const restoCab = limpa(cab);
  const sobraTxt = sobras.map(limpa).filter(s => norm(s).split(' ').filter(w => w.length >= 2).length >= 1).join('. ');
  const obs = campos.find(c => c.chave === 'observacao');

  if (!opts.corrigindo) {
    if (!valores.description && nomePara) valores.description = capitalizar(nomePara);
    const descEhNome = nome.classe === 'nome' || /nome|benefici|pessoa|morador|produtor/.test(norm(nome.rotulo));
    // o que sobrou no começo é o próprio pedido ("conserto de cano estourado")
    if (restoCab && norm(restoCab).split(' ').length >= 2) {
      if (!valores.description && !descEhNome) valores.description = restoCab.charAt(0).toUpperCase() + restoCab.slice(1);
      else if (obs && !String(valores.observacao || '').includes(restoCab)) valores.observacao = [restoCab.charAt(0).toUpperCase() + restoCab.slice(1), valores.observacao].filter(Boolean).join('. ');
    } else if (restoCab && !valores.description && comecaMaiuscula(restoCab)) valores.description = restoCab;
    if (sobraTxt) {
      if (!valores.description && !descEhNome) valores.description = sobraTxt;
      else if (obs) valores.observacao = [valores.observacao, sobraTxt].filter(Boolean).join('. ');
    }
    // sem nome: a pessoa que pediu (é assim que os espaços de atendimento costumam ser preenchidos)
    if (!valores.description) {
      const sol = valores[campos.find(c => c.classe === 'solicitante' && c.chave.startsWith('ef:'))?.chave || 'solicitante'];
      if (typeof sol === 'string' && sol) valores.description = sol;
    }
    if (!valores.description && opts.nomeGrupo) {
      const lugar = [valores[campos.find(c => c.classe === 'endereco')?.chave || ''], valores[campos.find(c => c.classe === 'bairro')?.chave || ''], ...foraDoForm.filter(([k]) => k === 'Endereço' || k === 'Localidade').map(([, v]) => v)].find(v => typeof v === 'string' && v);
      valores.description = `${tituloSingular(opts.nomeGrupo)}${lugar ? ' – ' + lugar : ''}`;
    }
    // informação que o espaço não tem campo vai para a observação (nada se perde)
    if (foraDoForm.length) {
      const linha = foraDoForm.map(([k, v]) => (k === 'Referência' || k === 'Endereço' || k === 'Localidade') ? v : `${k}: ${v}`).join(', ');
      if (obs) valores.observacao = [valores.observacao, linha].filter(Boolean).join('. ');
      else avisos.push(`Este espaço não tem campo para: ${foraDoForm.map(([k]) => k).join(', ')}.`);
    }
  } else if (sobraTxt || restoCab) {
    // corrigindo uma ficha: texto sem rótulo não muda nada (a pessoa escolhe o campo)
  }
  if (typeof valores.description === 'string') valores.description = valores.description.slice(0, 200);
  return {valores, grupoTxt: cabeca, avisos, foraDoForm};
}

/** "SOLICITAÇÕES DE SANEAMENTO BÁSICO" → "Saneamento básico"; "BARREIROS" → "Barreiro". */
export function tituloSingular(nome: string) {
  let t = String(nome || '').replace(/^(SOLICITA[ÇC](Õ|O)ES|SOLICITA[ÇC][ÃA]O|PEDIDOS?|CONTROLE|CADASTRO|LISTA)\s+(DE|DA|DO|DOS|DAS)\s+/i, '').replace(/\s+-\s+.*$/, '').trim();
  if (!t) t = String(nome || '');
  t = t.toLowerCase();
  if (!t.includes(' ')) t = t.replace(/(ões)$/, 'ão').replace(/(is)$/, 'l').replace(/([^s])s$/, '$1');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type Espaco = {id: string; name: string; secId: string; secName: string};
/** Qual espaço o pedido nomeia (pela parte antes das informações). Devolve um, vários (perguntar) ou nenhum. */
export function acharEspaco(txt: string, espacos: Espaco[]): {um?: Espaco; varios?: Espaco[]} {
  const n = ' ' + norm(txt) + ' ';
  // só o começo do pedido: o espaço vem antes de endereço, telefone etc.
  const pal = palavrasChave(n).filter(w => !COMANDO.has(w) && !/^(cadastr|lanc|registr|adicion|inclu|anot)/.test(w));
  if (!pal.length) return {};
  const sc = espacos.map(e => ({e, p: pontuar(e.name, pal), s: pontuar(e.secName, pal), cob: cobertura(e.name, pal)})).filter(x => x.p > 0);
  if (!sc.length) return {};
  sc.sort((a, b) => b.p - a.p || b.cob - a.cob || b.s - a.s);
  const m = sc[0];
  const emp = sc.filter(x => x.p === m.p && x.cob === m.cob && x.s === m.s).map(x => x.e);
  if (emp.length === 1) return {um: emp[0]};
  // nome mais enxuto quando um contém o outro ("barreiros" × "cadastro reserva de barreiros")
  const tam = (e: Espaco) => norm(e.name).split(' ').filter(w => w.length >= 3).length;
  const menor = Math.min(...emp.map(tam)), enx = emp.filter(e => tam(e) === menor);
  return enx.length === 1 ? {um: enx[0]} : {varios: emp.slice(0, 10)};
}
const cobertura = (nome: string, pal: string[]) => { const ws = norm(nome).split(' ').filter(w => w.length >= 4 && !['solicitacoes', 'solicitacao', 'controle', 'pedidos', 'cadastro'].includes(w)); if (!ws.length) return 0; const hit = ws.filter(w => pal.some(p => p === w || p.replace(/(es|s)$/, '') === w.replace(/(es|s)$/, ''))).length; return hit / ws.length; };

/** A cabeça do pedido (antes da primeira informação), para achar o espaço sem confundir com endereço ou nomes. */
export function cabecaDoPedido(txt: string, campos: Campo[] = []) {
  const original = String(txt || '').replace(/^\/\S+\s*/, '');
  const toks = tokens(original);
  const pistas: Pista[] = PISTAS_CLASSE.map(([classe, palavras, keep]) => ({palavras, classe, keep: !!keep}));
  for (const c of campos) pistas.push({palavras: [norm(c.rotulo)], chave: c.chave});
  const a = acharPistas(toks, pistas);
  let fim = a.length ? a[0].ini : toks.length;
  // "pedido de barreiro para Maria": o nome depois de "para" não ajuda a achar o espaço
  for (let i = 0; i < fim; i++) if (/^(para|pra|pro)$/.test(toks[i].n) && i > 0) { const resto = toks.slice(i + 1, fim); if (resto.some(t => /^[A-ZÀ-Ý]/.test(t.o))) { fim = i; break; } }
  return textoDe(original, toks, 0, fim);
}

// ── ficha (mensagem com os campos preenchidos) ──
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function mostrar(c: Campo, v: unknown): string {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (c.tipo === 'data') return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? br(String(v)) : String(v);
  if (c.tipo === 'urgencia') return URGENCIAS[String(v)] || String(v);
  if (c.tipo === 'sim') return v === true ? 'Sim' : v === false ? 'Não' : String(v);
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}
const ICONE_CLASSE: Partial<Record<Classe, string>> = {telefone: '📞', endereco: '🏠', referencia: '🧭', bairro: '📍', solicitante: '🙋', responsavel: '👷', observacao: '📝', prazo: '⏰', inicio: '📅', nome: '👤'};
// campos da conta (conta.ts): local, tipo, mês, valor…
const ICONE_CHAVE: Record<string, string> = {local: '🏢', tipo: '🧾', mes: '🗓️', valor: '💰', venc: '⏰', pago: '✅', pagamento: '📅', fatura: '🔖', inscricao: '🔢', fornecedor: '🏭', leitura: '📟', consumo: '📈'};
export const iconeCampo = (c: Campo) => ICONE_CHAVE[c.chave] || (c.chave === 'description' ? '🏷️' : c.chave === 'urgencia' ? '🚦' : c.chave === 'prioritario' ? '⭐' : ICONE_CLASSE[c.classe as Classe] || (c.tipo === 'data' ? '📅' : c.tipo === 'numero' ? '🔢' : c.tipo === 'opcoes' || c.tipo === 'multi' ? '☑️' : '▫️'));
/** Linhas da ficha: só os campos preenchidos (os vazios ficam no botão Corrigir). */
export function linhasFicha(campos: Campo[], valores: Valores): string[] {
  return campos.map(c => { const v = mostrar(c, valores[c.chave]); return v ? `${iconeCampo(c)} <b>${esc(c.rotulo)}:</b> ${esc(v)}` : ''; }).filter(Boolean);
}
export const faltando = (campos: Campo[], valores: Valores) => campos.filter(c => c.obrigatorio && !mostrar(c, valores[c.chave]));

/** Registro pronto para gravar em items (o banco põe autor e secretaria). */
export function registro(grupo: Rec, campos: Campo[], valores: Valores, extras: {geo?: Rec | null; hoje: string; ordem: number}) {
  const ef: Rec = {origem: 'telegram'};
  for (const c of campos) {
    const v = valores[c.chave];
    if (v === undefined || v === null || v === '') continue;
    if (c.chave.startsWith('ef:')) ef[c.chave.slice(3)] = v;
  }
  if (campos.some(c => c.chave === 'solicitante')) ef.solicitante = typeof valores.solicitante === 'string' ? valores.solicitante : '';
  if (campos.some(c => c.chave === 'urgencia')) ef.urgencia = typeof valores.urgencia === 'string' ? valores.urgencia : 'verde';
  if (campos.some(c => c.chave === 'prioritario')) ef.prioritario = valores.prioritario === true;
  if (extras.geo) ef.geo_location = extras.geo;
  ef.show_external_geolocation = !!extra(grupo).default_external_geolocation;
  return {
    atividade_id: grupo.id,
    description: String(valores.description || '').trim() || 'Lançamento pelo Telegram',
    observacao: typeof valores.observacao === 'string' ? valores.observacao : '',
    responsaveis: typeof valores.responsaveis === 'string' ? valores.responsaveis.toUpperCase() : '',
    start_date: typeof valores.start_date === 'string' && valores.start_date ? valores.start_date : extras.hoje,
    deadline_date: typeof valores.deadline_date === 'string' && valores.deadline_date ? valores.deadline_date + 'T12:00:00-03:00' : null,
    status: 'pendente', concluded: 0, item_icon: '📋', order_num: extras.ordem,
    extra_fields: ef,
  };
}

/** Geolocalização no mesmo formato do site (extra_fields.geo_location). */
export function geoDoTelegram(loc: Rec, now = Date.now()) {
  const lat = Number(loc?.latitude), lng = Number(loc?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {latitude: lat, longitude: lng, accuracy: Math.round(Number(loc.horizontal_accuracy) || 0), maps_url: `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`, captured_at: new Date(now).toISOString(), source: 'telegram'};
}
export {hojeRecife};
