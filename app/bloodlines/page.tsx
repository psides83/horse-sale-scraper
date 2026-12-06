import type {Metadata} from 'next';
import {loadSales} from '@/lib/sales';
import {selectionFromParams} from '@/lib/sale-selection';
import {bloodlineKinds,BloodlineKind} from '@/lib/bloodlines';
import BloodlineProfile from './profile';
export const metadata:Metadata={title:'Bloodline profiles | Western Performance Horse Sales'};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const input=await searchParams,params=new URLSearchParams();
 for(const [key,value] of Object.entries(input))if(typeof value==='string')params.set(key,value);
 const {events,horses}=loadSales();
 const selection=selectionFromParams(params,events);
 const kind=bloodlineKinds.includes(input.kind as BloodlineKind)?input.kind as BloodlineKind:'sire';
 return <BloodlineProfile key={`${kind}:${input.name||''}:${selection.saleIds.join(',')}`} horses={horses} events={events} initialKind={kind} initialName={typeof input.name==='string'?input.name:''} initialSelection={selection}/>;
}
