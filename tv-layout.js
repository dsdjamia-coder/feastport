// Coordinates are percentages of the complete broadcast frame, including its margins.
export const sceneNames = {dashboard:'Dashboard', reveal:'Winner reveal', podium:'Final podium'};
export const labels = {
  logo:'Festival logo',name:'Festival name',subtitle:'Subtitle',clock:'Clock',ticker:'Ticker',
  officialLatest:'Latest result',leaderboard:'Team standings',recentResults:'Recent results',
  announcements:'Announcement',media:'Media wall',event:'Programme',winner:'Winner',
  first:'First place',second:'Second place',third:'Third place'
};
const layer=(key,x,y,w,h,page=0)=>({key,x,y,w,h,page,visible:true,locked:false,aspect:key==='logo'});
export function initialLayout(config={},control={}){
  const show={...config.show,...control.content},sections={...config.sections,...control.sections};
  const cards=['officialLatest','leaderboard','recentResults','announcements','media'];
  const dashboard=[layer('logo',2,2,5,9),layer('name',8,2,66,6),layer('subtitle',8,8,66,4),layer('clock',80,3,18,7),layer('ticker',2,91,96,7)];
  const order=k=>Number(sections[k]?.order)||cards.indexOf(k)+6;
  cards.sort((a,b)=>order(a)-order(b)).forEach((key,i)=>{
    dashboard.push(layer(key,i%2?63:2,15,i%2?35:59,73,1+Math.floor(i/2)));
  });
  dashboard.forEach(item=>{
    item.visible=show[item.key]!==false&&sections[item.key]?.visible!==false&&(!['officialLatest','recentResults'].includes(item.key)||show.results!==false);
  });
  dashboard.sort((a,b)=>(sections[a.key]?.order||0)-(sections[b.key]?.order||0));
  return {dashboard,reveal:[layer('event',10,7,80,16),layer('winner',15,25,70,68)],
    podium:[layer('event',5,5,90,18),layer('second',2,34,31,59),layer('third',67,34,31,59),layer('first',34,26,32,67)]};
}
export const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function bounds(item){
  item.w=clamp(Number(item.w)||4,4,100);item.h=clamp(Number(item.h)||4,4,100);
  item.x=clamp(Number(item.x)||0,0,100-item.w);item.y=clamp(Number(item.y)||0,0,100-item.h);
  for(const field of ['x','y','w','h'])item[field]=Math.round(item[field]*100)/100;
  return item;
}
export function loadLayout(saved,config,control){
  const base=initialLayout(config,control);
  for(const scene of Object.keys(base)){
    if(!Array.isArray(saved?.[scene]))continue;
    const defaults=new Map(base[scene].map(item=>[item.key,item])),items=[];
    for(const value of saved[scene]){
      const item=defaults.get(value?.key);
      if(!item)continue;
      items.push(bounds({...item,...value,page:clamp(Math.round(value.page)||0,0,3)}));
      defaults.delete(item.key);
    }
    base[scene]=[...items,...defaults.values()];
  }
  return base;
}
export function preset(name){
  const layout=initialLayout();
  if(name==='Balanced dashboard')return layout;
  const focus=name==='Results focus'?'officialLatest':'media';
  for(const item of layout.dashboard){
    item.visible=['logo','name','clock','ticker',focus].includes(item.key);
    if(item.key===focus)Object.assign(item,{x:2,y:14,w:96,h:75,page:1});
  }
  return layout;
}
export function layerStyle(item,index){
  return `left:${item.x}%;top:${item.y}%;width:${item.w}%;height:${item.h}%;z-index:${index+1}`;
}
export const timingDefaults={programmeIntroSeconds:6,revealSeconds:5,resultSeconds:8,slideSeconds:10};
export const timings=values=>Object.fromEntries(Object.entries(timingDefaults).map(([key,value])=>[key,clamp(Math.round(Number(values?.[key]))||value,1,300)]));

export function resizeLayer(original,direction,dx,dy){
  const west=direction.includes('w'),north=direction.includes('n');
  const horizontal=west||direction.includes('e'),vertical=north||direction.includes('s');
  const maxW=west?original.x+original.w:100-original.x;
  const maxH=north?original.y+original.h:100-original.y;
  let w=original.w+(horizontal?(west?-dx:dx):0);
  let h=original.h+(vertical?(north?-dy:dy):0);
  if(original.aspect){
    const factor=clamp(horizontal?w/original.w:h/original.h,Math.max(4/original.w,4/original.h),Math.min(maxW/original.w,maxH/original.h));
    w=original.w*factor;h=original.h*factor;
  }else{w=clamp(w,4,maxW);h=clamp(h,4,maxH);}
  return bounds({...original,w,h,x:west?original.x+original.w-w:original.x,y:north?original.y+original.h-h:original.y});
}
