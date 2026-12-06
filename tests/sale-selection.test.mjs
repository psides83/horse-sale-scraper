import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionFromParams,selectedSaleHorses} from '../lib/sale-selection.ts';
const events=[{id:'ncha-2026',series:'NCHA'},{id:'nrcha-2026',series:'NRCHA'},{id:'ncha-2027',series:'NCHA'}];
test('default selection is exactly one event',()=>{assert.deepEqual(selectionFromParams(new URLSearchParams(),events),{saleIds:['ncha-2026'],saleMode:'single'})});
test('combined selections require explicit mode and preserve exact event IDs',()=>{assert.deepEqual(selectionFromParams(new URLSearchParams('saleIds=ncha-2026,nrcha-2026&saleMode=combined'),events),{saleIds:['ncha-2026','nrcha-2026'],saleMode:'combined'});assert.deepEqual(selectionFromParams(new URLSearchParams('saleIds=ncha-2026,ncha-2027'),events).saleIds,['ncha-2026'])});
test('invalid or empty selections never expand to all sales',()=>{for(const query of ['saleIds=missing&saleMode=combined','saleIds=','sale=missing'])assert.deepEqual(selectionFromParams(new URLSearchParams(query),events).saleIds,['ncha-2026'])});
test('older explicitly shared all-sales links still restore combined views',()=>{assert.equal(selectionFromParams(new URLSearchParams('sale=All+sales'),events).saleMode,'combined');assert.deepEqual(selectionFromParams(new URLSearchParams('sale=NRCHA'),events).saleIds,['nrcha-2026'])});
test('same hip across sales and years remains in the right event scope',()=>{const rows=events.map(e=>({id:'1001',event_id:e.id}));assert.deepEqual(selectedSaleHorses(rows,['ncha-2026']),[rows[0]]);assert.deepEqual(selectedSaleHorses(rows,['ncha-2026','nrcha-2026']),rows.slice(0,2))});
