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
// Long hair falls in locks. At two thirds of its length a hair keeps within a few
// millimetres of its own leader. At 9 mm all locks melted into one curtain.
function locks(h) {
  const per=h.per,lines=h.lead.points,n=h.lead.count,j=Math.round(.66*(per-1)),own=[],next=[],far=(a,i,b,k)=>Math.hypot(a[i]-b[k],a[i+1]-b[k+1],a[i+2]-b[k+2]);
  for(let s=0;s<h.count;s+=7)own.push(far(h.points,4*(s*per+j),lines,3*(h.near[3*s]*per+j)));
  for(let i=0;i<n;i+=3){let near=9;for(let o=0;o<n;o++)if(o!==i)near=Math.min(near,far(lines,3*(i*per+j),lines,3*(o*per+j)));next.push(near);}
  const middle=a=>1000*a.sort((x,y)=>x-y)[a.length>>1];return {own:middle(own),next:middle(next)};
}
for(const seed of [7,1,99]) {
  const h=groom.head(her,{cut:'long',seed}),r=look(h),l=locks(h);
  assert(l.own<4,`seed ${seed}: a hair runs ${l.own.toFixed(1)} mm beside its own lock, so no lock can be seen`);
  assert.equal(r.odd,0,'a hair has no place');assert(r.front>20000,'the measure is blind, it sees '+r.front+' hairs in front');assert.equal(r.lead,0,'a leading hair crosses the throat');
  assert.equal(r.cross,0,`seed ${seed}: ${r.cross} hairs cross the throat and the shirt`);
  console.log(`Seed ${seed}: ${r.front} hairs fall in front of her, none crosses the throat. A hair runs ${l.own.toFixed(1)} mm beside its leader, the next one is ${l.next.toFixed(1)} mm away.`);
}
// Short hair covers the skin evenly. Hair of a few millimetres that leans to its
// lock like long hair stands in tufts, with bare skin between them, like a spotted
// coat. Counts the hairs over each cell of 2 mm where hair under 8 mm grows.
function tufts(h) {
  const per=h.per,P=h.points,mid=h.lead.mid,cell=.002/.095,many=new Map(),roots=new Map();
  const at=(o,f,q)=>{const x=P[o]+(P[q]-P[o])*f-mid[0],y=P[o+1]+(P[q+1]-P[o+1])*f-mid[1],z=P[o+2]+(P[q+2]-P[o+2])*f-mid[2];return Math.floor((Math.atan2(z,y)+4)/cell)*4096+Math.floor((Math.asin(x/Math.hypot(x,y,z))+2)/cell);};
  for(let s=0;s<h.count;s++) {
    const o=4*s*per,over=new Set();let long=0;
    for(let j=1;j<per;j++){const q=o+4*j;long+=Math.hypot(P[q]-P[q-4],P[q+1]-P[q-3],P[q+2]-P[q-2]);for(let k=0;k<4;k++)over.add(at(q-4,(k+1)/4,q));}
    for(const k of over)many.set(k,(many.get(k)||0)+1);
    const k=at(o,0,o),r=roots.get(k)||{n:0,long:0};r.n++;r.long+=long;roots.set(k,r);
  }
  const full=[...roots.values()].map(r=>r.n).sort((a,b)=>a-b),dense=.6*full[full.length>>1],c=[];
  for(const [k,r] of roots)if(r.n>=dense&&r.long/r.n<.008)c.push(many.get(k)||0);
  const mean=c.reduce((a,b)=>a+b,0)/c.length;return {cells:c.length,uneven:100*Math.sqrt(c.reduce((a,b)=>a+(b-mean)**2,0)/c.length)/mean};
}
for(const seed of [7,1,99]) {
  const h=groom.head(her,{cut:'short',seed}),t=tufts(h);assert.equal(look(h).odd,0);
  assert(t.cells>500,'the measure is blind, it sees '+t.cells+' cells');assert(t.uneven<37,`seed ${seed}: short hair stands in tufts, ${t.uneven.toFixed(0)}% uneven`);
  console.log(`Seed ${seed}: short hair covers the skin, ${t.uneven.toFixed(0)}% uneven.`);
}
console.log('Hair passed.');
