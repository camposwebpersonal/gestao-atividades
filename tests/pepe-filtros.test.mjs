// Bateria do Pepe (site e Telegram): cada pedido escrito tem que trazer SÓ os registros que batem com os
// filtros do próprio sistema e mostrar esses filtros no topo (Ricardo, 13/12/2026: "PDF de poços perfurados e
// não pagos" trouxe as solicitadas). Cada caso confere o resultado contra um filtro feito à mão, direto nos dados.
// Roda antes de cada publicação (npm test / CI) e também pelo bot (supabase/functions/telegram-bot/periodo.ts).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lerCondicoes, condicoesLabel, norm} from '../js/bot-periodo.js';

globalThis.window = globalThis;
await import('../js/report-filters.js');

// ── os poços: campos e nomes lidos do próprio js/perfuracao-pocos.js (os mesmos filtros da tela) ──
const fonte = readFileSync(new URL('../js/perfuracao-pocos.js', import.meta.url), 'utf8');
assert.match(fonte, /const paymentPending=p=>drillingStatus\(p\)==='executada'&&V\(p,'status_pagamento'\)!=='pago';/, 'regra de pagamento pendente da tela de poços mudou: revise o Pepe');
assert.match(fonte, /const drillingStatus=p=>V\(p,'status_perfuracao','executada'\)==='solicitada'\?'solicitada':'executada';/);
const camposPocos = Function('return ' + fonte.match(/campos:(\[\{key:'status_perfuracao'[\s\S]*?\}\]),\n/)[1])();
assert.equal(camposPocos.length, 2);
// Os nomes têm que ser os mesmos dos filtros da tela (selects e atalhos).
for (const n of ['Executadas', 'Solicitadas (a executar)', 'Pagamento pendente', 'Pagamento realizado', 'Situação da perfuração', 'Situação do pagamento']) assert.ok(fonte.includes(n), 'nome do filtro da tela: ' + n);

const V = (p, k, d) => p[k] ?? d;
const drill = p => V(p, 'status_perfuracao', 'executada') === 'solicitada' ? 'solicitada' : 'executada';
const pag = p => V(p, 'status_pagamento') === 'pago' ? 'pago' : drill(p) === 'executada' ? 'pendente' : '';

// Mesmo retrato do banco em 13/12/2026: 32 executadas e não pagas, 21 solicitadas, 15 pagas.
const PG = 'gp', wells = [];
let n = 0;
const add = (k, perf, pagto, mes) => { for (let i = 0; i < k; i++) wells.push({id: 'w' + (++n), item_id: n % 2 ? 'ip1' : 'ip2', atividade_id: PG, description: 'SÍTIO ' + n, responsaveis: n % 3 ? 'JOSÉ' : 'MARIA', start_date: `2026-${mes}-${String(1 + (n % 27)).padStart(2, '0')}`, status_perfuracao: perf, status_pagamento: pagto, registro_tipo: 'poco'}); };
add(20, 'executada', 'pendente', '10'); add(12, 'executada', 'pendente', '11');
add(11, 'solicitada', 'pendente', '10'); add(10, 'solicitada', 'pendente', '11');
add(9, 'executada', 'pago', '09'); add(6, 'executada', 'pago', '10');
add(2, undefined, undefined, '10'); // sem status gravado: a tela trata como executada e pagamento pendente

// ── grupos comuns com campos de escolha ──
const items = [
  {id: 'ip1', atividade_id: PG, description: 'PERFURADOR A'}, {id: 'ip2', atividade_id: PG, description: 'PERFURADOR B'}];
