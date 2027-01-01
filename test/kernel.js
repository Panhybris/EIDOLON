'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {spawnSync}=require('node:child_process');
const E=require('../src/node');
const src=fs.readFileSync(path.join(__dirname,'../benchmarks/particles.eid'),'utf8');
const pure='fn twice(x:num) -> num {return x+x} fn sum(x:num,y:num) -> num {return twice(x)+y}';
const cache=E.createCompileCache();
const cli = (...args) => spawnSync(process.execPath,[path.join(__dirname,'../tools/eid.js'),...args],
  {encoding:'utf8', windowsHide:true});
assert.equal(typeof E.compileKernel,'function','missing numerical compiler target');

const full = E.compile(pure,E.LIBS,{cache});
const a=E.compileKernel(pure,['sum'],{cache});
assert.ok(a.stats.bytes < full.stats.bytes && a.pages < full.pages);
assert.equal(a.stats.cache.image,false);
assert.ok(WebAssembly.validate(a.wasm));
const mod=new WebAssembly.Module(a.wasm);
assert.deepEqual(WebAssembly.Module.imports(mod),[]);
const x=new WebAssembly.Instance(mod).exports;
assert.deepEqual(Object.keys(x).sort(),['memory','sum']);
assert.equal(x.sum(3,4),10);
assert.equal(E.compileKernel(pure,['sum'],{cache}).stats.cache.image,true);
const b=E.compileKernel(pure,['twice'],{cache});
assert.equal(b.stats.cache.image,false);
assert.equal(E.instantiateKernel(b).x.twice(7),14);
assert.ok(E.compile(pure,E.LIBS,{cache}).names.includes('step'));
const nested=E.compileKernel('use "helper"\nfn run(x:num) -> num {return twice(x)}',['run'],
  {read:name=>name==='helper.eid'?pure:undefined});
assert.equal(E.instantiateKernel(nested).x.run(4),8);

const math=E.compileKernel(`fn f(x:num, y:num) -> num { return exp(x)+ln(y)+pow(x,y)+atan2(y,x) }
  fn rec(k:int) -> int { if k <= 1 {return 1} return k*rec(k-1) }`,['rec','f']);
assert.equal(E.instantiateKernel(math).x.f(0,1),1+Math.PI/2);
assert.equal(E.instantiateKernel(math).x.rec(6),720);
const checked=E.compileKernel(`array data:num[4]
fn bounded(n:int[0..4]) -> num { return data[n] }
fn run(n:int) budget 6 { for i in 0..n {data[i] = i * 2.0} }
fn spin(n:int) -> int {let i:int=0 while i<n { i+=1 } return i}`,['bounded','run','spin']);
const one=E.instantiateKernel(checked), two=E.instantiateKernel(checked);
one.x.run(5);
assert.equal(one.x.bounded(3),6);
assert.equal(two.x.bounded(3),0);
assert.match(one.log[0],/position 4/);
assert.throws(()=>one.x.bounded(4),e=>e.line===2 && /needs/.test(e.message));
assert.throws(()=>one.x.run(7),/loop budget/);
assert.equal(one.x.spin(1048578),1048578);
assert.equal(two.log.length,0);

for (const [source, names, error] of [
  [pure,[],/entry|function/], [pure,['missing'],/missing/], [pure,['sum','sum'],/Duplicate/],
  ['fn memory() {}',['memory'],/memory/],
  ['fn k(x) { }',['k'],/typed|parameter/],
  ['fn k() { log 3 }',['k'],/kernel/i],
  ['fn k() { wait 1s }',['k'],/kernel/i],
  ['fn k() { let x=random() }',['k'],/kernel/i],
  ['fn k() { let x=read_stdin() }',['k'],/kernel/i],
  ['fn k() { together for i in 0..4 { } }',['k'],/kernel/i],
  ['fn k() {} always {}',['k'],/kernel/i],
  ['use "physics"\nfn k() {}',['k'],/kernel/i],
  ['array a:num[-4] fn k() {}',['k'],/size/],
  ['array a:num[300000000] fn k() {}',['k'],/size/],
  ['fn k() -> num {return 1s + 1m}',['k'],/time|distance/]
]) assert.throws(()=>E.compileKernel(source,names),error,source);

const jobs=fs.readFileSync(path.join(__dirname,'../benchmarks/jobs.eid'),'utf8');
const functions=jobs.slice(jobs.indexOf('fn mandel'),jobs.indexOf('always {'));
const nativeMath=E.instantiateKernel(E.compileKernel(functions,['mandel','planets','primes']));
const reference=require('../benchmarks/jobs.js');
for (const [name,n] of Object.entries({mandel:700,planets:200000,primes:2000000})) {
  assert.equal(nativeMath.x[name](n),reference[name]());
}
assert.deepEqual(nativeMath.log,[]);
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-kernel-'));
try {
  const file=path.join(dir,'source.eid'), output=path.join(dir,'app.wasm');
  fs.writeFileSync(file,src);
  const c=cli('kernel',file,output,'reset','advance','measure','--scalar');
  assert.equal(c.status,0,c.stderr);
  const manifest=JSON.parse(c.stdout);
  assert.equal(manifest.stats.optimizations.vectorized,0);
  assert.equal(manifest.arrays.displacement.n,32769);
  const api=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(output)),{env:{past:()=>assert.fail()}}).exports;
  api.reset(10);
  assert.equal(new Float64Array(api.memory.buffer,manifest.arrays.displacement.a,1)[0],-2);
  assert.notEqual(cli('kernel',file,output,'missing').status,0);
  assert.notEqual(cli('kernel',file,output,'advance','--bogus').status,0);
} finally {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir);
}
console.log('Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed.');
