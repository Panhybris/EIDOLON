'use strict';
const fs=require('node:fs'),path=require('node:path');
const E=require(path.resolve(process.argv[2]||'.','src/node'));
const cache=E.createCompileCache();
const src=fs.readFileSync(path.join(__dirname,'animation.eid'),'utf8');
const prep=Array.from({length:300},(_,j)=>'fn factor_'+j+'(x:num) -> num { return x * '+j+'.0 + 0.25 }').join('\n');
const changes=[], runs=[];
const summary=a=>{a.sort((x,y)=>x-y);return [a[Math.ceil(.5*a.length)-1],a[Math.ceil(.95*a.length)-1]];};
let c;
for(let i=-5;i<30;i++) {
  const t=performance.now();
  c=E.compileKernel(prep+'\nfn other() -> int { return '+(i+6)+' }',['other'],{cache});
  if(i>=0) changes.push(performance.now()-t);
}
const used=c.stats.cache;
c=E.compileKernel(src,['animate']);
const g=E.instantiateKernel(c), columns=Object.fromEntries(Object.entries(c.arrays).map(([k,a])=>[k,new Float64Array(g.mem.buffer,a.a,a.n)]));
for(let i=0;i<65537;i++) {
  columns.start_x[i]=(i%127-63)*.125;
  columns.delta_x[i]=(i%43-21)*.25;
}
for(let i=-20;i<60;i++) {
  const t=performance.now();
  for(let j=0;j<20;j++) g.x.animate();
  if(i>=0)runs.push(performance.now()-t);
}
for(let i=0;i<65537;i++) {
  const value=columns.start_x[i]+columns.delta_x[i]/8;
  if(columns.current_x[i]!==value || columns.pixel_x[i]!==64*value || columns.pixel_right[i]!==64*value+1) throw Error('mismatch at '+i);
}
console.log({editMs:summary(changes),cache:used,animateMs:summary(runs),bytes:c.wasm.length,opts:c.stats.optimizations});
