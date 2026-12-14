// Pepe do site = mesmo Pepe do Telegram: as mensagens que o bot mandaria ao Telegram voltam para o site (texto, botões, PDFs e fotos).
import assert from 'node:assert/strict';

const fora = [];
globalThis.fetch = async (u) => { fora.push(String(u)); return new Response('{"ok":true,"de":"fora"}'); };
const {instalarSite, rodarNoSite} = await import('../supabase/functions/telegram-bot/site-modo.ts');
instalarSite();
const T = 'https://api.telegram.org/bot123:abc/';
const post = (m, p) => fetch(T + m, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p)}).then(r => r.json());
let casos = 0;

// fora do site: segue para a internet de verdade
await post('sendMessage', {chat_id: '1', text: 'oi'}); casos++; assert.equal(fora.length, 1);

const msgs = await rodarNoSite(1000, async () => {
  const a = await post('sendMessage', {chat_id: 'site:x', text: '<b>Olá</b>', parse_mode: 'HTML', reply_markup: {inline_keyboard: [[{text: '📊 Relatório', callback_data: 'm'}]]}});
  casos++; assert.equal(a.result.message_id, 1001);
  await post('sendChatAction', {chat_id: 'site:x', action: 'typing'});
  await post('editMessageText', {chat_id: 'site:x', message_id: 1001, text: 'Escolha o período', reply_markup: {inline_keyboard: [[{text: 'Hoje', callback_data: 'p:hoje'}]]}});
  await post('editMessageText', {chat_id: 'site:x', message_id: 55, text: 'mensagem de antes, trocada'});
  const f = new FormData(); f.append('chat_id', 'site:x'); f.append('caption', '📄 <b>Gráfico</b>'); f.append('parse_mode', 'HTML');
  f.append('reply_markup', JSON.stringify({inline_keyboard: [[{text: '🔁 De novo', callback_data: 'r'}]]}));
  f.append('document', new Blob([new Uint8Array([37, 80, 68, 70, 45, 49])], {type: 'application/pdf'}), 'grafico.pdf');
  const d = await fetch(T + 'sendDocument', {method: 'POST', body: f}).then(r => r.json());
  casos++; assert.equal(d.ok, true); casos++; assert.equal(d.result.document, undefined, 'sem file_id: o botão "Abrir PDF" do Telegram não aparece no site');
  await post('editMessageReplyMarkup', {chat_id: 'site:x', message_id: d.result.message_id, reply_markup: {inline_keyboard: []}});
  const g = new FormData(); g.append('chat_id', 'site:x');
  g.append('media', JSON.stringify([{type: 'photo', media: 'attach://f0', caption: 'Poço 1'}, {type: 'photo', media: 'attach://f1'}]));
  g.append('f0', new Blob([new Uint8Array([1, 2, 3])], {type: 'image/jpeg'}), 'a.jpg'); g.append('f1', new Blob([new Uint8Array([4, 5])], {type: 'image/png'}), 'b.png');
  const mg = await fetch(T + 'sendMediaGroup', {method: 'POST', body: g}).then(r => r.json());
  casos++; assert.equal(mg.result.length, 2);
  const x = await post('sendMessage', {chat_id: 'site:x', text: 'apagar'});
  await post('deleteMessage', {chat_id: 'site:x', message_id: x.result.message_id});
  const gf = await post('getFile', {file_id: 'q'}); casos++; assert.equal(gf.ok, false);
});
casos++; assert.equal(fora.length, 1, 'dentro do site nada vai para o Telegram');
casos++; assert.deepEqual(msgs.map(m => m.tipo), ['texto', 'texto', 'arquivo', 'foto', 'foto', 'apagar']);
casos++; assert.equal(msgs[0].html, 'Escolha o período'); casos++; assert.equal(msgs[0].kb[0][0].callback_data, 'p:hoje');
casos++; assert.equal(msgs[1].id, 55);
casos++; assert.equal(msgs[2].nome, 'grafico.pdf'); casos++; assert.equal(msgs[2].mime, 'application/pdf');
casos++; assert.equal(Buffer.from(msgs[2].b64, 'base64').toString(), '%PDF-1'); casos++; assert.equal(msgs[2].legenda, '📄 <b>Gráfico</b>');
casos++; assert.deepEqual(msgs[2].kb, [], 'botões trocados depois do envio');
casos++; assert.equal(msgs[3].legenda, 'Poço 1'); casos++; assert.equal(msgs[4].mime, 'image/png');

// duas conversas ao mesmo tempo não se misturam
const [m1, m2] = await Promise.all([
  rodarNoSite(0, async () => { await new Promise(r => setTimeout(r, 20)); await post('sendMessage', {text: 'A'}); }),
  rodarNoSite(500, async () => { await post('sendMessage', {text: 'B'}); }),
]);
casos++; assert.deepEqual([m1.map(m => m.html), m2.map(m => m.html)], [['A'], ['B']]);
console.log(`pepe-site-modo ok (${casos} conferências)`);
