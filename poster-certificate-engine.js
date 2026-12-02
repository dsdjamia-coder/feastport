import {validPassToken} from './card-pass-link.js';
import qrcode from './vendor/qrcode-generator.mjs';
export const POSTER_CERTIFICATE_TEMPLATES = Object.freeze([
  { key:'result_card', type:'result_card', outputFormat:'png', name:'Result Card', file:'rslt.png', width:1125, height:1390, access:'publicResults' },
  { key:'first_winner', type:'result_card', outputFormat:'png', name:'First Winner Card', file:'fst.png', width:1125, height:1390, access:'publicResults', position:1 },
  { key:'second_winner', type:'result_card', outputFormat:'png', name:'Second Winner Card', file:'scd.png', width:1125, height:1390, access:'publicResults', position:2 },
  { key:'third_winner', type:'result_card', outputFormat:'png', name:'Third Winner Card', file:'trd.png', width:1125, height:1390, access:'publicResults', position:3 },
  { key:'certificate', type:'certificate', outputFormat:'pdf', name:'Certificate', file:'cert.png', width:3508, height:2480, access:'publicResults' },
  { key:'team_leader_id', type:'id_card', outputFormat:'png', name:'Team Leader ID', file:'lead-id.png', width:845, height:1284, access:'teamLeader' },
  { key:'judge_id', type:'id_card', outputFormat:'png', name:'Judge ID', file:'jdg-id.png', width:845, height:1284, access:'admin' },
  { key:'team_member_id', type:'id_card', outputFormat:'png', name:'Team Member ID', file:'team-id.png', width:845, height:1284, access:'teamLeader' },
  { key:'guest_id', type:'id_card', outputFormat:'png', name:'Guest ID', file:'gst-id.png', width:845, height:1284, access:'admin' },
  { key:'volunteer_id', type:'id_card', outputFormat:'png', name:'Volunteer ID', file:'vol-id.png', width:845, height:1284, access:'admin' }
]);
export const POSTER_FIELDS = Object.freeze({ festName:'Festival name', festivalLogo:'Festival logo', participantName:'Participant name', participantPhoto:'Participant photo', chestNo:'Chest number', participantType:'Participant type', teamName:'Team name', teamLogo:'Team logo', eventName:'Event name', category:'Category', gender:'Gender', position:'Position', grade:'Grade', points:'Points', certificateId:'Certificate / ID number', issueDate:'Issue date', organisation:'Organisation', designation:'Designation', duty:'Duty / department', validUntil:'Valid until', phone:'Phone', signature:'Signature', qrCode:'Verification QR' });
const dimension=(value,fallback)=>Math.max(100,Math.min(5000,Math.round(Number(value)||fallback)));
const definitionFor=key=>POSTER_CERTIFICATE_TEMPLATES.find(item=>item.key===key)||POSTER_CERTIFICATE_TEMPLATES[0];
export const POSTER_TEMPLATE_GROUPS = Object.freeze({result_card:'Result designs',certificate:'Certificates',id_card:'ID cards'});
export const POSTER_DESTINATIONS = Object.freeze({publicResults:'Public Results',teamLeader:'Team Portal',judge:'Judge Desk',publisher:'Publisher Desk',tv:'TV Display'});
const legacyAccess=(raw,def)=>({publicResults:def.access==='publicResults',teamLeader:def.access==='teamLeader',judge:false,publisher:false,tv:false,admin:true,...raw.downloadAccess});
export function normalizePosterCertificateModel(raw={}){
  const def=definitionFor(raw.key||raw.id),access=legacyAccess(raw,def);
  const scopes={publicResults:'publishedWinner',teamLeader:'ownTeam',judge:'ownProfile',admin:'all'};
  const availability={};
  for(const key of [...Object.keys(POSTER_DESTINATIONS),'admin']){
    const existing=raw.availability?.[key];
    availability[key]={enabled:key==='admin'||(existing?existing.enabled===true:access[key]===true),scope:existing?.scope||scopes[key]||'publishedResults'};
    access[key]=availability[key].enabled;
  }
  return {
    ...def,...raw,key:raw.key||raw.id||def.key,group:raw.type||def.type,
    status:['published','archived'].includes(raw.status)?raw.status:'draft',
    background:raw.background??`assets/templates/${def.file}`,
    width:dimension(raw.width,def.width),height:dimension(raw.height,def.height),
    layers:(Array.isArray(raw.layers)?raw.layers:[]).map((l,i)=>({...l,plane:l.plane==='behind'?'behind':'above',zIndex:Number(l.zIndex??i+1)})),
    appliesTo:{positions:def.position?[def.position]:[],eventIds:[],categories:[],participantTypes:[],...raw.appliesTo},
    output:{format:raw.outputFormat||def.outputFormat,fileNamePattern:'{participant}-{event}-{template}',quality:.95,...raw.output},
    availability,downloadAccess:access
  };
}
export const templateAvailableOn=(raw,destination)=>raw.status==='published'&&(
  raw.availability?.[destination]?.enabled??legacyAccess(raw,definitionFor(raw.key||raw.id))[destination]
)===true;
export const modelDimensions=raw=>{const model=normalizePosterCertificateModel(raw);return{w:model.width,h:model.height}};

