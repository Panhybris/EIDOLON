'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node');
const fs = require('node:fs');
const path = require('node:path');
const particles = fs.readFileSync(path.join(__dirname,'../benchmarks/particles.eid'),'utf8');
const cases = [];
function test(name, fn) { cases.push([name,fn]); }

test('a dynamic outer count leaves the inner array check eligible for hoisting', () => {
  const src = `array out: num[5]
  fn fill(rounds:int, size:int) {
    for frame in 0..rounds {
      for i in 0..size { out[i] += 1.0 }
    }
  }
  on start { fill(2, 5) fill(3, -1) fill(0, 9) fill(1, 7) }`;
  const fast = E.run(src,{simd:false}), slow = E.run(src,{optimize:false});
  assert.deepEqual(fast.log,slow.log);
  assert.match(fast.log[0], /position 5/);
  const values = r => Array.from(new Float64Array(r.mem.buffer,r.c.arrays.out.a,5));
  assert.deepEqual(values(fast),[3,3,3,3,3]);
  assert.deepEqual(values(fast),values(slow));
  assert.equal(fast.c.stats.optimizations.hoisted,1);
});

test('one fast path per nesting chain, including nested shadowing and continue', () => {
  const src = `array result: num[5]
  fn fill(n:int) {
    for i in 0..n {
      result[i] += 10.0
      for i in 0..n {
        if i == 1 { continue }
        result[i] += 1.0
      }
    }
  }
  on start { fill(4) }`;
  const r = E.run(src);
  assert.equal(r.c.stats.optimizations.hoisted,1);
  assert.deepEqual(Array.from(new Float64Array(r.mem.buffer,r.c.arrays.result.a,5)),[14,10,14,14,0]);
});

test('a builtin square evaluates its base once and avoids calls to the math host', () => {
  const src = `let calls:int = 0
  fn nextVal() -> num { calls += 1 return calls + 0.5 }
  let answer = 0.0
  on start { answer = nextVal()^2 + pow(nextVal(),2.0) }`;
  const r = E.run(src);
  assert.equal(r.g('calls'),2);
  assert.equal(r.g('answer'),8.5);
  assert.equal(r.c.stats.optimizations.squares,2);
  assert.equal(E.compile(src,E.LIBS,{optimize:false}).stats.optimizations.squares,0);
  assert.equal(E.run('fn pow(a:num,b:num) -> num {return a+b} let answer = 0.0 on start { answer = 5.0^2 }').g('answer'),7);
});

test('streaming double loops compile to packed math with selectable scalar fallback', () => {
  const cache=E.createCompileCache();
  const scalar = E.run(particles,{cache,simd:false});
  const fast = E.run(particles,{cache,simd:true});
  assert.equal(fast.c.stats.cache.image,false);
  assert.equal(fast.c.stats.optimizations.vectorized,2);
  assert.equal(fast.c.stats.optimizations.forwarded,2);
  assert.equal(scalar.c.stats.optimizations.vectorized,0);
  assert.ok(WebAssembly.validate(fast.c.wasm));
  assert.notDeepEqual(fast.c.wasm,scalar.c.wasm);
  assert.equal(E.run(particles,{cache,simd:true}).c.stats.cache.image,true);
});

test('packed stores forward the newest value only, with odd tails and arbitrary starts', () => {
  for (const n of [-1,0,1,2,3,4,9,10,11,14]) {
    const src = `array p: num[12]
      array q: num[10]
      fn f(n:int, factor:num) {
        for i in 1..n {
          let old = p[i] + 1.0
          q[i] = old * factor
          p[i] = q[i] + old
          q[i] = p[i] - q[i]
          p[i] += q[i]
        }
      }
      on start { f(${n}, 3.25) f(${n}, 0.125) }`;
    const ref=E.run(src,{optimize:false}), fast=E.run(src);
    assert.equal(fast.c.stats.optimizations.vectorized,1);
    assert.deepEqual(fast.log,ref.log);
    for (const k of ['p','q']) {
      const read = r => new Float64Array(r.mem.buffer,r.c.arrays[k].a,r.c.arrays[k].n+1);
      assert.deepEqual(read(fast),read(ref));
    }
  }
});

test('reject shifted, mutable, shared, effectful, budgeted and non-double operations', () => {
  for (const [body,header=''] of [
    ['p[i] = p[i-1] + 1.0'], ['p[i] = p[0] + 1.0'], ['p[i] = i * 0.5'],
    ['p[i] = f(i)'], ['p[i] += 1.0 i += 1'], ['total += p[i]'],
    ['p[i] = p[i] + 1.0','budget 6'], ['b[i] += 1'], ['p[i] = exp(p[i])']
  ]) {
    const src = `array p:num[16] array b:int[16]
      fn f(q:int) -> num {return q*2.0}
      fn work(n:int) ${header} {let total = 0.0 for i in 1..n {${body}} }
      on start { work(7) }`;
    assert.equal(E.run(src).c.stats.optimizations.vectorized,0,body);
  }
  const limited = 'array p:num[8] fn work(n:int) budget 6 {for i in 0..n {p[i]+=1.0}} on start { work(7) }';
  assert.throws(()=>E.run(limited),/loop budget/);
});

