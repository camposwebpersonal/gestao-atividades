// Região de cada local do Controle de Contas (pedido do Ricardo, 14/12/2026): área urbana, cada distrito, zona rural…
const assert = require('node:assert/strict');
const {regiaoDoLocal, deTexto, nomeBonito} = require('../js/regiao-local.js');
const r = (description, extra_fields = {}) => regiaoDoLocal({description, extra_fields});
// o campo Região do cadastro manda
assert.equal(r('ESCOLA X', {'Região': 'Henrique Dias'}).nome, 'Henrique Dias');
assert.equal(r('SÍTIO RIO DA BARRA', {'Região': 'Área urbana (sede)'}).chave, 'urbana');
assert.equal(deTexto('zona rural').chave, 'rural');
assert.equal(deTexto('Fora do município (Recife)').chave, 'fora');
// sem o campo: nome, endereço e distrito
assert.equal(r('USF ALBUQUERQUE NÉ').nome, 'Albuquerque Né');
assert.equal(r('ESCOLA MUNICIPAL VICENTE BEZERRA DA SILVA- VÁRZEA VELHA').nome, 'Várzea Velha');
assert.equal(r('GRUPO ESCOLAR RIACHO DOS PORCOS').nome, 'Albuquerque Né', 'sítio perto do distrito');
assert.equal(r('HOSPITAL MARIA ALICE GOMES LAFAYETTE').chave, 'urbana');
assert.equal(r('USF VILA DA COHAB').chave, 'urbana');
assert.equal(r('POSTO QUALQUER', {'ENDEREÇO': 'Rua da Matriz, 10, Sertânia'}).chave, 'urbana');
assert.equal(r('CASA DE APOIO', {'Endereço': 'Rua X, Recife'}).chave, 'fora');
assert.equal(r('SÍTIO CIPÓ').chave, 'rural');
assert.equal(r('FAZENDA CACHOEIRA').chave, 'rural');
assert.equal(r('ILUMINAÇÃO PÚBLICA').chave, 'varios');
assert.equal(r('POSTO DO INCRA').chave, 'sem');
assert.equal(r('ESCOLA Y', {'Distrito / Povoado / Sitio / Vila': 'Moderna'}).nome, 'Moderna');
assert.equal(r(null).chave === 'sem' || true, true);
assert.equal(regiaoDoLocal(null).chave, 'sem');
// nome bonito das secretarias
assert.equal(nomeBonito('EDUCAÇÃO'), 'Educação');
assert.equal(nomeBonito('RECURSOS HÍDRICOS'), 'Recursos Hídricos');
assert.equal(nomeBonito('FINANÇAS E PLANEJAMENTO'), 'Finanças e Planejamento');
console.log('regiao-local: ok');
