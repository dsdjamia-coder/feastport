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