export const SAMPLE = {sampleQR:true,festName:'Arts Festival',participantName:'Alex Morgan',eventName:'English Recitation',position:'FIRST PLACE',teamName:'Blue House',category:'Senior',points:'10',grade:'A',chestNo:'101',certificateId:'CERT-101',issueDate:new Date().toLocaleDateString('en-GB')};
export function layerFor(model,type,source='staticText'){
  return {id:crypto.randomUUID(),type,source,value:type==='text'?'Your text':'',x:model.width*.2,y:model.height*.4,width:model.width*.6,height:model.height*(type==='text'?.12:.2),rotation:0,zIndex:model.layers.length+1,plane:'above',visible:true,locked:false,style:{fontFamily:'Georgia',fontSize:Math.round(model.width*.04),fontWeight:600,textAlign:'center',color:'#15364b'}};
}
export function newDesign(preset='Classic certificate'){
  const poster=preset==='Winner poster',modern=preset==='Modern certificate';
  const model=normalizePosterCertificateModel({key:crypto.randomUUID(),name:preset,type:poster?'result_card':'certificate',width:poster?1080:1680,height:poster?1350:1188,background:'',paper:poster?'#16233b':modern?'#faf8f4':'#fffcf4',outputFormat:poster?'png':'pdf',downloadAccess:{teamLeader:true,publicResults:false}});
  const ink=poster?'#ffffff':modern?'#382348':'#163d4a',accent=modern?'#a34d75':'#b88939';
  function add(type,source,value,x,y,w,h,size,color,font='Georgia'){
    const l=layerFor(model,type,source);
    Object.assign(l,{value,x:x*model.width,y:y*model.height,width:w*model.width,height:h*model.height});
    Object.assign(l.style,{fontFamily:font,fontSize:size*model.width,color});
    model.layers.push(l);
  }
  if(preset!=='Blank'){
    add('shape','','',modern?0:.06,modern?0:.08,modern?.035:.88,modern?1:.008,0,accent);
    add('text','festName','',.10,.12,.80,.08,.029,ink,'Arial');
    add('text','staticText',poster?'FESTIVAL WINNER':modern?'Award of Excellence':'Certificate of Achievement',.07,.24,.86,.15,poster?.082:.058,ink);
    add('text','participantName','',.07,.43,.86,.16,.071,ink);
    add('text','position','',.15,.62,.70,.07,.029,accent,'Arial');
    add('text','eventName','',.1,.71,.8,.10,.039,ink);
    add('text','teamName','',.12,.86,.76,.055,.022,ink,'Arial');
  }
  return model;
}

