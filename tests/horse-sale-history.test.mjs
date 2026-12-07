import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {horseSaleHistory} from '../lib/analytics.ts';
const horse=(event_id,sale_year,amount_usd,extra={})=>({id:`${event_id}:1001`,hip:'1001',event_id,sale:'Test',sale_year,name:'REGISTERED HORSE',year:2024,sire:'A SIRE',dam:'A DAM',sex:'mare',amount_usd,rna:false,withdrawn:false,...extra});
test('history spans events, normalizes formatting, deduplicates IDs and orders by sale year',()=>{
 const first=horse('old',2025,25000,{name:' registered   horse ',sire:'a sire'}),latest=horse('new',2026,100000);
 const h=horseSaleHistory(latest,[latest,first,latest,horse('unrelated',2024,999,{name:'OTHER'})]);
 assert.deepEqual(h.appearances.map(h=>h.event_id),['old','new']);
 assert.equal(h.change.amount,75000);assert.equal(h.change.percent,300);
 assert.equal(h.conflicts.length,0);
});
test('RNA, withdrawn and unreported appearances remain visible but do not create sold-price returns',()=>{
 const first=horse('old',2025,25000),rna=horse('new',2026,100000,{rna:true});
 const h=horseSaleHistory(rna,[first,rna,horse('out',2024,null,{withdrawn:true}),horse('unknown',2027,null)]);
 assert.equal(h.appearances.length,4);assert.equal(h.change,null);
});
test('known year and pedigree conflicts are kept separate from matched history',()=>{
 const subject=horse('new',2026,100000),wrong=horse('old',2025,25000,{year:2023,sire:'OTHER'});
 const h=horseSaleHistory(subject,[subject,wrong]);
 assert.equal(h.appearances.length,1);assert.deepEqual(h.conflicts[0].fields,['Birth year','Sire']);assert.equal(h.change,null);
 const missing=horse('missing',2027,100,{year:null,sire:null});
 assert.equal(horseSaleHistory(missing,[missing,subject,wrong]).conflicts.length,2);
});
test('missing pedigree alone does not block a unique registered-name match',()=>{
 const subject=horse('new',2026,100000),old=horse('old',2025,20000,{year:null,sire:null,dam:null});
 assert.equal(horseSaleHistory(subject,[old,subject]).appearances.length,2);
});
test('pending identities and embryos never link by shared labels',()=>{
 for(const extra of [{name:'PENDING'},{name:'Name Pending'},{name:'EMBRYO'},{name:'A NAMED EMBRYO',lot_type:'embryo'}]){
  const subject=horse('new',2026,10000,extra);
  const history=horseSaleHistory(subject,[subject,horse('old',2025,20000,extra)]);
  assert.equal(history.identifiable,false);assert.equal(history.appearances.length,1);assert.equal(history.change,null);
 }
});
test('same-year ambiguity prevents a fabricated first-to-last price change',()=>{
 const first=horse('old-a',2025,10000),other=horse('old-b',2025,20000),latest=horse('new',2026,40000);
 assert.equal(horseSaleHistory(latest,[first,other,latest]).change,null);
 assert.equal(horseSaleHistory(first,[first,other]).change,null);
});
test('actual yearling-to-two-year-old records link without changing record IDs',()=>{
 const events=JSON.parse(readFileSync(new URL('../data/sales.json',import.meta.url)));
 const horses=events.flatMap(e=>Object.values(JSON.parse(readFileSync(new URL('../data/'+e.file,import.meta.url)))).map(h=>({...h,sale:e.series,sale_year:e.year})));
 const subject=horses.find(h=>h.id==='ncha-2026:1003');
 const h=horseSaleHistory(subject,horses);
 assert.equal(h.appearances.length,2);assert.equal(h.change.first.id,'ncha-2025:5100');assert.equal(h.change.amount,71000);
 assert.equal(subject.id,'ncha-2026:1003');
});
