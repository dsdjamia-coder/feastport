import {awardPlaces,awardData} from './poster-certificate-engine.js';

export const kinds={award:'Award certificate',participation:'Participation certificate',poster:'Winner poster',card:'ID card'};
export function makeRoster({students,participants,registrations,events,results},branding,teamLabel,teamLogo){
  const members=[...students.map(s=>({...s,cardCollection:'students'})),...participants.filter(p=>!p.studentId).map(p=>({...p,cardCollection:'participants'}))];
  const byId=new Map(members.map(m=>[m.id,m])),eventById=new Map(events.map(e=>[e.id,e])),regById=new Map(registrations.map(r=>[r.id,r]));
  const aliases=new Map(participants.filter(p=>p.studentId).map(p=>[p.id,p.studentId]));
  const slots=new Map();
  for(const reg of registrations){
    if(reg.slotIndex==null)continue;
    const key=JSON.stringify([reg.eventId,String(reg.slotIndex)]);
    slots.set(key,slots.has(key)?null:reg);
  }
  function people(reg){
    const ids=[...(reg.studentIds||[]),...(reg.participantIds||[]),reg.studentId,reg.participantId].filter(Boolean);
    if(!ids.length&&reg.chestNo){
      const matches=members.filter(p=>String(p.chestNo||'')===String(reg.chestNo)&&(!reg.team||p.team===reg.team));
      return matches.length===1?matches:[];
    }
    return [...new Set(ids.map(id=>byId.get(id)||byId.get(aliases.get(id))).filter(Boolean))];
  }
  const rows=[],seen=new Set();
  function add(kind,m,event={},result={},place={}){
    const key=JSON.stringify([kind,m.cardCollection,m.id,event.id,place.position]);
    if(seen.has(key))return;
    seen.add(key);
    m.photo ||= m.photoData||m.photoUrl||'';
    const data=awardData(result,event,place,m.id,m,teamLabel(m.team),branding);
    if(!place.position)data.position='';
    if(!event.id)data.eventName='';
    data.teamLogo=teamLogo(m.team);data.participantPhoto=m.photo;
    data.organisation=m.institution||m.institutionName||m.organisation||m.school||m.details?.institution||m.details?.organisation||m.details?.school||branding.organisation||'';
    data.certificateId=[kind,event.id,m.id,place.position].filter(Boolean).join('-');
    rows.push({key,kind,member:m,event,place,data});
  }
  for(const m of members)add('card',m);
  for(const reg of registrations){const event=eventById.get(reg.eventId)||{id:reg.eventId,name:reg.eventName};for(const m of people(reg))add('participation',m,event);}
  for(const result of results){
    if(result.status!=='published')continue;
    const event=eventById.get(result.eventId||result.id)||{id:result.eventId||result.id,name:result.eventName,category:result.category};
    for(const place of awardPlaces(result))for(const winner of place.winners||[]){
      const id=typeof winner==='string'?winner:winner.id||winner.studentId;
      const reg=regById.get(id)||slots.get(JSON.stringify([event.id,String(id)])),member=byId.get(id)||byId.get(aliases.get(id));
      const recipients=member?[member]:reg?people(reg):[];
      if(!recipients.length)recipients.push({id,name:result.winnerDetails?.[id]?.name||reg?.team||id,team:reg?.team||result.winnerDetails?.[id]?.team,cardCollection:'unresolved'});
      for(const m of recipients)for(const kind of ['award','poster'])add(kind,m,event,result,place);
    }
  }
  return rows;
}
export function matchesDesign(row,design){
  const a=design?.appliesTo||{},allows=(list,value)=>!list?.length||list.includes(value);
  return allows(a.positions,row.place.position)&&allows(a.eventIds,row.event.id)&&allows(a.categories,row.data.category)&&allows(a.participantTypes,row.data.participantType);
}
