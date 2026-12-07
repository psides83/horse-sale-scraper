import type {Metadata} from 'next';
import {loadSales} from '@/lib/sales';
import {selectionFromParams} from '@/lib/sale-selection';
import Profile from '../bloodlines/profile';
export const metadata:Metadata={title:'Consignor profiles | Western Performance Horse Sales'};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const input=await searchParams,params=new URLSearchParams();
 for(const [key,value] of Object.entries(input))if(typeof value==='string')params.set(key,value);
 const {events,horses}=loadSales(),selection=selectionFromParams(params,events);
 const name=typeof input.name==='string'?input.name:'';
 return <Profile key={`consignor:${name}:${selection.saleIds.join(',')}`} horses={horses} events={events} initialKind="consignor" initialName={name} initialSelection={selection}/>;
}
