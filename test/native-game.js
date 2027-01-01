'use strict';
// Exercise the package as a player would, with no toolchain on PATH.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const E=require('../src/node'), {createLiveState}=require('../tools/play');
const {mirrorKeys}=require('../tools/live-shared');
const file=path.resolve(__dirname,'../examples/citadel_slice.eid');
const source=fs.readFileSync(file,'utf8');
const input=process.argv[2], build=!input || input==='--build' || input==='--gpu';
if (build && (process.platform!=='win32' || !process.env.WABT_ROOT)) {
  console.log('Skipped native game build, requires Windows x64, WABT_ROOT, Zig and the Film build');
  process.exit(0);
}
const dir=build ? fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-game-')) : path.resolve(input);
delete process.env.NODE_INCLUDE;
delete process.env.NODE_LIB;
if (build) require('../tools/build-game').buildGame(file,dir,E,['--native','--dev']);
for(const name of ['game.wasm','game.node','play.cjs','node.exe'])
  assert.ok(!fs.existsSync(path.join(dir,name)),name+' left in package');
for(const name of ['Play.exe','game.dll','THIRD_PARTY_NOTICES.md','licenses/Apache-2.0.txt','licenses/native-runtime.txt','dependencies.json'])
  assert.ok(fs.existsSync(path.join(dir,name)),name);
assert.doesNotMatch(fs.readFileSync(path.join(dir,'Play.cmd'),'utf8'),/node/i);
// Inspect the PE32+ import table without relying on an installed Visual Studio SDK.
function dependencies(name) {
  const b=fs.readFileSync(path.join(dir,name)), pe=b.readUInt32LE(60);
  assert.equal(b.readUInt32LE(pe),0x4550);
  assert.equal(b.readUInt16LE(pe+4),0x8664);
  const opt=pe+24, sections=opt+b.readUInt16LE(pe+20);
  assert.equal(b.readUInt16LE(opt),0x20b);
  function offset(rva) {
    for(let i=0;i<b.readUInt16LE(pe+6);i++) {
      const p=sections+i*40, delta=rva-b.readUInt32LE(p+12);
      if(delta>=0 && delta<b.readUInt32LE(p+16)) return b.readUInt32LE(p+20)+delta;
    }
    throw Error('Invalid PE section in '+name);
  }
  const dlls=[];
  for(let p=offset(b.readUInt32LE(opt+120));b.readUInt32LE(p+12);p+=20) {
    const start=offset(b.readUInt32LE(p+12));
    dlls.push(b.toString('ascii',start,b.indexOf(0,start)));
  }
  assert.ok(dlls.length);
  return dlls;
}
for(const name of ['game.dll','Play.exe']) {
  const imports=dependencies(name);
  assert.doesNotMatch(imports.join(' '),/node/i);
  console.log(name+' imports '+imports.join(', '));
}
function play(args) {
  return execFileSync(path.join(dir,'Play.exe'),args,{cwd:process.cwd(),encoding:'utf8',timeout:args.includes('--headless')?180000:60000,
    env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^path$/i.test(k))),
      PATH:process.env.SystemRoot+'\\System32',NODE_PATH:'',NODE_OPTIONS:''},
    maxBuffer:48*1024*1024,windowsHide:true});
}
const script='3:87:down,28:87:up,31:32:tap,48:116:tap,74:120:tap';
const args=['--trace','--bench','150','--script',script];
const lines=play([...args,'--trace-state']).trim().split(/\r?\n/);
const buffer=Uint8Array.from(Buffer.from(lines.pop(),'base64')).buffer;
assert.deepEqual(play(args).trim().split(/\r?\n/),lines,'native replay must repeat exactly');
const frames=lines.map(x=>JSON.parse(x));
assert.equal(frames.length,150);
const live=createLiveState();
const g=E.headless(()=>E.compile(source,E.LIBS,{simd:false,optimize:!build,shared:false}),{live});
// atan2 is supplied by each platform. Require matching Film float components
// and check the underlying double separately for the guards' yaw only.
function checkYaw(a,b) {
  assert.equal(Math.fround(a),Math.fround(b));
  assert.ok(Math.abs(a-b)<=2*Number.EPSILON*Math.abs(b),a+' vs '+b);
}
for(let t=0;t<150;t++) {
  for(const [f,vk,act] of script.split(',').map(s=>s.split(':'))) if(+f===t) {
    if(act==='up') live.keys.delete(+vk);
    else {live.pressed.add(+vk);live.keys.add(+vk);}
  }
  mirrorKeys(g,live,E);
  g.step();g.render();
  if(!live.cmds.some(x=>x[0]==='frame'))live.cmds.push(['frame']);
  const expected=JSON.parse(JSON.stringify(live.cmds));
  for (const [i,row] of expected.entries()) if(row[0]==='move' && row[1]>=30 && row[1]<=32) {
    checkYaw(frames[t].commands[i][6],row[6]);
    row[6]=frames[t].commands[i][6];
  }
  assert.deepEqual(frames[t].commands,expected,'draw/audio commands at '+t);
  live.cmds.length=0;
  live.pressed.clear();
  live.keys.clear();
  if(t>=3 && t<27)live.keys.add(87);
}
assert.equal(frames.at(-1).saves,1);
assert.equal(frames.at(-1).loads,1);
assert.deepEqual(g.log,[]);
assert.equal(buffer.byteLength,g.mem.buffer.byteLength);
const yaw=g.c.arrays.nav_ayaw;
const actual=new Float64Array(buffer,yaw.a,yaw.n);
const expected=new Float64Array(g.mem.buffer,yaw.a,yaw.n);
for(let i=0;i<yaw.n;i++) checkYaw(actual[i],expected[i]);
actual.set(expected);
const packed=E.pack({c:g.c,mem:{buffer}});
const reference=E.pack(g.game);
assert.ok(Buffer.from(packed).equals(reference),'saved state mismatch');
// Key transitions from the feedback-driven route in test/engine3d.js.
const route='0:65:down,0:83:down,1:83:up,1:87:down,51:87:up,65:65:up,65:116:tap,'+
  '67:68:down,118:68:up,118:87:down,272:65:down,282:87:up,282:65:up,282:120:tap';
