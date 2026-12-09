export type Horse = {id:string; hip:string; sale:string; event_id?:string; sale_year?:number; discipline?:string; lot_type?:'embryo'; replacement_note?:string; seller_commission_rate?:number; name:string|null; consignor:string|null; catalog_url:string|null; description:string|null; year:number|null; color:string|null; sex:string|null; pedigree:string|null; sire:string|null; dam:string|null; dam_sire:string|null; sale_result:string|null; amount_usd:number|null; rna:boolean; withdrawn:boolean; card_text:string};
export const status=(h:Horse)=>h.withdrawn?'Withdrawn':h.rna?'RNA':h.amount_usd!==null?'Sold':'Unreported';
export const age=(h:Horse)=>h.lot_type==='embryo'||h.name?.toUpperCase()==='EMBRYO'?'Embryo':h.year===null?'Unknown':h.year>(h.sale_year??2026)?'Unknown':String((h.sale_year??2026)-h.year);
export const money=(v:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v);
export const compact=(v:number)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(v);
export function stats(horses:Horse[]){ const sold=horses.filter(h=>status(h)==='Sold'); const prices=sold.map(h=>h.amount_usd!).sort((a,b)=>a-b); const total=prices.reduce((a,b)=>a+b,0); const rna=horses.filter(h=>status(h)==='RNA').length; return {sold:sold.length,rna,total,average:prices.length?total/prices.length:0,median:prices.length?(prices[Math.floor((prices.length-1)/2)]+prices[Math.floor(prices.length/2)])/2:0,top:prices.at(-1)||0,clearance:sold.length+rna?sold.length/(sold.length+rna)*100:0,reported:sold.length+rna}; }
/** Formatting is presentation; name identity never depends on capitalization. */
export const normalizeName=(value:string|null|undefined)=>value?.trim().replace(/\s+/g,' ').toUpperCase()||'';
export const namesMatch=(a:string|null|undefined,b:string|null|undefined)=>!!normalizeName(a)&&normalizeName(a)===normalizeName(b);
export function uniqueNames(values:(string|null|undefined)[]){const map=new Map<string,string>();for(const value of values){const key=normalizeName(value);if(key&&!map.has(key))map.set(key,value!.trim().replace(/\s+/g,' '))}return [...map.values()].sort((a,b)=>a.localeCompare(b));}
export function groups(horses:Horse[],key:(h:Horse)=>string){const map=new Map<string,{name:string;rows:Horse[]}>();for(const h of horses){const label=key(h).trim().replace(/\s+/g,' '),k=normalizeName(label);let group=map.get(k);if(!group){group={name:label,rows:[]};map.set(k,group)}group.rows.push(h)}return [...map.values()].map(({name,rows})=>({name,lots:rows.length,...stats(rows)}));}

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

export const comparisonPriceBands=[{label:'Under $10k',low:0,high:10000},{label:'$10k–25k',low:10000,high:25000},{label:'$25k–50k',low:25000,high:50000},{label:'$50k–100k',low:50000,high:100000},{label:'$100k–250k',low:100000,high:250000},{label:'$250k+',low:250000,high:Infinity}];
/** Keep empty selected events visible; every denominator belongs to that event. */
export function saleComparisonMetrics(horses:Horse[],eventIds:string[]){
 return eventIds.map(eventId=>{
  const rows=horses.filter(h=>h.event_id===eventId),summary=stats(rows);
  const prices=rows.filter(h=>status(h)==='Sold').map(h=>h.amount_usd!).sort((a,b)=>a-b);
  const quartile=(p:number)=>{if(!prices.length)return null;const i=(prices.length-1)*p,lo=Math.floor(i);return prices[lo]+(prices[Math.ceil(i)]-prices[lo])*(i-lo)};
  const withdrawn=rows.filter(h=>h.withdrawn).length,unreported=rows.filter(h=>status(h)==='Unreported').length;
  return {eventId,lots:rows.length,...summary,withdrawn,unreported,q25:quartile(.25),q75:quartile(.75),
   soldShare:rows.length?summary.sold/rows.length*100:null,
   coverage:rows.length-withdrawn?summary.reported/(rows.length-withdrawn)*100:null,
   bands:comparisonPriceBands.map(b=>{const count=prices.filter(p=>p>=b.low&&p<b.high).length;return {count,share:prices.length?count/prices.length*100:null}})};
 });
}
/** Descriptive shared cohorts; never present catalog mix differences as a price effect. */
export function matchedSaleCohorts(horses:Horse[],referenceId:string,eventIds:string[],minimum:number){
 const cohort=(h:Horse)=>{const a=age(h);return /^\d+$/.test(a)&&h.sex&&h.discipline?JSON.stringify([a,h.sex,h.discipline]):null};
 const indexed=new Map<string,Map<string,Horse[]>>();
 for(const horse of horses){
  const key=cohort(horse);if(!key||!horse.event_id)continue;
  let event=indexed.get(horse.event_id);if(!event){event=new Map();indexed.set(horse.event_id,event)}
  const rows=event.get(key)||[];rows.push(horse);event.set(key,rows);
 }
 const reference=indexed.get(referenceId)||new Map<string,Horse[]>();
 const summaries=new Map([...reference].map(([key,rows])=>[key,stats(rows)]));
 const threshold=Math.max(1,Math.floor(minimum)||1);
 return eventIds.filter(id=>id!==referenceId).flatMap(eventId=>[...summaries].flatMap(([key,base])=>{
  const other=stats(indexed.get(eventId)?.get(key)||[]);
  if(base.sold<threshold||other.sold<threshold)return [];
  const [age,sex,discipline]=JSON.parse(key) as string[];
  return [{eventId,age,sex,discipline,baseSold:base.sold,sold:other.sold,baseMedian:base.median,median:other.median,
   difference:other.median-base.median,change:base.median?(other.median/base.median-1)*100:null}];
 }));
}

