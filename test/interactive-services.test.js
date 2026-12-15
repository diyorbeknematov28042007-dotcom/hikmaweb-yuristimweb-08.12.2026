import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate as c,services,RATES} from '../interactive-engine.js';
test('thirteen distinct services and dated PF-115 parameters',()=>{
 assert.equal(services.length,13);assert.equal(new Set(services).size,13);
 assert.equal(RATES.baseEffective,'2026-09-01');assert.equal(RATES.socialEffective,'2026-07-01');
 assert.equal(c('bhm',{direction:'units',amount:2}).amount,880000);
 assert.equal(c('bhm',{direction:'sum',amount:880000}).units,2);
 assert.equal(c('minimum',{direction:'units',amount:2}).amount,2720000);
 assert.throws(()=>c('minimum',{direction:'bad',amount:2}));
});
test('alimony ordinary shares and each-child floor',()=>{
 assert.equal(c('alimony',{children:1,income:1000000}).amount,360400);
 assert.equal(c('alimony',{children:2,income:6000000}).amount,2000000);
 assert.equal(c('alimony',{children:3,income:0}).amount,1081200);
 assert.throws(()=>c('alimony',{children:0,income:100}));
});
test('limited civil property claim, hourly wage and equal inheritance',()=>{
 assert.equal(c('fee',{claim:1000000}).amount,440000);
 assert.equal(c('fee',{claim:20000000}).amount,800000);
 assert.equal(c('labor',{salary:2000000,norm:160,hours:80}).amount,1000000);
 assert.equal(c('inheritance',{estate:9000000,heirs:3}).amount,3000000);
 assert.equal(c('fine',{units:2.5}).amount,1100000);
 assert.throws(()=>c('labor',{salary:200,norm:0,hours:0}));
 assert.throws(()=>c('labor',{salary:200,norm:160,hours:161}));
});
test('calendar arithmetic rejects impossible dates and respects leap years',()=>{
 assert.equal(c('deadline',{start:'2028-02-28',days:1}).date,'2028-02-29');
 assert.equal(c('deadline',{start:'2026-12-31',days:1}).date,'2027-01-01');
 assert.throws(()=>c('deadline',{start:'2026-02-30',days:1}));
 assert.throws(()=>c('deadline',{start:'9999-12-31',days:1}));
});
test('mortgage annuity, zero interest and invalid inputs',()=>{
 assert.deepEqual(c('mortgage',{price:12000000,down:0,months:12,rate:0}),{amount:1000000,principal:12000000,interest:0,total:12000000});
 const r=c('mortgage',{price:100000000,down:20000000,months:120,rate:18});
 assert.ok(r.amount>0&&r.total>r.principal&&r.interest>0);
 assert.throws(()=>c('mortgage',{price:10,down:11,months:12,rate:18}));
});
test('ordinary full-service pension including statutory salary cap and floor',()=>{
 assert.equal(c('pension',{sex:'male',age:60,years:25,salary:4000000}).amount,2200000);
 assert.equal(c('pension',{sex:'female',age:55,years:22,salary:4000000}).amount,2280000);
 assert.equal(c('pension',{sex:'female',age:55,years:20,salary:0}).amount,1083000);
 assert.equal(c('pension',{sex:'male',age:60,years:25,salary:10000000}).salaryBase,6048000);
 assert.deepEqual(c('pension',{sex:'male',age:60,years:10,salary:1000000}),{review:'pensionReview'});
});
test('benefit amounts assume eligibility, include increments',()=>{
 assert.equal(c('benefit',{type:'children',children:3,young:'yes'}).amount,681000);
 assert.equal(c('benefit',{type:'children',children:1,young:'no'}).amount,295000);
 assert.equal(c('benefit',{type:'aid'}).amount,450000);
 assert.equal(c('benefit',{type:'disability'}).amount,1083000);
 assert.equal(c('benefit',{type:'oldAge'}).amount,878000);
 assert.equal(c('benefit',{type:'care'}).amount,878000);
 assert.equal(c('benefit',{type:'survivor',children:3}).amount,1458000);
 assert.throws(()=>c('benefit',{type:'children',children:0,young:'no'}));
});
test('guidance rejects unknown categories; numeric validation rejects blanks and overflow',()=>{
 assert.equal(c('court',{type:'economic'}).route,'economic');
 assert.equal(c('guidance',{type:'execution'}).route,'execution');
 assert.throws(()=>c('court',{type:'unknown'}));
 for(const amount of ['',null,NaN,Infinity,-1,'1e99'])assert.throws(()=>c('bhm',{direction:'units',amount}));
 assert.throws(()=>c('bhm',{direction:'units',amount:1e12}));
});

test('amortization reconciles principal and final balance',async()=>{
 const {mortgageSchedule}=await import('../interactive-engine.js');
 for(const rate of [0,18,100]){
 const r=mortgageSchedule({price:100000000,down:20000000,months:120,rate});
 assert.equal(r.rows.at(-1).balance,0);
 assert.equal(r.rows.reduce((s,x)=>s+x.principal,0),80000000);
 assert.equal(r.total,80000000+r.interest);
 }
});
