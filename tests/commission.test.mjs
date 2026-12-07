import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commissionEstimate,commissionStats} from '../lib/analytics.ts';
const horse=(amount_usd,extra={})=>({amount_usd,rna:false,withdrawn:false,seller_commission_rate:.08,...extra});
test('8% commission on a $100,000 sale leaves $92,000 seller proceeds',()=>{
 assert.deepEqual(commissionEstimate(horse(100000)),{rate:.08,commission:8000,proceeds:92000});
});
test('RNA, withdrawn, and unreported lots never generate sold commission estimates',()=>{
 for(const h of [horse(100000,{rna:true}),horse(100000,{withdrawn:true}),horse(null)])assert.equal(commissionEstimate(h),null);
});
test('mixed rates are calculated per lot and unknown rates are excluded explicitly',()=>{
 const s=commissionStats([horse(100000),horse(200000,{seller_commission_rate:.1}),horse(50000,{seller_commission_rate:undefined}),horse(500000,{rna:true})]);
 assert.equal(s.commission,28000);assert.equal(s.proceeds,272000);assert.equal(s.median,136000);assert.equal(s.average,136000);assert.equal(s.covered,2);assert.equal(s.unknown,1);assert.equal(s.gross,300000);
});
test('empty samples, zero commission and invalid rates are handled without fabricated estimates',()=>{
 assert.equal(commissionStats([]).median,null);
 assert.equal(commissionEstimate(horse(100,{seller_commission_rate:0})).proceeds,100);
 for(const rate of [-.1,1.1,NaN,Infinity])assert.equal(commissionEstimate(horse(100,{seller_commission_rate:rate})),null);
 assert.equal(commissionEstimate(horse(100.99)).commission,8.08);
});
test('verified non-Western sales retain their rates and sources through future imports',()=>{
 const registry=JSON.parse(readFileSync(new URL('../data/sales.json',import.meta.url)));
 const manifest=JSON.parse(readFileSync(new URL('../scripts/additional_sales.json',import.meta.url)));
 for(const id of ['nrha-2026','pink-buckle-2026','ruby-buckle-2026']){
  const event=registry.find(e=>e.id===id),definition=manifest.find(e=>e.id===id);
  assert.equal(event.seller_commission_rate,.08);
  assert.match(event.seller_commission_source,/^https:\/\//);
  for(const field of ['seller_commission_rate','seller_commission_source','seller_commission_note','consignment_fee_usd'])assert.equal(event[field],definition[field]);
  assert.equal(commissionEstimate(horse(100000,{seller_commission_rate:event.seller_commission_rate})).proceeds,92000);
 }
});
