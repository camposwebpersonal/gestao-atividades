// IA grátis do Pepe (Ricardo, 15/12/2026: "inserir algum tipo de ia grátis nele para ele ficar mais inteligente ...
// e poder de certa forma conversar com as pessoas ... deixar essa estrutura dele mais humanizada"; escolheu o Groq).
//
// Como funciona:
//  • A IA só ENTENDE o pedido e CONVERSA. Ela nunca vê os dados do site: recebe a frase da pessoa, as últimas falas
//    da conversa (sem resultados) e a lista do que o Pepe sabe fazer. Responde em JSON:
//      {"tipo":"conversa","texto":"..."}                 → o Pepe responde isso (cumprimento, dúvida, pergunta de volta)
//      {"tipo":"pedido","frase":"...","fala":"..."}      → o Pepe roda a frase no MESMO código de hoje (números de verdade)
//  • Secretaria da Mulher: nada que fale de mulheres atendidas, atendimentos, violência, Sala Lilás etc. vai para a IA.
//  • Fila grátis: Groq (cada modelo com a sua cota) → Cloudflare Workers AI → Pepe de sempre. Quando uma responde 429 ou
//    acaba a cota, passa para a próxima; acabando todas (ou sem chave), devolve null e o Pepe responde como antes, sem travar.
//  • Chaves nos segredos da função (Supabase → Edge Functions → Secrets): GROQ_API_KEY, CLOUDFLARE_ACCOUNT_ID e
//    CLOUDFLARE_AI_TOKEN. Nunca no site nem no GitHub.
import {AsyncLocalStorage} from 'node:async_hooks';
import {TELAS} from './telas.ts';

type Rec = Record<string, unknown>;
export type Fala = {r: 'u' | 'p'; t: string};
export type RespostaIa = {tipo: 'conversa'; texto: string} | {tipo: 'pedido'; frase: string; fala?: string};
type Ctx = {grupos?: {name: string; secName?: string; mulher?: boolean}[]; historico?: Fala[]};

/** Fila de IAs grátis (Ricardo, 15/12/2026: quando a cota de uma acaba, entra a próxima; acabando todas, o Pepe de hoje).
 *  1) Groq: cada modelo tem a sua cota (~100 pedidos/dia cada).  2) Cloudflare Workers AI: 10.000 "neurons"/dia, zera 00:00 UTC.
 *  Nenhuma das duas usa o que recebe para treinar modelos (Groq: console.groq.com/docs/your-data; Cloudflare: política do Workers AI). */
