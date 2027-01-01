'use strict';
// Separate arithmetic oracles for the two complete benchmark programs.
// The compiler's fallback and fast path must both satisfy the same results.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const E=require('../src/node');
const read=name=>fs.readFileSync(path.join(__dirname,'../benchmarks',name+'.eid'),'utf8');
const values=(g,name)=>{
  const {a,n}=g.c.arrays[name];
  return new Float64Array(g.mem.buffer,a,n);
};
const run=(name,opt)=>E.headless(room=>E.compile(read(name),E.LIBS,{...opt,room,seed:31337}));
for(const opt of [{grouping:false,neighborhoods:false},{simd:false},{loopReport:true}]) {
  const dispatch=run('dispatch',opt), filter=run('filter',opt);
  const fares=Float64Array.from({length:6143},(_,i)=>(i*7%211+3)/100);
  const heights=Float64Array.from({length:131075},(_,i)=>(i*13%211-80)*0.125);
  const smoothed=new Float64Array(heights.length);
  for(let turn=0;turn<13;turn++) {
    dispatch.step();
    filter.step();
    fares[turn*101%6143]+=0.25;
    heights[turn*557%heights.length]+=0.0625;
    const totals=new Float64Array(73);
    for(let i=0;i<fares.length;i++) {
      const key=(i*17+11)%75;
      if(key<totals.length) totals[key]+=fares[i];
    }
    for(let i=2;i<heights.length-2;i++) {
      smoothed[i]=(heights[i-2]+heights[i+2]+4*(heights[i-1]+heights[i+1])+6*heights[i])/16;
    }
    assert.deepEqual(values(dispatch,'receipts'),totals);
    assert.deepEqual(values(filter,'surface_y'),smoothed);
  }
  for(const g of [dispatch,filter]) {
    assert.deepEqual(g.log,[]);
    if (opt.loopReport) {
      assert.equal(g.loopReport[0].hits,13);
      assert.equal(g.loopReport[0].fallbacks,0);
    }
  }
}
console.log('Complete fare totals and five-point height samples match independent JavaScript for 13 ticks in three modes.');
