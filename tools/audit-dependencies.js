'use strict';
// A closed list of reviewed archives. An SPDX label by itself never approves
// a new package. Checking the lock and notices is safe without node_modules.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const inventory=require('../dependencies.json');
const studio='film/tools/studio/';
const licenses=new Set(['MIT','Apache-2.0']);
function audit(lock,known=inventory) {
  const pkg=JSON.parse(read(studio+'package.json'));
  const notices=read('THIRD_PARTY_NOTICES.md');
  assert.equal(lock.lockfileVersion,3);
  assert.deepEqual(pkg.dependencies,lock.packages[''].dependencies,'manifest and lock differ');
  const expected=Object.fromEntries(known.studio.map(row=>['node_modules/'+row.name,row]));
  const keys=Object.keys(lock.packages).filter(Boolean).sort();
  assert.deepEqual(keys,Object.keys(expected).sort(),'Unreviewed dependency inventory change');
  for(const key of keys) {
    const row=expected[key],p=lock.packages[key];
    assert.ok(licenses.has(p.license)&&p.license===row.license,'Unreviewed license for '+key);
    assert.equal(p.version,row.version,'Unreviewed version for '+key);
    assert.equal(p.integrity,row.integrity,'Unreviewed integrity for '+key);
    assert.equal(p.resolved,row.source,'Unreviewed source for '+key);
    assert.deepEqual(p.dependencies||{},row.dependencies,'Dependency edges changed for '+key);
    if(row.direct) assert.equal(pkg.dependencies[row.name],row.version);
    for(const n of Object.keys(row.dependencies)) assert.ok(expected['node_modules/'+n],'Missing transitive package '+n);
    assert.ok(notices.includes('## '+row.name+' '+row.version+' ('+row.license+')'),'Missing credit for '+key);
  }
  for(const field of ['devDependencies','optionalDependencies','peerDependencies','bundledDependencies','overrides'])
    assert.ok(!pkg[field],'New package group needs review: '+field);
  assert.ok(!/<(?:PackageReference|ProjectReference|Reference)\b/i.test(read('film/film.csproj')),'Review new renderer dependency');
  assert.ok(read('licenses/Apache-2.0.txt').includes('Grant of Patent License'));
  assert.ok(read('licenses/native-runtime.txt').includes('Copyright Node.js contributors'));
  return keys;
}
if(require.main===module) {
  const keys=audit(JSON.parse(read(studio+'package-lock.json')));
  console.log('Verified '+keys.length+' pinned Studio packages, renderer reference list and required notices.');
}
module.exports={audit};
