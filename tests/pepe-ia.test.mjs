// IA grátis do Pepe (Ricardo, 15/12/2026): Groq → Cloudflare → Pepe de sempre. A IA só entende e conversa; nunca vê dados,
// e nada da Secretaria da Mulher vai para ela.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {interpretar, lerResposta, sensivel, citaMulher, pareceConversa, mensagens, instrucoes, _zerarCotas, semIa, dentroDaIa} from '../supabase/functions/telegram-bot/ia.ts';

const GROQ = {id: 'groq', url: 'https://groq.test/chat', chave: 'g', modelos: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']};
const CF = {id: 'cloudflare', url: 'https://cf.test/chat', chave: 'c', modelos: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast']};
const ok = conteudo => new Response(JSON.stringify({choices: [{message: {content: conteudo}}]}), {status: 200});
const falso = respostas => { const chamadas = []; const f = async (url, init) => { const corpo = JSON.parse(init.body); chamadas.push({url, corpo, auth: init.headers.Authorization}); const r = respostas.shift(); return typeof r === 'function' ? r(corpo) : r; }; f.chamadas = chamadas; return f; };

// leitura do JSON
assert.deepEqual(lerResposta('{"tipo":"conversa","texto":"Oi! Tudo bem?"}'), {tipo: 'conversa', texto: 'Oi! Tudo bem?'});
assert.deepEqual(lerResposta('claro: {"tipo":"pedido","frase":"/pendentes da secretaria de obras","fala":"Já vou ver!"} ok'), {tipo: 'pedido', frase: 'pendentes da secretaria de obras', fala: 'Já vou ver!'});
assert.equal(lerResposta('{"tipo":"pedido","frase":"contas do mês","fala":"São 36 contas"}').fala, undefined, 'fala com número não sai (a IA não inventa dados)');
assert.equal(lerResposta('{"tipo":"conversa","texto":"<b>oi</b> **tudo**"}').texto, 'oi tudo');
assert.equal(lerResposta('não sei'), null);
assert.equal(lerResposta('{"tipo":"outro"}'), null);

// Secretaria da Mulher e documentos nunca vão para a IA
for (const t of ['quantas mulheres foram atendidas?', 'atendimentos da Sala Lilás', 'violência doméstica no bairro', 'medida protetiva da Maria', 'cpf 123.456.789-00']) assert.ok(sensivel(t), t);
for (const t of ['relatório da iluminação', 'tudo bem?', 'pendentes de obras']) assert.ok(!sensivel(t), t);

// cara de conversa
for (const t of ['tudo bem?', 'quem é você', 'preciso das contas de luz do mês passado', 'oi pepe']) assert.ok(pareceConversa(t), t);
for (const t of ['João Neto', 'pipa']) assert.ok(!pareceConversa(t), t);

// o que vai para a IA: só nomes de telas/espaços (sem os da Mulher), a frase e falas antigas sem assunto sensível; números longos mascarados
const ins = instrucoes({grupos: [{name: 'ILUMINAÇÃO PÚBLICA'}, {name: 'ATENDIMENTOS DA REDE', mulher: true}]});
assert.match(ins, /ILUMINAÇÃO PÚBLICA/); assert.doesNotMatch(ins, /ATENDIMENTOS DA REDE/);
assert.match(ins, /Nunca diga números/);
const ms = mensagens('ligar para 87 99999-1234 sobre a luminária', {historico: [{r: 'u', t: 'mulheres atendidas hoje'}, {r: 'p', t: 'Claro!'}]});
assert.equal(ms.length, 3, 'fala sensível do histórico ficou de fora');
assert.doesNotMatch(ms.at(-1).content, /99999/);

// sem provedor, ou assunto sensível: não chama nada
{ const f = falso([]); assert.equal(await interpretar('tudo bem?', {}, {provedores: [], fetch: f}), null); assert.equal(f.chamadas.length, 0); }
{ const f = falso([]); assert.equal(await interpretar('mulheres atendidas', {}, {provedores: [GROQ], fetch: f}), null); assert.equal(f.chamadas.length, 0); }

// cota esgotada no 1º modelo do Groq → 2º modelo
_zerarCotas();
{
  const f = falso([new Response('', {status: 429, headers: {'retry-after': '120'}}), ok('{"tipo":"conversa","texto":"Olá!"}')]);
  assert.deepEqual(await interpretar('tudo bem?', {}, {provedores: [GROQ, CF], fetch: f, agora: () => 1000}), {tipo: 'conversa', texto: 'Olá!'});
  assert.deepEqual(f.chamadas.map(c => c.corpo.model), ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']);
  assert.equal(f.chamadas[0].auth, 'Bearer g');
  // o 1º modelo fica de lado até a hora que o Groq mandou
  const f2 = falso([ok('{"tipo":"conversa","texto":"Oi"}')]);
  await interpretar('oi', {}, {provedores: [GROQ], fetch: f2, agora: () => 60_000});
  assert.equal(f2.chamadas[0].corpo.model, 'qwen/qwen3.8-27b');
}
// Groq todo esgotado → Cloudflare; Cloudflare sem cota → null (Pepe de sempre)
_zerarCotas();
{
  const f = falso([new Response('', {status: 429}), new Response('', {status: 429}), ok('{"tipo":"pedido","frase":"contas de energia do mês passado","fala":"Vou buscar!"}')]);
  const r = await interpretar('preciso das contas de luz do mês passado', {}, {provedores: [GROQ, CF], fetch: f, agora: () => 0});
  assert.deepEqual(r, {tipo: 'pedido', frase: 'contas de energia do mês passado', fala: 'Vou buscar!'});
  assert.equal(f.chamadas[2].url, 'https://cf.test/chat'); assert.equal(f.chamadas[2].auth, 'Bearer c');
}
_zerarCotas();
{
  const f = falso([new Response('', {status: 429}), new Response('', {status: 429}), new Response('{"errors":[{"message":"daily free allocation of 10,000 neurons exceeded"}]}', {status: 429})]);
  assert.equal(await interpretar('tudo bem?', {}, {provedores: [GROQ, CF], fetch: f, agora: () => 0}), null);
  const f2 = falso([]);
  assert.equal(await interpretar('tudo bem?', {}, {provedores: [GROQ, CF], fetch: f2, agora: () => 30_000}), null, 'tudo esgotado: nem tenta');
  assert.equal(f2.chamadas.length, 0);
}
// erro de rede, 400 (tenta sem os opcionais) e chave recusada
_zerarCotas();
{
  const f = falso([new Response('bad', {status: 400}), ok('{"tipo":"conversa","texto":"Oi"}')]);
  assert.deepEqual(await interpretar('oi', {}, {provedores: [GROQ], fetch: f}), {tipo: 'conversa', texto: 'Oi'});
  assert.ok(f.chamadas[0].corpo.response_format && !f.chamadas[1].corpo.response_format);
  const f2 = falso([new Response('', {status: 401}), ok('{"tipo":"conversa","texto":"Oi do CF"}')]);
  assert.deepEqual(await interpretar('oi', {}, {provedores: [GROQ, CF], fetch: f2}), {tipo: 'conversa', texto: 'Oi do CF'}, 'chave do Groq recusada: pula para o Cloudflare');
  const f3 = falso([() => { throw new Error('rede'); }, ok('lixo'), ok('lixo')]);
  assert.equal(await interpretar('oi', {}, {provedores: [GROQ], fetch: f3}), null);
}
// ── Secretaria da Mulher: nenhum dado pessoal pode chegar a uma IA de fora (promessa ao Ricardo, 15/12/2026) ──
// Ficha falsa de uma mulher atendida: se qualquer pedaço dela aparece na frase, a frase não vai para a IA.
const FICHA = {nome: 'Josefa Cândida Bezerra', bairro: 'Vila Cohab', telefone: '87 98888-7777'};
const procurar = async trecho => { const n = trecho.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return /josefa|candida|bezerra|vila cohab/.test(n) ? 1 : 0; };
assert.equal(await citaMulher('quero falar sobre a Josefa Cândida', procurar), true);
assert.equal(await citaMulher('o que tem de novo na vila cohab amanhã', procurar), true);
assert.equal(await citaMulher('preciso das contas de luz do mês passado', procurar), false);
assert.equal(await citaMulher('tudo bem?', async () => { throw new Error('banco fora'); }), true, 'busca falhou: na dúvida, não vai para a IA');
// o código do bot: a IA só é chamada num lugar, depois das travas, e só recebe a frase, os nomes dos espaços e o histórico
{
  const bot = readFileSync(new URL('../supabase/functions/telegram-bot/index.ts', import.meta.url), 'utf8');
  const ia = readFileSync(new URL('../supabase/functions/telegram-bot/ia.ts', import.meta.url), 'utf8');
  assert.deepEqual([...ia.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]).sort(), ['./telas.ts', 'node:async_hooks'], 'ia.ts não pode ler dados do site');
  const chamadas = [...bot.matchAll(/\binterpretar\(([^)]*)\)/g)].map(m => m[1].trim());
  assert.deepEqual(chamadas, ['txt, {grupos, historico}'], 'a IA recebeu algo além da frase, dos espaços e do histórico');
  const corpo = bot.slice(bot.indexOf('async function tentarIa'), bot.indexOf('async function pedidoEscrito'));
  const antes = corpo.slice(0, corpo.indexOf('interpretar('));
  assert.match(antes, /sensivel\(txt\)/, 'faltou a trava de assunto da Mulher antes da IA');
  assert.match(antes, /citaMulher\(txt, procurar\)/, 'faltou procurar a frase nos cadastros da Mulher antes da IA');
  assert.match(antes, /grupos\.filter\(g => g\.mulher\)/);
  assert.doesNotMatch(corpo, /interpretar\([^)]*\b(r|b|linhas|itens|dados|montar|relatorio)\b/, 'resultado de busca indo para a IA');
}
// com a ficha na frase e no histórico, nada dela sai num pedido à IA
_zerarCotas();
{
  const f = falso([ok('{"tipo":"conversa","texto":"Oi"}')]);
  await interpretar('oi, tudo bem?', {grupos: [{name: 'FICHAS DA REDE', mulher: true}], historico: [{r: 'u', t: `atendimento da ${FICHA.nome}, ${FICHA.telefone}`}]}, {provedores: [GROQ], fetch: f});
  const enviado = JSON.stringify(f.chamadas.map(c => c.corpo));
  for (const v of [...Object.values(FICHA), 'FICHAS DA REDE', '98888']) assert.ok(!enviado.includes(v), `"${v}" foi para a IA`);
}
// uma volta da IA não chama a IA de novo
assert.equal(dentroDaIa(), false);
await semIa(async () => assert.equal(dentroDaIa(), true));
console.log('ok - pepe-ia');
