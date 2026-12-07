import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {age,status,stats,horseKey,outlierIds} from '../lib/analytics.ts';
const horse=(overrides={})=>({id:'1',sale:'Test',sale_year:2026,name:'EXAMPLE',year:2025,amount_usd:10000,rna:false,withdrawn:false,...overrides});
test('calendar age follows each sale year, with embryos separate',()=>{assert.equal(age(horse()),'1');assert.equal(age(horse({sale_year:2027})),'2');assert.equal(age(horse({name:'EMBRYO',year:2027})),'Embryo');assert.equal(age(horse({year:null})),'Unknown')});
test('reported outcomes exclude missing prices and RNA from sold totals',()=>{const rows=[horse({rna:true,amount_usd:500000}),horse({withdrawn:true}),horse({amount_usd:null}),horse({amount_usd:200000})];const s=stats(rows);assert.equal(status(rows[0]),'RNA');assert.equal(status(rows[1]),'Withdrawn');assert.equal(status(rows[2]),'Unreported');assert.equal(s.total,200000);assert.equal(s.sold,1);assert.equal(s.rna,1);assert.equal(s.clearance,50);assert.equal(s.median,200000)});
test('median is robust while average includes extreme prices',()=>{const s=stats([10,20,30,1000].map((n,i)=>horse({id:String(i),amount_usd:n})));assert.equal(s.median,25);assert.equal(s.average,265)});
test('outliers are flagged, never removed from statistics',()=>{const rows=[10,20,30,40,50,1000].map((n,i)=>horse({id:String(i),amount_usd:n}));assert.deepEqual([...outlierIds(rows)],[horseKey(rows[5])]);assert.equal(stats(rows).sold,6);assert.equal(outlierIds(rows.slice(0,3)).size,0)});
test('identical hips in different events or years remain distinct',()=>{assert.notEqual(horseKey(horse()),horseKey(horse({sale_year:2027})));assert.notEqual(horseKey(horse({event_id:'other-event'})),horseKey(horse()))});
test('empty groups return finite zero values',()=>{for(const v of Object.values(stats([])))assert.equal(v,0)});
test('all registered datasets have valid identities and clean pedigree fields',()=>{const events=JSON.parse(readFileSync(new URL('../data/sales.json',import.meta.url)));const keys=new Set();for(const event of events){const records=JSON.parse(readFileSync(new URL('../data/'+event.file,import.meta.url)));assert.ok(Object.keys(records).length);for(const [id,h]of Object.entries(records)){assert.equal(id,h.id);assert.equal(h.event_id,event.id);assert.equal(h.id,`${event.id}:${h.hip}`);assert.match(h.hip,/^\d+[A-Za-z]?$/);const k=horseKey({...h,event_id:event.id});assert.ok(!keys.has(k));keys.add(k);if(h.withdrawn)continue;assert.ok(h.sire);assert.ok(!h.sire.includes('Hip '));assert.ok(h.year<=event.year+1);}}});

test('source-marked foals in utero are embryos even when their birth year is the sale year',()=>{assert.equal(age(horse({name:'Foal In Utero/Some Dam',year:2026,lot_type:'embryo'})),'Embryo')});

test('persisted record IDs retain existing favorite and comparison keys',()=>{const legacy=horse({id:'1001',event_id:'ncha-2025',sale_year:2025});const migrated={...legacy,id:'ncha-2025:1001',hip:'1001'};assert.equal(horseKey(migrated),horseKey(legacy));assert.equal(horseKey(migrated),migrated.id)});