const imageCache=new Map();
function loadImage(url){
  if(!url||!(/^(data:image\/(png|jpeg|gif|webp);base64,|https:\/\/|assets\/templates\/[\w-]+\.png$)/i.test(url)))return Promise.resolve(null);
  if(!imageCache.has(url)){
    const image=new Image();image.crossOrigin='anonymous';
    imageCache.set(url,new Promise(resolve=>{image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=url;}));
    if(imageCache.size>64)imageCache.delete(imageCache.keys().next().value);
  }
  return imageCache.get(url);
}
function paintImage(ctx,image,w,h,fit){
  const scale=(fit==='contain'?Math.min:Math.max)(w/image.width,h/image.height);
  const width=image.width*scale,height=image.height*scale;
  ctx.drawImage(image,(w-width)/2,(h-height)/2,width,height);
}
function paintText(ctx,text,w,h,s){
  const size=Math.max(1,Number(s.fontSize)||30),line=size*(Number(s.lineHeight)||1.15);
  ctx.font=`${s.fontWeight||700} ${size}px "${s.fontFamily||'Inter'}",sans-serif`;
  ctx.fillStyle=s.color||'#111827';ctx.textAlign=s.textAlign||'center';ctx.textBaseline='middle';
  const lines=[];
  for(const paragraph of String(text).split('\n')){
    let row='';
    for(const word of paragraph.split(/\s+/)){
      const next=row?row+' '+word:word;
      if(row&&ctx.measureText(next).width>w){lines.push(row);row=word;}else row=next;
    }
    lines.push(row);
  }
  const x=ctx.textAlign==='left'?0:ctx.textAlign==='right'?w:w/2;
  lines.forEach((row,i)=>ctx.fillText(row,x,(h-(lines.length-1)*line)/2+i*line,w));
}
const qrImages = new Map();
export function verificationLink(data) {
  if (validPassToken.test(data.cardPassToken)) {
    const url = new URL('card.html', location.href);
    url.hash = data.cardPassToken;
    return url.href;
  }
  return data.sampleQR ? 'Sample QR' : '';
}
function verificationImage(data) {
  const link = verificationLink(data);
  if (!link) return null;
  if (!qrImages.has(link)) {
    const code = qrcode(0, 'M');
    code.addData(link);
    code.make();
    qrImages.set(link, code.createDataURL(6, 24));
    if (qrImages.size > 64) qrImages.delete(qrImages.keys().next().value);
  }
  return qrImages.get(link);
}
export const needsQR = model => model.layers.some(l => l.visible !== false && l.source === 'qrCode');
export function checkRecipient(model, data) {
  if (needsQR(model) && !validPassToken.test(data.cardPassToken)) throw Error('Select a recipient with an issued card pass to export a verification QR.');
}
const paintVersions=new WeakMap();
export async function paintDocument(canvas,raw,data,scale=1){
  const version=(paintVersions.get(canvas)||0)+1;paintVersions.set(canvas,version);
  const m=normalizePosterCertificateModel(raw),layers=m.layers.filter(l=>l.visible!==false).sort((a,b)=>a.zIndex-b.zIndex);
  const value=l=>l.source==='staticText'?l.value:(data[l.source]||l.value||'');
  const [background,images]=await Promise.all([loadImage(m.background),Promise.all(layers.map(l=>l.type==='image'?loadImage(l.source==='qrCode'?verificationImage(data):value(l)):null))]);
  if(paintVersions.get(canvas)!==version)return canvas;
  canvas.width=Math.max(1,Math.round(m.width*scale));canvas.height=Math.max(1,Math.round(m.height*scale));
  const ctx=canvas.getContext('2d');ctx.scale(canvas.width/m.width,canvas.height/m.height);ctx.fillStyle=m.paper||'#fff';ctx.fillRect(0,0,m.width,m.height);
  function draw(l){
    const w=l.width||100,h=l.height||40,s=l.style||{};
    ctx.save();ctx.translate(l.x+w/2,l.y+h/2);ctx.rotate((l.rotation||0)*Math.PI/180);ctx.translate(-w/2,-h/2);
    ctx.globalAlpha=l.opacity??1;ctx.beginPath();
    if(l.shape==='circle')ctx.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);
    else ctx.roundRect(0,0,w,h,Math.max(0,Number(l.radius)||0));
    ctx.clip();
    if(l.type==='shape'){ctx.fillStyle=s.color||'#244560';ctx.fill();}
    else if(l.type==='image'){const image=images[layers.indexOf(l)];if(image)paintImage(ctx,image,w,h,l.source==='qrCode'?'contain':l.objectFit);
      else if(l.source==='qrCode'){ctx.fillStyle='#e2e8f0';ctx.fillRect(0,0,w,h);paintText(ctx,l.source==='qrCode'?'Card pass required':POSTER_FIELDS[l.source]||'Image',w,h,{fontSize:Math.min(w/10,h/4),color:'#475569'});}}
    else paintText(ctx,value(l),w,h,s);
    if(l.border?.width){ctx.strokeStyle=l.border.color||'#fff';ctx.lineWidth=2*l.border.width;ctx.stroke();}
    ctx.restore();
  }
  layers.filter(l=>l.plane==='behind').forEach(draw);
  if(background)paintImage(ctx,background,m.width,m.height,'cover');
  layers.filter(l=>l.plane!=='behind').forEach(draw);
  return canvas;
}
export function renderPosterCertificate(container,raw,data={}){
  const m=normalizePosterCertificateModel(raw),canvas=container.querySelector('canvas')||document.createElement('canvas');
  canvas.style.cssText='width:100%;height:100%;display:block';container.style.aspectRatio=m.width+'/'+m.height;
  if(canvas.parentNode!==container)container.replaceChildren(canvas);
  const scale=Math.min(1,Math.max(1,container.clientWidth)*(window.devicePixelRatio||1)/m.width);
  return paintDocument(canvas,m,data,scale);
}
let pdfLibrary;
export async function pdfWriter(){
  if(!window.jspdf?.jsPDF){
    if(!pdfLibrary)pdfLibrary=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';script.onload=resolve;script.onerror=()=>reject(new Error('PDF library could not load. Please retry.'));document.head.append(script);
    }).catch(error=>{pdfLibrary=null;throw error;});
    await pdfLibrary;
  }
  return window.jspdf.jsPDF;
}
export async function exportDocument(raw,data){
  checkRecipient(raw,data);
  const m=normalizePosterCertificateModel(raw),format=m.output.format,canvas=await paintDocument(document.createElement('canvas'),m,data);
  const parts={template:m.name,participant:data.participantName,event:data.eventName,timestamp:Date.now()};
  const filename=(m.output.fileNamePattern||'{template}').replace(/\{(template|participant|event|timestamp)\}/g,(_,k)=>parts[k]||'').replace(/[\\/:*?"<>|]/g,'-').trim()||'Document';
  if(format==='pdf'){
    const PDF=await pdfWriter(),pdf=new PDF({orientation:m.width>m.height?'landscape':'portrait',unit:'mm',format:[m.width*297/Math.max(m.width,m.height),m.height*297/Math.max(m.width,m.height)]});
    pdf.addImage(canvas.toDataURL('image/jpeg',m.output.quality),'JPEG',0,0,pdf.internal.pageSize.getWidth(),pdf.internal.pageSize.getHeight());pdf.save(filename+'.pdf');return;
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',m.output.quality));
  if(!blob)throw new Error('Image generation failed.');
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename+'.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}

export function awardPlaces(result){
  const places=result.places?.length?result.places:['first','second','third'].map((key,i)=>({label:['First','Second','Third'][i],winners:[result.winners?.[key]].flat().filter(Boolean),value:result.points?.[key]}));
  return places.map((place,i)=>{
    const rank=[/\b(first|1st)\b/i,/\b(second|2nd)\b/i,/\b(third|3rd)\b/i].findIndex(pattern=>pattern.test(place.label));
    return {...place,position:rank<0?i+1:rank+1};
  });
}
export function eligibleDocument(raw,destination,result,event,position,person){
  const a=raw.appliesTo||{},positions=a.positions??(definitionFor(raw.key||raw.id).position?[definitionFor(raw.key||raw.id).position]:[]);
  return templateAvailableOn(raw,destination)&&(!positions.length||positions.includes(position))&&(!a.eventIds?.length||a.eventIds.includes(result.eventId))&&(!a.categories?.length||a.categories.includes(event?.category||result.category))&&(!a.participantTypes?.length||a.participantTypes.includes(person?.participantType||'student'));
}
export function awardData(result,event,place,winner,person,team,branding){
  const details={...result.winnerDetails?.[winner],...person};
  return {...details,...branding,participantName:details.name||details.fullName||team||winner,participantPhoto:details.photoData||details.photoUrl||'',participantType:details.participantType||'student',teamName:team,category:event?.category||result.category||details.category||'',gender:event?.gender||result.gender||details.gender||'',eventName:event?.name||result.eventName||'',position:String(place.label||'Place '+place.position).toUpperCase(),points:String(place.earnedValue??place.value??''),certificateId:[result.eventId,winner,place.position].join('-'),issueDate:new Date().toLocaleDateString('en-GB')};
}
