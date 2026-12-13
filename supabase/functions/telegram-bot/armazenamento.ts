// Aviso no Telegram do Ricardo quando o espaço do plano grátis do Supabase passa de 70% (pedido de 13/12/2026).
// O agendador do banco chama ?armazenamento=1 uma vez por dia; a função só manda mensagem quando o nível sobe
// (70%, 80%, 90%) ou, no mesmo nível, uma vez por semana. Sem dados sensíveis: só os percentuais.
type Rec = Record<string, any>;
export const LIMITE_ARQUIVOS = 1024 ** 3;       // 1 GB de arquivos no plano grátis
export const LIMITE_BANCO = 500 * 1024 ** 2;    // 500 MB de banco no plano grátis
export const RICARDO_USER_ID = '133dcf14-7822-42a2-8573-2adbc8bd6488'; // login RCAMPOS
const SEMANA = 7 * 86400_000;

export const pctDe = (bytes: number, limite: number) => Math.floor((Number(bytes) || 0) / limite * 1000) / 10;
/** 0 abaixo de 70%; senão 70, 80, 90 ou 100. */
export const nivel = (pct: number) => (pct >= 100 ? 100 : pct >= 90 ? 90 : pct >= 80 ? 80 : pct >= 70 ? 70 : 0);
/** Manda de novo só quando o nível sobe ou depois de uma semana no mesmo nível. */
export function deveAvisar(n: number, ultimo: {nivel?: number; em?: string} | null, agora = Date.now()) {
  if (!n) return false;
  if (!ultimo?.em || !ultimo.nivel) return true;
  return n > ultimo.nivel || agora - Date.parse(ultimo.em) >= SEMANA;
}
const mb = (b: number) => (b / 1024 ** 2).toLocaleString('pt-BR', {maximumFractionDigits: 0}) + ' MB';
const pctTxt = (p: number) => String(p).replace('.', ',') + '%';
const barra = (p: number) => { const n = Math.max(0, Math.min(10, Math.round(p / 10))); return '🟩'.repeat(Math.min(n, 7)) + '🟨'.repeat(Math.max(0, Math.min(n, 9) - 7)) + '🟥'.repeat(Math.max(0, n - 9)) + '⬜'.repeat(10 - n); };

export function textoAlerta(uso: {arquivos: number; banco: number}, site: string) {
  const pa = pctDe(uso.arquivos, LIMITE_ARQUIVOS), pb = pctDe(uso.banco, LIMITE_BANCO), maior = Math.max(pa, pb);
  const qual = pa >= pb ? 'o espaço de arquivos' : 'o banco de dados';
  const tom = maior >= 90 ? 'Vale cuidar disso hoje, para nada parar de salvar.' : maior >= 80 ? 'Vale cuidar disso nos próximos dias.' : 'Ainda há folga, então dá para resolver com calma.';
  return [`💾 <b>Espaço do site em ${pctTxt(maior)}</b>`, '',
    `Olá, Ricardo! 👋 ${qual.charAt(0).toUpperCase() + qual.slice(1)} do plano grátis passou do alerta preventivo de 70%. ${tom}`, '',
    `📁 Arquivos: <b>${pctTxt(pa)}</b> · ${mb(uso.arquivos)} de 1 GB`, barra(pa),
    `🗄️ Banco: <b>${pctTxt(pb)}</b> · ${mb(uso.banco)} de 500 MB`, barra(pb), '',
    `🔗 <a href="${site}">Abrir o site</a> e ver o painel de capacidade`].join('\n');
}
export type Uso = {arquivos: number; banco: number};
export const lerUso = (r: Rec | null): Uso | null => (r && isFinite(Number(r.arquivos)) && isFinite(Number(r.banco)) ? {arquivos: Number(r.arquivos), banco: Number(r.banco)} : null);

// Pergunta escrita sobre o espaço (pedido de 13/12/2026): "quanto espaço o site está usando?", "armazenamento", "banco de dados".
// "Espaço" sozinho também é o nome das áreas de lançamento, então só conta junto de palavras de uso ou capacidade.
const semAcento = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function pedeEspaco(txt: string) {
  const n = ' ' + semAcento(txt).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  if (/ (armazenamento|storage|banco de dados|database) /.test(n)) return true;
  return / (espaco|capacidade|disco|memoria) /.test(n) &&
    / (site|sistema|plano|supabase|usad[oa]s?|usando|ocupad[oa]s?|livre|sobra|sobrando|resta|restando|quanto|cheio|lotad[oa]|limite) /.test(n);
}
export function textoUso(uso: Uso, site: string, nome = '') {
  const pa = pctDe(uso.arquivos, LIMITE_ARQUIVOS), pb = pctDe(uso.banco, LIMITE_BANCO), maior = Math.max(pa, pb);
  const tom = maior >= 90 ? '🔴 Está quase no limite. Vale cuidar disso hoje, para nada parar de salvar.'
    : maior >= 70 ? '🟡 Passou do alerta preventivo de 70%. Ainda dá para resolver com calma.'
    : '🟢 Tudo tranquilo, tem bastante folga.';
  return [`💾 <b>Espaço do site agora</b>`, '',
    `${nome ? `Olá, ${nome}! 👋 ` : ''}Aqui está o uso do plano grátis:`, '',
    `📁 Arquivos (fotos e PDFs): <b>${pctTxt(pa)}</b> · ${mb(uso.arquivos)} de 1 GB`, barra(pa),
    `🗄️ Banco de dados: <b>${pctTxt(pb)}</b> · ${mb(uso.banco)} de 500 MB`, barra(pb), '',
    tom, 'Se passar de 70%, eu aviso você aqui sozinho. 😉', '',
    `🔗 <a href="${site}">Abrir o site</a>`].join('\n');
}
export const TEXTO_SO_ADMIN = '🔒 Essa informação de espaço do site fica só com o administrador.\nSe precisar dela, é só falar com ele. 🙂\n\nPara relatórios, toque em <b>📊 Pedir relatório</b>.';
