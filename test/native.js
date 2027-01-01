'use strict';
// Requires WABT_ROOT and Zig. No changes to the caller's toolchain or PATH.
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {spawnSync}=require('node:child_process');
const E=require('../src/node');
const root=path.join(__dirname,'..'), dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-aot-'));
const exe=path.join(dir,process.platform==='win32'?'run.exe':'run');
const cli=path.join(root,'tools/eid.js');
function run(bin,...args) {
  const r=spawnSync(bin,args,{encoding:'utf8', windowsHide:true,timeout:600000});
  if (r.error) throw r.error;
  return r;
}
function build(file,name,opt) {
  const r=run(process.execPath,cli,'native',file,exe,name,opt);
  assert.equal(r.status,0,r.stderr);
  assert.ok(fs.statSync(exe).size>0);
  return JSON.parse(r.stdout);
}
try {
  const file=path.join(root,'benchmarks/oscillator.eid');
  const src=fs.readFileSync(file,'utf8');
  const ref=E.instantiateKernel(E.compileKernel(src,['simulate'],{
    read:n=>fs.readFileSync(path.join(path.dirname(file),n),'utf8'),optimize:false
  }));
  const built=build(file,'simulate','--O3');
  assert.equal(built.profile,'O3');
  for(const [n,k] of [[0,4],[1,1],[9,17],[32769,384]]) {
    const r=run(exe,String(n),String(k));
    assert.equal(r.status,0,r.stderr);
    assert.equal(Number(r.stdout),ref.x.simulate(n,k));
  }
  for(const args of [[],['12x','4'],['2147483648','2'],['1.5','2'],['-1','1'],['32770','3']])
    assert.notEqual(run(exe,...args).status,0);
  assert.match(run(exe,'32770','3').stderr,/needs n/);
  const local=path.join(dir,'check.eid');
  fs.writeFileSync(local,'fn f(x:num,k:int) -> num budget 3 { let y = x for i in 0..k { y = y * 0.5 } return y }');
  build(local,'f','--O0');
  assert.equal(Number(run(exe,'4.5','2').stdout),1.125);
  assert.match(run(exe,'4.5','4').stderr,/loop budget/);
  fs.writeFileSync(local,'fn f(x:num) -> num {return x^2}');
  build(local,'f','--Os');
  assert.equal(Number(run(exe,'-3.25').stdout),10.5625);
  fs.writeFileSync(local,'fn f(x:num) -> num {return ln(x)}');
  assert.match(run(process.execPath,cli,'native',local,exe,'f','--O3').stderr,/--libm/);
  assert.equal(run(process.execPath,cli,'native',local,exe,'f','--O3','--libm').status,0);
  assert.equal(Number(run(exe,'1').stdout),0);
  fs.writeFileSync(local,'array b:int[2] fn first(k:int, take:bool) -> int { if take { b[k]=1 } return b[0]-1 }');
  build(local,'first','--O3');
  assert.equal(Number(run(exe,'0','1').stdout),0);
  assert.equal(Number(run(exe,'0','0').stdout),-1);
  assert.notEqual(run(exe,'0','2').status,0);
  assert.match(run(exe,'4','1').stderr,/position 4/);
  const before=fs.readFileSync(exe);
  assert.notEqual(run(process.execPath,cli,'native',local,exe,'missing').status,0);
  assert.deepEqual(fs.readFileSync(exe),before);
} finally {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir);
}
console.log('Native O3/O0/Os outputs, host-free code, argument validation, range and budget failures passed.');
