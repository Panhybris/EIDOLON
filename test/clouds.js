'use strict';
// Clouds: shape, packing and (with --gpu) light through a flat layer.
const assert=require('assert/strict'),Clouds=require('../film/tools/studio/clouds'),{WIDE,TALL,CELL,EDGE,DEEP}=Clouds;
let seen=0;const near=(a,b,part,what)=>{seen++;assert(Math.abs(a/b-1)<=part,`${what}: ${a} against ${b}`);};
const basic={cover:.35,base:1000,seed:5,wind:0,heading:0,haze:0};
// The share of sky that is covered follows the number asked for.
const share=(cover,seed)=>{const f=Clouds.field(cover,seed);let n=0;for(let l=0;l<WIDE;l++)for(let i=0;i<WIDE;i++){let any=0;for(let j=0;j<TALL&&!any;j++)any=f[i+WIDE*(j+TALL*l)]>0;n+=any;}return n/WIDE/WIDE;};
for(const cover of [.15,.35,.7]){const got=[1,2,3,4].reduce((s,k)=>s+share(cover,k)/4,0);near(got,cover,.25,'sky covered');}
// Nothing hangs below the base, and the same seed gives the same sky.
{
  const f=Clouds.field(.5,9),g=Clouds.field(.5,9);seen+=2;assert.deepEqual(f,g);
  for(let l=0;l<WIDE;l++)for(let j=0;(j+.5)*CELL<EDGE;j++)for(let i=0;i<WIDE;i++)assert(f[i+WIDE*(j+TALL*l)]<=0,'cloud below its base');
}
// 0.5 g of water per cubic metre in droplets of 7 micrometres, by counting
// droplets: each takes out twice its shadow.
{const r=7e-6,drops=.5e-3/(1000*4/3*Math.PI*r**3);near(Clouds.thickness(.5),drops*2*Math.PI*r*r,1e-9,'thickness');}
// Every block knows the deepest cell it can touch, across the seam as well.
{
  const [,tops,bytes]=Clouds.pack(basic),B=WIDE/8;seen++;
  for(let l=0;l<WIDE;l++)for(let j=0;j<TALL;j++)for(let i=0;i<WIDE;i++){
    const v=bytes[i+WIDE*(j+TALL*l)];if(!v)continue;
    for(const x of [i-1,i,i+1])assert(tops[((x&WIDE-1)>>3)+B*((j>>3)+TALL/8*(l>>3))]>=v,'a block is thicker than it says');
  }
}
async function light(){
  const fs=require('fs'),os=require('os'),path=require('path'),{render}=require('../tools/gauntlet'),Air=require('../film/tools/studio/air');
  const bin=path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-clouds-'));
  const N=32,{pack}=Clouds,{day}=Air,G=.85,all=TALL*CELL-EDGE;
  // One even layer that fills the grid. `depth` is its whole thickness in light.
  const grow=y=>{const u=Math.max(0,Math.min(1,y/400));return .35+.65*u*u*(3-2*u);};
  const steps=4000,sum=new Float64Array(steps+1);for(let i=0;i<steps;i++)sum[i+1]=sum[i]+grow((i+.5)*all/steps)*all/steps;
  const card=async(name,depth,up,bounces,spp)=>{
    Air.day=()=>({data:new Uint16Array(2048*512*3),toward:[Math.sqrt(1-up*up),up,0],sun:[1,1,1]});
    Clouds.pack=o=>{const parts=pack(o);new DataView(parts[0].buffer).setFloat32(40,depth/sum[steps],true);parts[1].fill(255);parts[2].fill(255);return parts;};
    try{
      const {images:[{data}]}=await render(bin,`game "Clouds" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("ffffff", 1, 0, ${spp}, ${bounces})\n  studio_day(50, 0, 0, 1)\n  studio_clouds(0.3, 1000, 0, 0, 1)\n  studio_linear(0.5, 0.5, 0.5, 1, 0, 0, 0)\n  studio_box(0, -0.05, 0, 40, 0.1, 40, 0)\n  studio_camera(0, 0, 6, 0.1, 0, 0, 0, 4, 6, 0)\n}`,name,dir,{});
      let s=0;for(let i=0;i<N*N;i++)s+=data[4*i+1];return s/N/N;
    }finally{Clouds.pack=pack;Air.day=day;}
  };
  // The same light worked out droplet by droplet, with the true turns all the
  // way and no short cuts. Everything runs along depth, so no grid is needed.
  const reference=(depth,up,n=60000)=>{
    const at=t=>{const w=t*sum[steps]/depth;let a=0,b=steps;while(a<b){const m=a+b>>1;if(sum[m]<w)a=m+1;else b=m;}return a*all/steps;};
    const sun=[Math.sqrt(1-up*up),up,0],phase=c=>(1-G*G)/(4*Math.PI*Math.pow(1+G*G-2*G*c,1.5));let total=0,seed=12345;
    const r=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
    for(let q=0;q<n;q++){
      const y=Math.sqrt(1-r()),a=2*Math.PI*r(),h=Math.sqrt(1-y*y);let d=[h*Math.cos(a),y,h*Math.sin(a)],t=0,first=0,L=0;
      for(;;){
        const go=-Math.log(1-r());t+=go*d[1];
        if(t>=depth)break;
        if(t<=0){L+=.15*up/Math.PI;break;}
        if(!first)first=(1000+at(t))/y;
        L+=Math.exp(-(depth-t)/up)*phase(d[0]*sun[0]+d[1]*sun[1]);
        const xi=r(),k=(1-G*G)/(1-G+2*G*xi),c=Math.max(-1,Math.min(1,(1+G*G-k*k)/(2*G))),s=Math.sqrt(1-c*c),p=2*Math.PI*r();
        const u=Math.abs(d[1])>.9?[1,0,0]:[0,1,0],m=[u[1]*d[2]-u[2]*d[1],u[2]*d[0]-u[0]*d[2],u[0]*d[1]-u[1]*d[0]],e=Math.hypot(...m);m.forEach((v,i)=>m[i]=v/e);
        const w=[d[1]*m[2]-d[2]*m[1],d[2]*m[0]-d[0]*m[2],d[0]*m[1]-d[1]*m[0]];d=d.map((v,i)=>v*c+s*(m[i]*Math.cos(p)+w[i]*Math.sin(p)));
      }
      // Clean air between the card and the first droplet.
      if(first)L*=Math.exp(-13.5e-6*8000*(1-Math.exp(-first*y/8000))/y);
      total+=L*Math.PI;
    }
    return total/n;
  };
  const tell=(name,got,want,part)=>{console.log(`${name}: ${(100*(got/want-1)).toFixed(1)}%`);near(got,want,part,name);};
  for(const [depth,up] of [[1,1],[2,.6]]){
    const bare=await card('bare'+up*10,1e-6,up,1,64),dim=await card('dim'+depth,depth,up,1,1024);
    near(bare,.5*up/Math.PI,.03,'sun on the card');
    tell(`shadow, depth ${depth}`,dim/bare,Math.exp(-depth/up),.03);
  }
  for(const [depth,up] of [[2,1],[10,.6],[40,1]]){
    const got=await card(`grey${depth}`,depth,up,2,2048),want=.5/Math.PI*(up*Math.exp(-depth/up)+reference(depth,up,depth>20?12000:60000));
    tell(`light below a cloud of depth ${depth}`,got,want,.06);
  }
  // Cumulus 64 spp unbiasedness (ratio tracking) + denoised smoothness (matte view-aligned guide).
  {
    const cumulus=spp=>`game "Cumulus" { size 64 x 64 }\non start {\n  studio_begin(64, 64, 1, 1)\n  studio_sky("ffffff", 20, 0.03, ${spp}, 5)\n  studio_day(34, 65, 0.06, 0.34)\n  studio_clouds(0.55, 900, 0, 0, 11)\n  studio_linear(0.5, 0.5, 0.5, 1, 0, 0, 0)\n  studio_box(0, -5, 0, 1, 0.1, 1, 0)\n  studio_camera(0, 0, 2.2, 0, 0, 32, -60, 48, 60, 0)\n}`;
    const r64=await render(bin,cumulus(64),'cum_r64',dir,{});
    const r512=await render(bin,cumulus(512),'cum_r512',dir,{});
    const meanLum=im=>{let s=0,n=im.w*im.h;for(let i=0;i<n;i++)s+=.2126*im.data[4*i]+.7152*im.data[4*i+1]+.0722*im.data[4*i+2];return s/n;};
    const m64=meanLum(r64.images[0]),m512=meanLum(r512.images[0]);
    console.log(`cumulus 64 spp mean bias: ${(100*(m64/m512-1)).toFixed(2)}%`);
    near(m64,m512,.03,'cumulus 64 spp unbiased mean');
    const pRaw=await render(bin,cumulus(64),'cum_praw',dir,{picture:true,denoise:false});
    const pDen=await render(bin,cumulus(64),'cum_pden',dir,{picture:true,denoise:true});
    const lapStd=(im,ref)=>{
      const {w,h,data}=im,lum=new Float64Array(w*h);
      for(let i=0;i<w*h;i++)lum[i]=.2126*data[4*i]+.7152*data[4*i+1]+.0722*data[4*i+2];
      const isCloud=i=>ref.data[4*i+2]>.01&&ref.data[4*i]/ref.data[4*i+2]>.72;
      const vals=[];
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=y*w+x;
        if(!(isCloud(i)&&isCloud(i-1)&&isCloud(i+1)&&isCloud(i-w)&&isCloud(i+w)))continue;
        vals.push(4*lum[i]-lum[i-1]-lum[i+1]-lum[i-w]-lum[i+w]);
      }
      const mu=vals.reduce((a,b)=>a+b,0)/vals.length;
      return Math.sqrt(vals.reduce((a,b)=>a+(b-mu)**2,0)/vals.length);
    };
    const sRaw=lapStd(pRaw.images[0],r512.images[0]),sDen=lapStd(pDen.images[0],r512.images[0]);
    console.log(`cumulus interior noise: raw=${sRaw.toFixed(4)} denoised=${sDen.toFixed(4)} (${(sRaw/sDen).toFixed(2)}x cleaner)`);
    seen++;assert(sDen*2<=sRaw,`expected denoised cloud noise <= raw/2, got ${sDen} vs ${sRaw}`);
  }
}
(process.argv.includes('--gpu')?light():Promise.resolve()).then(()=>console.log(`Clouds: ${seen} answers passed.`)).catch(e=>{console.error(e);process.exitCode=1;});
