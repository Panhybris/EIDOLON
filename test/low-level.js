'use strict';
// The first step of docs/LOW-LEVEL-PLAN.md: EIDOLON calls Windows and C.
// node test/low-level.js --native also builds real programs. It needs ZIG and
// WABT_ROOT, and Windows for the question about the screen.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const E=require('../src/node');
const file=path.join(__dirname,'../examples/screen.eid'),src=fs.readFileSync(file,'utf8');
let checks=0;
const c=E.compileKernel(src,['width','mixed']);
assert.deepEqual(c.externals,[
  {provider:'windows',symbol:'GetSystemMetrics',name:'screen',parameters:['int'],result:'int'},
  {provider:'c',symbol:'cos',name:'cosine',parameters:['num'],result:'num'}]);checks++;
// What is not declared stays forbidden, and so does text, which comes in step 2.
assert.throws(()=>E.compileKernel('fn a() -> int { return screen(0) }',['a']),/cannot call "screen"/);checks++;
assert.throws(()=>E.compileKernel('extern c fn puts(s:text) -> int fn a() -> int { return 1 }',['a']),/typed num or int/);checks++;
// An ordinary program that promises to need nothing may not call outside code.
assert.throws(()=>E.compile('extern c fn cosine(x:num) -> num from cos fn a(x:num) -> num needs {} { return cosine(x) } on start { log a(1) }'),/wasm/);checks++;
if(process.argv.includes('--native')){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-low-')),win=process.platform==='win32';
  const ask=(entry,...args)=>{
    const exe=path.join(dir,entry+(win?'.exe':''));
    const b=spawnSync(process.execPath,[path.join(__dirname,'../tools/eid.js'),'native',file,exe,entry],{encoding:'utf8',windowsHide:true});
    assert.equal(b.status,0,b.stderr);
    return spawnSync(exe,args,{encoding:'utf8',windowsHide:true}).stdout.trim();
  };
  try{
    assert.equal(Number(ask('mixed','0.5')),2*Math.cos(.5));checks++;
    if(win){const wide=Number(ask('width'));assert(Number.isInteger(wide)&&wide>=640,'Windows gave no screen width');checks++;console.log(`  Windows says the screen is ${wide} wide`);}
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
console.log(`Low level: ${checks} checks passed.`);
