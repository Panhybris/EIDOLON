'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),project=require('./project');
const lock=require('../toolchain.lock.json');
const read=p=>fs.readFileSync(p,'utf8');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const write=(p,v)=>fs.writeFileSync(p,typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
function doctor(target='node') {
  const issues=[];
  if(target!==lock.target)issues.push('Portable releases support '+lock.target+'. Use build-game for web or desktop.');
  if(lock.compiler!==project.compiler)issues.push('Compiler does not match toolchain.lock.json');
  if(lock.node!==process.versions.node)issues.push('Use Node '+lock.node+', found '+process.versions.node);
  for(const name of ['WebAssembly','TextEncoder','TextDecoder','structuredClone'])if(!globalThis[name])issues.push('Missing '+name);
  if(!Intl.Segmenter)issues.push('Missing Intl.Segmenter');
  if(issues.length)throw Error(issues.join('\n'));
  return {target,compiler:project.compiler,runtime:process.versions.node,packages:lock.packages,
    capabilities:['wasm','utf8','graphemes','headless','serial loops','fixed capacity'],
    unsupported:['growth','workers','GPU presentation','studio rendering','unbound externals']};
}
function inventory(dir) {
  const out={};
  for(const file of fs.readdirSync(dir,{recursive:true}).sort()){
    const p=path.join(dir,file);
    if(fs.statSync(p).isFile())out[file.split(path.sep).join('/')]=hash(p);
  }
  return out;
}
function release(E,file,dest) {
  const info=doctor(),folder=path.dirname(path.resolve(file));
  const options=project.options(folder),src=read(file);
  const c=E.compile(src,E.LIBS,options);
  new WebAssembly.Module(c.wasm);
  const unsupported=c.standard.filter(n=>/^(studio|film|live|audio|pad)_/.test(n));
  if(unsupported.length||c.blood.length||c.externals.length)
    throw Error('Unsupported in standalone Node release: '+[...unsupported,...c.blood,...c.externals.map(d=>d.provider)].join(', '));
  const manifest=project.manifest(E,file);
  const inputs={};
  function track(prefix,base,name){inputs[prefix+'/'+name]=hash(path.join(base,name));}
  track('project',folder,path.basename(file));
  for(const f of c.files)if(f.name)track('project',folder,f.name);
  if(fs.existsSync(path.join(folder,'eidolon.json')))track('project',folder,'eidolon.json');
  for(const item of options.assets){
    track('project',folder,item.file);
    if(item.provides)track('project',folder,item.provides);
  }
  for(const name of ['toolchain.lock.json','tools/release.js','tools/eid.js','tools/program.js','tools/project.js','tools/package-node.js','tools/sizes.js',
    ...fs.readdirSync(path.join(root,'src')).filter(n=>n.endsWith('.js')).sort().map(n=>'src/'+n),
    ...Object.keys(E.LIBS).sort().map(n=>'lib/'+n+'.eid')])track('tool',root,name);
  const notices=['THIRD_PARTY_NOTICES.md',...fs.readdirSync(path.join(root,'licenses')).sort().map(n=>'licenses/'+n)];
  for(const name of notices)track('tool',root,name);
  const program=require('./package-node')(E,c);
  fs.mkdirSync(dest);
  write(path.join(dest,'app.cjs'),program);
  write(path.join(dest,'manifest.json'),manifest);
  fs.mkdirSync(path.join(dest,'licenses'));
  for(const name of notices)fs.copyFileSync(path.join(root,name),path.join(dest,name));
  const result={...info,textLayout:c.textLayout,edition:c.edition,operations:c.standard,notices,inputs,outputs:inventory(dest)};
  write(path.join(dest,'inventory.json'),result);
  return result;
}
function sample(E,dir) {
  doctor();
  fs.mkdirSync(dir);
  const file=path.join(dir,'main.eid');
  write(path.join(dir,'eidolon.json'),{edition:lock.edition,compiler:[lock.compiler,lock.compiler],runtime:lock.node,
    saveSchema:{version:1,fields:{'g.coins':{id:'market.balance'}}}});
  write(file,'game "Market" { capacity 64 }\nlet coins:int=0\non start { coins=73 log coins }\ntest "balance" { assert coins==73 }\n');
  return release(E,file,path.join(dir,'dist'));
}
function diff(left,right) {
  const changed=[];
  const a=JSON.parse(read(path.join(left,'inventory.json'))),b=JSON.parse(read(path.join(right,'inventory.json')));
  function compare(kind,x,y){
    for(const name of new Set([...Object.keys(x),...Object.keys(y)]))if(x[name]!==y[name])
      changed.push({kind,name,left:x[name]??null,right:y[name]??null});
  }
  compare('input',a.inputs,b.inputs);
  compare('output',inventory(left),inventory(right));
  return changed;
}
module.exports={doctor,release,sample,diff};
