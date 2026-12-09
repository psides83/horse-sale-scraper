import type {Metadata} from 'next';
import {loadSales} from '@/lib/sales';
import RepeatSales from './repeat-sales';

export const metadata:Metadata={title:'Repeat sales | Western Performance Horse Sales'};
export default function Page(){
 const {horses,events}=loadSales();
 return <RepeatSales horses={horses} events={events}/>;
}
