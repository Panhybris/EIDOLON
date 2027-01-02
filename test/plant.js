'use strict';
// A planted foot stays where it is while the body goes down and up, and then goes back to its keys
// without a jump. Measured on the bones that the film renderer gets, for each picture of a film.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert'),root=path.join(__dirname,'..');
const model=path.join(root,'film/people/woman.glb');if(!fs.existsSync(model)){console.log('Skipped: the people are not built (docs/PEOPLE.md)');process.exit(0);}
const {compile}=require('../film/tools/studio/build'),{plant}=require('../film/tools/studio/plant'),{turned,sample,pose}=require('../film/tools/studio/packet'),{Rig,kernel}=require('../film/tools/studio/rig'),T=require('../film/tools/studio/node_modules/three');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-plant-')),glb=path.join(dir,'woman.glb');try{fs.linkSync(model,glb);}catch{fs.copyFileSync(model,glb);}
const film=(more,w=1.68,head=25)=>`film "P" 3s at 24 {
  lens(0, 0,1,4, 0,1,0)
  area(0,3,2, 0,1,0, 1,1, 9,9,9)
  actor("woman.glb", 0.3,0,0.2, ${w}, ${head})
  key(0, 0.3,0,0.2, 0,${head},0)
  key(1, 0.3,-0.26,0.25, 0,${head},0)
  key(2, 0.3,0,0.2, 0,${head},0)
  joint("Thigh_L", 0, 0,0,0)   joint("Thigh_L", 1, -34,-8,14)  joint("Thigh_L", 2, 0,0,0)
  joint("Shin_L", 0, 0,0,0)    joint("Shin_L", 1, 72,-34,-52)  joint("Shin_L", 2, 0,0,0)
  ${more}
}
`;
// Where the ends of the limbs are in each picture, in the world.
function ways(text){
  const f=path.join(dir,'film.eid');fs.writeFileSync(f,text);const s=compile(f),p=s.people[0],owner=p.objects[0].owner,tracks=new Map([...p.turns].map(([n,k])=>[n,Float32Array.from({length:3*s.frames},(_,i)=>turned(k,(i/3|0)/s.fps)[i%3])]));if(p.plants?.length)plant(p,tracks,s);
  const rig=Rig.make(kernel()),out={};const k=p.height/p.model.standing;
  for(let i=0;i<s.frames;i++){const m=owner.keys.length?pose(...sample(owner.keys,i/s.fps,s.curve)):owner.matrix,t=new T.Vector3(),q=new T.Quaternion(),z=new T.Vector3();m.decompose(t,q,z);t.y+=p.model.lift*k;const list=p.model.bones(p.clip,sample(p.clipKeys,i/s.fps)[0]);list.forEach(b=>{const d=tracks.get(b.name);if(d)b.turn=[d[3*i],d[3*i+1],d[3*i+2]];});rig.take(list,{t:t.toArray(),q:q.toArray(),s:k});
    for(const n of ['Foot_L','Foot_R','Shin_L','Hips'])(out[n]??=[]).push({p:rig.place(rig.at.get(n)),q:rig.facing(rig.at.get(n))});}
  return out;}
const far=(a,b)=>1000*Math.hypot(...a.map((v,i)=>v-b[i])),slide=(w,a,b)=>Math.max(...w.slice(a,b+1).map(x=>far(x.p,w[a].p))),tilt=(w,a,b)=>Math.max(...w.slice(a,b+1).map(x=>{const d=Math.abs(x.q.reduce((s,v,i)=>s+v*w[a].q[i],0));return 2*Math.acos(Math.min(1,d))*180/Math.PI;}));
try{
  const loose=ways(film('')),held=ways(film('plant("Foot_L", 0, 2)  plant("Foot_R", 0, 2)'));
  // The body really goes down, and without the word the feet do slide: otherwise this would prove nothing.
  assert(held.Hips[0].p[1]-held.Hips[24].p[1]>.25&&slide(loose.Foot_L,0,48)>40,'the film does not test anything');
  const mm=Math.max(slide(held.Foot_L,0,48),slide(held.Foot_R,0,48)),deg=Math.max(tilt(held.Foot_L,0,48),tilt(held.Foot_R,0,48));assert(mm<.5&&deg<.1,`planted feet move by ${mm} mm and turn by ${deg} degrees`);
  // The knee bends forwards, as the person faces.
  const h=25*Math.PI/180,knee=held.Shin_L[24].p,line=held.Foot_L[24].p.map((v,i)=>(v+held.Hips[24].p[i])/2);assert((knee[0]-line[0])*Math.sin(h)+(knee[2]-line[2])*Math.cos(h)>.08,'the knee does not bend forwards');
  // A short hold, and then back to the keys: no picture jumps.
  const brief=ways(film('plant("Foot_L", 0.25, 0.75)')),steps=brief.Foot_L.slice(1).map((x,i)=>far(x.p,brief.Foot_L[i].p)),free=loose.Foot_L.slice(1).map((x,i)=>far(x.p,loose.Foot_L[i].p));assert(slide(brief.Foot_L,6,18)<.5);assert(Math.max(...steps)<Math.max(...free)*3+8,`the foot jumps by ${Math.max(...steps)} mm`);assert(far(brief.Foot_L[40].p,loose.Foot_L[40].p)<.01,'it does not come back to its keys');
  for(const [bad,why] of [['plant("Foot_L", 1, 1)',/end after its beginning/],['plant("Foot_L", 0, 1) plant("Foot_L", 0.5, 2)',/planted twice/],['plant("Toe", 0, 1)',/no joint/]])assert.throws(()=>ways(film(bad)),why);assert.throws(()=>ways(film('plant("Spine", 0, 1)')),/end of an arm or a leg/);
  console.log(`Planted feet: ${mm.toFixed(3)} mm and ${deg.toFixed(3)} degrees while the body goes down 26 cm and up again, ${slide(loose.Foot_L,0,48).toFixed(0)} mm without it. Let go without a jump, largest step ${Math.max(...steps).toFixed(1)} mm`);
}finally{fs.rmSync(dir,{recursive:true,force:true});}