const trip=play(['--trace','--bench','284','--script',route]).trim().split(/\r?\n/).map(x=>JSON.parse(x));
const hud=t=>trip[t].commands.filter(c=>c[0]==='hud_text').map(c=>c[1]).join(' ');
assert.match(hud(64),/SANCTUM KEY ACQUIRED/);
assert.ok(trip.some((_,i)=>hud(i).includes('GATE OPEN')));
assert.match(hud(281),/SANCTUM CLEARED/);
assert.equal(trip[283].loads,1);
assert.match(hud(283),/KEY 1\/1.*CHECKPOINT SAVED/);
const metrics=JSON.parse(play(['--logic-bench','90']));
assert.ok(metrics.medianMs>0 && metrics.p95Ms>=metrics.medianMs && metrics.frames===90);
assert.ok(metrics.allocatingFrames>=0 && metrics.allocatingFrames<=90 && metrics.elapsedMs>0);
console.log('Native Citadel passed the parity replay and a 284-tick key, gate, victory and reload route');
if (process.argv.includes('--gpu')) {
  const out=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-film-'));
  const image=path.join(out,'citadel.png'),sound=path.join(out,'citadel.wav');
  play(['--headless','--size','1280x720','--spp','1','--bench','60','--script',route,
    '--capture','50:'+image,'--dump-audio',sound]);
  assert.equal(fs.readFileSync(image).subarray(1,4).toString(),'PNG');
  assert.ok(fs.statSync(image).size>10000);
  assert.equal(fs.readFileSync(sound).subarray(0,4).toString(),'RIFF');
  assert.ok(fs.statSync(sound).size>48000);
  console.log('Rendered Citadel and captured a frame and one second of audio without Node on PATH');
}

if (build) {
  const probe=path.join(dir,'probe.eid');
  const make=()=>require('../tools/build-game').buildGame(probe,dir,E,['--native','--dev']);
  fs.writeFileSync(probe,`array cells:num[8192]
  on start {
    live_mesh_preset(2, "box", 2.0, 2.0, 2.0)
    live_instance(3, 2, 1, 0.0, 0.0, 6.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0)
    assert live_raycast(0,0,0,0,0,1,20) == 5
    live_move(3, 0,0,3, 0,0,0, 1,1,1)
    assert live_raycast(0,0,0,0,0,1,20) == 2
    live_hide(3, true)
    assert live_raycast(0,0,0,0,0,1,20) == -1
    audio_bus_volume("music",2.5)
    pad_rumble(0,-1,2,-1)
  }
  always {
    if live_key_pressed(83) { save "test" }
    if live_key_pressed(87) { cells[3500] = 123.0 }
    if live_key_pressed(76) { load "test" }
    if live_key_pressed(67) { assert cells[3500] == 0.0 }
    assert not pad_connected(0)
    assert not live_key_pressed(88)
  }`);
  make();
  const {commands}=JSON.parse(play(['--trace']));
  const replay=play(['--trace','--bench','4','--script','0:83:tap,1:87:tap,2:76:tap,3:67:tap']);
  assert.equal(JSON.parse(replay.trim().split('\n').at(-1)).loads,1);
  assert.deepEqual(commands.slice(-3),[['audio_bus','music',1],['rumble',0,0,1,0],['frame']]);
  assert.throws(()=>play(['--trace','--script','0:88:tap']),/Assertion failed/);
  fs.writeFileSync(probe,'on start { assert arg_count() == 0 }');
  assert.throws(make,/Native Film does not support arg_count/);
  assert.deepEqual(JSON.parse(play(['--trace'])).commands,commands,'failed build replaced the game');
  console.log('Native raycasts, clamps, script, contract failure and unsupported services passed');
}
