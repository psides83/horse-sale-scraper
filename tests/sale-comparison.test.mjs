import test from 'node:test';
import assert from 'node:assert/strict';
import {saleComparisonMetrics,matchedSaleCohorts} from '../lib/analytics.ts';
const horse=(event_id,amount_usd,extra={})=>({id:`${event_id}:1`,hip:'1',event_id,sale:'Test',sale_year:2026,year:2025,sex:'mare',discipline:'Cutting',amount_usd,rna:false,withdrawn:false,...extra});
test('each sale keeps its own sold prices, coverage, and denominators; empty events remain visible',()=>{
 const rows=[horse('a',10000),horse('a',30000),horse('a',90000,{rna:true}),horse('a',null),horse('a',null,{withdrawn:true}),horse('b',200000)];
 const [a,b,empty]=saleComparisonMetrics(rows,['a','b','empty']);
 assert.equal(a.lots,5);assert.equal(a.median,20000);assert.equal(a.total,40000);
 assert.equal(a.clearance,2/3*100);assert.equal(a.soldShare,40);assert.equal(a.coverage,75);
 assert.equal(a.unreported,1);assert.equal(a.withdrawn,1);assert.equal(a.q25,15000);assert.equal(a.q75,25000);
 assert.equal(b.median,200000);assert.equal(b.coverage,100);
 assert.equal(empty.lots,0);assert.equal(empty.coverage,null);assert.equal(empty.soldShare,null);assert.equal(empty.q25,null);
 assert.ok(empty.bands.every(b=>b.share===null));
});
test('price-band boundaries count each sold lot once and never count RNA bids',()=>{
 const rows=[0,10000,25000,50000,100000,250000,1000000].map(p=>horse('a',p));
 rows.push(horse('a',999999,{rna:true}));
 const [a]=saleComparisonMetrics(rows,['a']);
 assert.deepEqual(a.bands.map(b=>b.count),[1,1,1,1,1,2]);
 assert.equal(a.bands.reduce((n,b)=>n+b.count,0),a.sold);
 assert.ok(Math.abs(a.bands.reduce((n,b)=>n+b.share,0)-100)<1e-9);
});
test('matched cohorts require known age, sex, discipline and sufficient sold samples on both sides',()=>{
 const rows=[horse('a',10000),horse('a',30000),horse('b',40000),horse('b',60000),horse('b',1000000,{rna:true}),horse('b',5000,{year:2024}),horse('b',7000,{discipline:'Reining'}),horse('a',999,{year:null}),horse('b',999,{year:null}),horse('a',999,{sex:null}),horse('b',999,{sex:null})];
 const matched=matchedSaleCohorts(rows,'a',['a','b'],2);
 assert.equal(matched.length,1);assert.equal(matched[0].baseSold,2);assert.equal(matched[0].sold,2);
 assert.equal(matched[0].baseMedian,20000);assert.equal(matched[0].median,50000);
 assert.equal(matched[0].difference,30000);assert.equal(matched[0].change,150);
 assert.equal(matchedSaleCohorts(rows,'a',['a','b'],3).length,0);
 assert.equal(matchedSaleCohorts(rows,'b',['a','b'],2)[0].change,-60);
});
