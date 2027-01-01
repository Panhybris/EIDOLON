'use strict';
// Long hair parts in the middle and falls to both sides. No hair may follow a
// leading hair that falls to the other side, or it is drawn across the throat.
// Needs a person: film/people/woman.glb, or Python with NumPy and SciPy to build the small one.
// A path to another groom.js tests that one instead.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),studio=path.join(root,'film/tools/studio'),python=process.env.PYTHON||'python';
let model=path.join(root,'film/people/woman.glb');
if(!fs.existsSync(model)) {
  model=path.join(root,'film/out/people/live_woman.glb');
  if(!fs.existsSync(model)) {
    if(spawnSync(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
    fs.mkdirSync(path.dirname(model),{recursive:true});
    const r=spawnSync(python,['tools/live_person.py','film/people','female',model,'--drape','film/people/drape_female.npy'],{cwd:root,encoding:'utf8',timeout:300000});
    assert.equal(r.status,0,r.stderr);
  }
}
const groom=require(process.argv[2]?path.resolve(process.argv[2]):path.join(studio,'groom')),her=require(path.join(studio,'glb')).read(model);
// Hairs in front of her below the chin: how many there are, and how many come
// within 4 cm of the middle.
function look(h) {
  const per=h.per,{points:lines,mid}=h.lead;let front=0,cross=0,odd=0;
  for(let s=0;s<h.count;s++) {
    let near=9;
    for(let j=0;j<per;j++) {
      const o=4*(s*per+j);
      if(!Number.isFinite(h.points[o]+h.points[o+1]+h.points[o+2]+h.points[o+3]))odd++;
      if(h.points[o+1]<mid[1]-.10&&h.points[o+2]>mid[2]-.02)near=Math.min(near,Math.abs(h.points[o]-mid[0]));
    }
    if(near<9)front++;if(near<.04)cross++;
  }
  // The leaders themselves keep clear of the throat.
  let lead=0;
  for(let i=0;i<h.lead.count;i++)for(let j=0;j<per;j++){const q=3*(i*per+j);if(lines[q+1]<mid[1]-.10&&lines[q+2]>mid[2]-.02&&Math.abs(lines[q]-mid[0])<.04){lead++;break;}}
  return {front,cross,odd,lead};
}
for(const seed of [7,1,99]) {
  const r=look(groom.head(her,{cut:'long',seed}));
  assert.equal(r.odd,0,'a hair has no place');assert(r.front>20000,'the measure is blind, it sees '+r.front+' hairs in front');assert.equal(r.lead,0,'a leading hair crosses the throat');
  assert.equal(r.cross,0,`seed ${seed}: ${r.cross} hairs cross the throat and the shirt`);
  console.log(`Seed ${seed}: ${r.front} hairs fall in front of her, none crosses the throat.`);
}
const short=look(groom.head(her,{cut:'short'}));assert.equal(short.odd,0);
console.log('Hair passed.');
