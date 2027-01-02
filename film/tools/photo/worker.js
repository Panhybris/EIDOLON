// One helper of render.js. It holds an engine of its own and writes its piece into shared memory.
'use strict';
const {parentPort,workerData}=require('node:worker_threads');
const {Engine}=require('./engine'),{piece,lay}=require('./piece');
const engine=new Engine({budget:workerData.budget}),flag=new Int32Array(workerData.flag);
let job=0;engine.stop=()=>Atomics.load(flag,0)>=job;
parentPort.on('message',m=>{
  if(m.graph)return engine.set(m.graph);
  job=m.job;
  try{const {data,tally}=piece(engine,m.t,m.x,m.y,m.w,m.h);lay(new data.constructor(m.shared),m.W,m.n,data,m.x-m.x0,m.y-m.y0,m.w,m.h);parentPort.postMessage({id:m.id,tally,held:engine.peak});}
  catch(e){parentPort.postMessage({id:m.id,error:e.message,edit:e.edit,stopped:!!e.stopped});}
});
