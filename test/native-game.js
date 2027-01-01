'use strict';
// With --build, compile in a new temporary directory. Otherwise compare an existing bundle.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const E=require('../src/node'), {createLiveState}=require('../tools/play');
const {instantiate}=require('../tools/native-addon');
const file=path.resolve(__dirname,'../examples/citadel_slice.eid');
const source=fs.readFileSync(file,'utf8');
const input=process.argv[2];
const build=!input || input==='--build';
if (build && (!process.env.NODE_INCLUDE || !process.env.WABT_ROOT)) {
  console.log('Skipped native game build, set NODE_INCLUDE, NODE_LIB, WABT_ROOT and ZIG');
  process.exit(0);
}
const dir=build ? fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-game-')) : path.resolve(input);
if (build) require('../tools/build-game').buildGame(file,dir,E,['--native','--dev']);
assert.ok(!fs.existsSync(path.join(dir,'game.wasm')));
for(const name of ['THIRD_PARTY_NOTICES.md','licenses/Apache-2.0.txt','licenses/native-runtime.txt','dependencies.json'])
  assert.ok(fs.existsSync(path.join(dir,name)),name);
const addon=require(path.join(dir,'game.node'));
const create=instantiate(addon);
assert.throws(()=>addon.step(new ArrayBuffer(16),{}));
const make=instantiate=>{
  const live=createLiveState();
  const g=E.headless(()=>E.compile(source,E.LIBS,{simd:false, optimize:!build, shared:false}),{live,instantiate});
  return {g,live};
};
const a=make(),b=make(create);
assert.notEqual(a.g.mem.buffer,b.g.mem.buffer);
for(let t=0;t<150;t++) {
  for(const {g,live} of [a,b]) {
    live.dt=1/60;
    if(t===3) live.keys.add(87);
    if(t===28) live.keys.clear();
    if(t===31) live.pressed.add(32);
    if(t===48) live.pressed.add(116);
    if(t===74) live.pressed.add(120);
    g.step(); g.render();
    live.pressed.clear();
  }
  assert.deepEqual(b.live.cmds,a.live.cmds,'render and sound commands at tick '+t);
  a.live.cmds.length=b.live.cmds.length=0;
}
assert.deepEqual(b.g.log,a.g.log);
assert.deepEqual(E.pack(b.g.game),E.pack(a.g.game));
const bad=create(new Proxy({}, {get(){throw Error('intentional host failure');}}));
assert.throws(()=>bad.exports.init(),/intentional host failure/);
const temporary=create({});
temporary.exports.memory.buffer.transfer();
assert.throws(()=>temporary.exports.step(),/Detached|Invalid/);
const second=make(create);
assert.notEqual(second.g.mem.buffer,b.g.mem.buffer);
second.g.step();
console.log('Native Citadel agrees over 150 ticks, movement, jumping, save/load, rendering, traps and multiple instances');
