import assert from 'node:assert/strict';
import { normalizePosterCertificateModel, templateAvailableOn, newDesign, eligibleDocument, awardPlaces, awardData } from '../poster-certificate-engine.js';

const legacy = normalizePosterCertificateModel({ key:'certificate', status:'published', downloadAccess:{ publicResults:true, teamLeader:false } });
assert.equal(legacy.availability.publicResults.enabled, true);
assert.equal(legacy.availability.teamLeader.enabled, false);
assert.equal(templateAvailableOn(legacy, 'publicResults'), true);
assert.deepEqual(legacy.appliesTo.participantTypes, []);
assert.equal(legacy.output.format, 'pdf');

const structured = normalizePosterCertificateModel({ key:'judge_id', status:'published', availability:{ judge:{ enabled:true, scope:'ownProfile' } } });
assert.equal(structured.downloadAccess.judge, true);
assert.equal(structured.availability.judge.scope, 'ownProfile');
assert.equal(templateAvailableOn(structured, 'judge'), true);
assert.equal(templateAvailableOn({ ...structured, status:'draft' }, 'judge'), false);

const archived = normalizePosterCertificateModel({ key:'result_card', status:'archived', availability:{ publicResults:{ enabled:true } } });
assert.equal(archived.status, 'archived');
assert.equal(templateAvailableOn(archived, 'publicResults'), false);
const custom=newDesign('Winner poster');
custom.width=1500;
assert.equal(normalizePosterCertificateModel(custom).width,1500);
assert.equal(normalizePosterCertificateModel(custom).key,custom.key);
assert.notEqual(newDesign().key,custom.key);
assert.ok(custom.layers.some(layer=>layer.source==='participantName'));

const result={eventId:'speech',places:[{label:'Second place',winners:['amy','liz'],earnedValue:8}]};
const [place]=awardPlaces(result);
assert.equal(place.position,2);
assert.equal(awardPlaces({winners:{third:'sam'}})[2].winners[0],'sam');
custom.appliesTo.positions=[2];
assert.equal(eligibleDocument(custom,'teamLeader',result,{},2,{}),false);
custom.status='published';
assert.equal(eligibleDocument(custom,'teamLeader',result,{},2,{}),true);
assert.equal(eligibleDocument(custom,'publicResults',result,{},2,{}),false);
assert.equal(eligibleDocument(custom,'teamLeader',result,{},1,{}),false);
const issued=awardData(result,{name:'Recitation'},place,'amy',{name:'Amy'},'Blue',{festName:'Festival'});
assert.equal(issued.participantName,'Amy');
assert.equal(issued.points,'8');
assert.equal(issued.certificateId,'speech-amy-2');

console.log('Poster and certificate model checks passed');

const {makeRoster,matchesDesign}=await import('../poster-certificate-roster.js');
const entries=makeRoster({
  students:[{id:'amy',name:'Amy',team:'Blue'},{id:'liz',name:'Liz',team:'Blue'}],
  participants:[{id:'linked',studentId:'amy'},{id:'guest',name:'Guest'}],
  registrations:[{id:'group',eventId:'speech',studentIds:['amy','liz'],participantIds:['linked']},{id:'repeat',studentId:'amy',eventId:'speech'}],
  events:[{id:'speech',name:'Speech',category:'Senior'}],
  results:[{id:'speech',status:'published',places:[{label:'Second',winners:['group']}]},{id:'solo',status:'published',winners:{first:'amy'}},{id:'hidden',status:'draft',winners:{first:'liz'}}]
},{},x=>x,()=>'');
assert.equal(entries.filter(r=>r.kind==='card').length,3);
assert.equal(entries.filter(r=>r.kind==='participation').length,2);
assert.equal(entries.filter(r=>r.kind==='award').length,3);
assert.equal(entries.filter(r=>r.kind==='poster'&&matchesDesign(r,custom)).length,2);
console.log('Group awards, participation, filtering and card deduplication passed');

const {designPresets,sizedDesign,printSize}=await import('../poster-certificate-engine.js');
for(const [type,presets] of Object.entries(designPresets)){
  const layouts=presets.map(name=>{
    const m=newDesign(name);
    assert.equal(m.type,type);
    const page=sizedDesign(m,type,1680,1184,8);
    assert.deepEqual(printSize(page),[210,148]);
    assert.notEqual(page.key,m.key);
    assert.ok(page.layers.every(l=>Number.isFinite(l.width)&&Number.isFinite(l.x)));
    return JSON.stringify(m.layers.map(({source,x,y,width,height})=>[source,x,y,width,height]));
  });
  assert.equal(new Set(layouts).size,presets.length);
}
assert.deepEqual(printSize({width:1400,height:700}),[297,148.5]);
console.log('Document presets, A5 print sizing and legacy PDF sizing passed');
