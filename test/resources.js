'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node');
const src = 'game { instances 512 particles 40 fibers 10 memory 14000000 }';
const c = E.compile(src);
assert.equal(c.arrays.tmp_inst.n,512*20);
assert.equal(c.arrays.p_x.n,40);
assert.equal(c.arrays.fib_frame.n,256*11); // one overflow slot
const kernel = E.compileKernel('array xs: num[20] fn count() -> int { return 7 }',['count']);
for(const build of [c,kernel,E.compile('')]) {
  const m=build.memory;
  assert.equal(m.reservedBytes, build.pages*65536);
  assert.equal(m.reservedBytes,m.temporaryBytes+m.persistentBytes+m.staticBytes+m.slackBytes);
  assert.equal(m.committedBytes,null);
  assert.equal(m.peakBytes,null);
  for(const [name,d] of Object.entries(build.arrays)) {
    const row=m.regions.find(r=>r.name===name && r.kind==='array');
    assert.equal(row.offset,d.a);
    assert.equal(row.elements,d.n);
    assert.ok(row.offset+row.bytes<=m.reservedBytes);
  }
}
assert.throws(()=>E.compile('game { memory 1000 }'), /budget/);
for (const n of ['-2','0','1.1','4294967296']) assert.throws(()=>E.compile('game { particles '+n+' }'));
assert.throws(()=>E.compile('array huge: num[4294967297]'),/size/);
const g=E.run(src);
const held=E.shot(g.game);
g.step(6);
const allocations=g.game.rewindStats.allocations;
g.step(60);
assert.equal(g.game.rewindStats.allocations,allocations);
assert.ok(g.game.rewindStats.reuses>0);
E.unshot(g.game,held);
assert.equal(g.g('tick'),0);
const before=E.pack(g.game);
const set=(game,n,v)=>new Int32Array(game.mem.buffer,game.c.globals[n].a,1)[0]=v;
for(const [n,v] of [['p_n',41],['fib_hi',12]]) {
  const big=E.run('');
  set(big,n,v);
  assert.match(E.unpack(g.game,E.pack(big.game)).why,/capacity/);
  assert.deepEqual(E.pack(g.game),before);
}
// Sparse cold spans, final partial pages and zeroing on restore.
const arena={stats:{allocations:0,reuses:0}};
const heap=g.c.arrays.str_heap;
const bytes=new Uint8Array(g.mem.buffer,heap.a,heap.n);
bytes[13]=21;
bytes[heap.n-1]=37;
const snap=E.shot(g.game,arena);
bytes.fill(15);
E.unshot(g.game,snap);
assert.deepEqual([bytes[13],bytes[70000],bytes.at(-1)],[21,0,37]);
assert.ok(E.unpack(E.run('').game,before).ok);
console.log('application and kernel reports, capacity checks, replay lifetime and save bounds passed');
