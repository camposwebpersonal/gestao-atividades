// Contas pelo bot do Telegram: pedido escrito ou PDF da fatura → ficha da conta → salva igual ao site, com o arquivo no lugar comum de anexos.
// Roda com o Node 22 (lê os .ts da função direto, sem compilar).
import assert from 'node:assert/strict';
import * as C from '../supabase/functions/telegram-bot/conta.ts';

const NOW = Date.parse('2026-12-13T12:00:00Z');
const G = 's6QSk44CqxBnHFsT02Z2';
const subs = [
  {id: 'S1', item_id: 'I1', atividade_id: G, description: 'ESCOLA MUNICIPAL CEL. ERNANI GOMES DE ARAÚJO', extra_fields: JSON.stringify({'Conta Contrato': '3191088114'})},
  {id: 'S2', item_id: 'I2', atividade_id: G, description: 'PONTO DE APOIO', extra_fields: {cadastro_id: 'K1'}},
  {id: 'S4', item_id: 'I1', atividade_id: G, description: 'ESCOLA MUNICIPAL JOSÉ BEZERRA', extra_fields: {}},
  {id: 'S5', item_id: 'I1', atividade_id: G, description: 'ESCOLA MUNICIPAL JOSÉ AMARO', extra_fields: {}},
];
const cads = [{id: 'K1', description: 'PONTO DE APOIO (HENRIQUE DIAS)', extra_fields: {'Matrícula': '0006363.4'}}];
const cats = [{id: 'I1', description: 'ESCOLAS'}, {id: 'I2', description: 'ASSISTÊNCIA SOCIAL'}];
const hist = [
  C.histDe({id: 'h1', valor: 14.9, extra_fields: JSON.stringify({subitem_id: 'S2', tipo: 'Água', mes_ano: '11/2026', data_vencimento: '2026-11-28', inscricao: '0006363.4', fornecedor: 'SISAR'})}),
  C.histDe({id: 'h2', valor: 15.2, extra_fields: {subitem_id: 'S2', tipo: 'Água', mes_ano: '10/2026', data_vencimento: '2026-10-28', inscricao: '0006363.4', fornecedor: 'SISAR'}}),
];
const L = C.montarLocais(subs, cads, cats, hist);
const porId = id => L.find(l => l.id === id);

// locais: nome do cadastro ligado, o antigo vira "outro nome", números sem zeros à esquerda
assert.equal(porId('S2').nome, 'PONTO DE APOIO (HENRIQUE DIAS)');
assert.ok(porId('S2').outros.includes('PONTO DE APOIO'));
assert.ok(porId('S2').numeros.includes('63634'));
assert.ok(porId('S1').numeros.includes('3191088114'));

// valores, meses e dias
assert.equal(C.parseValor('R$ 1.234,56'), 1234.56);
assert.equal(C.parseValor('15,15'), 15.15);
assert.equal(C.parseMesAno('dezembro', NOW), '12/2026');
assert.equal(C.parseMesAno('jan', NOW), '01/2026');
assert.equal(C.lerDia('28/12', NOW), '2026-12-28');

// pedido escrito
let r = C.lerConta('lance a conta de água da escola Ernani de dezembro, valor 15,15, vence 28/12', L, {now: NOW});
assert.equal(r.local?.id, 'S1'); assert.equal(r.valores.tipo, 'Água'); assert.equal(r.valores.mes, '12/2026'); assert.equal(r.valores.valor, 'R$ 15,15'); assert.equal(r.valores.venc, '2026-12-28');
r = C.lerConta('cadastre conta de luz escola josé bezerra novembro/2026 R$ 1.234,56 vencimento 05/12/2026 já paga em 04/12', L, {now: NOW});
assert.equal(r.local?.id, 'S4'); assert.equal(r.valores.tipo, 'Luz'); assert.equal(r.valores.valor, 'R$ 1.234,56'); assert.equal(r.valores.pago, true); assert.equal(r.valores.pagamento, '2026-12-04');
r = C.lerConta('conta de luz da escola josé, 230,10', L, {now: NOW});
assert.ok(!r.local); assert.deepEqual(r.locais.map(l => l.id).sort(), ['S4', 'S5']);
r = C.lerConta('lançar conta de água inscrição 0006363.4 15,15 reais', L, {now: NOW});
assert.equal(r.local?.id, 'S2'); assert.equal(r.valores.valor, 'R$ 15,15');
r = C.lerConta('conta de luz escola Ernani consumo 450 kwh 99,90', L, {now: NOW});
assert.equal(r.valores.consumo, '450 kWh');

