'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const E=require('../src/node');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-extern-'));
const file=s=>path.join(tmp,s);
const {Module,O,F64}=E.wasm;
function kernel(scale) {
  const m=new Module(),f=m.func('scale');
  f.ps=[F64];f.rs=[F64];f.code=[O.get(0),O.f64(scale),O.fmul];
  m.exports.push(['scale',f]);
  return m.build();
}
const src=[
  'extern optics fn expand(x:num) -> num from scale',
  'extern timebase fn scale(x:num) -> num',
  'fn convert(x:num) -> num needs { wasm } { return scale(expand(x)) }',
  'on start { log convert(3) }',
  'test "independent" { assert convert(3) == 24 }'
].join('\n');
function invoke(args,ok=true) {
  const p=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true});
  assert.equal(p.status===0,ok,args.join(' ')+'\n'+p.stderr);
  return (ok?p.stdout:p.stderr).trim();
}
try{
  const c=E.compile(src);
  assert.deepEqual(c.externals.map(x=>x.symbol),['scale','scale']);
  assert.throws(()=>E.compile(src.replace('{ wasm }','{}')),/wasm/);
  assert.throws(()=>E.compile(src.replace('x:num','x:text')),/typed num/);
  const a=kernel(2),b=kernel(4);
  const modules=new Map([['optics',a],['timebase',new WebAssembly.Module(b)]]);
  assert.throws(()=>E.run(src),/--wasm optics/);
  assert.throws(()=>E.run(src.replace('from scale','from missing'),{modules}),/no exported/);
  assert.throws(()=>E.run(src.replace('x:num','x:int'),{modules}),WebAssembly.LinkError);
  const imported=new Module();imported.import('host',[],[]);
  assert.throws(()=>E.run(src,{modules:new Map([['optics',imported.build()]])}),/self-contained/);
  assert.deepEqual(E.run(src,{modules}).log,['24']);
  fs.writeFileSync(file('scene.eid'),src);fs.writeFileSync(file('a.wasm'),a);fs.writeFileSync(file('b.wasm'),b);
  const driver=path.resolve(__dirname,'../tools/eid.js');
  const args=['--wasm','optics='+file('a.wasm'),'--wasm','timebase='+file('b.wasm')];
  assert.equal(invoke([driver,'run',file('scene.eid'),...args]),'24');
  assert.match(invoke([driver,'test',file('scene.eid'),...args]),/ok independent/);
  assert.match(invoke([driver,'run',file('scene.eid'),...args,...args],false),/Repeated module/);
  invoke([driver,'build',file('scene.eid'),file('app.cjs')]);
  assert.equal(invoke([file('app.cjs'),...args]),'24');
  console.log('External module checks passed, including CLI and portable build');
} finally {fs.rmSync(tmp,{recursive:true,force:true});}

