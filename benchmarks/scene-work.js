'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const [out,base,rerun]=process.argv.slice(2);
if(!out || process.platform!=='win32') throw Error('Use scene-work.js OUT_DIR [BASE_SOURCE_DIR] on Windows x64');
fs.mkdirSync(out,{recursive:true});
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const src=read('animation.eid')+'\n'+read('dispatch.eid').split('on start')[0].replace(/^let next_fare.*$/m,'')+
  '\n'+read('filter.eid').split('on start')[0].replace(/^let changed.*$/m,'');
const file=key=>path.resolve(out,'bench-'+key+'.exe');
const exec=(file,args)=>execFileSync(file,args,{windowsHide:true,encoding:'utf8'});
const modes=base?['cpp','before','after']:['cpp','after'];
const samples={};
for(const key of modes) {
  const started=performance.now();
  if(rerun==='--reuse') {
    if(!fs.existsSync(file(key))) throw Error('Missing build '+key);
  } else if(key==='cpp') {
    exec(process.env.ZIG||'zig',['c++','-O3','-fno-fast-math','-ffp-contract=off','-fno-strict-aliasing',
      '-fno-math-errno',path.join(__dirname,'scene-work.cpp'),'-o',file(key)]);
  } else {
    const dir=key==='before'?path.resolve(base):path.resolve(__dirname,'..');
    const entry=path.join(dir,'src/node.js');
    delete globalThis.EID;
    const E=require(entry);
    const c=E.compileKernel(src,['animate','settle','smooth'],{simd:false,nativeLoops:true});
    const names=Object.entries(c.arrays).map(([name,d])=>'#define '+name+' (('+(d.t==='int'?'int32_t':'double')+
      '*)(w2c_eid_memory(&module)->data+'+d.a+'))');
    require(path.join(dir,'tools/native')).link(E,c,file(key),'O3',()=>names.concat(read('scene-work.cpp')).join('\n'));
  }
  samples[key]={buildMs:rerun==='--reuse'?null:performance.now()-started,bytes:fs.statSync(file(key)).size,rows:[]};
}
let truth;
for(let i=0;i<6;i++) {
  for(const key of modes) {
    const rows=exec(file(key),[]).trim().split(/\r?\n/).map(line=>line.split(' ').map(Number));
    assert.equal(rows.length,30);
    const check=rows.map(r=>r.slice(3));
    truth ||= check;
    assert.deepEqual(check,truth);
    samples[key].rows.push(...rows);
  }
  // Balance earlier and later slots for each program on a shared machine.
  modes.push(modes.shift());
}
function stats(arr) {
  arr.sort((a,b)=>a-b);
  return {n:arr.length,median:arr[Math.ceil(arr.length*.5)-1],p95:arr[Math.ceil(arr.length*.95)-1]};
}
for(const [key,{rows,bytes,buildMs}] of Object.entries(samples)) {
  console.log(JSON.stringify({key,bytes,buildMs,animateMs:stats(rows.map(r=>r[0])),
    dispatchMs:stats(rows.map(r=>r[1])),smoothMs:stats(rows.map(r=>r[2]))}));
}