// histórico do local completa o que falta e avisa duplicada
r = C.lerConta('lance fatura de água do ponto de apoio henrique dias, 15,15', L, {now: NOW});
const av = C.completar(r.valores, r.local, hist, NOW);
assert.equal(r.valores.mes, '12/2026'); assert.equal(r.valores.venc, '2026-12-28'); assert.equal(r.valores.fornecedor, 'SISAR');
assert.ok(av.some(a => /histórico/.test(a)));
const v2 = {tipo: 'Água', mes: '11/2026', valor: 'R$ 99,00'};
assert.ok(C.completar(v2, porId('S2'), hist, NOW).some(a => /Já existe/.test(a)));

// fatura em PDF (texto)
const pdf = 'NEOENERGIA PERNAMBUCO\nCONTA CONTRATO\n3191088114\nREF: 11/2026\nVENCIMENTO\n05/12/2026\nTOTAL A PAGAR R$\n1.234,56\nConsumo 450 kWh\nNOTA FISCAL Nº 001234567';
const f = C.lerFatura(pdf, L, NOW);
assert.equal(f.fatura, true); assert.equal(f.local?.id, 'S1'); assert.equal(f.valores.valor, 'R$ 1.234,56'); assert.equal(f.valores.venc, '2026-12-05'); assert.equal(f.valores.mes, '11/2026'); assert.equal(f.valores.tipo, 'Luz'); assert.equal(f.valores.fornecedor, 'NEOENERGIA');
assert.equal(C.lerFatura('Relatório de atividades da semana', [], NOW).fatura, false);
// fatura da AQUA Pernambuco (sucessora da COMPESA, dez/2026): fornecedor AQUA e o número da ligação (CDC) acha o local
const LA = C.montarLocais([{id: 'S6', item_id: 'I1', atividade_id: G, description: 'CENTRO DE REABILITAÇÃO', extra_fields: {'Matrícula / CDC AQUA': '569369-1'}}], [], cats, []);
const aqua = 'AQUA PERNAMBUCO\nDOCUMENTO AUXILIAR DE NOTA FISCAL DE ÁGUA E SANEAMENTO\nNº DA FATURA\n1971983\nNº DA LIGAÇÃO (CDC)\n569369-1\nMÊS DE REFERÊNCIA\nDEZ/2026\nVENCIMENTO\n20/01/2027\nTOTAL A PAGAR\n87,36\nTAR ÁG PÚBLICA COMPESA 9,58';
const fa = C.lerFatura(aqua, LA, NOW);
assert.equal(fa.valores.fornecedor, 'AQUA'); assert.equal(fa.valores.tipo, 'Água'); assert.equal(fa.valores.inscricao, '569369-1'); assert.equal(fa.local?.id, 'S6'); assert.equal(fa.valores.valor, 'R$ 87,36');

// é conta?
for (const t of ['lance a conta de água da escola', 'cadastre fatura da compesa', 'lance conta do seguro do carro, 300,00', 'conta da escola X valor 20']) assert.ok(C.ehConta(t), t);
for (const t of ['cadastre em quebra molas na rua treze de maio', 'lance um pedido de barreiro para Maria']) assert.ok(!C.ehConta(t), t);
assert.ok(C.ehContaSemVerbo('conta de luz da escola josé, novembro, 230,10'));
assert.ok(!C.ehContaSemVerbo('relatório das contas de luz de novembro'));
assert.ok(!C.ehContaSemVerbo('conta de luz da escola josé'));

// registro igual ao do site
const reg = C.registroConta(porId('S1'), {tipo: 'Luz', mes: '11/2026', valor: 'R$ 1.234,56', venc: '2026-12-05', consumo: '450 kWh', pago: false}, '2026-12-13');
assert.equal(reg.atividade_id, G); assert.equal(reg.valor, 1234.56);
assert.deepEqual({i: reg.extra_fields.item_id, s: reg.extra_fields.subitem_id, m: reg.extra_fields.mes_ano, k: reg.extra_fields.consumo_kwh, p: reg.extra_fields.pago, dp: reg.extra_fields.data_pagamento}, {i: 'I1', s: 'S1', m: '11/2026', k: '450', p: false, dp: ''});

