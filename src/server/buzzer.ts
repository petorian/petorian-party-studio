/** Orden uitsluitend op monotone serverontvangsttijd; gelijke tijden behouden ontvangstvolgorde. */
export function buzzerOrder(buzzes:Map<string,number>){
 const ordered=[...buzzes].sort((a,b)=>a[1]-b[1]);
 const first=ordered[0]?.[1]??0;
 return ordered.map(([id,at],index)=>({id,position:index+1,offsetMs:at-first}));
}
export function nextBuzzerGroup(buzzes:Map<string,number>,judged:Set<string>,windowMs:number){
 const eligible=buzzerOrder(buzzes).filter(p=>!judged.has(p.id));
 const first=eligible[0]?.offsetMs??0;
 return eligible.filter(p=>p.offsetMs-first<=windowMs).map(p=>p.id);
}
