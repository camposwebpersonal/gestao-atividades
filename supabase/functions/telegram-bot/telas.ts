// "Onde fica…", "como uso…", "o que é…" sobre uma tela do site (Ricardo, 15/12/2026: o Pepe sabe tudo do site).
// A lista das telas é a mesma do Pepe do site: js/pepe-telas.js. Só explica onde fica e o que pedir; nenhum dado sai daqui.
import '../../../js/pepe-telas.js';
import {SITE} from './relatorio.ts';

type Tela = {id: string; ic: string; nome: string; onde: string; faz: string; pedir: string[]; k: string};
const API = (globalThis as unknown as {__pepeTelas: {TELAS: Tela[]; achar: (f: string) => Tela[]; dobra: (s: string) => string}}).__pepeTelas;
export const TELAS = API.TELAS;

const DUVIDA = /^(onde (fica|esta|encontro|acho|vejo|abro)|onde e que|como (eu )?(uso|abro|acesso|mexo|funciona|lanco|faco|vejo|cadastro)|como e que|o que e|o que sao|oque e|para que serve|pra que serve|me (explica|ensina)|explica|ensina|tem (tela|area|controle) de|existe (tela|area|controle))\b/;
const esc = (t: string) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A tela de que a frase fala, quando é uma dúvida de "onde fica / como uso". null = não é isso. */
export function perguntaDeTela(txt: string): Tela | null {
  const n = API.dobra(txt);
  if (!n || n.length > 160 || !DUVIDA.test(n)) return null;
  return API.achar(txt)[0] || null;
}
export function textoTela(t: Tela) {
  const pedir = t.pedir.length ? `\n\n💬 Aqui no Telegram, peça por exemplo: ${t.pedir.map(p => `<i>${esc(p)}</i>`).join(', ')}.` : '';
  return `${t.ic} <b>${esc(t.nome)}</b>\n${esc(t.faz)}\n\n📍 No site: ${esc(t.onde)}.${pedir}\n\nSe a tela não aparecer para você, peça acesso a quem administra o sistema.\n🔗 ${SITE}`;
}