export type Provedor = {id: string; url: string; chave: string; modelos: string[]};
export function provedores(): Provedor[] {
  const out: Provedor[] = [];
  const groq = env('GROQ_API_KEY').trim();
  if (groq) out.push({id: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', chave: groq, modelos: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']});
  const conta = env('CLOUDFLARE_ACCOUNT_ID').trim().replace(/[^a-f0-9]/gi, ''), cf = env('CLOUDFLARE_AI_TOKEN').trim();
  if (conta && cf) out.push({id: 'cloudflare', url: `https://api.cloudflare.com/client/v4/accounts/${conta}/ai/v1/chat/completions`, chave: cf, modelos: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/qwen/qwen3-30b-a3b-fp8']});
  return out;
}
const TEMPO_MS = 9000;
const esgotado = new Map<string, number>(); // provedor:modelo → até quando não tentar (ms)

const env = (k: string) => { try { return (globalThis as unknown as {Deno?: {env: {get(k: string): string | undefined}}}).Deno?.env.get(k) || ''; } catch { return ''; } };
export const iaLigada = () => provedores().length > 0;

// Uma volta da IA não chama a IA de novo (a frase que ela devolveu roda só no Pepe de sempre).
const volta = new AsyncLocalStorage<boolean>();
export const dentroDaIa = () => volta.getStore() === true;
export const semIa = <T>(fn: () => Promise<T>) => volta.run(true, fn);

const dobra = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Assuntos da Secretaria da Mulher e dados pessoais: nunca vão para a IA. */
const SENSIVEL = /\b(mulher(es)?|lilas|atendid[ao]s?|atendimentos?|acolhid[ao]s?|acolhimentos?|vitimas?|violencias?|agress(ao|oes|or|ores|ora|oras)|agredid[ao]s?|protetivas?|abrigos?|denuncias?|boletins?|b\.?o\.?|estupro|abuso|assedio|maria da penha|feminicidio|cpf|rg|nis|cartao do sus|prontuarios?|gestantes?|gravidas?|laudos?)\b/;
export const sensivel = (txt: string) => SENSIVEL.test(dobra(txt)) || /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(txt);

/** A frase cita alguém ou algo dos cadastros da Secretaria da Mulher? (nome de uma mulher atendida, bairro de uma ficha…)
 *  O Pepe procura nos espaços da Mulher que o login vê: a frase inteira, os nomes com letra maiúscula e cada par de palavras.
 *  Achou alguma coisa, ou a busca falhou: true, e a frase NÃO vai para a IA (o Pepe responde sozinho, como sempre). */
export async function citaMulher(txt: string, procurar: (trecho: string) => Promise<number>): Promise<boolean> {
  const t = String(txt || '').trim();
  if (!t) return false;
  const nomes = (t.match(/\b\p{Lu}[\p{L}'’-]{1,}/gu) || []).join(' ');
  const ws = dobra(t).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(w => w.length >= 3);
  const pares = ws.slice(0, -1).map((w, i) => `${w} ${ws[i + 1]}`).slice(0, 8);
  const trechos = [...new Set([t, nomes, ...pares].map(x => x.trim()).filter(Boolean))];
  try { return (await Promise.all(trechos.map(procurar))).some(n => n > 0); } catch { return true; }
}

/** Cara de conversa ou de frase que o Pepe de sempre pode não entender (vale chamar a IA). */
const CONVERSA = /^(oi+|ola|opa|e ai|eai|bom dia|boa tarde|boa noite|tudo (bem|bom|certo|joia)|como (vai|voce esta|vc esta|esta)|quem (e|eh) voce|quem e vc|qual (e |eh )?(o )?seu nome|voce (e|eh|pode|consegue|sabe|faz)|vc (e|pode|consegue|sabe|faz)|obrigad|valeu|me (ajuda|ajude|explica|diz|fala|conta)|preciso|quero|queria|gostaria|tem como|da pra|sera que|por favor|pfv|pf)\b/;
export function pareceConversa(txt: string) {
  const n = dobra(txt).replace(/[^a-z0-9 ?]/g, ' ').trim();
  if (!n || n.length > 600) return false;
  return CONVERSA.test(n) || n.includes('?') || n.split(' ').filter(Boolean).length >= 3;
}

const ate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
/** O que a IA pode saber: o que o Pepe faz e os nomes dos espaços que o login vê (só nomes, nunca registros). */
export function instrucoes(ctx: Ctx = {}) {
  const telas = TELAS.map(t => `- ${t.nome}: ${t.faz}${t.pedir.length ? ` (ex.: ${t.pedir.slice(0, 2).join('; ')})` : ''}`).join('\n');
  const espacos = [...new Set((ctx.grupos || []).filter(g => !g.mulher).map(g => ate(String(g.name || '').trim(), 40)).filter(Boolean))].slice(0, 70);
  return `Você é o PEPE, o assistente do site Gestão de Atividades da Prefeitura de Sertânia (Pernambuco). Fala português do Brasil, simpático, gentil e direto, como um colega prestativo. Frases curtas, no máximo 3, sem markdown.

Você NÃO vê os dados do site. Nunca diga números, valores, datas, nomes de pessoas, situações ou resultados de registros: quem busca é o Pepe. Quando a pessoa quiser qualquer informação, lista, relatório, PDF, gráfico, foto, fatura, conta, plano, lançamento ou busca, responda "pedido" com uma frase curta e clara no estilo dos exemplos, que o Pepe executa, mantendo os nomes, lugares e períodos que a pessoa disse.

Quando for só conversa (cumprimento, agradecimento, "quem é você", "o que você faz", elogio, desabafo), responda "conversa". Se não der para saber o que ela quer, responda "conversa" com UMA pergunta curta e dê 2 exemplos do que pode pedir. Não fale de assuntos fora do trabalho da Prefeitura além de uma resposta educada.

Responda SOMENTE um JSON, sem nada antes ou depois, num destes formatos:
{"tipo":"conversa","texto":"..."}
{"tipo":"pedido","frase":"...","fala":"frase curta e simpática sem números, ex.: Claro! Vou buscar isso para você."}

Exemplos de frases que o Pepe entende:
- relatório da iluminação deste mês
- pendentes da secretaria de obras
- pdf das contas de energia do mês passado
- gráfico de barras dos lançamentos de cada secretaria
- seguros vencidos / multas vencidas / extintores vencidos
- leite desta quinzena
- plano anual da secretaria de saúde
- fotos do poço do sítio X
- quantos lançamentos concluídos esta semana?
- onde fica a auditoria?
- lançar luminária queimada na rua X

Telas do site:
${telas}
${espacos.length ? `\nEspaços que essa pessoa vê no site: ${espacos.join('; ')}.` : ''}`;
}

/** Tira do texto o que parece documento ou telefone antes de mandar para a IA. */
const limpar = (s: string) => ate(String(s || '').replace(/\d[\d.\-/ ]{7,}\d/g, '[número]').trim(), 500);

export function mensagens(txt: string, ctx: Ctx = {}) {
  const hist = (ctx.historico || []).slice(-6).filter(h => h && h.t && !sensivel(h.t))
    .map(h => ({role: h.r === 'u' ? 'user' : 'assistant', content: limpar(h.t)}));
  return [{role: 'system', content: instrucoes(ctx)}, ...hist, {role: 'user', content: limpar(txt)}];
}

/** Lê o JSON da IA (mesmo se vier com texto em volta). null = resposta inválida. */
export function lerResposta(bruto: string): RespostaIa | null {
  const s = String(bruto || ''), i = s.indexOf('{'), f = s.lastIndexOf('}');
  if (i < 0 || f <= i) return null;
  let o: Rec;
  try { o = JSON.parse(s.slice(i, f + 1)); } catch { return null; }
  const limpo = (v: unknown, n: number) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[*_`#]+/g, '').replace(/\s+\n/g, '\n').trim().slice(0, n);
  if (o.tipo === 'pedido') {
    const frase = limpo(o.frase, 200).replace(/^\/+/, '');
    if (!frase) return null;
    const fala = limpo(o.fala, 160);
    return {tipo: 'pedido', frase, fala: fala && !/\d/.test(fala) ? fala : undefined};
  }
  if (o.tipo === 'conversa') {
    const texto = limpo(o.texto, 700);
    return texto ? {tipo: 'conversa', texto} : null;
  }
  return null;
}

type Fetch = typeof fetch;
const proximaMeiaNoiteUtc = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
/** Pergunta à IA. null = IA desligada, assunto sensível, cotas esgotadas ou erro (o Pepe segue como antes). */
export async function interpretar(txt: string, ctx: Ctx = {}, opts: {provedores?: Provedor[]; fetch?: Fetch; agora?: () => number} = {}): Promise<RespostaIa | null> {
  const lista = opts.provedores ?? provedores(), f = opts.fetch || fetch, agora = opts.agora || Date.now;
  if (!lista.length || !txt?.trim() || sensivel(txt)) return null;
  const msgs = mensagens(txt, ctx);
  for (const p of lista) {
    for (const modelo of p.modelos) {
      const k = `${p.id}:${modelo}`;
      if ((esgotado.get(k) || 0) > agora()) continue;
      const extras: Rec = p.id === 'groq' && modelo.startsWith('openai/gpt-oss') ? {reasoning_effort: 'low', include_reasoning: false} : {};
      let pularProvedor = false;
      for (const completo of [true, false]) {
        const corpo: Rec = {model: modelo, messages: msgs, temperature: 0.3, max_tokens: 700, ...(completo ? {...extras, response_format: {type: 'json_object'}} : {})};
        let r: Response;
        try {
          r = await f(p.url, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${p.chave}`}, body: JSON.stringify(corpo), signal: AbortSignal.timeout(TEMPO_MS)});
        } catch (e) { console.error('ia', k, String(e).slice(0, 120)); break; }
        if (r.status === 429) {
          const seg = Number(r.headers.get('retry-after')) || 0;
          esgotado.set(k, seg ? agora() + Math.min(Math.max(seg, 5), 86400) * 1000 : p.id === 'cloudflare' ? proximaMeiaNoiteUtc(agora()) : agora() + 60_000);
          break;
        }
        if (r.status === 401 || r.status === 403) { console.error('ia', p.id, 'chave recusada'); pularProvedor = true; break; }
        if (r.status === 400 && completo) continue; // tenta de novo sem os opcionais
        if (!r.ok) {
          const corpoErro = await r.text().catch(() => '');
          // Cloudflare sem "neurons" no dia: espera a virada 00:00 UTC.
          if (p.id === 'cloudflare' && /neuron|quota|limit|capacity/i.test(corpoErro)) esgotado.set(k, proximaMeiaNoiteUtc(agora()));
          console.error('ia', k, r.status, corpoErro.slice(0, 160));
          break;
        }
        const j = await r.json().catch(() => null) as Rec | null;
        const conteudo = String(((j?.choices as Rec[] | undefined)?.[0]?.message as Rec | undefined)?.content || '');
        const resp = lerResposta(conteudo);
        if (resp) return resp;
        if (completo) continue;
        break;
      }
      if (pularProvedor) break;
    }
  }
  return null;
}
/** Só para os testes: esquece os modelos marcados como esgotados. */
export const _zerarCotas = () => esgotado.clear();
