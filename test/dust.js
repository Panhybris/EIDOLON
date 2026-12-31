'use strict';
// Dust from broken walls: weight, fall, air and (with --gpu) light.
const assert=require('assert/strict'),Dust=require('../film/tools/studio/dust'),Shards=require('../film/tools/studio/shards');
const near=(a,b,part,what)=>{seen++;assert(Math.abs(a/b-1)<=part,`${what}: ${a} against ${b}`);};let seen=0;
const middle=(c,f)=>{const [nx,ny]=c.size,t=c.frames[f].thick;let s=0,h=0;for(let i=0;i<t.length;i++){s+=t[i];h+=t[i]*(Math.floor(i/nx)%ny);}return [s,c.low[1]+c.cell*(h/s+.5)];};
const puff=(mass,frames=25)=>Dust.blow({events:[{time:.01,at:[0,1.6,0],speed:[0,0,0],mass,spread:.12}],movers:()=>[],frames,fps:24,most:60000,grains:20000});
// A pinch of dust weighs too little to move the air. Its shadow must sink at the
// speed Stokes gives for the middle grain, which for this mix of sizes is exact.
const thin=puff(1e-7),drop=(c,a,b)=>(middle(c,a)[1]-middle(c,b)[1])/((b-a)/24);
near(drop(thin,12,24),Dust.sink(25e-6),.04,'speed of a sinking pinch');
near(thin.aloft+thin.fallen+thin.away,thin.made,1e-6,'weight of the dust');near(thin.made,1e-7,1e-3,'dust let go');
// All shadows together: 1.5 / (2600 d), with the mean of 1 / d of the mix.
near(middle(thin,12)[0]*thin.cell**3,1e-7*Dust.cover(25e-6)*Math.exp(.7**2/2),.03,'shadow of the dust');
// Thirty grams in one puff drag the air down with them and fall as a whole.
const thick=puff(.03),fall=drop(thick,12,24);seen++;assert(fall>4*Dust.sink(25e-6),'a thick puff falls as one: '+fall);
// Weight and air together fall no faster than a free fall of the extra weight.
seen++;assert(fall<9.81*24/24,'a puff faster than free fall');
// The air stays full: what flows into a cell flows out again.
{
  const air=new Dust.Air([0,0,0],[24,24,24],.05);for(let i=6;i<18;i++)air.drag(i,12,12,[3,1,-2],1);
  const total=()=>air.u.reduce((s,a)=>s+a.reduce((q,v)=>q+v*v,0),0),before=total();air.settle(60);
  const [u,v,w]=air.u,n=24;let worst=0;
  for(let l=0;l<n;l++)for(let j=0;j<n;j++)for(let i=0;i<n;i++)worst=Math.max(worst,Math.abs(u[i+1+25*(j+n*l)]-u[i+25*(j+n*l)]+v[i+n*(j+1+25*l)]-v[i+n*(j+25*l)]+w[i+n*(j+n*(l+1))]-w[i+n*(j+n*l)]));
  seen+=2;assert(worst<.003,'air is squeezed: '+worst);assert(total()<=before*1.0001,'pressure adds energy');
  let last=total();for(let i=0;i<20;i++){air.carry(1/60);air.settle(60);const now=total();assert(now<=last*1.02,'air speeds up by itself');last=now;}seen++;
}
// Bytes for the renderer keep the shadow, and every block knows its thickest cell.
{
  const c=thin,parts=Dust.pack(c,[.5,.5,.5],0),f=12,[nx,ny,nz]=c.size,tops=parts[2+3*f],bytes=parts[3+3*f],peak=c.frames[f].peak;let s=0;
  const B=[nx/8,ny/8];for(let i=0;i<bytes.length;i++){s+=peak*(bytes[i]/255)**2;const x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/nx/ny);assert(tops[(x>>3)+B[0]*((y>>3)+B[1]*(z>>3))]>=bytes[i]);}
  near(s,middle(c,f)[0],.01,'shadow after packing');seen++;
}
// The colour of one grain gives back the colour of the heap.
for(const [w,g] of [[.9,0],[.9,.5]]){const s=Math.sqrt((1-w)/(1-g*w)),R=(1-s)*(1-.139*s)/(1+1.17*s);near(Dust.pale(R,g),w,1e-6,'colour of a grain');}
// Mortar breaks along the cracks of its brick and none of it goes missing.
{
  let a=7;const rand=()=>{a=(a*16807)%2147483647;return a/2147483647;},size=[.24,.075,.115],layer=[.24,.008,.111],at=[0,.0375,0];
  const {parts}=Shards.shatter(Shards.box(size),{area:.12,hit:[.03,0,.05],rand});let v=0;
  for(const p of parts)v+=Shards.within(layer,at,p,size)?.volume??0;assert(parts.length>4);near(v,.24*.008*.111,.01,'mortar on the pieces');
}
async function light(){
  const fs=require('fs'),os=require('os'),path=require('path'),{render}=require('../tools/gauntlet');
  const bin=path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-dust-'));
  const N=48,n=24,cell=1/n,film=Dust.film;
  const shot=async(name,{sigma,tint,lean=.4,spp=256,bounces=1,sky='000000',body='',eye=[0,0,6],at=[0,0,0],fov=1})=>{
    // A cube of even dust, one metre wide. Its outer half cells thin out.
    Dust.film=()=>{const c={size:[n,n,n],low:[-.5,-.5,-.5],cell,frames:[{thick:new Float32Array(n**3).fill(sigma),peak:sigma}]};return {parts:Dust.pack(c,[tint,tint,tint],lean)};};
    try{
      const {images:[{data}]}=await render(bin,`game "Dust" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("${sky}", 1, 0, ${spp}, ${bounces})\n  studio_masonry(0, -90, 0, 1, 0.2, 0.2, 0.5, 0.1, "brick")\n  ${body}\n  studio_camera(0, ${[...eye,...at].join(', ')}, ${fov}, 6, 0)\n}`,name,dir,{});
      let s=0;for(let i=0;i<N*N;i++)s+=data[4*i+1];return s/N/N;
    }finally{Dust.film=film;}
  };
  const long=1-.25*cell,off=[];
  const tell=(name,got,want,part)=>{off.push(`${name} ${(100*(got/want-1)).toFixed(1)}%`);near(got,want,part,name);};
  // A white sky seen through black dust fades as exp(-depth).
  for(const sigma of [.3,1.5,4])tell('through depth '+sigma,await shot('fade'+sigma*10,{sigma,tint:0,sky:'ffffff',spp:1024}),Math.exp(-sigma*long),.02);
  // Dust that takes nothing up vanishes in an even white light.
  tell('white dust in white light',await shot('white',{sigma:2,tint:1,sky:'ffffff',bounces:32}),1,.005);
  // A card behind black dust gets exp(-depth) of the lamplight.
  const card={eye:[-3,1.5,-1.2],at:[0,0,-2],body:'studio_linear(0.5, 0.5, 0.5, 1, 0, 0, 0)\n  studio_box(0, 0, -2.05, 2, 2, 0.1, 0)\n  studio_lamp(0, 0, 8, 0.02, 100, 100, 100)'};
  const bare=await shot('bare',{sigma:0,tint:0,...card}),dim=await shot('dim',{sigma:1.2,tint:0,...card,spp:1024});
  tell('shadow of a cloud',dim/bare,Math.exp(-1.2*long),.02);
  // Thin dust lit from the side, against the integral done by hand.
  const s=.05,g=.4,lamp=[0,3,1];let want=0;
  for(let i=0;i<2000;i++){
    const z=.5-(i+.5)/2000,to=[lamp[0],lamp[1],lamp[2]-z],d=Math.hypot(...to),turn=-to[2]/d;
    // From lamp to grain, then on towards the eye at +z.
    want+=.8*s*50/d**2*(1-g*g)/(4*Math.PI*(1+g*g-2*g*turn)**1.5)*Math.exp(-s*(.5-z)-s*.5)/2000;
  }
  tell('glow of thin dust',await shot('glow',{sigma:s,tint:.8,lean:g,spp:4096,body:'studio_lamp(0, 3, 1, 0.02, 50, 50, 50)',eye:[0,0,12]}),want*long,.03);
  console.log('  light in dust: '+off.join(', '));
  fs.rmSync(dir,{recursive:true});
}
(process.argv.includes('--gpu')?light():Promise.resolve()).then(()=>console.log(`Dust: ${seen} answers passed.`)).catch(e=>{console.error(e);process.exitCode=1;});
