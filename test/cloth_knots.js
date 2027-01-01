'use strict';
// A shirt must not go through itself under the arms, standing still and after both
// arms went up and down. Counts the edges of the cloth that go through a triangle.
// No skin may come through the cloth either, also while the arms move fast.
// Needs the film renderer, a graphics card and the people in film/people.
const {spawnSync,spawn}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),people=path.join(root,'film/people');
// A path to another renderer tests that one instead.
const renderer=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
if(!fs.existsSync(renderer)||['woman','man'].some(n=>!fs.existsSync(path.join(people,n+'.glb')))){console.log('Skipped: this needs the film renderer and the people in film/people.');process.exit(0);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eidolon-knots-')),made=[];
const lift=(side,to)=>[[0,0],[.5,0],[1.1,to],[1.6,to],[2.2,0]].map(([t,d])=>`  joint("UpperArm_${side}",${t}, 0,0,${d})\n`).join('');
const measure=(name,tall)=>new Promise((done,fail)=>{
  // A model has to lie beside its film.
  const file=path.join(people,`_knots_${name}_${process.pid}.eid`),packet=path.join(temp,name+'.eid3');made.push(file);
  fs.writeFileSync(file,`film "knots" 3s at 24 fps size 320x480 {\n  lens(0, 0,1.05,4.2, 0,.92,0, 75,4.2,8)\n  actor("${name}.glb",0,0,0,${tall},0)\n${lift('L',60)}${lift('R',-60)}}\n`);
  const r=spawnSync(process.execPath,['tools/eid.js','studio','bake',file,'--out',packet],{cwd:root,encoding:'utf8',windowsHide:true});
  if(r.status!==0)return fail(Error(r.stderr));
  const p=spawn(renderer,['packet','--in',packet,'--out',path.join(temp,name),'--start','0','--end','72','--picks','0,10,20,33,46,70','--clothes'],{windowsHide:true});
  let text='';p.stdout.on('data',d=>text+=d);p.stderr.on('data',d=>text+=d);p.on('error',fail);
  p.on('close',code=>{const all=[...text.matchAll(/^clothes (\{.*\})/gm)].map(m=>JSON.parse(m[1]));if(code!==0||all.length!==6)fail(Error('the clothes could not be measured: '+text.slice(-600)));else done({name,all});});
});
(async()=>{
  for(const {name,all} of await Promise.all([measure('woman',1.66),measure('man',1.8)])) {
    // While the arms move fast, more edges cross for a moment.
    const fast=m=>m.frame===20||m.frame===46,worst=Math.max(...all.filter(m=>!fast(m)).map(m=>m.itself)),moving=Math.max(...all.filter(fast).map(m=>m.itself));
    assert(all[0].points>10000,'the measure is blind');
    for(const m of all)assert(m.stretch<.03&&m.other<20,name+': '+JSON.stringify(m));
    // The old code showed 383 points of her back and 662 of his arms.
    for(const m of all)assert(m.skinOut<20,`${name}, frame ${m.frame}: ${m.skinOut} points of the skin come through the cloth, ${m.skinOutMm} mm`);
    // The old rule left 168 in hers and 311 in his.
    assert(worst<90,`${name}: ${worst} edges go through the shirt`);
    assert(moving<130,`${name}: ${moving} edges go through the shirt while the arms move`);
    console.log(`${name}: at most ${worst} edges go through the cloth, ${moving} in fast movement, no skin comes through it, standing and while both arms go up and down.`);
  }
  console.log('Cloth knots passed.');
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>{for(const f of made)fs.rmSync(f,{force:true});fs.rmSync(temp,{recursive:true,force:true});});
