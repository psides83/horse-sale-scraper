import test from 'node:test';
import assert from 'node:assert/strict';
import {profitProjection,salePriceForReturn,maximumPurchasePrice} from '../lib/profit-calculator.ts';
const input={purchasePrice:20000,items:[{id:'board',name:'Board',amount:500,quantity:12,unit:'month'},{id:'feed',name:'Feed',amount:150,quantity:12,unit:'month'},{id:'training',name:'Training',amount:1000,quantity:6,unit:'month'},{id:'farrier',name:'Farrier',amount:150,quantity:8,unit:'visit'},{id:'vet',name:'Veterinary',amount:1000,quantity:1,unit:'item'}],consignmentFee:750,commissionRate:.08,salePrice:50000};
test('itemized recurring and per-visit costs are included exactly once',()=>{
 const r=profitProjection(input);
 assert.equal(r.operatingCosts,16000);assert.equal(r.invested,36750);
 assert.equal(r.commission,4000);assert.equal(r.proceeds,45250);assert.equal(r.profit,9250);assert.equal(r.totalCosts,40750);
 assert.equal(r.roi,9250/36750*100);
 assert.equal(r.itemized.find(i=>i.id==='farrier').total,1200);
});
test('break-even and target-return prices solve the actual commission-adjusted projection',()=>{
 const r=profitProjection(input);
 assert.ok(Math.abs(profitProjection({...input,salePrice:r.breakEven}).profit)<1e-8);
 const target=salePriceForReturn(r.invested,.08,20);
 assert.ok(Math.abs(profitProjection({...input,salePrice:target}).roi-20)<1e-8);
 const purchase=maximumPurchasePrice(50000,r.operatingCosts+750,.08,20);
 assert.ok(Math.abs(profitProjection({...input,purchasePrice:purchase}).roi-20)<1e-8);
});
test('losses and impossible purchase targets are not hidden',()=>{
 assert.ok(profitProjection({...input,salePrice:10000}).profit<0);
 assert.ok(maximumPurchasePrice(1000,10000,.08,20)<0);
});
test('invalid costs and a 100% commission cannot produce misleading projections',()=>{
 for(const value of [-1,NaN,Infinity]){
  assert.equal(profitProjection({...input,purchasePrice:value}),null);
  assert.equal(profitProjection({...input,items:[{...input.items[0],quantity:value}]}),null);
 }
 assert.equal(profitProjection({...input,commissionRate:1}),null);
 assert.equal(salePriceForReturn(100,1,10),null);
 assert.equal(maximumPurchasePrice(100,20,1,10),null);
 const zero=profitProjection({purchasePrice:0,items:[],consignmentFee:0,commissionRate:0,salePrice:0});
 assert.equal(zero.profit,0);assert.equal(zero.roi,null);assert.equal(zero.profitMargin,null);
});
