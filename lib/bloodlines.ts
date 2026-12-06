import type {Horse} from './analytics';
export const bloodlineKinds=['sire','dam','dam_sire'] as const;
export type BloodlineKind=typeof bloodlineKinds[number];
export const bloodlineLabel=(kind:BloodlineKind)=>kind==='dam_sire'?'Dam’s sire':kind==='dam'?'Dam':'Sire';
export const normalizeBloodline=(value:string)=>value.trim().replace(/\s+/g,' ').toUpperCase();
export function bloodlineLots(horses:Horse[],kind:BloodlineKind,name:string){
 const normalized=normalizeBloodline(name);
 return normalized?horses.filter(h=>h[kind]&&normalizeBloodline(h[kind]!)===normalized):[];
}
export function bloodlineUrl(kind:BloodlineKind,name:string,saleIds:string[],saleMode:string){
 const params=new URLSearchParams({kind,name,saleIds:saleIds.join(','),saleMode});
 return `/bloodlines?${params.toString()}`;
}
