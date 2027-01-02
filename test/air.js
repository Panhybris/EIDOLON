'use strict';
// The clear sky against a published formula and against random light paths.
const assert=require('assert/strict'),air=require('../film/tools/studio/air');
const {R,TOP,AIR,HAZE,G,CLEAN}=air.EARTH,PI=Math.PI;
// Optical depth of clean air at sea level: Bodhaine and others, 1999.
const s0=air.solve(60,.1,0);
for(const k of [2,7,17,27]){
  const l=.38+.01*k,a=l**-2,b=l*l,known=.0021520*(1.0455996-341.29061*a-.90230850*b)/(1+.0027059889*a-85.968563*b),ours=s0.matter.air[k]*AIR;
  assert(Math.abs(ours/known-1)<.025,`air at ${Math.round(l*1000)} nm: ${ours} against ${known}`);
}
// Random paths, traced backwards from the ground with exact scattering
// angles and their own table of sunlight. Nothing is shared but the inputs.
let seed=12345;const rnd=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
function paths(sky,k,dir,ground,n){
  const {air:a,dust,ozone}=sky.matter,A=a[k],D=dust[k],O=ozone[k],sun=[sky.flat,sky.up,0],HN=160,MN=220;
  const at=(h)=>[A*Math.exp(-h/AIR),D*Math.exp(-h/HAZE),O*air.ozoneAt(h)];
  const T=new Float64Array(HN*MN);
  for(let i=0;i<HN;i++){const r=R+TOP*(i/(HN-1))**3;for(let j=0;j<MN;j++){
    const mu=-.2+1.2*(j/(MN-1)),b=r*mu;
    if(mu<0&&b*b-r*r+R*R>=0&&i){T[i*MN+j]=0;continue;}
    const far=-b+Math.sqrt(b*b-r*r+(R+TOP)**2);let d=0;
    for(let q=0;q<160;q++){const u=(q+.5)/160,t=far*u*u*u,h=Math.max(0,Math.sqrt(r*r+t*t+2*b*t)-R),x=at(h);d+=(x[0]+x[1]+x[2])*3*far*u*u/160;}
    T[i*MN+j]=mu<0&&!i?0:Math.exp(-d);
  }}
  const lit=(p,r)=>{const mu=(p[0]*sun[0]+p[1]*sun[1]+p[2]*sun[2])/r,y=(mu+.2)/1.2*(MN-1);if(y<0)return 0;const x=Math.min(HN-1.001,Math.cbrt(Math.max(0,r-R)/TOP)*(HN-1)),i=x|0,j=Math.min(MN-2,y|0),f=x-i,g=y-j;
    return (1-f)*((1-g)*T[i*MN+j]+g*T[i*MN+j+1])+f*((1-g)*T[(i+1)*MN+j]+g*T[(i+1)*MN+j+1]);};
  const turnTo=(d,c)=>{const s=Math.sqrt(Math.max(0,1-c*c)),f=2*PI*rnd(),x=Math.abs(d[1])<.9?[0,1,0]:[1,0,0];
    let u=[d[1]*x[2]-d[2]*x[1],d[2]*x[0]-d[0]*x[2],d[0]*x[1]-d[1]*x[0]];const l=Math.hypot(...u);u=u.map(v=>v/l);
    const w=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];return d.map((v,i)=>v*c+s*(Math.cos(f)*u[i]+Math.sin(f)*w[i]));};
  const most=A+D+O*.08;let sum=0,sq=0;
  for(let i=0;i<n;i++){
    let p=[0,R+.002,0],d=dir,w=1,got=0;
    for(let bounce=0;bounce<40;bounce++){
      // Free flight through the densest air, refused where it is thinner.
      let out=false,hit=false,r;
      for(;;){
        const r0=Math.hypot(...p),mu=(p[0]*d[0]+p[1]*d[1]+p[2]*d[2])/r0;
        // Thinner bound higher up keeps the flight short.
        const bound=mu>=0?at(r0-R).slice(0,2).reduce((x,y)=>x+y)+O*.08:most;
        const t=-Math.log(1-rnd())/bound,b=r0*mu,q=b*b-r0*r0+R*R;
        const down=mu<0&&q>=0?-b-Math.sqrt(q):Infinity,up=-b+Math.sqrt(b*b-r0*r0+(R+TOP)**2);
        if(t>Math.min(down,up)){hit=down<up;out=!hit;if(hit){p=p.map((v,i)=>v+d[i]*down);r=Math.hypot(...p);}break;}
        p=p.map((v,i)=>v+d[i]*t);r=Math.hypot(...p);
        const x=at(Math.max(0,r-R)),e=x[0]+x[1]+x[2];
        if(rnd()*bound<e){w*=(x[0]+x[1]*CLEAN)/e;var share=x[0]/(x[0]+x[1]*CLEAN);break;}
      }
      if(out||w<1e-4)break;
      if(hit){
        const n=p.map(v=>v/r),c=n[0]*sun[0]+n[1]*sun[1]+n[2]*sun[2];w*=ground;
        if(w<=0)break;
        if(c>0)got+=w*lit(p,R)*c/PI;
        d=turnTo(n,Math.sqrt(rnd()));p=n.map(v=>v*(R+1e-6));continue;
      }
      const c=d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2];
      got+=w*lit(p,r)*(share*air.airPhase(c)+(1-share)*air.dustPhase(c));
      let z;
      if(rnd()<share){do z=2*rnd()-1;while(rnd()*2>1+z*z);}
      else{const q=(1-G*G)/(1-G+2*G*rnd());z=(1+G*G-q*q)/(2*G);}
      d=turnTo(d,z);
    }
    sum+=got;sq+=got*got;
  }
  const m=sum/n;return [m,Math.sqrt((sq/n-m*m)/n)];
}
const L=new Float64Array(34),count=Number(process.env.AIR_PATHS??40000);let worst=0,total=0,seen=0;
for(const [height,haze] of [[60,.1],[25,.05],[8,.1]]){
  const sky=air.solve(height,haze,.08);
  for(const [e,turn] of [[90,0],[40,180],[30,70],[8,120]])for(const k of [7,17,27]){
    const m=Math.sin(e*PI/180),c=Math.cos(e*PI/180),a=turn*PI/180,dir=[c*Math.cos(a),m,c*Math.sin(a)];
    sky.view(m,m*sky.up+c*sky.flat*Math.cos(a),L);
    const [known,noise]=paths(sky,k,dir,.08,count),off=L[k]/known-1;
    if(process.argv.includes('--show'))console.log(`sun ${height} haze ${haze} look ${e}/${turn} ${380+10*k} nm  ours ${L[k].toFixed(5)} paths ${known.toFixed(5)}  ${(100*off).toFixed(1)}% +- ${(100*noise/known).toFixed(1)}%`);
    worst=Math.max(worst,Math.abs(off)-3*noise/known);total+=Math.abs(off);seen++;
  }
}
assert(worst<.03,'the sky is off by '+worst);assert(total/seen<.02,'the sky is off by '+total/seen+' on average');
// Colours a person knows: blue overhead, a yellow sun low down, then red.
const noon=air.day(60,0,.1),low=air.day(4,0,.1);
assert(noon.sun[2]/noon.sun[0]>.75);assert(low.sun[0]>1.8*low.sun[1]&&low.sun[1]>5*low.sun[2]);
// The white of daylight is kept as numbers in air.js. They must be what the air gives.
const kept=air.daylight();air.daylight(true).forEach((x,k)=>assert(Math.abs(x/kept[k]-1)<1e-12));
// With --gpu: the face of the sun in raw light. It must have the true size and
// send the camera exactly the sunlight that falls on a card, straight on,
// through a pane of glass and off a mirror. Counted twice, it would double.
async function face(){
  const fs=require('fs'),os=require('os'),path=require('path'),{render}=require('../tools/gauntlet');
  const bin=path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-sun-')),up=30,s=Math.sin(up*PI/180),c=Math.cos(up*PI/180),want=air.day(up,0,.1).sun;
  const views={
    'straight on':[1,1,[0,0,0],[0,s,-c],['studio_box(0, -50, 0, 1, 1, 1, 0)']],
    'through glass':[1,(1-.04)/(1+.04),[0,0,0],[0,s,-c],['studio_glass(1.5, 1)','studio_box(0, 0, -3, 4, 6, 0.01, 0)']],
    'off a mirror':[10,.9,[0,2,2*c/s],[0,0,0],['studio_linear(0.9, 0.9, 0.9, 0, 1, 0, 0)','studio_box(0, -0.5, 0, 9, 1, 9, 0)']],
  };
  const N=160;
  for(const [name,[fov,share,eye,at,body]] of Object.entries(views)){
    const source=`game "Sun" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("ffffff", 1, 0, 256, 6)\n  studio_day(${up}, 0, 0.1, 1)\n  ${body.join('\n  ')}\n  studio_camera(0, ${[...eye,...at].join(', ')}, ${fov}, 4, 0)\n}`;
    const {images:[{data}]}=await render(bin,source,name.replace(/ /g,''),dir,{});
    const pixel=(2*Math.tan(fov*PI/360)/N)**2,sum=[0,0,0],back=[0,0,0];let wide=0;
    for(let x=0;x<N;x++)for(let k=0;k<3;k++)back[k]+=data[4*x+k]/N;
    const top=Math.max(...Array.from({length:N*N},(_,i)=>data[4*i+1]));
    for(let i=0;i<N*N;i++){for(let k=0;k<3;k++)sum[k]+=(data[4*i+k]-back[k])*pixel;wide+=data[4*i+1]>.2*top?1:0;}
    const off=Math.max(...sum.map((v,k)=>Math.abs(v/(want[k]*share)-1))),radius=Math.sqrt(wide*pixel/PI)*180/PI;
    console.log(`  the sun ${name}: light ${(100*off).toFixed(1)}% off, radius ${radius.toFixed(3)} degrees`);
    // A little of the mirrored light spreads outside the frame.
    assert(off<(fov===1?.02:.06),name+': light is off by '+off);
    if(fov===1)assert(Math.abs(radius/.2666-1)<.02,name+': radius '+radius);
  }
  fs.rmSync(dir,{recursive:true});
}
if(process.argv.includes('--gpu'))face().catch(e=>{console.error(e);process.exitCode=1;});
console.log(`Clear sky: air depth, ${seen} directions against random paths (mean difference ${(100*total/seen).toFixed(1)}%) and sun colours passed.`);
