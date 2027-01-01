'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
const src=`array signal:num[67] array filtered:num[69]
fn soften(n:int) {
  for i in 2..n {
    let edge = signal[i-2] + signal[i+1]
    filtered[i] = (signal[i] * 2.0 + edge) * 0.25
  }
}`;
const cache=E.createCompileCache();
const compile=(s,opt={})=>E.compileKernel(s,['soften'],{cache,...opt});
const options=[{optimize:false},{neighborhoods:false},{simd:false,loopReport:true},{loopReport:true}];
const games=options.map(opt=>E.instantiateKernel(compile(src,opt)));
for(const [i,g] of games.entries()) {
  assert.equal(g.c.stats.optimizations.neighborhoods,i<2?0:1);
  assert.equal(g.c.stats.optimizations.vectorized,i===3?1:0);
  assert.equal(g.c.stats.cache.image,false);
}
const data=(g,k)=>new Float64Array(g.mem.buffer,g.c.arrays[k].a,g.c.arrays[k].n+1);
for(const g of games) {
  const values=data(g,'signal');
  for(let i=0;i<values.length;i++) values[i]=Math.sin(i)*0.125;
  data(g,'filtered').fill(-0);
}
function compare(n, nan=false) {
  for (const g of games) {
    g.x.soften(n);
    assert.deepEqual(g.log,games[0].log);
    if (!nan) assert.deepEqual(new Uint8Array(g.mem.buffer),new Uint8Array(games[0].mem.buffer));
    else assert.deepEqual(data(g,'filtered'),data(games[0],'filtered'));
  }
}
for(const n of [-2147483648,-1,0,1,2,3,4,5,64,65,66,67,69,75]) compare(n);
assert.match(games[0].log[0],/position 67/);
for (const g of games) data(g,'signal').set([NaN,Infinity,-Infinity,-0,-0,-0,Number.MIN_VALUE,Number.MAX_VALUE]);
compare(65,true);
for(const g of games.slice(2)) {
  const site=g.loopReport.find(s=>s.pass==='neighborhood');
  assert.equal(site.hits,15);
  assert.equal(site.fallbacks,8);
  assert.equal(site.guards,1);
  assert.ok(site.extraBytes>0);
}
for(const text of [
  src.replace('filtered[i]','signal[i]'),src.replace('filtered[i]','filtered[i+1]'),
  src.replace('2..n','1..n'),src.replace('signal[i+1]','signal[i+n]'),
  src.replace('signal[i+1]','signal[i+2147483647]'),src.replace('2..n','2..n by 2'),
  src.replace('soften(n:int) {','soften(n:int) budget 64 {'),
  src.replace('let edge','i += 1 let edge'),src.replace('signal[i] *','exp(signal[i]) *')
]) assert.equal(compile(text).stats.optimizations.neighborhoods,0,text);
assert.equal(compile(src.replace('filtered[i]','signal[i]'),{loopReport:true}).stats.loopReport[0].variant,'original');
const together=src.replace('for i','together for i');
assert.equal(E.compile(together).stats.optimizations.neighborhoods,0);
const shared=E.compile(together,E.LIBS,{shared:true,loopReport:true});
assert.ok(!WebAssembly.Module.imports(new WebAssembly.Module(shared.hands())).some(q=>q.name==='loopHit'));
const ordinary=src+'\non start { soften(66) }';
assert.equal(E.run(ordinary,{neighborhoods:false}).c.stats.optimizations.neighborhoods,0);
assert.deepEqual(E.run(ordinary).log,[]);
const intLocal=`array cells:num[32]
fn soften() { for i in 0..15 { let k:int=i*2 cells[k+1]=1.5 } }`;
assert.equal(compile(intLocal).stats.bounds.soften.checked,0);
assert.equal(compile(intLocal.replace('k:int','k')).stats.bounds.soften.checked,0);
const change=`enum Side { Left, Right }
array cells:num[32]
fn test_write(s:Side) {
  let slot:int=1
  match s { Side.Left => { slot = 33 } Side.Right => { let slot:int=2 slot=10 } }
  cells[slot]=1.25
}
on start { test_write(Side.Left) }`;
for(const text of [change,change.replace('slot:int=1','slot=1')]) {
  const g=E.run(text);
  assert.match(g.log[0],/position 33/);
  assert.deepEqual(g.log,E.run(text,{optimize:false}).log);
}
const shadow=change.replace('slot = 33','let slot:int=33');
assert.equal(E.run(shadow).c.stats.bounds.test_write.checked,0);
// Vary the left and right radii, lengths, order, and constants independently.
// Compare the entire memory including sentinel cells after each invalid call.
for (let seed=0;seed<24;seed++) {
  const left=1+seed%5,right=1+(seed*3)%7,n=37+(seed*5)%11,m=n-3+seed%6;
  const text=`array cold:num[${n}] array warm:num[${m}] array result:num[${n+1}]
    fn soften(stop:int, scale:num) {
      for x in ${left}..stop {
        let r = cold[x-${left}] - warm[x+${right}]
        result[x] = r * scale
        result[x] += cold[x] + cold[x-${left}]
      }
    }`;
  const runs=options.map(opt=>E.instantiateKernel(compile(text,opt)));
  assert.equal(runs[3].c.stats.optimizations.neighborhoods,1);
  for (const g of runs) {
    for (const k of ['cold','warm']) {
      const a=data(g,k);
      for(let j=0;j<a.length-1;j++) a[j]=Math.cos(seed+j);
    }
  }
  const limit=Math.min(n,m-right);
  for (const z of [0,left,left+1,limit-1,limit,limit+1,n+3]) {
    for (const g of runs) {
      g.x.soften(z,0.875);
      assert.deepEqual(new Uint8Array(g.mem.buffer),new Uint8Array(runs[0].mem.buffer));
      assert.deepEqual(g.log,runs[0].log);
    }
  }
}
console.log('Guarded neighbors, checked tails and diagnostics, integer locals, match and scope safety passed.');