// PDF com várias contas: tabela (uma linha por contrato) e uma fatura por página
const tabelaPdf = ['SISAR - RELACAO DE FATURAS\nReferencia: 12/2026\nInscricao  Unidade  Vencimento  Valor (R$)\n0006363.4  PONTO DE APOIO  28/12/2026  15,15\n3191088114  ESCOLA ERNANI  05/01/2027  1.234,56\n0077777.1  SEM CADASTRO  28/12/2026  9,99\nTOTAL  1.259,70'];
let lote = C.lerFaturas(tabelaPdf, L, NOW);
assert.deepEqual(lote.map(i => i.local?.id || '-'), ['S2', 'S1', '-']);
assert.deepEqual(lote.map(i => i.valores.valor), ['R$ 15,15', 'R$ 1.234,56', 'R$ 9,99']);
assert.equal(lote[1].valores.venc, '2027-01-05'); assert.equal(lote[0].valores.mes, '12/2026'); assert.equal(lote[2].num, '0077777.1'); assert.equal(lote[0].pagina, 1);
const pag = (cc, v) => `NEOENERGIA\nConta contrato: ${cc}\nReferencia 12/2026\nVencimento 28/12/2026\nTotal a pagar R$ ${v}`;
lote = C.lerFaturas([pag('3191088114', '230,10'), 'Informações ao consumidor', pag('0006363.4', '99,00')], L, NOW);
assert.deepEqual(lote.map(i => [i.local?.id, i.pagina, i.valores.valor]), [['S1', 1, 'R$ 230,10'], ['S2', 3, 'R$ 99,00']]);
assert.equal(C.lerFaturas([pag('3191088114', '230,10')], L, NOW).length, 1); // uma fatura só: caminho normal
assert.equal(C.lerFaturas([pag('3191088114', '230,10') + '\nCanhoto: conta contrato 3191088114 total 230,10 ICMS 12,00'], L, NOW).length, 1);

// ── conversa (banco e Telegram de mentira) ──
const {textoRecebido, botao, anexoRecebido} = await import('../supabase/functions/telegram-bot/lancar-fluxo.ts');
const tabelas = {users: [{id: 'u1', display_name: 'RICARDO ABREU'}], entity_images: [], telegram_bot_state: [], anexos: [], anexo_links: [],
  items: [...cats.map(c => ({...c, atividade_id: G})), {...cads[0], atividade_id: 'cad'}, {id: 'I9', description: 'VEÍCULOS', atividade_id: 'SEG'}], subitems: [...subs, {id: 'S9', item_id: 'I9', atividade_id: 'SEG', description: 'AMBULÂNCIA', extra_fields: {Contrato: '5551234'}}],
  contas: [{id: 'h1', atividade_id: G, valor: 14.9, extra_fields: {subitem_id: 'S2', tipo: 'Água', mes_ano: '11/2026', data_vencimento: '2026-11-28', inscricao: '0006363.4', fornecedor: 'SISAR'}}]};
