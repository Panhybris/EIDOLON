'use strict';
// A clear sky worked out from sunlight, air, ozone and haze. No pictures.
// Single scattering is exact for a round Earth. Light scattered twice or more
// is added order by order with the true scattering angles of air and haze.
// Around the compass they are kept as a short sum of cosines, which do not mix
// on the way (the azimuth expansion of Chandrasekhar, 1950).
const W=2048,H=512,PI=Math.PI,N=34;
// Every 10 nm from 380 to 710: photons in 5 nm of sunlight above the air
// (1e15 per cm2 s), scattering by an air molecule (1e-27 cm2) and absorption
// by ozone (1e-22 cm2). Table 7-4, Atmospheric Ozone 1985, NASA and WMO.
const photons=[1.13,1.14,1.69,1.84,1.95,1.67,2.02,2.36,2.39,2.39,2.51,2.39,2.40,2.49,2.39,2.55,2.49,2.53,2.50,2.58,2.67,2.62,2.63,2.66,2.69,2.62,2.63,2.55,2.57,2.61,2.62,2.52,2.58,2.51];
const airCross=[20.7,18.6,16.7,15.1,13.7,12.4,11.3,10.3,9.42,8.63,7.92,7.28,6.71,6.19,5.72,5.30,4.91,4.56,4.18,3.90,3.63,3.39,3.17,2.96,2.77,2.60,2.44,2.29,2.15,2.03,1.91,1.80,1.70,1.60];
const ozoneCross=[0,0,0,.291,.399,.683,1.25,1.71,3.57,4.06,7.11,8.28,12.2,15.8,17.8,25.5,28.8,31.7,38.8,46.7,45.5,44.2,48.9,45.4,39.0,34.3,27.4,24.2,20.2,16.7,14.2,11.2,9.2,7.7];
// Linear sRGB of the same bands, as in energy.glsl. Equal energy gives white.
const band=[[-.00034,.00005,.00136],[-.00016,-.00021,.00403],[.00197,-.00172,.01286],[.00689,-.00624,.04334],[.01166,-.01412,.11177],[.01753,-.02174,.17732],[.01813,-.02206,.19432],[.00685,-.01494,.19045],[-.00714,-.00329,.16401],[-.01755,.01125,.11257],[-.02892,.02847,.06461],[-.04242,.04927,.03366],[-.05557,.07582,.01424],[-.06667,.10808,.00041],[-.06933,.13645,-.00928],[-.05552,.14831,-.01465],[-.02765,.14673,-.01700],[.01117,.13469,-.01734],[.05726,.11415,-.01627],[.10499,.08786,-.01426],[.14813,.05834,-.01161],[.17989,.02957,-.00871],[.19382,.00586,-.00598],[.18338,-.00850,-.00382],[.15331,-.01372,-.00232],[.11400,-.01272,-.00140],[.07563,-.00892,-.00086],[.04481,-.00494,-.00056],[.02370,-.00206,-.00037],[.01115,-.00048,-.00024],[.00464,.00015,-.00014],[.00169,.00027,-.00008],[.00053,.00021,-.00004],[.00013,.00012,-.00002]];
const sunlight=photons.map((p,k)=>p/(380+10*k)),mean=sunlight.reduce((a,b)=>a+b)/N;
for(let k=0;k<N;k++)sunlight[k]/=mean;

