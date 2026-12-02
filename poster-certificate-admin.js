import {setupDesign} from './poster-certificate-setup.js';
import {db,auth} from './firebase-config.js';
import {collection,doc,onSnapshot,runTransaction} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {POSTER_FIELDS,SAMPLE,newDesign,layerFor,normalizePosterCertificateModel as normalize,renderPosterCertificate,exportDocument,needsQR,verificationLink} from './poster-certificate-engine.js';
import {validateImageFile,compressImageFile,assertPayloadSize} from './image-upload.js';

const $=name=>document.getElementById('pc-'+name);
const imageFields=['festivalLogo','participantPhoto','teamLogo','signature','qrCode'];
const copy=structuredClone;
let initialized=false;
export function initPosterCertificateAdmin(cards){
  if(initialized)return;
  initialized=true;
  const saved=new Map(),published=new Map(),data={...SAMPLE},root=document.getElementById('view-poster-certificate');
  let model=newDesign(),selected='',dirty=false,busy=false,revision='',loaded=0,gesture=null,dragged='',scheduled=0;
  let history=[],future=[];
  const layer=()=>model.layers.find(l=>l.id===selected);
  const message=text=>{$('status').textContent=text;};
  const ordered=()=>model.layers.slice().sort((a,b)=>Number(a.plane!=='behind')-Number(b.plane!=='behind')||a.zIndex-b.zIndex);
  const version=m=>String(m?.revision??m?.updatedAt??'');
  const checkpoint=()=>{history.push(copy(model));if(history.length>45)history.shift();future=[];};
  function change(fn){checkpoint();fn();dirty=true;draw();}
  function open(raw){
    $('design-panel').dataset.empty='false';
    model=normalize(copy(raw));selected='';dirty=false;history=[];future=[];
    revision=version(saved.get(model.key)||published.get(model.key));draw();
  }
  function canLeave(){return !dirty||confirm('Discard unsaved design changes?');}
  function library(){
    const designs=new Map([...published,...saved,[model.key,model]]);
    $('library').replaceChildren(...[...designs.values()].map(m=>new Option(m.name,m.key)));
    $('library').value=model.key;
    if($('design-panel').dataset.empty==='true')$('library').replaceChildren(new Option('Select design',''));
  }
  function artwork(){
    $('board').style.aspectRatio=model.width+'/'+model.height;
    $('board').style.setProperty('--pc-max',Math.round(65*model.width/model.height)+'vh');
    if($('export-panel').hidden)renderPosterCertificate($('art'),model,data);
    else renderPosterCertificate($('single-art'),model,data);
    const preview=$('preview').checked;
    $('handles').hidden=preview;
    $('handles').replaceChildren();
    if(preview)return;
    for(const l of ordered().filter(l=>l.visible!==false)){
      const box=document.createElement('div');box.className='pc-object'+(l.id===selected?' selected':'');box.dataset.id=l.id;
      if(l.type==='image'&&!data[l.source]&&!l.value&&l.source!=='qrCode')box.dataset.missing=POSTER_FIELDS[l.source]||'Image';
      Object.assign(box.style,{left:l.x/model.width*100+'%',top:l.y/model.height*100+'%',width:l.width/model.width*100+'%',height:l.height/model.height*100+'%',transform:'rotate('+(l.rotation||0)+'deg)'});
      if(l.id===selected&&!l.locked)for(const mode of ['resize','rotate']){
        const handle=document.createElement('i');handle.dataset.mode=mode;handle.title=mode;box.append(handle);
      }
      $('handles').append(box);
    }
  }
  function button(text,title,action){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);b.onclick=action;return b;
  }
  function icon(b,key,title=b.textContent){
    b.classList.add('pc-icon');b.title=title;b.setAttribute('aria-label',title);
    b.innerHTML='<svg aria-hidden="true"><use href="#studio-icon-'+key+'"></use></svg>';
    b.firstChild.setAttribute('viewBox','0 0 24 24');
    return b;
  }
  const icons={text:'type',image:'image-plus',shape:'square',undo:'undo-2',redo:'redo-2',forward:'arrow-up-to-line',back:'arrow-down-to-line',clone:'copy',remove:'trash-2','align-x':'align-horizontal-justify-center','align-y':'align-vertical-justify-center'};
  for(const [id,key] of Object.entries(icons))icon($(id),key);
  for(const [id,key] of Object.entries({new:'file-plus-2',copy:'copy',save:'save',publish:'upload',download:'download'})){
    const b=$(id),label=b.textContent;
    icon(b,key,label);b.classList.add('pc-labelled');b.append(document.createTextNode(label));
  }
  let zoom=1,pan=null,space=false;
  const viewport=$('board').closest('.pc-viewport'),board=$('board');
  function setZoom(value,x,y){
    const before=board.getBoundingClientRect(),view=viewport.getBoundingClientRect();
    x??=view.left+view.width/2;y??=view.top+view.height/2;
    const fx=(x-before.left)/before.width,fy=(y-before.top)/before.height;
    zoom=Math.max(.25,Math.min(4,value));
    board.style.width='min('+zoom*100+'%,calc(var(--pc-max) * '+zoom+'))';
    $('scale').textContent=Math.round(zoom*100)+'%';$('minus').disabled=zoom<=.25;$('zoom').disabled=zoom>=4;
    const after=board.getBoundingClientRect();
    if(before.width){viewport.scrollLeft+=after.left+fx*after.width-x;viewport.scrollTop+=after.top+fy*after.height-y;}
  }
  $('fit').onclick=()=>{setZoom(1);viewport.scrollTo(0,0);};
  $('zoom').onclick=()=>setZoom(zoom*1.25);$('minus').onclick=()=>setZoom(zoom/1.25);
  viewport.addEventListener('wheel',e=>{
    e.preventDefault();setZoom(zoom*Math.exp(-Math.sign(e.deltaY)*.12),e.clientX,e.clientY);
  },{passive:false});
  const endPan=()=>{space=false;pan=null;viewport.classList.remove('pc-pan');};
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&viewport.matches(':hover')&&root.classList.contains('active')&&!e.target.closest('input,textarea,select,dialog,button')){
      e.preventDefault();space=true;viewport.classList.add('pc-pan');
    }
  });
  document.addEventListener('keyup',e=>{if(e.code==='Space')endPan();});window.addEventListener('blur',endPan);
  viewport.addEventListener('pointerdown',e=>{
    if(!space&&e.button!==1)return;
    e.preventDefault();e.stopPropagation();pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
    viewport.setPointerCapture(e.pointerId);
  },true);
  viewport.addEventListener('pointermove',e=>{if(pan)viewport.scrollTo(pan.left+pan.x-e.clientX,pan.top+pan.y-e.clientY);});
  viewport.addEventListener('lostpointercapture',()=>pan=null);
  function rowAction(key,title,action){return icon(button('',title,action),key,title);}
  function list(){
    $('layers').replaceChildren(...ordered().reverse().map(l=>{
      const row=document.createElement('div');row.className='pc-row'+(l.id===selected?' active':'');row.dataset.id=l.id;row.draggable=true;
      const name=POSTER_FIELDS[l.source]||(l.type==='image'?'Uploaded image':l.value?.slice(0,50)||l.shape||l.type);
      row.draggable=!l.locked;
      const label=button(name,name,()=>{selected=l.id;draw();});
      row.append(label,rowAction(l.visible===false?'eye-off':'eye',l.visible===false?'Show layer':'Hide layer',()=>change(()=>l.visible=l.visible===false)),
        rowAction(l.locked?'lock-keyhole':'lock-keyhole-open',l.locked?'Unlock layer':'Lock layer',()=>change(()=>l.locked=!l.locked)));
      if(l.id===selected){
        row.append(rowAction('copy','Duplicate layer',()=>$('clone').click()));
        const remove=rowAction('trash-2','Delete layer',()=>$('remove').click());remove.disabled=l.locked;row.append(remove);
      }
      return row;
    }));
  }
  function field(host,label,value,action,{type='text',options,wide=false}={}){
    const wrap=document.createElement('label');wrap.textContent=label;if(wide)wrap.className='wide';
    const el=document.createElement(options?'select':type==='textarea'?'textarea':'input');
    if(options)el.replaceChildren(...options.map(([key,name])=>new Option(name,key)));
    else if(type!=='textarea')el.type=type;
    el.value=value??'';el.onchange=()=>action(type==='number'?Number(el.value):el.value);
    wrap.append(el);host.append(wrap);return el;
  }
  function properties(){
    const host=$('properties'),l=layer();host.replaceChildren();
    if(!l){host.textContent='Select a layer to edit it.';return;}
    const set=(key,v)=>change(()=>{l[key]=v;});
    const style=(key,v)=>change(()=>{l.style={...l.style,[key]:v};});
    for(const [key,label] of [['x','X'],['y','Y'],['width','Width'],['height','Height'],['rotation','Angle']])
      field(host,label,Math.round(l[key]||0),v=>set(key,['width','height'].includes(key)?Math.max(1,v):v),{type:'number'});
    field(host,'Opacity (%)',Math.round((l.opacity??1)*100),v=>set('opacity',Math.max(0,Math.min(100,v))/100),{type:'number'});
    field(host,'Plane',l.plane,v=>set('plane',v),{options:[['above','Above background'],['behind','Behind background']],wide:true});
    if(l.type!=='shape'){
      const choices=Object.entries(POSTER_FIELDS).filter(([k])=>imageFields.includes(k)===(l.type==='image'));
      if(l.source&&!choices.some(([k])=>k===l.source)&&l.source!=='staticText')choices.push([l.source,l.source]);
      field(host,'Content',l.source,v=>set('source',v),{options:[['staticText',l.type==='text'?'Custom text':'Uploaded image'],...choices],wide:true});
    }
    if(l.type==='text'){
      field(host,'Text / fallback',l.value,v=>set('value',v),{type:'textarea',wide:true});
      field(host,'Font',l.style?.fontFamily||'Inter',v=>style('fontFamily',v),{options:['Inter','Georgia','Arial','Times New Roman','Courier New'].map(f=>[f,f])});
      field(host,'Size',l.style?.fontSize||30,v=>style('fontSize',Math.max(1,v)),{type:'number'});
      field(host,'Weight',l.style?.fontWeight||700,v=>style('fontWeight',Number(v)),{options:[400,500,600,700,800,900].map(n=>[n,n])});
      field(host,'Align',l.style?.textAlign||'center',v=>style('textAlign',v),{options:['left','center','right'].map(v=>[v,v])});
    }
    if(l.type!=='image')field(host,'Colour',l.style?.color||'#163d4a',v=>style('color',v),{type:'color'});
    if(l.type==='image'){
      const upload=field(host,'Upload image','',()=>{},{type:'file',wide:true});upload.accept='image/png,image/jpeg,image/webp';
      upload.onchange=()=>importImage(upload,url=>{l.value=url;l.source='staticText';});
      field(host,'Image fit',l.objectFit||'cover',v=>set('objectFit',v),{options:[['cover','Crop'],['contain','Fit']]});
    }
    if(l.type==='image'&&l.source!=='qrCode')field(host,'Shape',l.shape||'square',v=>set('shape',v),{options:[['square','Rectangle'],['circle','Ellipse']]});
    if(!l.locked)host.append(button('Edit content','Edit layer content',()=>pick(l.type,l)));
    if(l.locked)host.querySelectorAll('input,select,textarea').forEach(el=>el.disabled=true);
  }
  new ResizeObserver(()=>{if($('board').clientWidth)artwork();}).observe($('board'));
  async function importImage(input,apply){
    const file=input.files[0],key=model.key,target=selected;input.value='';if(!file)return;
    try{const problem=validateImageFile(file);if(problem)throw Error(problem);
      const url=await compressImageFile(file);if(model.key===key&&selected===target)change(()=>apply(url));
    }catch(e){message(e.message);}
  }
  function draw(){
    library();artwork();list();properties();
    for(const [id,v] of Object.entries({name:model.name,type:model.type,width:model.width,height:model.height,paper:model.paper||'#ffffff',format:model.output.format,places:model.appliesTo.positions.join(', '),categories:model.appliesTo.categories.join(', '),events:model.appliesTo.eventIds.join(', ')}))$(id).value=v;
    $('team').checked=model.downloadAccess.teamLeader;$('public').checked=model.downloadAccess.publicResults;
    $('undo').disabled=!history.length;$('redo').disabled=!future.length;
    for(const id of ['remove','forward','back','clone'])$(id).disabled=!layer()||(layer().locked&&id!=='clone');
    $('withdraw').disabled=published.get(model.key)?.status!=='published';
    message(dirty?'Unsaved changes':published.get(model.key)?.status==='published'?(version(saved.get(model.key))===version(published.get(model.key))?'Published':'Published · draft available'):saved.has(model.key)?'Draft saved':'New design');
  }
  function reorder(id,index){
    const rows=ordered(),i=rows.findIndex(l=>l.id===id);if(i<0||index<0||index>=rows.length||i===index||rows[i].locked)return;
    change(()=>{const plane=rows[index].plane;const [moving]=rows.splice(i,1);moving.plane=plane;rows.splice(index,0,moving);rows.forEach((l,j)=>l.zIndex=j+1);});
  }
  $('layers').ondragstart=e=>{dragged=e.target.closest('[data-id]')?.dataset.id;e.dataTransfer.setData('text/plain',dragged||'');};
  $('layers').ondragover=e=>e.preventDefault();
  $('layers').ondrop=e=>{e.preventDefault();const target=e.target.closest('[data-id]');if(target)reorder(dragged,ordered().findIndex(l=>l.id===target.dataset.id));};
  for(const [key,step] of [['forward',1],['back',-1]])$(key).onclick=()=>reorder(selected,ordered().findIndex(l=>l.id===selected)+step);
  let draftLayer=null,editingId='',uploaded='',uploadJob=0;
  const shapes=[['square','Rectangle'],['rounded','Rounded rectangle'],['circle','Ellipse'],['line','Line']];
  function pickerLayer(){
    const l=copy(draftLayer),choice=$('choice').value;
    if(l.type==='shape'){
      if(editingId && draftLayer.shape==='line' && choice!=='line')l.height=Math.max(l.height,model.height*.16);
      l.shape=choice;l.radius=choice==='rounded'?Math.min(l.width,l.height)*.2:0;
      if(choice==='line'&&draftLayer.shape!=='line')l.height=Math.max(3,model.height*.006);
    }else{
      l.source=choice;l.value=choice==='staticText'?(l.type==='image'?uploaded:$('entry').value):'';
      if(choice==='qrCode'){l.objectFit='contain';if(!editingId)l.width=l.height;}
    }
    return l;
  }
  function pickerPreview(){
    const l=pickerLayer();
    $('entry-label').hidden=l.type!=='text'||l.source!=='staticText';
    $('file-label').hidden=l.type!=='image'||l.source!=='staticText';
    $('apply').disabled=(l.type==='image'||l.type==='text')&&l.source==='staticText'&&!l.value;
    const w=360,h=100,factor=Math.min(w/l.width,h/l.height);
    const sample={...l,width:l.width*factor,height:l.height*factor,x:(w-l.width*factor)/2,y:(h-l.height*factor)/2,rotation:0,visible:true,style:{...l.style,fontSize:Math.min(32,l.style.fontSize*factor)}};
    renderPosterCertificate($('choice-art'),{width:w,height:h,background:'',paper:'#eff3f5',layers:[sample]},data);
    $('picker-status').textContent=l.source==='qrCode'?(data.sampleQR?'Sample QR':verificationLink(data)?'Recipient QR':'Card pass required'):l.type==='image'&&!l.value&&!data[l.source]?'Recipient image appears when available':'';
  }
  function pick(type,existing){
    if(existing?.locked)return;
    draftLayer=existing||layerFor(model,type);editingId=existing?.id||'';uploaded=existing?.source==='staticText'?existing.value:'';
    const choices=type==='shape'?shapes:[['staticText',type==='text'?'Custom text':'Upload image'],...Object.entries(POSTER_FIELDS).filter(([k])=>imageFields.includes(k)===(type==='image'))];
    $('choice').replaceChildren(...choices.map(([k,v])=>new Option(v,k)));
    $('choice').value=(type==='shape'?existing?.shape:existing?.source)||choices[0][0];
    $('entry').value=existing?.value||'Your text';$('file').value='';
    $('picker-title').textContent=(existing?'Edit ':'Add ')+type+' layer';$('apply').textContent=existing?'Apply changes':'Add layer';
    $('picker').showModal();pickerPreview();
  }
  $('choice').onchange=$('entry').oninput=pickerPreview;
  $('file').onchange=async()=>{
    const job=++uploadJob,file=$('file').files[0];if(!file)return;
    try{const problem=validateImageFile(file);if(problem)throw Error(problem);
      const image=await compressImageFile(file);if(job===uploadJob){uploaded=image;pickerPreview();}
    }catch(e){$('picker-status').textContent=e.message;}
  };
  $('picker').onclose=()=>{uploadJob++;};
  $('apply').onclick=()=>{const l=pickerLayer();change(()=>{if(editingId)Object.assign(layer(),l);else model.layers.push(l);selected=l.id;});$('picker').close();};
  for(const type of ['text','image','shape'])$(type).onclick=()=>pick(type);
  for(const axis of ['x','y'])$('align-'+axis).onclick=()=>{const l=layer(),size=axis==='x'?'width':'height';if(l&&!l.locked)change(()=>l[axis]=(model[size]-l[size])/2);};
  let lastTap={};
  $('remove').onclick=()=>change(()=>{model.layers=model.layers.filter(l=>l.id!==selected);selected='';});
  $('clone').onclick=()=>change(()=>{const l=copy(layer());l.id=crypto.randomUUID();l.x+=10;l.y+=10;l.zIndex=Math.max(0,...model.layers.map(l=>l.zIndex))+1;model.layers.push(l);selected=l.id;});
  $('handles').onpointerdown=e=>{
    const el=e.target.closest('[data-id]');selected=el?.dataset.id||'';const l=layer();draw();
    if(!l||l.locked)return;
    if(lastTap.id===selected && performance.now()-lastTap.time<350 && !e.target.dataset.mode){lastTap={};pick(l.type,l);return;}
    lastTap={id:selected,time:performance.now()};
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:copy(l),mode:e.target.dataset.mode||'move',changed:false};
    $('handles').setPointerCapture(e.pointerId);e.preventDefault();
  };
  $('handles').onpointermove=e=>{
    if(!gesture||gesture.id!==e.pointerId)return;const g=gesture,rect=$('board').getBoundingClientRect(),l=layer();
    const dx=(e.clientX-g.x)*model.width/rect.width,dy=(e.clientY-g.y)*model.height/rect.height;
    if(!g.changed){if(Math.abs(dx)+Math.abs(dy)<2)return;checkpoint();g.changed=true;dirty=true;}
    if(g.mode==='move'){l.x=Math.round(g.start.x+dx);l.y=Math.round(g.start.y+dy);}
    if(g.mode==='move'&&$('snap').checked){
      for(const [axis,size] of [['x','width'],['y','height']]){
        const board=$('board'),ends=[0,(model[size]-l[size])/2,model[size]-l[size]];
        const index=ends.findIndex(v=>Math.abs(v-l[axis])<5*model.width/rect.width);
        board.classList.toggle('pc-guide-'+axis,index>=0);
        if(index>=0){l[axis]=ends[index];board.style.setProperty('--g'+axis,index*50+'%');}
      }
    }else if(g.mode==='resize'){
      const angle=(g.start.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
      l.width=Math.max(8,Math.round(g.start.width+cos*dx+sin*dy));l.height=Math.max(8,Math.round(g.start.height-sin*dx+cos*dy));
      const dw=l.width-g.start.width,dh=l.height-g.start.height;
      l.x=g.start.x+(cos*dw-sin*dh-dw)/2;l.y=g.start.y+(sin*dw+cos*dh-dh)/2;
    }
    else if(g.mode==='rotate'){const cx=rect.left+(l.x+l.width/2)*rect.width/model.width,cy=rect.top+(l.y+l.height/2)*rect.height/model.height;
      l.rotation=Math.round((g.start.rotation||0)+(Math.atan2(e.clientY-cy,e.clientX-cx)-Math.atan2(g.y-cy,g.x-cx))*180/Math.PI);}
    if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;artwork();});
  };
  $('handles').onpointerup=$('handles').onpointercancel=()=>{if(gesture?.changed)lastTap={};gesture=null;$('board').classList.remove('pc-guide-x','pc-guide-y');draw();};
  function restore(from,to){if(from.length){to.push(copy(model));model=from.pop();dirty=true;draw();}}
  $('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
  document.addEventListener('keydown',e=>{
    if(!root.classList.contains('active')||$('design-panel').hidden||$('picker').open||$('setup').open||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
    const l=layer(),key=e.key;
    if((e.metaKey||e.ctrlKey)&&key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return;}
    if(!l||l.locked)return;
    if(key==='Delete'||key==='Backspace'){e.preventDefault();$('remove').click();return;}
    const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[key];
    if(offset){e.preventDefault();change(()=>{l.x+=offset[0]*(e.shiftKey?10:1);l.y+=offset[1]*(e.shiftKey?10:1);});}
  });
  $('preview').onchange=artwork;
  $('new').onclick=setupDesign($,()=>[...new Map([...published,...saved]).values()],design=>{
    if(!canLeave())return false;
    open(design);dirty=true;setZoom(1);draw();return true;
  },cards);
  $('copy').onclick=()=>{const duplicate=copy(model);duplicate.key=crypto.randomUUID();duplicate.name+=' (copy)';open(duplicate);dirty=true;draw();};
  $('library').onchange=e=>{const m=saved.get(e.target.value)||published.get(e.target.value);if(m&&canLeave())open(m);else library();};
  for(const id of ['name','type','paper','width','height','format','team','public','places','categories','events'])$(id).onchange=e=>change(()=>{
    const v=e.target.value;
    if(id==='width'||id==='height'){
      const size=Math.min(5000,Math.max(100,Number(v)||model[id])),ratio=size/model[id];model[id]=size;
      for(const l of model.layers){l[id]*=ratio;l[id==='width'?'x':'y']*=ratio;}
    }else if(id==='team'||id==='public'){const key=id==='team'?'teamLeader':'publicResults';model.availability[key].enabled=model.downloadAccess[key]=e.target.checked;}
    else if(id==='format')model.outputFormat=model.output.format=v;
    else if(['places','categories','events'].includes(id)){const values=v.split(',').map(n=>n.trim()).filter(Boolean);model.appliesTo[{places:'positions',events:'eventIds',categories:'categories'}[id]]=id==='places'?values.map(Number).filter(n=>Number.isInteger(n)&&n>0):values;}
    else model[id]=v.trim()||(id==='name'?'Untitled design':v);
  });
  $('bg').onchange=()=>importImage($('bg'),url=>model.background=url);
  $('clear-bg').onclick=()=>change(()=>model.background='');
  const previewInputs=new Map();
  for(const [k,label] of Object.entries(POSTER_FIELDS).filter(([k])=>!imageFields.includes(k))){
    previewInputs.set(k,field($('data'),label,data[k],v=>{data[k]=v;artwork();}));
  }
  let manualRows=[],manualSelection=0;
  function recipients(rows){
    manualRows=rows.filter(r=>r.kind==='card');
    $('manual-person').replaceChildren(new Option('Select recipient',''),...manualRows.map((r,i)=>new Option(r.data.participantName+' · '+(r.data.chestNo||r.data.teamName||r.member.id),i)));
    $('manual-person').onchange();
  }
  $('manual-person').onchange=async()=>{
    const generation=++manualSelection,choice=$('manual-person').value,row=choice===''?null:manualRows[Number(choice)];
    const values=row?{...row.data}:{...SAMPLE};
    for(const key of Object.keys(data))delete data[key];Object.assign(data,values);
    previewInputs.forEach((input,key)=>input.value=data[key]??'');
    $('single-status').textContent='';artwork();
    if(row&&needsQR(model))try{
      await cards.preparePass(row.member);
      if(generation===manualSelection){data.cardPassToken=row.member.cardPassToken;artwork();}
    }catch(e){if(generation===manualSelection)$('single-status').textContent=e.message;}
  };
  let batch;
  for(const tab of ['design','export'])$(tab+'-tab').onclick=async()=>{
    for(const key of ['design','export']){$(key+'-panel').hidden=key!==tab;$(key+'-tab').setAttribute('aria-pressed',String(key===tab));}
    artwork();
    if(tab==='export')try{
      const module=await import('./poster-certificate-batch.js');
      batch ||= module.initBatch($('batch'),cards,recipients);
      batch.templates([...new Map([...published,...saved,[model.key,model]]).values()],model);
      await batch.load();
    }catch(e){$('batch').textContent=e.message;}
  };
  $('single-art').closest('details').ontoggle=artwork;
  $('download').onclick=async()=>{try{const choice=$('manual-person').value,row=choice===''?null:manualRows[Number(choice)],output={...data};
    if(needsQR(model)&&row){await cards.preparePass(row.member);output.cardPassToken=row.member.cardPassToken;}
    await exportDocument(model,output);$('single-status').textContent='Downloaded';}catch(e){$('single-status').textContent=e.message;}};
  async function save(action){
    if(busy)return;
    if(loaded<2){message('Design library unavailable. Check your connection and Firestore rules.');return;}
    const key=model.key,draftRef=doc(db,'posterCertificateDrafts',key),liveRef=doc(db,'posterCertificateModels',key);
    const payload={...copy(model),revision:crypto.randomUUID(),updatedAt:Date.now(),updatedBy:auth.currentUser.uid,status:action==='publish'?'published':'draft'};
    const expected=revision;
    try{
      assertPayloadSize(payload,'Design');busy=true;root.inert=true;
      await runTransaction(db,async tx=>{
        const draft=await tx.get(draftRef),live=await tx.get(liveRef);
        if(version(draft.data()||live.data())!==expected)throw Error('This design changed in another session. Duplicate your edits or reopen the saved design.');
        tx.set(draftRef,payload);if(action==='publish')tx.set(liveRef,payload);
        if(action==='withdraw'&&live.exists())tx.update(liveRef,{status:'draft',revision:payload.revision});
      });
      saved.set(key,payload);if(action==='publish')published.set(key,payload);if(action==='withdraw')published.delete(key);open(payload);
    }catch(e){message(e.message);}finally{busy=false;root.inert=false;}
  }
  $('save').onclick=()=>save('draft');$('publish').onclick=()=>save('publish');$('withdraw').onclick=()=>save('withdraw');
  draw();
  for(const [name,store] of [['posterCertificateDrafts',saved],['posterCertificateModels',published]]){
    let first=true;
    onSnapshot(collection(db,name),snap=>{
      store.clear();snap.forEach(d=>store.set(d.id,normalize({...d.data(),key:d.id})));
      if(first){loaded++;first=false;}
      if(loaded===2&&!dirty&&!busy){const existing=saved.get(model.key)||published.get(model.key);
        if(existing)open(existing);else if(!revision&&!selected&&!history.length&&model.name==='Classic certificate'&&!root.dataset.ready){const firstModel=saved.values().next().value||published.values().next().value;if(firstModel)open(firstModel);}
        root.dataset.ready='true';}
      library();
    },error=>message('Could not load designs. '+error.message));
  }
}
