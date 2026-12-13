// Resumos diário, semanal e mensal do Telegram: alcance por pessoa e texto montado.
// Roda com o Node 22 (lê o .ts da função direto, sem compilar).
import assert from 'node:assert/strict';
import {montarResumo, noAlcance, protegido, alcanceTexto, paraTelegram, paraTexto, partes, cabecalho, nomeBonito} from '../supabase/functions/avisos-resumos/resumo.ts';

const SITE = 'https://camposwebpersonal.github.io/gestao-atividades/';
const reg = (o) => ({t: 'items', id: 'i' + Math.random().toString(36).slice(2, 7), d: 'Pedido', g: 'g1', gn: 'SANEAMENTO BÁSICO', s: 's1', sn: 'INFRAESTRUTURA', m: 'atendimentos', novo: true, atualizado: false, concluido: false, autor: 'CLAUDIA', em: '2026-12-12T13:00:00Z', ...o});
const registros = [
  reg({d: 'Fossa entupida na Rua A'}), reg({d: 'Vazamento no bairro B', concluido: true}),
  reg({d: 'Poste apagado', g: 'g2', gn: 'POSTES', autor: 'JOÃO'}),
  reg({d: 'Consulta marcada', g: 'g3', gn: 'AGENDAMENTOS', s: 's2', sn: 'SAÚDE', novo: false, atualizado: true, autor: 'ANA'}),
  reg({d: 'Conta de luz', t: 'subitems', g: 'g9', gn: 'CONTROLE DE CONTAS', s: null, sn: null, m: 'contas', autor: 'Sistema / manutenção'}),
];
const atrasados = [{g: 'g1', s: 's1', n: 3}, {g: 'g3', s: 's2', n: 2}];
const nomes = {secretarias: {s1: 'INFRAESTRUTURA', s2: 'SAÚDE'}, grupos: {g1: 'SANEAMENTO BÁSICO', g3: 'AGENDAMENTOS'}};
const base = {tipo: 'diario', inicio: '2026-12-12T03:00:00Z', fim: '2026-12-12T21:00:00Z', registros, atrasados, anteriores: [{g: 'g1', s: 's1', n: 2}], nomes, site: SITE};

// ---- alcance
assert.equal(noAlcance({escopo: 'todos'}, 's1', 'g1'), true);
assert.equal(noAlcance({escopo: 'todos', secretaria_ids: ['s2']}, 's1', 'g1'), false, 'listas estreitam mesmo com escopo todos');
assert.equal(noAlcance({escopo: 'todos', secretaria_ids: ['s2'], grupo_ids: ['g1']}, 's1', 'g1'), true);
assert.equal(noAlcance({escopo: 'secretaria', escopo_id: 's1'}, 's1', 'g7'), true, 'alcance antigo continua valendo');
assert.equal(noAlcance({escopo: 'grupo', escopo_id: 'g1'}, 's1', 'g2'), false);
assert.equal(alcanceTexto({escopo: 'todos'}), 'todas as secretarias');
assert.equal(alcanceTexto({secretaria_ids: ['s2']}, nomes), 'Saúde');
assert.equal(nomeBonito('SECRETARIA DE SAÚDE'), 'Secretaria de Saúde');

