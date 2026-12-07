import test from 'node:test';
import assert from 'node:assert/strict';
import {consignorLots,consignorUrl} from '../lib/consignors.ts';
import {selectedSaleHorses} from '../lib/sale-selection.ts';
test('consignor matching normalizes formatting but preserves agent/client distinctions',()=>{
 const rows=[{consignor:' Example Ranch ',id:'1'},{consignor:'EXAMPLE  RANCH',id:'2'},{consignor:'Agent for Example Ranch',id:'3'},{consignor:null,id:'4'}];
 assert.deepEqual(consignorLots(rows,'example ranch').map(h=>h.id),['1','2']);
 assert.deepEqual(consignorLots(rows,''),[]);
});
test('profiles preserve exact selected sales and encode special characters',()=>{
 const url=new URL(consignorUrl('Bob & Mary / Agent',['ncha-2026','nrcha-2026'],'combined'),'https://example.com');
 assert.equal(url.pathname,'/consignors');assert.equal(url.searchParams.get('name'),'Bob & Mary / Agent');assert.equal(url.searchParams.get('saleIds'),'ncha-2026,nrcha-2026');assert.equal(url.searchParams.get('saleMode'),'combined');
 const rows=[{consignor:'Ranch',event_id:'one',id:'1'},{consignor:'Ranch',event_id:'two',id:'1'}];
 assert.equal(consignorLots(selectedSaleHorses(rows,['one']),'Ranch').length,1);
});
