// O Pepe sabe tudo do site (Ricardo, 15/12/2026: "esse Pepe tem que saber de tudo tudo tudo do site, inclusive
// coisas novas que forem implantadas"). Este teste falha quando aparece no site algo que o catálogo do Pepe
// (docs/pepe-catalogo.json) não cobre: um módulo, uma tabela, um controle (extra_fields.controle_*), uma página
// especial, uma tela do menu, um arquivo js/ ou um destino de secretaria. Também confere que cada tela do mapa
// (js/pepe-telas.js) tem a ajuda completa no Pepe do site (js/ajuda-robo.js) e que as "provas" do catálogo existem
// de verdade no código do Pepe do site e do Telegram.
// Rodar: node tests/pepe-catalogo.test.mjs   ·   Ver o que o site tem hoje: node tests/pepe-catalogo.test.mjs --listar
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = p => readFileSync(join(ROOT, p), 'utf8');
const ls = (d, re) => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)).filter(f => re.test(f)).sort().map(f => `${d}/${f}`) : []);
const todos = (txt, re) => [...txt.matchAll(re)].map(m => m[1]);
const uniq = a => [...new Set(a)].sort();

// ── o que o site tem hoje ──
const JS = ls('js', /\.js$/);
const BOT = ls('supabase/functions/telegram-bot', /\.ts$/);
const MIG = ls('supabase/migrations', /\.sql$/);
const textoJs = JS.map(ler).join('\n');
const textoSite = textoJs + '\n' + ler('index.html');

