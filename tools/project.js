'use strict';
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const compiler=1;
const read=p=>fs.readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const configPath=folder=>path.join(folder,'eidolon.json');
function exactFile(folder,file) {
  if(typeof file!=='string' || path.isAbsolute(file)) throw Error('Expected a relative asset path');
  let p=folder;
  for(const name of file.split(/[\\/]/)) {
    if(!fs.readdirSync(p).includes(name))throw Error('Missing file or wrong file case for '+file);
    p=path.join(p,name);
  }
  return p;
}
function assetInfo(p) {
  if(!/\.gl(tf|b)$/i.test(p))return json(p);
  const bytes=fs.readFileSync(p);
  let gl;
  if(/\.glb$/i.test(p)){
    if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.toString('ascii',16,20)!=='JSON')throw Error('Expected a glTF 2 JSON header');
    gl=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  } else gl=JSON.parse(bytes.toString('utf8'));
  const names=a=>(a||[]).map(x=>x.name).filter(Boolean);
  return {clips:names(gl.animations),rig:names(gl.skins),slots:names(gl.materials),
    bones:(gl.skins||[]).flatMap(s=>s.joints.map(i=>gl.nodes[i].name)),
    controls:(gl.meshes||[]).flatMap(m=>m.extras?.targetNames||[]),dimensions:gl.extras?.dimensions};
}
function assets(folder,contracts=[]) {
  const resolved=[];
  for(const {file,actor,requires={},optional={},fallbacks={},provides} of contracts) {
    try {
      if(!actor || typeof actor!=='string')throw Error('Specify an actor');
      const p=exactFile(folder,file), info=provides ? json(exactFile(folder,provides)) : assetInfo(p);
      const used={};
      for(const [request,required] of [[requires,true],[optional,false]]) for(const [kind,want] of Object.entries(request)) {
        if(kind==='dimensions'){
          if(!Array.isArray(want)||!want.length||want.some(x=>!Number.isFinite(x)||x<=0))throw Error('Invalid dimensions');
          if(required&&!equal(want,info.dimensions))throw Error('Expected dimensions '+want+', found '+info.dimensions);
          continue;
        }
        const list=kind==='rig'?[want]:want;
        if(!['clips','rig','bones','controls','slots'].includes(kind)||!Array.isArray(list)||list.some(n=>typeof n!=='string'))throw Error('Invalid contract for '+kind);
        const values=[].concat(info[kind]||[]);
        for(const n of list){
          if(values.includes(n))continue;
          if(values.includes(fallbacks[n]))used[n]=fallbacks[n];
          else if(required)throw Error('Missing '+kind+' "'+n+'". Add it to the asset or declare a fallback.');
        }
      }
      resolved.push({actor,file,provides,requires,optional,fallbacks,used});
    } catch(e) { throw Error('Actor '+actor+', asset '+file+' — '+e.message); }
  }
  return resolved;
}
function options(folder,project) {
  const file=configPath(folder);
  const p=project??(fs.existsSync(file)?json(file):{});
  if(p.compiler){
    const range=p.compiler;
    if(!Array.isArray(range)||range.length!==2||!range.every(Number.isSafeInteger)||range[0]>compiler||range[1]<compiler)
      throw Error('Project needs compiler '+JSON.stringify(range)+', installed '+compiler);
  }
  if(p.runtime && p.runtime!==process.versions.node)throw Error('Project needs Node '+p.runtime+', found '+process.versions.node);
  return {folder,edition:p.edition??'strict',saveSchema:p.saveSchema,schedule:p.schedule,bindings:p.bindings||{},assets:assets(folder,p.assets),
    read(name){const f=path.join(folder,name);return fs.existsSync(f)?read(f):null;}};
}
function manifest(E,file,project) {
  const folder=path.dirname(path.resolve(file)),src=read(file), opt=options(folder,project);
  const c=E.compile(src,E.LIBS,opt);
  new WebAssembly.Module(c.wasm);
  const groups={public:{},arguments:{},units:{},enums:{},bindings:{...opt.bindings},host:{},assets:{},save:{}};
  const field=(group,n,d)=>{
    const key=group+'.'+n,meta=c.saveSchema?.fields?.[key];
    if(!d)return;
    groups.save[meta?'id:'+meta.id:key]={key,type:d.t,length:d.n,aliases:meta?.aliases||[]};
  };
  for (const [n,d] of Object.entries(c.globals))if(!d.lib)field('g',n,d);
  for(const d of E.gather(src,opt).flatMap(f=>f.ast)){
    if(!d.n)continue;
    groups.public[d.n]=d.k;
    if(d.k==='enum')groups.enums[d.n]=d.variants.map(v=>v.n);
    if(d.k==='array')field('a',d.n,c.arrays[d.n]);
    if(d.k==='list')groups.lists={...groups.lists,[d.n]:c.lists[d.n].t};
    if(d.k==='kind') {
      groups.bindings[d.n]=d.it.filter(it=>it.k==='on').map(it=>it.ev);
      for(const n of c.kinds.find(k=>k.n===d.n).own)field('p',n,c.props[n]);
    }
    if(d.k==='fn'){
      groups.arguments[d.n]={args:d.ps.map(p=>[p.n,p.ty,p.bounds]),result:d.ret,needs:d.needs,pure:!!d.pure};
      if(d.scene)groups.bindings[d.n]='scene';
      for(const p of d.ps)if(p.u)groups.units[d.n+'.'+p.n]=p.u;
    }
    if(d.u)groups.units[d.n]=d.u;
  }
  for(const name of c.standard){
    const {params,labels,result,effect,ids}=E.standard[name];
    groups.host[name]={params,labels,result,effect,ids};
  }
  for(const d of c.externals)groups.host[d.provider+'.'+d.symbol]=d;
  for(const d of opt.assets)groups.assets[d.actor]=d;
  return JSON.parse(JSON.stringify({format:1,compiler,edition:c.edition,runtime:process.versions.node,
    saveVersion:c.saveSchema?.version??1,retired:c.saveSchema?.retired||[],...groups}));
}
function compare(before,after) {
  if(before.format!==1||after.format!==1)throw Error('Expected release manifest format 1');
  const changes=[];
  const add=(kind,name,status,from,to)=>changes.push({kind,name,status,from,to});
  for(const id of before.retired)if(!after.retired.includes(id)||after.save['id:'+id])throw Error('Retain retired ID '+id);
  for(const kind of ['public','arguments','units','enums','bindings','host','assets','save']){
    const a=before[kind],b=after[kind],added=new Set(Object.keys(b));
    for(const [key,old] of Object.entries(a)){
      let name=key;
      if(kind==='save'&&!key.startsWith('id:')&&!Object.hasOwn(b,key))
        name=Object.keys(b).find(k=>b[k].key[0]===key[0]&&b[k].aliases.includes(key.slice(2)))||key;
      const next=b[name];added.delete(name);
      if(equal(old,next))continue;
      let status=['host','assets','bindings'].includes(kind)?'unresolved':'migration required';
      if(kind==='save'){
        if(next&&next.key[0]===old.key[0]&&next.type===old.type&&next.length===old.length)status='compatible';
        if(!next&&key.startsWith('id:')&&!after.retired.includes(key.slice(3)))status='unresolved';
      }
      if(kind==='enums'&&next&&old.every((n,i)=>next[i]===n))status='compatible';
      add(kind,key,status,old,next);
    }
    for(const key of added)add(kind,key,['host','assets'].includes(kind)?'unresolved':'compatible',null,b[key]);
  }
  return changes;
}
function upgrade(E,file,action) {
  const config=configPath(path.dirname(path.resolve(file))),backup=config+'.before',text=read(config);
  if(action&&!['--apply','--rollback'].includes(action))throw Error('Use --apply or --rollback');
  const before=JSON.parse(text),rollback=action==='--rollback';
  const upgraded=p=>JSON.stringify({...p,edition:'strict',compiler:[compiler,compiler]},null,2)+'\n';
  const next=rollback?read(backup):upgraded(before);
  if(rollback && text!==upgraded(JSON.parse(next)))throw Error('Project changed since upgrade. Keep those edits before rolling back.');
  const candidate=JSON.parse(next);
  manifest(E,file,candidate);
  if(action){
    if(!rollback)fs.writeFileSync(backup,text,{flag:'wx'});
    fs.writeFileSync(config+'.new',next,{flag:'wx'});
    fs.renameSync(config+'.new',config);
    if(rollback)fs.unlinkSync(backup);
  }
  return ['edition','compiler'].map(k=>k+' '+JSON.stringify(before[k])+' -> '+JSON.stringify(candidate[k])).join('\n');
}
module.exports={options,assets,manifest,compare,upgrade,compiler};
