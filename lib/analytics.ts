export type Horse = {id:string; hip:string; sale:string; event_id?:string; sale_year?:number; discipline?:string; lot_type?:'embryo'; replacement_note?:string; seller_commission_rate?:number; name:string|null; consignor:string|null; catalog_url:string|null; description:string|null; year:number|null; color:string|null; sex:string|null; pedigree:string|null; sire:string|null; dam:string|null; dam_sire:string|null; sale_result:string|null; amount_usd:number|null; rna:boolean; withdrawn:boolean; card_text:string};
export const status=(h:Horse)=>h.withdrawn?'Withdrawn':h.rna?'RNA':h.amount_usd!==null?'Sold':'Unreported';
export const age=(h:Horse)=>h.lot_type==='embryo'||h.name?.toUpperCase()==='EMBRYO'?'Embryo':h.year===null?'Unknown':h.year>(h.sale_year??2026)?'Unknown':String((h.sale_year??2026)-h.year);
export const money=(v:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
export const compact=(v:number)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(v);
export function stats(horses:Horse[]){ const sold=horses.filter(h=>status(h)==='Sold'); const prices=sold.map(h=>h.amount_usd!).sort((a,b)=>a-b); const total=prices.reduce((a,b)=>a+b,0); const rna=horses.filter(h=>status(h)==='RNA').length; return {sold:sold.length,rna,total,average:prices.length?total/prices.length:0,median:prices.length?(prices[Math.floor((prices.length-1)/2)]+prices[Math.floor(prices.length/2)])/2:0,top:prices.at(-1)||0,clearance:sold.length+rna?sold.length/(sold.length+rna)*100:0,reported:sold.length+rna}; }
export function groups(horses:Horse[],key:(h:Horse)=>string){const map=new Map<string,Horse[]>(); for(const h of horses){const k=key(h);map.set(k,[...(map.get(k)||[]),h]);}return [...map].map(([name,rows])=>({name,lots:rows.length,...stats(rows)}));}

// Migrated IDs equal the previous browser keys; legacy in-memory rows still work.
export const horseKey=(h:Horse)=>h.hip?h.id:`${h.event_id||`${h.sale}-${h.sale_year??2026}`}:${h.id}`;
export function outlierIds(horses:Horse[]){
 const prices=horses.filter(h=>status(h)==='Sold').map(h=>h.amount_usd!).sort((a,b)=>a-b);
 if(prices.length<4)return new Set<string>();
 const quantile=(p:number)=>{const i=(prices.length-1)*p,lo=Math.floor(i);return prices[lo]+(prices[Math.ceil(i)]-prices[lo])*(i-lo)};
 const q1=quantile(.25),q3=quantile(.75),iqr=q3-q1;
 return new Set(horses.filter(h=>status(h)==='Sold'&&(h.amount_usd!>q3+1.5*iqr||h.amount_usd!<q1-1.5*iqr)).map(horseKey));
}

/** Compare against other sold lots in the same event, sale year, age, and sex. */
export function peersFor(horse:Horse,horses:Horse[]){
 const a=age(horse);
 if(a==='Unknown'||a==='Embryo'||!horse.sex)return [];
 return horses.filter(h=>horseKey(h)!==horseKey(horse)&&status(h)==='Sold'&&
  (horse.event_id?h.event_id===horse.event_id:h.sale===horse.sale)&&
  (h.sale_year??2026)===(horse.sale_year??2026)&&h.discipline===horse.discipline&&age(h)===a&&h.sex===horse.sex);
}
export function cohortGroups(horses:Horse[]){
 return groups(horses,h=>`${h.sale} · ${h.sale_year??2026} · age ${age(h)} · ${h.sex||'unknown sex'}`);
}

export type ComparableCriteria={age:boolean;sex:boolean;sire:boolean;discipline:boolean;year:boolean};
export type ComparableResult='reported'|'sold'|'all';
export const exactComparableCriteria:ComparableCriteria={age:true,sex:true,sire:true,discipline:true,year:true};
const normalizedTrait=(value:string|null|undefined)=>value?.trim().replace(/\s+/g,' ').toUpperCase()||null;
export function comparableTraits(subject:Horse,candidate:Horse):ComparableCriteria{
 const sameKnown=(a:string|null|undefined,b:string|null|undefined)=>!!normalizedTrait(a)&&normalizedTrait(a)===normalizedTrait(b);
 const subjectAge=age(subject),candidateAge=age(candidate);
 return {
  age:/^\d+$/.test(subjectAge)&&subjectAge===candidateAge,
  sex:sameKnown(subject.sex,candidate.sex),
  sire:sameKnown(subject.sire,candidate.sire),
  discipline:sameKnown(subject.discipline,candidate.discipline),
  year:subject.sale_year!==undefined&&subject.sale_year===candidate.sale_year,
 };
}
export function comparableCandidates(subject:Horse,horses:Horse[],criteria:ComparableCriteria=exactComparableCriteria,result:ComparableResult='reported'){
 const subjectName=normalizedTrait(subject.name);
 if(!subjectName||subjectName==='EMBRYO'||age(subject)==='Embryo')return [];
 return horses.filter(h=>{
  // A repeat sale of the reference horse is history, not a comparable horse.
  if(horseKey(h)===horseKey(subject)||normalizedTrait(h.name)===subjectName||!h.name||age(h)==='Embryo'||h.withdrawn)return false;
  if(result==='sold'&&status(h)!=='Sold')return false;
  if(result==='reported'&&!['Sold','RNA'].includes(status(h)))return false;
  const matches=comparableTraits(subject,h);
  return (Object.keys(criteria) as (keyof ComparableCriteria)[]).every(k=>!criteria[k]||matches[k]);
 }).map(h=>{const matches=comparableTraits(subject,h);return {horse:h,matches,score:Object.values(matches).filter(Boolean).length}})
 .sort((a,b)=>b.score-a.score||horseKey(a.horse).localeCompare(horseKey(b.horse),undefined,{numeric:true}));
}

/** Estimates apply only to completed sales with an explicitly configured rate. */
export function commissionEstimate(h:Horse){
 const rate=h.seller_commission_rate;
 if(status(h)!=='Sold'||rate===undefined||!Number.isFinite(rate)||rate<0||rate>1)return null;
 const commission=Math.round(h.amount_usd!*rate*100)/100;
 return {rate,commission,proceeds:Math.round((h.amount_usd!-commission)*100)/100};
}
export function commissionStats(horses:Horse[]){
 const sold=horses.filter(h=>status(h)==='Sold');
 const covered=sold.flatMap(h=>{const estimate=commissionEstimate(h);return estimate?[{horse:h,...estimate}]:[]});
 const proceeds=covered.map(h=>h.proceeds).sort((a,b)=>a-b);
 const total=proceeds.reduce((a,b)=>a+b,0);
 return {sold:sold.length,covered:covered.length,unknown:sold.length-covered.length,gross:covered.reduce((a,h)=>a+h.horse.amount_usd!,0),commission:covered.reduce((a,h)=>a+h.commission,0),proceeds:total,average:proceeds.length?total/proceeds.length:null,median:proceeds.length?(proceeds[Math.floor((proceeds.length-1)/2)]+proceeds[Math.floor(proceeds.length/2)])/2:null};
}
