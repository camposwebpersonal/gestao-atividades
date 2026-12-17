// Perguntas livres pelo Telegram (pedido de 13/12/2026): "quantos pendentes no saneamento?", "quanto deu a conta de luz em novembro?",
// "quantos usuários tem o site?". Responde curto, com os números, sempre dentro do que o login de quem pergunta pode ver no site.
// A primeira linha (a que aparece na notificação do celular) nunca traz nome de pessoa nem dado pessoal.
import {norm} from './periodo.ts';
import {ehPergunta, pedeUsuarios} from './periodo.ts';
export {ehPergunta, pedeUsuarios};
import {frase, MODULOS, ehModulo, type Grupo, type Relatorio} from './relatorio.ts';
type Rec = Record<string, any>;


// Palavras de pergunta que só atrapalham a procura do espaço.
const VAZIAS = /\b(quant[oa]s?|qual|quais|temos|tem|tinha|existe[m]?|ha|como|esta|estao|anda|andam|ficou|ficaram|ta|tao|o que|oque|cade|me|diz|diga|fala|fale|conte|mostra|mostre|informa|informe|sabe|voce|pode|dizer|falar|informar|gostaria|quero|preciso|saber|de saber|qtd|qtos|qtas|situacao|status|resumo|ainda|hoje em dia|ai|la|no total|total de|numero de|quantidade de|registrad[oa]s?|cadastrad[oa]s? no site)\b/g;
export const limparPergunta = (txt: string) => norm(txt).replace(/\bme (conta|conte)\b/g, ' ').replace(VAZIAS, ' ').replace(/\s+/g, ' ').trim();

/** Fala de forma geral (sem nomear área): "quantos lançamentos pendentes?", "o que está atrasado?". */
export const perguntaGeral = (txt: string) => / (lancamentos?|demandas?|pendencias?|pendentes?|atrasad[oa]s?|vencid[oa]s?|em aberto|abert[oa]s?|conclu[a-z]*|aguardando|solicitac[a-z]*|pedidos?|tudo|geral|atividades?) /.test(' ' + norm(txt) + ' ');


const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const n = (v: number, um: string, varios: string) => `${v} ${v === 1 ? um : varios}`;

/** Resposta curta com os números do relatório (o detalhe fica nos botões Ver a lista e PDF). */
export function respostaCurta(r: Relatorio, quando: string) {
  const L = [`💬 <b>${esc(r.titulo)}</b>`, `🗓️ ${esc(quando)}${r.filtros ? ` · 🔎 ${esc(r.filtros)}` : ''}`, '', esc(frase(r))];
  if (r.fichas && r.linhas.length && r.linhas.length <= 6) { // poucos locais: vai direto ao prédio e às informações dele
    const F: string[] = [];
    for (const l of r.linhas) F.push(...(F.length ? [''] : []), `📍 <b>${esc(l.nome)}</b>`, `🏛️ ${esc(l.grupo)}`, ...(l.detalhes || []).map(d => `• ${esc(d)}`));
    let cortou = false;
    while (F.join('\n').length > 3800) { F.pop(); cortou = true; }
    return F.join('\n') + (cortou ? '\n\n… o restante está no PDF. 👇' : '');
  }
  const gs = (r.grupos || []).filter(g => g.total).sort((a, b) => b.aguardando - a.aguardando || b.total - a.total);
  if (!r.umGrupo && gs.length > 1) {
    const rot = r.rot;
    L.push('', `📍 <b>${esc(rot?.porGrupo || 'Por espaço')}</b>`);
    for (const g of gs.slice(0, 8)) {
      const pend = g.aguardando - g.atrasados, partes = [n(g.total, 'no total', 'no total')];
      if (pend) partes.push(`${pend} ${rot?.pend || 'aguardando'}`);
      if (g.atrasados) partes.push(`${g.atrasados} ${rot?.late || 'atrasados'}`);
      L.push(`• ${esc(g.name)}: ${partes.join(', ')}`);
    }
    if (gs.length > 8) L.push(`… e mais ${gs.length - 8} espaços.`);
  }
  if (r.total) L.push('', 'Quer ver os nomes? Toque em <b>📝 Ver a lista</b> ou <b>📄 Em PDF</b>. 👇');
  return L.join('\n');
}

/** Exemplos do que dá para perguntar, montados com as áreas que a própria pessoa vê. */
export function exemplos(grupos: Grupo[], admin: boolean) {
  const ex: string[] = [];
  const itens = grupos.filter(g => g.tipo === 'itens' && g.name.length <= 40);
  if (itens[0]) ex.push(`quantos pendentes em ${itens[0].name.toLowerCase()}?`);
  if (itens.length) ex.push('o que está atrasado?');
  if (grupos.some(g => g.tipo === 'contas')) ex.push('quanto deu a conta de luz este mês?');
  if (grupos.some(g => g.tipo === 'contas' && !/seguro/i.test(g.name))) ex.push('qual o relógio do mercado público?');
  if (itens[1]) ex.push(`quantos lançamentos em ${itens[1].name.toLowerCase()} em novembro?`);
  if (grupos.some(g => g.secId === 'mod:frota')) ex.push('como está a frota?');
  if (grupos.some(g => g.tipo === 'contas' && /seguro/i.test(g.name))) ex.push('PDF dos seguros vencidos');
  if (grupos.some(g => /licita/i.test(g.name))) ex.push('contratos a vencer nos próximos 60 dias');
  if (grupos.some(g => /multa/i.test(g.name))) ex.push('PDF das multas vencidas');
  if (grupos.some(g => /recebimento de leite/i.test(g.name))) ex.push('Leite recebido nesta quinzena');
  return admin ? [...ex.slice(0, 4), 'quanto espaço o site está usando?', 'quantos usuários tem o site?'] : ex.slice(0, 6);
}
export function textoNaoEntendi(grupos: Grupo[], admin: boolean, semLogin: boolean) {
  const ex = exemplos(grupos, admin);
  return ['🤔 <b>Não achei isso no site</b>', '',
    'Procurei nos nomes dos grupos e das secretarias, nos lançamentos e cadastros, nas contas, nos seguros, nos contratos, nas multas e no leite recebido.', '',
    'Tente de um destes jeitos:',
    ...ex.map(e => `• <i>${esc(e)}</i>`), '',
    'Eu só respondo sobre o que o seu login pode ver no site. 🙂' + (semLogin ? '\nPara ver tudo o que você vê no site, envie /vincular.' : '')].join('\n');
}

/** Resposta sobre os usuários do site (só administrador). Primeira linha sem nomes. */
export function textoUsuarios(us: Rec[], site: string) {
  const adm = us.filter(u => u.admin), nomes = (l: Rec[]) => l.map(u => esc(String(u.nome || '').trim() || 'sem nome')).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const L = ['👥 <b>Usuários do site</b>', '', `São ${n(us.length, 'login', 'logins')} no total, ${n(adm.length, 'administrador', 'administradores')}.`];
  if (adm.length) L.push('', '🛡️ <b>Administradores</b>', nomes(adm).join(', '));
  const outros = us.filter(u => !u.admin);
  if (outros.length) L.push('', '👤 <b>Demais logins</b>', nomes(outros).slice(0, 60).join(', ') + (outros.length > 60 ? ` … e mais ${outros.length - 60}` : ''));
  L.push('', `🔗 <a href="${site}">Abrir o site</a> para ver as permissões de cada um`);
  return L.join('\n');
}
export const areaNome = (g: Grupo) => (ehModulo(g.secId) ? MODULOS[g.secId.slice(4)]?.label || g.secName : g.secName);