// Lengths in km. Air thins by e every 8 km, haze every 1.2 km. Ozone sits
// around 23 km. Columns: 2.15e25 molecules of air and 300 Dobson units.
const R=6371,TOP=90,AIR=8,HAZE=1.2,O3=23,WIDE=5.5,G=.76,CLEAN=.95;
const ozoneAt=h=>Math.exp(-.5*((h-O3)/WIDE)**2)/(WIDE*Math.sqrt(2*PI));
// haze is the optical depth of the haze at 550 nm: .05 very clear, .3 milky.
function matter(haze){
  const air=airCross.map(s=>s*1e-27*2.15e25/AIR);
  const dust=airCross.map((_,k)=>haze*Math.pow((380+10*k)/550,-1.3)/HAZE);
  const ozone=ozoneCross.map(s=>s*1e-22*300*2.687e16);
  return {air,dust,ozone};
}
const airPhase=c=>3/(16*PI)*(1+c*c);
const dustPhase=c=>(1-G*G)/(4*PI*Math.pow(1+G*G-2*G*c,1.5));
// Distance to the top of the air, or to the ground if that comes first.
function reach(r,mu){
  const b=r*mu,ground=b*b-r*r+R*R;
  if(mu<0&&ground>=0)return [-b-Math.sqrt(ground),true];
  return [-b+Math.sqrt(Math.max(0,b*b-r*r+(R+TOP)**2)),false];
}
// Columns of air, haze and ozone from a height to space, along a direction.
function column(r,mu){
  const [far,hit]=reach(r,mu),out=[0,0,0];
  if(hit)return null;
  const n=48;if(far<1e-6)return [1e-12,1e-12,1e-12];
  for(let i=0;i<n;i++){
    // Short steps near the start, where the air is thickest.
    const u=(i+.5)/n,t=far*u*u,dt=2*far*u/n,h=Math.sqrt(r*r+t*t+2*r*mu*t)-R;
    out[0]+=Math.exp(-h/AIR)*dt;out[1]+=Math.exp(-h/HAZE)*dt;out[2]+=ozoneAt(h)*dt;
  }
  return out;
}
function solve(height,haze,ground){
  const {air,dust,ozone}=matter(haze),up=Math.sin(height*PI/180),flat=Math.cos(height*PI/180);
  // Sunlight left at a point, from its height and the height of the sun there.
  const HN=40,MN=64,at=i=>TOP*(i/(HN-1))**2,muAt=(r,j)=>{const low=-Math.sqrt(Math.max(0,1-(R/r)**2));return low+(1-low)*(j/(MN-1))**2;};
  const table=[];
  for(let i=0;i<HN;i++)for(let j=0;j<MN;j++)table.push(column(R+at(i),muAt(R+at(i),j)+1e-9)??[1e9,1e9,1e9]);
  const lit=new Float64Array(N);
  const sunAt=(r,mu)=>{
    const low=-Math.sqrt(Math.max(0,1-(R/r)**2));if(mu<low){lit.fill(0);return lit;}
    const x=Math.min(HN-1.001,Math.sqrt(Math.max(0,r-R)/TOP)*(HN-1)),y=Math.min(MN-1.001,Math.sqrt((mu-low)/(1-low))*(MN-1)),i=x|0,j=y|0,f=x-i,g=y-j;
    const c=[0,1,2].map(q=>Math.exp((1-f)*((1-g)*Math.log(table[i*MN+j][q])+g*Math.log(table[i*MN+j+1][q]))+f*((1-g)*Math.log(table[(i+1)*MN+j][q])+g*Math.log(table[(i+1)*MN+j+1][q]))));
    for(let k=0;k<N;k++)lit[k]=Math.exp(-air[k]*c[0]-dust[k]*c[1]-ozone[k]*c[2]);
    return lit;
  };
  // Light arriving at radius r from a direction: mu above the level, and
  // turn, the cosine of the angle to the sun. again holds light
  // already scattered towards each level, for air and haze, one set per cosine,
  // and ways the size of each cosine in this direction.
  const floor=new Float64Array(N);
  function look(r,mu,turn,first,again,ground_,n,out,ways=[1]){
    const [far,hit]=reach(r,mu),deep=new Float64Array(N),pa=airPhase(turn),pd=dustPhase(turn);out.fill(0);
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,t=far*u*u,dt=2*far*u/n,q=Math.sqrt(r*r+t*t+2*r*mu*t),h=Math.max(0,q-R);
      const da=Math.exp(-h/AIR),dd=Math.exp(-h/HAZE),dz=ozoneAt(h);
      const sun=first?sunAt(q,(r*up+t*turn)/q):null;
      const x=Math.min(HN-1.001,Math.sqrt(h/TOP)*(HN-1)),j=x|0,f=x-j;
      let lo=0,mix=0;
      if(again){const m=(r*mu+t)/q;while(lo<levels.length-2&&levels[lo+1][0]<m)lo++;mix=Math.max(0,Math.min(1,(m-levels[lo][0])/(levels[lo+1][0]-levels[lo][0])));}
      for(let k=0;k<N;k++){
        const sa=air[k]*da,sd=dust[k]*dd*CLEAN,e=sa+dust[k]*dd+ozone[k]*dz,step=e*dt;
        let s=0;
        if(first)s+=sun[k]*(sa*pa+sd*pd);
        if(again)for(let m=0;m<ways.length;m++)for(let z=0;z<2;z++){
          const a=again[m][z][lo],b=again[m][z][lo+1];
          s+=ways[m]*(z?sd:sa)*((1-f)*((1-mix)*a[j*N+k]+mix*b[j*N+k])+f*((1-mix)*a[(j+1)*N+k]+mix*b[(j+1)*N+k]));
        }
        // The step's own absorption is integrated, not sampled.
        out[k]+=Math.exp(-deep[k])*s*(step>1e-6?(1-Math.exp(-step))/e:dt);
        deep[k]+=step;
      }
    }
    if(hit&&ground_)for(let k=0;k<N;k++)out[k]+=Math.exp(-deep[k])*ground_[k];
  }
  // Orders of scattering. Gauss points in height angle, even steps around.
  const gx=[.0694318442,.3300094782,.6699905218,.9305681558],gw=[.1739274226,.3260725774,.3260725774,.1739274226];
  const levels=[];for(const [a,b] of [[-1,-.3],[-.3,-.05],[-.05,.05],[.05,.3],[.3,1]])gx.forEach((x,i)=>levels.push([a+(b-a)*x,(b-a)*gw[i]]));
  // Share of light travelling along one level that is sent on along another,
  // for each cosine around the compass. No light is lost: rows add up to one.
  const M=8,send=[airPhase,dustPhase].map(phase=>levels.map(([to])=>{
    const rows=levels.map(([from,w])=>{const sum=new Array(M).fill(0);for(let a=0;a<64;a++){const t=(a+.5)*PI/64,p=phase(to*from+Math.sqrt((1-to*to)*(1-from*from))*Math.cos(t));for(let m=0;m<M;m++)sum[m]+=2*PI*w*p*Math.cos(m*t)/64;}return sum;});
    const all=rows.reduce((a,b)=>a+b[0],0);return rows.map(x=>x.map(v=>v/all));
  }));
  const empty=()=>Array.from({length:M},()=>[0,1].map(()=>levels.map(()=>new Float64Array(N*HN)))),glow=empty();
  const L=new Float64Array(N);
  let source=null,below=new Float64Array(N);
  { const s=sunAt(R,up);for(let k=0;k<N;k++)below[k]=ground*s[k]*Math.max(0,up)/PI; }
  for(let k=0;k<N;k++)floor[k]=below[k];
  for(let order=1;order<=12;order++){
    const rays=Array.from({length:M},()=>levels.map(()=>new Float64Array(N*HN))),next=empty(),down=new Float64Array(N);
    for(let i=0;i<HN;i++)for(const [q,[mu,w]] of levels.entries()){
      if(order===1)for(let a=0;a<24;a++){
        const t=(a+.5)*PI/24;
        look(R+at(i),mu,mu*up+Math.sqrt(1-mu*mu)*flat*Math.cos(t),true,null,below,24,L);
        for(let m=0;m<M;m++){const c=(m?2:1)*Math.cos(m*t)/24;for(let k=0;k<N;k++)rays[m][q][i*N+k]+=L[k]*c;}
      }else for(let m=0;m<M;m++){
        look(R+at(i),mu,0,false,[source[m]],m?null:below,24,L);
        for(let k=0;k<N;k++)rays[m][q][i*N+k]=L[k];
      }
      if(!i&&mu>0)for(let k=0;k<N;k++)down[k]+=2*PI*mu*w*rays[0][q][k];
    }
    let most=0;
    for(let m=0;m<M;m++)for(let z=0;z<2;z++)for(let q=0;q<levels.length;q++)for(let i=0;i<N*HN;i++){
      let sum=0;for(let p=0;p<levels.length;p++)sum+=send[z][q][p][m]*rays[m][p][i];
      next[m][z][q][i]=sum;glow[m][z][q][i]+=sum;if(!m)most=Math.max(most,sum/glow[0][z][q][i]);
    }
    source=next;below=down.map(x=>ground*x/PI);
    for(let k=0;k<N;k++)floor[k]+=below[k];
    if(most<.003)break;
  }
  const view=(mu,turn,out,n=48)=>{
    const side=Math.sqrt(1-mu*mu)*flat,t=side>1e-6?Math.acos(Math.max(-1,Math.min(1,(turn-mu*up)/side))):PI/2;
    look(R+.002,mu,turn,true,glow,floor,n,out,Array.from({length:M},(_,m)=>side>1e-6||!m?Math.cos(m*t):0));return out;
  };
  const sun=Array.from(sunAt(R+.002,up));
  return {view,sun,up,flat,floor,ground,matter:{air,dust,ozone}};
}
const rgb=L=>{const c=[0,0,0];for(let k=0;k<N;k++)for(let i=0;i<3;i++)c[i]+=band[k][i]*sunlight[k]*L[k];return c;};
// A camera set to daylight: sun and sky together, sun at 60 degrees, are white.
// daylight() works it out. It is the same every time, so the answer is kept here.
let white=[1.1140047288525545,1,1.0292276350675127];
function daylight(anew){
  if(white&&!anew)return white;
  const s=solve(60,.1,.1),c=rgb(s.floor.map(x=>x*PI/.1));
  return white=c.map(x=>c[1]/x);
}
// Upper half of a panorama in green, blue, red planes, and the sun's own light
// on a surface that faces it. Sunlight above the air is one.
function day(height,heading,haze){
  const {DataUtils}=require('three'),out=new Uint16Array(W*H*3),EN=72,AN=48;
  // The long part knows nothing of the compass. It is done once for each height of the sun.
  const s=require('./kept').kept(__filename,['day',height,haze],()=>{
  const s=solve(height,haze,.08),w=daylight(),grid=new Float64Array(EN*AN*3),L=new Float64Array(N);
  // Close samples near the horizon and near the sun, where the sky changes fast.
  const rise=i=>(PI/2)*(i/(EN-1))**2,turnAt=j=>PI*(j/(AN-1))**1.6;
  for(let i=0;i<EN;i++)for(let j=0;j<AN;j++){
    const mu=Math.sin(rise(i)),turn=mu*s.up+Math.cos(rise(i))*s.flat*Math.cos(turnAt(j));
    s.view(Math.max(mu,1e-4),Math.min(1,turn),L);
    // Divide the glow around the sun out, so that blending keeps it round.
    const c=rgb(L),halo=1+haze*3*dustPhase(turn);
    for(let k=0;k<3;k++)grid[(i*AN+j)*3+k]=Math.max(0,c[k]*w[k])/halo;
  }
  return {grid,up:s.up,flat:s.flat,sun:rgb(s.sun).map((x,k)=>Math.max(0,x*w[k]))};
  }),{grid}=s;
  const az=heading*PI/180,sx=Math.sin(az)*s.flat,sz=-Math.cos(az)*s.flat;
  for(let y=0;y<H;y++){
    const e=PI/2-(y+.5)*PI/(2*H),mu=Math.sin(e),c=Math.cos(e),a=Math.min(EN-1.001,Math.sqrt(e/(PI/2))*(EN-1)),i=a|0,f=a-i;
    for(let x=0;x<W;x++){
      const p=((x+.5)/W-.5)*2*PI,dx=Math.sin(p)*c,dz=-Math.cos(p)*c;
      let d=Math.abs(p-az)%(2*PI);if(d>PI)d=2*PI-d;
      const b=Math.min(AN-1.001,Math.pow(d/PI,1/1.6)*(AN-1)),j=b|0,g=b-j;
      const halo=1+haze*3*dustPhase(Math.min(1,dx*sx+mu*s.up+dz*sz));
      const v=k=>halo*((1-f)*((1-g)*grid[(i*AN+j)*3+k]+g*grid[(i*AN+j+1)*3+k])+f*((1-g)*grid[((i+1)*AN+j)*3+k]+g*grid[((i+1)*AN+j+1)*3+k]));
      const o=y*W+x;
      out[o]=DataUtils.toHalfFloat(v(1));out[o+W*H]=DataUtils.toHalfFloat(v(2));out[o+2*W*H]=DataUtils.toHalfFloat(v(0));
    }
  }
  return {data:Buffer.from(out.buffer),sun:s.sun,toward:[sx,s.up,sz]};
}
module.exports={bands:band,day,solve,rgb,daylight,matter,airPhase,dustPhase,column,ozoneAt,EARTH:{R,TOP,AIR,HAZE,G,CLEAN}};
