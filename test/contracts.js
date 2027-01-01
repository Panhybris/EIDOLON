'use strict';
const assert=require('node:assert/strict'),E=require('../src/node');
// The original host advanced a 24-byte property by 16 bytes. The next
// actor wrote 4 over actor one's z. Preserve what that save actually held.
const rig='game "Rig" { capacity 64 }\nobject A { eye:vec3=(1,2,3) }\non start { let a=spawn A let b=spawn A b.eye=(4,5,6) log a.eye.z log b.eye.z }';
const bytes=require('node:zlib').gunzipSync(Buffer.from(require('node:fs').readFileSync(require('node:path').join(__dirname,'rig-8899030.b64'),'utf8'),'base64'));
for(const optimize of [false,true]){
  const pair=E.run(rig,{optimize});
  assert.deepEqual(pair.log,['3','6']);
  const clean=E.pack(pair.game,pair.game.first);
  assert.ok(E.unpack(pair.game,bytes).ok);
  assert.deepEqual(pair.p('eye',1),[1,2,4]);
  assert.deepEqual(pair.p('eye',2),[4,5,6]);
  assert.ok(E.unpack(pair.game,clean).ok);
  assert.deepEqual(pair.p('eye',1),[1,2,3]);
  assert.deepEqual(pair.p('eye',2),[4,5,6]);
}
const actor=E.run('object A { eye:WorldPoint=WorldPoint((1,2,3)) }\non start { spawn A }');
assert.deepEqual(actor.p('eye',1),[1,2,3]);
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