const registeredName=(name:string|null|undefined)=>name?.trim().replace(/\s+/g,' ').toUpperCase()||'';
/** Build disjoint histories before filtering so missing details cannot bridge conflicting identities. */
export function repeatSaleGroups(horses:Horse[]){
 const names=new Map<string,Horse[]>();
 for(const h of new Map(horses.map(h=>[horseKey(h),h])).values()){
  if(!horseSaleHistory(h,[h]).identifiable)continue;
  const key=normalizeName(h.name),rows=names.get(key)||[];rows.push(h);names.set(key,rows);
 }
 const groups: {key:string;name:string;appearances:Horse[];change:ReturnType<typeof horseSaleHistory>['change']}[]=[];
 const reviews:{name:string;appearances:Horse[];fields:string[]}[]=[];
 for(const [name,rows] of names){
  if(new Set(rows.map(h=>h.event_id||`${h.sale}-${h.sale_year}`)).size<2)continue;
  const value=(h:Horse,f:'year'|'sire'|'dam')=>f==='year'?String(h.year??''):normalizeName(h[f]);
  const conflicts=(['year','sire','dam'] as const).filter(f=>new Set(rows.map(h=>value(h,f)).filter(Boolean)).size>1);
  if(conflicts.length)reviews.push({name,appearances:rows,fields:conflicts.map(f=>f==='year'?'Birth year':f==='sire'?'Sire':'Dam')});
  const identities=new Map<string,Horse[]>();
  for(const h of rows){
   if(conflicts.some(f=>!value(h,f)))continue;
   const key=JSON.stringify(conflicts.map(f=>value(h,f))),matches=identities.get(key)||[];
   matches.push(h);identities.set(key,matches);
  }
  for(const [identity,matches] of identities){
   if(new Set(matches.map(h=>h.event_id||`${h.sale}-${h.sale_year}`)).size<2)continue;
   const history=horseSaleHistory(matches[0],matches);
   groups.push({key:`${name}:${identity}`,name,appearances:history.appearances,change:history.change});
  }
 }
 return {groups,reviews};
}
export function horseSaleHistory(subject:Horse,horses:Horse[]){
 const name=registeredName(subject.name);
 const identifiable=name&&!/^(?:(?:NAME\s+)?PENDING\b|UNNAMED\b|UNKNOWN$|EMBRYO\b|FOAL IN UTERO\b)/.test(name)&&age(subject)!=='Embryo';
 if(!identifiable)return {identifiable:false,appearances:[subject],conflicts:[] as {horse:Horse;fields:string[]}[],change:null};
 const byId=new Map(horses.filter(h=>registeredName(h.name)===name&&age(h)!=='Embryo').map(h=>[horseKey(h),h]));
 byId.set(horseKey(subject),subject);
 const candidates=[...byId.values()];
 const fields=['year','sire','dam'] as const;
 const normalized=(h:Horse,field:typeof fields[number])=>field==='year'?(h.year===null?'':String(h.year)):registeredName(h[field]);
 const inconsistent=new Set(fields.filter(field=>new Set(candidates.map(h=>normalized(h,field)).filter(Boolean)).size>1));
 const conflicts:{horse:Horse;fields:string[]}[]=[];
 const appearances=candidates.filter(h=>{
  if(horseKey(h)===horseKey(subject))return true;
  const disagreement=fields.filter(field=>{
   const a=normalized(subject,field),b=normalized(h,field);
   return a&&b?a!==b:!a&&inconsistent.has(field);
  });
  if(disagreement.length){conflicts.push({horse:h,fields:disagreement.map(f=>f==='year'?'Birth year':f==='sire'?'Sire':'Dam')});return false}
  return true;
 }).sort((a,b)=>(a.sale_year??Infinity)-(b.sale_year??Infinity)||horseKey(a).localeCompare(horseKey(b),undefined,{numeric:true}));
 const sold=appearances.filter(h=>status(h)==='Sold'&&h.sale_year!==undefined);
 const first=sold[0],last=sold.at(-1);
 // A year alone cannot establish the order of two sales within that year.
 const change=first&&last&&first.sale_year!<last.sale_year!&&first.amount_usd!>0&&
  sold.filter(h=>h.sale_year===first.sale_year).length===1&&sold.filter(h=>h.sale_year===last.sale_year).length===1?
  {first,last,amount:last.amount_usd!-first.amount_usd!,percent:(last.amount_usd!/first.amount_usd!-1)*100}:null;
 return {identifiable:true,appearances,conflicts,change};
}
