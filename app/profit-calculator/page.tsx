import type {Metadata} from 'next';
import {loadSales} from '@/lib/sales';
import Calculator from './calculator';
export const metadata:Metadata={title:'Horse Profit Calculator | Western Performance Horse Sales',description:'Plan itemized horse costs, sale fees, break-even prices, and profitability scenarios.'};
export default function Page(){const {events,horses}=loadSales();const compactHorses=horses.map(h=>({id:h.id,hip:h.hip,event_id:h.event_id,sale:h.sale,sale_year:h.sale_year,discipline:h.discipline,lot_type:h.lot_type,name:h.name,year:h.year,sex:h.sex,sire:h.sire,dam:h.dam,dam_sire:h.dam_sire,consignor:h.consignor,amount_usd:h.amount_usd,rna:h.rna,withdrawn:h.withdrawn,color:h.color,description:h.description,pedigree:h.pedigree,catalog_url:h.catalog_url,sale_result:h.sale_result,card_text:''}));return <Calculator events={events} horses={compactHorses}/>}
