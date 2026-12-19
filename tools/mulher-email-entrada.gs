/**
 * 📥 E-MAIL URGENTE DA SECRETARIA DA MULHER VIRA FICHA NO SITE, NA HORA (Ricardo, 19/12/2026)
 *
 * Este script roda na própria conta mulher@sertania.pe.gov.br (Google Apps Script, grátis).
 * A cada 1 minuto ele olha a caixa de entrada e manda cada e-mail novo para o site de Gestão de Atividades.
 * O site decide se é caso da Secretaria (Delegacia, TJPE, Ministério Público, hospital, CREAS/CRAS,
 * Disque Denúncia…) e lança na hora, sem pedir autorização a ninguém:
 *   • a mulher já tem ficha (CPF ou nome completo no e-mail) → ocorrência nova na ficha dela, com o selo 🚨;
 *   • não dá para saber quem é → ficha nova "A CONFERIR" no topo de Mulheres Cadastradas, com o selo 🚨.
 * Os PDFs e as fotos do e-mail ficam anexados à ocorrência (cofre privado do site).
 *
 * O script SÓ LÊ: não responde, não encaminha, não marca, não arquiva e não apaga nenhum e-mail.
 * Não existe chave para copiar: na instalação o script cria um segredo só dele e prova para o site,
 * com a própria conta Google, que é a mulher@ (o site confere no Google e guarda só a "impressão digital").
 *
 * COMO LIGAR (uma vez só):
 *   1. Entre em https://script.google.com com a conta mulher@sertania.pe.gov.br › Novo projeto.
 *   2. Apague o que estiver no editor, cole este arquivo inteiro e salve (💾).
 *   3. No topo, escolha a função "instalar" e toque em ▶ Executar. Autorize com a conta mulher@.
 *   Pronto: o registro de execução mostra "Ligado". Os e-mails dos últimos 3 dias já entram nessa hora.
 * Para desligar: escolha "desligar" e ▶ Executar.
 */
var SITE_FUNCAO = 'https://xwlmpxypjheuhbxyfplo.supabase.co/functions/v1/mulher-email-entrada';
var CONTA = 'mulher@sertania.pe.gov.br';
var BUSCA = 'in:inbox newer_than:3d -from:me';
var TIPOS = {'application/pdf': 1, 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1};
var MAX_ANEXO = 10 * 1024 * 1024;   // o cofre do site guarda até 10 MB por arquivo
var MAX_TOTAL = 30 * 1024 * 1024;   // por e-mail
var GUARDAR_IDS = 600;              // ids já enviados que o script lembra

function instalar() {
  var eu = String(Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || '').toLowerCase();
  if (eu && eu !== CONTA) throw new Error('Rode este script na conta ' + CONTA + ' (agora está em ' + eu + ').');
  var props = PropertiesService.getScriptProperties();
  var segredo = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var r = UrlFetchApp.fetch(SITE_FUNCAO, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
    payload: JSON.stringify({acao: 'registrar', segredo: segredo})
  });
  var resp = {}; try { resp = JSON.parse(r.getContentText()); } catch (e) {}
  if (r.getResponseCode() !== 200 || !resp.ok) throw new Error('O site não aceitou o registro: ' + (resp.erro || r.getResponseCode()));
  props.setProperty('segredo', segredo);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'verificar') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('verificar').timeBased().everyMinutes(1).create();
  console.log('Ligado. A caixa ' + CONTA + ' será conferida a cada 1 minuto.');
  verificar();
}

function desligar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'verificar') ScriptApp.deleteTrigger(t); });
  console.log('Desligado. Nenhum e-mail novo será enviado ao site até rodar "instalar" de novo.');
}

function verificar() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;   // a rodada anterior ainda está trabalhando
  try {
    var props = PropertiesService.getScriptProperties(), segredo = props.getProperty('segredo');
    if (!segredo) { console.log('Falta rodar "instalar".'); return; }
    var feitos = JSON.parse(props.getProperty('feitos') || '[]'), tentativas = JSON.parse(props.getProperty('tentativas') || '{}');
    var visto = {}; feitos.forEach(function (id) { visto[id] = 1; });
    var threads = GmailApp.search(BUSCA, 0, 40), limite = Date.now() - 3 * 864e5, mudou = false;
    for (var i = 0; i < threads.length; i++) {
      var msgs = threads[i].getMessages();
      for (var j = 0; j < msgs.length; j++) {
        var m = msgs[j], id = m.getId();
        if (visto[id] || m.getDate().getTime() < limite || m.isInTrash()) continue;
        if (String(m.getFrom()).toLowerCase().indexOf(CONTA) >= 0) { visto[id] = 1; feitos.push(id); mudou = true; continue; }
        var res = enviar(m, segredo);
        if (res === 'ok') { visto[id] = 1; feitos.push(id); delete tentativas[id]; mudou = true; }
        else if (res === 'nao_autorizado') { console.log('O site recusou o segredo: rode "instalar" de novo.'); salvar(props, feitos, tentativas); return; }
        else { tentativas[id] = (tentativas[id] || 0) + 1; mudou = true; if (tentativas[id] >= 30) { console.log('Desisti de um e-mail depois de 30 tentativas: ' + id); visto[id] = 1; feitos.push(id); delete tentativas[id]; } }
      }
    }
    if (mudou) salvar(props, feitos, tentativas);
  } finally { lock.releaseLock(); }
}

function salvar(props, feitos, tentativas) {
  props.setProperty('feitos', JSON.stringify(feitos.slice(-GUARDAR_IDS)));
  props.setProperty('tentativas', JSON.stringify(tentativas));
}

function enviar(m, segredo) {
  var total = 0, anexos = m.getAttachments({includeInlineImages: false, includeAttachments: true}).map(function (a) {
    var tipo = String(a.getContentType() || '').toLowerCase().split(';')[0], tam = a.getSize();
    var item = {nome: a.getName(), mime: tipo, tamanho: tam};
    if (TIPOS[tipo] && tam <= MAX_ANEXO && total + tam <= MAX_TOTAL) { item.base64 = Utilities.base64Encode(a.getBytes()); total += tam; }
    return item;
  });
  var corpo = String(m.getPlainBody() || '');
  var r = UrlFetchApp.fetch(SITE_FUNCAO, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {'x-mulher-segredo': segredo},
    payload: JSON.stringify({acao: 'email', msg_id: m.getId(), de: m.getFrom(), assunto: m.getSubject(), corpo: corpo.slice(0, 20000), recebido_em: m.getDate().toISOString(), anexos: anexos})
  });
  var code = r.getResponseCode();
  if (code === 401) return 'nao_autorizado';
  if (code === 200) { try { if (JSON.parse(r.getContentText()).ok) return 'ok'; } catch (e) {} }
  return 'erro';
}
