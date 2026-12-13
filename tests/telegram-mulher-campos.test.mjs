// Secretaria da Mulher para quem tem acesso: CPF, contato e documentos liberados; senha e banco nunca.
import assert from 'node:assert/strict';
import {isSensivel, daMulher, tudoDaMulher} from '../supabase/functions/telegram-bot/relatorio.ts';

for (const c of ['CPF', 'Telefone', 'Contato', 'E-mail', 'NIS', 'Cartão SUS', 'Data de nascimento', 'Documentos Drive', 'Endereço residencial']) {
  assert.equal(isSensivel(c), true, c + ' fica fora por padrão');
  assert.equal(isSensivel(c, true), false, c + ' sai para a Mulher com acesso');
}
for (const c of ['Senha', 'PIX', 'Conta bancária', 'Agência']) {
  assert.equal(isSensivel(c), true); assert.equal(isSensivel(c, true), true, c + ' nunca sai');
}
assert.equal(isSensivel('Bairro', true), false);
assert.equal(daMulher({name: 'MULHERES CADASTRADAS'}, '', 'atividades'), true);
assert.equal(daMulher({name: 'ATENDIMENTOS', extra_fields: {}}, 'Secretaria da Mulher', 'atendimentos'), true);
assert.equal(daMulher({name: 'Poços', extra_fields: {}}, 'Infraestrutura', 'atendimentos'), false);
assert.equal(tudoDaMulher([{mulher: true}, {mulher: true}]), true);
assert.equal(tudoDaMulher([{mulher: true}, {}]), false);
assert.equal(tudoDaMulher([]), false);
console.log('telegram-mulher-campos ok');
