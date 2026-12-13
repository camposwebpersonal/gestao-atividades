#!/usr/bin/env node
// O robozinho do site entende os pedidos de relatório do MESMO jeito que o bot do Telegram
// ("saneamento novembro só pendentes pdf", "quebra molas semana passada"): em vez de copiar a lógica,
// este script tira só os tipos do arquivo do bot (supabase/functions/telegram-bot/periodo.ts) e grava
// js/bot-periodo.js, que o navegador carrega. Nada muda no código, só some o TypeScript.
//
// Uso:  node tools/robo-periodo.mjs          (gera)
//       node tools/robo-periodo.mjs --check  (falha se o js estiver velho)
// Mudou periodo.ts? Rode o script (tests/robo-periodo.test.mjs avisa).
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'supabase/functions/telegram-bot/periodo.ts');
const OUT = join(ROOT, 'js/bot-periodo.js');
export const gerar = () => '// GERADO por tools/robo-periodo.mjs a partir de supabase/functions/telegram-bot/periodo.ts. NÃO EDITE À MÃO.\n'
  + stripTypeScriptTypes(readFileSync(SRC, 'utf8'), {mode: 'strip'}).replace(/[ \t]+$/gm, '');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const novo = gerar();
  if (process.argv.includes('--check')) {
    if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== novo) { console.error('js/bot-periodo.js está velho: rode  node tools/robo-periodo.mjs'); process.exit(1); }
    console.log('js/bot-periodo.js em dia com periodo.ts.');
  } else { writeFileSync(OUT, novo); console.log('js/bot-periodo.js gerado.'); }
}
