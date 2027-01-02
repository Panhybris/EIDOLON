// Run by still.js in a process of its own: node weigh.js FILM FRAME SAMPLES. It builds the film as the
// renderer will get it and gives that a name. It also tells which files were read, or looked for
// and not found. Libraries can use libraries, so this is the only list that is complete.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const files=new Set(),note=f=>{if(typeof f==='string'&&!/[\\/]node_modules[\\/]/.test(f))files.add(path.resolve(f));};
for(const n of ['readFileSync','openSync','existsSync','statSync','lstatSync']){const real=fs[n];fs[n]=function(f,...a){note(f);return real.call(this,f,...a);};}
const [film,frame,samples]=process.argv.slice(2),options={spp:Number(samples)},{compile,bake}=require('../studio/build');
(async()=>{
  const scene=compile(film,new Map(),options),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-weigh-'));
  try{
    require('../studio/finish')(scene,options,'frame');const packet=path.join(dir,'film.eid3');await bake(scene,packet);
    const id=crypto.createHash('sha256').update(fs.readFileSync(packet)).update(JSON.stringify([options,frame])).digest('hex').slice(0,24);
    process.stdout.write('\n'+JSON.stringify({id,exposure:scene.exposure,frames:scene.frames,files:[...files].filter(f=>!f.startsWith(dir))}));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
