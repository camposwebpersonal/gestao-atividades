// Busca em tudo do PEPE no Telegram: "João" acha lançamento pelo campo, sem acento, só nos espaços do login, sem telefone.
import assert from 'node:assert/strict';
import {achar, termos, textoBusca, textoNaoAchei, campos, parecidas} from '../supabase/functions/telegram-bot/busca.ts';
const G = [
  {id: 'g1', name: 'MANUTENÇÃO DE ESTRADAS', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
  {id: 'g2', name: 'POSTES', secId: 's1', secName: 'INFRAESTRUTURA', modulo: 'atendimentos', tipo: 'itens'},
];
const itens = [
  {id: 'i1', atividade_id: 'g1', description: 'ESTRADA DO SÍTIO RIACHO', status: 'pendente', concluded: 0, extra_fields: {solicitante: 'João Batista (87) 99999-1234', telefone: '87 98888-7777'}},
  {id: 'i2', atividade_id: 'g2', description: 'POSTE APAGADO RUA JOAO PESSOA', status: 'concluido', concluded: 1, extra_fields: {}},
  {id: 'i3', atividade_id: 'gX', description: 'JOÃO DE OUTRO ESPAÇO', concluded: 0, extra_fields: {}},
  {id: 'i4', atividade_id: 'g2', description: 'POSTE NA PRAÇA', concluded: 0, extra_fields: {cpf: 'joao 123'}},
];
const subs = [{id: 's1', item_id: 'i1', atividade_id: 'g1', description: 'Visita do João', concluded: 0, extra_fields: {}}];
assert.deepEqual(termos('procura o João da Silva'), ['joao', 'silva']);
const b = achar('joão', G, itens, subs);
assert.deepEqual(b.lancamentos.map(a => a.id).sort(), ['i1', 'i2', 's1'], 'acha em campo, no nome e no subitem; não acha fora do acesso nem em campo sensível');
const i1 = b.lancamentos.find(a => a.id === 'i1');
assert.equal(i1.campo, 'Solicitante');
assert.match(i1.trecho, /<b>João<\/b> Batista/);
assert.doesNotMatch(i1.trecho, /9999/, 'telefone fora do trecho');
assert.ok(!campos(itens[0]).some(c => /9888/.test(c.valor)), 'campo telefone fora');
assert.equal(b.lancamentos[0].concluido, false, 'pendentes primeiro');
assert.equal(achar('estradas', G, itens, subs).espacos[0].id, 'g1');
assert.equal(achar('xyzabc', G, itens, subs).total, 0);
assert.equal(achar('de', G, itens, subs).total, 0, 'palavra vazia não busca');
const txt = textoBusca(b, G, 'https://exemplo');
assert.match(txt, /aparece em 3 lançamentos/);
assert.match(txt, /<i>Solicitante:<\/i> <b>João<\/b> Batista/);
assert.match(txt, /MANUTENÇÃO DE ESTRADAS › ESTRADA DO SÍTIO RIACHO/);
assert.doesNotMatch(txt, /9999|98888|OUTRO ESPAÇO/);

// "João Neto" acha "João Marques Neto" (palavras soltas, qualquer ordem, sem acento/maiúscula), RH e contatos também.
const linhas = [
  {fonte: 'items', row: {id: 'p1', atividade_id: 'g2', description: 'JOÃO MARQUES NETO', concluded: 0, extra_fields: {}}},
  {fonte: 'items', row: {id: 'p2', atividade_id: 'g2', description: 'JOAO NETO', concluded: 0, extra_fields: {}}},
  {fonte: 'contatos', row: {id: 'c1', nome: 'João Neto Canil', cargo: 'Veterinário', telefone: '87 98888-1111', email: 'x@y.z'}},
  {fonte: 'responsaveis', row: {id: 'r1', name: 'NETO JOÃO DA SILVA', cpf: '123', contato: '8799'}},
  {fonte: 'contas', row: {id: 'k1', atividade_id: 'gX', nome: 'JOÃO NETO FORA DO ACESSO'}},
  {fonte: 'tabela_nova', row: {id: 'n1', atividade_id: 'g1', titulo: 'Recibo de João Neto'}},
];
for (const q of ['João Neto', 'joao neto', 'NETO JOAO']) {
  const r = achar(q, G, [], [], linhas);
  assert.deepEqual(r.lancamentos.map(a => a.id).sort(), ['p1', 'p2'], q);
  assert.deepEqual(r.outros.map(a => a.id).sort(), ['c1', 'n1', 'r1'], q + ': contatos, responsáveis e tabela nova; nada fora do acesso');
}
const jn = achar('João Neto', G, [], [], linhas);
assert.equal(jn.lancamentos[0].id, 'p2', 'nome igual ao digitado vem primeiro');
const tj = textoBusca(jn, G, 'https://exemplo');
assert.match(tj, /Contatos?|Contato/);
assert.match(tj, /Outros registros/);
assert.doesNotMatch(tj, /98888|x@y|8799|FORA DO ACESSO/, 'sem telefone, e-mail, CPF nem o que o login não vê');
assert.deepEqual(parecidas(['joao', 'nheto'], {nheto: ['neto']}), ['joao neto']);
const na = textoNaoAchei({termo: 'joao nheto', espacos: [], lancamentos: [], outros: [], total: 0, parecidas: ['joao neto']});
assert.match(na, /Procurei/);
assert.match(na, /joao neto/);
assert.doesNotMatch(na, /entender/);
console.log('telegram-busca: ok');

// Regra da busca (Ricardo, 14/12/2026): "postes" faz parte do nome do grupo → o grupo vem antes dos lançamentos.
{
  const bp = achar('postes', G, itens, subs);
  const tp = textoBusca(bp, G, 'https://exemplo');
  assert.ok(bp.espacos.some(g => g.id === 'g2'), 'acha o grupo POSTES');
  assert.match(tp, /aparece em 1 espaço/, 'o resumo começa pelo grupo');
  assert.ok(tp.indexOf('Grupos com esse nome') > -1 && tp.indexOf('Grupos com esse nome') < (tp.indexOf('Lançamentos') === -1 ? Infinity : tp.indexOf('Lançamentos')), 'grupo antes dos lançamentos');
  const tj = textoBusca(achar('joão', G, itens, subs), G, 'https://exemplo');
  assert.doesNotMatch(tj, /Grupos com esse nome/, 'sem grupo com o nome, a ordem continua a mesma');
}
{
  const G2 = [{id: 'e1', name: 'EXPOCOSE 52', secId: 's1', secName: 'CULTURA'}, {id: 'p1', name: 'Perfuração de Poços', secId: 's2', secName: 'AGRICULTURA'}];
  const t2 = textoBusca(achar('poços', G2, [], []), G2, 'https://exemplo');
  assert.ok(t2.indexOf('Perfuração de') < t2.indexOf('E 52'), '"poços": o grupo Poços vem antes de EXPOCOSE');
}

// Pepe esperto (Ricardo, 14/12/2026): "postez" procura "postes"; "lâmpadas" tenta o singular e os sinônimos.
{
  const {buscar, outrasFormas, SINONIMOS} = await import('../supabase/functions/telegram-bot/busca.ts');
  const linhas = {postes: [{fonte: 'items', row: {id: 'x1', atividade_id: 'g2', description: 'POSTES DA RUA VELHA', concluded: 0, extra_fields: {}}}],
    luminaria: [{fonte: 'items', row: {id: 'x2', atividade_id: 'g2', description: 'LUMINÁRIA APAGADA', concluded: 0, extra_fields: {}}}]};
  const db = {rpc: async (nome, a) => nome === 'pms_busca_parecidas'
    ? {data: a.p_termos.includes('postez') ? {postez: ['postes', 'poste']} : {}}
    : {data: linhas[a.p_termos.join(' ')] || []}};
  const b1 = await buscar(db, G, 'postez');
  assert.equal(b1.corrigido?.para, 'postes');
  assert.equal(b1.lancamentos[0]?.id, 'x1');
  assert.match(textoBusca(b1, G, 'x'), /^✨ Você quis dizer <b>postes<\/b>\?/);
  const b2 = await buscar(db, G, 'lâmpadas');
  assert.equal(b2.corrigido?.para, 'luminaria', 'sinônimo de lâmpada');
  assert.match(textoBusca(b2, G, 'x'), /então procurei por <b>luminaria<\/b>/);
  assert.equal((await buscar(db, G, 'xyzqw')).total, 0);
  assert.deepEqual(outrasFormas('escolas'), ['escola', 'educacao', 'creche']);
  // Os sinônimos do Pepe do Telegram são os mesmos do Pepe do site.
  const fs = await import('node:fs');
  const site = fs.readFileSync(new URL('../js/ajuda-robo.js', import.meta.url), 'utf8');
  const bloco = site.slice(site.indexOf('const SINONIMOS = '), site.indexOf('};', site.indexOf('const SINONIMOS = ')) + 1).replace('const SINONIMOS = ', '');
  assert.deepEqual(Function('return ' + bloco)(), SINONIMOS, 'sinônimos diferentes entre site e Telegram');
  console.log('telegram-busca esperto: ok');
}
