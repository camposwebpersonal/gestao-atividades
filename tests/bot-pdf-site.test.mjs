// O bot do Telegram usa o próprio código de PDF do site (tools/bot-pdf-site.mjs → site-pdf.js).
// Se algum arquivo de PDF do site mudou e o pacote não foi refeito, o bot cairia no PDF próprio: este teste avisa.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
try { execFileSync(process.execPath, [join(root, 'tools/bot-pdf-site.mjs'), '--check'], {stdio: 'pipe'}); console.log('ok - pacote de PDF do site para o bot em dia'); }
catch (e) { console.error(String(e.stderr || e.message)); process.exit(1); }
