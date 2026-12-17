// Fichas dos locais (js/fichas-locais.js): dados, leitura do pedido e o Pepe do Telegram.
import assert from 'node:assert/strict';
import '../js/pepe-palavras.js';
import '../js/fichas-locais.js';
import {entender, comoFicha} from '../supabase/functions/telegram-bot/relatorio.ts';
import {respostaCurta} from '../supabase/functions/telegram-bot/pergunta.ts';
const F = globalThis.__fichasLocais;

const secs = [{id: 'gc', name: 'CONTROLE DE CONTAS'}, {id: 'gs', name: 'SEGUROS'}];
const items = [{id: 'c1', atividade_id: 'gc', description: 'SECRETARIAS'}, {id: 'c2', atividade_id: 'gs', description: 'FROTA'},
  {id: 'k1', atividade_id: 'cad', description: 'CAF FARMÁCIA', observacao: 'Ver fatura', extra_fields: {'N° CONTADOR': '3221452188', 'Conta Contrato': '3221452188', CONTATO: '(87) 99999-0000', 'Prédio Do Município': 'NÃO', item_show_verba: 1, Origem: 'x', 'Campo novo': 'aparece sozinho'}},
  {id: 'u1', atividade_id: 'cad', description: 'USF A', extra_fields: {contas_local_id: 'l5', 'NOME COORDENADOR(A)': 'ANA'}}, {id: 'u2', atividade_id: 'cad', description: 'USF B', extra_fields: {contas_local_id: 'l5', 'NOME COORDENADOR(A)': 'BIA'}}];
const subitems = [
  {id: 'l1', item_id: 'c1', parent_type: 'item', description: 'antigo', extra_fields: {cadastro_id: 'k1', 'Unidade Vinculada': 'SAÚDE', 'Conta Contrato': '3221452188', 'Número Do Relógio Da Neoenergia': '3121452188', 'Hidrômetro': '506900'}},
  {id: 'l2', item_id: 'c1', parent_type: 'item', description: 'MERCADO PÚBLICO', extra_fields: {'Unidade Vinculada': 'AGRICULTURA', 'Número Do Relógio Da Neoenergia': '3192184761', 'Região': 'Albuquerque Né', 'Distrito / Povoado / Sitio / Vila': 'ALBUQUERQUE NE'}},
  {id: 'l3', item_id: 'c1', parent_type: 'item', description: 'OUTROS', extra_fields: {agrupador: true}},
  {id: 'l4', item_id: 'c2', parent_type: 'item', description: 'ÔNIBUS', extra_fields: {}},
  {id: 'l5', item_id: 'c1', parent_type: 'item', description: 'USF A E B', extra_fields: {'Unidade Vinculada': 'SAÚDE'}}];
const base = {secs, items, subitems};
const d = F.dados(base);
assert.deepEqual(d.lista.map(x => x.nome), ['CAF FARMÁCIA', 'MERCADO PÚBLICO', 'USF A E B'], 'sem resumos nem veículos, com o nome do cadastro');
const caf = F.linhas(d.lista[0]), v = rot => caf.find(f => f.rot === rot)?.valor;
assert.equal(v('Relógio da Celpe'), '3121452188'); assert.equal(v('Conta contrato (Celpe)'), '3221452188'); assert.equal(v('Hidrômetro da Compesa'), '506900');
assert.equal(v('Nº do contador'), undefined, 'contador igual à conta contrato não repete');
assert.equal(v('Campo novo'), 'aparece sozinho'); assert.equal(v('Observação'), 'Ver fatura'); assert.equal(v('Contato'), '(87) 99999-0000');
assert.ok(!caf.some(f => /show|origem/i.test(f.rot)), 'nada interno');
const mer = F.linhas(d.lista[1]);
assert.ok(mer.some(f => f.rot === 'Hidrômetro da Compesa' && f.falta)); assert.ok(!mer.some(f => /Distrito/.test(f.rot)), 'lugar não repete');
assert.equal(F.linhas(d.lista[2]).find(f => f.rot === 'Responsável').valor, 'ANA · BIA', 'prédio com dois cadastros junta os dois');
assert.equal(F.dados({...base, sit: 'sem-agua'}).lista.length, 2); assert.equal(F.dados({...base, sec: 'SAÚDE'}).lista.length, 2);
assert.equal(F.dados({...base, termos: ['3192184761']}).lista[0].nome, 'MERCADO PÚBLICO');
assert.match(F.dados({...base, sit: 'celpe'}).filtro, /Com número da Celpe · Secretaria: Todas/);

