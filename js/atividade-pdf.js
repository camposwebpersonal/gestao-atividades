// Relatório institucional de atividade: o PDF de um grupo/evento (itens, subitens, observações, secretaria,
// imagens e prazos). Saiu do index.html SEM mudar o desenho, para o PEPE (Telegram) entregar exatamente
// o mesmo PDF do site quando pedirem o relatório de um evento só (regra do Ricardo, 13/12/2026).
// O site chama com as próprias funções (deps); o bot usa as cópias padrão abaixo, iguais às do site.
import {customFields, controlFields, commonValues} from './record-fields.js?v=fa569bea';
import {drawRecordsTable, drawCommonBox, drawCompactHeader} from './pdf-records.js?v=71d7bd18';
import {reportDateTime} from './demand-report.js?v=71993323';
import {formatCustomFieldValue as fmtCampo} from './custom-fields.js?v=37ee1695';
import {recordExtra} from './atendimento-meta.js';

const efKey = k => String(k || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const efvPadrao = (rec, field) => {
  let ef = rec?.extra_fields;
  if (typeof ef === 'string') { try { ef = JSON.parse(ef); } catch { ef = {}; } }
  ef = ef || {};
  if (ef[field] != null && ef[field] !== '') return ef[field];
  const want = efKey(field);
  for (const k of Object.keys(ef)) { if (efKey(k) === want && ef[k] != null && ef[k] !== '') return ef[k]; }
  return ef[field];
};
const fmtDPadrao = d => { if (!d) return '—'; try { let s = String(window.calendarDate ? window.calendarDate(String(d)) : d); if (!s.includes('T') && !s.includes(' ')) s += 'T00:00'; return new Date(s).toLocaleDateString('pt-BR'); } catch { return String(d); } };
const concluido = r => { const st = String(r?.status || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); return Number(r?.concluded) === 1 || st === 'concluido'; };
const ehAtendimento = s => !!s && (window.modForSec?.(s) === 'atendimentos' || recordExtra(s).modulo === 'atendimentos' || s.controle_pocos == 1 || recordExtra(s).controle_pocos == 1);

export async function gerarPdfAtividade(secId, opts, deps = {}) {
  const S = deps.S || window.S;
  const loadB64 = deps.loadB64 || window.loadB64, toast = deps.toast || window.toast || (() => {});
  const _efv = deps._efv || efvPadrao, fmtD = deps.fmtD || fmtDPadrao, formatCustomFieldValue = deps.formatCustomFieldValue || fmtCampo;
  const isAttendanceSection = deps.isAttendanceSection || ehAtendimento;
  const getSubTree = deps.getSubTree || (itemId => {
    const all = [...S.subitems.filter(s => s.item_id === itemId)].sort((a, b) => (a.order_num || 0) - (b.order_num || 0));
    const top = all.filter(s => s.parent_type !== 'subitem'), nested = all.filter(s => s.parent_type === 'subitem');
    const kids = (pid, level) => nested.filter(s => s.parent_id === pid).sort((a, b) => (a.order_num || 0) - (b.order_num || 0)).map((k, idx) => ({...k, _level: level, _index: idx, children: kids(k.id, level + 1)}));
    return top.map((s, idx) => ({...s, _level: 0, _index: idx, children: kids(s.id, 1)}));
  });
  const flattenSubTree = deps.flattenSubTree || function flat(tree, levelPrefix, out) {
    if (!out) out = [];
    tree.forEach((node, idx) => { const num = levelPrefix ? levelPrefix + '.' + (idx + 1) : '' + (idx + 1); out.push({...node, _hierNum: num}); if (node.children && node.children.length) flat(node.children, num, out); });
    return out;
  };
  const iProg = deps.iProg || (item => { const subs = [...S.subitems.filter(s => s.item_id === item.id)].sort((a, b) => (a.order_num || 0) - (b.order_num || 0)); if (!subs.length) return {hasSubs: false, pct: concluido(item) ? 100 : 0, total: 0, subs: []}; const done = subs.filter(concluido).length; return {hasSubs: true, total: subs.length, concluded: done, pct: Math.round((done / subs.length) * 100), subs}; });
  if(!opts)opts={actCov:true,actResp:true,itemCov:true,itemResp:true,subResp:true};
  const sec=S.secs.find(s=>s.id===secId);if(!sec)return;
  if(isAttendanceSection(sec)&&sec.controle_pocos!=1&&recordExtra(sec).controle_pocos!=1)return window.gerarPdfDemanda(secId);
  if(!window.jspdf?.jsPDF){toast('jsPDF não carregado','error');return;}
  toast('Gerando PDF\u2026','info',8000);
  const{jsPDF}=window.jspdf;
  const _cp=sec.controle_pendencias===1||sec.controle_pendencias===true;
  // Layout escolhido na janela do PDF: Tabela (um campo por coluna) ou Blocos (N por linha, campos corridos ou em N colunas).
  const layoutMode=opts.layout||(opts.tableMode?'tabela':'blocos');
  const useTable=layoutMode==='tabela'&&opts.efFields&&opts.efFields.length>0;
  const totalCols=(useTable?5:(_cp?5:2))+(opts.efFields?opts.efFields.length:0);
  const useLandscape=opts.orientation==='landscape'?true:opts.orientation==='portrait'?false:(useTable?totalCols>6:(Number(opts.perRow)||1)>2);
  let doc=new jsPDF({orientation:useLandscape?'landscape':'portrait',unit:'mm',format:'a4'});(window.safePdf||(d=>d))(doc);
  const W=useLandscape?297:210,H=useLandscape?210:297,mx=14,cw=W-mx*2;
  const HDR_H=27,FTR_Y=H-13,FTR_H=13,BODY_TOP=HDR_H+4,BODY_BOT=FTR_Y-3;
  const sf=(sz,bold,clr)=>{doc.setFontSize(sz||9);doc.setFont('helvetica',bold?'bold':'normal');const c=clr||[26,32,44];doc.setTextColor(c[0],c[1],c[2]);};
  const lhf=pt=>(pt||9)*0.3528*1.5;
  const now=new Date().toLocaleDateString('pt-BR');
  const today=new Date();today.setHours(0,0,0,0);

  const lObj=await loadB64('img/logo_sertania.png','png',120);
  const logo=lObj?lObj.d:null;
  function lSize(obj,maxW,maxH){if(!obj)return null;const ar=obj.w/obj.h;let w=maxW,h=maxW/ar;if(h>maxH){h=maxH;w=maxH*ar;}return{data:obj.d,w,h};}

  function cabecalho(){
    // topo claro e leve (neuroarquitetura): faixa suave, linha verde → verde-água e letra escura
    doc.setFillColor(246,251,248);doc.rect(0,0,W,HDR_H,'F');
    doc.setFillColor(34,150,90);doc.rect(0,HDR_H-1.2,W/2,1.2,'F');doc.setFillColor(16,140,150);doc.rect(W/2,HDR_H-1.2,W/2,1.2,'F');
    if(logo&&lObj){const ls=lSize(lObj,22,24);if(ls)doc.addImage(ls.data,'PNG',W-mx-ls.w,3+(24-ls.h)/2,ls.w,ls.h,'logo_hdr','FAST');}
    sf(13,true,[11,37,64]);doc.text('RELATÓRIO INSTITUCIONAL DE ATIVIDADE',mx+10,12);
    sf(8,false,[84,100,116]);doc.text('Prefeitura Municipal de Sertânia — PE  •  Gestão de Atividades  •  '+now,mx+10,20);
  }

  function rodape(){
    doc.setFillColor(15,61,49);doc.rect(0,FTR_Y,W,FTR_H,'F');
    doc.setFillColor(121,184,65);doc.rect(0,FTR_Y,W,1.5,'F');
    if(logo&&lObj){const ls=lSize(lObj,14,11);if(ls)doc.addImage(ls.data,'PNG',mx,FTR_Y+2+(11-ls.h)/2,ls.w,ls.h,'logo_ftr','FAST');}
    sf(10,true,[255,255,255]);doc.text('PREFEITURA MUNICIPAL DE SERTANIA \u2014 PE',mx+16,FTR_Y+7);
    sf(9,false,[203,213,225]);doc.text('Sert\u00e2nia \u2014 PE  |  (87) 3841-1156  |  www.sertania.pe.gov.br',W/2,FTR_Y+13,{align:'center'});
  }

  let y=BODY_TOP,pageNum=1;
  const chk=n=>{if(y+n>BODY_BOT){rodape();doc.addPage();pageNum++;cabecalho();y=BODY_TOP;}};

  cabecalho();

  // ── Stats ──
  const items=S.items.filter(i=>i.atividade_id===secId);
  const itemProgs=items.map(item=>({item,prog:iProg(item)}));
  const totalItems=items.length;
  const concludedItems=itemProgs.filter(({prog,item})=>prog.hasSubs?prog.pct===100:item.concluded==1).length;
  const overdueCount=itemProgs.filter(({item,prog})=>{
    if(prog.hasSubs)return prog.subs.some(s=>!s.concluded&&s.deadline_date&&new Date(s.deadline_date)<today);
    return !item.concluded&&item.deadline_date&&new Date(item.deadline_date)<today;
  }).length;
  const pendingItems=totalItems-concludedItems-overdueCount;
  const pctGeral=totalItems>0?Math.round((concludedItems/totalItems)*100):0;
  const allSubs=S.subitems.filter(s=>items.some(i=>i.id===s.item_id));
  const subTotal=allSubs.length,subConc=allSubs.filter(s=>s.concluded==1).length;

  // ── Cover image ──
  let covD=null;
  if(opts.actCov&&sec.cover_url){try{covD=await loadB64(sec.cover_url,'jpeg',450);}catch(e){console.warn('PDF: falha ao preparar imagem',e);}}
  let actRespD=null;
  if(opts.actResp&&sec.resp_url){try{actRespD=await loadB64(sec.resp_url,'jpeg',120);}catch(e){console.warn('PDF: falha ao preparar imagem',e);}}

  // ── Cabeçalho COMPACTO (regra permanente): título, números e barrinha discreta numa faixa de ~11 mm ──
  if(covD){
    const covMaxW=30,covMaxH=20,ar=covD.w/covD.h;let iW=covMaxW,iH=covMaxW/ar;if(iH>covMaxH){iH=covMaxH;iW=covMaxH*ar;}
    try{doc.addImage(covD.d,'JPEG',W-mx-iW,y,iW,iH);}catch(e){console.warn('PDF: falha ao preparar imagem',e);}
  }
  const hdrW=covD?cw-34:cw;
  const hdrStats=_cp?[{label:'itens',value:totalItems,color:[37,99,235]},{label:'concluídos',value:concludedItems,color:[22,128,74]},{label:'pendentes',value:pendingItems,color:[55,71,89]},overdueCount?{label:'atrasados',value:overdueCount,color:[185,28,28]}:null,subTotal?{label:'subitens ('+subConc+' concl.)',value:subTotal,color:[55,71,89]}:null]:[{label:'itens',value:totalItems,color:[37,99,235]},subTotal?{label:'subitens',value:subTotal,color:[55,71,89]}:null];
  y=drawCompactHeader(doc,mx,y,hdrW,sec.name||'ATIVIDADE',hdrStats,_cp?pctGeral:null);
  // situação em uma frase, com ícone de humor (neuroarquitetura): quem abre entende na hora como está
  if(_cp&&totalItems&&window.drawSituacao){
    const pl=(n,a,b)=>n+' '+(n===1?a:b);
    const fr=concludedItems===totalItems?(totalItems===1?'O item está concluído. Tudo em dia.':'Todos os '+totalItems+' itens estão concluídos. Tudo em dia.')
      :pl(concludedItems,'item concluído','itens concluídos')+' de '+totalItems+'; '+pl(pendingItems+overdueCount,'falta','faltam')+(overdueCount?' ('+pl(overdueCount,'com prazo vencido','com prazo vencido')+')':'')+'.';
    const hm=concludedItems===totalItems?'done':overdueCount?'alert':'focus';
    y=window.drawSituacao(doc,mx,y,hdrW,fr,hm,{sub:hm==='alert'?'Os itens com prazo vencido aparecem em vermelho na lista de prazos.':''});
  }
  const txtBox=(label,text,clr)=>{
    if(!text)return;sf(7.6,false,[30,41,59]);
    const L=doc.splitTextToSize(text,hdrW-28);const h=Math.max(5,L.length*lhf(7.6)+2);chk(h);
    doc.setFillColor(...clr);doc.rect(mx,y,0.9,h,'F');sf(7.6,true,[15,23,42]);doc.text(label,mx+2.2,y+3.4);sf(7.6,false,[30,41,59]);doc.text(L,mx+26,y+3.4);
    if(label==='Responsáveis:'&&actRespD){const rs=Math.min(h,8),rw=rs*(actRespD.w/actRespD.h);try{doc.addImage(actRespD.d,'JPEG',mx+hdrW-rw,y,rw,rs);}catch(e){console.warn('PDF: falha ao preparar imagem',e);}}
    y+=h+1;
  };
  txtBox('Filtro:',opts.filterLabel,[21,132,91]);
  txtBox('Responsáveis:',sec.responsaveis,[59,130,246]);
  txtBox('Observações:',sec.observacoes,[245,158,11]);
  if(covD)y=Math.max(y,BODY_TOP+21);
  y+=1;

  if(_cp){
  // ── Ranking ──
  if(opts.showRanking&&itemProgs.length>0){
    chk(16);
    if(window.drawSecao){y=window.drawSecao(doc,mx,y,cw,'Progresso por item ('+itemProgs.length+')','calm')+1.5;}else{doc.setFillColor(15,23,42);doc.roundedRect(mx,y,cw,10,2,2,'F');sf(11,true,[255,255,255]);doc.text('RANKING DE PROGRESSO POR ITEM',mx+5,y+6.5);y+=13;}
    const rBW=60,rLW=cw-rBW-16;
    itemProgs.forEach(({item,prog})=>{
      chk(10);
      const pct=prog.hasSubs?prog.pct:(item.concluded==1?100:0);
      const isDone=pct===100;
      const rC=isDone?[34,197,94]:(pct>50?[59,130,246]:(pct>0?[245,158,11]:[180,192,204]));
      const lbl=doc.splitTextToSize(item.description||'',rLW)[0]||'';
      doc.setFillColor(241,245,249);doc.rect(mx,y,cw,9,'F');
      sf(9.5,false,[30,41,59]);doc.text(lbl,mx+2,y+6);
      const bx=mx+rLW+4;
      doc.setFillColor(203,213,225);doc.roundedRect(bx,y+2,rBW,5,1,1,'F');
      if(pct>0){doc.setFillColor(...rC);doc.roundedRect(bx,y+2,rBW*pct/100,5,1,1,'F');}
      sf(8,true,isDone?[34,197,94]:[30,41,59]);doc.text(pct+'%',bx+rBW+3,y+6);
      y+=9;
    });
    y+=3;
  }

  } // end _cp stats

  // ── Resumo por Campos Personalizados ──
  if(opts.showCards!==false&&opts.efFields&&opts.efFields.length){
    const hasSep=opts.sepField&&opts.sepVal;
    const calcSum=(fn,filterFn)=>{let t=0,c=0;items.forEach(it=>{S.subitems.filter(s=>s.item_id===it.id).forEach(s=>{if(filterFn&&!filterFn(s))return;const v=parseFloat(String(_efv(s,fn)||'').replace(/[^\d,\-]/g,'').replace(',','.'));if(!isNaN(v)&&v>0){t+=v;c++;}});});return{total:t,count:c};};
    const allCards=[];
    // Card Geral (todos)
    opts.efFields.forEach(fn=>{const g=calcSum(fn);if(g.count>0)allCards.push({v:'R$ '+g.total.toLocaleString('pt-BR',{minimumFractionDigits:2}),l:g.count+' cadastro(s)  •  '+fn,c:[245,158,11],title:'Total Geral'});});
    if(hasSep){
      // Card Demais (não separados)
      opts.efFields.forEach(fn=>{const ns=calcSum(fn,s=>{const v=_efv(s,opts.sepField);return!v||String(v).trim()!==opts.sepVal;});if(ns.count>0)allCards.push({v:'R$ '+ns.total.toLocaleString('pt-BR',{minimumFractionDigits:2}),l:ns.count+' cadastro(s)  •  '+fn,c:[59,130,246],title:'Demais'});});
      // Card Separados
      opts.efFields.forEach(fn=>{const sp=calcSum(fn,s=>{const v=_efv(s,opts.sepField);return v&&String(v).trim()===opts.sepVal;});if(sp.count>0)allCards.push({v:'R$ '+sp.total.toLocaleString('pt-BR',{minimumFractionDigits:2}),l:sp.count+' cadastro(s)  •  '+fn,c:[139,92,246],title:opts.sepField.toUpperCase()+': '+opts.sepVal});});
    }
    // Totais em fichas compactas (até 3 por linha, 8 mm de altura) — nunca blocos grandes no topo.
    if(allCards.length){const per=Math.min(allCards.length,3),cW=(cw-(per-1)*2.5)/per;let cardY=y;allCards.forEach((card,i)=>{const col=i%per;if(col===0&&i>0)cardY+=9.5;const cx=mx+col*(cW+2.5);chk(9.5);doc.setFillColor(248,250,252);doc.setDrawColor(214,224,231);doc.setLineWidth(0.15);doc.roundedRect(cx,cardY,cW,8,1.2,1.2,'FD');doc.setFillColor(...card.c);doc.rect(cx,cardY,0.9,8,'F');sf(9,true,card.c);doc.text(card.v,cx+2.6,cardY+5.3);sf(6.4,false,[71,85,105]);const lab=((card.title?card.title+' · ':'')+card.l);const vw=doc.getTextWidth(card.v);doc.text(doc.splitTextToSize(lab,Math.max(20,cW-vw-12))[0]||'',cx+cW-1.6,cardY+5.1,{align:'right'});});y=cardY+9.5+1;}
  }

  // Identifica campos numéricos selecionados
  const numFields=(opts.efFields||[]).filter(fn=>{const t=S.fieldTemplates.find(x=>x.atividade_id===secId&&x.scope==='subitem'&&x.field_name===fn);return t&&t.field_type==='number';});
  const sumVal=v=>{const n=parseFloat(String(v||'').replace(/[^\d,\-]/g,'').replace(',','.'));return isNaN(n)?0:n;};

  // Larguras das colunas
  const efLen=opts.efFields?opts.efFields.length:0;
  const baseCols=4+efLen+(_cp?3:0);
  const colStyles={};
  colStyles[0]={cellWidth:10,halign:'center'};
  if(useTable){
    colStyles[1]={cellWidth:'auto'};
    colStyles[2]={cellWidth:38};
    colStyles[3]={cellWidth:40};
    (opts.efFields||[]).forEach((fn,fi)=>{colStyles[4+fi]={cellWidth:28};});
    if(_cp){colStyles[baseCols-3]={cellWidth:18,halign:'center'};colStyles[baseCols-2]={cellWidth:30};colStyles[baseCols-1]={cellWidth:26};}
  }else{
    colStyles[1]={cellWidth:'auto'};
    if(_cp){colStyles[2]={cellWidth:18,halign:'center'};colStyles[3]={cellWidth:32};colStyles[4]={cellWidth:30};}
  }

  // ── Tabela de itens ──
  if(!opts.onlySep){
  chk(14);

  let tblH,tblB=[],tblE=[];
  let rowNum=0;
  if(useTable){
    const h=['#',window.customFieldLabel?.(sec,'description')||'Item / Descri\u00e7\u00e3o',window.customFieldLabel?.(sec,'responsaveis')||'Respons\u00e1veis',window.fieldLabel?.(sec,'observacao')||'Observa\u00e7\u00e3o'];
    (opts.efFields||[]).forEach(fn=>h.push(fn));
    if(_cp){h.push('Progresso');h.push('Status');h.push(window.fieldLabel?.(sec,'deadline_date')||'Prazo');}
    tblH=[h];
    const totalCols=h.length;
    for(let ii=0;ii<items.length;ii++){
      const item=items[ii];const pr=itemProgs[ii].prog;
      const done=pr.hasSubs?(pr.pct===100):(item.concluded==1);
      const late=_cp&&!done&&item.deadline_date&&new Date(item.deadline_date)<today;
      const st=_cp?(done?'\u2713 Conclu\u00eddo':late?'\u26a0 Atrasado':'Pendente'):'\u2014';
      const pct=pr.hasSubs?pr.pct:(item.concluded==1?100:0);
      const ef=item.extra_fields||{};
      const row=[
        {content:String(ii+1),styles:{halign:'center',fontStyle:'bold'}},
        {content:item.description||'',styles:{fontStyle:'bold'}},
        {content:item.responsaveis||'',styles:{}},
        {content:item.observacao||'',styles:{}}
      ];
      (opts.efFields||[]).forEach(fn=>row.push({content:ef[fn]||'',styles:{}}));
      if(_cp){
        row.push({content:pct+'%',styles:{halign:'center'}});
        row.push({content:st,styles:{}});
        row.push({content:item.deadline_date?fmtD(item.deadline_date):'\u2014',styles:{}});
      }
      tblB.push(row);
      tblE.push({cu:opts.itemCov?item.cover_url:null,ru:opts.itemResp?item.resp_url:null});
      if(pr.hasSubs){
        const tree=getSubTree(item.id);
        const flat=flattenSubTree(tree,String(ii+1));
        flat.forEach(s=>{
          const sD=s.concluded==1;
          const sL=_cp&&!sD&&s.deadline_date&&new Date(s.deadline_date)<today;
          const indent='  '.repeat(s._level||0);
          const bullet='\u203a ';
          const desc=indent+bullet+s._hierNum+'. '+(s.description||'');
          const sef=s.extra_fields||{};
          const srow=[
            {content:'',styles:{fillColor:[248,250,252]}},
            {content:desc,styles:{fillColor:[248,250,252]}},
            {content:s.responsaveis||'',styles:{fillColor:[248,250,252]}},
            {content:s.observacao||'',styles:{fillColor:[248,250,252]}}
          ];
          (opts.efFields||[]).forEach(fn=>srow.push({content:sef[fn]||'',styles:{fillColor:[248,250,252]}}));
          if(_cp){
            srow.push({content:sD?'100%':'0%',styles:{halign:'center',fillColor:[248,250,252]}});
            srow.push({content:sD?'\u2713 Conclu\u00eddo':sL?'\u26a0 Atrasado':'Pendente',styles:{fillColor:[248,250,252]}});
            srow.push({content:s.deadline_date?fmtD(s.deadline_date):'\u2014',styles:{fillColor:[248,250,252]}});
          }
          tblB.push(srow);
          tblE.push({cu:null,ru:opts.subResp?s.resp_url:null});
        });
        const sums=numFields.map(fn=>flat.reduce((a,s)=>a+sumVal(_efv(s,fn)),0)).filter(v=>v>0);
        const subTxt=sums.length?'  |  '+sums.map((v,i)=>'\u03a3 '+numFields[i]+': R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2})).join('  |  '):'';
        const subRow=new Array(totalCols).fill({content:'',styles:{fillColor:[226,232,240]}});
        subRow[0]={content:'\u2211',styles:{halign:'center',fillColor:[226,232,240],fontStyle:'bold'}};
        subRow[1]={content:'Subtotal: '+flat.length+' sub-item(ns)'+subTxt,styles:{fillColor:[226,232,240],fontStyle:'bold'}};
        numFields.forEach(fn=>{
          const v=flat.reduce((a,s)=>a+sumVal(_efv(s,fn)),0);
          if(v>0){const colIdx=4+opts.efFields.indexOf(fn);subRow[colIdx]={content:'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2}),styles:{halign:'right',fontStyle:'bold',fillColor:[226,232,240]}};}
        });
        tblB.push(subRow);tblE.push({cu:null,ru:null});
        if(ii<items.length-1){tblB.push(new Array(totalCols).fill({content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2},fillColor:[255,255,255]}}));tblE.push({cu:null,ru:null});}
      }else if(ii<items.length-1){tblB.push(new Array(totalCols).fill({content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2},fillColor:[255,255,255]}}));tblE.push({cu:null,ru:null});}
    }
    tblB.push(new Array(totalCols).fill({content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2},fillColor:[255,255,255]}}));tblE.push({cu:null,ru:null});
    const totRow=new Array(totalCols).fill({content:'',styles:{fillColor:[15,23,42],textColor:[255,255,255]}});
    totRow[0]={content:'\u03a3',styles:{halign:'center',fillColor:[15,23,42],textColor:[255,255,255],fontStyle:'bold'}};
    totRow[1]={content:'Total: '+items.length+' item(ns)',styles:{fontStyle:'bold',fillColor:[15,23,42],textColor:[255,255,255]}};
    numFields.forEach(fn=>{
      const v=items.reduce((a,it)=>a+S.subitems.filter(s=>s.item_id===it.id).reduce((b,s)=>b+sumVal(_efv(s,fn)),0),0);
      if(v>0){const colIdx=4+opts.efFields.indexOf(fn);totRow[colIdx]={content:'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2}),styles:{fontStyle:'bold',fillColor:[15,23,42],textColor:[255,255,255],halign:'right'}};}
    });
    tblB.push(totRow);tblE.push({cu:null,ru:null});
  }else{
    // Lista compacta: cada item em um bloco com situação e campos preenchidos lado a lado.
    const tplAll=(S.fieldTemplates||[]).filter(t=>t.atividade_id===secId);
    const chosen=k=>!Array.isArray(opts.efFields)||opts.efAll||opts.efFields.includes(k);
    const registro=r=>[opts.showCreated?'Criado por '+(r.created_by_name||'não registrado')+(r.created_at?' em '+reportDateTime(r.created_at):''):'',opts.showUpdated&&r.updated_by_name?'Última edição por '+r.updated_by_name+(r.updated_at?' em '+reportDateTime(r.updated_at):''):''].filter(Boolean).join('  ·  ');
    const badgesOf=(r,done,late,pct)=>{const b=[];
      if(_cp){if(done)b.push({text:r.conclusion_date?'Concluído em '+fmtD(r.conclusion_date):'Concluído',tone:'done'});else{if(pct>0&&pct<100)b.push({text:pct+'% concluído',tone:'info'});b.push(late?{text:'Atrasado',tone:'late'}:{text:'Pendente',tone:'pending'});if(r.deadline_date)b.push({text:'Prazo '+fmtD(r.deadline_date),tone:late?'late':'info'});}}
      else if(Number(r.concluded)===1)b.push({text:Number(r.show_conclusion_date)===1&&r.conclusion_date?'Concluído em '+fmtD(r.conclusion_date):'Concluído',tone:'done'});
      return b;};
    const fieldsOf=(r,isSub)=>[...(r.responsaveis?[{label:'Responsável',value:r.responsaveis}]:[]),...(r.secretaria_id&&r.secretaria_id!==(S.secs.find(g=>g.id===r.atividade_id)||sec).demanda_secretaria_id?[{label:'Secretaria',value:S.secretarias.find(x=>x.id===r.secretaria_id)?.name||''}]:[]),...customFields(r,tplAll).filter(f=>chosen(f.key)),...controlFields(r,sec,isSub)];
    const recs=[],thumbSrc=[];
    const money=v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2});
    let subCount=0;
    for(let ii=0;ii<items.length;ii++){
      const item=items[ii],pr=itemProgs[ii].prog;
      const done=pr.hasSubs?pr.pct===100:item.concluded==1;
      const late=_cp&&!done&&item.deadline_date&&new Date(item.deadline_date)<today;
      recs.push({num:String(ii+1),level:0,title:item.description,badges:badgesOf(item,done,late,pr.hasSubs?pr.pct:0),fields:fieldsOf(item,false),note:item.observacao||'',meta:registro(item)});
      thumbSrc.push([opts.itemCov&&item.cover_url,opts.itemResp&&item.resp_url].filter(Boolean));
      if(pr.hasSubs){
        const flat=flattenSubTree(getSubTree(item.id),String(ii+1));subCount+=flat.length;
        for(const s2 of flat){const sD=s2.concluded==1,sL=_cp&&!sD&&s2.deadline_date&&new Date(s2.deadline_date)<today;
          recs.push({num:s2._hierNum,level:(s2._level||0)+1,title:s2.description,badges:badgesOf(s2,sD,sL,0),fields:fieldsOf(s2,true),note:s2.observacao||'',meta:registro(s2),accent:[[21,132,91],[37,99,235],[180,120,10],[124,58,237],[190,40,110]][Math.min(s2._level||0,4)]});
          thumbSrc.push([opts.subResp&&s2.resp_url].filter(Boolean));}
        const sums=numFields.map(fn=>[fn,flat.reduce((acc,x)=>acc+sumVal(_efv(x,fn)),0)]).filter(([,v])=>v>0);
        if(sums.length){recs.push({kind:'subtotal',level:1,title:'Subtotal de '+(item.description||'item')+': '+sums.map(([fn,v])=>fn+' '+money(v)).join('  ·  ')});thumbSrc.push([]);}
      }
    }
    const allSums=numFields.map(fn=>[fn,items.reduce((acc,it)=>acc+S.subitems.filter(x=>x.item_id===it.id).reduce((b2,x)=>b2+sumVal(_efv(x,fn)),0),0)]).filter(([,v])=>v>0);
    recs.push({kind:'total',title:'Total: '+items.length+' item(ns)'+(subCount?' · '+subCount+' subitem(ns)':'')+(allSums.length?'  ·  '+allSums.map(([fn,v])=>fn+' '+money(v)).join('  ·  '):'')});thumbSrc.push([]);
    // Valores iguais em todos os itens (ex.: a mesma secretaria) aparecem uma vez só, acima da lista.
    const mainRecs=recs.filter(r=>!r.kind&&r.level===0);
    const common=commonValues(mainRecs.map(r=>({fields:r.fields})));
    if(common.length){mainRecs.forEach(r=>{r.fields=r.fields.filter(f=>!common.some(c=>c.label===f.label&&c.value===f.value));});chk(10);y=drawCommonBox(doc,mx,y,cw,common,'Comum a todos os itens')+3;}
    const thumbs=await Promise.all(thumbSrc.map(list=>Promise.all(list.map(u=>loadB64(u,'jpeg',140).catch(()=>null))).then(r=>r.filter(Boolean))));
    drawRecordsTable(doc,recs,{startY:y,width:cw,thumbs,perRow:Number(opts.perRow)||1,fieldCols:Number(opts.fieldCols)||0,headColor:[15,61,49],head:['Nº',_cp?'ITEM, SITUAÇÃO E INFORMAÇÕES':'ITENS E INFORMAÇÕES'],margin:{left:mx,right:mx,top:BODY_TOP,bottom:H-FTR_Y+4},onPage:data=>{if(data.pageNumber>1){cabecalho();pageNum=data.pageNumber;}rodape();}});
  }
  if(useTable){
  // Nunca espremer texto: colunas sem nenhum valor saem; "Item / Descrição" tem largura mínima garantida
  // e as demais dividem o resto (com mínimo legível).
  {const cellTxt=c=>String(c&&typeof c==='object'?(c.content??''):(c??'')).trim().replace(/^[\u2014-]$/,'');
   const isData=r=>{const c0=cellTxt(r[0]);return r.length===tblH[0].length&&!/^[\u2211\u03a3]/.test(c0)&&r.some((c,i)=>i>0&&cellTxt(c));};
   const dataRows=tblB.filter(isData);
   const _rmL=new Set(window.removedFieldLabels?.(sec)||[]);
   const drop=new Set();for(let ci=2;ci<tblH[0].length;ci++){if(_rmL.has(String(tblH[0][ci]))||!dataRows.some(r=>cellTxt(r[ci])))drop.add(ci);}
   if(drop.size){tblH=[tblH[0].filter((_,i)=>!drop.has(i))];tblB=tblB.map(r=>r.length===tblH[0].length+drop.size?r.filter((_,i)=>!drop.has(i)):r);}
   Object.keys(colStyles).forEach(k=>delete colStyles[k]);
   colStyles[0]={cellWidth:10,halign:'center'};colStyles[1]={cellWidth:Math.min(58,cw*(tblH[0].length>7?0.24:0.32))};
   for(let ci=2;ci<tblH[0].length;ci++)colStyles[ci]={cellWidth:'auto',minCellWidth:16};}
  const iDims=await Promise.all(tblE.map(async e=>({
    cd:e.cu?await loadB64(e.cu,'jpeg',150).catch(()=>null):null,
    rd:e.ru?await loadB64(e.ru,'jpeg',120).catch(()=>null):null
  })));
  doc.autoTable({startY:y,head:tblH,body:tblB,
    margin:{left:mx,right:mx,top:BODY_TOP,bottom:H-FTR_Y+4},
    rowPageBreak:'avoid',
    styles:{fontSize:7.6,cellPadding:1.35,overflow:'linebreak',textColor:[30,41,59],lineColor:[174,194,184],lineWidth:0.22},
    headStyles:{fillColor:[15,61,49],textColor:[255,255,255],fontStyle:'bold',fontSize:8},
    alternateRowStyles:{fillColor:[248,250,252]},
    columnStyles:colStyles,
    didParseCell:function(dat){
      if(dat.section!=='body')return;
      if(dat.cell.styles&&dat.cell.styles.fillColor)return;
      const r0=dat.row.raw[0];
      const c0=typeof r0==='object'?(r0.content||r0):r0;
      const isSub=String(c0).startsWith('\u2211');const isTot=String(c0).startsWith('\u03a3');
      if(isSub){dat.cell.styles.fillColor=[226,232,240];dat.cell.styles.textColor=[71,85,105];dat.cell.styles.fontSize=7.2;dat.cell.styles.fontStyle='italic';}
      else if(isTot){dat.cell.styles.fillColor=[15,23,42];dat.cell.styles.textColor=[203,213,225];dat.cell.styles.fontStyle='bold';}
      else{dat.cell.styles.textColor=[30,41,59];}
      if(dat.column.index===1){const e=iDims[dat.row.index];if(e&&(e.cd||e.rd)){const rv=(e.cd?13:0)+(e.rd?11:0)+2;dat.cell.styles.cellPadding={top:2.2,right:rv,bottom:2.2,left:2.2};}}
    },
    didDrawCell:function(dat){
      if(dat.section!=='body'||dat.column.index!==1)return;
      const e=iDims[dat.row.index];if(!e)return;
      if(e.cd){const ih=Math.min(dat.cell.height-1.5,12),iw=ih*(e.cd.w/e.cd.h);try{doc.addImage(e.cd.d,'JPEG',dat.cell.x+dat.cell.width-iw-2,dat.cell.y+(dat.cell.height-ih)/2,iw,ih);}catch(er){console.warn('PDF: falha ao inserir imagem',er);}}
      if(e.rd){const rs=Math.min(dat.cell.height-1.5,11),rw=rs*(e.rd.w/e.rd.h),off=e.cd?Math.min(dat.cell.height-1.5,12)*(e.cd.w/e.cd.h)+2:0;try{doc.addImage(e.rd.d,'JPEG',dat.cell.x+dat.cell.width-rw-off-2,dat.cell.y+(dat.cell.height-rs)/2,rw,rs);}catch(er){console.warn('PDF: falha ao inserir imagem',er);}}
    },
    didDrawPage:data=>{if(data.pageNumber>1){cabecalho();pageNum=data.pageNumber;}rodape();}
  });
  }
  }

  // ── Sub-itens separados ──
  if(opts.sepField&&opts.sepVal){
    const sepItems=[];
    items.forEach((item,ii)=>{
      const pr=itemProgs[ii].prog;
      if(!pr.hasSubs)return;
      const sepSubs=pr.subs.filter(s=>{const v=_efv(s,opts.sepField);return v&&String(v).trim()===opts.sepVal;});
      if(sepSubs.length>0)sepItems.push({item,pr,sepSubs});
    });
    if(sepItems.length>0){
      y=(doc.lastAutoTable?doc.lastAutoTable.finalY:y)+5;chk(14);
      if(window.drawSecao){y=window.drawSecao(doc,mx,y,cw,opts.sepField.toUpperCase()+': '+opts.sepVal+' ('+sepItems.length+')','calm')+1.5;}else{doc.setFillColor(15,23,42);doc.roundedRect(mx,y,cw,11,2,2,'F');sf(12.5,true,[255,255,255]);doc.text(opts.sepField.toUpperCase()+': '+opts.sepVal,mx+5,y+7.5);y+=14;}
      let sTblH,sTblB=[],sTblE=[];
      if(useTable){
        const h=['#',window.customFieldLabel?.(sec,'description')||'Item / Descri\u00e7\u00e3o',window.customFieldLabel?.(sec,'responsaveis')||'Respons\u00e1veis',window.fieldLabel?.(sec,'observacao')||'Observa\u00e7\u00e3o'];(opts.efFields||[]).forEach(fn=>h.push(fn));if(_cp){h.push('Progresso');h.push('Status');h.push(window.fieldLabel?.(sec,'deadline_date')||'Prazo');}sTblH=[h];const totalCols=h.length;
        sepItems.forEach(({item,pr,sepSubs},sii)=>{
          const done=pr.hasSubs?(pr.pct===100):(item.concluded==1);const late=_cp&&!done&&item.deadline_date&&new Date(item.deadline_date)<today;const st=_cp?(done?'\u2713 Conclu\u00eddo':late?'\u26a0 Atrasado':'Pendente'):'\u2014';
          const pct=pr.hasSubs?pr.pct:(item.concluded==1?100:0);
          const ef=item.extra_fields||{};
          const irow=[
            {content:String(sii+1),styles:{halign:'center',fontStyle:'bold'}},
            {content:item.description||'',styles:{fontStyle:'bold'}},
            {content:item.responsaveis||'',styles:{}},
            {content:item.observacao||'',styles:{}}
          ];
          (opts.efFields||[]).forEach(fn=>irow.push({content:ef[fn]||'',styles:{}}));
          if(_cp){irow.push({content:pct+'%',styles:{halign:'center'}});irow.push({content:st,styles:{}});irow.push({content:item.deadline_date?fmtD(item.deadline_date):'\u2014',styles:{}});}
          sTblB.push(irow);sTblE.push({cu:opts.itemCov?item.cover_url:null,ru:opts.itemResp?item.resp_url:null});
          sepSubs.forEach((s,si)=>{
            const sD=s.concluded==1;const sL=_cp&&!sD&&s.deadline_date&&new Date(s.deadline_date)<today;
            const sef=s.extra_fields||{};
            const srow=[
              {content:'',styles:{fillColor:[248,250,252]}},
              {content:String(si+1)+'. '+(s.description||''),styles:{fillColor:[248,250,252]}},
              {content:s.responsaveis||'',styles:{fillColor:[248,250,252]}},
              {content:s.observacao||'',styles:{fillColor:[248,250,252]}}
            ];
            (opts.efFields||[]).forEach(fn=>srow.push({content:sef[fn]||'',styles:{fillColor:[248,250,252]}}));
            if(_cp){srow.push({content:sD?'100%':'0%',styles:{halign:'center',fillColor:[248,250,252]}});srow.push({content:sD?'\u2713 Conclu\u00eddo':sL?'\u26a0 Atrasado':'Pendente',styles:{fillColor:[248,250,252]}});srow.push({content:s.deadline_date?fmtD(s.deadline_date):'\u2014',styles:{fillColor:[248,250,252]}});}
            sTblB.push(srow);sTblE.push({cu:null,ru:opts.subResp?s.resp_url:null});
          });
          const _sepSums=numFields.map(fn=>sepSubs.reduce((a,s)=>a+sumVal(_efv(s,fn)),0)).filter(v=>v>0);
          const _sepSumTxt=_sepSums.length?'  |  '+_sepSums.map((v,i)=>'Σ '+numFields[i]+': R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2})).join('  |  '):'';
          const sepSubRow=new Array(totalCols).fill({content:'',styles:{fillColor:[226,232,240]}});sepSubRow[0]={content:'\u2211',styles:{halign:'center',fillColor:[226,232,240],fontStyle:'bold'}};sepSubRow[1]={content:'Subtotal: '+sepSubs.length+' sub-item(ns)'+_sepSumTxt,styles:{fontStyle:'bold',fillColor:[226,232,240]}};numFields.forEach(fn=>{const v=sepSubs.reduce((a,s)=>a+sumVal(_efv(s,fn)),0);if(v>0){const colIdx=4+opts.efFields.indexOf(fn);sepSubRow[colIdx]={content:'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2}),styles:{fontStyle:'bold',fillColor:[226,232,240],halign:'right'}};}});sTblB.push(sepSubRow);sTblE.push({cu:null,ru:null});
          if(sii<sepItems.length-1){sTblB.push(new Array(totalCols).fill({content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2},fillColor:[255,255,255]}}));sTblE.push({cu:null,ru:null});}
        });
        sTblB.push(new Array(totalCols).fill({content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2},fillColor:[255,255,255]}}));sTblE.push({cu:null,ru:null});
        const sepTotRow=new Array(totalCols).fill({content:'',styles:{fillColor:[15,23,42],textColor:[255,255,255]}});sepTotRow[0]={content:'\u03a3',styles:{fillColor:[15,23,42],textColor:[255,255,255],halign:'center',fontStyle:'bold'}};sepTotRow[1]={content:'Total: '+sepItems.length+' item(ns)',styles:{fontStyle:'bold',fillColor:[15,23,42],textColor:[255,255,255]}};numFields.forEach(fn=>{const v=sepItems.reduce((a,si)=>a+si.sepSubs.reduce((b,s)=>b+sumVal(_efv(s,fn)),0),0);if(v>0){const colIdx=4+opts.efFields.indexOf(fn);sepTotRow[colIdx]={content:'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2}),styles:{fontStyle:'bold',fillColor:[15,23,42],textColor:[255,255,255],halign:'right'}};}});sTblB.push(sepTotRow);sTblE.push({cu:null,ru:null});
      }else{
        sTblH=_cp?[['#','Item / Sub-item / Respons\u00e1veis','Prog.','Status','Prazo / Conclus\u00e3o']]:[['#','Item / Sub-item / Respons\u00e1veis']];
        sepItems.forEach(({item,pr,sepSubs},sii)=>{
          const done=pr.hasSubs?(pr.pct===100):(item.concluded==1);const late=_cp&&!done&&item.deadline_date&&new Date(item.deadline_date)<today;const st=_cp?(done?'\u2713 Conclu\u00eddo':late?'\u26a0 Atrasado':'Pendente'):'\u2014';
          let cell1=item.description||'';if(item.responsaveis)cell1+='\nResp: '+item.responsaveis;if(item.observacao)cell1+='\nObs: '+item.observacao;
          if(opts.efFields&&opts.efFields.length){const ef=item.extra_fields||{};opts.efFields.forEach(fn=>{if(ef[fn])cell1+='\n'+fn+': '+formatCustomFieldValue(ef[fn]);});}
          const pct=pr.hasSubs?pr.pct:(item.concluded==1?100:0);
          const sepItemRow=_cp?[
            {content:String(sii+1),styles:{halign:'center',fontStyle:'bold',fillColor:[255,255,255],textColor:[13,34,64]}},
            {content:cell1,styles:{fontStyle:'bold',fillColor:[255,255,255],textColor:[13,34,64]}},
            {content:pct+'%',styles:{halign:'center',fillColor:[255,255,255],textColor:[13,34,64]}},
            {content:st,styles:{fillColor:[255,255,255],textColor:[13,34,64]}},
            {content:item.deadline_date?fmtD(item.deadline_date):'\u2014',styles:{fillColor:[255,255,255],textColor:[13,34,64]}}
          ]:[
            {content:String(sii+1),styles:{halign:'center',fontStyle:'bold',fillColor:[255,255,255],textColor:[13,34,64]}},
            {content:cell1,styles:{fontStyle:'bold',fillColor:[255,255,255],textColor:[13,34,64]}}
          ];
          sTblB.push(sepItemRow);
          sTblE.push({cu:opts.itemCov?item.cover_url:null,ru:opts.itemResp?item.resp_url:null});
          sepSubs.forEach((s,si)=>{const sD=s.concluded==1;const sL=_cp&&!sD&&s.deadline_date&&new Date(s.deadline_date)<today;let sc='\u203a '+(si+1)+'. '+(s.description||'');if(s.responsaveis)sc+='\nResp: '+s.responsaveis;if(opts.efFields&&opts.efFields.length){const ef=s.extra_fields||{};opts.efFields.forEach(fn=>{if(ef[fn])sc+='\n  '+fn+': '+formatCustomFieldValue(ef[fn]);});}if(_cp){sTblB.push(['',sc,sD?'100%':'0%',sD?'\u2713 Conclu\u00eddo':sL?'\u26a0 Atrasado':'Pendente',s.deadline_date?fmtD(s.deadline_date):'\u2014']);}else{sTblB.push(['',sc]);}sTblE.push({cu:null,ru:opts.subResp?s.resp_url:null});});
          const _sepSums=numFields.map(fn=>sepSubs.reduce((a,s)=>a+sumVal(_efv(s,fn)),0)).filter(v=>v>0);const _sepSumTxt=_sepSums.length?'  |  '+_sepSums.map((v,i)=>'Σ '+numFields[i]+': R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2})).join('  |  '):'';const sepSubRow=_cp?[
            {content:'\u2211',styles:{halign:'center',fontStyle:'bold',fillColor:[226,232,240],textColor:[15,23,42]}},
            {content:'Subtotal: '+sepSubs.length+' sub-item(ns)'+_sepSumTxt,styles:{fontStyle:'bold',fillColor:[226,232,240],textColor:[15,23,42]}},
            {content:'',styles:{fillColor:[226,232,240],textColor:[15,23,42]}},
            {content:'',styles:{fillColor:[226,232,240],textColor:[15,23,42]}},
            {content:'',styles:{fillColor:[226,232,240],textColor:[15,23,42]}}
          ]:[
            {content:'\u2211',styles:{halign:'center',fontStyle:'bold',fillColor:[226,232,240],textColor:[15,23,42]}},
            {content:'Subtotal: '+sepSubs.length+' sub-item(ns)'+_sepSumTxt,styles:{fontStyle:'bold',fillColor:[226,232,240],textColor:[15,23,42]}}
          ];
          sTblB.push(sepSubRow);sTblE.push({cu:null,ru:null});
          if(sii<sepItems.length-1){const sp=_cp?[{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}}]:[{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}}];sTblB.push(sp);sTblE.push({cu:null,ru:null});}
        });
        const sepTotRow=_cp?[
          {content:'\u03a3',styles:{halign:'center',fontStyle:'bold',fillColor:[13,34,64],textColor:[255,255,255]}},
          {content:'Total: '+sepItems.length+' item(ns)',styles:{fontStyle:'bold',fillColor:[13,34,64],textColor:[255,255,255]}},
          {content:'',styles:{fillColor:[13,34,64],textColor:[255,255,255]}},
          {content:'',styles:{fillColor:[13,34,64],textColor:[255,255,255]}},
          {content:'',styles:{fillColor:[13,34,64],textColor:[255,255,255]}}
        ]:[
          {content:'\u03a3',styles:{halign:'center',fontStyle:'bold',fillColor:[13,34,64],textColor:[255,255,255]}},
          {content:'Total: '+sepItems.length+' item(ns)',styles:{fontStyle:'bold',fillColor:[13,34,64],textColor:[255,255,255]}}
        ];
        const _sepTotSums=numFields.map(fn=>sepItems.reduce((a,si)=>a+si.sepSubs.reduce((b,s)=>b+sumVal(_efv(s,fn)),0),0)).filter(v=>v>0);const _sepTotSumTxt=_sepTotSums.length?'  |  '+_sepTotSums.map((v,i)=>'Σ '+numFields[i]+': R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2})).join('  |  '):'';if(_cp){sepTotRow[1].content+=_sepTotSumTxt;}else{sepTotRow[1].content+=_sepTotSumTxt;}
        const spSepTot=_cp?[{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}}]:[{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}},{content:'',styles:{fontSize:1,cellPadding:{top:2,bottom:2}}}];
        sTblB.push(spSepTot);sTblE.push({cu:null,ru:null});
        sTblB.push(sepTotRow);sTblE.push({cu:null,ru:null});
      }
      const sDims=await Promise.all(sTblE.map(async e=>({cd:e.cu?await loadB64(e.cu,'jpeg',150).catch(()=>null):null,rd:e.ru?await loadB64(e.ru,'jpeg',120).catch(()=>null):null})));
      doc.autoTable({startY:y,head:sTblH,body:sTblB,margin:{left:mx,right:mx,top:BODY_TOP,bottom:H-FTR_Y+4},rowPageBreak:'avoid',styles:{fontSize:7.6,cellPadding:1.35,overflow:'linebreak',textColor:[30,41,59],lineColor:[203,213,225],lineWidth:0.15},headStyles:{fillColor:[15,61,49],textColor:[255,255,255],fontStyle:'bold',fontSize:8},alternateRowStyles:{fillColor:[248,250,252]},columnStyles:colStyles,didParseCell:function(dat){if(dat.section!=='body')return;if(dat.cell.styles&&dat.cell.styles.fillColor)return;const r0=dat.row.raw[0];const c0=typeof r0==='object'?(r0.content||r0):r0;const isSub=String(c0).startsWith('\u2211');const isTot=String(c0).startsWith('\u03a3');if(isSub){dat.cell.styles.fillColor=[226,232,240];dat.cell.styles.textColor=[71,85,105];dat.cell.styles.fontSize=7.2;dat.cell.styles.fontStyle='italic';}else if(isTot){dat.cell.styles.fillColor=[15,23,42];dat.cell.styles.textColor=[203,213,225];dat.cell.styles.fontStyle='bold';}else{dat.cell.styles.textColor=[30,41,59];}if(dat.column.index===1){const e=sDims[dat.row.index];if(e&&(e.cd||e.rd)){const rv=(e.cd?13:0)+(e.rd?11:0)+2;dat.cell.styles.cellPadding={top:1.35,right:rv,bottom:1.35,left:1.35};}}},didDrawCell:function(dat){if(dat.section!=='body'||dat.column.index!==1)return;const e=sDims[dat.row.index];if(!e)return;if(e.cd){const ih=Math.min(dat.cell.height-1.5,12),iw=ih*(e.cd.w/e.cd.h);try{doc.addImage(e.cd.d,'JPEG',dat.cell.x+dat.cell.width-iw-2,dat.cell.y+(dat.cell.height-ih)/2,iw,ih);}catch(er){console.warn('PDF: falha ao inserir imagem',er);}}if(e.rd){const rs=Math.min(dat.cell.height-1.5,11),rw=rs*(e.rd.w/e.rd.h),off=e.cd?Math.min(dat.cell.height-1.5,12)*(e.cd.w/e.cd.h)+2:0;try{doc.addImage(e.rd.d,'JPEG',dat.cell.x+dat.cell.width-rw-off-2,dat.cell.y+(dat.cell.height-rs)/2,rw,rs);}catch(er){console.warn('PDF: falha ao inserir imagem',er);}}},didDrawPage:data=>{if(data.pageNumber>1){cabecalho();pageNum=data.pageNumber;}rodape();}});
    }
  }

  if(_cp){
  // ── Prazos de entrega ──
  const dlE=[];
  itemProgs.forEach(({item,prog})=>{
    if(prog.hasSubs){prog.subs.filter(s=>s.deadline_date).forEach(s=>{const iD=s.concluded==1,iOv=!iD&&new Date(s.deadline_date)<today;dlE.push({label:item.description+' > '+s.description,isDone:iD,isOver:iOv,deadline:s.deadline_date,conclusion_date:s.conclusion_date});});}
    else if(item.deadline_date){const iD=item.concluded==1,iOv=!iD&&new Date(item.deadline_date)<today;dlE.push({label:item.description,isDone:iD,isOver:iOv,deadline:item.deadline_date,conclusion_date:item.conclusion_date});}
  });
  if(dlE.length>0){
    y=doc.lastAutoTable.finalY+5;chk(24);
    if(window.drawSecao){y=window.drawSecao(doc,mx,y,cw,'Prazos de entrega ('+dlE.length+')',dlE.some(e=>e.isOver)?'late':'calm')+1.5;}else{doc.setFillColor(15,23,42);doc.roundedRect(mx,y,cw,11,2,2,'F');sf(12.5,true,[255,255,255]);doc.text('PRAZOS DE ENTREGA',mx+5,y+7.5);y+=14;}
    doc.autoTable({startY:y,head:[['Item / Sub-item','Prazo','Conclus\u00e3o','Status']],
      body:dlE.map(e=>[e.label,fmtD(e.deadline),e.conclusion_date?fmtD(e.conclusion_date):'-',{content:e.isDone?'Conclu\u00eddo':(e.isOver?'Atrasado':'Pendente'),styles:{textColor:e.isDone?[34,197,94]:(e.isOver?[200,30,30]:[60,80,100])}}]),
      margin:{left:mx,right:mx,top:BODY_TOP,bottom:H-FTR_Y+4},
      styles:{fontSize:7.6,cellPadding:1.35,overflow:'linebreak',lineColor:[174,194,184],lineWidth:0.22},
      headStyles:{fillColor:[15,61,49],textColor:[255,255,255],fontStyle:'bold',fontSize:8},
      alternateRowStyles:{fillColor:[248,250,252]},
      didDrawPage:data=>{if(data.pageNumber>pageNum){cabecalho();pageNum=data.pageNumber;}rodape();}
    });
  }

  // ── Bloco PROGRESSO GERAL final ──
  // Fecho discreto (linha fina), nunca um bloco grande.
  y=doc.lastAutoTable?doc.lastAutoTable.finalY+3:y;chk(7);
  doc.setFillColor(226,232,240);doc.roundedRect(mx,y,cw,1.2,0.6,0.6,'F');
  if(pctGeral>0){doc.setFillColor(...(pctGeral===100?[34,160,94]:[59,130,246]));doc.roundedRect(mx,y,cw*pctGeral/100,1.2,0.6,0.6,'F');}
  sf(6.5,true,[55,71,89]);doc.text('Progresso geral: '+pctGeral+'%',W-mx,y+4.2,{align:'right'});
  } // end _cp final

  // ── Numeração total (X/Y) ──
  rodape();
  const totalPages=doc.internal.getNumberOfPages();
  for(let p=1;p<=totalPages;p++){
    doc.setPage(p);sf(9.5,true,[203,213,225]);
    doc.text(p+'/'+totalPages,W-mx,FTR_Y+7,{align:'right'});
  }

  window.pdfRodape?.todas(doc,{y:FTR_Y,cor:[20,82,20]}); // rodapé institucional (Prefeitura + secretaria + CNPJ, endereço, contato)
  doc.save(('RELATORIO-'+(sec.name||'ATIVIDADE')+(opts.filters&&window.reportFilters?'-'+window.reportFilters.filtersSlug(opts.filters):'')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toUpperCase()+'-'+new Date().toISOString().slice(0,10)+'.pdf');
  toast('PDF gerado!');
}
