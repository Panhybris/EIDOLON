'use strict';
// Runs every physics round through the real compiler and renderer, scores the
// worst case of each against its known answer, and refuses any regression.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),ledgerFile=path.join(root,'gauntlet/ledger.json');
const usage=`eid gauntlet                       Run every round and name the weakest
  --only metal,glow                Run some rounds
  --accept "what changed"          Record the result if nothing got worse
  --cases                          Print every measurement
  --out DIR                        Keep the pictures and the scene files
  --renderer PATH                  Test another renderer that reads EIDOLON packets
  --history                        Show accepted runs`;
// 100 is perfect. Every percent of error costs four points.
const points=e=>Math.max(0,Math.round(1000-4000*e)/10);
const SLACK=.004;
function error(c,scale){
  const g=[c.got].flat(),w=[c.want].flat();
  const size=scale??Math.max(...w.map(Math.abs));
  return Math.max(...g.map((v,i)=>Number.isFinite(v)?Math.abs(v-w[i])/size:Infinity));
}
function decode(file){
  const p=require('../film/tools/png').read(file),data=new Float32Array(p.w*p.h*4);
  for(let i=0;i<p.w*p.h;i++)for(let k=0;k<3;k++)data[4*i+k]=p.rgb[3*i+k]/255;
  return {w:p.w,h:p.h,data};
}
async function render(bin,source,name,dir,{picture,denoise}){
  const {compile,bake}=require('../film/tools/studio/build');
  const file=path.join(dir,name+'.eid'),packet=file+'3',out=path.join(dir,name);
  fs.writeFileSync(file,source);
  const scene=compile(file);
  await bake(scene,packet,require('../film/tools/studio/projection').audit([],false));
  const r=spawnSync(bin,['packet','--in',packet,'--out',out,'--starburst','0',...(picture?[]:['--linear']),...(denoise?[]:['--raw'])],{encoding:'utf8',windowsHide:true});
  if(r.error||r.status!==0)throw Error((r.error?.message??(r.stderr||'The renderer stopped with code '+r.status)).trim().split('\n').slice(0,3).join(' '));
  const images=[];
  for(let f=0;f<scene.frames;f++){
    const base=path.join(out,String(f).padStart(6,'0'));
    if(picture)images.push(decode(base+'.png'));
    else{const b=fs.readFileSync(base+'.rgba32f');images.push({w:scene.width,h:scene.height,data:new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))});}
  }
  return {images,device:/EIDOLON (.*?) \|/.exec(r.stdout)?.[1]??'unknown'};
}
const ledger=()=>fs.existsSync(ledgerFile)?JSON.parse(fs.readFileSync(ledgerFile,'utf8')):{runs:[]};
const best=log=>{const b={};for(const run of log.runs)for(const [id,e] of Object.entries(run.errors))b[id]=Math.min(b[id]??Infinity,e);return b;};
const percent=e=>e===Infinity||e==null?'failed':(100*e).toFixed(e<.0995?1:0)+'%';
const total=r=>r.reduce((s,x)=>s+points(x.error),0)/r.length;
async function main(args){
  const o={};
  for(let i=0;i<args.length;i++){
    const k=args[i];
    if(['--cases','--history','--help'].includes(k))o[k.slice(2)]=true;
    else if(['--only','--accept','--out','--renderer'].includes(k)&&args[i+1])o[k.slice(2)]=args[++i];
    else throw Error(usage);
  }
  if(o.help)return console.log(usage);
  const log=ledger();
  if(o.history){for(const r of log.runs)console.log(`${r.date}  ${r.score.toFixed(1).padStart(5)}  ${r.note}`);return;}
  const {rounds}=require('../gauntlet/rounds');
  const names=o.only?.split(',');
  for(const n of names??[])if(!rounds.some(r=>r.id===n))throw Error('Unknown round '+n+'. Try '+rounds.map(r=>r.id).join(', '));
  if(names&&o.accept)throw Error('Accept needs a full run');
  const bin=path.resolve(o.renderer??path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':'')));
  if(!fs.existsSync(bin))throw Error('Build the renderer first with node tools/build-studio.js');
  const dir=o.out?path.resolve(o.out):fs.mkdtempSync(path.join(os.tmpdir(),'eid-gauntlet-'));
  fs.mkdirSync(dir,{recursive:true});
  // Long exposures are cached by renderer and scene, so a repeat run is quick.
  const cache=path.join(root,'film/out/gauntlet');
  const build=crypto.createHash('sha256');
  for(const f of [bin,...['studio.spv','live.spv','post.spv','glass.spv','clouds.spv','photons.spv','people.spv','people_round.spv'].map(s=>path.join(path.dirname(bin),'shaders',s)),path.join(path.dirname(bin),'eidolon-film.dll')])if(fs.existsSync(f))build.update(fs.readFileSync(f));
  const id=build.digest('hex').slice(0,16),marks=best(log),results=[];
  let device='unknown';
  try{
    for(const r of rounds.filter(r=>!names||names.includes(r.id))){
      let cases,note;
      const attempt=async src=>{
        const images=[],list=[src].flat();
        for(let i=0;i<list.length;i++){
          const held=r.reference===i&&path.join(cache,crypto.createHash('sha256').update(id+list[i]+!!r.picture).digest('hex').slice(0,24)+'.json');
          if(held&&fs.existsSync(held)){const h=JSON.parse(fs.readFileSync(held));images.push({...h,data:Float32Array.from(h.data)});continue;}
          const got=await render(bin,list[i],r.id+(list.length>1?'-'+i:''),dir,{picture:r.picture,denoise:r.denoise?.[i]});
          device=got.device;images.push(...got.images);
          if(held){fs.mkdirSync(cache,{recursive:true});const m=got.images[0];fs.writeFileSync(held,JSON.stringify({w:m.w,h:m.h,data:Array.from(m.data)}));}
        }
        return r.cases(images);
      };
      try{cases=await attempt(r.source);}
      catch(e){
        // A missing feature still gets a score from the closest older scene.
        if(!r.fallback){cases=[];note=e.message;}
        else try{cases=await attempt(r.fallback);note='feature missing';}catch(x){cases=[];note=x.message;}
      }
      const e=cases.length?Math.max(...cases.map(c=>error(c,r.scale))):Infinity;
      const was=marks[r.id],worse=was!==undefined&&!(e<=Math.max(was+SLACK,was*1.1));
      results.push({...r,cases,note,error:e,worse});
      console.log(`${e<=r.tolerance?'pass':'    '}  ${String(points(e)).padStart(5)}  ${r.title.padEnd(26)} error ${percent(e).padStart(6)}${was!==undefined?'  best '+percent(was).padStart(6):''}${worse?'  WORSE':''}${note?'  ('+note+')':''}`);
      if(o.cases)for(const c of cases){const f=v=>[v].flat().map(x=>x.toFixed(4)).join(' ');console.log(`               ${c.label}: ${f(c.got)}  truth ${f(c.want)}  off ${percent(error(c,r.scale))}`);}
    }
  }finally{if(!o.out)fs.rmSync(dir,{recursive:true,force:true});}
  const score=total(results),passed=results.filter(r=>r.error<=r.tolerance).length;
  console.log(`\nScore ${score.toFixed(1)} of 100. ${passed} of ${results.length} rounds pass. ${device==='unknown'?'':'Tested on '+device+'.'}`);
  const weak=results.filter(r=>r.error>r.tolerance).sort((a,b)=>b.error/b.tolerance-a.error/a.tolerance)[0];
  console.log(weak?`Next opponent: ${weak.title}. ${weak.plain}\nThe law to satisfy: ${weak.law}.`:'Every round passes. Add a harder one.');
  const worse=results.filter(r=>r.worse);
  if(worse.length){console.log('Got worse: '+worse.map(r=>r.title).join(', ')+'. Undo or repair the last change.');process.exitCode=1;return;}
  if(o.accept){
    log.runs.push({date:new Date().toISOString().slice(0,10),note:o.accept,score:+score.toFixed(1),passed,device,
      errors:Object.fromEntries(results.map(r=>[r.id,Number.isFinite(r.error)?+r.error.toFixed(5):1e9]))});
    fs.writeFileSync(ledgerFile,JSON.stringify(log,null,1)+'\n');
    console.log('Recorded. The next run must do at least this well.');
  }
}
module.exports={main,render,error,points,usage};
