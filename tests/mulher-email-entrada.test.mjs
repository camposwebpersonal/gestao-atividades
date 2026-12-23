// E-mail urgente da Secretaria da Mulher vira ficha (19/12/2026): o que é caso, de onde veio e de quem é a ficha.
// Roda com o Node 22 (lê o .ts da função direto).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classificar, acharFicha, cpfsDoTexto, cpfValido, textos, quando} from '../supabase/functions/mulher-email-entrada/regras.ts';

// CPF fictício válido (gerado só para o teste)
const CPF = '529.982.247-25';
assert.equal(cpfValido('52998224725'), true);
assert.equal(cpfValido('00000000000'), false, 'CPF de mentira (000…) não conta');
assert.deepEqual(cpfsDoTexto(`vítima CPF ${CPF}, autor 111.111.111-11`), ['52998224725']);

// relevância e origem
const dep = classificar({de: '158ª DEPOL Sertânia <depol158@pc.pe.gov.br>', assunto: 'Ofício nº 120/2026 - solicitação de acolhimento', corpo: 'Encaminhamos vítima de violência doméstica…'});
assert.equal(dep.relevante, true); assert.equal(dep.origem, 'Delegacia'); assert.equal(dep.tipo, 'Boletim de ocorrência');
const tj = classificar({de: 'Secretaria 2ª Vara <vara2.arcoverde@tjpe.jus.br>', assunto: 'Intimação', corpo: 'Decisão'});
assert.equal(tj.relevante, true, 'remetente do TJPE sempre conta'); assert.equal(tj.origem, 'TJPE'); assert.equal(tj.tipo, 'Medida protetiva');
assert.equal(classificar({de: 'CREAS Sertânia <creas@gmail.com>', assunto: 'Encaminhamento de usuária', corpo: 'situação de violência psicológica'}).origem, 'CREAS');
assert.equal(classificar({de: 'loja@promo.com', assunto: 'Grande promoção de Natal', corpo: 'descontos'}).relevante, false);
assert.equal(classificar({de: 'escola@x.com', assunto: 'Convite: curso de capacitação', corpo: 'violência contra a mulher'}).relevante, false, 'curso/convite não vira ficha');
assert.equal(classificar({de: 'hospital@hmagl.com', assunto: 'Acuso recebimento', corpo: 'ok'}).relevante, false);
assert.equal(classificar({de: 'mulher@sertania.pe.gov.br', assunto: 'Ofício delegacia violência'}).relevante, false, 'e-mail da própria caixa');
assert.equal(classificar({de: 'ct@x.com', assunto: 'Delegacia: violência contra adolescente', corpo: ''}).crianca, true);

// de quem é a ficha
const fichas = [
  {id: 'mu1', description: 'MARIA JOSÉ DA SILVA SANTOS', cpf: CPF},
  {id: 'mu2', description: 'ANA PAULA FERREIRA LIMA', cpf: '000.000.000-00'},
  {id: 'mu3', description: 'A CONFERIR · DELEGACIA · 18/12 10:00', cpf: '', auto: true},
];
assert.deepEqual(acharFicha({corpo: `Qualificação: CPF ${CPF.replace(/\D/g, '')}`}, fichas), {id: 'mu1', por: 'CPF'});
assert.deepEqual(acharFicha({corpo: 'A vítima Ana Paula Ferreira Lima compareceu…'}, fichas), {id: 'mu2', por: 'nome completo'});
assert.deepEqual(acharFicha({corpo: 'Requerente: Ana Paula Ferreira Lima. Decisão…'}, fichas), {id: 'mu2', por: 'nome completo'}, 'nome com pontuação em volta');
assert.equal(acharFicha({corpo: 'A vítima Ana Paula compareceu…'}, fichas), null, 'nome incompleto não junta');
assert.equal(acharFicha({corpo: 'CPF 000.000.000-00'}, fichas), null, 'CPF de mentira não junta');
assert.equal(acharFicha({corpo: 'A CONFERIR DELEGACIA 18 12 10 00'}, fichas), null, 'nunca junta a uma ficha "a conferir"');

// textos: título da ficha nova sem nome de ninguém; link do e-mail igual ao da rotina antiga
assert.deepEqual(quando('2026-12-18T13:05:00Z'), {data: '2026-12-18', curto: '18/12 10:05'});
const t = textos({de: 'depol@pc.pe.gov.br', assunto: 'Ofício - Fulana de Tal', corpo: 'texto', recebido_em: '2026-12-18T13:05:00Z', msg_id: '1a28a89962d5cf0e'}, dep, ['oficio.pdf'], ['termo.docx']);
assert.equal(t.titulo_ficha, 'A CONFERIR · DELEGACIA · 18/12 10:05');
assert.doesNotMatch(t.titulo_ficha, /Fulana/);
assert.match(t.relato, /#all\/1a28a89962d5cf0e/);
assert.match(t.relato, /📎 Anexos: oficio\.pdf/);
assert.match(t.relato, /Só no e-mail .*termo\.docx/);

// o script do Google só lê: nenhuma ação que mexa nos e-mails
const gs = readFileSync(new URL('../tools/mulher-email-entrada.gs', import.meta.url), 'utf8');
assert.doesNotMatch(gs, /\.(reply|forward|markRead|markUnread|moveToTrash|moveToArchive|addLabel|star|sendEmail|createDraft)\s*\(/, 'o script não pode mexer nos e-mails');
assert.match(gs, /everyMinutes\(1\)/);
// ✔ Conferido (23/12/2026): o updateDoc junta o extra_fields com o que já está no banco, então apagar a chave não adianta;
// o selo só sai gravando false
const sm = readFileSync(new URL('../js/secretaria-mulher.js', import.meta.url), 'utf8');
const conf = sm.slice(sm.indexOf('window.mulherConferido'), sm.indexOf('window.mulherJuntar ='));
assert.doesNotMatch(conf, /delete\s+\w+\._urgente_conferir/, 'Conferido não pode só apagar a chave');
assert.match(conf, /_urgente_conferir: false/);
assert.match(sm, /ef\(m\)\._urgente_conferir === true/, 'urgente só com true');
console.log('mulher-email-entrada: ok');