const CEM = 'gc', VEI = 'gv';
const combos = [];
['LIGADA', 'DESLIGADA'].forEach(l => ['LIGADA', 'DESLIGADA'].forEach(a => combos.push({LUZ: l, 'ÁGUA': a})));
combos.forEach((c, i) => [0, 1, 2].forEach(k => items.push({id: `c${i}${k}`, atividade_id: CEM, description: `CEMITÉRIO ${i}${k}`, extra_fields: JSON.stringify(c), created_at: '2026-10-10T12:00:00Z', concluded: k === 2 ? 1 : 0})));
const vcombos = [];
['SIM', 'NÃO'].forEach(sg => ['PAGO', 'EM ABERTO'].forEach(pg => vcombos.push({SEGURO: sg, PAGAMENTO: pg})));
vcombos.forEach((c, i) => [0, 1].forEach(k => items.push({id: `v${i}${k}`, atividade_id: VEI, description: `VEÍCULO ${i}${k}`, extra_fields: c, created_at: '2026-11-10T12:00:00Z', concluded: 0})));
items.push({id: 'vx', atividade_id: VEI, description: 'VEÍCULO SEM DADOS', extra_fields: {}, created_at: '2026-11-10T12:00:00Z'});
const tpl = (g, name, opts) => ({atividade_id: g, field_name: name, field_type: 'combobox', options: JSON.stringify(JSON.stringify(opts)), scope: 'item'});

globalThis.S = {
  secs: [{id: PG, name: 'Perfuração de Poços', extra_fields: JSON.stringify({controle_pocos: 1, modulo: 'atendimentos'})}, {id: CEM, name: 'CEMITÉRIOS'}, {id: VEI, name: 'VEÍCULOS DA EDUCAÇÃO'}, {id: 'gs', name: 'GRUPO SECRETO'}],
  secretarias: [{id: 's1', name: 'SECRETARIA DE AGRICULTURA'}, {id: 's2', name: 'SECRETARIA DE INFRAESTRUTURA'}],
  items, subitems: wells,
  fieldTemplates: [tpl(CEM, 'LUZ', ['LIGADA', 'DESLIGADA']), tpl(CEM, 'ÁGUA', ['LIGADA', 'DESLIGADA']), tpl(VEI, 'SEGURO', ['SIM', 'NÃO']), tpl(VEI, 'PAGAMENTO', ['PAGO', 'EM ABERTO']), tpl(PG, 'STATUS DO POÇO', ['SECO', 'DEU AGUA'])]
};
globalThis.pocosFiltroInfo = gid => ({wells: wells.filter(w => w.atividade_id === gid), numero: w => 'POÇO ' + w.id.slice(1), campos: camposPocos,
  valor: (p, k) => k === 'status_perfuracao' ? drill(p) : k === 'status_pagamento' ? pag(p) : V(p, k)});
const grupos = [{id: PG, name: 'Perfuração de Poços', secId: 's1', secName: 'SECRETARIA DE AGRICULTURA'}, {id: CEM, name: 'CEMITÉRIOS', secId: 's2', secName: 'SECRETARIA DE INFRAESTRUTURA'}, {id: VEI, name: 'VEÍCULOS DA EDUCAÇÃO', secId: 's2', secName: 'SECRETARIA DE INFRAESTRUTURA'}];
let meusGrupos = grupos;
globalThis.ajudaRobo = {_acesso: () => ({grupos: meusGrupos, secretarias: S.secretarias, atual: null, atualSec: null, contas: false})};
const R = await import('../js/ajuda-relatorio.js');
const NOW = Date.parse('2026-12-13T15:00:00-03:00');

let casos = 0;
const igual = (a, b, msg) => { casos++; assert.deepEqual([...a].sort(), [...b].sort(), msg); };

// ── 1) poços: todas as combinações, escritas de vários jeitos ──
const pedidosPocos = []; // os mesmos pedidos vão também para o Pepe do Telegram (seção 6)
const PERF = {
  executada: ['perfurados', 'perfuradas', 'PERFURADOS', 'executados', 'executadas', 'já perfurados', 'que foram perfurados', 'perfurado', 'ja executados'],
  solicitada: ['solicitados', 'solicitadas', 'não perfurados', 'nao perfurados', 'ainda não executados', 'a executar', 'a perfurar', 'aguardando perfuração', 'sem perfuração', 'NÃO EXECUTADOS'],
  '': ['']
};
const PAG = {
  pago: ['pagos', 'pagas', 'já pagos', 'quitados', 'com pagamento', 'pago', 'PAGOS'],
  pendente: ['não pagos', 'nao pagos', 'não pagas', 'a pagar', 'aguardando pagamento', 'com pagamento pendente', 'pendentes de pagamento', 'sem pagamento', 'pagamento pendente', 'que faltam pagar', 'NAO PAGOS', 'ainda não pagos'],
  '': ['']
};
const PREF = ['PDF de poços ', 'relatório dos poços ', 'me manda o pdf dos poços ', 'pdf poços ', 'Relatório de Perfuração de Poços ', 'poços '];
const PER = [['', null], [' de outubro', '10'], [' em novembro', '11']];
const esperado = (perf, pg, mes) => wells.filter(w => (!perf || drill(w) === perf) && (!pg || pag(w) === pg) && (!mes || w.start_date.slice(5, 7) === mes)).map(w => w.id);
const nomes = {executada: 'Executadas', solicitada: 'Solicitadas (a executar)', pago: 'Pagamento realizado', pendente: 'Pagamento pendente'};

