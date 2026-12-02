import {validPassToken} from './card-pass-link.js';
import {collection,getDocs,query,where,getDoc,doc} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {db} from './firebase-config.js';
import {newDesign,needsQR,checkRecipient,paintDocument,renderPosterCertificate,pdfWriter} from './poster-certificate-engine.js';
import {kinds,makeRoster,matchesDesign} from './poster-certificate-roster.js';

let zipLibrary;
async function zipWriter(){
  if(!window.JSZip){
    zipLibrary ||= new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';s.onload=resolve;s.onerror=()=>reject(Error('Could not load ZIP export. Retry the download.'));document.head.append(s);
    }).catch(e=>{zipLibrary=null;throw e;});
    await zipLibrary;
  }
  return new window.JSZip();
}
function download(blob,name){
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
const filename=s=>String(s||'Document').replace(/[^\p{L}\p{N} _.-]/gu,'-').slice(0,100);
export function initBatch(host,cards){
  host.innerHTML=`<div class="pc-bar"><button data-load>Load recipients</button><label>Scope<select data-scope><option value="">Select</option><option value="person">Individual</option><option value="team">Team</option><option value="institution">Institution</option><option value="section">Section / Category</option><option value="all">All</option></select></label><label data-values-label hidden>Include<select data-values multiple></select></label></div>
    <div class="pc-bar" data-designs></div><div class="pc-bar"><label>Recipient preview<select data-recipient></select></label><label>Output<select data-format><option value="pdf">Print PDF</option><option value="zip">ZIP of PNG files</option><option value="png">Single PNG</option><option value="jpg">Single JPG</option></select></label><button data-download class="pc-primary">Download</button><button data-retry hidden>Retry failed</button></div><output data-count></output><p data-missing role="status"></p><div id="pc-batch-art"></div><p data-status role="status"></p>`;
  const el=key=>host.querySelector('[data-'+key+']'),status=text=>el('status').textContent=text;
  const presets=[newDesign(),newDesign('Winner poster')],participation=newDesign('Modern certificate');
  participation.name='Certificate of Participation';
  participation.layers.find(l=>l.value==='Award of Excellence').value=participation.name;
  presets.push(participation);
  let designs=new Map(),named=new Map(),roster=[],shown=[],failed=[],previewVersion=0,selectionVersion=0;
  const options={},checks={};
  for(const [kind,label] of Object.entries(kinds)){
    const wrap=document.createElement('label'),box=document.createElement('input'),select=document.createElement('select');
    box.type='checkbox';checks[kind]=box;options[kind]=select;select.setAttribute('aria-label',label+' template');
    wrap.append(box,document.createTextNode(label));el('designs').append(wrap,select);
    box.onchange=select.onchange=update;
  }
  function templateChoices(saved){
    designs=new Map([...presets,...saved].map(m=>[m.key,m]));
    for(const kind of Object.keys(kinds)){
      const select=options[kind],previous=select.value;
      const choices=kind==='card'?[['role','Role template'],['current','ID Studio print selection'],...cards.presets(),...[...named].map(([k,m])=>[k,m.name]),...[...designs.values()].filter(m=>m.type==='id_card').map(m=>[m.key,m.name])]:
        [...designs.values()].filter(m=>m.type===(kind==='poster'?'result_card':'certificate')).map(m=>[m.key,m.name]);
      select.replaceChildren(...choices.map(([k,v])=>new Option(v,k)));
      if(choices.some(([k])=>k===previous))select.value=previous;
      else if(kind==='participation')select.value=participation.key;
    }
    update();
  }
  const scopeValues=(r,scope)=>{
    if(scope==='person')return [[r.member.cardCollection+'/'+r.member.id,r.data.participantName+' · '+(r.data.chestNo||r.data.teamName||r.member.id)]];
    if(scope==='team')return [[r.member.team,r.data.teamName]];
    if(scope==='institution')return [[r.data.organisation||'__festival',r.data.organisation||'Festival institution']];
    const sections=[r.member.section,r.member.details?.section,r.member.category,r.event.category].filter(Boolean);
    return sections.map(v=>[v,v]);
  };
  function refreshScopes(){
    const scope=el('scope').value,values=el('values');
    el('values-label').hidden=!scope||scope==='all';
    const choices=new Map(roster.flatMap(r=>scopeValues(r,scope)).filter(([key])=>key));
    values.replaceChildren(...[...choices].sort((a,b)=>String(a[1]).localeCompare(String(b[1]))).map(([k,v])=>new Option(v,k)));
    update();
  }
  el('scope').onchange=refreshScopes;el('values').onchange=update;
  el('load').onclick=async()=>{
    host.inert=true;status('Loading recipients…');
    try{
      const data={};
      await Promise.all(['students','participants','registrations','events','results','settings'].map(async name=>{
        let ref=collection(db,name);
        if(name==='results')ref=query(ref,where('status','==','published'));
        if(name==='settings')ref=query(ref,where('recordType','==','idCardDesign'));
        const snap=await getDocs(ref);data[name]=snap.docs.map(d=>({...d.data(),id:d.id}));
      }));
      named=new Map(data.settings.map(d=>[d.id,d]));
      roster=makeRoster(data,cards.branding(),cards.teamLabel,cards.teamLogo);
      templateChoices([...designs.values()]);refreshScopes();status('Recipients loaded');
    }catch(e){status(e.message);}finally{host.inert=false;}
  };
  function update(){
    const scope=el('scope').value,values=new Set(Array.from(el('values').selectedOptions,o=>o.value));
    shown=roster.filter(r=>checks[r.kind].checked && (scope==='all'||scope&&scopeValues(r,scope).some(([v])=>values.has(v))) && (r.kind==='card'||matchesDesign(r,designs.get(options[r.kind].value))));
    const counts=Object.keys(kinds).filter(k=>checks[k].checked).map(k=>kinds[k]+' × '+shown.filter(r=>r.kind===k).length);
    el('count').textContent=counts.join(' · ');
    el('recipient').replaceChildren(...shown.map((r,i)=>new Option([r.data.participantName,kinds[r.kind],r.data.eventName].filter(Boolean).join(' · '),i)));
    el('download').disabled=!shown.length;failed=[];el('retry').hidden=true;
    const mixed=new Set(shown.map(r=>r.kind)).size>1;
    const pdfOption=el('format').querySelector('option[value=pdf]');
    pdfOption.disabled=mixed;
    if(mixed&&el('format').value==='pdf')el('format').value='zip';
    preview();reviewPasses(++selectionVersion);
  }
  const art=host.querySelector('#pc-batch-art');
  const lookups=new Map();
  async function qrData(row,model){
    if(row.member.cardPassToken)row.data.cardPassToken=row.member.cardPassToken;
    if(needsQR(model)&&!validPassToken.test(row.data.cardPassToken)&&row.member.cardCollection!=='unresolved'){
      const key=encodeURIComponent(JSON.stringify([row.member.cardCollection,row.member.id]));
      if(!lookups.has(key))lookups.set(key,getDoc(doc(db,'cardPassIndex',key)).then(s=>s.data()?.token||'').finally(()=>lookups.delete(key)));
      row.data.cardPassToken=await lookups.get(key);
      if(row.data.cardPassToken)row.member.cardPassToken=row.data.cardPassToken;
    }
    return row.data;
  }
  async function reviewPasses(version){
    const pending=shown.filter(r=>designs.has(options[r.kind].value)&&needsQR(designs.get(options[r.kind].value))&&!validPassToken.test(r.data.cardPassToken));
    const output=el('missing'),missing=[];
    output.textContent=pending.length?'Checking verification links…':'';
    try{
      for(let i=0;i<pending.length;i+=10){
        if(version!==selectionVersion)return;
        await Promise.all(pending.slice(i,i+10).map(async r=>{
          const data=await qrData(r,designs.get(options[r.kind].value));
          if(!validPassToken.test(data.cardPassToken))missing.push(r.data.participantName+' · '+kinds[r.kind]);
        }));
      }
      if(version===selectionVersion)output.textContent=missing.length?'Card pass required for '+missing.join(', '):'';
    }catch(e){if(version===selectionVersion)output.textContent=e.message;}
  }
  async function preview(){
    const version=++previewVersion,r=shown[Number(el('recipient').value)];art.replaceChildren();status('');
    if(!r)return;
    try{
      if(r.kind==='card'&&!designs.has(options.card.value)){
        const tmpl=cards.design(r.member,options.card.value,named),img=new Image();img.alt=r.data.participantName+' ID card';
        img.src=await cards.artwork(r.member,tmpl,false);if(version===previewVersion)art.replaceChildren(img);
      }else{
        const model=designs.get(options[r.kind].value),data=await qrData(r,model);if(version!==previewVersion)return;
        await renderPosterCertificate(art,model,data);
        if(version===previewVersion&&needsQR(model)&&!validPassToken.test(data.cardPassToken))status('This recipient needs an issued card pass.');
      }
    }catch(e){if(version===previewVersion)status(e.message);}
  }
  el('recipient').onchange=preview;
  async function run(rows){
    if(!rows.length)return;
    host.inert=true;++previewVersion;
    const mode=el('format').value,single=['png','jpg'].includes(mode),targets=single?[shown[Number(el('recipient').value)]]:rows;
    const mixed=new Set(targets.map(r=>r.kind)).size>1,zipMode=mode==='zip'||mixed;
    let pdf,zip,PDF,lastSheet='',cardIndex=0,done=0;
    failed=[];el('retry').hidden=true;
    try{
      if(zipMode)zip=await zipWriter();else if(!single)PDF=await pdfWriter();
      for(const [i,r] of targets.entries()){
        status('Preparing '+(i+1)+' of '+targets.length+' · '+r.data.participantName);
        try{
          let png,canvas,opts,layout;
          if(r.kind==='card'&&!designs.has(options.card.value)){
            const template=cards.design(r.member,options.card.value,named);
            ({opts,layout}=cards.sheet(template));if(!layout.valid&&!zipMode&&!single)throw Error('Card does not fit the selected print sheet.');
            png=await cards.artwork(r.member,template,true);
          }else{
            const model=designs.get(options[r.kind].value),data=await qrData(r,model);checkRecipient(model,data);
            canvas=await paintDocument(document.createElement('canvas'),model,data);
            png=canvas.toDataURL('image/png');
          }
          const base=filename(r.data.participantName)+'-'+filename(r.data.eventName||r.member.id);
          if(zip)zip.file(r.kind+'/'+String(i+1).padStart(4,'0')+'-'+base+'.png',png.split(',')[1],{base64:true});
          else if(single){
            if(mode==='jpg'&&!canvas){const image=new Image();image.src=png;await image.decode();canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d').drawImage(image,0,0);}
            const link=document.createElement('a');link.href=mode==='jpg'?canvas.toDataURL('image/jpeg',.95):png;link.download=base+'.'+mode;link.click();
          }else{
            const dims=opts?[opts.page.w,opts.page.h]:[canvas.width,canvas.height].map(v=>297*v/Math.max(canvas.width,canvas.height));
            const orientation=dims[0]>dims[1]?'landscape':'portrait',sheet=JSON.stringify(opts||dims);
            if(sheet!==lastSheet)cardIndex=0;
            if(!pdf)pdf=new PDF({unit:'mm',format:dims,orientation});
            else if(!opts||cardIndex%layout.perPage===0)pdf.addPage(dims,orientation);
            if(opts){const {x,y}=cards.cardPosition(cardIndex++,opts,layout);pdf.addImage(png,'PNG',x,y,opts.cardW,opts.cardH);}
            else pdf.addImage(canvas.toDataURL('image/jpeg',.95),'JPEG',0,0,...dims);
            lastSheet=sheet;
          }
          done++;
        }catch(e){failed.push({row:r,error:e.message});}
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(done&&zip)download(await zip.generateAsync({type:'blob'}),'Festival documents.zip');
      else if(done&&pdf)pdf.save(kinds[targets[0].kind]+'.pdf');
      status(done+' downloaded'+(failed.length?' · '+failed.map(({row,error})=>row.data.participantName+' — '+error).join(' | '):''));
      el('retry').hidden=!failed.length;
    }catch(e){status(e.message);}finally{host.inert=false;}
  }
  el('download').onclick=()=>run(shown);el('retry').onclick=()=>run(failed.map(f=>f.row));
  return {templates:templateChoices};
}
