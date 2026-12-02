import {newDesign,SAMPLE,designPresets,sizedDesign,renderPosterCertificate} from './poster-certificate-engine.js';

const sizes={
  certificate:[['A4',297,210],['A5',210,148]],
  result_card:[['Portrait · 1080 × 1350',1080,1350,'px'],['Square · 1080 × 1080',1080,1080,'px'],['A3',297,420],['A4',210,297]],
  id_card:[['Studio card',90,130],['Badge · CR80',54,85.6]]
};
export function setupDesign($,library,create,cards){
  let sources=[],choice=0,unit='mm';
  const kind=()=>$('kind').value;
  function dimensions(){
    const w=$('page-w').valueAsNumber,h=$('page-h').valueAsNumber;
    const density=unit==='px'?96/25.4:Math.min(8,5000/Math.max(w,h));
    const pixels=v=>Math.round(unit==='px'?v:v*density);
    if(![w,h].every(v=>Number.isFinite(v)&&v>0&&pixels(v)>=100&&pixels(v)<=5000))return null;
    return [pixels(w),pixels(h),density];
  }
  function thumbnails(){
    const values=dimensions(),host=$('choices');host.replaceChildren();
    $('create').disabled=!values||!sources.length;
    $('page-info').textContent=values?values[0]+' × '+values[1]+' px':'Choose dimensions between 100 and 5000 output pixels.';
    if(!values){$('selected-proof').replaceChildren();return;}
    function proof(){
      const source=sources[choice];
      renderPosterCertificate($('selected-proof'),sizedDesign(source,kind(),...values),SAMPLE);
    }
    proof();
    sources.forEach((m,i)=>{
      const b=document.createElement('button'),thumb=document.createElement('span'),name=document.createElement('span');
      b.type='button';b.setAttribute('aria-pressed',String(i===choice));thumb.className='pc-thumb';name.textContent=m.name;
      b.append(thumb,name);host.append(b);
      renderPosterCertificate(thumb,sizedDesign(m,kind(),...values),SAMPLE);
      b.onclick=()=>{choice=i;proof();for(const [j,button] of Array.from(host.children).entries())button.setAttribute('aria-pressed',String(i===j));};
    });
  }
  function page(){
    const key=$('size').value,custom=key==='custom',size=sizes[kind()][Number(key)];
    if(!custom){
      let [,w,h,u]=size;
      if(kind()==='id_card'&&key==='0'){const tmpl=cards.design({participantType:'student'},'current',new Map());w=tmpl.cardW||90;h=tmpl.cardH||130;}
      unit=u||'mm';
      if(($('orientation').value==='portrait')!==(h>w))[w,h]=[h,w];
      $('page-w').value=w;$('page-h').value=h;
    }
    for(const [id,label] of [['w','Width'],['h','Height']]){
      $('page-'+id).readOnly=!custom;$(id+'-label').firstChild.textContent=label+' ('+unit+')';
    }
    thumbnails();
  }
  $('orientation').onchange=()=>{
    if($('size').value==='custom'){const w=$('page-w'),h=$('page-h');[w.value,h.value]=[h.value,w.value];}
    page();
  };
  $('page-w').oninput=$('page-h').oninput=()=>{
    $('orientation').value=$('page-w').valueAsNumber>$('page-h').valueAsNumber?'landscape':'portrait';thumbnails();
  };
  $('kind').onchange=()=>{
    const k=kind();$('page-step').hidden=!k;$('create').disabled=!k;
    if(!k){$('page-info').textContent='';return;}
    choice=0;sources=[...designPresets[k].map(p=>newDesign(p)),...library().filter(m=>m.type===k),newDesign('Blank')];
    $('size').replaceChildren(...sizes[k].map(([label],i)=>new Option(label,i)),new Option('Custom','custom'));
    $('orientation').value=k==='certificate'?'landscape':'portrait';$('native').hidden=k!=='id_card';page();
  };
  $('size').onchange=page;
  $('native').onclick=()=>{$('setup').close();document.getElementById('nav-id-studio').click();};
  $('create').onclick=()=>{const values=dimensions();if(values&&create(sizedDesign(sources[choice],kind(),...values)))$('setup').close();};
  return ()=>{$('kind').value='';$('kind').onchange();$('setup').showModal();};
}
