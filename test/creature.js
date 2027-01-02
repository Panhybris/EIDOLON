'use strict';
// Bodies with bones of their own: creature, bone, end_creature. Each point of a skin is moved by the
// right bones, shares add up to one, and a bent limb does not tear.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert');
const {compile}=require('../film/tools/studio/build'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-creature-')),file=path.join(dir,'film.eid');
const film=body=>{fs.writeFileSync(file,`film "C" 2s at 24 {\n  lens(0, 0,1,4, 0,1,0)\n  area(0,3,2, 0,1,0, 1,1, 9,9,9)\n${body}\n}\n`);return compile(file);};
const LIMB=(hold='soft')=>`  creature("arm"${hold==='soft'?'':', "'+hold+'"'})
  section(0,0) section(0.1,0.01) section(0.1,0.25) section(0.1,0.5) section(0.1,0.75) section(0.1,0.99) section(0,1)
  lathe(2,0,3, 32)
  box(2,1.2,3, 0.2,0.2,0.2)
  bone("Low", 2,0,3, 2,0.5,3)
  bone("High", 2,0.5,3, 2,1,3, "Low")
  bone("Box", 2,1,3, 2,1.3,3, "High")`;
// The numbers that the renderer will read.
function read(p){const raw=fs.readFileSync(p.file),n=raw.readUInt32LE(12),j=JSON.parse(raw.toString('utf8',20,20+n)),bin=raw.subarray(28+n),get=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType],w={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type],b=bin.subarray(v.byteOffset,v.byteOffset+v.byteLength);return new T(b.buffer.slice(b.byteOffset,b.byteOffset+a.count*w*T.BYTES_PER_ELEMENT));};
  return {j,pieces:j.meshes.map(m=>{const q=m.primitives[0];return {p:get(q.attributes.POSITION),who:get(q.attributes.JOINTS_0),share:get(q.attributes.WEIGHTS_0),t:get(q.indices)};})};}
