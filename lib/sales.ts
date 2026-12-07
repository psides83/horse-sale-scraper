import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Horse } from './analytics';
export type SaleEvent = {id:string;series:string;name:string;year:number;discipline:string;source:string;file:string;last_scraped:string;seller_commission_rate?:number;consignment_fee_usd?:number;seller_commission_source?:string;seller_commission_note?:string;coverage_note?:string;coverage_status?:string;results_source?:string;refresh_status?:'active'|'complete'};
export function loadSales(){
 const directory=path.join(process.cwd(),'data');
 const events=JSON.parse(readFileSync(path.join(directory,'sales.json'),'utf8')) as SaleEvent[];
 const horses=events.flatMap(event=>{
  if(path.basename(event.file)!==event.file)throw new Error('Invalid sale data filename');
  const records=JSON.parse(readFileSync(path.join(directory,event.file),'utf8')) as Record<string,Horse>;
  return Object.values(records).map(h=>({...h,sale:event.series,event_id:event.id,sale_year:event.year,discipline:event.discipline,seller_commission_rate:event.seller_commission_rate}));
 });
 return {events,horses};
}
