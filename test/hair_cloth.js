'use strict';
// Clothes hang and fold in a film, a few centimetres away from where they lay when
// the hair was cut. Long hair has to lie on them as they hang, also while she turns.
// Needs the film renderer, a graphics card and film/people/woman.glb.
const {spawnSync,spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),renderer=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
if(!fs.existsSync(renderer)||!fs.existsSync(path.join(root,'film/people/woman.glb'))){console.log('Skipped: this needs the film renderer and film/people/woman.glb.');process.exit(0);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eidolon-hair-'));
const measure=(packet,frame)=>new Promise((done,fail)=>{
  const to=path.join(temp,String(frame)),p=spawn(renderer,['packet','--in',packet,'--out',to,'--start','0','--end','96','--picks',String(frame),'--hair',path.join(temp,frame+'.sway')],{windowsHide:true});
  let text='';p.stdout.on('data',d=>text+=d);p.stderr.on('data',d=>text+=d);p.on('error',fail);
  p.on('close',code=>{const at=/^hair (\[.*\])/m.exec(text);if(code!==0||!at)fail(Error('the hair could not be measured: '+text.slice(-600)));else done(JSON.parse(at[1])[0]);});
});
(async()=>{
  const packet=path.join(temp,'turn.eid3'),r=spawnSync(process.execPath,['tools/eid.js','studio','bake','film/people/turn.eid','--out',packet],{cwd:root,encoding:'utf8',windowsHide:true});
  assert.equal(r.status,0,r.stderr);
  // At rest, looking to the side, and just after the nod, each with its own run-up.
  const frames=[0,46,95],all=await Promise.all(frames.map(f=>measure(packet,f)));
  all.forEach((m,i)=>{
    assert(m.clothOffMm>11&&m.atCloth>50000,'the measure is blind: '+JSON.stringify(m));
    assert(m.underCloth<1000,`frame ${frames[i]}: ${m.underCloth} of ${m.hairs} hairs lie under the shirt`);
    assert(m.stretch<.01,'a hair is stretched');
    console.log(`Frame ${frames[i]}: the shirt hangs up to ${m.clothOffMm} mm off, ${m.underCloth} of ${m.hairs} hairs lie under it.`);
  });
  console.log('Hair on clothes passed.');
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
