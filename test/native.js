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
  assert.equal(built.nativeLoops,2);
  assert.equal(built.repeatedLoops,1);
  for(const [n,k] of [[0,4],[1,1],[9,17],[32,0],[64,1],[65,3],[32769,384]]) {
    const r=run(exe,String(n),String(k));
    assert.equal(r.status,0,r.stderr);
    assert.equal(Number(r.stdout),ref.x.simulate(n,k));
  }
  for(const args of [[],['12x','4'],['2147483648','2'],['1.5','2'],['-1','1'],['32770','3']])
    assert.notEqual(run(exe,...args).status,0);
  assert.match(run(exe,'32770','3').stderr,/needs n/);
  const local=path.join(dir,'check.eid');
  const program=`array p:num[37] array q:num[41]
    fn check(n:int, factor:num) -> num {
      for i in 0..37 { p[i]=i * 0.25 }
      for i in 2..n {
        let old=p[i]
        p[i]=sqrt(abs(q[i]+old)) * factor
        q[i]=(-old) + p[i]/3.0
        p[i]+=q[i]
      }
      for i in 1..36 { q[i]+=q[i-1] }
      let sum=0.0
      for i in 0..37 { sum+=p[i]+q[i] }
      return sum
    }`;
  fs.writeFileSync(local,program);
  assert.equal(build(local,'check','--O3').nativeLoops,1);
  const original=E.compileKernel(program,['check'],{optimize:false});
  for(const n of [-1,0,1,2,3,8,36,37,40]) {
    const r=run(exe,String(n),'-1.375');
    assert.equal(r.status,0,r.stderr);
    assert.equal(Number(r.stdout),E.instantiateKernel(original).x.check(n,-1.375));
    if(n>37) assert.match(r.stderr,/position 37/);
    else assert.equal(r.stderr,'');
  }
  const smooth=`array height:num[67] array result:num[70]
    fn smooth(n:int,factor:num) -> num {
      for i in 0..67 { height[i] = i * 0.125 }
      for i in 2..n {
        result[i] = (height[i-2] + height[i+2]) * factor
        result[i] += height[i] - height[i-1]
      }
      let total=0.0
      for i in 0..70 { total += result[i] }
      return total
    }`;
  fs.writeFileSync(local,smooth);
  assert.equal(build(local,'smooth','--O3').nativeLoops,1);
  const checked=E.compileKernel(smooth,['smooth'],{optimize:false});
  for (const n of [-1,0,1,2,3,7,64,65,66,69,72]) {
    const r=run(exe,String(n),'-1.375');
    assert.equal(r.status,0,r.stderr);
    assert.equal(Number(r.stdout),E.instantiateKernel(checked).x.smooth(n,-1.375));
    if(n>65) assert.match(r.stderr,/position 67/);
    else assert.equal(r.stderr,'');
  }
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
