'use strict';
const assert=require('node:assert/strict'),E=require('../src/node');
const src=`let next:int=0
fn step_value()->int { next+=1 return next }
fn price(base:int, tax:int)->int pure { return base*10+tax }
fn store() needs {} { next+=2 }
fn middle() { store() }
fn choose(id:CameraId, eye:WorldPoint)->CameraId pure { return id }
let cam:CameraId=CameraId(3)
let eye:WorldPoint=WorldPoint((1,2,3))
on start {
  log price(tax:step_value(),base:step_value())
  log price(1,2)
  log raw_value(choose(eye:eye,id:cam))
  live_mesh_preset(mesh:MeshId(2), kind:"box", a:1,b:2,c:3)
  live_instance(1,MeshId(2),MaterialId(3),0,1,0,0,0,0,1,1,1)
  log g3d_ray_world(WorldPoint((0,0,0)),WorldDirection((0,0,1)),2)
}`;
const g=E.run(src);
assert.deepEqual(g.log.slice(0,3),['21','12','3']);
assert.deepEqual(g.g('eye'),[1,2,3]);
assert.equal(g.g('cam'),3);
assert.deepEqual(g.c.stateEffects.middle,{reads:['next'],writes:['next']});
assert.deepEqual(g.c.effects.store,[]);
assert.deepEqual(g.c.stateEffects.price,{reads:[],writes:[]});
for(const [a,b,re] of [
  ['base:step_value()','tax:step_value()',/Repeated/],
  ['tax:step_value()','vat:step_value()',/Unknown/],
  ['id:cam','id:MeshId(2)',/CameraId/],
  ['eye:eye','eye:LocalPoint((0,0,0))',/WorldPoint/],
  ['WorldDirection((0,0,1))','WorldVector((0,0,1))',/WorldDirection/],
  ['MaterialId(3)','MeshId(3)',/MaterialId/],
  ['mesh:MeshId(2)','mesh:CameraId(2)',/MeshId/],
  ['middle() {','middle() pure {',/pure.*next/]
])assert.throws(()=>E.compile(src.replace(a,b)),re);
for(const s of ['let a=1 fn f()->num pure { return a }','fn f() pure { let x=random() }','fn f() pure { log "hello" }','array a:int[2] fn f() pure { a[0]=1 }'])
  assert.throws(()=>E.compile(s),/pure/);
console.log('Nominal types, named argument order, pure contracts and state effects passed.');
