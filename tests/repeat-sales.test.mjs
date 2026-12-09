import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repeatSaleGroups} from '../lib/analytics.ts';

const horse=(id,year,extra={})=>({id,hip:id,event_id:id,sale:'Test',sale_year:year,name:'A HORSE',year:2023,sire:'SIRE',dam:'DAM',amount_usd:10000,rna:false,withdrawn:false,...extra});

test('groups normalized registered names once and includes all outcomes',()=>{
 const rows=[horse('a',2024),horse('b',2025,{name:' a  horse ',rna:true,amount_usd:40000}),horse('c',2026,{amount_usd:null,withdrawn:true}),horse('d',2027,{amount_usd:null})];
 const result=repeatSaleGroups([...rows,rows[0]]);
 assert.equal(result.groups.length,1);
 assert.equal(result.groups[0].appearances.length,4);
 assert.equal(result.groups[0].change,null);
});

test('requires separate events and excludes unidentified lots',()=>{
 assert.equal(repeatSaleGroups([horse('a',2024),horse('b',2024,{event_id:'a'})]).groups.length,0);
 for(const name of ['UNNAMED','PENDING','EMBRYO',null]){
  assert.equal(repeatSaleGroups([horse('a',2024,{name}),horse('b',2025,{name})]).groups.length,0);
 }
});

test('conflicting identities stay disjoint and incomplete records cannot bridge them',()=>{
 const rows=[horse('a',2024),horse('b',2025),horse('c',2024,{year:2022}),horse('d',2026,{year:2022}),horse('e',2027,{year:null})];
 const result=repeatSaleGroups(rows);
 assert.equal(result.groups.length,2);
 assert.deepEqual(result.groups.map(g=>g.appearances.map(h=>h.id)),[['a','b'],['c','d']]);
 assert.equal(result.reviews.length,1);
 assert.deepEqual(result.reviews[0].fields,['Birth year']);
 assert.equal(result.reviews[0].appearances.length,5);
 assert.deepEqual(repeatSaleGroups([...rows].reverse()).groups.map(g=>g.appearances.map(h=>h.id)).sort(),[['a','b'],['c','d']]);
});

test('missing details match when there is no known conflict and sold changes ignore RNA',()=>{
 const result=repeatSaleGroups([horse('a',2024,{sire:null,year:null}),horse('b',2025,{rna:true,amount_usd:200000}),horse('c',2026,{amount_usd:30000})]);
 assert.equal(result.groups.length,1);
 assert.equal(result.groups[0].change.amount,20000);
 assert.equal(result.groups[0].change.percent,200);
 const ambiguous=repeatSaleGroups([horse('a',2024),horse('b',2024),horse('c',2026)]);
 assert.equal(ambiguous.groups[0].change,null);
});

test('real data includes the documented NCHA repeat horse with its sold-price change',()=>{
 const events=JSON.parse(readFileSync(new URL('../data/sales.json',import.meta.url)));
 const horses=events.flatMap(e=>Object.values(JSON.parse(readFileSync(new URL('../data/'+e.file,import.meta.url)))).map(h=>({...h,sale:e.series,event_id:e.id,sale_year:e.year})));
 const result=repeatSaleGroups(horses);
 const group=result.groups.find(g=>g.appearances.some(h=>h.id==='ncha-2026:1003'));
 assert.ok(group);
 assert.equal(group.change.amount,71000);
 assert.equal(new Set(result.groups.flatMap(g=>g.appearances.map(h=>h.id))).size,result.groups.reduce((n,g)=>n+g.appearances.length,0));
});
