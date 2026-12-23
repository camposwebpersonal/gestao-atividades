#!/usr/bin/env node
// PDF do bot do Telegram = PDF do site (regra do Ricardo, 13/12/2026: "se um sistema gera o PDF com um
// layout, em outros lugares que se referem a esse sistema tem que ter exatamente o mesmo layout").
// Em vez de manter uma cópia do desenho, o bot leva junto o PRÓPRIO código de PDF do site:
// este script empacota os arquivos abaixo (sem mudar nada neles) em supabase/functions/telegram-bot/site-pdf.js.
// O pacote NÃO vai na publicação da função: o bot o baixa do próprio site (GitHub Pages) e só o usa se a
// impressão digital bater com a de site-pdf-hash.ts (gerado junto). Assim nenhum código novo roda no bot
// sem uma nova publicação da função, e a publicação continua pequena.
//
// Uso:  node tools/bot-pdf-site.mjs           (gera o pacote; precisa do esbuild: npm i -g esbuild, ou NODE_PATH)
//       node tools/bot-pdf-site.mjs --check   (só confere se o pacote está em dia com o site; não precisa de esbuild)
// Mudou um desses arquivos do site? Rode o script e publique a função de novo (ver AGENTS.md › Telegram).
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'supabase/functions/telegram-bot/site-pdf.js');
const HASH = join(ROOT, 'supabase/functions/telegram-bot/site-pdf-hash.ts');
const sha = t => createHash('sha256').update(t).digest('hex');
const HASH_TS = t => `// GERADO por tools/bot-pdf-site.mjs. Impressão digital do site-pdf.js que o bot aceita rodar.\nexport const SITE_PDF_SHA256 = '${sha(t)}';\n`;
// Ordem importa: os scripts comuns do site (IIFE) entram na mesma ordem do index.html.
export const SCRIPTS = ['js/pdf-rodape.js', 'js/contas-pdf-neuro.js', 'js/seguros-pdf.js', 'js/fichas-locais.js', 'js/contas-completo.js', 'js/cadastro-links.js', 'js/contas-facil.js', 'js/leite-dados.js', 'js/controle-leite.js'];
export const MODULES = ['js/pdf-records.js', 'js/demand-pdf.js', 'js/demand-report.js', 'js/pdf-tabela.js', 'js/record-fields.js', 'js/report-options.js', 'js/atendimento-meta.js', 'js/plano-anual-pdf.js', 'js/veiculo-mulher-pdf.js', 'js/veiculo-mulher-dados.js', 'js/acoes-mulher-pdf.js', 'js/acoes-mulher-dados.js', 'js/mulher-bairros-pdf.js', 'js/mulher-bairros-dados.js', 'js/atividade-pdf.js', 'js/custom-fields.js', 'js/field-labels.js'];
const FILES = [...SCRIPTS, ...MODULES].sort();

export const impressao = () => FILES.map(f => `${f} ${createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex').slice(0, 16)}`).join('\n');
const CABECALHO = h => `// GERADO por tools/bot-pdf-site.mjs a partir do código de PDF do site. NÃO EDITE À MÃO.\n// Fontes (sha256):\n${h.split('\n').map(l => '//   ' + l).join('\n')}\n`;

if (process.argv.includes('--check')) {
  const atual = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const hashOk = existsSync(HASH) && readFileSync(HASH, 'utf8') === HASH_TS(atual);
  if (!atual.startsWith(CABECALHO(impressao())) || !hashOk) { console.error('site-pdf.js está desatualizado: rode  node tools/bot-pdf-site.mjs  e publique a função telegram-bot.'); process.exit(1); }
  console.log('site-pdf.js em dia com o código de PDF do site.');
  process.exit(0);
}

const req = createRequire(import.meta.url);
let esbuild;
for (const p of [process.env.ESBUILD_PATH, 'esbuild', '/tmp/pdfchk/node_modules/esbuild'].filter(Boolean)) { try { esbuild = req(p); break; } catch (_) { /* tenta o próximo */ } }
if (!esbuild) { console.error('esbuild não encontrado (npm i esbuild, ou ESBUILD_PATH=...).'); process.exit(1); }

// Janela e documento de mentira: o código do site roda igual, sem navegador. Nada vaza para o globalThis do bot.
const SHIM = `globalThis.__SITE_WIN__ ||= {}; globalThis.__SITE_DOC__ ||= {querySelector: s => s === '.nav-trail' ? {textContent: globalThis.__SITE_WIN__.__navTrail || ''} : null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}};`;
const ENTRY = `import './__shim';\n${SCRIPTS.map(f => `import './${f}';`).join('\n')}\nimport './js/pdf-records.js';\nimport './js/field-labels.js';\nexport {generateDemandPdf} from './js/demand-pdf.js';\nexport {gerarPlanoAnualPdf} from './js/plano-anual-pdf.js';\nexport {gerarVeiculoMulherPdf, gerarRoteiroVisitasPdf} from './js/veiculo-mulher-pdf.js';\nexport {gerarAcoesMulherPdf} from './js/acoes-mulher-pdf.js';\nexport {gerarMulherBairrosPdf} from './js/mulher-bairros-pdf.js';\nexport {gerarPdfAtividade} from './js/atividade-pdf.js';\nexport const W = globalThis.__SITE_WIN__;\n`;

const r = await esbuild.build({
  stdin: {contents: ENTRY, resolveDir: ROOT, sourcefile: 'bot-entry.js', loader: 'js'},
  bundle: true, format: 'iife', globalName: '__sitePdf', target: 'es2022', minify: true, legalComments: 'none', write: false, charset: 'utf8',
  define: {window: 'globalThis.__SITE_WIN__', document: 'globalThis.__SITE_DOC__'},
  plugins: [{name: 'site', setup(b) {
    b.onResolve({filter: /^\.\/__shim$/}, () => ({path: '__shim', namespace: 'shim'}));
    b.onLoad({filter: /.*/, namespace: 'shim'}, () => ({contents: SHIM, loader: 'js'}));
    // imports do site levam ?v=hash (cache do navegador): aqui o arquivo é o mesmo
    b.onResolve({filter: /\?v=/}, a => ({path: resolve(a.resolveDir, a.path.replace(/\?v=.*$/, ''))}));
  }}],
});
const texto = CABECALHO(impressao()) + r.outputFiles[0].text;
writeFileSync(OUT, texto);
writeFileSync(HASH, HASH_TS(texto));
console.log(`site-pdf.js gerado (${Math.round(r.outputFiles[0].text.length / 1024)} KB).`);
