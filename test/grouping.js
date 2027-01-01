'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
const make=(g=37,n=509)=>`
  array route:int[${n+1}]
  array price:num[${n+1}]
  array revenue:num[${g+2}]
  fn collect() {
    for depot in 0..${g} {
      let balance:num = 0.0
      for delivery in 0..${n} {
        if depot == route[delivery] { balance += price[delivery] }
      }
      revenue[depot] = balance
    }
  }`;
const src=make(), cache=E.createCompileCache();
const compile=(text,opts)=>E.compileKernel(text,['collect'],{cache,...opts});
const pair=[false,true].map(grouping=>E.instantiateKernel(compile(src,{grouping,loopReport:true})));
assert.equal(pair[0].c.stats.optimizations.grouped,0);
assert.equal(pair[1].c.stats.optimizations.grouped,1);
assert.equal(pair[1].c.stats.cache.image,false);
assert.equal(compile(src,{optimize:false}).stats.optimizations.grouped,0);
const ordinary=compile(src,{});
assert.ok(!ordinary.imports.includes('loopHit'));
assert.equal(ordinary.stats.loopReport,undefined);
for(const pattern of [i=>i%37,()=>3,i=>i===0?36:-1,i=>[0,36,37,-2147483648,2147483647][i%5]]) {
  for(const r of pair) {
    const {route,price,revenue}=r.c.arrays;
    const keys=new Int32Array(r.mem.buffer,route.a,route.n);
    const values=new Float64Array(r.mem.buffer,price.a,price.n);
    for(let i=0;i<keys.length;i++) {
      keys[i]=pattern(i);
      values[i]=[1e200,0.125,-1e200,-0,1.25,Number.MIN_VALUE,1][i%7];
    }
    new Float64Array(r.mem.buffer,revenue.a,revenue.n).fill(-0);
    r.x.collect();
  }
  assert.deepEqual(new Uint8Array(pair[0].mem.buffer),new Uint8Array(pair[1].mem.buffer));
}
for(const r of pair) {
  new Float64Array(r.mem.buffer,r.c.arrays.price.a,4).set([NaN,Infinity,-Infinity,-0]);
  r.x.collect();
  assert.deepEqual(r.log,[]);
}
const read=r=>new Float64Array(r.mem.buffer,r.c.arrays.revenue.a,39);
assert.deepEqual(read(pair[0]),read(pair[1]));
assert.ok(Object.is(read(pair[1])[37],-0));
assert.equal(pair[1].loopReport[0].hits,5);
assert.equal(pair[1].loopReport[0].variant,'ordered');
assert.equal(pair[1].loopReport[0].guards,0);
assert.ok(Number.isInteger(pair[1].loopReport[0].extraBytes));
assert.equal(E.instantiateKernel(pair[1].c).loopReport[0].hits,0);

for (const text of [
  make(1),make(2),make(37,0),make(37,1),make(4097,64),
  src.replace('balance:num = 0.0','balance:num = -0.0'),
  src.replace('balance:num = 0.0','balance:num = 1.0'),
  src.replace('revenue:num','revenue:f32'),
  src.replace('price:num','price:f32'),
  src.replace('price[delivery]','revenue[delivery]'),
  src.replace('price[delivery]','price[delivery+1]'),
  src.replace('price[delivery]','read(delivery)')+' fn read(n:int)->num{return price[n]}',
  src.replace('0..509','0..511'),src.replace('0..37','0..40'),
  src.replace('balance +=','break balance +='),
  src.replace('collect() {','collect() budget 20000 {'),
  src.replace('balance += price[delivery]','balance += price[delivery] route[delivery] = 2')
]) assert.equal(compile(text,{}).stats.optimizations.grouped,0,text);
assert.throws(()=>E.instantiateKernel(compile(src.replace('collect() {','collect() budget 5 {'),{})).x.collect(),/budget/);
const app=src+'\non start { collect() } always { collect() }';
const r=E.run(app,{loopReport:true});
r.step(4);
assert.equal(r.loopReport[0].hits,5);
assert.equal(r.c.stats.optimizations.grouped,1);
assert.equal(E.run(app,{grouping:false}).c.stats.optimizations.grouped,0);
assert.equal(E.compile(app+'\narray sink:int[64] always { together for z in 0..64 {sink[z]=z} }',
  E.LIBS,{shared:true}).stats.optimizations.grouped,0);
const dispatch=require('node:fs').readFileSync(require('node:path').join(__dirname,'../benchmarks/dispatch.eid'),'utf8');
const games=[false,true].map(grouping=>E.run(dispatch,{grouping,seed:31337}));
assert.equal(games[1].c.stats.optimizations.grouped,1);
const totals=g=>new Float64Array(g.mem.buffer,g.c.arrays.receipts.a,73).slice();
for(const g of games) {
  g.step(9);
  const before=E.shot(g.game), saved=E.pack(g.game,g.game.first);
  g.step(3);
  const after=totals(g);
  E.unshot(g.game,before);
  g.step(3);
  assert.deepEqual(totals(g),after);
  E.unpack(g.game,saved);
  g.step(3);
  assert.deepEqual(totals(g),after);
}
assert.deepEqual(totals(games[0]),totals(games[1]));
assert.deepEqual(E.pack(games[0].game,games[0].game.first),E.pack(games[1].game,games[1].game.first));
console.log('Ordered grouped sums, byte equality, rejected candidates and execution counts passed.');
