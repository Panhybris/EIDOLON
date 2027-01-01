'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {audit}=require('../tools/audit-dependencies');
const lock=JSON.parse(fs.readFileSync(path.join(root,'film/tools/studio/package-lock.json')));
const inventory=require('../dependencies.json');
assert.equal(audit(lock,inventory).length,5);
for(const value of [undefined,'unknown','research-only','CC-BY-NC-4.0','GPL-3.0']) {
  const next=structuredClone(lock);
  next.packages['node_modules/tiny-inflate'].license=value;
  assert.throws(()=>audit(next,inventory),/license/);
}
const unreviewed=structuredClone(lock);
unreviewed.packages['node_modules/new-thing']={version:'1.0',license:'MIT'};
assert.throws(()=>audit(unreviewed,inventory),/inventory/);
const replaced=structuredClone(lock);
replaced.packages['node_modules/three'].integrity='sha512-changed';
assert.throws(()=>audit(replaced,inventory),/integrity/);
console.log('Pinned Studio package graph, notices, transitive licenses and rejection cases passed');