for (const [perf, fp] of Object.entries(PERF)) for (const [pg, fg] of Object.entries(PAG)) {
  if (!perf && !pg) continue;
  fp.forEach((a, i) => {
    const b = fg[i % fg.length];
    for (const [ordem, meio] of [['ab', [a, b]], ['ba', [b, a]]]) {
      const filtros = meio.filter(Boolean).join(' e ');
      PREF.forEach((pre, j) => {
        const [suf, mes] = PER[(i + j) % PER.length];
        const texto = (pre + filtros + suf).replace(/\s+/g, ' ').trim();
        pedidosPocos.push({texto, perf, pg, mes});
        const p = R.entender(texto, NOW);
        assert.ok(p && p.alvo && p.alvo.grupos?.[0] === PG, 'achar o grupo dos poços: ' + texto);
        const {lista} = R.pocosDoPedido(p, PG);
        igual(lista.map(w => w.id), esperado(perf, pg, mes), texto);
        const o = R.opcoesPocos(p, PG);
        igual(o.wellIds, esperado(perf, pg, mes), 'PDF: ' + texto);
        for (const k of [perf, pg].filter(Boolean)) { casos++; assert.ok(o.filtroLabel.includes(nomes[k]), `topo do PDF deve dizer "${nomes[k]}": ${texto} → ${o.filtroLabel}`); }
        for (const k of Object.keys(nomes).filter(k => k !== perf && k !== pg)) { casos++; assert.ok(!o.filtroLabel.includes(nomes[k]), `topo do PDF não pode dizer "${nomes[k]}": ${texto} → ${o.filtroLabel}`); }
        if (mes) { casos++; assert.match(o.filtroLabel, /Período: /, 'período no topo: ' + texto); }
      });
      if (!a || !b) break; // só um filtro: a ordem não muda nada
    }
  });
}
// O pedido exato do Ricardo.
{
  const p = R.entender('PDF de poços perfurados e não pagos', NOW);
  const o = R.opcoesPocos(p, PG);
  igual(o.wellIds, esperado('executada', 'pendente'), 'pedido do Ricardo');
  assert.equal(o.wellIds.length, 34);
  assert.equal(o.filtroLabel, 'Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente');
  const r = R.responder('PDF de poços perfurados e não pagos');
  assert.match(r.html, /Filtro:<\/b> Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente/);
  assert.match(r.html, /<b>34 perfurações<\/b>/);
  assert.ok(!/Solicitada<\/span>/.test(r.html), 'nenhuma solicitada no resumo');
  assert.ok(r.after, 'pediu PDF: entrega no chat');
}
// Sem filtro: todas, e o topo diz isso.
{
  const r = R.responder('relatório dos poços');
  assert.match(r.html, /Filtro:<\/b> Todas as perfurações/);
  assert.equal(R.opcoesPocos(R.entender('relatório dos poços', NOW), PG).wellIds.length, wells.length);
  // Campo de escolha do formulário dos poços continua valendo ("poços secos").
  assert.deepEqual(R.condsDo('pdf dos poços secos', PG).map(c => c.rotulo), ['STATUS DO POÇO']);
}