test('signed zero, non-finite inputs, division, square roots and overflow agree', () => {
  const src = `array inputs:num[32] array results:num[32]
    fn work(n:int) {
      for i in 0..n { results[i] = sqrt(abs(inputs[i])) / (-inputs[i]) }
      for i in 0..n { inputs[i] = inputs[i]^2 }
    }
    always { work(13) }`;
  const slow=E.run(src,{optimize:false}), fast=E.run(src);
  assert.equal(fast.c.stats.optimizations.vectorized,2);
  const data = (r,name) => new Float64Array(r.mem.buffer,r.c.arrays[name].a,32);
  for (const r of [slow, fast]) {
    data(r,'inputs').set([0,-0,NaN,Infinity,-Infinity,Number.MIN_VALUE,Number.MAX_VALUE,
      -1e-250,1e280,-7,Math.PI,0.1,-0]);
    r.step();
  }
  for (const name of ['inputs','results']) assert.deepEqual(data(fast,name),data(slow,name));
});

test('independent repeated updates keep states in registers and preserve the checked tail', () => {
  const src = `array p:num[35] array q:num[33] array r:num[35]
    fn work(n:int, turns:int, factor:num) {
      for k in 0..turns {
        for i in 0..n {
          let old = p[i]
          p[i] = q[i] * factor + r[i]
          q[i] = old - p[i] * 0.125
          p[i] += q[i]
        }
      }
    }`;
  const pair = [false,true].map(optimize=>E.instantiateKernel(E.compileKernel(src,['work'],{optimize})));
  assert.equal(pair[1].c.stats.optimizations.tiled,1);
  assert.equal(pair[0].c.stats.optimizations.tiled,0);
  const data = (m,k) => new Float64Array(m.mem.buffer,m.c.arrays[k].a,m.c.arrays[k].n+1);
  for (const m of pair) for (const k of ['p','q','r']) {
    const a=data(m,k);
    for (let i=0;i<a.length;i++) a[i]=Math.sin(i+k.charCodeAt(0));
    a.set([Infinity,-Infinity,-0,NaN]);
  }
  for (const [n,t] of [[35,0],[35,-1],[-1,4],[0,2],[5,4],[16,8],[33,7],[32,1],[20,12],[35,3]]) {
    for (const m of pair) m.x.work(n,t,0.875);
    for (const k of ['p','q','r']) assert.deepEqual(data(pair[0],k),data(pair[1],k),k+'/'+n+'/'+t);
    assert.deepEqual(pair[0].log,pair[1].log);
  }
  assert.match(pair[1].log[0],/position 33/);
});

test('time steps preserve simultaneous swaps and copies into write-only arrays', () => {
  const src = `array p:num[32] array q:num[32] array r:num[32]
    fn work() {
      for i in 0..32 { p[i] = i * 0.125 q[i] = i * 0.75 }
      for t in 0..11 { for i in 0..32 { let x=p[i] p[i]=q[i] q[i]=x r[i]=x } }
    }`;
  const m=E.instantiateKernel(E.compileKernel(src,['work']));
  assert.equal(m.c.stats.optimizations.tiled,1);
  m.x.work();
  for (const [k,v] of [['p',0.75],['q',0.125],['r',0.125]]) {
    assert.deepEqual(new Float64Array(m.mem.buffer,m.c.arrays[k].a,32),
      Float64Array.from({length:32},(_,i)=>v*i));
  }
});

test('changing ranges, loop-carried dependencies, calls and budgets block interchange', () => {
  for (const [bound,body,budget=''] of [
    ['t','p[i] += 1.0'], ['next(n)','p[i] += 1.0'], ['n','p[i] += t * 1.0'],
    ['n','p[i] = p[i+1]'], ['n','p[i] += 1.0 n -= 1'], ['n','p[i] += 1.0','budget 4'],
    ['n','total += p[i]'], ['n','p[i] = next(i) * 0.5']
  ]) {
    const src = `array p:num[35] fn next(n:int) -> int { return n+1 }
      fn f(n:int,steps:int) ${budget} { let total=0.0
        for t in 0..steps { for i in 0..${bound} { ${body} } }
      }`;
    assert.equal(E.compileKernel(src,['f']).stats.optimizations.tiled,0,body);
  }
});

let passed = 0;
for (const [name,fn] of cases) {
  try { fn(); passed++; console.log('ok',name); }
  catch (e) { console.error('FAIL',name,e.message); process.exitCode = 1; }
}
console.log(passed + '/' + cases.length + ' loop code generation groups passed');
