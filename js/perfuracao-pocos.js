/* Controle especializado de perfuração de poços.
 * Usa atividades/items/subitems existentes para não exigir migração de banco.
 */
(function(){
  'use strict';

  const EF=x=>x?.extra_fields&&typeof x.extra_fields==='object'?x.extra_fields:{};
  const V=(x,k,d='')=>x?.[k]??EF(x)[k]??d;
  const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const responsibleContacts=p=>{
    let contacts=V(p,'contatos_responsavel',[]);
    if(typeof contacts==='string'){try{contacts=JSON.parse(contacts);}catch(_){contacts=[];}}
    return Array.isArray(contacts)?contacts.filter(c=>c&&['telefone','email'].includes(c.tipo)&&typeof c.valor==='string'&&c.valor.trim()).map(c=>({...c,valor:c.tipo==='email'?c.valor.toLowerCase():c.valor})):[];
  };
  const contactRow=(type,value='',primary=false)=>`<div class="pw-contact-row" data-contact-type="${type}"><label>${primary?'Telefone do responsável':type==='email'?'Email do responsável':'Telefone adicional'}<input type="${type==='email'?'email':'tel'}" inputmode="${type==='email'?'email':'tel'}" autocomplete="${type==='email'?'email':'tel'}" placeholder="${type==='email'?'nome@exemplo.com':'(87) 99999-9999'}" value="${esc(value)}" ${type==='telefone'?'oninput="pocoFormatContactPhone(this)"':'oninput="this.setCustomValidity(\'\')"'}></label>${primary?`<button type="button" class="pw-mini" title="Adicionar contato" aria-label="Adicionar telefone ou email" onclick="pocoToggleContactTypes()">+</button>`:`<button type="button" class="pw-mini" title="Remover contato" aria-label="Remover contato" onclick="this.closest('.pw-contact-row').remove()">✕</button>`}</div>`;
  window.pocoToggleContactTypes=function(){const choices=document.getElementById('pw-contact-types');if(choices)choices.hidden=!choices.hidden;};
  window.pocoAddResponsibleContact=function(type){
    if(!['telefone','email'].includes(type))return;
    const list=document.getElementById('pw-contact-list');if(!list)return;
    list.insertAdjacentHTML('beforeend',contactRow(type));
    document.getElementById('pw-contact-types').hidden=true;
    list.lastElementChild.querySelector('input').focus();
  };
  window.pocoFormatContactPhone=function(input){
    input.setCustomValidity('');const raw=input.value,digits=raw.replace(/\D/g,'').slice(0,raw.trim().startsWith('+')?15:11);
    if(raw.trim().startsWith('+')){input.value='+'+digits;return;}
    if(!digits){input.value='';return;}
    const area=digits.slice(0,2),rest=digits.slice(2),cut=rest.length>8?5:4;
    input.value='('+area+(digits.length>2?') ':'')+rest.slice(0,cut)+(rest.length>cut?'-'+rest.slice(cut):'');
  };
  window.pocoCollectResponsibleContacts=function(){
    const contacts=[];
    for(const row of document.querySelectorAll('#pw-contact-list .pw-contact-row')){
      const input=row.querySelector('input'),value=input.value.trim(),type=row.dataset.contactType;
      input.setCustomValidity('');if(!value)continue;
      const digits=value.replace(/\D/g,'');
      if(type==='telefone'&&(digits.length<10||digits.length>15||(!value.startsWith('+')&&digits.length>11)))input.setCustomValidity('Informe um telefone com DDD, ou um número internacional com + e código do país.');
      if(!input.checkValidity()){input.reportValidity();return null;}
      contacts.push({tipo:type,valor:type==='email'?value.toLowerCase():value.toLocaleUpperCase('pt-BR')});
    }
    return contacts;
  };
  const upperField=id=>document.getElementById(id).value.trim().toLocaleUpperCase('pt-BR');
  const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const dateBR=v=>{if(!v)return '—';const s=String(v).slice(0,10).split('-');return s.length===3?`${s[2]}/${s[1]}/${s[0]}`:String(v);};
  const isoToday=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Recife'});
  const state={secId:null,status:'todos',execucao:'todos',imagens:'ambos',perfurador:'todos',busca:'',ordem:'prioridade',tab:'pocos'};
  try{
    const saved=JSON.parse(localStorage.getItem('gestao-pocos-ui-v1')||'null');
    if(saved&&typeof saved==='object'){
      if(['todos','pendente','pago'].includes(saved.status))state.status=saved.status;
      if(['todos','solicitada','executada'].includes(saved.execucao))state.execucao=saved.execucao;
      if(['ambos','com','sem'].includes(saved.imagens))state.imagens=saved.imagens;
      if(typeof saved.perfurador==='string')state.perfurador=saved.perfurador;
      if(typeof saved.busca==='string')state.busca=saved.busca;
      if(['prioridade','manual'].includes(saved.ordem))state.ordem=saved.ordem;
      if(['pocos','perfuradores'].includes(saved.tab))state.tab=saved.tab;
    }
  }catch(_){}
  const saveUiState=()=>{try{localStorage.setItem('gestao-pocos-ui-v1',JSON.stringify({status:state.status,execucao:state.execucao,imagens:state.imagens,perfurador:state.perfurador,busca:state.busca,ordem:state.ordem,tab:state.tab}));}catch(_){}};
  const persistedDisplayOrders=new Map();let displayOrderSave=Promise.resolve(),displayOrderChoice=0;
  const isWell=x=>V(x,'registro_tipo')==='poco';
  const isDriller=x=>V(x,'registro_tipo')==='perfurador';
  const isPlaceholder=x=>isDriller(x)&&Number(V(x,'is_placeholder',0))===1;
  const canEdit=()=>window.S?.isAdmin||window.userCanGroup?.(window.S?.secs?.find(group=>group.id===state.secId),'editar');
  const allWells=secId=>(window.S?.subitems||[]).filter(x=>x.atividade_id===secId&&isWell(x));
  const allDrillers=secId=>(window.S?.items||[]).filter(x=>x.atividade_id===secId&&isDriller(x));
  const wellFieldTemplates=secId=>(window.S?.fieldTemplates||[]).filter(t=>t.atividade_id===secId&&t.scope==='subitem').sort((a,b)=>Number(a.order_num||0)-Number(b.order_num||0));
  const templateOptions=template=>Array.isArray(template?.options)?template.options.map(String):[];
  const customValue=(record,template)=>EF(record)[template.field_name]??record?.[template.field_name]??'';
  const customDisplayValue=(template,value)=>{
    if(value===null||value===undefined||value==='')return '';
    if(template.field_type==='date')return dateBR(value);
    return Array.isArray(value)?value.join(', '):String(value);
  };
  const normalizedLabel=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleUpperCase('pt-BR').replace(/[^A-Z0-9]+/g,' ').trim();
  const specialCustomValue=(record,kind)=>{
    const entries=Object.entries(EF(record));
    const match=entries.find(([key])=>{const name=normalizedLabel(key);return kind==='status'?name.includes('STATUS')&&name.includes('POCO'):name.includes('VAZAO');});
    return match&&match[1]!=null?String(match[1]).trim():'';
  };
  const wellOutcome=record=>specialCustomValue(record,'status');
  const flowObservation=record=>{
    const value=specialCustomValue(record,'vazao');if(!value)return '';
    return `VAZÃO: ${value}${/^(?=.*\d)[+-]?[\d\s.,]+$/.test(value)?' LITROS / HORA':''}`;
  };
  const pdfObservation=record=>{
    const observation=String(record?.observacao||'').trim(),flow=flowObservation(record);
    if(!flow)return observation;
    if(normalizedLabel(observation).includes(normalizedLabel(flow)))return observation;
    return [observation,flow].filter(Boolean).join('\n');
  };
  function customFieldInput(template,record){
    const key=String(template.field_name||''),type=template.field_type||'text',raw=customValue(record,template),value=raw===null||raw===undefined?'':String(raw),options=templateOptions(template);
    if(type==='checkboxes'||type==='radio'){
      const selected=Array.isArray(raw)?raw.map(String):raw===null||raw===undefined||raw===''?[]:[String(raw)],all=[...options];selected.forEach(option=>{if(!all.includes(option))all.push(option);});
      return `<div class="custom-choice-field" data-pw-ef-choice data-pw-ef-key="${esc(key)}" data-pw-ef-type="${type}" role="${type==='radio'?'radiogroup':'group'}"><small>${type==='radio'?'Escolha uma opção':'Marque uma ou mais opções'}</small><div>${all.map(option=>`<label><input type="${type==='radio'?'radio':'checkbox'}" name="pw-ef-${esc(key)}" value="${esc(option)}" ${selected.includes(option)?'checked':''}><span>${esc(option)}${!options.includes(option)?' (valor anterior)':''}</span></label>`).join('')}</div></div>`;
    }
    if(type==='combobox')return `<select data-pw-ef-input data-pw-ef-key="${esc(key)}"><option value="">— Selecionar —</option>${value&&!options.includes(value)?`<option value="${esc(value)}" selected>${esc(value)} (valor anterior)</option>`:''}${options.map(option=>`<option value="${esc(option)}" ${value===option?'selected':''}>${esc(option)}</option>`).join('')}</select>`;
    if(type==='textarea')return `<textarea data-pw-ef-input data-pw-ef-key="${esc(key)}" rows="3">${esc(value)}</textarea>`;
    return `<input data-pw-ef-input data-pw-ef-key="${esc(key)}" type="${type==='number'?'number':type==='date'?'date':'text'}" value="${esc(value)}" ${type==='number'?'step="any"':''}>`;
  }
  function customFieldsForm(record){
    const templates=wellFieldTemplates(state.secId);if(!templates.length)return '';
    return `<section id="pw-custom-fields" class="form-group full pw-custom-fields"><div class="form-grid">${templates.map(template=>`<div class="form-group ${template.field_type==='textarea'||template.field_type==='checkboxes'||template.field_type==='radio'?'full':''}"><label>${esc(template.field_name)}</label>${customFieldInput(template,record)}</div>`).join('')}</div></section>`;
  }
  function collectWellCustomFields(record){
    const values={...EF(record)},root=document.getElementById('pw-custom-fields');if(!root)return values;
    root.querySelectorAll('[data-pw-ef-input]').forEach(input=>{const key=input.dataset.pwEfKey,value=String(input.value??'').trim();if(value)values[key]=value;else if(Object.prototype.hasOwnProperty.call(values,key))values[key]=null;});
    root.querySelectorAll('[data-pw-ef-choice]').forEach(group=>{const key=group.dataset.pwEfKey,checked=[...group.querySelectorAll('input:checked')].map(input=>input.value);if(!checked.length){if(Object.prototype.hasOwnProperty.call(values,key))values[key]=null;}else values[key]=group.dataset.pwEfType==='checkboxes'?checked:checked[0];});
    return values;
  }
  const customFieldsForDisplay=record=>wellFieldTemplates(record.atividade_id).map(template=>({template,value:customDisplayValue(template,customValue(record,template))})).filter(entry=>entry.value);
  const cloneJson=value=>{try{return structuredClone(value);}catch(_){return JSON.parse(JSON.stringify(value));}};
  const uppercaseMigrations=new Map();
  function existingTextPatch(record,fields){
    const patch={};
    fields.forEach(key=>{const value=V(record,key,null);if(typeof value==='string'){const normalized=value.toLocaleUpperCase('pt-BR');if(normalized!==value)patch[key]=normalized;}});
    let contacts=V(record,'contatos_responsavel',null);
    if(typeof contacts==='string'){try{contacts=JSON.parse(contacts);}catch(_){contacts=null;}}
    if(Array.isArray(contacts)){
      const normalized=contacts.map(c=>c&&typeof c.valor==='string'?{...c,valor:c.tipo==='email'?c.valor.toLowerCase():c.valor.toLocaleUpperCase('pt-BR')}:c);
      if(JSON.stringify(contacts)!==JSON.stringify(normalized))patch.contatos_responsavel=normalized;
    }
    return patch;
  }
  window.migratePocoUppercase=function(secId){
    if(!canEdit())return Promise.resolve();
    if(uppercaseMigrations.has(secId))return uppercaseMigrations.get(secId);
    const job=(async()=>{
      let changed=0,failed=0;
      const groups=[['subitems',allWells(secId),['numero','description','responsaveis','observacao']],['items',allDrillers(secId),['description','observacao','documento','telefone','contato']]];
      for(const [collection,records,fields] of groups){for(const record of records){
        const patch=existingTextPatch(record,fields);if(!Object.keys(patch).length)continue;
        const extra={...EF(record)};let extraChanged=false;
        Object.keys(patch).forEach(key=>{if(Object.prototype.hasOwnProperty.call(extra,key)){extra[key]=patch[key];extraChanged=true;}});
        const payload=extraChanged?{...patch,extra_fields:extra}:patch;
        try{
          await window.updateDoc(window.doc(window.db,collection,record.id),payload);
          Object.assign(record,payload);changed++;
        }catch(error){failed++;console.error('Falha ao converter cadastro antigo',error);}
      }}
      if(changed&&state.secId===secId){const view=document.getElementById('pw-view');if(view){view.innerHTML=state.tab==='pocos'?renderWellList(canEdit()):renderDrillerList(canEdit());prepareVisiblePhotos();}}
      if(failed)window.toast('Não foi possível converter '+failed+' cadastro(s) antigo(s). Abra o módulo novamente para tentar.','error');
    })();
    uppercaseMigrations.set(secId,job);
    job.finally(()=>uppercaseMigrations.delete(secId));return job;
  };
  const drillerName=id=>{const d=(window.S?.items||[]).find(x=>x.id===id);return d&&!isPlaceholder(d)?d.description:'Não informado';};
  const drillerById=id=>(window.S?.items||[]).find(x=>x.id===id&&isDriller(x));
  const valuesEnabledForDriller=id=>{
    const d=drillerById(id),raw=V(d,'exibir_valores',1);
    return !(raw===false||raw===0||raw==='0'||String(raw).toLowerCase()==='false');
  };
  const valuesEnabledForWell=p=>valuesEnabledForDriller(p?.item_id);
  // Registros antigos representam perfurações já executadas.
  const drillingStatus=p=>V(p,'status_perfuracao','executada')==='solicitada'?'solicitada':'executada';
  const paymentPending=p=>drillingStatus(p)==='executada'&&V(p,'status_pagamento')!=='pago';
  let pdfBusy=false;
  const withTimeout=(promise,ms,label)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label||'Tempo esgotado')),ms);})]).finally(()=>clearTimeout(timer));};
  const imageList=x=>{
    const raw=V(x,'imagens',[]);
    if(Array.isArray(raw))return raw.map(v=>typeof v==='string'?v:v?.url).filter(Boolean);
    if(typeof raw==='string'){
      try{const parsed=JSON.parse(raw);if(Array.isArray(parsed))return parsed.map(v=>typeof v==='string'?v:v?.url).filter(Boolean);}catch(_){}
      return raw.trim()?[raw.trim()]:[];
    }
    return [];
  };
  // Miniaturas leves para os cartões e ampliação WebP sem recortar a foto.
  const fastThumb=url=>{
    const src=String(url||'');
    if(!src||src.startsWith('data:')||src.startsWith('blob:'))return src;
    try{
      const u=new URL(src);
      if(u.hostname==='i.ibb.co'){
        return 'https://images.weserv.nl/?url='+encodeURIComponent(u.hostname+u.pathname)+'&w=360&h=280&fit=cover&output=webp&q=68';
      }
    }catch(_){}
    return src;
  };

  const fastFullPhoto=url=>{
    try{const u=new URL(url);if(u.hostname==='i.ibb.co')return 'https://images.weserv.nl/?url='+encodeURIComponent(u.hostname+u.pathname)+'&w=800&output=webp&q=40';}catch(_){}
    return url;
  };
  // O PDF usa fotos inteiras pequenas, sem a miniatura recortada nem cache-busting.
  const pdfPhotoCache=new Map();
  function pdfPhotoSources(url){
    const src=String(url||'');
    if(src.startsWith('data:')||src.startsWith('blob:'))return [src];
    try{
      const u=new URL(src);
      if(u.hostname==='i.ibb.co'||u.hostname==='images.weserv.nl'||u.hostname==='wsrv.nl'){
        const original=u.hostname==='i.ibb.co'?u.hostname+u.pathname+u.search:u.searchParams.get('url');
        if(original){const query='?url='+encodeURIComponent(original)+'&w=640&h=640&fit=inside&output=jpg&q=35';return [...new Set(['https://images.weserv.nl/'+query,src,'https://wsrv.nl/'+query])];}
      }
    }catch(_){}
    return [src];
  }
  function readPdfPhoto(src){
    return new Promise((resolve,reject)=>{
      const image=new Image();let settled=false;
      const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);image.onload=image.onerror=null;if(error){image.src='';reject(error);}else resolve(result);};
      const timer=setTimeout(()=>finish(new Error('Tempo esgotado ao carregar foto')),8000);
      image.crossOrigin='anonymous';image.decoding='async';
      image.onerror=()=>finish(new Error('Não foi possível carregar foto'));
      image.onload=()=>{
        try{
          if(!image.naturalWidth||!image.naturalHeight)throw new Error('Foto inválida');
          const scale=Math.min(1,640/image.naturalWidth,640/image.naturalHeight),canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
          const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
          let data=canvas.toDataURL('image/jpeg',.38);
          if(data.length>68000)data=canvas.toDataURL('image/jpeg',.25);
          if(data.length>68000){const small=document.createElement('canvas');small.width=Math.max(1,Math.round(canvas.width*.75));small.height=Math.max(1,Math.round(canvas.height*.75));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);data=small.toDataURL('image/jpeg',.25);finish(null,{d:data,w:small.width,h:small.height});}
          else finish(null,{d:data,w:canvas.width,h:canvas.height});
        }catch(error){finish(error);}
      };
      image.src=src;
    });
  }
  async function loadPdfPhoto(url){
    if(pdfPhotoCache.has(url))return pdfPhotoCache.get(url);
    const job=(async()=>{let error;for(const source of pdfPhotoSources(url)){try{return await readPdfPhoto(source);}catch(e){error=e;}}throw error||new Error('Foto indisponível');})();
    pdfPhotoCache.set(url,job);
    try{const photo=await job;if(pdfPhotoCache.size>96)pdfPhotoCache.delete(pdfPhotoCache.keys().next().value);return photo;}
    catch(error){if(pdfPhotoCache.get(url)===job)pdfPhotoCache.delete(url);throw error;}
  }
  async function preparePdfPhotos(wells,onProgress){
    const entries=wells.map(p=>({p,photos:new Array(imageList(p).length)})),tasks=[];
    entries.forEach(entry=>imageList(entry.p).forEach((url,index)=>tasks.push({entry,url,index})));
    let cursor=0,completed=0;const failed=[];
    await Promise.all(Array.from({length:Math.min(3,tasks.length)},async()=>{
      while(cursor<tasks.length){const task=tasks[cursor++];
        try{task.entry.photos[task.index]=await loadPdfPhoto(task.url);}
        catch(error){failed.push({p:task.entry.p,index:task.index,error});}
        completed++;onProgress?.(completed,tasks.length);
      }
    }));
    if(failed.length){const names=[...new Set(failed.map(f=>wellNumber(f.p)))].join(', ');throw new Error(`${failed.length} foto(s) não carregaram (${names}). O relatório não foi baixado incompleto. Tente gerar novamente.`);}
    return entries;
  }
  window.pocoWarmPhoto=element=>window.preloadLb?.(fastFullPhoto(element.dataset.full));
  window.pocoOpenPhoto=element=>window.openLb(element.dataset.full,element.alt,'',fastFullPhoto(element.dataset.full));

  let photoObserver=null,photoLoads=0;
  const photoQueue=[],photoQueued=new Set();
  function runPhotoQueue(){
    while(photoLoads<2&&photoQueue.length){
      const element=photoQueue.shift(),url=fastFullPhoto(element.dataset.full);
      if(!element.isConnected){photoQueued.delete(url);continue;}
      photoLoads++;
      Promise.resolve(window.preloadLb?.(url)).finally(()=>{photoLoads--;photoQueued.delete(url);runPhotoQueue();});
    }
  }
  function prepareVisiblePhotos(){
    photoObserver?.disconnect();
    photoQueue.forEach(element=>photoQueued.delete(fastFullPhoto(element.dataset.full)));photoQueue.length=0;
    if(!window.IntersectionObserver)return;
    photoObserver=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(!entry.isIntersecting)return;
        photoObserver.unobserve(entry.target);
        const url=fastFullPhoto(entry.target.dataset.full);
        if(!photoQueued.has(url)){photoQueued.add(url);photoQueue.push(entry.target);}
      });runPhotoQueue();
    },{rootMargin:'120px',threshold:.01});
    document.querySelectorAll('#pw-view .pw-photo').forEach(photo=>photoObserver.observe(photo));
  }

  const style=document.createElement('style');
  style.textContent=`
    .pw-drag-handle{cursor:grab;border:1px solid #cbdde5;border-radius:8px;background:#fff;color:#087f8c;font-size:24px;padding:3px 9px;flex-shrink:0}.pw-drag-handle:active{cursor:grabbing}.pw-drag-handle:focus-visible{outline:2px solid #087f8c;outline-offset:2px}.pw-order-hint{font-size:11px;color:#64748b;margin-bottom:8px}.pw-list{position:relative}.pw-card.pw-drag-source{position:absolute;left:0;top:0;opacity:0;pointer-events:none;width:100%}.pw-drag-placeholder{box-sizing:border-box;border:2px dashed #087f8c;border-radius:11px;background:#e0f4ef;color:#087f8c;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700}
    .pw-hero{background:linear-gradient(135deg,#063f39,#0d5545 55%,#164e72);border:1px solid #2f806c;border-radius:14px;padding:15px 18px;margin-bottom:12px;position:relative;overflow:hidden;color:#fff}
    .pw-hero-title{font-size:clamp(23px,4vw,34px);font-weight:900;margin:3px 0;color:#fff!important;text-shadow:0 1px 1px rgba(0,0,0,.22)}
    .pw-hero:after{content:'💧';position:absolute;right:18px;top:-15px;font-size:100px;opacity:.08;transform:rotate(12deg)}
    .pw-contact-row{display:flex;align-items:end;gap:8px;margin-bottom:8px}.pw-contact-row label{flex:1;min-width:0;display:grid;gap:5px}.pw-contact-row .pw-mini{min-width:38px;min-height:38px;font-size:18px}.pw-contact-types{display:flex;gap:8px;margin:4px 0 10px}.pw-contact-types[hidden]{display:none}
    .pw-toolbar{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-bottom:11px;position:sticky;top:0;z-index:60;padding:10px;background:#f7fafb;border:1px solid #d5e1e8;border-radius:10px;box-shadow:0 5px 16px rgba(16,35,61,.12)}
    @media(max-width:960px){.pw-toolbar{top:var(--header-height,68px)}}
    .pw-tabs{display:flex;gap:5px;background:#071323;border:1px solid #1e3a5f;border-radius:10px;padding:4px}
    .pw-tab{border:0;background:transparent;color:#64748b;padding:7px 12px;border-radius:7px;font-weight:700;cursor:pointer}.pw-tab.active{background:#0f766e;color:#fff}
    .pw-stats{display:grid;grid-template-columns:repeat(4,minmax(120px,1fr));gap:8px;margin-bottom:11px}
    .pw-stat{background:#fff;border:1px solid #d5e1e8;border-radius:10px;padding:9px 12px}.pw-stat b{display:block;font-size:21px;margin-bottom:1px}.pw-stat span{font-size:9px;color:#52667a;text-transform:uppercase;font-weight:800;letter-spacing:.35px}
    .pw-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;background:#fff;border:1px solid #d5e1e8;border-radius:10px;padding:10px;margin-bottom:9px}
    .pw-filter-group{display:grid;gap:4px;min-width:0}.pw-filter-group>span{color:#475569;font-size:10px;font-weight:850;text-transform:uppercase;letter-spacing:.35px}.pw-filters input,.pw-filters select{width:100%;background:#fff;border:1px solid #cbd8e2;border-radius:7px;color:#10233d;padding:7px 9px}
    .pw-payment-shortcuts{grid-column:1/-1;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid #e2e8f0}.pw-payment-shortcuts>span{color:#334155;font-size:11px;font-weight:900;margin-right:2px}.pw-pay-filter{border:1px solid #cbd8e2;border-radius:999px;background:#f8fafc;color:#334155;padding:6px 10px;font-size:10px;font-weight:850;cursor:pointer}.pw-pay-filter:hover{border-color:#087f8c;background:#f0fdfa}.pw-pay-filter.active{border-color:#087f8c;background:#087f8c;color:#fff;box-shadow:0 2px 7px #087f8c35}.pw-pay-filter.pending.active{border-color:#c2410c;background:#c2410c}.pw-pay-filter.paid.active{border-color:#087344;background:#087344}
    .pw-list{display:grid;gap:8px}.pw-card{background:#fff;border:1px solid #d5e1e8;border-radius:11px;overflow:hidden;color:#10233d}.pw-card.executada{border-left:4px solid #10b981}.pw-card.solicitada{border-left:4px solid #f59e0b}
    .pw-card-head{display:flex;align-items:flex-start;gap:9px;padding:9px 12px;border-bottom:1px solid #dfe8ee}.pw-card-main{flex:1;min-width:0}.pw-num{font-size:10px;font-weight:900;color:#087f8c;text-transform:uppercase}.pw-local{font-size:15px;font-weight:850;color:#10233d;margin-top:1px}.pw-badges{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}.pw-badge{border-radius:999px;padding:4px 8px;font-size:9px;font-weight:900;white-space:nowrap}.pw-badge.pago,.pw-badge.executada{background:#dcfce7;color:#087344}.pw-badge.pendente,.pw-badge.solicitada{background:#fef3c7;color:#92400e}
    .pw-card-body{display:grid;grid-template-columns:repeat(4,minmax(120px,1fr));gap:8px;padding:9px 12px}.pw-field small{display:block;color:#60758a;font-size:8.5px;font-weight:800;text-transform:uppercase;margin-bottom:2px}.pw-field div{color:#253a52;font-size:11px;line-height:1.3}.pw-custom-card{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:7px;padding-top:8px;border-top:1px dashed #cbd8e2}.pw-custom-fields{margin:0;padding:0;border:0;background:transparent}.pw-custom-title{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:11px}.pw-custom-title b{color:#fcd34d;font-size:13px}.pw-custom-title small{color:#94a3b8}.pw-custom-fields label{color:#344861!important}.pw-custom-fields input,.pw-custom-fields select,.pw-custom-fields textarea{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #c8d6e5!important;border-radius:7px;background:#fff!important;color:#21364f!important;font-size:13px;font-family:inherit}.pw-custom-fields textarea{resize:vertical;min-height:64px}
    .pw-card-actions{display:flex;gap:6px;justify-content:flex-end;padding:7px 12px;background:#f7fafb;flex-wrap:wrap}.pw-mini{border:1px solid #cbd8e2;background:#fff;color:#18324f;border-radius:7px;padding:5px 8px;font-size:10px;font-weight:700;cursor:pointer}.pw-mini:hover{border-color:#087f8c;color:#087f8c}.pw-copy-shortcuts{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin:10px 0}.pw-copy-shortcuts button{min-height:42px;border:1px solid #c8d6e5;border-radius:8px;background:#f8fafc;color:#21364f;font-weight:800;cursor:pointer}.pw-copy-shortcuts button:hover{border-color:#087f8c;background:#ecfdf5;color:#087344}
    .pw-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:6px}.pw-photo{width:100%;height:78px;object-fit:cover;border-radius:8px;border:1px solid #29415f;background:linear-gradient(110deg,#071323 25%,#13243b 45%,#071323 65%);background-size:200% 100%;animation:pwPhotoLoading 1.2s linear infinite;content-visibility:auto}.pw-photo[src]{animation:none}@keyframes pwPhotoLoading{to{background-position-x:-200%}}.pw-photo-edit{position:relative}.pw-photo-remove{position:absolute;right:4px;top:4px;border:0;border-radius:999px;width:24px;height:24px;background:#991b1b;color:#fff;font-weight:900;cursor:pointer}.pw-photo-name{font-size:9px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:3px}
    .pw-company-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}.pw-company{background:#0e1729;border:1px solid #1e3a5f;border-radius:14px;padding:15px}.pw-company h3{font-size:15px;color:#f8fafc;margin-bottom:4px}.pw-company-meta{color:#64748b;font-size:11px;line-height:1.55}.pw-company-totals{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0}.pw-company-totals div{background:#091323;border-radius:8px;padding:8px;text-align:center;font-size:10px;color:#64748b}.pw-company-totals b{display:block;font-size:15px;color:#e2e8f0;margin-bottom:2px}
    .pw-value-config{display:grid;gap:8px;max-height:52vh;overflow:auto;padding-right:4px}.pw-value-row{display:flex;align-items:center;gap:12px;background:#0b1628;border:1px solid #1e3a5f;border-radius:10px;padding:11px 13px}.pw-value-row input{width:18px;height:18px;accent-color:#10b981}.pw-value-row div{flex:1}.pw-value-row b{display:block;color:#e2e8f0;font-size:13px}.pw-value-row small{color:#64748b;font-size:10px}.pw-config-tools{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px}.pw-option-card{display:flex;gap:12px;align-items:flex-start;background:#0b1628;border:1px solid #1e3a5f;border-radius:12px;padding:14px}.pw-option-card input{width:19px;height:19px;accent-color:#10b981;margin-top:2px}.pw-option-card b{display:block;color:#e2e8f0;margin-bottom:3px}.pw-option-card small{color:#94a3b8;line-height:1.45}
    .pw-pdf-filter{display:grid;grid-template-columns:minmax(210px,1fr) auto;gap:9px;align-items:end;margin:12px 0 8px}.pw-pdf-filter label{display:grid;gap:5px;color:#344861;font-size:12px;font-weight:800}.pw-pdf-filter select{width:100%;padding:9px 11px;border:1px solid #c8d6e5;border-radius:8px;background:#fff;color:#21364f}.pw-pdf-tools{display:flex;gap:6px;flex-wrap:wrap}.pw-pdf-count{padding:7px 10px;border-radius:999px;background:#dcfce7;color:#087344;font-size:11px;font-weight:900;white-space:nowrap}.pw-pdf-wells{display:grid;gap:6px;max-height:38vh;overflow:auto;padding:3px 4px 3px 1px}.pw-pdf-well{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:9px;align-items:center;padding:9px 10px;border:1px solid #d5e1e8;border-radius:9px;background:#fff;cursor:pointer}.pw-pdf-well:hover{border-color:#087f8c;background:#f0fdfa}.pw-pdf-well[hidden]{display:none}.pw-pdf-well input{width:18px;height:18px;accent-color:#087f8c}.pw-pdf-well b{display:block;color:#17324d;font-size:12px}.pw-pdf-well small{display:block;color:#64748b;font-size:10px;margin-top:2px}.pw-pdf-pay{font-size:9px;font-weight:900;border-radius:999px;padding:4px 7px;white-space:nowrap}.pw-pdf-pay.pago{background:#dcfce7;color:#087344}.pw-pdf-pay.pendente{background:#fef3c7;color:#92400e}.pw-pdf-pay.solicitada{background:#e0f2fe;color:#075985}
    .pw-stats.pw-stats-3{grid-template-columns:repeat(3,minmax(120px,1fr))}
    @media(max-width:760px){.pw-stats,.pw-stats.pw-stats-3{grid-template-columns:repeat(2,1fr)}.pw-filters{grid-template-columns:1fr}.pw-payment-shortcuts{grid-column:1}.pw-payment-shortcuts .pw-pay-filter{flex:1}.pw-card-body{grid-template-columns:repeat(2,1fr)}.pw-toolbar>.btn-action{flex:1}.pw-tabs{width:100%}.pw-tab{flex:1}.pw-card-head{align-items:center}.pw-local{font-size:15px}}
    @media(max-width:520px){.pw-pdf-filter{grid-template-columns:1fr}.pw-pdf-tools>*{flex:1}.pw-pdf-well{grid-template-columns:auto minmax(0,1fr)}.pw-pdf-pay{grid-column:2;justify-self:start}}
    @media(max-width:420px){.pw-card-body{grid-template-columns:1fr}.pw-stats{gap:7px}.pw-stat{padding:11px}.pw-stat b{font-size:20px}.pw-copy-shortcuts{grid-template-columns:repeat(3,1fr)}}
  `;
  document.head.appendChild(style);

  window.ensurePocosSetup=async function(){
    let sec=(window.S.secs||[]).find(s=>Number(V(s,'controle_pocos',0))===1)||(window.S.secs||[]).find(s=>(s.name||'').toLowerCase()==='perfuração de poços');
    if(!sec){
      const data={name:'Perfuração de Poços',description:'Controle dos poços perfurados, prestadores e pagamentos.',observacoes:'Cadastro, acompanhamento financeiro e relatórios das perfurações realizadas.',order_num:(window.S.secs||[]).length,controle_pendencias:0,extra_fields:{modulo:'atendimentos',controle_pocos:1},created_at:window.serverTimestamp(),updated_at:window.serverTimestamp()};
      const ref=await window.addDoc(window.collection(window.db,'secretariats'),data);sec={...data,id:ref.id,controle_pocos:1};window.S.secs.push(sec);
    }else if(Number(V(sec,'controle_pocos',0))!==1){
      await window.updateDoc(window.doc(window.db,'secretariats',sec.id),{controle_pocos:1,modulo:'atendimentos',updated_at:window.serverTimestamp()});
      sec.controle_pocos=1;sec.extra_fields={...EF(sec),controle_pocos:1,modulo:'atendimentos'};
    }
    let bucket=allDrillers(sec.id).find(isPlaceholder);
    if(!bucket){
      const data={atividade_id:sec.id,description:'NÃO INFORMADO',order_num:0,concluded:0,extra_fields:{registro_tipo:'perfurador',is_placeholder:1,tipo_pessoa:'pessoa'},created_at:window.serverTimestamp(),updated_at:window.serverTimestamp()};
      const ref=await window.addDoc(window.collection(window.db,'items'),data);bucket={...data,id:ref.id,registro_tipo:'perfurador',is_placeholder:1};window.S.items.push(bucket);
    }
    const seeds=[
      {numero:'POÇO 1',local:'SITIO SANTANA',representante:'JOSEMAR FREIRE DE SIQUEIRA'},
      {numero:'POÇO 2',local:'SITIO SANTO ANTÔNIO',representante:'DEMA'},
      {numero:'POÇO 3',local:'SITIO PEDRA GRANDE',representante:'INÁCIO PEDRO DA SILVA'},
      {numero:'POÇO 4',local:'SITIO URUBU',representante:'FRANCISCO FABRÍCIO'}
    ];
    if(Number(V(sec,'pocos_seed_v1',0))!==1){
      for(let i=0;i<seeds.length;i++){
        const s=seeds[i];
        const exists=allWells(sec.id).some(p=>String(V(p,'numero')).toUpperCase()===s.numero||String(p.description||'').toUpperCase()===s.local);
        if(exists)continue;
        const data={atividade_id:sec.id,item_id:bucket.id,parent_id:bucket.id,parent_type:'item',description:s.local,responsaveis:s.representante,start_date:'2026-09-02',observacao:'',order_num:i,concluded:0,status:'pendente',extra_fields:{registro_tipo:'poco',numero:s.numero,status_pagamento:'pendente',valor:0,data_pagamento:null},created_at:window.serverTimestamp(),updated_at:window.serverTimestamp()};
        const ref=await window.addDoc(window.collection(window.db,'subitems'),data);window.S.subitems.push({...data,id:ref.id,registro_tipo:'poco',numero:s.numero,status_pagamento:'pendente',valor:0});
      }
      await window.updateDoc(window.doc(window.db,'secretariats',sec.id),{pocos_seed_v1:1,updated_at:window.serverTimestamp()});
      sec.pocos_seed_v1=1;sec.extra_fields={...EF(sec),pocos_seed_v1:1};
    }
    if(Number(V(sec,'pocos_upgrade_v2',0))!==1){
      const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
      let sergio=allDrillers(sec.id).find(d=>!isPlaceholder(d)&&norm(d.description)==='SERGIO');
      if(!sergio){
        const data={atividade_id:sec.id,description:'SÉRGIO',observacao:'',concluded:0,order_num:allDrillers(sec.id).length,extra_fields:{registro_tipo:'perfurador',tipo_pessoa:'pessoa',documento:'',telefone:'',contato:''},created_at:window.serverTimestamp(),updated_at:window.serverTimestamp()};
        const ref=await window.addDoc(window.collection(window.db,'items'),data);
        sergio={...data,id:ref.id,registro_tipo:'perfurador',tipo_pessoa:'pessoa'};
        window.S.items.push(sergio);
      }
      const existing=allWells(sec.id);
      for(const poco of existing){
        const num=parseInt(String(V(poco,'numero','')).replace(/\D/g,''),10);
        if(num>=1&&num<=4&&poco.item_id!==sergio.id){
          await window.updateDoc(window.doc(window.db,'subitems',poco.id),{item_id:sergio.id,parent_id:sergio.id,parent_type:'item',updated_at:window.serverTimestamp()});
          poco.item_id=sergio.id;poco.parent_id=sergio.id;poco.parent_type='item';
        }
      }
      if(!existing.some(p=>parseInt(String(V(p,'numero','')).replace(/\D/g,''),10)===5)){
        const data={atividade_id:sec.id,item_id:sergio.id,parent_id:sergio.id,parent_type:'item',description:'',responsaveis:'ELSIN DA FAVELA',start_date:'2026-09-02',observacao:'',order_num:existing.length,concluded:0,status:'pendente',extra_fields:{registro_tipo:'poco',numero:'POÇO 05',status_pagamento:'pendente',valor:0,data_pagamento:null,imagens:[]},created_at:window.serverTimestamp(),updated_at:window.serverTimestamp()};
        const ref=await window.addDoc(window.collection(window.db,'subitems'),data);
        window.S.subitems.push({...data,id:ref.id,registro_tipo:'poco',numero:'POÇO 05',status_pagamento:'pendente',valor:0,imagens:[]});
      }
      await window.updateDoc(window.doc(window.db,'secretariats',sec.id),{pocos_upgrade_v2:1,updated_at:window.serverTimestamp()});
      sec.pocos_upgrade_v2=1;sec.extra_fields={...EF(sec),pocos_upgrade_v2:1};
    }
  };

  const legacyWellOrder=(a,b)=>String(a.start_date||'').localeCompare(String(b.start_date||''))||Number(a.order_num||0)-Number(b.order_num||0)||String(a.id).localeCompare(String(b.id));
  function orderedWells(secId){
    return allWells(secId).slice().sort((a,b)=>{
      const ao=V(a,'poco_order',null),bo=V(b,'poco_order',null);
      if(ao!==null||bo!==null)return (ao===null?Infinity:Number(ao))-(bo===null?Infinity:Number(bo))||legacyWellOrder(a,b);
      return legacyWellOrder(a,b);
    });
  }
  const numberedWells=secId=>displayOrderedWells(orderedWells(secId));
  const wellNumber=p=>`POÇO ${numberedWells(p.atividade_id).findIndex(x=>x.id===p.id)+1}`;
  const sequenceJobs=new Map();
  function saveWellSequence(secId,ids=null){
    const previous=sequenceJobs.get(secId)||Promise.resolve();
    const job=previous.catch(()=>{}).then(async()=>{
      await window.migratePocoUppercase(secId);
      const current=orderedWells(secId),byId=new Map(current.map(p=>[p.id,p]));
      const rows=ids?ids.map(id=>byId.get(id)).filter(Boolean):current;
      if(ids&&(rows.length!==current.length||new Set(ids).size!==current.length))throw new Error('A lista mudou. Tente novamente.');
      const results=await Promise.allSettled(rows.map(async(p,i)=>{
        const numero=`POÇO ${i+1}`;
        if(V(p,'poco_order',null)===i&&V(p,'numero')===numero)return;
        await window.updateDoc(window.doc(window.db,'subitems',p.id),{poco_order:i,numero,updated_at:window.serverTimestamp()});
        Object.assign(p,{poco_order:i,numero});p.extra_fields={...EF(p),poco_order:i,numero};
      }));
      if(results.some(r=>r.status==='rejected'))throw new Error('Não foi possível salvar toda a sequência. Tente novamente.');
    });
    sequenceJobs.set(secId,job);
    const clear=()=>{if(sequenceJobs.get(secId)===job)sequenceJobs.delete(secId);};job.then(clear,clear);
    return job;
  }
  let draggedWell=null,reordering=false;
  function refreshWellList(){
    const view=document.getElementById('pw-view');if(view&&state.tab==='pocos'){view.innerHTML=renderWellList(canEdit());prepareVisiblePhotos();}
  }
  let dragPreview=null;
  function beginDragPreview(id){
    if(draggedWell!==id||dragPreview)return;
    const list=document.getElementById('pw-view')?.querySelector?.('.pw-list');
    const source=list&&[...list.querySelectorAll('.pw-card')].find(card=>card.dataset.wellId===id);
    if(!source)return;
    const placeholder=document.createElement('div');
    placeholder.className='pw-drag-placeholder';placeholder.style.height=source.getBoundingClientRect().height+'px';
    placeholder.textContent='Solte aqui para mover o poço';
    placeholder.addEventListener('dragover',event=>{event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';if(dragPreview)dragPreview.hovered=null;});
    placeholder.addEventListener('drop',event=>window.pocoDrop(event));
    list.insertBefore(placeholder,source);source.classList.add('pw-drag-source');
    dragPreview={source,list,placeholder,target:null,after:false,hovered:null};
  }
  function moveDragPlaceholder(card,after){
    const preview=dragPreview;if(!preview||card===preview.source)return;
    const reference=after?card.nextSibling:card;
    if(reference===preview.placeholder||preview.placeholder.nextSibling===reference)return;
    const cards=[...preview.list.querySelectorAll('.pw-card:not(.pw-drag-source)')];
    const positions=new Map(cards.map(el=>[el,el.getBoundingClientRect().top]));
    preview.list.insertBefore(preview.placeholder,reference);
    preview.target=card.dataset.wellId;preview.after=after;
    if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
      cards.forEach(el=>{const delta=positions.get(el)-el.getBoundingClientRect().top;if(delta)el.animate?.([{transform:`translateY(${delta}px)`},{transform:'translateY(0)'}],{duration:160,easing:'ease-out'});});
    }
  }
  function dragInsertionAfter(card,event){
    if(!dragPreview){const rect=card.getBoundingClientRect();return event.clientY>rect.top+rect.height/2;}
    if(dragPreview.hovered===card)return dragPreview.after;
    dragPreview.hovered=card;
    // Abre espaço ao entrar no cartão, conforme a posição atual do espaço.
    const children=[...dragPreview.list.children];
    return children.indexOf(card)>children.indexOf(dragPreview.placeholder);
  }
  window.pocoDragStart=function(event,id){
    if(!canEdit()||reordering){event.preventDefault();return;}
    draggedWell=id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);
    // Aguarda o navegador capturar a imagem do arraste antes de abrir o espaço.
    setTimeout(()=>beginDragPreview(id),0);
  };
  window.pocoDragEnd=function(){
    if(dragPreview){dragPreview.source.classList.remove('pw-drag-source');dragPreview.placeholder.remove();dragPreview=null;}
    draggedWell=null;document.querySelectorAll('.pw-drop-before,.pw-drop-after').forEach(el=>el.classList.remove('pw-drop-before','pw-drop-after'));
  };
  window.pocoDragOver=function(event){
    if(!draggedWell||reordering)return;event.preventDefault();event.dataTransfer.dropEffect='move';
    beginDragPreview(draggedWell);
    const card=event.currentTarget,after=dragInsertionAfter(card,event);
    moveDragPlaceholder(card,after);
  };
  window.pocoDrop=function(event,target){
    if(!draggedWell)return;event.preventDefault();event.stopPropagation?.();
    const id=draggedWell;
    let after;
    if(!target){target=dragPreview?.target;after=dragPreview?.after;}
    else{after=dragInsertionAfter(event.currentTarget,event);moveDragPlaceholder(event.currentTarget,after);}
    if(target&&dragPreview)dragPreview.list.insertBefore(dragPreview.source,dragPreview.placeholder);
    window.pocoDragEnd();if(target)return window.pocoReorder(id,target,after);
  };
  window.pocoReorder=async function(id,target,after=false){
    if(!canEdit()||reordering||id===target)return;
    const secId=state.secId,rows=orderedWells(secId),ids=rows.map(p=>p.id);
    if(!ids.includes(id)||!ids.includes(target))return;
    ids.splice(ids.indexOf(id),1);ids.splice(ids.indexOf(target)+(after?1:0),0,id);
    if(ids.every((value,i)=>value===rows[i].id))return;
    reordering=true;
    try{await saveWellSequence(secId,ids);window.toast('Ordem e numeração dos poços atualizadas!');}
    catch(e){await window.loadData?.();window.toast('Erro ao reorganizar poços: '+e.message,'error');}
    finally{reordering=false;if(state.secId===secId)refreshWellList();}
  };
  window.pocoMove=function(id,direction){
    if(state.ordem!=='manual')return;
    const rows=filteredWells(),index=rows.findIndex(p=>p.id===id),target=rows[index+direction];
    if(target)return window.pocoReorder(id,target.id,direction>0);
  };

  function displayOrderedWells(rows){
    if(state.ordem!=='prioridade')return rows;
    const rank=p=>V(p,'status_pagamento')==='pago'?0:drillingStatus(p)==='executada'?1:2;
    return rows.map((p,index)=>({p,index})).sort((a,b)=>{
      const ar=rank(a.p),br=rank(b.p);if(ar!==br)return ar-br;
      if(ar>0){const ai=imageList(a.p).length?0:1,bi=imageList(b.p).length?0:1;if(ai!==bi)return ai-bi;}
      return a.index-b.index;
    }).map(entry=>entry.p);
  }

  function filteredWells(){
    const q=state.busca.trim(),rows=orderedWells(state.secId).filter(p=>{
      const st=V(p,'status_pagamento','pendente');
      if(state.status==='pendente'&&!paymentPending(p))return false;
      if(state.status==='pago'&&st!=='pago')return false;
      if(state.execucao!=='todos'&&drillingStatus(p)!==state.execucao)return false;
      if(state.imagens==='com'&&!imageList(p).length)return false;
      if(state.imagens==='sem'&&imageList(p).length)return false;
      if(state.perfurador!=='todos'&&p.item_id!==state.perfurador)return false;
      if(q&&!window.smartSearchText?.([wellNumber(p),p,drillerName(p.item_id)],q).matched)return false;
      return true;
    });
    return displayOrderedWells(rows);
  }

  window.renderPocos=function(secId){
    state.secId=secId;
    const sec=window.S.secs.find(s=>s.id===secId),remoteOrder=V(sec,'pocos_ordem_exibicao','');
    if(['prioridade','manual'].includes(remoteOrder)){state.ordem=remoteOrder;persistedDisplayOrders.set(secId,remoteOrder);}
    else if(!persistedDisplayOrders.has(secId))persistedDisplayOrders.set(secId,state.ordem);
    window.rememberWorkspace?.({kind:'activity',id:secId},true);
    saveUiState();
    const wells=allWells(secId),executed=wells.filter(p=>drillingStatus(p)==='executada'),requested=wells.filter(p=>drillingStatus(p)==='solicitada'),paid=wells.filter(p=>V(p,'status_pagamento')==='pago'),pending=wells.filter(paymentPending);
    const valued=wells.filter(valuesEnabledForWell),hasValues=valued.length>0;
    const total=valued.reduce((a,p)=>a+Number(V(p,'valor',0)||0),0),pendingValue=pending.filter(valuesEnabledForWell).reduce((a,p)=>a+Number(V(p,'valor',0)||0),0);
    const editable=canEdit();
    document.getElementById('content').innerHTML=`
      <div class="pw-hero"><div style="font-size:11px;color:#8ff4dc;font-weight:800;text-transform:uppercase;letter-spacing:.7px">Atendimentos · Infraestrutura Rural</div><div class="pw-hero-title">💧 Perfuração de Poços</div><div style="max-width:760px;color:#e1fff7;font-size:12px">Controle completo de solicitações, execuções, localidades, representantes, prestadores e pagamentos da Prefeitura Municipal de Sertânia.</div></div>
      <div class="pw-toolbar"><button class="btn-action" onclick="window.renderModulo('atendimentos')">← Atendimentos</button><div class="pw-tabs"><button class="pw-tab ${state.tab==='pocos'?'active':''}" onclick="pocoSetTab('pocos')">💧 Poços</button><button class="pw-tab ${state.tab==='perfuradores'?'active':''}" onclick="pocoSetTab('perfuradores')">🏢 Perfuradores</button></div><div style="flex:1"></div>${editable?'<button class="btn-action" onclick="openPocoFieldsConfig()">🗂️ Campos dos poços</button><button class="btn-action" onclick="openPocoValueConfig()">⚙️ Exibição de valores</button><button class="btn-action primary" onclick="openPocoModal()">+ Nova Perfuração</button><button class="btn-action" onclick="openPerfuradorModal()">+ Novo Perfurador</button>':''}<button id="pw-pdf-btn" class="btn-action" onclick="openPocoPdfOptions()">📄 Gerar PDF</button></div>
      <div class="pw-stats"><div class="pw-stat"><b style="color:#d97706">${requested.length}</b><span>Solicitadas</span></div><div class="pw-stat"><b style="color:#059669">${executed.length}</b><span>Executadas</span></div><div class="pw-stat"><b style="color:#087f8c">${paid.length}</b><span>Pagamentos realizados</span></div><div class="pw-stat"><b style="color:#c2410c">${pending.length}</b><span>Aguardando pagamento${hasValues&&pendingValue?' · '+money(pendingValue):''}</span></div></div>
      <div id="pw-view">${state.tab==='pocos'?renderWellList(editable):renderDrillerList(editable)}</div>
      <div style="margin-top:12px;color:#475569;font-size:10px;text-align:right">Controle: ${esc(sec?.name||'Perfuração de Poços')}${hasValues?' · Valor total dos grupos com valores: '+money(total):' · Valores desativados para os grupos atuais'}</div>`;
    prepareVisiblePhotos();
    if(editable)saveWellSequence(secId).catch(e=>window.toast('Erro ao atualizar numeração: '+e.message,'error'));
  };

  function renderWellList(editable){
    const drillers=allDrillers(state.secId).filter(d=>!isPlaceholder(d));
    const wells=allWells(state.secId),rows=filteredWells(),pending=wells.filter(paymentPending).length,paid=wells.filter(p=>V(p,'status_pagamento')==='pago').length,withImages=wells.filter(p=>imageList(p).length).length,withoutImages=wells.length-withImages;
    return `<div class="pw-filters"><div class="pw-payment-shortcuts"><span>Visualizar por pagamento:</span><button type="button" class="pw-pay-filter ${state.status==='todos'?'active':''}" onclick="pocoFilter('status','todos')">Todos (${wells.length})</button><button type="button" class="pw-pay-filter pending ${state.status==='pendente'?'active':''}" onclick="pocoFilter('status','pendente')">⏳ Pagamento pendente (${pending})</button><button type="button" class="pw-pay-filter paid ${state.status==='pago'?'active':''}" onclick="pocoFilter('status','pago')">✓ Pagamento realizado (${paid})</button></div><label class="pw-filter-group"><span>Busca</span><input id="pw-search" value="${esc(state.busca)}" placeholder="🔎 Localidade, representante ou perfurador..." oninput="pocoSearch(this)"></label><label class="pw-filter-group"><span>Situação da perfuração</span><select onchange="pocoFilter('execucao',this.value)"><option value="todos" ${state.execucao==='todos'?'selected':''}>Todas as perfurações</option><option value="solicitada" ${state.execucao==='solicitada'?'selected':''}>Solicitadas (a executar)</option><option value="executada" ${state.execucao==='executada'?'selected':''}>Executadas</option></select></label><label class="pw-filter-group"><span>Situação do pagamento</span><select onchange="pocoFilter('status',this.value)"><option value="todos" ${state.status==='todos'?'selected':''}>Todos os pagamentos</option><option value="pendente" ${state.status==='pendente'?'selected':''}>Somente pagamentos pendentes</option><option value="pago" ${state.status==='pago'?'selected':''}>Somente pagamentos realizados</option></select></label><label class="pw-filter-group"><span>Imagens anexadas</span><select onchange="pocoFilter('imagens',this.value)"><option value="ambos" ${state.imagens==='ambos'?'selected':''}>Ambos (${wells.length})</option><option value="com" ${state.imagens==='com'?'selected':''}>Somente com imagens (${withImages})</option><option value="sem" ${state.imagens==='sem'?'selected':''}>Somente sem imagens (${withoutImages})</option></select></label><label class="pw-filter-group"><span>Empresa / perfurador</span><select onchange="pocoFilter('perfurador',this.value)"><option value="todos">Todos os perfuradores</option>${drillers.map(d=>`<option value="${esc(d.id)}" ${state.perfurador===d.id?'selected':''}>${esc(d.description)}</option>`).join('')}</select></label><label class="pw-filter-group"><span>Ordem de exibição · salva no Supabase</span><select onchange="pocoFilter('ordem',this.value)"><option value="prioridade" ${state.ordem==='prioridade'?'selected':''}>Pagos → executados → solicitados</option><option value="manual" ${state.ordem==='manual'?'selected':''}>Ordem personalizada / manual</option></select></label></div>
      <div id="pw-results-count" style="color:#64748b;font-size:11px;margin:0 0 8px 3px">Exibindo ${rows.length} de ${allWells(state.secId).length} perfuração(ões)</div>
      ${state.ordem==='prioridade'?'<div class="pw-order-hint">Ordem visual: pagos primeiro; depois executados e solicitados, com fotos antes dos sem fotos.</div>':editable?'<div class="pw-order-hint">Arraste pelo símbolo ⠿ para alterar a ordem personalizada dos poços.</div>':''}<div id="pw-list" class="pw-list">${rows.map(p=>wellCard(p,editable,editable&&state.ordem==='manual')).join('')||'<div class="empty">Nenhuma perfuração encontrada com estes filtros.</div>'}</div>`;
  }

  function wellCard(p,editable,reorderable=false){
    const st=V(p,'status_pagamento','pendente'),ds=drillingStatus(p),val=Number(V(p,'valor',0)||0),imgs=imageList(p),showValue=valuesEnabledForWell(p),custom=customFieldsForDisplay(p);
    return `<article class="pw-card ${ds}" data-well-id="${esc(p.id)}" ${reorderable?`ondragenter="pocoDragOver(event)" ondragover="pocoDragOver(event)" ondrop="pocoDrop(event,'${p.id}')"`: ''}><div class="pw-card-head">${reorderable?`<button type="button" class="pw-drag-handle" draggable="true" ondragstart="pocoDragStart(event,'${p.id}')" ondragend="pocoDragEnd()" title="Arraste para mudar a ordem. Use as setas do teclado para mover." aria-label="Mover ${esc(wellNumber(p))}" onkeydown="if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();pocoMove('${p.id}',event.key==='ArrowUp'?-1:1)}">⠿</button>`:''}<div style="font-size:22px">${ds==='executada'?'✅':'💧'}</div><div class="pw-card-main"><div class="pw-num">${esc(wellNumber(p))}</div><div class="pw-local">${esc(p.description||'Local não informado')}</div></div><div class="pw-badges"><span class="pw-badge ${ds}">${ds==='executada'?'EXECUTADA':'SOLICITADA'}</span>${st==='pago'||paymentPending(p)?`<span class="pw-badge ${st}">${st==='pago'?'PAGAMENTO REALIZADO':'PAGAMENTO PENDENTE'}</span>`:''}</div></div><div class="pw-card-body"><div class="pw-field"><small>${ds==='executada'?'Data da execução':'Data da solicitação'}</small><div>${dateBR(p.start_date)}</div></div><div class="pw-field"><small>Representante local</small><div>${esc(p.responsaveis||'Não informado')}${responsibleContacts(p).map(c=>`<div style="margin-top:4px;overflow-wrap:anywhere">${c.tipo==='telefone'?'📞':'✉'} ${esc(c.valor)}</div>`).join('')}</div></div><div class="pw-field"><small>Empresa / Perfurador</small><div>${esc(drillerName(p.item_id))}</div></div>${showValue?`<div class="pw-field"><small>Valor do serviço</small><div style="color:${val?'#a15c00':'#64748b'};font-weight:800">${val?money(val):'Não informado'}</div></div>`:''}${custom.length?`<div class="pw-custom-card">${custom.map(entry=>`<div class="pw-field"><small>${esc(entry.template.field_name)}</small><div>${esc(entry.value)}</div></div>`).join('')}</div>`:''}${p.observacao?`<div class="pw-field" style="grid-column:1/-1"><small>Observações</small><div>${esc(p.observacao)}</div></div>`:''}${st==='pago'?`<div class="pw-field"><small>Data do pagamento</small><div>${dateBR(V(p,'data_pagamento'))}</div></div>`:''}${imgs.length?`<div class="pw-field" style="grid-column:1/-1"><small>Registro fotográfico (${imgs.length})</small><div class="pw-photos">${imgs.map((url,i)=>`<img class="pw-photo" src="${esc(fastThumb(url))}" data-full="${esc(url)}" alt="Foto ${i+1} de ${esc(wellNumber(p))}" loading="lazy" decoding="async" fetchpriority="low" onerror="this.onerror=null;this.src=this.dataset.full" role="button" tabindex="0" onpointerenter="pocoWarmPhoto(this)" onfocus="pocoWarmPhoto(this)" onpointerdown="pocoWarmPhoto(this)" onclick="pocoOpenPhoto(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();pocoOpenPhoto(this)}" style="cursor:pointer">`).join('')}</div></div>`:''}</div>${editable?`<div class="pw-card-actions">${st==='pago'?`<button class="pw-mini" onclick="togglePocoPagamento('${p.id}','pendente')">↩ Pagamento pendente</button>`:paymentPending(p)?`<button class="pw-mini" style="border-color:#047857;color:#087344" onclick="togglePocoPagamento('${p.id}','pago')">✓ Confirmar pagamento</button>`:''}<button class="pw-mini" onclick="openPocoDuplicate('${p.id}')">📑 Criar cópias</button><button class="pw-mini" onclick="openPocoModal('${p.id}')">✏️ Editar</button><button class="pw-mini" style="color:#b91c1c" onclick="deletePoco('${p.id}')">🗑️ Excluir</button></div>`:''}</article>`;
  }

  function renderDrillerList(editable){
    const ds=allDrillers(state.secId).filter(d=>!isPlaceholder(d));
    return `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:12px"><div><div style="font-size:16px;font-weight:850">Empresas e pessoas responsáveis pelas perfurações</div><div style="font-size:11px;color:#64748b">Use este cadastro para agrupar serviços e identificar pagamentos pendentes.</div></div></div><div class="pw-company-grid">${ds.map(d=>drillerCard(d,editable)).join('')||'<div class="empty" style="grid-column:1/-1">Nenhum perfurador cadastrado. Os poços já lançados estão como “Não informado”.</div>'}</div>`;
  }

  function drillerCard(d,editable){
    const ws=allWells(state.secId).filter(p=>p.item_id===d.id),pd=ws.filter(p=>V(p,'status_pagamento')==='pago'),pn=ws.filter(paymentPending);
    const showValue=valuesEnabledForDriller(d.id);
    return `<div class="pw-company" data-driller-id="${esc(d.id)}"><div style="display:flex;gap:10px"><div style="font-size:28px">${V(d,'tipo_pessoa')==='empresa'?'🏢':'👷'}</div><div style="flex:1"><h3>${esc(d.description)}</h3><div class="pw-company-meta">${esc(V(d,'documento')||'Documento não informado')}<br>${esc(V(d,'telefone')||'Telefone não informado')}${V(d,'contato')?` · ${esc(V(d,'contato'))}`:''}<br><span style="color:${showValue?'#6ee7b7':'#fbbf24'}">${showValue?'Valores visíveis':'Valores ocultos'}</span></div></div></div><div class="pw-company-totals"><div><b>${ws.length}</b>Serviços</div><div><b style="color:#6ee7b7">${pd.length}</b>Pagos</div><div><b style="color:#fcd34d">${pn.length}</b>Pendentes</div></div>${showValue?`<div style="font-size:11px;color:#94a3b8">A receber: <b style="color:#fbbf24">${money(pn.reduce((a,p)=>a+Number(V(p,'valor',0)||0),0))}</b></div>`:''}${editable?`<div class="pw-card-actions" style="margin:12px -15px -15px"><button class="pw-mini" onclick="openPerfuradorModal('${d.id}')">✏️ Editar</button><button class="pw-mini" style="color:#fca5a5" onclick="deletePerfurador('${d.id}')">🗑️ Excluir</button></div>`:''}</div>`;
  }

  window.pocoSetTab=function(tab){state.tab=tab;saveUiState();window.renderPocos(state.secId);};
  // Busca do topo: garante que o lançamento clicado apareça. Se um filtro salvo o esconde, limpa os filtros.
  // Devolve true quando precisou limpar filtros, false quando não precisou e null se o registro não é daqui.
  window.pocoReveal=function(secId,id){
    const well=allWells(secId).find(x=>String(x.id)===String(id)),driller=!well&&allDrillers(secId).find(x=>String(x.id)===String(id));
    if(!well&&!driller)return null;
    state.secId=secId;let cleared=false;
    if(well){
      state.tab='pocos';
      if(!filteredWells().some(x=>String(x.id)===String(id))){Object.assign(state,{status:'todos',execucao:'todos',imagens:'ambos',perfurador:'todos',busca:''});cleared=true;}
    }else state.tab='perfuradores';
    saveUiState();return cleared;
  };
  function persistPocoDisplayOrder(value){
    const secId=state.secId,choice=++displayOrderChoice,sec=window.S.secs.find(s=>s.id===secId);
    if(!sec||!canEdit()){window.toast('A ordem ficou neste aparelho, mas seu usuário não tem permissão para alterar a preferência geral.','info',5000);return Promise.resolve(false);}
    const job=displayOrderSave.catch(()=>{}).then(()=>window.updateDoc(window.doc(window.db,'secretariats',secId),{pocos_ordem_exibicao:value,updated_at:window.serverTimestamp()}));displayOrderSave=job;
    return job.then(()=>{persistedDisplayOrders.set(secId,value);sec.pocos_ordem_exibicao=value;sec.extra_fields={...EF(sec),pocos_ordem_exibicao:value};if(choice===displayOrderChoice)window.toast('Ordem de exibição salva no Supabase para todos os dispositivos.');return true;}).catch(error=>{if(choice===displayOrderChoice&&state.secId===secId){state.ordem=persistedDisplayOrders.get(secId)||'prioridade';saveUiState();const view=document.getElementById('pw-view');if(view){view.innerHTML=renderWellList(canEdit());prepareVisiblePhotos();}window.toast('Não foi possível salvar a ordem no Supabase: '+(error.message||error),'error');}return false;});
  }
  window.pocoFilter=function(key,value){state[key]=value;saveUiState();const view=document.getElementById('pw-view');if(view){view.innerHTML=renderWellList(canEdit());prepareVisiblePhotos();}return key==='ordem'?persistPocoDisplayOrder(value):undefined;};
  window.pocoSearch=function(input){
    state.busca=input?.value||'';saveUiState();
    const rows=filteredWells(),list=document.getElementById('pw-list'),count=document.getElementById('pw-results-count');
    if(count)count.textContent=`Exibindo ${rows.length} de ${allWells(state.secId).length} perfuração(ões)`;
    if(list){list.innerHTML=rows.map(p=>wellCard(p,canEdit(),canEdit()&&state.ordem==='manual')).join('')||'<div class="empty">Nenhuma perfuração encontrada com estes filtros.</div>';prepareVisiblePhotos();}
  };

  window.openPocoFieldsConfig=function(){
    if(!canEdit())return;
    const id=state.secId,types='<option value="text">Texto</option><option value="number">Número</option><option value="date">Data</option><option value="textarea">Texto longo</option><option value="combobox">Lista (combobox)</option><option value="checkboxes">Múltipla escolha</option><option value="radio">Escolha única</option>';
    window.openModal('🗂️ Campos personalizados dos poços','Crie informações adicionais que aparecerão em todos os lançamentos de perfuração.',`<section id="pw-field-manager"><div class="pw-custom-title"><b>💧 Campos dos poços</b><small>Arraste pelo símbolo ⠿ para ordenar.</small></div><div id="ftpl-sub-list-${id}">${window.renderFieldTplList?.(id,'subitem')||''}</div><div class="form-grid" style="margin-top:12px"><div class="form-group full"><label>Nome do novo campo</label><input id="ftpl-sub-name-${id}" placeholder="Ex.: Profundidade do poço"></div><div class="form-group"><label>Tipo do campo</label><select id="ftpl-sub-type-${id}" onchange="toggleFieldTemplateOptions('${id}','subitem',this.value)">${types}</select></div><div class="form-group" style="justify-content:end"><button class="btn-save" type="button" onclick="saveFieldTpl('${id}','subitem','ftpl-sub-name-${id}','ftpl-sub-type-${id}')">+ Criar campo</button></div><div class="form-group full"><textarea id="ftpl-opts-${id}-subitem" placeholder="Uma opção por linha…" rows="4" style="display:none"></textarea></div></div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Fechar</button></div></section>`);
    window.reopenFieldTemplateHost=actId=>{if(actId!==id||!document.getElementById('pw-field-manager'))return false;window.openPocoFieldsConfig();return true;};
  };

  window.openPocoDuplicate=function(id){
    const source=allWells(state.secId).find(p=>p.id===id);if(!source||!canEdit())return;
    window.openModal('📑 Criar cópias de '+wellNumber(source),esc(source.description||'Local não informado'),`<div class="form-group full"><label>Quantidade de novas cópias</label><input id="pw-copy-count" type="number" min="1" max="500" step="1" value="1" inputmode="numeric"><small>O lançamento original será mantido. Cada cópia receberá automaticamente um novo número de poço.</small></div><div class="pw-copy-shortcuts">${[1,2,3,5,10].map(n=>`<button type="button" onclick="document.getElementById('pw-copy-count').value=${n}">+${n}</button>`).join('')}</div><div style="font-size:11px;color:#64748b">Serão copiados localidade, datas, responsável, perfurador, pagamento, observações, imagens e todos os campos personalizados.</div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Cancelar</button><button id="pw-copy-save" class="btn-save" onclick="duplicatePoco('${id}')">📑 Criar cópias</button></div>`);
  };

  window.duplicatePoco=async function(id){
    const source=allWells(state.secId).find(p=>p.id===id),input=document.getElementById('pw-copy-count'),quantity=Number(input?.value);
    if(!source||!canEdit())return;
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>500){window.toast('Informe uma quantidade inteira entre 1 e 500.','error');input?.focus();return;}
    if(quantity>100&&!confirm(`Criar ${quantity} novas cópias deste lançamento?`))return;
    const button=document.getElementById('pw-copy-save');if(button){button.disabled=true;button.textContent='⏳ Criando 0/'+quantity;}
    const created=[],start=orderedWells(state.secId).length,baseExtra=cloneJson(EF(source));
    try{
      const payloads=Array.from({length:quantity},(_,index)=>({
        atividade_id:state.secId,item_id:source.item_id,parent_id:source.parent_id||source.item_id,parent_type:source.parent_type||'item',description:source.description||'',observacao:source.observacao||'',responsaveis:source.responsaveis||'',secretaria_id:source.secretaria_id||null,start_date:source.start_date||null,deadline_date:source.deadline_date||null,concluded:Number(source.concluded||0),conclusion_date:source.conclusion_date||null,status:source.status||'pendente',auto_concluded:source.auto_concluded??null,cover_url:source.cover_url||null,resp_url:source.resp_url||null,order_num:allWells(state.secId).length+index,created_at:window.serverTimestamp(),updated_at:window.serverTimestamp(),extra_fields:{...cloneJson(baseExtra),registro_tipo:'poco',numero:`POÇO ${start+index+1}`,poco_order:start+index,status_perfuracao:drillingStatus(source),status_pagamento:V(source,'status_pagamento','pendente'),valor:Number(V(source,'valor',0)||0),data_pagamento:V(source,'data_pagamento',null)||null,imagens:cloneJson(imageList(source)),contatos_responsavel:cloneJson(responsibleContacts(source))}
      }));
      for(let offset=0;offset<payloads.length;offset+=10){
        const results=await Promise.allSettled(payloads.slice(offset,offset+10).map(payload=>window.addDoc(window.collection(window.db,'subitems'),payload)));
        results.forEach(result=>{if(result.status==='fulfilled')created.push(result.value);});
        const failure=results.find(result=>result.status==='rejected');if(failure)throw failure.reason;
        if(button)button.textContent=`⏳ Criando ${Math.min(offset+10,quantity)}/${quantity}`;
      }
      await window.loadData();await saveWellSequence(state.secId);window.closeModal();window.toast(`${quantity} ${quantity===1?'cópia criada':'cópias criadas'} com sucesso!`,'success',6000);window.renderPocos(state.secId);
    }catch(error){
      const removePartial=window.permanentDeleteDoc||window.deleteDoc;
      const rollback=await Promise.allSettled(created.map(ref=>removePartial(window.doc(window.db,'subitems',ref.id))));await window.loadData?.();window.renderPocos(state.secId);
      const rollbackFailed=rollback.some(result=>result.status==='rejected');window.toast(rollbackFailed?'A cópia falhou e nem todos os registros parciais puderam ser desfeitos. Verifique a lista.':'Não foi possível criar todas as cópias. Nenhuma cópia parcial foi mantida.','error',9000);console.error('Erro ao copiar perfuração',error);
      if(button){button.disabled=false;button.textContent='📑 Criar cópias';}
    }
  };

  window.openPocoModal=function(id){
    const p=id?allWells(state.secId).find(x=>x.id===id):null;
    const ds=allDrillers(state.secId);
    const next=allWells(state.secId).length+1;
    const contacts=responsibleContacts(p),firstPhone=contacts.findIndex(c=>c.tipo==='telefone');
    window.__pocoFotosAtuais=imageList(p);
    window.__pocoNovasFotos=[];
    window.openModal(id?'✏️ Editar perfuração':'💧 Nova perfuração','Informe os dados do poço, pagamento e registro fotográfico.',`<div class="form-grid"><div class="form-group full">${window.attendanceFields?.(p,'pw-at')||''}</div><div class="form-group"><label>Identificação automática do poço</label><input id="pw-numero" value="${esc(p?wellNumber(p):`POÇO ${next}`)}" readonly><small>A numeração acompanha a ordem dos lançamentos.</small></div><div class="form-group"><label>Data da execução *</label><input type="date" id="pw-data" value="${esc(p?.start_date||isoToday())}"></div><div class="form-group full"><label>Localidade *</label><input id="pw-local" value="${esc(p?.description||'')}" placeholder="Ex.: SÍTIO SANTANA"></div><div class="form-group full"><label>Responsável / representante do local</label><input id="pw-representante" value="${esc(p?.responsaveis||'')}"></div><div class="form-group full"><div id="pw-contact-list">${contactRow('telefone',firstPhone>=0?contacts[firstPhone].valor:'',true)}${contacts.filter((_,i)=>i!==firstPhone).map(c=>contactRow(c.tipo,c.valor)).join('')}</div><div class="pw-contact-types" id="pw-contact-types" hidden><button type="button" class="pw-mini" onclick="pocoAddResponsibleContact('telefone')">📞 Telefone</button><button type="button" class="pw-mini" onclick="pocoAddResponsibleContact('email')">✉ Email</button></div></div><div class="form-group full"><label>Empresa ou pessoa que realizou a perfuração</label><select id="pw-perfurador" onchange="pocoAtualizarValorVisibilidade()">${ds.map(d=>`<option value="${esc(d.id)}" ${p?.item_id===d.id?'selected':''}>${isPlaceholder(d)?'— Não informado —':esc(d.description)}</option>`).join('')}</select><small id="pw-value-hint" style="color:#64748b"></small></div><div class="form-group" id="pw-valor-wrap"><label>Valor do serviço (R$)</label><input type="number" min="0" step="0.01" id="pw-valor" value="${esc(V(p,'valor',''))}" placeholder="0,00"></div><div class="form-group"><label>Status do pagamento</label><select id="pw-status" onchange="document.getElementById('pw-data-pgto-wrap').style.display=this.value==='pago'?'flex':'none'"><option value="pendente" ${V(p,'status_pagamento','pendente')==='pendente'?'selected':''}>Pendente</option><option value="pago" ${V(p,'status_pagamento')==='pago'?'selected':''}>Pago</option></select></div><div class="form-group" id="pw-data-pgto-wrap" style="display:${V(p,'status_pagamento')==='pago'?'flex':'none'}"><label>Data do pagamento</label><input type="date" id="pw-data-pgto" value="${esc(V(p,'data_pagamento',''))}"></div><div class="form-group full"><label>Observações</label><textarea id="pw-obs" placeholder="Detalhes da perfuração, acesso, profundidade ou outras informações...">${esc(p?.observacao||'')}</textarea></div>${customFieldsForm(p)}<div class="form-group full"><label>Imagens do lançamento</label><input type="file" id="pw-fotos" accept="image/*" multiple onchange="pocoSelecionarImagens(this)" style="background:#ffffff;border:1px solid #1e3a5f;border-radius:8px;color:var(--text);padding:10px;width:100%"><small style="color:#64748b">Você pode selecionar uma ou várias imagens. Elas também aparecerão no PDF.</small><div id="pw-foto-preview" class="pw-photos"></div></div></div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Cancelar</button><button class="btn-save" onclick="savePoco('${id||''}')">💾 Salvar perfuração</button></div>`);
    const galleryInput=document.getElementById('pw-fotos');
    if(galleryInput){galleryInput.style.display='none';galleryInput.insertAdjacentHTML('beforebegin','<div class="field-photo-actions"><label class="field-camera-button">📸 Tirar foto<input type="file" id="pw-camera" accept="image/*" capture="environment" onchange="pocoSelecionarImagens(this)"></label><label class="field-gallery-button">🖼️ Escolher da galeria</label></div>');galleryInput.previousElementSibling?.querySelector('.field-gallery-button')?.addEventListener('click',()=>galleryInput.click());}
    const dataField=document.getElementById('pw-data')?.closest('.form-group');
    if(dataField){
      dataField.querySelector('label').textContent='Data da solicitação / execução *';
      dataField.insertAdjacentHTML('beforebegin',`<div class="form-group"><label>Status da perfuração *</label><select id="pw-status-perfuracao"><option value="solicitada" ${drillingStatus(p)==='solicitada'?'selected':''}>Solicitada (pendente)</option><option value="executada" ${drillingStatus(p)==='executada'?'selected':''}>Executada</option></select></div>`);
    }
    setTimeout(()=>{window.renderPocoImagePreview();window.pocoAtualizarValorVisibilidade();},0);
  };

  window.pocoAtualizarValorVisibilidade=function(){
    const select=document.getElementById('pw-perfurador'),wrap=document.getElementById('pw-valor-wrap'),hint=document.getElementById('pw-value-hint');
    if(!select||!wrap)return;
    const enabled=valuesEnabledForDriller(select.value);
    wrap.style.display=enabled?'flex':'none';
    if(hint)hint.textContent=enabled?'Este grupo utiliza valores financeiros.':'Este grupo está configurado sem valores financeiros.';
  };

  window.pocoSelecionarImagens=function(input){
    const files=Array.from(input?.files||[]).filter(f=>String(f.type||'').startsWith('image/'));
    if(!files.length){window.toast('Selecione arquivos de imagem válidos','error');return;}
    const atual=(window.__pocoFotosAtuais||[]).length+(window.__pocoNovasFotos||[]).length;
    const livres=Math.max(0,12-atual);
    if(files.length>livres)window.toast('Limite de 12 imagens por lançamento; somente as primeiras foram adicionadas.','info',6000);
    window.__pocoNovasFotos=(window.__pocoNovasFotos||[]).concat(files.slice(0,livres));
    input.value='';
    window.renderPocoImagePreview();
  };
  window.removePocoImage=function(tipo,index){
    const key=tipo==='atual'?'__pocoFotosAtuais':'__pocoNovasFotos';
    const arr=window[key]||[];
    const removed=arr.splice(index,1)[0];
    if(removed?.__previewUrl)URL.revokeObjectURL(removed.__previewUrl);
    window[key]=arr;window.renderPocoImagePreview();
  };
  window.renderPocoImagePreview=function(){
    const el=document.getElementById('pw-foto-preview');if(!el)return;
    const atuais=window.__pocoFotosAtuais||[],novas=window.__pocoNovasFotos||[];
    const a=atuais.map((url,i)=>`<div class="pw-photo-edit"><img class="pw-photo" src="${esc(fastThumb(url))}" data-full="${esc(url)}" alt="Imagem já salva" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=this.dataset.full"><button type="button" class="pw-photo-remove" onclick="removePocoImage('atual',${i})" title="Remover">×</button><div class="pw-photo-name">Imagem salva</div></div>`).join('');
    const n=novas.map((file,i)=>{file.__previewUrl=file.__previewUrl||URL.createObjectURL(file);return `<div class="pw-photo-edit"><img class="pw-photo" src="${esc(file.__previewUrl)}" alt="Nova imagem"><button type="button" class="pw-photo-remove" onclick="removePocoImage('nova',${i})" title="Remover">×</button><div class="pw-photo-name">${esc(file.name)}</div></div>`;}).join('');
    el.innerHTML=a+n||'<div style="grid-column:1/-1;color:#64748b;font-size:11px">Nenhuma imagem adicionada.</div>';
  };

  window.savePoco=async function(id){
    const existing=id?allWells(state.secId).find(x=>x.id===id):null;
    const numero=existing?wellNumber(existing):`POÇO ${allWells(state.secId).length+1}`,local=upperField('pw-local'),data=document.getElementById('pw-data').value;
    if(!numero||!data){window.toast('Identificação e data são obrigatórias','error');return;}
    const status=document.getElementById('pw-status').value;
    const statusPerfuracao=document.getElementById('pw-status-perfuracao')?.value||'executada';
    const perfuradorId=document.getElementById('pw-perfurador').value;
    const contatosResponsavel=window.pocoCollectResponsibleContacts();if(contatosResponsavel===null)return;
    try{
      const imagens=[...(window.__pocoFotosAtuais||[])];
      const novas=window.__pocoNovasFotos||[];
      if(novas.length){
        if(!window.readFileAsDataUrl||!window.imgbbUp)throw new Error('Serviço de imagens não está disponível. Recarregue a página e tente novamente.');
        window.toast(`Enviando ${novas.length} imagem(ns)…`,'info',10000);
        for(const file of novas){
          const raw=await window.readFileAsDataUrl(file);
          const compact=window.mkThumb?await window.mkThumb(raw,1280,1280,.70):raw;
          imagens.push(await window.imgbbUp(compact));
        }
      }
      const showValue=valuesEnabledForDriller(perfuradorId);
      const payload={...(window.readAttendance?.('pw-at')||{}),atividade_id:state.secId,item_id:perfuradorId,parent_id:perfuradorId,parent_type:'item',description:local,responsaveis:upperField('pw-representante'),contatos_responsavel:contatosResponsavel,start_date:data,observacao:upperField('pw-obs'),status:statusPerfuracao==='executada'?'concluido':'pendente',concluded:statusPerfuracao==='executada'?1:0,updated_at:window.serverTimestamp(),registro_tipo:'poco',numero,status_perfuracao:statusPerfuracao,status_pagamento:status,valor:showValue?Number(document.getElementById('pw-valor').value||0):Number(V(existing,'valor',0)||0),data_pagamento:status==='pago'?(document.getElementById('pw-data-pgto').value||isoToday()):null,imagens,extra_fields:collectWellCustomFields(existing)};
      if(id)await window.updateDoc(window.doc(window.db,'subitems',id),payload);else{payload.poco_order=orderedWells(state.secId).reduce((max,p)=>Math.max(max,Number(V(p,'poco_order',-1))),-1)+1;payload.order_num=allWells(state.secId).length;payload.created_at=window.serverTimestamp();await window.addDoc(window.collection(window.db,'subitems'),payload);}
      await window.loadData();await saveWellSequence(state.secId);window.closeModal();window.__pocoFotosAtuais=[];window.__pocoNovasFotos=[];window.toast(id?'Perfuração atualizada!':'Perfuração cadastrada!');window.renderPocos(state.secId);
    }catch(e){console.error(e);window.toast('Erro ao salvar perfuração: '+(e.message||e),'error',8000);}
  };

  window.togglePocoPagamento=async function(id,status){
    try{await window.updateDoc(window.doc(window.db,'subitems',id),{status_pagamento:status,data_pagamento:status==='pago'?isoToday():null,updated_at:window.serverTimestamp()});await window.loadData();window.toast(status==='pago'?'Pagamento confirmado!':'Pagamento voltou para pendente.');window.renderPocos(state.secId);}catch(e){window.toast('Erro ao atualizar pagamento: '+(e.message||e),'error');}
  };

  window.deletePoco=async function(id){if(!confirm('Enviar este lançamento de perfuração para a lixeira?'))return;try{await window.deleteDoc(window.doc(window.db,'subitems',id));await window.loadData();await saveWellSequence(state.secId);window.toast('Lançamento enviado para a lixeira!');window.renderPocos(state.secId);}catch(e){window.toast('Erro ao excluir: '+(e.message||e),'error');}};

  window.openPerfuradorModal=function(id){
    const d=id?allDrillers(state.secId).find(x=>x.id===id):null;
    window.openModal(id?'✏️ Editar perfurador':'🏢 Novo perfurador','Cadastre empresa ou pessoa responsável pela execução.',`<div class="form-grid"><div class="form-group"><label>Tipo</label><select id="pd-tipo"><option value="empresa" ${V(d,'tipo_pessoa','empresa')==='empresa'?'selected':''}>Empresa</option><option value="pessoa" ${V(d,'tipo_pessoa')==='pessoa'?'selected':''}>Pessoa física</option></select></div><div class="form-group"><label>Nome / Razão social *</label><input id="pd-nome" value="${esc(d?.description||'')}"></div><div class="form-group"><label>CPF / CNPJ</label><input id="pd-doc" value="${esc(V(d,'documento',''))}"></div><div class="form-group"><label>Telefone</label><input id="pd-tel" value="${esc(V(d,'telefone',''))}"></div><div class="form-group full"><label>Pessoa de contato</label><input id="pd-contato" value="${esc(V(d,'contato',''))}"></div><label class="pw-option-card form-group full"><input type="checkbox" id="pd-exibir-valores" ${d?valuesEnabledForDriller(d.id)?'checked':'':'checked'}><span><b>Informar e mostrar valores dos serviços</b><small>Desmarque para retirar o campo de valor dos lançamentos deste grupo e ocultar seus valores nos relatórios.</small></span></label><div class="form-group full"><label>Observações</label><textarea id="pd-obs">${esc(d?.observacao||'')}</textarea></div></div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Cancelar</button><button class="btn-save" onclick="savePerfurador('${id||''}')">💾 Salvar perfurador</button></div>`);
  };

  window.savePerfurador=async function(id){
    const name=upperField('pd-nome');if(!name){window.toast('Nome é obrigatório','error');return;}
    const payload={atividade_id:state.secId,description:name,observacao:upperField('pd-obs'),concluded:0,updated_at:window.serverTimestamp(),registro_tipo:'perfurador',tipo_pessoa:document.getElementById('pd-tipo').value,documento:upperField('pd-doc'),telefone:upperField('pd-tel'),contato:upperField('pd-contato'),exibir_valores:document.getElementById('pd-exibir-valores').checked?1:0};
    try{if(id)await window.updateDoc(window.doc(window.db,'items',id),payload);else{payload.order_num=allDrillers(state.secId).length;payload.created_at=window.serverTimestamp();await window.addDoc(window.collection(window.db,'items'),payload);}await window.loadData();window.closeModal();state.tab='perfuradores';window.toast(id?'Perfurador atualizado!':'Perfurador cadastrado!');window.renderPocos(state.secId);}catch(e){window.toast('Erro ao salvar perfurador: '+(e.message||e),'error');}
  };

  window.deletePerfurador=async function(id){
    const linked=allWells(state.secId).filter(p=>p.item_id===id);if(linked.length){window.toast(`Este perfurador possui ${linked.length} serviço(s). Reatribua os poços antes de excluir.`,'error',6000);return;}if(!confirm('Excluir este cadastro de perfurador?'))return;try{await window.deleteDoc(window.doc(window.db,'items',id));await window.loadData();window.toast('Perfurador excluído!');window.renderPocos(state.secId);}catch(e){window.toast('Erro ao excluir: '+(e.message||e),'error');}
  };

  window.openPocoValueConfig=function(){
    const ds=allDrillers(state.secId);
    const rows=ds.map(d=>`<label class="pw-value-row"><input type="checkbox" data-pw-value-id="${esc(d.id)}" ${valuesEnabledForDriller(d.id)?'checked':''}><div><b>${isPlaceholder(d)?'Sem grupo / não informado':esc(d.description)}</b><small>${valuesEnabledForDriller(d.id)?'O valor aparece nos lançamentos e relatórios.':'Lançamentos e relatórios sem valores.'}</small></div></label>`).join('');
    window.openModal('⚙️ Exibição de valores por grupo','Escolha quais empresas ou perfuradores trabalham com valor do serviço.',`<div class="pw-config-tools"><button class="pw-mini" onclick="document.querySelectorAll('[data-pw-value-id]').forEach(x=>x.checked=true)">✓ Marcar todos</button><button class="pw-mini" onclick="document.querySelectorAll('[data-pw-value-id]').forEach(x=>x.checked=false)">Desmarcar todos</button></div><div class="pw-value-config">${rows||'<div class="empty">Cadastre um perfurador primeiro.</div>'}</div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Cancelar</button><button class="btn-save" onclick="savePocoValueConfig()">💾 Salvar configuração</button></div>`);
  };

  window.savePocoValueConfig=async function(){
    const boxes=[...document.querySelectorAll('[data-pw-value-id]')];
    if(!boxes.length){window.closeModal();return;}
    try{
      await Promise.all(boxes.map(box=>window.updateDoc(window.doc(window.db,'items',box.dataset.pwValueId),{exibir_valores:box.checked?1:0,updated_at:window.serverTimestamp()})));
      boxes.forEach(box=>{const d=drillerById(box.dataset.pwValueId);if(d)d.exibir_valores=box.checked?1:0;});
      window.closeModal();window.toast('Exibição de valores atualizada por grupo!');window.renderPocos(state.secId);
    }catch(e){console.error(e);window.toast('Erro ao salvar configuração de valores: '+(e.message||e),'error',8000);}
  };

  window.openPocoPdfOptions=function(){
    if(pdfBusy){window.toast('O relatório já está sendo gerado. Aguarde a conclusão.','info',5000);return;}
    const wells=displayOrderedWells(orderedWells(state.secId));if(!wells.length){window.toast('Não há perfurações cadastradas para gerar o relatório.','error');return;}
    const initial=['pendente','pago'].includes(state.status)?state.status:'todos';
    const rows=wells.map(p=>{const payment=V(p,'status_pagamento')==='pago'?'pago':paymentPending(p)?'pendente':'solicitada',visible=initial==='todos'||initial===payment;return `<label class="pw-pdf-well" data-pw-pdf-row data-pw-pdf-status="${payment}" ${visible?'':'hidden'}><input type="checkbox" data-pw-pdf-well value="${esc(p.id)}" ${visible?'checked':''} onchange="pocoPdfUpdateCount()"><span><b>${esc(wellNumber(p))} · ${esc(p.description||'Local não informado')}</b><small>${dateBR(p.start_date)} · ${esc(drillerName(p.item_id))}</small></span><span class="pw-pdf-pay ${payment}">${payment==='pago'?'PAGO':payment==='pendente'?'PAGAMENTO PENDENTE':'SOLICITADA'}</span></label>`;}).join('');
    window.openModal('📄 Gerar relatório de perfurações','Filtre pelo pagamento e marque exatamente quais perfurações devem aparecer.',`<label class="pw-option-card"><input type="checkbox" id="pw-pdf-photos" checked><span><b>Incluir relatório fotográfico</b><small>Somente as fotos das perfurações selecionadas serão incluídas.</small></span></label><div class="pw-pdf-filter"><label>Status de pagamento<select id="pw-pdf-status" onchange="pocoPdfSetStatus(this.value)"><option value="todos" ${initial==='todos'?'selected':''}>Todos os lançamentos</option><option value="pendente" ${initial==='pendente'?'selected':''}>Somente pagamentos pendentes</option><option value="pago" ${initial==='pago'?'selected':''}>Somente pagamentos realizados</option><option value="solicitada">Solicitações sem pagamento aplicável</option></select></label><div class="pw-pdf-tools"><button type="button" class="pw-mini" onclick="pocoPdfToggleVisible(true)">✓ Selecionar exibidas</button><button type="button" class="pw-mini" onclick="pocoPdfToggleVisible(false)">Limpar seleção</button></div></div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:7px"><b style="color:#344861;font-size:12px">Escolha as perfurações</b><span id="pw-pdf-count" class="pw-pdf-count">0 selecionadas</span></div><div class="pw-pdf-wells">${rows}</div><div style="margin-top:9px;color:#64748b;font-size:11px">A seleção e o PDF seguem exatamente a ordem de exibição escolhida na tela principal.</div><div class="modal-actions"><button class="btn-cancel" onclick="closeModal()">Cancelar</button><button class="btn-save" onclick="confirmarPdfPocos()">📄 Gerar PDF selecionado</button></div>`);
    window.pocoPdfUpdateCount();
  };

  window.pocoPdfUpdateCount=function(){
    const selected=document.querySelectorAll('[data-pw-pdf-well]:checked').length,total=document.querySelectorAll('[data-pw-pdf-well]').length,count=document.getElementById('pw-pdf-count');if(count)count.textContent=`${selected} de ${total} selecionada${selected===1?'':'s'}`;
  };

  window.pocoPdfToggleVisible=function(checked){
    document.querySelectorAll('[data-pw-pdf-row]').forEach(row=>{if(!row.hidden){const box=row.querySelector('[data-pw-pdf-well]');if(box)box.checked=checked;}});window.pocoPdfUpdateCount();
  };

  window.pocoPdfSetStatus=function(status){
    document.querySelectorAll('[data-pw-pdf-row]').forEach(row=>{const visible=status==='todos'||row.dataset.pwPdfStatus===status;row.hidden=!visible;const box=row.querySelector('[data-pw-pdf-well]');if(box)box.checked=visible;});window.pocoPdfUpdateCount();
  };

  window.confirmarPdfPocos=function(){
    const incluir=document.getElementById('pw-pdf-photos')?.checked!==false,wellIds=[...document.querySelectorAll('[data-pw-pdf-well]:checked')].map(box=>box.value);
    if(!wellIds.length){window.toast('Selecione pelo menos uma perfuração para o PDF.','error');return;}
    window.closeModal();window.gerarPdfPocos(null,{incluirFotos:incluir,wellIds});
  };

  // Pepe (site e relatórios pedidos por frase): campos de situação com os MESMOS nomes dos filtros desta tela,
  // e o valor de cada poço do jeito que a tela filtra (pagamento pendente = executada e não paga).
  window.pocosFiltroInfo=function(secId){
    return {wells:orderedWells(secId||state.secId),numero:wellNumber,
      campos:[{key:'status_perfuracao',rotulo:'Situação da perfuração',valores:['executada','solicitada'],nomes:{executada:'Executadas',solicitada:'Solicitadas (a executar)'},temas:['perfuracao','execucao','execut','perfur']},
        {key:'status_pagamento',rotulo:'Situação do pagamento',valores:['pago','pendente'],nomes:{pago:'Pagamento realizado',pendente:'Pagamento pendente'},temas:['pagamento','quitacao']}],
      valor:(p,key)=>key==='status_perfuracao'?drillingStatus(p):key==='status_pagamento'?(V(p,'status_pagamento')==='pago'?'pago':paymentPending(p)?'pendente':''):V(p,key)};
  };

  window.gerarPdfPocos=async function(secId,options={}){
    // Pedido pelo Pepe (quieto): o chat mostra o andamento, então nada de avisos flutuando por cima da conversa.
    const aviso=(...a)=>{if(!options.quieto)window.toast(...a);};
    if(secId)state.secId=secId;
    if(!window.jspdf?.jsPDF){aviso('jsPDF não carregado','error');return;}
    const selectedIds=Array.isArray(options.wellIds)?options.wellIds.map(String):null,byId=selectedIds?new Map(orderedWells(state.secId).map(p=>[String(p.id),p])):null,wells=selectedIds?selectedIds.map(id=>byId.get(id)).filter(Boolean):filteredWells();if(!wells.length){aviso(selectedIds?'Nenhuma perfuração selecionada foi encontrada.':'Não há perfurações nos filtros atuais','error');return;}
    if(pdfBusy){aviso('O relatório já está sendo gerado. Aguarde a conclusão.','info',5000);return;}
    pdfBusy=true;
    const pdfButton=document.getElementById('pw-pdf-btn');if(pdfButton){pdfButton.disabled=true;pdfButton.textContent='⏳ Gerando PDF...';}
    aviso('Gerando relatório institucional…','info',12000);
    try{
    const {jsPDF}=window.jspdf,doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true}),W=297,H=210,mx=12,HDR=30,FTR=15,top=36,bottom=H-FTR-4;(window.safePdf||(d=>d))(doc);
    const incluirFotos=options.incluirFotos!==false;
    const logo=await withTimeout(window.loadB64('img/logo_sertania.png','png',140),10000,'Tempo esgotado ao carregar o brasão').catch(()=>null);
    const sf=(n,b,c)=>{doc.setFont('helvetica',b?'bold':'normal');doc.setFontSize(n);doc.setTextColor(...(c||[30,41,59]));};
    const header=()=>{doc.setFillColor(245,252,245);doc.rect(0,0,W,HDR,'F');doc.setFillColor(20,82,20);doc.rect(0,0,6,HDR,'F');doc.setFillColor(110,192,46);doc.rect(0,HDR-3,W,3,'F');if(logo){let h=22,w=h*(logo.w/logo.h);if(w>30){w=30;h=w/(logo.w/logo.h);}doc.addImage(logo.d,'PNG',W-mx-w,3+(23-h)/2,w,h,'pw_logo_h','FAST');}sf(14,true,[20,82,20]);doc.text('RELATÓRIO DE PERFURAÇÃO DE POÇOS',mx+8,13);sf(7.5,false,[30,123,30]);doc.text('Prefeitura Municipal de Sertânia — PE  •  Controle de Atendimentos  •  '+new Date().toLocaleDateString('pt-BR'),mx+8,22);};
    const footer=()=>{doc.setFillColor(20,82,20);doc.rect(0,H-FTR,W,FTR,'F');doc.setFillColor(110,192,46);doc.rect(0,H-FTR,W,2,'F');if(logo){let h=10,w=h*(logo.w/logo.h);doc.addImage(logo.d,'PNG',mx,H-FTR+3,w,h,'pw_logo_f','FAST');}sf(7,true,[210,250,210]);doc.text('PREFEITURA MUNICIPAL DE SERTÂNIA — PE',mx+17,H-FTR+8);sf(6.5,false,[190,240,190]);doc.text('Sertânia — PE  |  (87) 3841-1156  |  www.sertania.pe.gov.br',W/2,H-FTR+12,{align:'center'});};
    header();footer();
    // Filtro aplicado (pedido ao Pepe): no topo, com os nomes dos filtros desta tela.
    if(options.filtroLabel){const L=doc.splitTextToSize(String(options.filtroLabel),W-mx*2-24).slice(0,2);doc.setFillColor(232,247,238);doc.setDrawColor(167,220,188);doc.roundedRect(mx,33,W-mx*2,7.5,1.2,1.2,'FD');doc.setFillColor(21,132,91);doc.rect(mx,33,0.9,7.5,'F');sf(7.6,true,[15,50,40]);doc.text('Filtro:',mx+2.6,37.6);sf(7.6,false,[15,50,40]);doc.text(L[0],mx+14,37.6);}
    const paid=wells.filter(p=>V(p,'status_pagamento')==='pago'),pending=wells.filter(paymentPending),valuedWells=wells.filter(valuesEnabledForWell),showValues=valuedWells.length>0,total=valuedWells.reduce((a,p)=>a+Number(V(p,'valor',0)||0),0),pendVal=pending.filter(valuesEnabledForWell).reduce((a,p)=>a+Number(V(p,'valor',0)||0),0);
    const requested=wells.filter(p=>drillingStatus(p)==='solicitada'),executed=wells.filter(p=>drillingStatus(p)==='executada');
    const cards=[['SOLICITADAS',String(requested.length),[217,119,6]],['EXECUTADAS',String(executed.length),[16,185,129]],['PAGAMENTOS PENDENTES',String(pending.length),[194,65,12]]];
    if(showValues)cards.push(['VALOR PENDENTE',money(pendVal),[220,120,20]]);
    const ct=top+(options.filtroLabel?9:0);const cw=(W-mx*2-3*(cards.length-1))/cards.length;cards.forEach((c,i)=>{const x=mx+i*(cw+3);doc.setFillColor(248,250,252);doc.setDrawColor(210,225,215);doc.roundedRect(x,ct,cw,8,1.2,1.2,'FD');doc.setFillColor(...c[2]);doc.rect(x,ct,0.9,8,'F');sf(9.5,true,c[2]);doc.text(c[1],x+2.6,ct+5.4);sf(5.8,false,[100,116,139]);doc.text(c[0],x+cw-2,ct+5.2,{align:'right'});});
    const meaningfulDriller=p=>{const name=drillerName(p.item_id);return name&&normalizedLabel(name)!=='NAO INFORMADO';};
    const showDriller=wells.some(meaningfulDriller),showPaymentDate=wells.some(p=>Boolean(V(p,'data_pagamento')));
    const columns=[
      {key:'number',label:'Poço',weight:.72,value:wellNumber},
      {key:'locality',label:'Localidade',weight:1.75,value:p=>p.description||'—'},
      {key:'representative',label:'Representante',weight:1.55,value:p=>p.responsaveis||'—'},
      {key:'date',label:'Data',weight:.9,value:p=>dateBR(p.start_date)},
      {key:'drilling',label:'Perfuração',weight:1.05,value:p=>drillingStatus(p)==='executada'?'EXECUTADA':'SOLICITADA'},
      {key:'wellStatus',label:'Status do poço',weight:1.08,value:p=>wellOutcome(p)||'—'},
      showDriller&&{key:'driller',label:'Empresa / Perfurador',weight:1.7,value:p=>drillerName(p.item_id)},
      showValues&&{key:'value',label:'Valor',weight:1.05,align:'right',value:p=>valuesEnabledForWell(p)?money(V(p,'valor',0)):'—'},
      {key:'payment',label:'Pagamento',weight:1.1,align:'center',value:p=>V(p,'status_pagamento')==='pago'?'PAGO':paymentPending(p)?'PENDENTE':'—'},
      showPaymentDate&&{key:'paymentDate',label:'Data pgto.',weight:.95,value:p=>dateBR(V(p,'data_pagamento'))},
      {key:'observation',label:'Observações',weight:2.8,value:pdfObservation}
    ].filter(Boolean);
    const tableHead=columns.map(column=>column.label),body=wells.map(p=>columns.map(column=>column.value(p)));
    const statusColumn=columns.findIndex(column=>column.key==='payment'),totalWeight=columns.reduce((sum,column)=>sum+column.weight,0);
    const columnStyles=Object.fromEntries(columns.map((column,index)=>[index,{cellWidth:253*column.weight/totalWeight,...(column.align?{halign:column.align}:{})}]));
    doc.autoTable({startY:ct+11,tableWidth:253,head:[tableHead],body,margin:{left:mx,right:mx,top,bottom:H-(bottom-1)},styles:{fontSize:7,cellPadding:1.8,overflow:'linebreak',textColor:[30,41,59],lineColor:[203,213,225],lineWidth:.1},headStyles:{fillColor:[13,34,64],textColor:[255,255,255],fontStyle:'bold',fontSize:7},alternateRowStyles:{fillColor:[248,252,248]},columnStyles,didParseCell:d=>{if(d.section==='body'&&d.column.index===statusColumn){const paid=String(d.cell.raw)==='PAGO';d.cell.styles.textColor=paid?[5,150,105]:[217,119,6];d.cell.styles.fontStyle='bold';}},didDrawPage:d=>{if(d.pageNumber>1)header();footer();}});
    let y=doc.lastAutoTable.finalY+5;
    if(showDriller){
      if(y+24>bottom){doc.addPage();header();footer();y=top;}
      sf(9,true,[20,82,20]);doc.text('RESUMO POR EMPRESA / PERFURADOR',mx,y+5);y+=8;
      const groups=new Map();wells.forEach(p=>{const n=drillerName(p.item_id);if(!groups.has(n))groups.set(n,[]);groups.get(n).push(p);});
      const sumBody=[...groups.entries()].map(([n,ws])=>{const p=ws.filter(x=>V(x,'status_pagamento')==='pago'),pn=ws.filter(paymentPending),row=[n,String(ws.length),String(p.length),String(pn.length)];if(showValues){const enabled=ws.some(valuesEnabledForWell);row.push(enabled?money(ws.filter(valuesEnabledForWell).reduce((a,x)=>a+Number(V(x,'valor',0)||0),0)):'—',enabled?money(pn.filter(valuesEnabledForWell).reduce((a,x)=>a+Number(V(x,'valor',0)||0),0)):'—');}return row;});
      const sumHead=showValues?['Empresa / Perfurador','Serviços','Pagos','Pendentes','Valor total','A pagar']:['Empresa / Perfurador','Serviços','Pagos','Pendentes'];
      const sumStyles=showValues?{0:{cellWidth:110},1:{cellWidth:22,halign:'center'},2:{cellWidth:22,halign:'center'},3:{cellWidth:24,halign:'center'},4:{cellWidth:43,halign:'right'},5:{cellWidth:45,halign:'right'}}:{0:{cellWidth:170},1:{cellWidth:32,halign:'center'},2:{cellWidth:32,halign:'center'},3:{cellWidth:32,halign:'center'}};
      doc.autoTable({startY:y,tableWidth:266,head:[sumHead],body:sumBody,margin:{left:mx,right:mx,top,bottom:H-(bottom-1)},styles:{fontSize:8,cellPadding:2,textColor:[30,41,59]},headStyles:{fillColor:[20,82,20],textColor:[255,255,255]},columnStyles:sumStyles,didDrawPage:d=>{if(d.pageNumber>1)header();footer();}});y=doc.lastAutoTable.finalY+5;
    }
    const customTemplates=wellFieldTemplates(state.secId).filter(template=>{const name=normalizedLabel(template.field_name);return !(name.includes('VAZAO')||(name.includes('STATUS')&&name.includes('POCO')));}),customRows=wells.map(p=>[wellNumber(p),p.description||'—',customTemplates.map(template=>{const value=customDisplayValue(template,customValue(p,template));return value?template.field_name+': '+value:'';}).filter(Boolean).join('\n')]).filter(row=>row[2]);
    if(customRows.length){
      if(y+24>bottom){doc.addPage();header();footer();y=top;}
      sf(9,true,[20,82,20]);doc.text('CAMPOS PERSONALIZADOS DOS POÇOS',mx,y+5);y+=8;
      doc.autoTable({startY:y,tableWidth:266,head:[['Poço','Localidade','Informações personalizadas']],body:customRows,margin:{left:mx,right:mx,top,bottom:H-(bottom-1)},styles:{fontSize:8,cellPadding:2,overflow:'linebreak',textColor:[30,41,59]},headStyles:{fillColor:[13,34,64],textColor:[255,255,255]},columnStyles:{0:{cellWidth:24},1:{cellWidth:75},2:{cellWidth:167}},didDrawPage:d=>{if(d.pageNumber>1)header();footer();}});
    }
    const photoWells=incluirFotos?wells.filter(p=>imageList(p).length):[];
    if(photoWells.length){
      aviso(`Preparando ${photoWells.length} seção(ões) fotográfica(s)…`,'info',18000);
      const preparedPhotos=await preparePdfPhotos(photoWells,(done,total)=>{if(pdfButton)pdfButton.textContent=`⏳ Fotos ${done}/${total}`;});
      for(const entry of preparedPhotos){
        const p=entry.p,photos=entry.photos;

        for(let offset=0;offset<photos.length;offset+=6){
          const pagePhotos=photos.slice(offset,offset+6),count=pagePhotos.length,cols=count===1?1:count===2?2:3,rows=count<=3?1:2,gap=5;
          doc.addPage();header();footer();
          let py=top;
          sf(12.5,true,[20,82,20]);doc.text('REGISTRO FOTOGRÁFICO — '+String(wellNumber(p))+(offset?' (continuação)':''),mx,py+5);
          const metaParts=[p.description||'Local não informado','Representante: '+(p.responsaveis||'Não informado')];if(meaningfulDriller(p))metaParts.push('Perfurador: '+drillerName(p.item_id));const meta=metaParts.join('  •  ');
          sf(10,true,[35,52,75]);const metaLines=doc.splitTextToSize(meta,W-mx*2);doc.text(metaLines,mx,py+12);
          py+=15+Math.max(0,metaLines.length-1)*4.2;
          const labelH=6,usableH=bottom-py-gap*(rows-1)-labelH*rows,cellH=usableH/rows,cellW=(W-mx*2-gap*(cols-1))/cols;
          pagePhotos.forEach((ph,index)=>{
            const row=Math.floor(index/cols),col=index%cols,x0=mx+col*(cellW+gap),y0=py+row*(cellH+labelH+gap),ratio=ph.w/ph.h;
            let iw=cellW-2,ih=iw/ratio;if(ih>cellH-2){ih=cellH-2;iw=ih*ratio;}
            const x=x0+(cellW-iw)/2,yImg=y0+(cellH-ih)/2;
            doc.setFillColor(249,251,250);doc.setDrawColor(190,210,195);doc.roundedRect(x0,y0,cellW,cellH,1.5,1.5,'FD');
            try{doc.addImage(ph.d,'JPEG',x,yImg,iw,ih,undefined,'FAST');}catch(e){throw new Error('Não foi possível inserir a imagem '+(offset+index+1)+' de '+wellNumber(p)+'. O relatório não foi baixado incompleto.');}
            sf(7,true,[71,85,105]);doc.text('Imagem '+(offset+index+1),x0+cellW/2,y0+cellH+4,{align:'center'});
          });
        }
      }
    }
    footer();window.pdfRodape?.todas(doc,{y:H-FTR,cor:[20,82,20]});doc.save(`RELATORIO-POCOS-${isoToday()}.pdf`);aviso(`PDF gerado: ${wells.length} perfuração(ões)${incluirFotos?' · com relatório fotográfico':' · somente resumo'}`,'success',5000);
    }catch(e){console.error('Erro ao gerar PDF de poços',e);aviso('Não foi possível gerar o PDF: '+(e.message||e),'error',9000);}
    finally{pdfBusy=false;if(pdfButton){pdfButton.disabled=false;pdfButton.textContent='📄 Gerar PDF';}}
  };

  function installIntegration(){
    if(!window.renderModulo||!window.openActivity){setTimeout(installIntegration,50);return;}
    if(window.__pocosIntegrationInstalled)return;
    window.__pocosIntegrationInstalled=true;
    const originalRenderModulo=window.renderModulo;
    window.renderModulo=async function(id){
      if(id==='atendimentos'&&window.S?.isAdmin){
        try{await window.ensurePocosSetup();}
        catch(e){console.error('Erro ao preparar controle de poços',e);window.toast?.('Não foi possível preparar o controle de poços: '+(e.message||e),'error',8000);}
      }
      return originalRenderModulo(id);
    };
    const originalOpenActivity=window.openActivity;
    window.openActivity=function(secId){
      const sec=window.S?.secs?.find(s=>s.id===secId);
      if(sec&&(Number(V(sec,'controle_pocos',0))===1)){window.renderPocos(secId);return;}
      return originalOpenActivity(secId);
    };
  }
  setTimeout(installIntegration,0);
})();