// ── 2) grupos comuns: campos de escolha (combobox), com e sem acento, negação e combinações ──
const ef = i => typeof i.extra_fields === 'string' ? JSON.parse(i.extra_fields) : (i.extra_fields || {});
const GEN = [
  [CEM, 'relatório dos cemitérios com luz desligada', {LUZ: ['DESLIGADA']}],
  [CEM, 'pdf dos cemiterios com LUZ LIGADA', {LUZ: ['LIGADA']}],
  [CEM, 'cemitérios com água desligada', {'ÁGUA': ['DESLIGADA']}],
  [CEM, 'cemiterios agua desligada e luz ligada pdf', {'ÁGUA': ['DESLIGADA'], LUZ: ['LIGADA']}],
  [CEM, 'pdf dos cemitérios luz ligada e água ligada', {'ÁGUA': ['LIGADA'], LUZ: ['LIGADA']}],
  [CEM, 'relatório dos cemitérios', {}],
  [VEI, 'pdf dos veículos da educação sem seguro', {SEGURO: ['NÃO']}],
  [VEI, 'relatorio veiculos da educacao com seguro', {SEGURO: ['SIM']}],
  [VEI, 'pdf dos veículos da educação pagos', {PAGAMENTO: ['PAGO']}],
  [VEI, 'veículos da educação não pagos pdf', {PAGAMENTO: ['EM ABERTO']}],
  [VEI, 'veículos da educação com pagamento em aberto pdf', {PAGAMENTO: ['EM ABERTO']}],
  [VEI, 'pdf veículos da educação a pagar e sem seguro', {PAGAMENTO: ['EM ABERTO'], SEGURO: ['NÃO']}],
  [VEI, 'pdf veículos da educação com seguro e já pagos', {PAGAMENTO: ['PAGO'], SEGURO: ['SIM']}]
];
for (const [g, texto, cond] of GEN) {
  const p = R.entender(texto, NOW);
  assert.ok(p && p.alvo?.grupos?.[0] === g, 'achar o grupo: ' + texto);
  const exp = items.filter(i => i.atividade_id === g && Object.entries(cond).every(([k, vs]) => vs.includes(ef(i)[k]))).map(i => i.id);
  const c = R.contar([g], p.per, p.f, p.texto);
  igual(c.lista.map(x => x.i.id), exp, texto);
  const o = R.opcoes(p, g);
  if (Object.keys(cond).length) {
    igual(o.pickIds, exp, 'PDF: ' + texto);
    for (const [k, vs] of Object.entries(cond)) { casos++; assert.ok(o.filterLabel.includes(`${k}: ${vs.join(' ou ')}`), `topo do PDF: ${texto} → ${o.filterLabel}`); }
    // "não pagos" nunca mais vira "os que aguardam"
    casos++; assert.ok(!/Só os que aguardam/.test(o.filterLabel), 'sem situação genérica: ' + texto);
  } else assert.equal(o.pickIds, null);
}

// ── 3) frases que não podem inventar filtro ──
for (const t of ['pdf de poços de novembro', 'relatório geral', 'pdf dos cemitérios', 'quantos pedidos tem nos veículos da educação']) {
  for (const g of [PG, CEM, VEI]) { casos++; assert.deepEqual(R.condsDo(t, g), [], 'não inventa filtro: ' + t); }
}
// Valor que serve a dois campos sem dizer qual: não filtra (o topo não mente).
casos++; assert.deepEqual(R.condsDo('pdf dos cemitérios desligados', CEM), []);

// ── 4) acesso: login sem os poços não vê poços ──
meusGrupos = grupos.filter(g => g.id !== PG);
{
  const r = R.responder('PDF de poços perfurados e não pagos');
  casos++; assert.ok(!r || !/34 perfurações|SÍTIO/.test(r.html), 'login sem acesso não vê os poços');
  const p = R.entender('PDF de poços perfurados e não pagos', NOW);
  casos++; assert.ok(!p?.alvo || !p.alvo.grupos?.includes(PG));
}
meusGrupos = grupos;

// ── 5) o leitor puro (o mesmo do Telegram) ──
const L = t => condicoesLabel(lerCondicoes(t, camposPocos));
assert.equal(L('PDF de poços perfurados e não pagos'), 'Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente');
assert.equal(L('poços NÃO PERFURADOS'), 'Situação da perfuração: Solicitadas (a executar)');
assert.equal(norm('Não'), 'nao');
casos += 3;


