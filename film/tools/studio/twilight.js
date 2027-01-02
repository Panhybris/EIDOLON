'use strict';
// The sky when the sun is near or under the horizon. The air is that of air.js:
// the same gas, ozone, haze and sunlight. What changes is the geometry. The
// shadow of the Earth stands in the air, and light that is scattered more than
// once comes from places where the sun stands higher or lower than here. So
// every order of scattering is kept for a whole row of sun heights, and a ray
// that runs towards the sun reads the row for the place it has reached.
const air=require('./air');
const {R,TOP,AIR,HAZE,CLEAN}=air.EARTH,PI=Math.PI,RAD=PI/180,N=34;
// How thick clean air is at each height, as a part of that on the ground, every
// 5 km from 0 to 90: US Standard Atmosphere, 1976. By day a plain e-fold of 8 km
// is enough. In twilight the light comes from 20 to 60 km up, where the true air
// is only half as thick as that, and the sky would be twice as bright.
const THIN=[1,.6012,.3376,.1590,.07258,.03272,.01503,.006918,.003262,.001605,.000838,.000464,.000253,.000133,.0000676,.0000326,.0000151,.0000067,.0000028].map(Math.log);
const raw=h=>{const x=Math.min(THIN.length-1.001,h/5),i=x|0;return Math.exp(THIN[i]+(x-i)*(THIN[i+1]-THIN[i]));};
let whole=0;for(let h=.05;h<TOP;h+=.1)whole+=.1*raw(h);
const airAt=h=>raw(h)*AIR/whole;
const ROUGH=!process.env.EIDOLON_SLOW_SKY;
// Scattered light is followed at 12 colours, 30 nm apart. The eye's ray has all 34.
const K=ROUGH?9:12,STEP=ROUGH?4:3;
// Sun heights in degrees. They lie close where the light falls fastest.
const DUSK=ROUGH?[-20,-16.5,-13.5,-11,-8.7,-6.6,-4.6,-2.7,-1,.6,3.5,8]:[-21,-18,-15.5,-13.5,-11.5,-9.7,-8,-6.5,-5,-3.6,-2.3,-1,.4,2,4.5,8];
const HN=ROUGH?16:24,high=i=>TOP*(i/(HN-1))**2;
const ORDERS=ROUGH?3:7;
const gx=[.0694318442,.3300094782,.6699905218,.9305681558],gw=[.1739274226,.3260725774,.3260725774,.1739274226];
const levels=[];for(const [a,b] of ROUGH?[[-1,-.16],[-.16,.16],[.16,1]]:[[-1,-.25],[-.25,0],[0,.25],[.25,1]])gx.forEach((x,i)=>levels.push([a+(b-a)*x,(b-a)*gw[i]]));
const Q=levels.length,M=ROUGH?3:4,AZ=ROUGH?5:8,STEPS=ROUGH?12:16,ways=Array.from({length:AZ},(_,a)=>Array.from({length:M},(_,m)=>Math.cos(m*(a+.5)*PI/AZ)));
function reach(r,mu){
  const b=r*mu,ground=b*b-r*r+R*R;
  if(mu<0&&ground>=0)return [-b-Math.sqrt(ground),true];
  return [-b+Math.sqrt(Math.max(0,b*b-r*r+(R+TOP)**2)),false];
}
// Columns of air from every height towards every sun above the local horizon.
// They depend on nothing but the Earth, so they are worked out once.
// The steps are short at the start, where the air is thickest.
function column(r,mu){
  const [far]=reach(r,mu),out=[0,0,0],n=64;
  for(let i=0;i<n;i++){
    const u=(i+.5)/n,t=far*u*u,dt=2*far*u/n,h=Math.max(0,Math.sqrt(r*r+t*t+2*r*mu*t)-R);
    out[0]+=airAt(h)*dt;out[1]+=Math.exp(-h/HAZE)*dt;out[2]+=air.ozoneAt(h)*dt;
  }
  return out;
}
const TH=56,TM=72;let columns=null;
const lowest=r=>-Math.sqrt(Math.max(0,1-(R/r)**2));
function table(){
  if(columns)return columns;
  columns=new Float64Array(TH*TM*3);
  for(let i=0;i<TH;i++){
    const r=R+TOP*(i/(TH-1))**2,low=lowest(r);
    for(let j=0;j<TM;j++){
      const c=column(r,low+(1-low)*(j/(TM-1))**2+1e-9);
      for(let q=0;q<3;q++)columns[(i*TM+j)*3+q]=Math.log(Math.max(1e-12,c[q]));
    }
  }
  return columns;
}
function solve(haze,ground,suns=DUSK){
  const A=suns.length,UP=suns.map(h=>Math.sin(h*RAD)),FLAT=suns.map(h=>Math.cos(h*RAD));
  const T=table(),{air:ga,dust:gd,ozone:go}=air.matter(haze),pick=a=>Float64Array.from({length:K},(_,k)=>a[k*STEP]);
  const ca=pick(ga),cd=pick(gd),co=pick(go),c=[0,0,0];
  // Sunlight left at a height where the sun stands at mu, or false in the shadow.
  function sunTo(r,mu,a,d,o,out,n){
    const low=lowest(r);if(mu<=low)return false;
    const x=Math.min(TH-1.001,Math.sqrt(Math.max(0,r-R)/TOP)*(TH-1)),y=Math.min(TM-1.001,Math.sqrt((mu-low)/(1-low))*(TM-1)),i=x|0,j=y|0,f=x-i,g=y-j,e=(i*TM+j)*3,w=TM*3;
    for(let q=0;q<3;q++)c[q]=Math.exp((1-f)*((1-g)*T[e+q]+g*T[e+3+q])+f*((1-g)*T[e+w+q]+g*T[e+w+3+q]));
    for(let k=0;k<n;k++)out[k]=Math.exp(-a[k]*c[0]-d[k]*c[1]-o[k]*c[2]);
    return true;
  }
  const at=(a,m,z,q,i)=>((((a*M+m)*2+z)*Q+q)*HN+i)*K,size=A*M*2*Q*HN*K;
  const spot=up=>{let a=0;while(a<A-2&&UP[a+1]<up)a++;return [a,Math.max(0,Math.min(1,(up-UP[a])/(UP[a+1]-UP[a])))];};
  const lit=new Float64Array(N),hold=new Float64Array(N);
  // One ray. turn is the cosine between it and the sun, up the sun's height at
  // its start. source holds light already scattered towards each way.
  // Near the ground light changes by factors along a ray, so its logarithm is read.
  function look(r,mu,turn,up,first,source,floor,n,out,bands,A_,D_,O_,spread){
    const [far,hit]=reach(r,mu),pa=air.airPhase(turn),pd=air.dustPhase(turn),deep=hold;deep.fill(0);out.fill(0);
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,t=far*u*u,dt=2*far*u/n,q=Math.sqrt(r*r+t*t+2*r*mu*t),h=Math.max(0,q-R),here=(r*up+t*turn)/q;
      const da=airAt(h),dd=Math.exp(-h/HAZE),dz=air.ozoneAt(h);
      const sun=first&&sunTo(q,here,A_,D_,O_,lit,bands);
      let read=null;
      if(source){
        const m=(r*mu+t)/q,side=Math.sqrt(Math.max(0,1-m*m))*Math.sqrt(Math.max(0,1-here*here)),cos=side>1e-7?Math.max(-1,Math.min(1,(turn-m*here)/side)):0;
        const [a,fa]=spot(here),x=Math.min(HN-1.001,Math.sqrt(h/TOP)*(HN-1)),j=x|0,fh=x-j;
        let lo=0;while(lo<Q-2&&levels[lo+1][0]<m)lo++;
        const fm=Math.max(0,Math.min(1,(m-levels[lo][0])/(levels[lo+1][0]-levels[lo][0])));
        // cos m x from cos x, as Chebyshev found.
        const w=[1,cos,2*cos*cos-1,4*cos*cos*cos-3*cos].slice(0,M);
        read=(z,k)=>{
          let low=0,top=0;
          for(let m_=0;m_<M;m_++){
            const e=at(a,m_,z,lo,j)+k,f=at(a+1,m_,z,lo,j)+k,l=HN*K;
            low+=w[m_]*((1-fm)*((1-fh)*source[e]+fh*source[e+K])+fm*((1-fh)*source[e+l]+fh*source[e+l+K]));
            top+=w[m_]*((1-fm)*((1-fh)*source[f]+fh*source[f+K])+fm*((1-fh)*source[f+l]+fh*source[f+l+K]));
          }
          return low>0&&top>0?Math.exp((1-fa)*Math.log(low)+fa*Math.log(top)):Math.max(0,(1-fa)*low+fa*top);
        };
      }
      let old=[0,0],next=[0,0],was=-1;
      for(let k=0;k<bands;k++){
        const sa=A_[k]*da,sd=D_[k]*dd*CLEAN,e=sa+D_[k]*dd+O_[k]*dz,step=e*dt;let s=0;
        if(sun)s+=lit[k]*(sa*pa+sd*pd);
        if(read){
          if(!spread)s+=sa*read(0,k)+sd*read(1,k);
          else{
            const b=Math.min(K-2,k/STEP|0),f=k/STEP-b;
            if(b!==was){old=[read(0,b),read(1,b)];next=[read(0,b+1),read(1,b+1)];was=b;}
            s+=sa*((1-f)*old[0]+f*next[0])+sd*((1-f)*old[1]+f*next[1]);
          }
        }
        out[k]+=Math.exp(-deep[k])*s*(step>1e-6?(1-Math.exp(-step))/e:dt);deep[k]+=step;
      }
    }
    if(hit&&floor){
      const q=Math.sqrt(r*r+far*far+2*r*mu*far),[a,f]=spot((r*up+far*turn)/q);
      for(let k=0;k<bands;k++){
        const b=spread?Math.min(K-2,k/STEP|0):k,g=spread?k/STEP-b:0,x=j=>(1-f)*floor[a*K+j]+f*floor[(a+1)*K+j];
        out[k]+=Math.exp(-deep[k])*(g?(1-g)*x(b)+g*x(b+1):x(b));
      }
    }
  }
  const send=[air.airPhase,air.dustPhase].map(phase=>levels.map(([to])=>{
    const rows=levels.map(([from,w])=>{const sum=new Array(M).fill(0);for(let a=0;a<48;a++){const t=(a+.5)*PI/48,p=phase(to*from+Math.sqrt((1-to*to)*(1-from*from))*Math.cos(t));for(let m=0;m<M;m++)sum[m]+=2*PI*w*p*Math.cos(m*t)/48;}return sum;});
    const all=rows.reduce((a,b)=>a+b[0],0);return rows.map(x=>x.map(v=>v/all));
  }));
  const glow=new Float64Array(size),floor=new Float64Array(A*K),L=new Float64Array(N);
  let source=null,below=new Float64Array(A*K);
  for(let a=0;a<A;a++)if(UP[a]>0&&sunTo(R+1e-4,UP[a],ca,cd,co,lit,K))for(let k=0;k<K;k++)floor[a*K+k]=below[a*K+k]=ground*lit[k]*UP[a]/PI;
  for(let order=1;order<=ORDERS;order++){
    const rays=new Float64Array(A*M*Q*HN*K),next=new Float64Array(size),down=new Float64Array(A*K);
    for(let a=0;a<A;a++)for(let q=0;q<Q;q++){
      const [mu,w]=levels[q],side=Math.sqrt(1-mu*mu);
      for(let i=0;i<HN;i++)for(let z=0;z<AZ;z++){
        look(R+high(i),mu,mu*UP[a]+side*FLAT[a]*ways[z][1],UP[a],order===1,source,below,STEPS,L,K,ca,cd,co,false);
        for(let m=0;m<M;m++){const to=(((a*M+m)*Q+q)*HN+i)*K,c=(m?2:1)*ways[z][m]/AZ;for(let k=0;k<K;k++)rays[to+k]+=L[k]*c;}
        if(!i&&mu>0)for(let k=0;k<K;k++)down[a*K+k]+=2*PI*mu*w*L[k]/AZ;
      }
    }
    let most=0;
    for(let a=0;a<A;a++)for(let m=0;m<M;m++)for(let z=0;z<2;z++)for(let q=0;q<Q;q++){
      const to=at(a,m,z,q,0);
      for(let p=0;p<Q;p++){const s=send[z][q][p][m],from=(((a*M+m)*Q+p)*HN)*K;for(let i=0;i<HN*K;i++)next[to+i]+=s*rays[from+i];}
      for(let i=0;i<HN*K;i++){glow[to+i]+=next[to+i];if(!m&&next[to+i]>0)most=Math.max(most,next[to+i]/glow[to+i]);}
    }
    // Each further turn adds nearly the same part of the one before. Add the rest as a series.
    if(order===ORDERS)for(let i=0;i<size;i++)if(next[i]>0&&source[i]>next[i]){const q=Math.min(.8,next[i]/source[i]);glow[i]+=next[i]*q/(1-q);}
    source=next;below=down.map(x=>ground*x/PI);for(let i=0;i<A*K;i++)floor[i]+=below[i];
    if(most<.02)break;
  }
  return {
    // Radiance at 34 colours along one way, and sunlight that gets through.
    view:(up,mu,turn,out)=>{look(R+.002,mu,turn,up,true,glow,floor,ROUGH?32:48,out,N,ga,gd,go,true);return out;},
    sun:up=>sunTo(R+.002,up,ga,gd,go,lit,N)?Array.from(lit):new Array(N).fill(0),
    floor:up=>{const [a,f]=spot(up);return Array.from({length:K},(_,k)=>(1-f)*floor[a*K+k]+f*floor[(a+1)*K+k]);}
  };
}
const made=new Map();
// High up the sky changes slowly, and a few sun heights around the right one do.
const sky=(haze,height)=>{
  const suns=height<4?DUSK:[-3,-1,1,3].map(d=>Math.min(height,86.9)+d),key=haze.toFixed(4)+(height<4?'':height.toFixed(3));
  if(!made.has(key)){if(made.size>12)made.clear();made.set(key,solve(haze,.08,suns));}
  return made.get(key);
};
// Radiance in the camera's red, green and blue over a grid of ways: from the
// horizon to overhead, and from the sun's side around to the other.
const EN=ROUGH?44:64,AN=ROUGH?32:44,rise=i=>(PI/2)*(i/(EN-1))**2,turnAt=j=>PI*(j/(AN-1))**1.6;
function grid(height,haze){
  const s=sky(haze,height),up=Math.sin(height*RAD),flat=Math.cos(height*RAD),w=air.daylight(),L=new Float64Array(N),out=new Float64Array(EN*AN*3);
  for(let i=0;i<EN;i++)for(let j=0;j<AN;j++){
    const mu=Math.sin(rise(i)),turn=Math.min(1,mu*up+Math.cos(rise(i))*flat*Math.cos(turnAt(j)));
    // The glow around the sun is divided out, so that blending keeps it round.
    const c=air.rgb(s.view(up,Math.max(mu,1e-4),turn,L)),halo=1+haze*3*air.dustPhase(turn);
    for(let k=0;k<3;k++)out[(i*AN+j)*3+k]=Math.max(0,c[k]*w[k])/halo;
  }
  return {out,up,flat,haze,sun:air.rgb(s.sun(up)).map((x,k)=>Math.max(0,x*w[k]))};
}
function read(g,e,turned,k){
  const a=Math.min(EN-1.001,Math.sqrt(Math.max(0,e)/(PI/2))*(EN-1)),i=a|0,f=a-i,b=Math.min(AN-1.001,Math.pow(turned/PI,1/1.6)*(AN-1)),j=b|0,h=b-j,o=(i*AN+j)*3+k;
  const halo=1+g.haze*3*air.dustPhase(Math.min(1,Math.sin(e)*g.up+Math.cos(e)*g.flat*Math.cos(turned)));
  return halo*((1-f)*((1-h)*g.out[o]+h*g.out[o+3])+f*((1-h)*g.out[o+AN*3]+h*g.out[o+AN*3+3]));
}
// The same for many places at one height: what does not change is worked out once.
function row(g,e){
  const a=Math.min(EN-1.001,Math.sqrt(Math.max(0,e)/(PI/2))*(EN-1)),i=a|0,f=a-i,high=Math.sin(e)*g.up,flat=Math.cos(e)*g.flat,G=air.EARTH.G,part=g.haze*3*(1-G*G)/(4*PI);
  return (turned,c)=>{
    const b=Math.min(AN-1.001,Math.pow(turned/PI,1/1.6)*(AN-1)),j=b|0,h=b-j,o=(i*AN+j)*3,u=o+AN*3,d=1+G*G-2*G*Math.min(1,high+flat*Math.cos(turned)),halo=1+part/(d*Math.sqrt(d));
    for(let k=0;k<3;k++)c[k]=halo*((1-f)*((1-h)*g.out[o+k]+h*g.out[o+3+k])+f*((1-h)*g.out[u+k]+h*g.out[u+3+k]));
  };
}
// Light on level ground in the same measure as sunlight above the air (one).
function onGround(g){
  const c=[0,0,0];
  for(let i=0;i<48;i++)for(let j=0;j<48;j++){const e=(i+.5)*PI/96,d=(j+.5)*PI/48;for(let k=0;k<3;k++)c[k]+=read(g,e,d,k)*Math.sin(e)*Math.cos(e)*2*(PI/96)*(PI/48);}
  return c.map((x,k)=>x+g.sun[k]*Math.max(0,g.up));
}
module.exports={grid,read,row,onGround,solve};
