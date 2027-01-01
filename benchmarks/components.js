'use strict';
const E=require('../src/node');
const assert=require('node:assert/strict');
function profile(sparse) {
  const src=[
    sparse?'game { component_rows 64 }':'array properties:num[4096 * 32]',
    'object Pawn {}','array units:entity[64]','let sum:num=0','on start {',
    'for i in 0..64 { units[i]=spawn Pawn at (i*20,0) for field in 0..32 {',
    sparse?'sparse_put(units[i],field,i*32+field)':'properties[i*32+field]=i*32+field',
    '} } }','always { sum=0 for i in 0..64 { for field in 0..32 {',
    sparse?'sum+=sparse_get(units[i],field)':'sum+=properties[i*32+field]',
    '} } }'
  ].join('\n');
  const g=E.run(src,{seed:31337});
  g.step(60);
  const samples=[];
  for(let i=0;i<120;i++) {
    const start=performance.now();
    g.step();
    samples.push(performance.now()-start);
    assert.equal(g.g('sum'),2047*1024);
  }
  assert.deepEqual(g.log,[]);
  samples.sort((a,b)=>a-b);
  console.log({storage:sparse?'sparse':'dense',bytes:g.mem.buffer.byteLength,median:samples[59],p95:samples[113]});
}
profile(false);
if(!process.argv.includes('--dense')) profile(true);
