import test from 'node:test';
import assert from 'node:assert/strict';
import {newHorsePlan,planInputs,restorePlans} from '../lib/profit-workspace.ts';
import {profitProjection} from '../lib/profit-calculator.ts';
function populated(){const p=newHorsePlan();p.purchasePrice='20000';p.expectedPrice='50000';p.commissionPercent='8';p.consignmentFee='750';for(const [id,amount,quantity] of [['board','500','12'],['feed','150','12'],['training','1000','6'],['farrier','150','8'],['vet','1000','1']]){const i=p.items.find(i=>i.id===id);i.amount=amount;i.quantity=quantity;if(id==='training')i.useHoldingPeriod=false}return p}
test('unknown commission and consignment fees must be explicitly filled, including zero',()=>{
 const p=populated();p.commissionPercent='';p.consignmentFee='';
 assert.ok(planInputs(p).errors.some(e=>e.includes('Commission')));assert.ok(planInputs(p).errors.some(e=>e.includes('entry fee')));
 p.commissionPercent='0';p.consignmentFee='0';assert.deepEqual(planInputs(p).errors,[]);
});
test('holding-period costs update while custom training months remain independent',()=>{
 const p=populated();p.holdingMonths='18';const r=planInputs(p);
 assert.equal(r.inputs.expected.items.find(i=>i.id==='board').quantity,18);
 assert.equal(r.inputs.expected.items.find(i=>i.id==='training').quantity,6);
 assert.equal(profitProjection(r.inputs.expected).operatingCosts,19900);
});
test('interest, insurance and contingency are added once without adding loan principal again',()=>{
 const p=populated();p.loanPrincipal='5000';p.loanApr='12';p.loanMonths='12';p.insuranceMonthly='50';p.contingencyPercent='10';
 const resolved=planInputs(p),r=profitProjection(resolved.inputs.expected);
 assert.deepEqual(resolved.errors,[]);assert.equal(resolved.interest,600);assert.equal(resolved.reserve,1600);
 assert.equal(r.operatingCosts,18800);assert.equal(r.invested,39550);assert.equal(r.profit,6450);
 p.loanPrincipal='21000';assert.ok(planInputs(p).errors.some(e=>e.includes('cannot exceed')));
});
test('price scenario defaults and manual overrides remain explicit',()=>{
 const p=populated();assert.deepEqual(planInputs(p).prices,{conservative:40000,expected:50000,optimistic:60000});
 p.conservativePrice='35000';p.optimisticPrice='80000';p.expectedPrice='55000';
 assert.deepEqual(planInputs(p).prices,{conservative:35000,expected:55000,optimistic:80000});
});
test('a nonzero cost rate needs an explicit quantity',()=>{
 const p=populated();p.items.find(i=>i.id==='farrier').quantity='';
 assert.ok(planInputs(p).errors.some(e=>e.includes('Farrier quantity is required')));
});
test('restoring workspaces preserves budgets and rejects corrupt or duplicate plan lists',()=>{
 const p=populated();assert.deepEqual(restorePlans(JSON.parse(JSON.stringify([p]))),[p]);
 assert.equal(restorePlans([p,p]),null);assert.equal(restorePlans([]),null);assert.equal(restorePlans([null]),null);
 const cleaned=restorePlans([{...p,items:[{id:'x',name:'Test',amount:'10',quantity:'2',unit:'unsafe'}]}]);
 assert.equal(cleaned[0].items[0].unit,'item');
});
