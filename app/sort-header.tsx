'use client';
import {ArrowUp,ArrowDown,ArrowUpDown} from 'lucide-react';
export default function SortHeader({label,column,sort,onSort,numeric=false,className='py-3 px-3'}:{label:string;column:string;sort:string;onSort:(value:string)=>void;numeric?:boolean;className?:string}){
 const [active,direction]=sort.split(':'),selected=active===column;
 const Icon=selected?(direction==='desc'?ArrowDown:ArrowUp):ArrowUpDown;
 return <th scope="col" className={className} aria-sort={selected?(direction==='desc'?'descending':'ascending'):'none'}><button type="button" aria-label={`Sort by ${label}`} className={`inline-flex items-center gap-2 text-left whitespace-nowrap hover:text-[#dfc394] ${selected?'text-[#dfc394]':''}`} onClick={()=>onSort(`${column}:${selected?(direction==='asc'?'desc':'asc'):(numeric?'desc':'asc')}`)}>{label}<Icon size={14} aria-hidden="true" className={selected?'opacity-100':'opacity-40'}/></button></th>;
}
