import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesAmount} from '../lib/price-filter.ts';
test('strict and inclusive dollar thresholds handle exact amounts',()=>{
 assert.equal(matchesAmount(50000,'50000','','gt'),false);
 assert.equal(matchesAmount(50001,'50000','','gt'),true);
 assert.equal(matchesAmount(50000,'','50000','gte','lt'),false);
 assert.equal(matchesAmount(49999,'','50000','gte','lt'),true);
 assert.equal(matchesAmount(50000,'50000','50000'),true);
});
test('ranges, missing prices, zero, and invalid bounds behave consistently',()=>{
 assert.equal(matchesAmount(null,'',''),true);
 assert.equal(matchesAmount(null,'0',''),false);
 assert.equal(matchesAmount(0,'0','0'),true);
 assert.equal(matchesAmount(25000,'10000','50000','gt','lt'),true);
 assert.equal(matchesAmount(25000,'50000','10000'),false);
 for(const bound of ['-1','NaN','Infinity'])assert.equal(matchesAmount(25000,bound,''),false);
});
