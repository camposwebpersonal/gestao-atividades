// 🎯 Plano anual: contagem por situação e PDF no padrão do site (mesmo código que o PEPE, bot do Telegram, usa).
// Uso: node tests/plano-anual.test.mjs   (o PDF só é conferido se o jsPDF estiver instalado: NODE_PATH=... ou npm i jspdf)
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {writeFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

globalThis.window = globalThis;
const {resumoPlano, STATUS_PLANO, gerarPlanoAnualPdf} = await import('../js/plano-anual-pdf.js');

const itens = [
  {plano_id: 'p', secao: 'Calendário anual de ações', codigo: '3.10', titulo: 'Outubro • Outubro Rosa', mes: 10, periodo: 'Outubro', status: 'executado', status_em: '2027-10-30T12:00:00Z', status_por_nome: 'Ana', ordem: 2, parceiras: ['Saúde'], descricao: 'Prevenção e diagnóstico precoce do câncer de mama.'},
  {plano_id: 'p', secao: 'Calendário anual de ações', codigo: '3.1', titulo: 'Janeiro • Janeiro Branco', mes: 1, status: 'execucao', ordem: 1, parceiras: []},
  {plano_id: 'p', secao: 'Metas, indicadores e orçamento', codigo: '8.2', titulo: 'Ações itinerantes', meta: '9', status: 'planejamento', ordem: 3},
  {plano_id: 'p', secao: 'Metas, indicadores e orçamento', codigo: '8.3', titulo: 'Cobertura das UBS', status: 'qualquer', ordem: 4},
];
const r = resumoPlano(itens);
assert.deepEqual([r.total, r.executado, r.execucao, r.planejamento], [4, 1, 1, 2], 'situação desconhecida conta como planejamento');
assert.equal(r.pct, 25);
assert.equal(resumoPlano([]).pct, 0);
assert.deepEqual(Object.keys(STATUS_PLANO), ['planejamento', 'execucao', 'executado']);
console.log('ok - contagem por situação');

let jsPDF;
try { jsPDF = createRequire(import.meta.url)('jspdf').jsPDF; } catch (_) {
  for (const p of (process.env.NODE_PATH || '').split(':').filter(Boolean)) { try { jsPDF = createRequire(join(p, 'x.js'))('jspdf').jsPDF; break; } catch (_) { /* próximo */ } }
}
if (!jsPDF) { console.log('ok - PDF não conferido aqui (jsPDF não instalado)'); process.exit(0); }
let salvo;
window.jspdf = {jsPDF: function (...a) { const d = new jsPDF(...a); d.save = nome => { salvo = {nome, bytes: Buffer.from(d.output('arraybuffer'))}; return d; }; return d; }};
await gerarPlanoAnualPdf([{id: 'p', ano: 2027, titulo: 'Plano Anual de Trabalho 2027', lema: 'Mulheres, direitos e cidadania', vigencia: 'Janeiro a dezembro de 2027', secretaria_id: 's'}], itens, () => 'Secretaria da Mulher', {completo: true, responsaveis: {p: ['Ana Souza']}});
assert.ok(salvo, 'PDF gerado');
assert.match(salvo.nome, /^PLANO-ANUAL-2027-SECRETARIA-DA-MULHER-\d{4}-\d{2}-\d{2}\.pdf$/);
let txt = '';
try { const dir = mkdtempSync(join(tmpdir(), 'plano-')); writeFileSync(join(dir, 'p.pdf'), salvo.bytes); txt = execFileSync('pdftotext', ['-layout', join(dir, 'p.pdf'), '-'], {encoding: 'utf8'}); } catch (_) { /* sem pdftotext */ }
if (txt) {
  for (const t of ['PLANO ANUAL 2027', 'SECRETARIA DA MULHER', 'Executado', 'Em execução', 'Em planejamento', 'Outubro Rosa', 'Ana Souza', 'câncer de mama', 'Metas, indicadores e orçamento']) assert.ok(txt.includes(t), 'PDF tem: ' + t);
  assert.ok(txt.indexOf('3.1 ') < txt.indexOf('3.10'), 'itens na ordem do plano');
}
console.log('ok - PDF do plano anual no padrão do site' + (txt ? ' (texto conferido)' : ''));
