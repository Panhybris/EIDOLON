'use strict';
// Puts a person into a recorded performance: the same scene, the same camera, the same
// moments, somebody else. The person's file must hold the clip "take", made by
//   python tools/film_person.py ... --perform film/out/take/poses.jsonl
// Use: node tools/cast.js PERSON.glb PERSON.json OUT.eid [--take film/out/take] [--scene examples/intermission.eid]
const fs=require('node:fs'),path=require('node:path'),{plan}=require('./motion');
function cast(glb,look,out,{take='film/out/take',scene=path.join(__dirname,'../examples/intermission.eid'),style=''}={}) {
  const person=JSON.parse(fs.readFileSync(look,'utf8')),draw=person.draw||{},raw=fs.readFileSync(glb),doc=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12))),tall=doc.extras.standing;
  if(!(doc.animations||[]).some(a=>a.name==='take'))throw Error(path.basename(glb)+' does not know the take. Build it with --perform');
  const {actor,glass,cameras}=plan(path.resolve(take)),keys=(name,rows)=>rows.map(a=>name+'('+a.map(n=>Number(n.toFixed(5)).toString()).join(',')+')').join('\n  ');
  // The camera looks at the same part of a shorter or taller person.
  const size=(tall+(doc.extras.sole||0))/1.80,near=cameras.map(([t,x,y,z,tx,ty,tz,...rest])=>[t,x,y+ty*(size-1),z,tx,ty*size,tz,...rest]);
  let text=fs.readFileSync(scene,'utf8');
  text=text.replace(/ {2}actor\([^\n]*\n {2}act\([^\n]*\n/,`  actor("${path.basename(glb)}",0,0,0,${tall})\n  ${keys('key',actor)}\n  act("take",0,1)\n`)
    .replace(/ {2}skin\([^\n]*/,'  skin('+(draw.skin||'.15,.05,.3,.2,1')+')').replace(/ {2}eyes\([^\n]*/,'  eyes('+(draw.eyes||'"#4f5a4a",3.6')+')').replace(/ {2}groom\([^\n]*/,'  groom('+(draw.groom||'"short",.5,.3')+')')
    .replace(/ {2}\/\/ @actor/,'').replace('// @glass',keys('key',glass)).replace('// @camera',keys('lens',near)).replace(/(film "[^"]*"[^{]*\{\n)/,(a)=>a+(style?'  '+style+'\n':''));
  if(path.resolve(path.dirname(out))!==path.resolve(path.dirname(glb)))throw Error('Write the film beside the person, where it looks for the model');
  fs.writeFileSync(out,text);return out;
}
module.exports={cast};
if(require.main===module){
  const a=process.argv.slice(2),opt=(k,d)=>a.includes(k)?a[a.indexOf(k)+1]:d;
  console.log(cast(a[0],a[1],a[2],{take:opt('--take','film/out/take'),scene:opt('--scene',path.join(__dirname,'../examples/intermission.eid')),style:opt('--style','')}));
}