// ---- resumo do dia para quem vê tudo
const todos = montarResumo({...base, dest: {escopo: 'todos'}});
assert.match(todos.texto, /\*RESUMO DO DIA\*/);
assert.match(todos.texto, /sábado, 12\/12\/2026/i);
assert.match(todos.texto, /🆕 Novos: \*4\*/);
assert.match(todos.texto, /✏️ Atualizados: \*1\*/);
assert.match(todos.texto, /✅ Concluídos: \*1\*/);
assert.match(todos.texto, /POR SECRETARIA/);
assert.match(todos.texto, /Controle de contas/, 'grupo sem secretaria aparece pela área');
assert.match(todos.texto, /PRAZO VENCIDO AGORA: 5/);
assert.match(todos.texto, /QUEM MAIS LANÇOU\*\n.*Claudia \(2\)/);
assert.doesNotMatch(todos.texto, /Sistema/, 'importações do sistema não entram em quem lançou');
assert.match(todos.texto, /#foco\/items\//);
assert.equal(todos.pular, false);

// ---- secretário de Saúde só vê a Saúde
const saude = montarResumo({...base, dest: {nome: 'Secretário', escopo: 'todos', secretaria_ids: ['s2']}});
assert.match(saude.texto, /🏛️ Saúde/);
assert.match(saude.texto, /🆕 Novos: \*0\*/);
assert.match(saude.texto, /✏️ Atualizados: \*1\*/);
assert.match(saude.texto, /PRAZO VENCIDO AGORA: 2/);
assert.doesNotMatch(saude.texto, /Fossa|Infraestrutura/);

// ---- dia sem movimento
const nada = montarResumo({...base, registros: [], atrasados: [], anteriores: [], dest: {escopo: 'todos'}});
assert.match(nada.texto, /Dia tranquilo/);
assert.equal(nada.pular, false);
assert.equal(montarResumo({...base, registros: [], atrasados: [], anteriores: [], dest: {escopo: 'todos'}}, false).pular, true);

// ---- semana e mês comparam com o período anterior
const semana = montarResumo({...base, tipo: 'semanal', inicio: '2026-12-06T03:00:00Z', anteriores: [{g: 'g1', s: 's1', n: 2}], dest: {escopo: 'todos'}});
assert.match(semana.texto, /RESUMO DA SEMANA/);
assert.match(semana.texto, /100% a mais de lançamentos novos que a semana anterior \(2\)/);
assert.match(semana.texto, /✅ \*CONCLUÍDOS: \d+\*\n• /, 'na semana os concluídos vêm por grupo');
assert.doesNotMatch(semana.texto, /CONCLUÍDOS[^\n]*\n[^\n]*abrir/, 'sem lista de nomes na semana');
assert.equal(cabecalho('mensal', '2026-12-01T03:00:00Z', '2026-12-31T20:00:00Z'), 'dezembro de 2026');
assert.match(montarResumo({...base, tipo: 'mensal', dest: {escopo: 'todos'}}).titulo, /Resumo do mês/);

// ---- formato do Telegram
const html = paraTelegram('*Oi* <b> & [abrir](https://x.test/#foco/items/1)');
assert.equal(html, '<b>Oi</b> &lt;b&gt; &amp; <a href="https://x.test/#foco/items/1">abrir</a>');
assert.equal(paraTexto('[abrir](https://x.test)'), 'abrir');
assert.equal(partes('a\n'.repeat(3000) + 'b', 3900).every(p => p.length <= 3900), true);

console.log('avisos-resumos: ok');
if (process.env.SHOW) console.log('\n' + todos.texto + '\n\n' + saude.texto + '\n\n' + semana.texto);

// ---- login ligado (13/12/2026): só o que o login vê no site; Mulher e cadastros sem nome no resumo automático
assert.equal(noAlcance({escopo: 'todos', permitidos: ['g1']}, 's1', 'g2'), false, 'login ligado não vê grupo fora do acesso do site');
assert.equal(noAlcance({escopo: 'todos', permitidos: ['g1']}, 's1', 'g1'), true);
assert.equal(noAlcance({escopo: 'grupo', escopo_id: 'g2', permitidos: ['g1']}, 's1', 'g1'), false, 'e o alcance dos avisos continua valendo');
{
  const mulher = reg({d: 'Maria da Silva acompanhada', g: 'gm', gn: 'MULHERES CADASTRADAS', s: 's3', sn: 'SECRETARIA DA MULHER'});
  const cad = reg({d: 'José Souza', g: 'cad-pessoas', gn: 'PESSOAS', s: null, sn: null, m: 'cadastros'});
  assert.ok(protegido(mulher) && protegido(cad) && !protegido(registros[0]));
  const r = montarResumo({...base, registros: [...registros, mulher, cad], dest: {escopo: 'todos'}});
  assert.ok(!r.texto.includes('Maria') && !r.texto.includes('José Souza'), 'nomes protegidos não aparecem');
  assert.match(r.texto, /🔒 Registro protegido _\(Mulheres Cadastradas\)_/);
  const so = montarResumo({...base, registros: [...registros, mulher], dest: {escopo: 'todos', permitidos: ['g1', 'g2']}});
  assert.ok(!so.texto.includes('Mulheres Cadastradas') && !so.texto.includes('Consulta marcada'), 'fora do acesso do login: nem conta');
}
console.log('avisos-resumos login: ok');

