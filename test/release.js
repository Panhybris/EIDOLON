'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-release-'));
function cli(...args) {
  return spawnSync(process.execPath,[path.resolve(__dirname,'../tools/eid.js'),...args],{cwd:root,windowsHide:true,encoding:'utf8'});
}
try {
  assert.notEqual(cli('doctor','unknown-target').status,0);
  const a=path.join(root,'a'),b=path.join(root,'b');
  for(const dir of [a,b]){
    const r=cli('sample',dir);
    assert.equal(r.status,0,r.stderr.slice(0,200));
    const app=spawnSync(process.execPath,['dist/app.cjs'],{cwd:dir,windowsHide:true,encoding:'utf8'});
    assert.equal(app.status,0,app.stderr);
    assert.equal(app.stdout.trim(),'73');
    const inventory=JSON.parse(fs.readFileSync(path.join(dir,'dist/inventory.json')));
    assert.equal(inventory.runtime,process.versions.node);
    assert.ok(inventory.inputs['project/main.eid']);
    assert.ok(inventory.inputs['tool/src/compiler.js']);
    assert.ok(inventory.outputs['THIRD_PARTY_NOTICES.md']);
    assert.ok(inventory.outputs['app.cjs']);
  }
  for(const name of fs.readdirSync(path.join(a,'dist'),{recursive:true})){
    if(fs.statSync(path.join(a,'dist',name)).isFile())
      assert.ok(fs.readFileSync(path.join(a,'dist',name)).equals(fs.readFileSync(path.join(b,'dist',name))),name);
  }
  assert.notEqual(cli('sample',a).status,0);
  assert.equal(cli('diff-release','a/dist','b/dist').status,0);
  fs.appendFileSync(path.join(b,'dist/app.cjs'),'\n');
  const diff=cli('diff-release','a/dist','b/dist');
  assert.equal(diff.status,1);
  assert.match(diff.stdout,/app.cjs/);
  console.log('Two clean builds matched byte for byte and a changed output was identified.');
}finally{fs.rmSync(root,{recursive:true,force:true});}
