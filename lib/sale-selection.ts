import type { Horse } from './analytics';
export type SaleChoice = {id:string;series:string};
export type SaleSelection = {saleIds:string[];saleMode:'single'|'combined'};
/** Missing or invalid selection always falls back to one event, never all data. */
export function selectionFromParams(params:URLSearchParams,events:SaleChoice[]):SaleSelection{
 const fallback=events.length?[events[0].id]:[];
 if(params.has('saleIds')){
  const requested=new Set((params.get('saleIds')||'').split(','));
  const valid=events.filter(e=>requested.has(e.id)).map(e=>e.id);
  const saleMode=params.get('saleMode')==='combined'?'combined':'single';
  return {saleMode,saleIds:valid.length?(saleMode==='combined'?valid:valid.slice(0,1)):fallback};
 }
 // Preserve explicitly shared selections from older versions of the app.
 const legacy=params.get('sale');
 const matches=events.filter(e=>legacy==='All sales'||e.series===legacy).map(e=>e.id);
 return matches.length?{saleMode:matches.length>1?'combined':'single',saleIds:matches}:{saleMode:'single',saleIds:fallback};
}
export function selectedSaleHorses(horses:Horse[],saleIds:string[]){
 const selected=new Set(saleIds);
 return horses.filter(h=>h.event_id!==undefined&&selected.has(h.event_id));
}
