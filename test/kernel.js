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
const numeric=E.instantiateKernel(E.compileKernel(functions,['mandel','planets','primes']));
const reference=require('../benchmarks/jobs.js');
for (const [name,n] of Object.entries({mandel:700,planets:200000,primes:2000000})) {
  assert.equal(numeric.x[name](n),reference[name]());
}
assert.deepEqual(numeric.log,[]);
// Seeded straight-line programs include repeated stores and independent
// reference execution. A wrong forwarded value can affect every later pass.
const next=E.verify.random(1351);
const pick=options=>options[Math.floor(next()*options.length)];
for (let seed=0; seed<60; ++seed) {
  const array=()=>pick(['a','b','c'])+'[i]';
  const value=()=>pick([array(),'scale','0.25','(-0.5)','1.0']);
  const lines=Array.from({length:1+seed%5},()=>
    array()+pick([' = ',' += ',' -= '])+array()+pick([' + ',' - ',' * ',' / '])+value());
  const text='array a:num[35] array b:num[35] array c:num[35]\n'+
    'fn go(n:int,scale:num) { for i in '+(seed%3)+'..n {\n'+lines.join('\n')+'\n} }';
  const variants=[false,true].map(optimize=>E.instantiateKernel(E.compileKernel(text,['go'],{optimize})));
  assert.equal(variants[1].c.stats.optimizations.vectorized,1,text);
  const buffer=(r,k)=>new Float64Array(r.mem.buffer,r.c.arrays[k].a,36);
  for (const r of variants) {
    for (const k of ['a','b','c']) {
      const v=buffer(r,k);
      for (let i=0;i<35;i++) v[i]=(i-17)*(k.charCodeAt(0)-96)*0.0625;
    }
    for (const n of [-1,0,1,2,7,32,35,36]) r.x.go(n,1.125);
  }
  for (const k of ['a','b','c']) assert.deepEqual(buffer(variants[0],k),buffer(variants[1],k),text);
  assert.deepEqual(variants[0].log,variants[1].log,text);
}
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
  const game=cli('build',file,output,'--scalar');
  assert.equal(game.status,0,game.stderr);
  assert.equal(JSON.parse(game.stdout).stats.optimizations.vectorized,0);
  assert.ok(WebAssembly.validate(fs.readFileSync(output)));
  const plain=cli('check',file,'--O0');
  assert.equal(plain.status,0,plain.stderr);
  assert.equal(JSON.parse(plain.stdout).stats.optimizations.squares,0);
  assert.notEqual(cli('check',file,'--bogus').status,0);
} finally {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir);
}
console.log('Numerical modules, typed exports, imports, cache isolation, bounds, budgets and CLI passed.');