const P = t => F.lerPedido(t);
assert.equal(P('PDF das fichas dos locais').sit, ''); assert.equal(P('relógios da Celpe').sit, 'celpe'); assert.equal(P('relógios da Compesa').sit, 'agua');
assert.equal(P('locais sem hidrômetro').sit, 'sem-agua'); assert.deepEqual(P('qual o relógio do matadouro novo?').termos, ['matadouro', 'novo']);
for (const t of ['contas de luz vencidas', 'leitura do relógio', 'como cadastrar relógio', 'contratos vencidos', 'multas', 'fichas da mulher']) assert.equal(P(t), null, t);

// o lugar dito pelo nome (Ricardo, 17/12/2026): "eu quero todas as informações cadastradas do mercado público"
const N = t => F.acharPeloNome(t, base)?.ids;
for (const t of ['eu quero todas as informações cadastradas do mercado público', 'me dê os dados do mercado público', 'ficha do mercado publico', 'tudo que tem cadastrado do mercado público', 'quais as informações do mercado público?']) assert.deepEqual(N(t), ['l2'], t);
for (const t of ['Bom dia Pepe me dê aí todas as informações do mercado público', 'oi pepe, o que você sabe sobre o mercado publico?', 'me fala do mercado', 'detalhes do mercdo público', 'tudo que tem no site sobre a feira']) assert.deepEqual(N(t), ['l2'], t);
// frase real do Ricardo no Telegram (17/12/2026), que trazia os lançamentos da secretaria
for (const t of ['Me dê os relógios do mercado público', 'relógio da celpe do mercado público', 'qual o hidrômetro do mercado?', 'conta contrato do mercado público']) { assert.deepEqual(N(t), ['l2'], t); assert.ok(F.lerNome(t).soNumeros, t); }
assert.equal(N('relógios da saúde'), undefined); assert.deepEqual(P('relógios da saúde').termos, ['saude']); assert.equal(N('relógios da Celpe'), undefined); assert.ok(P('me dê os relógios da celpe'));
assert.deepEqual(N('informações cadastradas da farmácia'), ['l1']);
const rc = F.resumoContas([{valor: 10, extra_fields: {subitem_id: 'l2', tipo: 'Luz', mes_ano: '09/2026', pago: true}}, {valor: 5.5, extra_fields: {subitem_id: 'l2', tipo: 'Água', mes_ano: '10/2026', pago: false}}, {valor: 9, extra_fields: {subitem_id: 'zz'}}], ['l2']);
assert.deepEqual([rc.qtd, rc.total, rc.aberto], [2, 15.5, 5.5]); assert.match(rc.linhas.join(), /Luz: 1 conta, R\$ 10,00, tudo pago · última 09\/2026/);
for (const t of ['dados da saúde', 'ficha da Maria', 'informações da mulher', 'contas do mercado público', 'tudo de novembro']) assert.equal(N(t), undefined, t);
assert.equal(F.dados({...base, ids: ['l2'], termos: ['x']}).lista.length, 1);

const G = [{id: 'gc', name: 'CONTROLE DE CONTAS', secId: 'mod:contas', secName: 'Contas', modulo: 'contas', tipo: 'contas'}, {id: 'gs', name: 'SEGUROS', secId: 'mod:contas', secName: 'Contas', modulo: 'contas', tipo: 'contas'}];
const e = entender('PDF dos relógios da Celpe', G);
assert.deepEqual([e.acao, e.sel.grp, e.sel.f.fichas.sit, e.fmt], ['pronto', 'gc', 'celpe', 'p']);
assert.ok(!entender('contas de água a pagar', G).sel.f.fichas);
assert.equal(entender('PDF das fichas dos locais', []).acao, 'nao_achei', 'sem acesso às contas, nada sai');
assert.deepEqual(Object.keys(comoFicha(items[2]).extra_fields).includes('CONTATO'), false, 'telefone não sai no Telegram');
assert.equal(comoFicha({observacao: 'relógio 3121452188, fone (87) 99999-1234 ou 87 98888-7777'}).observacao, 'relógio 3121452188, fone (telefone: veja no site) ou (telefone: veja no site)');
assert.match(respostaCurta({fichas: {}, titulo: 'Fichas', filtros: '', resumo: '1 local', linhas: [{nome: 'MERCADO', detalhes: ['Relógio da Celpe: 3192184761']}], grupos: []}, 'agora'), /MERCADO[\s\S]*3192184761/);
console.log('fichas-locais: ok');
