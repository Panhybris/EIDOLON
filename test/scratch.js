'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
const src=`
scratch first_work:num[65536]
scratch second_work:num[65536]
scratch flags:byte[10]
fn one(n:int)->num {
  flags[0]=3
  first_work[2]+=n
  return first_work[2]+flags[0]
}
fn two(n:int)->num {
  second_work[2]+=n
  return second_work[2]
}`;
const c=E.compileKernel(src,['one','two']);
assert.equal(c.arrays.first_work.a,c.arrays.second_work.a);
assert.notEqual(c.arrays.flags.a,c.arrays.first_work.a);
assert.ok(c.memory.scratch.reusedBytes>=524288);
const g=E.instantiateKernel(c);
assert.deepEqual([g.x.one(5),g.x.two(12),g.x.one(5)],[8,12,8]);
const game=E.run(src+'\nlet cost:num=one(8)');
assert.equal(game.g('cost'),11);
assert.ok(!E.peek(E.pack(game.game)).head.dir.a.first_work);
assert.throws(()=>E.compile(src+'\nlet leak=first_work[0]'),/scratch/);
assert.throws(()=>E.compile(src.replace('second_work[2]+=n','first_work[2]+=n')),/scratch/);
assert.throws(()=>E.compile(src.replace('flags[0]=3','flags[0]=one(n)')),/scratch/);
assert.throws(()=>E.compile(src.replace('flags[0]=3','wait 1s')),/scratch/);
console.log('Function-scoped scratch is zeroed, reused only across disjoint calls and excluded from saves');
