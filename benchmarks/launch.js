'use strict';
// Process launch to exit for a *single* complete simulation. Includes
// executable startup, argument parsing, allocation, reset, norm, sum and I/O.
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function kernel(optimize) {
  const E = require('../src/node');
  const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
  return E.instantiateKernel(E.compileKernel(read('oscillator.eid'),['simulate'],{read,optimize}));
}

if (process.argv[2] === '--source') {
  const r = kernel(true);
  console.log(r.x.simulate(Number(process.argv[3]),Number(process.argv[4])));
  assert.deepEqual(r.log,[]);
} else {
  assert.ok(process.argv[2],'Supply the path to the native simulate executable');
  const exe = path.resolve(process.argv[2]), runs = Number(process.argv[3] || 7);
  assert.ok(Number.isInteger(runs) && runs > 0);
  const reference = kernel(false);
  const median = xs => {
    const a=xs.slice().sort((x,y)=>x-y);
    return (a[(a.length-1)>>1] + a[a.length>>1])/2;
  };
  const report = {runs, bytes:fs.statSync(exe).size};
  for (const [label,n,k] of [['empty',0,0],['simulation',32769,384]]) {
    const want = reference.x.simulate(n,k);
    assert.deepEqual(reference.log,[]);
    const jobs = [['native',exe,[]],['fromSource',process.execPath,[__filename,'--source']]];
    const data = {native:[],fromSource:[]};
    for (let i=0;i<runs;i++) {
      for (const [key,program,args] of jobs) {
        const t = performance.now();
        const text = execFileSync(program,[...args,String(n),String(k)],{encoding:'utf8', windowsHide:true});
        const elapsed = performance.now()-t;
        assert.notEqual(text.trim(),'');
        assert.equal(Number(text),want);
        data[key].push(elapsed);
      }
      jobs.reverse();
    }
    const stats = ms => ({median:median(ms),mad:median(ms.map(x=>Math.abs(x-median(ms)))),ms});
    report[label] = {n,k,want,native:stats(data.native),fromSource:stats(data.fromSource)};
  }
  console.log(JSON.stringify(report,null,2));
}
