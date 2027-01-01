'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
const src=`game { component_rows 2 }
object Pawn {}
let a:entity
let b:entity
let c:entity
let v:num=0
let first:int=0
let second:int=0
let change:int=0
let ok:bool=false
let full:bool=false
on start {
  a=spawn Pawn at (1,1)
  b=spawn Pawn at (2,1)
  c=spawn Pawn at (3,1)
  ok=sparse_put(a,31,42.5)
  ok=sparse_put(a,0,1.0)
  first=sparse_changes(a)
  ok=sparse_put(a,31,42.5)
  second=sparse_changes(a)
  ok=sparse_put(b,7,3.0)
  full=sparse_put(c,7,6.0)
}
always {
  v=sparse_get(a,31)
  if tick==1 {
    ok=sparse_remove(a,0)
    change=sparse_changes(a)
    kill(b)
    ok=sparse_put(c,7,6.0)
  }
  if tick==2 {
    ok=sparse_remove(a,31)
    change=sparse_changes(a)
    v=sparse_get(c,7)
  }
}
`;
const g=E.run(src);
assert.equal(g.g('first'),-2147483647);
assert.equal(g.g('second'),0);
assert.equal(g.g('full'),0);
assert.equal(g.g('ok'),1);
g.step();
assert.equal(g.g('v'),42.5);
assert.equal(g.g('change'),1);
assert.equal(g.g('ok'),1);
const saved=E.pack(g.game);
const restored=E.run(src.replace('rows 2','rows 3'));
assert.ok(E.unpack(restored.game,saved).ok);
const smaller=E.run(src.replace('rows 2','rows 1'));
assert.match(E.unpack(smaller.game,saved).why,/capacity/);
for(const game of [g,restored]) {
  game.step();
  assert.equal(game.g('v'),6);
  assert.equal(game.g('change'),-2147483648);
  assert.deepEqual(game.log,[]);
}
assert.equal(E.compile('').arrays._sparse_data,undefined);
const reuse=E.run(`game { component_rows 1 }
object Marker {}
let old:entity
let current:entity
let good:bool=false
let recycled:int=0
on start {
  old=spawn Marker at (10,10)
  good=sparse_put(old,1,7)
}
always {
  if tick==1 { kill(old) }
  if tick==3 {
    current=spawn Marker at (20,10)
    if not sparse_has(current,1) and not sparse_put(old,0,9) and not sparse_put(current,32,1) {
      good=sparse_put(current,2,9)
      recycled=sparse_changes(current)
    }
  }
}`);
reuse.step(4);
assert.equal(reuse.g('old')&65535,reuse.g('current')&65535);
assert.notEqual(reuse.g('old'),reuse.g('current'));
assert.equal(reuse.g('recycled'),4);
assert.ok(reuse.g('good'));
assert.deepEqual(reuse.log,[]);
console.log('Sparse values, dirty masks, recycled dead rows, save growth, smaller-capacity rejection passed');
