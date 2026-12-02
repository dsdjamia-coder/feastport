import {db,auth} from './firebase-config.js';
import {collection,doc,getDocs,getDoc,query,where,onSnapshot,runTransaction} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import {POSTER_FIELDS,SAMPLE,newDesign,layerFor,normalizePosterCertificateModel as normalize,renderPosterCertificate,exportDocument,awardPlaces,awardData} from './poster-certificate-engine.js';
import {validateImageFile,compressImageFile,assertPayloadSize} from './image-upload.js';

const $=name=>document.getElementById('pc-'+name);
const imageFields=['festivalLogo','participantPhoto','teamLogo','signature','qrCode'];
const copy=structuredClone;
let initialized=false;
export function initPosterCertificateAdmin(){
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
    model=normalize(copy(raw));selected='';dirty=false;history=[];future=[];
    revision=version(saved.get(model.key)||published.get(model.key));draw();
  }
  function canLeave(){return !dirty||confirm('Discard unsaved design changes?');}
  function library(){
    const designs=new Map([...published,...saved,[model.key,model]]);
    $('library').replaceChildren(...[...designs.values()].map(m=>new Option(m.name,m.key)));
    $('library').value=model.key;
  }
  function artwork(){
    $('board').style.aspectRatio=model.width+'/'+model.height;
    $('board').style.setProperty('--pc-max',Math.round(65*model.width/model.height)+'vh');
    renderPosterCertificate($('art'),model,data);
    const preview=$('preview').checked;
    $('handles').hidden=preview;
    $('handles').replaceChildren();
    if(preview)return;
    for(const l of ordered().filter(l=>l.visible!==false)){
      const box=document.createElement('div');box.className='pc-object'+(l.id===selected?' selected':'');box.dataset.id=l.id;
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
  function list(){
    $('layers').replaceChildren(...ordered().reverse().map(l=>{
      const row=document.createElement('div');row.className='pc-row'+(l.id===selected?' active':'');row.dataset.id=l.id;row.draggable=true;
      const name=POSTER_FIELDS[l.source]||l.value?.slice(0,50)||l.type;
      row.append(button(name,name,()=>{selected=l.id;draw();}),button(l.visible===false?'○':'◉','Toggle visibility',()=>change(()=>l.visible=l.visible===false)),button(l.locked?'🔒':'–',l.locked?'Unlock layer':'Lock layer',()=>change(()=>l.locked=!l.locked)));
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
    if(l.type!=='text')field(host,'Shape',l.shape||'square',v=>set('shape',v),{options:[['square','Rectangle'],['circle','Ellipse']]});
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
  function add(type){
    change(()=>{const l=layerFor(model,type,type==='image'?'participantPhoto':'staticText');if(type==='image')l.value='';model.layers.push(l);selected=l.id;});
  }
  for(const type of ['text','image','shape'])$(type).onclick=()=>add(type);
  $('remove').onclick=()=>change(()=>{model.layers=model.layers.filter(l=>l.id!==selected);selected='';});
  $('clone').onclick=()=>change(()=>{const l=copy(layer());l.id=crypto.randomUUID();l.x+=10;l.y+=10;l.zIndex=Math.max(0,...model.layers.map(l=>l.zIndex))+1;model.layers.push(l);selected=l.id;});
  $('handles').onpointerdown=e=>{
    const el=e.target.closest('[data-id]');selected=el?.dataset.id||'';const l=layer();draw();
    if(!l||l.locked)return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:copy(l),mode:e.target.dataset.mode||'move',changed:false};
    $('handles').setPointerCapture(e.pointerId);e.preventDefault();
  };
  $('handles').onpointermove=e=>{
    if(!gesture||gesture.id!==e.pointerId)return;const g=gesture,rect=$('board').getBoundingClientRect(),l=layer();
    const dx=(e.clientX-g.x)*model.width/rect.width,dy=(e.clientY-g.y)*model.height/rect.height;
    if(!g.changed){if(Math.abs(dx)+Math.abs(dy)<2)return;checkpoint();g.changed=true;dirty=true;}
    if(g.mode==='move'){l.x=Math.round(g.start.x+dx);l.y=Math.round(g.start.y+dy);}
    else if(g.mode==='resize'){l.width=Math.max(8,Math.round(g.start.width+dx));l.height=Math.max(8,Math.round(g.start.height+dy));}
    else{const cx=rect.left+(l.x+l.width/2)*rect.width/model.width,cy=rect.top+(l.y+l.height/2)*rect.height/model.height;
      l.rotation=Math.round((g.start.rotation||0)+(Math.atan2(e.clientY-cy,e.clientX-cx)-Math.atan2(g.y-cy,g.x-cx))*180/Math.PI);}
    if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;artwork();});
  };
  $('handles').onpointerup=$('handles').onpointercancel=()=>{gesture=null;draw();};
  function restore(from,to){if(from.length){to.push(copy(model));model=from.pop();dirty=true;draw();}}
  $('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
  $('preview').onchange=artwork;
  $('new').onclick=()=>{if(canLeave())open(newDesign($('preset').value));};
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
  let awards=[],recipientRequest=0;
  $('fetch-awards').onclick=async()=>{
    const btn=$('fetch-awards');btn.disabled=true;
    try{
      const snap=await getDocs(query(collection(db,'results'),where('status','==','published')));
      awards=snap.docs.flatMap(d=>{
        const result={...d.data(),eventId:d.id};
        return awardPlaces(result).flatMap(place=>(place.winners||[]).map(winner=>({result,place,winner})));
      });
      $('award').replaceChildren(new Option('Sample / manual entry',''),...awards.map(({result,place,winner},i)=>
        new Option([result.eventName||result.eventId,place.label,result.winnerDetails?.[winner]?.name||winner].join(' · '),i)));
      message(awards.length?'Choose a published award':'No published awards yet');
    }catch(e){message(e.message);}finally{btn.disabled=false;}
  };
  $('award').onchange=async()=>{
    const request=++recipientRequest,choice=$('award').value;
    try{
      let values=SAMPLE;
      if(choice!==''){
        const {result,place,winner}=awards[Number(choice)];
        const [event,person,brand]=await Promise.all([getDoc(doc(db,'events',result.eventId)),
          getDoc(doc(db,result.type==='Group'?'registrations':'students',winner)),getDoc(doc(db,'settings','home_config'))]);
        const profile={...result.winnerDetails?.[winner],...person.data()},branding=brand.data()||{};
        values=awardData(result,event.data(),place,winner,profile,profile.team||'',{festName:[branding.festName1,branding.festName2].filter(Boolean).join(' '),festivalLogo:branding.logoUrl||''});
      }
      if(request!==recipientRequest)return;
      for(const key of Object.keys(data))delete data[key];Object.assign(data,values);
      previewInputs.forEach((input,key)=>input.value=data[key]??'');artwork();
    }catch(e){message(e.message);}
  };
  $('download').onclick=async()=>{try{await exportDocument(model,data);}catch(e){message(e.message);}};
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
