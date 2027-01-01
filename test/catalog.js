'use strict';
const fs=require('node:fs'),path=require('node:path'),E=require('../src/node'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const expected=Object.values(E.LIBS).reduce((sum,s)=>sum+E.parse(s).filter(d=>d.k==='fn').length,0);
const audit=E.compile('',E.LIBS,{checkLibraries:true});
assert.equal(audit.stats.libraryFunctions,expected);
assert.deepEqual(audit.warnings,[]);
new WebAssembly.Module(audit.wasm);
let count=0;
for(const folder of ['examples','benchmarks']){
  for(const name of fs.readdirSync(path.join(root,folder)).filter(f=>f.endsWith('.eid'))){
    const read=n=>fs.readFileSync(path.join(root,folder,n),'utf8');
    const c=E.compile(read(name),E.LIBS,{tests:true,read});
    new WebAssembly.Module(c.wasm);
    assert.deepEqual(c.warnings.filter(w=>name!=='jobs.eid'||w.code!=='W1001'),[],name);
    count++;
  }
}
console.log(count+' programs and '+expected+' library functions compiled.');