export function descobrir() {
  const modulos = todos(ler('js/modulos.js'), /\{id:'([a-z_]+)', ?label:/g);
  const tabelas = uniq([
    ...todos(textoJs + BOT.map(ler).join('\n'), /\.from\(\s*['"]([a-z_][a-z0-9_]*)['"]\s*\)/g),
    ...todos(textoJs, /collection\(\s*supabase\s*,\s*['"]([a-z_][a-z0-9_]*)['"]/g),
    ...todos(textoJs, /\bTABLE\s*=\s*['"]([a-z_][a-z0-9_]*)['"]/g),
    ...MIG.flatMap(f => todos(ler(f), /create table (?:if not exists )?(?:public\.)?"?([a-z_][a-z0-9_]*)"?/gi).map(s => s.toLowerCase()))
  ]).filter(t => !/^(storage|auth)$/.test(t));
  const controles = uniq(todos(textoJs, /\b(controle_[a-z]+(?:_[a-z]+)*)\b/g));
  const paginas = uniq([...todos(textoJs, /workspacePages\[\s*['"]([\w-]+)['"]\s*\]\s*=/g), ...todos(textoJs, /workspacePages\?\?=\{\}\)\.(\w+)\s*=/g),
    ...todos(textoJs, /workspacePages\s*=\s*\{(?:\.\.\.\([^)]*\)\s*,\s*)?['"]([\w-]+)['"]\s*:/g)]);
  const vistas = uniq(todos(textoSite, /setView\(\s*['"]([a-z-]+)['"]/g));
  const destinos = uniq(todos(ler('js/modulos.js'), /destinations\.push\(\{id:'([a-z_]+)'/g));
  return {modulos, tabelas, controles, paginas, vistas, destinos, arquivos: JS};
}

if (process.argv.includes('--listar')) { console.log(JSON.stringify(descobrir(), null, 1)); process.exit(0); }

const CAT = JSON.parse(ler('docs/pepe-catalogo.json'));
const TELAS = (() => { const g = {}; new Function('globalThis', 'window', ler('js/pepe-telas.js'))(g, undefined); return g.__pepeTelas.TELAS; })();
const AJUDA = ler('js/ajuda-robo.js');
const ENTRADAS = new Set(todos(AJUDA, /^\s{4}\{id: '([a-zA-Z]+)'/gm));
const idsTelas = new Set(TELAS.map(t => t.id));
const erros = [];

// 1) toda tela do mapa tem ajuda completa no site, e o Telegram usa o mesmo mapa
for (const t of TELAS) {
  if (!ENTRADAS.has(t.id)) erros.push(`Tela "${t.id}" (js/pepe-telas.js) sem ajuda no Pepe do site: falta {id: '${t.id}', …} em js/ajuda-robo.js`);
  for (const k of ['ic', 'nome', 'onde', 'faz', 'k']) if (!String(t[k] || '').trim()) erros.push(`Tela "${t.id}" sem "${k}" em js/pepe-telas.js`);
}
assert.ok(ler('supabase/functions/telegram-bot/telas.ts').includes("js/pepe-telas.js"), 'o Telegram precisa ler o mesmo mapa das telas');

// 2) cada coisa do site está no catálogo, com uma cobertura que existe
const COB = /^(tela:[a-zA-Z]+|ajuda:[a-zA-Z]+|busca|relatorio|interno: .{8,}|suporte: .{8,}|outro sistema: .{8,})$/;
function conferir(secao, itens) {
  const mapa = CAT[secao] || {};
  for (const it of itens) {
    const v = mapa[it];
    if (v === undefined) { erros.push(`${secao}: "${it}" existe no site e o Pepe não conhece. Ensine ao Pepe (site e Telegram) e registre em docs/pepe-catalogo.json › ${secao}.`); continue; }
    const vs = Array.isArray(v) ? v : [v];
    for (const c of vs) {
      if (!COB.test(c)) { erros.push(`${secao}: "${it}" com cobertura inválida "${c}"`); continue; }
      if (c.startsWith('tela:') && !idsTelas.has(c.slice(5))) erros.push(`${secao}: "${it}" aponta para a tela "${c.slice(5)}", que não está em js/pepe-telas.js`);
      if (c.startsWith('ajuda:') && !ENTRADAS.has(c.slice(6))) erros.push(`${secao}: "${it}" aponta para a ajuda "${c.slice(6)}", que não está em js/ajuda-robo.js`);
    }
  }
  for (const it of Object.keys(mapa)) if (!itens.includes(it) && !(CAT.so_no_banco || []).includes(it)) erros.push(`${secao}: "${it}" está no catálogo mas não existe mais no site (tire do catálogo)`);
}
const D = descobrir();
for (const s of ['modulos', 'tabelas', 'controles', 'paginas', 'vistas', 'destinos', 'arquivos']) conferir(s, D[s]);

// 3) as provas: o código do Pepe responde mesmo por cada recurso
for (const [nome, provas] of Object.entries(CAT.provas || {})) {
  for (const p of provas) {
    const [arq, ...resto] = p.split('::'), trecho = resto.join('::');
    if (!existsSync(join(ROOT, arq))) { erros.push(`prova "${nome}": arquivo ${arq} não existe`); continue; }
    if (!ler(arq).includes(trecho)) erros.push(`prova "${nome}": ${arq} não tem mais "${trecho}"`);
  }
}

// 4) o Pepe do Telegram acha a tela certa quando perguntam "onde fica / como uso"
const {perguntaDeTela, textoTela} = await import('../supabase/functions/telegram-bot/telas.ts');
for (const [frase, id] of [['onde fica a auditoria da defesa civil?', 'auditoria'], ['como uso o controle de extintores', 'extintores'],
  ['onde fica a captação de água?', 'agua'], ['como lanço o leite recebido', 'leite'], ['onde vejo as multas dos carros', 'frota'],
  ['o que é o plano anual', 'plano'], ['onde fica a agenda da prefeita', 'agenda'], ['como funciona a perfuração de poços', 'pocos']]) {
  const t = perguntaDeTela(frase);
  if (t?.id !== id) erros.push(`Telegram: "${frase}" devia levar à tela "${id}" e levou a "${t?.id || 'nada'}"`);
}
for (const frase of ['extintores vencidos', 'quantos pendentes no saneamento?', 'o que está atrasado?', 'leite desta quinzena', 'joão'])
  if (perguntaDeTela(frase)) erros.push(`Telegram: "${frase}" é pedido de relatório/busca, não "onde fica"`);
assert.match(textoTela(TELAS.find(t => t.id === 'auditoria')), /AUDITORIA[\s\S]*github\.io/);

if (erros.length) {
  console.error(`pepe-catalogo: ${erros.length} problema(s)\n - ` + erros.join('\n - '));
  process.exit(1);
}
console.log(`pepe-catalogo: ok (${D.modulos.length} módulos, ${D.tabelas.length} tabelas, ${D.controles.length} controles, ${D.paginas.length + D.vistas.length + D.destinos.length} telas, ${D.arquivos.length} arquivos, ${TELAS.length} telas no mapa do Pepe)`);