try{
  const s=film(LIMB()+'\n  joint("High", 0, 0,0,0)  joint("High", 1, 90,0,0)\n  key(0, 2,0,3)  key(1, 2,0,4)\n  end_creature()\n  ball(0,1,0, 0.2)'),p=s.people[0],g=read(p);
  assert.equal(s.objects.length,3);assert.deepEqual(p.model.joints,['Low','High','Box','Box tip']);assert(Math.abs(p.height-1.3)<1e-6&&Math.abs(p.model.standing-1.3)<1e-6);assert.equal(p.turns.get('High').length,2);assert.equal(p.objects[0].owner.keys.length,2);
  const at=p.objects[0].owner.matrix.elements;assert.deepEqual([at[12],at[13],at[14]],[2,0,3]);
  const [tube,box]=g.pieces,of=(q,i,b)=>{let w=0;for(let c=0;c<4;c++)if(q.who[4*i+c]===b)w+=q.share[4*i+c];return w;};let sum=0,mid=0;
  for(const q of g.pieces)for(let i=0;i<q.p.length/3;i++){const all=q.share[4*i]+q.share[4*i+1]+q.share[4*i+2]+q.share[4*i+3];sum=Math.max(sum,Math.abs(all-1));}
  for(let i=0;i<tube.p.length/3;i++){const y=tube.p[3*i+1];if(y<.3)assert(of(tube,i,0)>.999,'the lower end follows only its own bone');if(y>.7&&y<.8)assert(of(tube,i,1)>.999);if(Math.abs(y-.5)<1e-4){assert(Math.abs(of(tube,i,0)-.5)<.01,'half and half at the joint');mid++;}}
  assert(sum<1e-6&&mid>0);for(let i=0;i<box.p.length/3;i++)assert(of(box,i,2)>.5,'the box sits on its bone');
  // Two neighbours on the skin never have very different shares: that would be a tear.
  const four=`  creature("dog")
  section(0,-0.34) arc(0.09,-0.34, 0.15,-0.28, 0.15,-0.2) section(0.13,0.02) section(0.16,0.2) arc(0.16,0.3, 0.09,0.36, 0,0.36)
  lathe(0,0.5,0, 64)
  turn(90,0,0)
  bone("Hips", 0,0.52,-0.1, 0,0.52,-0.28)
  bone("Spine", 0,0.52,-0.1, 0,0.53,0.2, "Hips")
  bone("Neck", 0,0.56,0.22, 0,0.76,0.36, "Spine")
  bone("UpperArm_L", 0.11,0.48,0.22, 0.11,0.25,0.2, "Spine")
  bone("UpperArm_R", -0.11,0.48,0.22, -0.11,0.25,0.2, "Spine")
  end_creature()`,d=read(film(four).people[0]).pieces[0];let tear=0;
  for(let k=0;k<d.t.length;k+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){const i=d.t[k+a],j=d.t[k+b],l=Math.hypot(...[0,1,2].map(c=>d.p[3*i+c]-d.p[3*j+c]));if(l<1e-6)continue;let off=0;for(let b=0;b<5;b++)off+=Math.abs(of(d,i,b)-of(d,j,b))/2;tear=Math.max(tear,off/Math.max(l,.01));}
  assert(tear<40,`the skin tears: the shares change by ${tear} a metre`);
  // Painted shares: more, less, softer towards the edge, nothing outside the brush. And shares still add up to one.
  {const plain=read(film(LIMB()+'\n  end_creature()').people[0]).pieces[0],more=read(film(LIMB()+'\n  follow("Low", "2.1,0.75,3", 0.15, 1)\n  end_creature()').people[0]).pieces[0],less=read(film(LIMB()+'\n  follow("Low", "2,0.5,3.1 2,0.5,2.9", 0.3, -1)\n  end_creature()').people[0]).pieces[0];let hit=0,out=0;
    for(let i=0;i<more.p.length/3;i++){const d=Math.hypot(more.p[3*i]-.1,more.p[3*i+1]-.75,more.p[3*i+2]),w=of(more,i,0),was=of(plain,i,0);if(d<.005){assert(w>.98,'the middle of the brush: '+w);hit++;}else if(d>.15){assert(Math.abs(w-was)<1e-6);out++;}assert(Math.abs([0,1,2,3].reduce((s,c)=>s+more.share[4*i+c],0)-1)<1e-6);if(Math.abs(more.p[3*i+1]-.5)<1e-4)assert(of(less,i,0)<.3,'less: '+of(less,i,0));}assert(hit>0&&out>0);
    assert.throws(()=>film(LIMB()+'\n  follow("Nose", "0,0,0", 0.1)\n  end_creature()'),/no bone "Nose"/);assert.throws(()=>film(LIMB()+'\n  follow("Low", "0,0", 0.1)\n  end_creature()'),/row of places/);}
  // A joint with a limit goes so far in the film and no further.
  {const {hold}=require('../film/tools/studio/plant'),p=film(LIMB()+'\n  limit("High", 30)\n  joint("High", 0, 0,0,0)  joint("High", 1, 90,0,0)\n  end_creature()').people[0],t=new Map([['High',Float32Array.from([10,0,0,29,0,0,50,0,0,90,0,0])]]);hold(p,t,4);assert.deepEqual([...t.get('High')].map(v=>Math.round(v*1e3)/1e3),[10,0,0,29,0,0,30,0,0,30,0,0]);}
  // A melted body is one skin, moved smoothly everywhere.
  {const q=read(film(four.replace('  bone("Hips"','  ball(0,0.7,0.35, 0.12)\n  melt(0.05)\n  bone("Hips"')).people[0]).pieces;assert.equal(q.length,1);const d=q[0];let tear=0;for(let k=0;k<d.t.length;k+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){const i=d.t[k+a],j=d.t[k+b],l=Math.hypot(...[0,1,2].map(c=>d.p[3*i+c]-d.p[3*j+c]));if(l<1e-6)continue;let off=0;for(let b=0;b<5;b++)off+=Math.abs(of(d,i,b)-of(d,j,b))/2;tear=Math.max(tear,off/Math.max(l,.006));}
    // From one bone to the next it takes at least a tenth of the height of the body.
    let lo=9,hi=-9;for(let i=1;i<d.p.length;i+=3){lo=Math.min(lo,d.p[i]);hi=Math.max(hi,d.p[i]);}assert(tear<1/(.1*(hi-lo)),`the melted skin tears: ${tear} a metre, body ${hi-lo} m`);}
  // A machine does not bend: each piece has one bone.
  for(const q of read(film(LIMB('stiff')+'\n  end_creature()').people[0]).pieces){const b=q.who[0];for(let i=0;i<q.p.length/3;i++)assert(q.who[4*i]===b&&q.share[4*i]===1);}
  for(const [bad,why] of [[LIMB(),/not finished/],['  creature("x")\n  ball(0,1,0,0.2)\n  end_creature()',/has no bones/],['  creature("x")\n  bone("A",0,0,0,0,1,0)\n  end_creature()',/needs a body/],[LIMB()+'\n  ball(0,0,0,0.1)\n  end_creature()',/before its bones/],[LIMB().replace(', "Low")',', "Lwo")')+'\n  end_creature()',/no bone "Lwo"/],
    [LIMB().replace('"High", 2','"Low", 2')+'\n  end_creature()',/two bones called Low/],['  ball(0,0,0,0.1)\n  bone("A",0,0,0,0,1,0)',/after creature/],[LIMB('hard')+'\n  end_creature()',/soft, like an animal/],[LIMB()+'\n  joint("Nose",0,1,1,1)\n  end_creature()',/no joint "Nose"/]])assert.throws(()=>film(bad),why);
  console.log(`Creatures: shares add up to 1, half and half at a joint, no tear (${tear.toFixed(1)} a metre), stiff pieces stay whole, 9 mistakes are explained`);
}finally{fs.rmSync(dir,{recursive:true,force:true});}
