'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const E=require('../src/node');
const src=fs.readFileSync(path.join(__dirname,'../benchmarks/animation.eid'),'utf8');
const run=s=>E.compileKernel(s,['animate']);
const c=run(src);
assert.equal(c.stats.optimizations.fused,2);
assert.ok(c.stats.optimizations.reusedSlots>=2);
assert.ok(c.stats.optimizations.common>0);
const propagated=run(src.replace('current_x[i] = start_x[i] + delta_x[i] * (1.0 / 8.0)',
  'let rate:num=1.0 current_x[i]=start_x[i]+delta_x[i]*(rate/8.0)'));
assert.ok(propagated.stats.optimizations.folded>0);
assert.ok(propagated.stats.optimizations.dead>0);
const plain=E.compileKernel(src,['animate'],{optimize:false});
const games=[plain,c].map(x=>E.instantiateKernel(x));
for(const g of games) {
  const values=[-0,0,Number.MIN_VALUE,1,-1,Infinity,-Infinity,NaN,Number.MAX_VALUE];
  for(const name of ['start_x','delta_x']) {
    const d=c.arrays[name],a=new Float64Array(g.mem.buffer,d.a,d.n);
    for(let i=0;i<d.n;i++) a[i]=values[(i+(name==='start_x'?1:0))%values.length];
  }
  g.x.animate();
}
for(const {a,n} of Object.values(c.arrays)) {
  const [x,y]=games.map(g=>new Float64Array(g.mem.buffer,a,n));
  for(let j=0;j<n;j++) assert.equal(x[j],y[j]);
}
for(const alt of [src.replaceAll('current_x[i] *','current_x[i+1] *'),src.replaceAll('65537 {','65538 {'),src.replace('animate()','animate() budget 900000')])
  assert.equal(run(alt).stats.optimizations.fused,0);
const cache=E.createCompileCache();
const compile=text=>E.compileKernel(text,['main'],{cache});
const a='fn twice(n:int) -> int { return n * 2 } fn main()->int { return twice(2) }';
const first=compile(a);
const second=compile(a.replace('twice(2)','twice(3)'));
assert.equal(second.stats.cache.functions,1);
assert.deepEqual(first.symbols.map(s=>s.id),second.symbols.map(s=>s.id));
assert.equal(E.instantiateKernel(second).x.main(),6);
const third=compile(a.replace('* 2','* 4'));
assert.equal(E.instantiateKernel(third).x.main(),8);
assert.equal(third.stats.cache.functions,0);
const code='fn pick<T>(v:T, flag:bool = true) -> T { return v } let i:int = pick(3) let x:num = pick(1.25,false) let s:text = pick("moon")';
const g=E.run(code);
assert.equal(g.g('i'),3);
assert.equal(g.g('x'),1.25);
assert.equal(g.g('s'),'moon');
assert.equal(g.c.stats.optimizations.specialized,3);
assert.throws(()=>E.compile('fn bad(x:int=1,y:int) { }'),/default/);
assert.throws(()=>E.compile('fn bad(x:int=random()) { }'),/literal/);
assert.throws(()=>E.compile('fn first<T>(x:T,y:T)->T { return x } let v=first(2,true)'),/same type/);
assert.throws(()=>E.compile('fn low(x:int[0..3]=7)->int {return x} let z=low()'),/0\.\.3/);
console.log('typed arithmetic, fusion guards, cached functions, generic specializations and defaults passed');
