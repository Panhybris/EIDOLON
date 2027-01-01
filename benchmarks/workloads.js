'use strict';
// Re-run ordinary source programs in separate compiler processes. Compare
// arrays and observed state outside the timers. Profiling is a separate run.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8');
const jobs={
  dispatch:{src:read('benchmarks/dispatch.eid'),fn:'settle',args:[],arrays:['receipts','destination','fare']},
  filter:{src:read('benchmarks/filter.eid'),fn:'smooth',args:[131073],arrays:['heights','surface_y']}
};
const now=()=>performance.now();
const quantile=(a,p)=>[...a].sort((a,b)=>a-b)[Math.ceil(p*a.length)-1];
const median=a=>quantile(a,0.5);
const timed=f=>{const t=now(); f(); return now()-t;};
function checksum(g,keys) {
  let h=2166136261;
  for(const name of keys) {
    const {a,t,n}=g.c.arrays[name];
    const b=new Uint8Array(g.mem.buffer,a,n*(t==='num'?8:4));
    for (const x of b) h=Math.imul(h^x,16777619);
  }
  return h>>>0;
}
function sample(folder,mode,name) {
  const {src,fn,args,arrays}=jobs[name];
  const E=require(path.resolve(folder,'src/node.js'));
  const opts={cache:E.createCompileCache(),seed:31337,simd:mode!=='scalar',
    grouping:mode!=='off',neighborhoods:mode!=='off'};
  const times={parse:0,emit:0};
  const parse=E.parse,build=E.wasm.Module.prototype.build;
  E.parse=function(...args) {
    const t=now(),v=parse(...args);
    times.parse+=now()-t;
    return v;
  };
  E.wasm.Module.prototype.build=function(...args) {
    this.exports.push([fn,this.funcs.find(f=>f.name===fn)]);
    const t=now(),v=build.apply(this,args);
    times.emit+=now()-t;
    return v;
  };
  const exec=text=>E.compile(text,E.LIBS,opts);
  const c=exec(src);
  times.cold=c.stats.ms;
  const cold={...times};
  times.cached=exec(src).stats.ms;
  times.edit=exec(src.replace('+= 0.','+= 1.')).stats.ms;
  Object.assign(times,cold);
  times.module=timed(()=>new WebAssembly.Module(c.wasm));
  let g;
  times.start=timed(()=>{g=E.headless(()=>c);});
  const run=()=>g.x[fn](...args);
  times.first=timed(run);
  const batch=(f,n)=>timed(()=>{for(let j=0;j<n;j++) f();});
  const hot=[],ticks=[];
  for(let i=-6;i<21;i++) {
    const a=batch(run,12), b=batch(()=>g.step(),24);
    if (i>=0) { hot.push(a); ticks.push(b); }
  }
  assert.deepEqual(g.log,[]);
  times.hot=median(hot);
  times.ticks=median(ticks);
  return {times,hot,ticks,bytes:c.wasm.length,checks:checksum(g,arrays),tick:g.g('tick'),
    optimizations:c.stats.optimizations,peakKiB:process.resourceUsage().maxRSS};
}

function profile(src,scene=false) {
  const E=require('../src/node');
  const live=scene ? require('../tools/play').createLiveState() : undefined;
  const saved=E.shot, standard=E.standardEnv;
  let copies=0,bytes=0,snapshotMs=0,hostMs=0,hostCalls=0;
  E.shot=(...args)=>{
    const t=now(),v=saved(...args);
    snapshotMs+=now()-t; bytes+=v.bytes; copies++;
    return v;
  };
  E.standardEnv=(g,opt)=>Object.fromEntries(Object.entries(standard(g,opt)).map(([k,f])=>[k,(...args)=>{
    const t=now(),v=f(...args);
    hostMs+=now()-t; hostCalls++;
    return v;
  }]));
  try {
    const game=E.headless(room=>E.compile(src,E.LIBS,{room,seed:31337,loopReport:true}),{live});
    for(let i=0;i<60;i++) { game.step(); if(live) live.cmds.length=0; }
    snapshotMs=hostMs=hostCalls=copies=bytes=0;
    const steps=[],render=[];
    for(let i=0;i<360;i++) {
      steps.push(timed(()=>game.step()));
      if(live) {
        render.push(timed(()=>game.render()));
        live.cmds.length=0;
      }
    }
    const sum=a=>a.reduce((x,y)=>x+y,0);
    return {steps:steps.length,stepMs:sum(steps),p95:quantile(steps,0.95),copies,bytes,snapshotMs,
      renderMs:sum(render),hostCalls,hostMs,sites:game.loopReport};
  } finally { E.shot=saved; E.standardEnv=standard; }
}

function main() {
  const args=process.argv.slice(2);
  if(args[0]==='--sample') return console.log(JSON.stringify(sample(...args.slice(1))));
  const opt=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
  const runs=Number(opt('--runs')||5);
  assert.ok(Number.isInteger(runs)&&runs>0);
  const paths={stock:opt('--stock'),before:opt('--base'),off:root,scalar:root,enabled:root};
  const variants=Object.keys(paths).filter(k=>paths[k]);
  const machine={cpu:os.cpus()[0].model,os:os.type(),release:os.release(),arch:os.arch(),
    node:process.version,v8:process.versions.v8};
  const report={machine,runs,results:{},profiles:{}};
  for(const [name,job] of Object.entries(jobs)) {
    const data=report.results[name]={};
    let check;
    for(let i=0;i<runs;i++) {
      for(const mode of variants) {
        const r=JSON.parse(execFileSync(process.execPath,[__filename,'--sample',paths[mode],mode,name],
          {encoding:'utf8',windowsHide:true}));
        check??=[r.checks,r.tick];
        assert.deepEqual([r.checks,r.tick],check);
        (data[mode]??={samples:[]}).samples.push(r);
      }
      variants.push(variants.shift());
    }
    for(const entry of Object.values(data)) {
      const rows=entry.samples;
      entry.medians={};
      for(const k of Object.keys(rows[0].times)) entry.medians[k]=median(rows.map(r=>r.times[k]));
      for(const k of ['hot','ticks']) entry[k+'P95']=quantile(rows.flatMap(r=>r[k]),0.95);
      entry.peakKiB=Math.max(...rows.map(r=>r.peakKiB));
    }
    report.profiles[name]=profile(job.src);
  }
  report.profiles.citadel=profile(read('examples/citadel_slice.eid'),true);
  console.log(JSON.stringify(report,null,2));
}
main();