function q(t) { const rows = tabelas[t] || [], filt = []; let head = false, rng = null; const api = {
  select(_c, o) { head = !!o?.head; return api; }, eq(k, v) { filt.push(x => x[k] === v); return api; }, in(k, v) { filt.push(x => v.includes(x[k])); return api; },
  like(k, v) { const p = v.replace('%', ''); filt.push(x => String(x[k]).startsWith(p)); return api; }, order() { return api; }, limit() { return api; }, range(a, b) { rng = [a, b]; return api; },
  maybeSingle() { return Promise.resolve({data: rows.filter(x => filt.every(fn => fn(x)))[0] || null}); },
  then(ok, no) { let d = rows.filter(x => filt.every(fn => fn(x))); if (rng) d = d.slice(rng[0], rng[1] + 1); return Promise.resolve(head ? {count: d.length} : {data: d}).then(ok, no); },
  insert(x) { const lista = [].concat(x).map(y => ({id: y.id || 'A' + (rows.length + 1), ...y})); rows.push(...lista); const row = lista[0]; const p = Promise.resolve({error: null}); p.select = () => ({maybeSingle: async () => ({data: {id: row.id}, error: null})}); return p; },
  upsert(x) { for (const y of [].concat(x)) { if (t === 'telegram_bot_state') tabelas[t] = tabelas[t].filter(z => z.chat_id !== y.chat_id); tabelas[t].push(y); } return Promise.resolve({error: null}); },
  delete() { return {like(k, v) { const p = v.replace('%', ''); tabelas[t] = tabelas[t].filter(x => !String(x[k]).startsWith(p)); return Promise.resolve({}); }}; },
}; return api; }
const msgs = [], subidos = []; let mid = 100;
const ctx = {db: {from: q, rpc: async () => ({data: []}), storage: {from: b => ({upload: async k => { subidos.push(b + ':' + k); return {}; }, remove: async () => ({})})}},
  tg: async m => (m === 'getFile' ? {result: {file_path: 'documents/a.pdf'}} : {ok: true}),
  send: async (c, t, kb) => { msgs.push([t, JSON.stringify(kb || {})]); return {result: {message_id: ++mid}}; },
  show: async (c, id, t, kb) => { msgs.push([t, JSON.stringify(kb)]); },
  gravarEstado: async () => {}, meus: async () => [{id: G, name: 'CONTROLE DE CONTAS', secName: 'ADMINISTRAÇÃO', tipo: 'contas'}, {id: 'SEG', name: 'SEGUROS', secName: 'ADMINISTRAÇÃO', tipo: 'contas'}],
  menu: {}, site: 'https://site/', token: 'T'};
