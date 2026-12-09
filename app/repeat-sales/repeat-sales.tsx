'use client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
import {horseKey,horseSaleHistory,money,repeatSaleGroups,status,type Horse} from '@/lib/analytics';
import type {SaleEvent} from '@/lib/sales';
import {sortRows} from '@/lib/table-sort';
import SortHeader from '../sort-header';

export default function RepeatSales({horses,events}:{horses:Horse[];events:SaleEvent[]}){
 const [query,setQuery]=useState(''),[sale,setSale]=useState(''),[year,setYear]=useState(''),[discipline,setDiscipline]=useState(''),[sort,setSort]=useState('name:asc'),[page,setPage]=useState(0);
 const all=useMemo(()=>repeatSaleGroups(horses),[horses]);
 const inScope=(h:Horse)=>(!sale||h.sale===sale)&&(!year||String(h.sale_year)===year)&&(!discipline||h.discipline===discipline);
 const matchesName=(name:string)=>name.toLowerCase().includes(query.trim().toLowerCase());
 const groups=all.groups.filter(g=>matchesName(g.name)).flatMap(g=>{
  const appearances=g.appearances.filter(inScope);
  if(new Set(appearances.map(h=>h.event_id)).size<2)return [];
  return [{...g,appearances,change:horseSaleHistory(appearances[0],appearances).change}];
 });
 const reviews=all.reviews.filter(g=>matchesName(g.name)&&g.appearances.some(inScope));
 const sorted=sortRows(groups,sort,{name:g=>g.name,count:g=>g.appearances.length,amount:g=>g.change?.amount,percent:g=>g.change?.percent});
 const maxAppearances=Math.max(2,...groups.map(g=>g.appearances.length));
 const saleName=(h:Horse)=>events.find(e=>e.id===h.event_id)?.name||h.sale;
 const signed=(value:number)=>`${value<0?'−':'+'}${money(Math.abs(value))}`;
 function reset(){setQuery('');setSale('');setYear('');setDiscipline('');setPage(0)}
 function appearance(h:Horse){return <div className="min-w-52 max-w-72 space-y-2"><p className="text-[#dfc394]">{saleName(h)} · {h.sale_year}</p><p className="label text-xs">Hip {h.hip} · {h.discipline}</p><span className={`badge badge-${status(h).toLowerCase()}`}>{status(h)}</span><p className="tabular-nums">{h.amount_usd===null?'—':money(h.amount_usd)}{status(h)==='RNA'&&<span className="label text-xs"> · unsold bid</span>}</p>{h.catalog_url&&<a href={h.catalog_url} target="_blank" rel="noreferrer" className="text-sm text-[#d9bc8b] hover:underline">Catalog entry</a>}</div>}
 return <main className="max-w-[1600px] mx-auto px-5 sm:px-9 py-8">
  <Link href="/" className="text-sm text-[#d6b67f]">Back to sale dashboard</Link>
  <p className="text-xs uppercase tracking-[.2em] text-[#c9a566] mt-9">Western performance horse sales</p>
  <h1 className="serif text-4xl sm:text-5xl mt-3">Repeat sales</h1>
  <p className="label mt-3 leading-6">Follow the same horse across sale events, including sold, RNA, withdrawn, and unreported appearances.</p>
  <section aria-label="Repeat sales filters" className="panel p-5 mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
   <label className="label">Horse name<input className="field mt-2" value={query} placeholder="Search registered name…" onChange={e=>{setQuery(e.target.value);setPage(0)}}/></label>
   <label className="label">Sale<select className="field mt-2" value={sale} onChange={e=>{setSale(e.target.value);setPage(0)}}><option value="">All sales</option>{[...new Set(events.map(e=>e.series))].sort().map(s=><option key={s}>{s}</option>)}</select></label>
   <label className="label">Year<select className="field mt-2" value={year} onChange={e=>{setYear(e.target.value);setPage(0)}}><option value="">All years</option>{[...new Set(events.map(e=>e.year))].sort().map(y=><option key={y}>{y}</option>)}</select></label>
   <label className="label">Discipline<select className="field mt-2" value={discipline} onChange={e=>{setDiscipline(e.target.value);setPage(0)}}><option value="">All disciplines</option>{[...new Set(events.map(e=>e.discipline))].sort().map(d=><option key={d}>{d}</option>)}</select></label>
   {(query||sale||year||discipline)&&<button className="text-sm text-left text-[#d6b67f]" onClick={reset}>Reset filters</button>}
  </section>
  <p className="label text-sm leading-6 mt-4">Only horses appearing in at least two distinct events within these filters are shown. Matches use registered names, ignoring case and extra spaces. Conflicting birth years or parents are separated for review; unnamed, pending, and embryo identities are excluded.</p>
  <div className="grid sm:grid-cols-3 gap-4 mt-6">{[['Repeat horses',groups.length],['Sale appearances',groups.reduce((n,g)=>n+g.appearances.length,0)],['With sold-price changes',groups.filter(g=>g.change).length]].map(([label,value])=><section key={label} className="panel p-5"><p className="label">{label}</p><p className="text-3xl mt-3 tabular-nums">{value}</p></section>)}</div>
  <section className="panel p-5 mt-6"><h2 className="text-xl font-semibold">Horses across sales</h2><p className="label text-sm leading-6 mt-2">Appearances run from earliest to latest year; order within a year is unknown. Changes compare the first and latest sold prices in this selection, excluding RNA bids and costs. A change is unavailable with fewer than two sold years, an ambiguous first or latest year, or a zero starting price.</p>
   <div className="overflow-x-auto mt-5"><table aria-label="Repeat horse sales" className="w-full text-left"><thead><tr><SortHeader column="name" label="Horse" sort={sort} onSort={setSort}/><SortHeader column="count" label="Appearances" numeric sort={sort} onSort={setSort}/>{Array.from({length:maxAppearances},(_,i)=><th key={i} scope="col" className="p-3 whitespace-nowrap">Appearance {i+1}</th>)}<SortHeader column="amount" label="Sold-price change" numeric sort={sort} onSort={setSort}/><SortHeader column="percent" label="Change %" numeric sort={sort} onSort={setSort}/></tr></thead><tbody>{sorted.slice(page*25,page*25+25).map(g=><tr key={g.key} className="border-t border-[#343842] align-top"><th scope="row" className="p-3 min-w-56 text-left font-medium"><p className="text-[#e3d8c4]">{g.name}</p><p className="label text-xs mt-2">Born {g.appearances.find(h=>h.year)?.year||'unknown'}</p><p className="label text-xs mt-2">{g.appearances.find(h=>h.sire)?.sire||'Unknown sire'} × {g.appearances.find(h=>h.dam)?.dam||'Unknown dam'}</p></th><td className="p-3">{g.appearances.length}</td>{Array.from({length:maxAppearances},(_,i)=><td key={i} className="p-3">{g.appearances[i]?appearance(g.appearances[i]):'—'}</td>)}<td className="p-3 tabular-nums whitespace-nowrap">{g.change?<><p>{signed(g.change.amount)}</p><p className="label text-xs mt-2">{g.change.first.sale_year} → {g.change.last.sale_year}</p><p className="label text-xs mt-2">{money(g.change.first.amount_usd!)} → {money(g.change.last.amount_usd!)}</p></>:'—'}</td><td className="p-3 tabular-nums">{g.change?`${g.change.percent>0?'+':''}${g.change.percent.toFixed(1)}%`:'—'}</td></tr>)}</tbody></table></div>
   {!groups.length&&<div className="text-center py-12"><h3>No repeat horses match these filters</h3><p className="label mt-2">Broaden the sale, year, or discipline selection to compare more appearances.</p><button className="button mt-4" onClick={reset}>Reset filters</button></div>}
   <div className="flex flex-wrap justify-between items-center gap-4 mt-5"><p className="label text-sm">{groups.length?`${page*25+1}–${Math.min(page*25+25,groups.length)} of ${groups.length} horses`:'0 horses'}</p><div className="flex gap-3"><button className="button" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button><button className="button" disabled={(page+1)*25>=groups.length} onClick={()=>setPage(page+1)}>Next</button></div></div>
  </section>
  {!!reviews.length&&<section className="panel p-5 mt-6"><h2 className="text-xl font-semibold">Same-name records needing review</h2><p className="label text-sm mt-2 leading-6">These names have conflicting identity details across the full collection. Compatible identities are kept separate above; records missing a conflicting field are excluded from automatic matching. Review lists retain all same-name appearances for context.</p>{reviews.map(g=><details key={g.name} className="border-t border-[#514735] mt-4 pt-4"><summary className="text-[#dfc394] cursor-pointer">{g.name} · {g.fields.join(', ')}</summary><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">{g.appearances.map(h=><div key={horseKey(h)} className="rounded-lg border border-[#514735] p-4">{appearance(h)}<p className="label text-xs leading-5 mt-3">Born {h.year||'unknown'} · {h.sire||'Unknown sire'} × {h.dam||'Unknown dam'}</p></div>)}</div></details>)}</section>}
  <footer className="label text-sm mt-8">Available catalog records only · USD · Prices are gross amounts before commission and other costs.</footer>
 </main>;
}
