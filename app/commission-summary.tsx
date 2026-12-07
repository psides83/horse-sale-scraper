import {commissionEstimate,commissionStats,money,type Horse} from '@/lib/analytics';

export function LotCommission({horse}:{horse:Horse}){
 const estimate=commissionEstimate(horse);
 if(!estimate)return null;
 return <div className="rounded-lg border border-[#514735] p-4 mt-5"><h4 className="text-sm font-medium text-[#dfc394]">Estimated seller proceeds</h4><p className="text-xl mt-2">{money(estimate.proceeds)}</p><p className="label text-xs mt-2 leading-5">{money(horse.amount_usd!)} sold price − {money(estimate.commission)} commission ({(estimate.rate*100).toLocaleString('en-US')}%). Before other fees and expenses.</p></div>;
}

export default function CommissionSummary({horses}:{horses:Horse[]}){
 const s=commissionStats(horses);
 const rates=[...new Set(horses.map(h=>h.seller_commission_rate).filter((r):r is number=>r!==undefined&&Number.isFinite(r)&&r>=0&&r<=1))];
 if(!rates.length&&!s.sold)return null;
 return <section aria-label="Seller commission analysis" className="panel p-5 sm:p-6 mt-5"><h2 className="text-lg font-semibold">Seller proceeds after commission</h2><p className="label mt-2 leading-6">{rates.length===1?`${(rates[0]*100).toLocaleString('en-US')}% seller commission`:'Sale-specific seller commission rates'} · Current filters apply · Estimates before other fees and expenses.</p><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-5 mt-5">{[{label:'Estimated commission',value:s.covered?money(s.commission):'—'},{label:'Estimated seller proceeds',value:s.covered?money(s.proceeds):'—'},{label:'Median seller proceeds',value:s.median===null?'—':money(s.median)},{label:'Average seller proceeds',value:s.average===null?'—':money(s.average)}].map(item=><div key={item.label}><p className="label">{item.label}</p><p className="text-2xl text-[#dfc394] mt-2 tabular-nums">{item.value}</p></div>)}</div><p className="label text-xs mt-4 leading-5">Based on {s.covered.toLocaleString()} sold lots with configured rates ({money(s.gross)} gross). RNA bids, withdrawals, and unreported results are excluded; no RNA fees are estimated. Market charts and price filters continue to use reported gross prices.</p>{s.unknown>0&&<p role="status" className="text-sm text-[#dfc394] mt-3">{s.unknown} sold {s.unknown===1?'lot has':'lots have'} no configured commission rate and {s.unknown===1?'is':'are'} excluded from these estimates.</p>}</section>;
}
