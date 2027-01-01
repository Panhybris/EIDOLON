// EIDOLON's helping hands: the other cores of the processor. Each one runs the same compiled game on the same memory.
// They sleep until a "together" loop comes, take small portions of it until nothing is left, and sleep again.
(function (E) {
'use strict';
const GEN = 0, NEXT = 1, DONE = 2, OPEN = 3, ACTIVE = 4, SLOT = 5, END = 6, STEP = 7, READY = 8, ERR = 9;
const HELPER = `const go=({hands,memory,ctrl})=>{const C=new Int32Array(ctrl);let past=0;const no=()=>{throw new Error('not here')};
const mod=new WebAssembly.Module(hands),std={};
// Library workers share the main module's imports. Only the main instance
// runs instrumented user loops. Shared user loops stay on the original path.
for(const m of WebAssembly.Module.imports(mod)){
  if(m.name.startsWith('std_'))std[m.name]=no;
  if(m.name==='loopHit')std.loopHit=()=>{};
}
const x=new WebAssembly.Instance(mod,{env:{...std,memory,exp:Math.exp,log:Math.log,pow:Math.pow,atan2:Math.atan2,contract:no,print:no,save:no,load:no,saved:no,busy:no,numbers:no,past:()=>{past++},together:(s,a,z)=>x.part(s,a,z)}}).exports;
let gen=Atomics.load(C,${GEN});Atomics.add(C,${READY},1);for(;;){let n=0;while(Atomics.load(C,${GEN})===gen&&n++<30000);if(n>30000)Atomics.wait(C,${GEN},gen);gen=Atomics.load(C,${GEN});Atomics.add(C,${ACTIVE},1);
if(Atomics.load(C,${OPEN})){const s=C[${SLOT}],z=C[${END}],k=C[${STEP}];for(;;){const i=Atomics.add(C,${NEXT},k);if(i>=z)break;const e=Math.min(z,i+k);try{x.part(s,i,e)}catch(q){Atomics.store(C,${ERR},1)}Atomics.add(C,${DONE},e-i)}}Atomics.sub(C,${ACTIVE},1)}};`;
const node = typeof process !== 'undefined' && !!process.versions?.node;
E.cores = node ? require('os').availableParallelism() : globalThis.navigator?.hardwareConcurrency || 1;
E.canShare = () => typeof SharedArrayBuffer !== 'undefined' && (node || !!globalThis.crossOriginIsolated) && E.cores > 1 && E.MAXHANDS !== 0;
const start = data => { if (node) { const { Worker } = require('worker_threads'); const w = new Worker(`const {workerData}=require('worker_threads');${HELPER}go(workerData)`, { eval: true, workerData: data }); w.unref(); w.on('error', () => { }); return w; } const u = URL.createObjectURL(new Blob([`${HELPER}onmessage=e=>go(e.data)`], { type: 'text/javascript' })), w = new Worker(u); w.postMessage(data); return w; };
// N: { c, mem, x }. Gives the function the game calls for each shared loop
E.hands = function (N) {
  const cost = new Map(), H = { jobs: 0, shared: 0, stop() { for (const w of ws) w.terminate(); ws = []; } }; let ws = [], C = null, last = -1, busy = false, asked = false; const count = Math.max(0, Math.min(E.MAXHANDS ?? 5, E.cores - 1));
  const alone = (s, a, z) => { const t = performance.now(); N.x.part(s, a, z); const k = cost.get(s) || { ms: 0, n: 0 }; k.ms = k.ms * .8 + (performance.now() - t); k.n = k.n * .8 + (z - a); cost.set(s, k); };
  H.run = (s, a, z) => {
    if (z <= a) return; H.jobs++; const k = cost.get(s), n = z - a, all = k && k.n ? k.ms / k.n * n : 0; // how long would one core need?
    if (busy || !N.c.hands || n < 2 || all < (performance.now() - last < .1 ? .03 : .12)) return alone(s, a, z); if (!asked) { asked = true; C = new Int32Array(new SharedArrayBuffer(64)); const hands = N.c.hands(); for (let i = 0; i < count; i++) ws.push(start({ hands, memory: N.mem, ctrl: C.buffer })); }
    if (!Atomics.load(C, READY)) return alone(s, a, z); H.shared++; busy = true; const step = Math.max(1, Math.ceil(n / (8 * (count + 1)))), t = performance.now(); C[SLOT] = s; C[END] = z; C[STEP] = step; Atomics.store(C, NEXT, a); Atomics.store(C, DONE, 0); Atomics.store(C, OPEN, 1); Atomics.add(C, GEN, 1); Atomics.notify(C, GEN);
    let mine = 0, bad = null; try { for (;;) { const i = Atomics.add(C, NEXT, step); if (i >= z) break; const e = Math.min(z, i + step); try { N.x.part(s, i, e); } catch (q) { bad = q; } mine += e - i; Atomics.add(C, DONE, e - i); } while (Atomics.load(C, DONE) < n); Atomics.store(C, OPEN, 0); while (Atomics.load(C, ACTIVE) > 0); } finally { busy = false; }
    last = performance.now(); const took = last - t; if (mine) { k.ms = k.ms * .8 + took; k.n = k.n * .8 + mine; } if (bad) throw bad; if (Atomics.exchange(C, ERR, 0)) throw new Error('A part of a "together" loop failed on another core');
  }; return H;
};
})(globalThis.EID ??= {});
