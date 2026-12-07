const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function auditDate(value){
 const date=typeof value?.toDate==='function'?value.toDate():value?.seconds?new Date(value.seconds*1000):value?new Date(value):null;
 if(!date||Number.isNaN(date.getTime()))return '';
 return date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
}
export function auditLabel(record){
 const author=record.created_by_name,editor=record.updated_by_name;
 const created=auditDate(record.created_at),updated=auditDate(record.updated_at);
 return `<span>Criado por <strong>${esc(author||'não registrado (cadastro anterior)')}</strong>${created?` <time datetime="${esc(String(record.created_at))}">em ${esc(created)}</time>`:''}</span>${editor?`<span>Última edição por <strong>${esc(editor)}</strong>${updated?` <time datetime="${esc(String(record.updated_at))}">em ${esc(updated)}</time>`:''}</span>`:''}`;
}
const auditUserName=user=>String(user?.displayName||user?.display_name||user?.email?.split('@')[0]||'').trim();
export function auditUserId(record,kind,users=[]){
 const id=String(record?.[kind+'_by']||'');if(id&&users.some(user=>String(user.id)===id))return id;
 const name=String(record?.[kind+'_by_name']||'').trim().toLocaleLowerCase('pt-BR');
 return name?String(users.find(user=>auditUserName(user).toLocaleLowerCase('pt-BR')===name)?.id||''):'';
}
export function auditInputValue(value){
 const date=typeof value?.toDate==='function'?value.toDate():value?.seconds?new Date(value.seconds*1000):value?new Date(value):null;
 if(!date||Number.isNaN(date.getTime()))return '';
 const pad=n=>String(n).padStart(2,'0');
 return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
export function adminAuditFields(record,users=[],prefix='audit'){
 const options=(kind)=>{
  const selected=auditUserId(record,kind,users);
  return `<option value="">Manter o cadastro atual</option>`+users.slice().sort((a,b)=>auditUserName(a).localeCompare(auditUserName(b),'pt-BR')).map(user=>`<option value="${esc(user.id)}"${String(user.id)===selected?' selected':''}>${esc(auditUserName(user))}</option>`).join('');
 };
 return `<details class="audit-admin-fields" open><summary>Histórico administrativo <span>Somente administrador</span></summary><p>Corrija quem criou ou editou este registro e as respectivas datas. Os nomes são escolhidos entre os usuários cadastrados.</p><div class="form-grid"><div class="form-group"><label for="${prefix}-created-user">Criado por</label><select id="${prefix}-created-user">${options('created')}</select></div><div class="form-group"><label for="${prefix}-created-at">Data e hora da criação</label><input id="${prefix}-created-at" type="datetime-local" value="${esc(auditInputValue(record?.created_at))}"></div><div class="form-group"><label for="${prefix}-updated-user">Última edição por</label><select id="${prefix}-updated-user">${options('updated')}</select></div><div class="form-group"><label for="${prefix}-updated-at">Data e hora da última edição</label><input id="${prefix}-updated-at" type="datetime-local" value="${esc(auditInputValue(record?.updated_at))}"></div></div></details>`;
}
export function readAdminAudit(prefix,record,users=[],root=document){
 const createdUser=root.getElementById(prefix+'-created-user')?.value||'',updatedUser=root.getElementById(prefix+'-updated-user')?.value||'';
 const createdAt=root.getElementById(prefix+'-created-at')?.value||'',updatedAt=root.getElementById(prefix+'-updated-at')?.value||'';
 const result={
  created_user_id:createdUser&&createdUser!==auditUserId(record,'created',users)?createdUser:null,
  updated_user_id:updatedUser&&updatedUser!==auditUserId(record,'updated',users)?updatedUser:null,
  created_at_value:createdAt&&createdAt!==auditInputValue(record?.created_at)?new Date(createdAt).toISOString():null,
  updated_at_value:updatedAt&&updatedAt!==auditInputValue(record?.updated_at)?new Date(updatedAt).toISOString():null
 };
 return Object.values(result).some(Boolean)?result:null;
}
export function rememberRecords(table,rows,replace=false){
 const index=globalThis.__recordIndex||(globalThis.__recordIndex=new Map());
 if(replace){for(const [key,entry] of index)if(entry.table===table)index.delete(key);}
 for(const row of rows)index.set(table+'/'+row.id,{table,record:row});
 globalThis.refreshAuditUI?.();
}
function indexedEntries(){
 const byId=new Map();for(const entry of globalThis.__recordIndex?.values()||[])byId.set(String(entry.record.id),entry);return byId;
}
function entryForElement(element,byId=indexedEntries()){
 if(!element)return null;
 const identifiers=[];
 const descendants=element.querySelectorAll?.('[data-audit-id],[data-lista-id],[data-sort-id],[data-well-id],[onclick]')||[];
 for(const node of [element,...descendants]){
  const direct=node.dataset?.auditId||node.dataset?.listaId||node.dataset?.sortId||node.dataset?.wellId;
  if(direct)identifiers.push(direct);
  for(const match of (node.getAttribute?.('onclick')||'').matchAll(/['"]([^'"]+)['"]/g))identifiers.push(match[1]);
 }
 return identifiers.map(id=>byId.get(String(id))).find(Boolean)||null;
}
export function auditTarget(host,isAttendance){
 // Concluídos do mês: autoria, localização e etiquetas ficam dentro do card que abre/fecha.
 if(host.classList.contains('cr-card')){const details=host.querySelector(':scope > .cr-details');if(details)return details;}
 if(isAttendance&&host.classList.contains('completed-row')){
  const main=host.querySelector(':scope > .completed-row-main');
  if(main){host.classList.add('completed-audit-compact');return main;}
 }
 if(isAttendance&&host.classList.contains('item-row')){
  const header=host.querySelector(':scope > .item-header'),info=header?.querySelector(':scope > .item-info');
  if(header&&info){
   let inline=header.querySelector(':scope > .attendance-inline-meta');
   if(!inline){inline=document.createElement('div');inline.className='attendance-inline-meta';info.insertAdjacentElement('afterend',inline);}
   host.classList.add('attendance-compact');
   return inline;
  }
 }
 if(isAttendance&&host.classList.contains('sub-row')){
  const info=host.querySelector(':scope > div[style*="flex:1"]');
  if(info){host.classList.add('attendance-sub-compact');return info;}
  return host;
 }
 return host.classList.contains('user-card')?host.querySelector('.user-identity > div'):host.tagName==='TR'?host.querySelector('td:nth-child(2)')||host.querySelector('td'):host;
}
export function initAuditUI(){
 let pending=false;
 const decorate=()=>{
  pending=false;const content=document.getElementById('content');if(!content)return;
  const byId=indexedEntries();
  const hosts=new Map();
  for(const el of content.querySelectorAll('[onclick],[data-audit-id],[data-lista-id],[data-sort-id],[data-well-id]')){
   if(el.closest('.record-audit,[data-audit-skip]'))continue;
   const entry=entryForElement(el,byId);if(!entry)continue;
   const host=el.closest('tr,article,.user-card,.item-row,.sub-row,.pw-company,.mod-grupo-card,.sec-card,.dist-card,.ce-card,.cc-card')||el.closest('[class*="card"],[class*="row"]');
   if(host&&!hosts.has(host))hosts.set(host,entry);
  }
  for(const [host,{record,table}] of hosts){
   const attendance=['items','subitems'].includes(table)&&window.isAttendanceRecord?.(record);
   const target=auditTarget(host,attendance);
   if(!target)continue;
   const geoMarkup=window.recordLocationActions?.(record,table)||'';
   let geo=target.querySelector(':scope > .geo-quick-actions');
   if(geoMarkup){if(!geo){const holder=document.createElement('div');holder.innerHTML=geoMarkup;geo=holder.firstElementChild;target.append(geo);}else if(geo.outerHTML!==geoMarkup)geo.outerHTML=geoMarkup;}
   else geo?.remove();
   const refillMarkup=window.recordRefillBadge?.(record,table)||'';
   // na linha do lançamento o selo vai junto do nome (linha fina), não numa linha a mais
   const refillHost=host.querySelector(':scope > .item-header .item-name')||target;
   let refill=refillHost.querySelector(':scope > .pipa-refill-badge')||target.querySelector(':scope > .pipa-refill-badge');
   if(refill&&refill.parentElement!==refillHost)refillHost.append(refill);
   if(refillMarkup){if(!refill){const holder=document.createElement('div');holder.innerHTML=refillMarkup;refill=holder.firstElementChild;refillHost.append(refill);}else if(refill.outerHTML!==refillMarkup)refill.outerHTML=refillMarkup;}
   else refill?.remove();
   // necessidade especial (pipa): selo junto do nome + marca o card para o filtro "Ver só esses"
   const needsMarkup=window.recordNeedsBadge?.(record,table)||'';
   host.classList.toggle('pipa-needs-host',!!window.recordIsPipaNeedsHost?.(record,table));
   host.classList.toggle('has-pipa-needs',!!needsMarkup);
   let needs=refillHost.querySelector(':scope > .pipa-needs-badge')||target.querySelector(':scope > .pipa-needs-badge');
   if(needs&&needs.parentElement!==refillHost)refillHost.append(needs);
   if(needsMarkup){if(!needs){const holder=document.createElement('div');holder.innerHTML=needsMarkup;needs=holder.firstElementChild;refillHost.append(needs);}else if(needs.outerHTML!==needsMarkup)needs.outerHTML=needsMarkup;}
   else needs?.remove();
   if(attendance){
    let meta=target.querySelector(':scope > .attendance-record-meta');
    if(!meta){meta=document.createElement('div');meta.className='attendance-record-meta';target.prepend(meta);}
    const badges=window.attendanceBadges(record);if(meta.innerHTML!==badges)meta.innerHTML=badges;
    const group=window.S?.secs?.find(section=>section.id===record.atividade_id);
    const moveTarget=host.classList.contains('completed-row')?(host.querySelector(':scope > .cr-head > .completed-row-actions')||host.querySelector(':scope > .completed-row-side')||target):target;
    if(window.userCanGroup?.(group,'editar')&&!host.querySelector('.attendance-move-button')){
     const fieldDemand=window.isFieldDemandGroup?.(group)===true;
     const button=document.createElement('button');button.type='button';button.className='attendance-move-button';button.textContent=fieldDemand?'Redirecionar':'Mover';button.title=fieldDemand?'Encaminhar esta demanda de campo ao grupo correto':'Mover atendimento para outro grupo';button.onclick=event=>{event.stopPropagation();window.openMoveAttendance(record.id,table);};target.append(button);
     if(moveTarget!==target)moveTarget.classList.contains('completed-row-actions')?moveTarget.prepend(button):moveTarget.insertBefore(button,moveTarget.querySelector(':scope > .completed-row-actions'));
    }
    if(window.isReserveGroup?.(group)&&table==='items'&&!host.classList.contains('completed-row')&&window.userCanGroup?.(group,'editar')&&!host.querySelector('.reserve-send-button')){
     const send=document.createElement('button');send.type='button';send.className='reserve-send-button';send.textContent='➡ Enviar p/ Solicitações';send.title='Tirar da reserva e enviar para o grupo de solicitações (entra no relatório)';send.onclick=event=>{event.stopPropagation();window.sendReserveRecords([{id:record.id,table}]);};target.append(send);
    }
   }
  }
 };
 const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(decorate);}};
 document.addEventListener('click',event=>{
  const source=event.target.closest?.('[onclick],[data-audit-id],[data-lista-id],[data-sort-id],[data-well-id]');
  const entry=entryForElement(source);globalThis.__auditEditorContext=entry?{...entry,capturedAt:Date.now()}:null;
 },true);
 window.attachAuditToEditor=function(title,root){
  root?.querySelectorAll('.editor-audit-panel').forEach(element=>element.remove());
  if(!root||!/editar|alterar|configurar|corrigir|gerenciar|renovar|status/i.test(String(title||'')))return;
  const context=globalThis.__auditEditorContext;
  const entry=(context&&Date.now()-context.capturedAt<3000?context:null)||entryForElement(root);
  globalThis.__auditEditorContext=null;
  if(!entry||root.querySelector('.audit-admin-fields'))return;
  const panel=document.createElement('details');panel.className='editor-audit-panel';
  panel.innerHTML=`<summary><span aria-hidden="true">ⓘ</span><strong>Informações do registro</strong><small>Criação e última edição</small></summary><div class="editor-audit-content record-audit">${auditLabel(entry.record)}</div>`;
  const actions=root.querySelector('.modal-actions');if(actions)actions.before(panel);else root.append(panel);
 };
 new MutationObserver(mutations=>{if(mutations.some(m=>[...m.addedNodes].some(n=>n.nodeType===1&&!n.matches('.record-audit,.geo-quick-actions,.pipa-refill-badge,.pipa-needs-badge,.attendance-record-meta,.attendance-move-button,.reserve-send-button,.attendance-inline-meta')&&!n.closest('.record-audit,.geo-quick-actions,.pipa-refill-badge,.pipa-needs-badge,.attendance-record-meta,.attendance-move-button,.reserve-send-button,.attendance-inline-meta'))))schedule();}).observe(document.getElementById('content'),{childList:true,subtree:true});
 window.refreshAuditUI=schedule;
 window.openAuthorship=function(){
  window.openModal('Autoria dos registros','Quem criou e quem editou por último.',`<label class="audit-search-label" for="audit-search">Buscar registro</label><input id="audit-search" type="search" placeholder="Nome do registro ou usuário" oninput="filterAuthorship()"><div id="audit-records"></div>`);window.filterAuthorship();
 };
 window.filterAuthorship=function(){
  const query=document.getElementById('audit-search').value;
  const records=[...(globalThis.__recordIndex?.values()||[])].map(entry=>{const fallback=[entry.record.display_name,entry.record.name,entry.record.description,entry.record.nome,entry.record.created_by_name,entry.record.updated_by_name,entry.table].join(' ').toLowerCase().includes(query.toLowerCase());const match=globalThis.smartSearchRecord?globalThis.smartSearchRecord(entry.record,query,[r=>r,r=>entry.table]):{matched:fallback,score:0};return {...entry,match};}).filter(entry=>entry.match.matched).sort((a,b)=>b.match.score-a.match.score);
  const names={atividades:'Grupo',items:'Item',subitems:'Lançamento',users:'Usuário',contas:'Conta',estoque:'Estoque',requisicoes:'Requisição',contatos:'Contato',responsaveis:'Responsável',secretarias:'Secretaria'};
  document.getElementById('audit-records').innerHTML='<p class="audit-count">'+records.length+' registro(s) encontrado(s)'+(records.length>200?' · mostrando os primeiros 200; refine a busca':'')+'</p>'+records.slice(0,200).map(({table,record})=>`<article class="audit-record"><small>${esc(names[table]||table)}</small><strong>${esc(record.display_name||record.name||record.description||record.nome||record.id)}</strong><div class="record-audit">${auditLabel(record)}</div></article>`).join('')+(records.length?'':'<p>Nenhum registro encontrado.</p>');
 };
 schedule();
}
