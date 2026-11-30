import {labels,initialLayout,loadLayout,preset,bounds,layerStyle,resizeLayer} from './tv-layout.js';
const byId=id=>document.getElementById(id);
export function createStudio(onChange,preview,saveLayout,notify){
  const stage=byId('studio-stage'),overlay=byId('studio-overlay'),frame=byId('studio-frame');
  let layout=initialLayout(),library=[],scene='dashboard',page=1,selected='officialLatest',sample=false;
  let undo=[],redo=[],dragKey=null,gesture=null,frameReady=false;
  const items=()=>layout[scene],current=()=>items().find(item=>item.key===selected);
  function checkpoint(){undo.push(structuredClone(layout));if(undo.length>50)undo.shift();redo=[];}
  let syncId=0;
  function sync(){
    if(!frameReady||syncId)return;
    syncId=requestAnimationFrame(()=>{syncId=0;if(frameReady)frame.contentWindow.postMessage({...preview(),type:'tv-studio',layout,scene,page,sample},location.origin);});
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data!=='tv-preview-ready')return;
    frameReady=true;sync();
  });
  new ResizeObserver(()=>{frame.style.transform='scale('+stage.clientWidth/1280+')';}).observe(stage);
  function boxes(){
    overlay.replaceChildren();
    items().forEach((item,i)=>{
      if(!item.visible||(item.page&&item.page!==page))return;
      const box=document.createElement('div');box.dataset.key=item.key;box.className='studio-box';box.style.cssText=layerStyle(item,i);
      if(item.key===selected){
        box.classList.add('selected');
        if(!item.locked)for(const dir of ['nw','n','ne','e','se','s','sw','w']){
          const handle=document.createElement('i');handle.dataset.handle=dir;box.append(handle);
        }
      }
      overlay.append(box);
    });
  }
  function paint(){
    const item=current();
    byId('studio-page').hidden=scene!=='dashboard';byId('studio-page').value=page;
    byId('studio-layers').innerHTML=items().map(l=>`<div draggable="true" data-key="${l.key}" class="layer-row ${selected===l.key?'active':''}">
      <button data-action="select">${labels[l.key]}</button><button data-action="visible" aria-label="Toggle ${labels[l.key]} visibility" aria-pressed="${l.visible}">${l.visible?'◉':'○'}</button><button data-action="lock" aria-label="Lock ${labels[l.key]}" aria-pressed="${l.locked}">${l.locked?'🔒':'–'}</button></div>`).reverse().join('');
    for(const field of ['x','y','w','h']){const input=byId('layer-'+field);input.value=item[field];input.disabled=item.locked;}
    byId('layer-reset').disabled=byId('studio-fit').disabled=item.locked;
    byId('layer-aspect').checked=item.aspect;byId('layer-aspect').disabled=item.locked;
    byId('layer-page').parentElement.hidden=scene!=='dashboard';byId('layer-page').value=item.page;
    byId('layer-title').textContent=labels[selected];
    byId('studio-undo').disabled=!undo.length;byId('studio-redo').disabled=!redo.length;
    boxes();sync();
  }
  function choose(key){selected=key;if(current().page)page=current().page;paint();}
  function change(fn){checkpoint();fn();paint();onChange();}
  function reorder(key,index){const list=items(),i=list.findIndex(l=>l.key===key);if(index<0||index>=list.length||i===index)return;change(()=>list.splice(index,0,list.splice(i,1)[0]));}
  const list=byId('studio-layers');
  list.onclick=e=>{const row=e.target.closest('[data-key]');if(!row)return;choose(row.dataset.key);const action=e.target.dataset.action;
    if(action==='visible'||action==='lock')change(()=>{const field=action==='lock'?'locked':'visible';current()[field]=!current()[field];});};
  list.ondragstart=e=>{dragKey=e.target.closest('[data-key]')?.dataset.key;e.dataTransfer.setData('text/plain',dragKey);};
  list.ondragover=e=>e.preventDefault();
  list.ondrop=e=>{e.preventDefault();const target=e.target.closest('[data-key]');if(target&&dragKey)reorder(dragKey,items().findIndex(l=>l.key===target.dataset.key));dragKey=null;};
  overlay.onpointerdown=e=>{
    const box=e.target.closest('[data-key]');if(!box)return;
    const dir=e.target.dataset.handle;choose(box.dataset.key);if(current().locked)return;
    gesture={x:e.clientX,y:e.clientY,original:{...current()},dir,changed:false};
    overlay.setPointerCapture(e.pointerId);e.preventDefault();
  };
  overlay.onpointermove=e=>{
    if(!gesture)return;const a=gesture.original,d=gesture.dir,rect=overlay.getBoundingClientRect();
    const dx=(e.clientX-gesture.x)*100/rect.width,dy=(e.clientY-gesture.y)*100/rect.height;
    if(!gesture.changed){if(Math.abs(dx)+Math.abs(dy)<.2)return;checkpoint();gesture.changed=true;}
    const item=current();Object.assign(item,a);
    if(!d){item.x+=dx;item.y+=dy;}else Object.assign(item,resizeLayer(a,d,dx,dy));
    bounds(item);paint();
  };
  overlay.onpointerup=overlay.onpointercancel=()=>{if(gesture?.changed)onChange();gesture=null;};
  byId('studio-scene').onchange=e=>{scene=e.target.value;selected=items()[0].key;paint();};
  byId('studio-page').onchange=e=>{page=Number(e.target.value);paint();};
  byId('studio-sample').onchange=e=>{sample=e.target.checked;sync();};
  for(const field of ['x','y','w','h'])byId('layer-'+field).onchange=e=>change(()=>{
    const item=current(),n=Number(e.target.value);
    if(field==='w'||field==='h')Object.assign(item,resizeLayer(item,field==='w'?'e':'s',n-item.w,n-item.h));
    else{item[field]=n;bounds(item);}
  });
  byId('layer-aspect').onchange=e=>change(()=>current().aspect=e.target.checked);
  byId('layer-page').onchange=e=>change(()=>{current().page=Number(e.target.value);if(current().page)page=current().page;});
  byId('layer-forward').onclick=()=>reorder(selected,items().indexOf(current())+1);
  byId('layer-back').onclick=()=>reorder(selected,items().indexOf(current())-1);
  byId('layer-reset').onclick=()=>{if(!current().locked)change(()=>Object.assign(current(),initialLayout()[scene].find(l=>l.key===selected)));};
  byId('studio-fit').onclick=()=>{if(!current().locked)change(()=>Object.assign(current(),{x:0,y:0,w:100,h:100}));};
  function history(from,to){if(!from.length)return;to.push(layout);layout=from.pop();paint();onChange();}
  byId('studio-undo').onclick=()=>history(undo,redo);byId('studio-redo').onclick=()=>history(redo,undo);
  function menu(){
    const select=byId('studio-template');select.replaceChildren(new Option('Choose layout…',''));
    for(const name of ['Balanced dashboard','Results focus','Media + ticker'])select.add(new Option(name,name));
    library.forEach((entry,i)=>select.add(new Option(entry.name,String(i))));
  }
  byId('studio-template').onchange=e=>{const v=e.target.value;if(!v)return;change(()=>{layout=/^\d+$/.test(v)?loadLayout(library[Number(v)].layout):preset(v);});e.target.value='';};
  byId('studio-store').onclick=async event=>{
    const input=byId('layout-name'),name=input.value.trim(),button=event.currentTarget;
    if(!name){input.focus();return;}
    button.disabled=true;
    try{library=await saveLayout({name,layout:structuredClone(layout)});menu();input.value='';}
    catch(error){notify('Could not save layout. '+error.message);}
    finally{button.disabled=false;}
  };
  return {get layout(){return layout;},load(control,config){
    layout=loadLayout(control.layout,config,control);library=Array.isArray(control.layouts)?control.layouts:[];menu();paint();
  },show(active){if(active){if(!frame.hasAttribute('src'))frame.src='tv.html?preview=1';paint();}else{frameReady=false;frame.removeAttribute('src');}}};
}
