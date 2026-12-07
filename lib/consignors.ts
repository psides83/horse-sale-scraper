import type {Horse} from './analytics';
/** Normalize formatting only; agents and clients remain separate catalog identities. */
export const normalizeConsignor=(name:string)=>name.trim().replace(/\s+/g,' ').toUpperCase();
export function consignorLots(horses:Horse[],name:string){
 const normalized=normalizeConsignor(name);
 return normalized?horses.filter(h=>h.consignor&&normalizeConsignor(h.consignor)===normalized):[];
}
export function consignorUrl(name:string,saleIds:string[],saleMode:string){
 return `/consignors?${new URLSearchParams({name,saleIds:saleIds.join(','),saleMode})}`;
}
