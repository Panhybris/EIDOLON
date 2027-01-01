'use strict';
const fs=require('node:fs'),path=require('node:path'),E=require('../src/node');
const src=fs.readFileSync(path.join(__dirname,'contact-yard.eid'),'utf8');
const runs=[16,11].map(n=>{
  const libs={...E.LIBS,physics:E.LIBS.physics.replace('const CONTACT_FIELDS = 11','const CONTACT_FIELDS = '+n)};
  const c=E.compile(src,libs,{seed:31337});
  const g=E.headless(()=>c);
  g.step(60);
  return {n,g,start:E.shot(g.game),samples:[]};
});
for(let i=-6;i<40;i++) {
  for(const {g,start,samples} of runs) {
    E.unshot(g.game,start);
    const t=performance.now();
    for(let j=0;j<48;j++) g.x.step(); // exclude replay checkpoints and host setup
    if(i>=0) samples.push(performance.now()-t);
  }
  runs.reverse();
}
require('node:assert/strict').deepEqual(E.pack(runs[0].g.game),E.pack(runs[1].g.game));
for(const {n,g,samples} of runs) {
  samples.sort((a,b)=>a-b);
  console.log({stride:n,bytes:g.mem.buffer.byteLength,medianMs:samples[19],p95Ms:samples[37]});
}
