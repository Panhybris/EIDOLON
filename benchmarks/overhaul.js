'use strict';
// A separate process per revision. Keep correctness checks and allocation probes out of the timers.
const path = require('node:path'), fs = require('node:fs'), assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || '.');
const E = require(path.join(root, 'src/node.js'));
const play = require(path.join(root, 'tools/play.js'));
const file = process.argv[3] || 'benchmarks/contact-yard.eid';
const src = fs.readFileSync(file, 'utf8');
const live = play.createLiveState();
const opt = {seed:Number(process.env.EID_BENCH_SEED||31337), shared:false};
const now = () => performance.now();
const time = f => { const t = now(); f(); return now()-t; };
function summary(values) {
  const sorted = values.slice().sort((a,b)=>a-b);
  const pick = p => +sorted[Math.ceil(p*sorted.length)-1].toFixed(4);
  return {n:values.length, median:pick(.5), p95:pick(.95)};
}
const cold=[], edit=[], hot=[];
let c;
for (let i=0; i<11; i++) {
  const cache=E.createCompileCache();
  const build = s => c=E.compile(s,E.LIBS,{...opt,cache});
  cold.push(time(()=>build(src)));
  hot.push(time(()=>build(src)));
  edit.push(time(()=>build(src+'\nlet extra_probe = '+i)));
}
c = E.compile(src,E.LIBS,opt);
const addon = process.argv[4] && path.resolve(process.argv[4]);
const create = addon ? require('../tools/native-addon').instantiate(require(addon)) : undefined;
const game = E.headless(()=>c, {live,instantiate:create});
const frames=[], tick=[], render=[], copies=[];
const step = () => {game.step(); game.render(); live.cmds.length=0;};
for(let i=0;i<60;i++) step();
const cpu = process.cpuUsage(), start = now();
for(let i=0;i<360;i++) {
  const t=now();
  tick.push(time(()=>game.step()));
  render.push(time(()=>game.render()));
  frames.push(now()-t);
  live.cmds.length=0;
}
const ms=now()-start, cost=process.cpuUsage(cpu);
const corePercent=(cost.user+cost.system)/10/ms;
const saved = E.shot;
let slices=0, bytes=0;
E.shot=(...args)=>{ const s=saved(...args); copies.push(s.bytes); return s; };
const restore=[];
for(const T of [Uint8Array, Int32Array]) {
  const original=T.prototype.slice;
  T.prototype.slice=function(...args) {
    const v=original.apply(this,args);
    slices++; bytes+=v.byteLength; return v;
  };
  restore.push(()=>delete T.prototype.slice);
}
for(let i=0;i<120;i++) step();
for(const f of restore) f();
assert.deepEqual(game.log,[]);
const digest = require('node:crypto').createHash('sha256').update(E.pack(game.game)).digest('hex');
console.log(JSON.stringify({file, coldMs:summary(cold),editMs:summary(edit),hitMs:summary(hot),
  tickMs:summary(tick),renderCommandsMs:summary(render),frameCPUms:summary(frames),corePercent,
  snapshotBytes:summary(copies),typedSlicesPer120:slices,sliceBytes:bytes,arena:game.game.rewindStats,
  peakProcessKiB:process.resourceUsage().maxRSS,linearBytes:game.mem.buffer.byteLength,
  codeBytes:addon?fs.statSync(addon).size:c.wasm.length,digest}));