// ── 6) o Pepe do Telegram: os mesmos pedidos, o mesmo resultado e o mesmo topo ──
const casosSite = casos;
const B = await import('../supabase/functions/telegram-bot/relatorio.ts');
const P = await import('../supabase/functions/telegram-bot/periodo.ts');
const {gerarPdf} = await import('../supabase/functions/telegram-bot/pdf.ts');
// Os filtros dos poços do bot são os da tela (mesma lista do site).
assert.deepEqual(P.CAMPOS_POCOS, camposPocos, 'CAMPOS_POCOS do bot tem que ser igual a pocosFiltroInfo da tela de poços');
for (const w of wells) for (const k of ['status_perfuracao', 'status_pagamento']) { casos++; assert.equal(P.valorPoco({...w}, k), k === 'status_perfuracao' ? drill(w) : pag(w)); }
// Banco de mentira com as mesmas tabelas que o bot lê.
const tabelas = {
  atividades: [{id: PG, name: 'Perfuração de Poços', extra_fields: JSON.stringify({controle_pocos: 1})}, {id: CEM, extra_fields: {}}, {id: VEI, extra_fields: {}}],
  items: items.map(i => ({...i, created_at: i.created_at || '2026-09-01T12:00:00Z', concluded: i.concluded || 0, order_num: 0})),
  subitems: wells.map((w, i) => ({id: w.id, item_id: w.item_id, description: w.description, responsaveis: w.responsaveis, start_date: w.start_date, created_at: w.start_date + 'T12:00:00Z', order_num: i,
    extra_fields: {registro_tipo: 'poco', poco_order: i, numero: 'POÇO ' + (i + 1), solicitante: 'SOLICITANTE ' + i, ...(w.status_perfuracao ? {status_perfuracao: w.status_perfuracao} : {}), ...(w.status_pagamento ? {status_pagamento: w.status_pagamento} : {})}})),
  field_templates: S.fieldTemplates.map((t, i) => ({...t, order_num: i})),
};
const fakeDb = {from(t) {
  const rows = tabelas[t] || [], fs = []; let cnt = false;
  const lista = () => rows.filter(r => fs.every(f => f(r)));
  const q = {select(_, o) { if (o?.head) cnt = true; return q; }, eq(k, v) { fs.push(r => r[k] === v); return q; }, in(k, vs) { fs.push(r => vs.includes(r[k])); return q; },
    gte(k, v) { fs.push(r => String(r[k]) >= v); return q; }, lt(k, v) { fs.push(r => String(r[k]) < v); return q; }, lte(k, v) { fs.push(r => String(r[k]) <= v); return q; },
    order() { return q; }, limit() { return q; }, range(a, b) { return Promise.resolve({data: lista().slice(a, b + 1), error: null}); },
    maybeSingle() { return Promise.resolve({data: lista()[0] || null, error: null}); },
    then(ok, ko) { return Promise.resolve(cnt ? {count: lista().length, data: null, error: null} : {data: lista(), error: null}).then(ok, ko); }};
  return q;
}};
const gruposBot = grupos.map(g => ({...g, modulo: 'atendimentos', tipo: 'itens'}));
const botRel = async (texto, gs = gruposBot) => {
  const e = B.entender(texto, gs, false, NOW);
  if (e.acao !== 'pronto') return {e};
  const gsel = B.escolhidos(gs, e.sel);
  return {e, r: await B.montar(fakeDb, gsel, P.periodo(e.sel.per || 'tudo', NOW), NOW, e.sel.f || {})};
};
for (const {texto, perf, pg, mes} of pedidosPocos) {
  const {e, r} = await botRel(texto);
  assert.equal(e.acao, 'pronto', 'Telegram achou os poços: ' + texto);
  assert.equal(e.sel.grp, PG, 'Telegram: grupo dos poços: ' + texto);
  igual(r.linhas.map(l => l.id), esperado(perf, pg, mes), 'Telegram: ' + texto);
  for (const k of [perf, pg].filter(Boolean)) { casos++; assert.ok(r.filtros.includes(nomes[k]), `Telegram, topo: "${nomes[k]}": ${texto} → ${r.filtros}`); }
  for (const k of Object.keys(nomes).filter(k => k !== perf && k !== pg)) { casos++; assert.ok(!r.filtros.includes(nomes[k]), `Telegram, topo não diz "${nomes[k]}": ${texto} → ${r.filtros}`); }
  casos++; assert.ok(!/aguardando|concluídos/i.test(r.filtros), 'Telegram: sem situação genérica no topo: ' + texto);
  if (mes) { casos++; assert.equal(r.periodo.from.slice(5, 7), mes, 'Telegram, período: ' + texto); }
}
// O pedido exato do Ricardo, no texto e no PDF do bot.
{
  const {r} = await botRel('PDF de poços perfurados e não pagos');
  assert.equal(r.filtros, 'Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente');
  assert.equal(r.linhas.length, 34);
  assert.ok(r.linhas.every(l => /POÇO \d+ · SÍTIO/.test(l.nome) && l.situacao === 'Pagamento pendente'), 'cada linha é um poço executado e não pago');
  assert.match(B.texto(r), /🔎 Situação da perfuração: Executadas · Situação do pagamento: Pagamento pendente/);
  const {jsPDF} = await import('jspdf').catch(() => ({}));
  if (jsPDF) {
    const vistos = [];
    const J = function (...a) { const d = new jsPDF(...a), o = d.text.bind(d); d.text = (t, ...x) => { vistos.push([].concat(t).join(' ')); return o(t, ...x); }; return d; };
    Object.assign(J, jsPDF); J.API = jsPDF.API;
    assert.ok(gerarPdf(J, r, 'Teste').length > 2000);
    const todo = vistos.join('\n');
    casos++; assert.match(todo, /Filtros: Situação da perfuração: Executadas · Situação do pagamento: Pagamento/, 'PDF do Telegram mostra o filtro no topo');
    casos++; assert.ok(!/Solicitadas \(a executar\) \(/.test(todo), 'PDF do Telegram sem a tabela de solicitadas');
  }
}
// Sem filtro: todas as perfurações, e o topo diz isso.
{ const {r} = await botRel('relatório dos poços'); casos++; assert.equal(r.linhas.length, wells.length); casos++; assert.equal(r.filtros, 'Todas as perfurações'); }
// Continuação ("e só os pagos"): vale a nova condição.
{
  const e = B.entender('só os pagos', gruposBot, true, NOW);
  casos++; assert.equal(e.acao, 'continuar');
  const r = await B.montar(fakeDb, [gruposBot[0]], P.periodo('tudo', NOW), NOW, e.f);
  igual(r.linhas.map(l => l.id), esperado('', 'pago'), 'Telegram, continuação: só os pagos');
}
// Grupos comuns no Telegram: os mesmos casos de campos de escolha.
for (const [g, texto, cond] of GEN) {
  const {e, r} = await botRel(texto);
  assert.equal(e.acao, 'pronto', 'Telegram achou: ' + texto);
  assert.equal(e.sel.grp, g, 'Telegram, grupo: ' + texto);
  const exp = items.filter(i => i.atividade_id === g && Object.entries(cond).every(([k, vs]) => vs.includes(ef(i)[k]))).map(i => i.id);
  igual(r.linhas.map(l => l.id), exp, 'Telegram: ' + texto);
  for (const [k, vs] of Object.entries(cond)) { casos++; assert.ok(r.filtros.includes(`${k}: ${vs.join(' ou ')}`), `Telegram, topo: ${texto} → ${r.filtros}`); }
  if (Object.keys(cond).length) { casos++; assert.ok(!/aguardando|concluídos|pagos/i.test(r.filtros.replace(/PAGAMENTO: \w+( \w+)?/g, '')), 'Telegram: sem situação genérica: ' + texto); }
}
// Acesso no Telegram: sem os poços na lista do login, nada de poços.
{
  const {e, r} = await botRel('PDF de poços perfurados e não pagos', gruposBot.filter(g => g.id !== PG));
  casos++; assert.ok(e.acao !== 'pronto' || !B.escolhidos(gruposBot.filter(g => g.id !== PG), e.sel).some(g => g.id === PG), 'Telegram: login sem acesso não vê os poços');
  casos++; assert.ok(!r || !r.linhas.some(l => /SÍTIO/.test(l.nome)));
}
console.log(`Pepe do Telegram: ${casos - casosSite} conferências passaram.`);

console.log(`Pepe: ${casos} conferências de filtro passaram no total (site e Telegram: poços, campos de escolha, acesso).`);
