const labels=['First','Second','Third'];
const rankPatterns=[/\b(first|1st|one)\b/i,/\b(second|2nd|two)\b/i,/\b(third|3rd|three)\b/i];
export function resultPlaces(result){
  if(result.places?.length)return result.places.map((p,i)=>({
    label:p.label||labels[i]||'Position '+(i+1),winners:p.winners||[],value:p.earnedValue??p.value??0
  }));
  return labels.map(label=>{
    const key=label.toLowerCase(),value=result.winners?.[key];
    return {label,winners:Array.isArray(value)?value:[value].filter(Boolean),value:result.points?.[key]||0};
  }).filter(p=>p.winners.length);
}
export function podiumPlace(places,rank){
  const known=places.find(p=>rankPatterns[rank-1].test(p.label));
  if(known)return known;
  const fallback=places[rank-1];
  return fallback&&!rankPatterns.some(pattern=>pattern.test(fallback.label))?fallback:undefined;
}
export const revealOrder=places=>[3,2,1].map(rank=>podiumPlace(places,rank)).filter(Boolean);
export function queueSeconds(results,timing){
  return results.reduce((total,result)=>total+timing.programmeIntroSeconds+timing.resultSeconds+
    revealOrder(resultPlaces(result)).reduce((seconds,p)=>seconds+p.winners.length*timing.revealSeconds,0),0);
}
