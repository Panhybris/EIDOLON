'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const E = require('../src/node');
const src = fs.readFileSync(path.join(__dirname, '../benchmarks/contact-yard.eid'), 'utf8');
const run = libs => E.headless(room=>E.compile(src,libs,{seed:31337,room}));
const compact = run(E.LIBS);
assert.equal(compact.c.arrays.tmp_q.n, compact.c.max * 4 * 22);
const reference = run({...E.LIBS,physics:E.LIBS.physics.replace('const CONTACT_FIELDS = 11','const CONTACT_FIELDS = 16')});
assert.equal(reference.c.arrays.tmp_q.n, reference.c.max * 4 * 32);
assert.equal(reference.mem.buffer.byteLength - compact.mem.buffer.byteLength,1310720);
const points = new Set();
const view = (g,n,T) => new T(g.mem.buffer,g.c.arrays[n].a,g.c.arrays[n].n);
const old=view(reference,'tmp_q',Float64Array), fresh=view(compact,'tmp_q',Float64Array);
const counts=view(compact,'c_n',Int32Array);
let warm=0;
for(let t=0;t<240;t++) {
  for(const g of [reference,compact]) g.step();
  assert.equal(compact.g('c_count'),reference.g('c_count'));
  for(let i=0;i<compact.g('c_count');i++) {
    points.add(counts[i]);
    for(let j=2*i;j<2*i+counts[i];j++) {
      for(let f=0;f<11;f++) assert.equal(fresh[j*11+f],old[j*16+f]);
      if(fresh[j*11+9]>0) warm++;
    }
  }
  if(t===119 || t===239) {
    const save=E.pack(reference.game);
    assert.deepEqual(E.pack(compact.game),save);
    if(t===119) for(const g of [compact,reference]) assert.ok(E.unpack(g.game,save).ok);
  }
}
assert.deepEqual(points,new Set([1,2]));
assert.ok(warm>0);
assert.deepEqual(compact.log,[]);
console.log('240 ticks, both manifold sizes, impulses and cross-layout saves agree');
