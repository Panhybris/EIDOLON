'use strict';
// Storm, floating objects, lamps that come on, and sound.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict');
const {compile}=require('../film/tools/studio/build'),{pose,sample}=require('../film/tools/studio/packet'),{floatPose}=require('../film/tools/studio/surfaces');
const score=require('../film/tools/studio/score'),weather=require('../film/tools/studio/weather');
const boat=path.join(__dirname,'../examples/paper_boat.eid');
const shots=[1,2,3].map(n=>compile(boat,new Map([['shot',String(n)]])));
for(const s of shots)assert.equal(s.frames/s.fps,5);

// The height answer must match the drawn, sideways-moving water.
const s=shots[0],owner=s.objects.find(o=>o.owner.buoy).owner,w=owner.buoy.water;
const drawn=(a,b,t)=>{let x=a,z=b,y=0;for(const q of w.waves){const p=a*q.kx+b*q.kz+q.phase-q.omega*t,c=w.chop*q.a*Math.cos(p)/Math.hypot(q.kx,q.kz);x+=c*q.kx;z+=c*q.kz;y+=q.a*Math.sin(p);}return [x,y,z];};
let miss=0,count=0;
for(let i=0;i<400;i++){
  const t=i/80,[x,y,z]=drawn((i%20-10)*.31,(i%7-3)*.43,t);
  miss+=Math.abs(w.height(x,z,t)-y);count++;
}
assert(miss/count<.03,'water height is off by '+miss/count);
// The boat stays on the storm sea: never far under it, never far above it.
const float=floatPose(owner.buoy,s.fps);
for(let i=0;i<s.frames;i++){
  const t=i/s.fps,m=float(pose(...sample(owner.keys,t,s.curve)),t).elements,gap=m[13]-w.height(m[12],m[14],t);
  assert(Math.abs(gap)<.14,'boat is '+gap+' m from the water at frame '+i);
}
// Thick cloud follows the CIE overcast sky: (1 + 2 sin height)/3 of the zenith.
{
  const {DataUtils}=require('module').createRequire(require.resolve('../film/tools/studio/weather'))('three');
  const raw=weather.night('storm'),sky=new Uint16Array(raw.buffer,raw.byteOffset,raw.length/2),W=2048,H=512;
  const ring=y=>{let s=0;for(let x=0;x<W;x+=3){const i=y*W+x;s+=.7152*DataUtils.fromHalfFloat(sky[i])+.0722*DataUtils.fromHalfFloat(sky[i+W*H])+.2126*DataUtils.fromHalfFloat(sky[i+2*W*H]);}return s;};
  const top=ring(0);
  for(const y of [60,171,256,341,466,505]){
    const law=(1+2*Math.cos((y+.5)*Math.PI/(2*H)))/3;
    assert(Math.abs(ring(y)/top/law-1)<.02,'storm sky is off the overcast law at row '+y);
  }
}
// Rocks are closed solids: every edge belongs to two triangles.
const rock=weather.crag(1,5,40),edges=new Map(),P=rock.attributes.position.array,I=rock.index.array;
const spot=i=>[0,1,2].map(k=>Math.round(P[3*i+k]*1e4)).join();
for(let i=0;i<I.length;i+=3){
  const v=[0,1,2].map(k=>spot(I[i+k]));if(new Set(v).size<3)continue;
  for(let k=0;k<3;k++){const key=[v[k],v[(k+1)%3]].sort().join('/');edges.set(key,(edges.get(key)??0)+1);}
}
assert(edges.size>5000);assert([...edges.values()].every(n=>n===2),'rock has a hole');
// Sound cut into pieces joins without a step, and no sound is silent.
const sounds=[['strings',-1,5,147,.2,0],['rain',-1,5,0,.2,0]],whole=new Float32Array(48000*2*2),a=new Float32Array(48000*2),b=new Float32Array(48000*2);
score.play(sounds,whole,0);score.play(sounds,a,0);score.play(sounds,b,48000);
for(let i=0;i<a.length;i+=97)assert(Math.abs(whole[i]-a[i])<1e-6);
let jump=0;for(let i=0;i<b.length;i+=97)jump=Math.max(jump,Math.abs(whole[i+a.length]-b[i]));
assert(jump<.02,'soundtrack differs by '+jump+' after a cut');
for(const kind of score.kinds){const one=new Float32Array(48000*2);score.play([[kind,0,1.5,220,.5,0]],one,0);assert(one.some(v=>Math.abs(v)>1e-3),kind+' is silent');assert(one.every(Number.isFinite),kind);}
// Mistakes are named.
const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'eid-weather-')),'a.eid');
const film=body=>{fs.writeFileSync(file,`game "W" { size 16 x 16 }\non start {\n  studio_begin(16, 16, 1, 1)\n  ${body}\n  studio_ball(0, 0, 0, 1)\n  studio_camera(0, 0, 0, 4, 0, 0, 0, 30, 4, 0)\n}`);return compile(file);};
assert.throws(()=>film('studio_sound("trumpet", 0, 1, 440, 1, 0)'),/Expected rain/);
assert.throws(()=>film('studio_beam(0, 10, 0, 7)'),/lamp/i);
fs.rmSync(path.dirname(file),{recursive:true});
console.log('Storm sky, sea height, floating boat, rocks, sound joins and messages passed.');