globalThis.fetch = async () => ({ok: true, arrayBuffer: async () => new TextEncoder().encode('%PDF-1.4 teste').buffer});
// leitor de PDF de mentira: o npm:unpdf só existe no servidor; aqui devolve as páginas de globalThis.__pdf (ou falha)
const {register} = await import('node:module');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { return s.startsWith('npm:unpdf') ? {url: 'data:text/javascript,' + encodeURIComponent('export const getDocumentProxy = async () => { if (!globalThis.__pdf) throw new Error("sem texto"); return {}; }; export const extractText = async () => ({text: globalThis.__pdf});'), shortCircuit: true} : n(s, c); }`));
const erro = console.error; console.error = () => {};
const dest = {id: 'r1', user_id: 'u1', nome: 'Ricardo'}, st = {};
await anexoRecebido(ctx, 'c', dest, st, {message_id: 5, document: {file_id: 'P1', file_unique_id: 'UP1', file_name: 'fatura.pdf', mime_type: 'application/pdf', file_size: 5000}});
assert.match(msgs.at(-1)[0], /Recebi/);
assert.ok(await textoRecebido(ctx, 'c', dest, st, 'lance a conta de água do ponto de apoio henrique dias, 15,15'));
assert.equal(st.lanc.modo, 'conta'); assert.equal(st.lanc.grp, G); assert.equal(st.lanc.valores._local, 'S2');
assert.match(msgs.at(-1)[0], /Confira a conta[\s\S]*Dez\/2026[\s\S]*R\$ 15,15[\s\S]*1 PDF/);
assert.ok(await textoRecebido(ctx, 'c', dest, st, 'vence 30/12'));
assert.equal(st.lanc.valores.venc, '2026-12-30');
await botao(ctx, 'c', 101, dest, st, 'Lok');
const salva = tabelas.contas.at(-1);
assert.equal(salva.valor, 15.15); assert.equal(salva.extra_fields.subitem_id, 'S2'); assert.equal(salva.updated_by_name, 'RICARDO ABREU · Telegram');
assert.equal(tabelas.anexos.length, 1); assert.equal(tabelas.anexos[0].mime, 'application/pdf'); assert.match(tabelas.anexos[0].path, new RegExp(`^${G}/\\d{4}/\\d{2}/[0-9a-f-]+\\.pdf$`));
assert.deepEqual(tabelas.anexo_links.map(l => [l.entidade, l.entidade_id]), [['conta', salva.id]]);
assert.match(msgs.at(-1)[0], /Conta lançada com sucesso[\s\S]*1 arquivo guardado/);
assert.equal(tabelas.telegram_bot_state.length, 0);
// local parecido: botões para escolher
delete st.lancFeito;
assert.ok(await textoRecebido(ctx, 'c', dest, st, 'conta de luz da escola josé, novembro, 230,10'));
assert.equal(st.lanc.cand.length, 2); assert.match(msgs.at(-1)[1], /Ll:0/);
await botao(ctx, 'c', 101, dest, st, 'Ll:1');
assert.equal(st.lanc.valores._local, 'S5');
// arquivo que não dá para guardar
await anexoRecebido(ctx, 'c', dest, st, {message_id: 9, document: {file_id: 'D', file_unique_id: 'UD', file_name: 'a.docx', mime_type: 'application/msword'}});
assert.match(msgs.at(-1)[0], /JPG, PNG ou WEBP\) e PDF/);
await anexoRecebido(ctx, 'c', dest, st, {message_id: 10, document: {file_id: 'G', file_unique_id: 'UG', file_name: 'grande.pdf', mime_type: 'application/pdf', file_size: 11 * 1024 * 1024}});
assert.match(msgs.at(-1)[0], /10 MB/);
// PDF com várias faturas, de controles diferentes: lista para conferir → tirar uma → salvar todas com o PDF ligado a cada uma
delete st.lanc; delete st.lancFeito;
globalThis.__pdf = ['SISAR - RELACAO DE FATURAS\nReferencia: 12/2026\n0006363.4  PONTO DE APOIO  28/12/2026  15,15\n3191088114  ESCOLA ERNANI  05/01/2027  1.234,56\n5551234  AMBULANCIA  10/01/2027  300,00\n0077777.1  SEM CADASTRO  28/12/2026  9,99'];
const nContas = tabelas.contas.length, nLinks = tabelas.anexo_links.length;
await anexoRecebido(ctx, 'c', dest, st, {message_id: 11, document: {file_id: 'P2', file_unique_id: 'UP2', file_name: 'faturas-dezembro.pdf', mime_type: 'application/pdf', file_size: 9000}});
assert.equal(st.lote.itens.length, 4);
assert.deepEqual(st.lote.itens.map(i => i.grp || '-'), [G, G, 'SEG', '-']);
assert.match(msgs.at(-1)[0], /Encontrei 4 contas[\s\S]*PONTO DE APOIO[\s\S]*AMBULÂNCIA[\s\S]*Local não encontrado[\s\S]*Total: R\$ 1\.559,70/);
assert.match(msgs.at(-1)[1], /Salvar as 3 prontas[\s\S]*Lq:e:3/);
assert.equal(tabelas.telegram_bot_state.length, 0); // o PDF vai com a lista, não fica pendurado
// corrigir uma pela ficha e voltar
await botao(ctx, 'c', 120, dest, st, 'Lq:e:0');
assert.match(msgs.at(-1)[0], /Conta 1 de 4/); assert.match(msgs.at(-1)[1], /Pronto, voltar à lista/);
assert.ok(await textoRecebido(ctx, 'c', dest, st, 'valor 16,00'));
await botao(ctx, 'c', 120, dest, st, 'Lok');
assert.ok(!st.lanc); assert.equal(st.lote.itens[0].v.valor, 'R$ 16,00');
// corrigir por texto e tirar a que não tem local
assert.ok(await textoRecebido(ctx, 'c', dest, st, '2 vence 06/01/2027'));
assert.equal(st.lote.itens[1].v.venc, '2027-01-06');
await botao(ctx, 'c', 120, dest, st, 'Lq:d:3');
assert.equal(st.lote.itens.length, 3); assert.match(msgs.at(-1)[1], /Salvar as 3 contas/);
await botao(ctx, 'c', 120, dest, st, 'Lq:ok');
assert.equal(tabelas.contas.length, nContas + 3);
assert.deepEqual(tabelas.contas.slice(-3).map(c => [c.atividade_id, c.valor, c.extra_fields.subitem_id]), [[G, 16, 'S2'], [G, 1234.56, 'S1'], ['SEG', 300, 'S9']]);
assert.equal(tabelas.anexos.filter(a => a.atividade_id === 'SEG').length, 1);
const novos = tabelas.anexo_links.slice(nLinks);
assert.equal(novos.length, 3); assert.ok(novos.every(l => l.entidade === 'conta' && l.pagina === 1));
assert.match(msgs.at(-1)[0], /3 contas lançadas com sucesso[\s\S]*CONTROLE DE CONTAS[\s\S]*SEGUROS[\s\S]*PDF ficou guardado em cada controle/);
assert.ok(!st.lote); assert.equal(st.lancFeito.modo, 'lote');
console.error = erro;
console.log('telegram-conta: ok');
