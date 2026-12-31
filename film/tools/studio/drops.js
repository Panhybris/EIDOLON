'use strict';
// Single drops of liquid: flight, drag, trembling, break-up and impact.
// Drag on a ball: Schiller and Naumann, 1933. Trembling and break-up: the
// Taylor analogy, O'Rourke and Amsden, 1987, with their published constants.
// A flattened drop drags more: Liu, Mather and Reitz, 1993.
// Impact: Mundo, Sommerfeld and Tropea, 1995. Written from the papers.
const AIR={density:1.204,viscosity:1.825e-5};
const WATER={density:998.2,viscosity:1.002e-3,tension:.0728};
// Shares of the forces in the Taylor analogy.
const CF=1/3,CB=.5,CK=8,CD=5;
const drag=re=>re<1e-9?0:re<1000?24/re*(1+.15*Math.pow(re,.687)):.44;
const numbers=(speed,size,q=WATER)=>({
  reynolds:q.density*speed*size/q.viscosity,weber:q.density*speed*speed*size/q.tension,
  ohnesorge:q.viscosity/Math.sqrt(q.density*q.tension*size),capillary:q.viscosity*speed/q.tension});
// d: diameter. y, vy: stretch of the drop and its rate. Break-up at y = 1.
const drop=(at,speed,d)=>({at:[...at],speed:[...speed],d,y:0,vy:0});
function fly(q,dt,{wind=[0,0,0],gravity=[0,-9.81,0],air=AIR,liquid=WATER}={}){
  const rel=q.speed.map((v,i)=>v-wind[i]),s=Math.hypot(...rel),r=q.d/2;
  // Drag is solved exactly for this step, so a mist of tiny drops stays stable.
  const rate=.75*air.density/liquid.density*drag(air.density*s*q.d/air.viscosity)*(1+2.632*Math.max(0,Math.min(1,q.y)))*s/q.d||18*air.viscosity/(liquid.density*q.d*q.d);
  const lift=1-air.density/liquid.density,f=Math.exp(-rate*dt),g=-Math.expm1(-rate*dt)/rate;
  for(let i=0;i<3;i++){
    const end=wind[i]+gravity[i]*lift/rate,v=q.speed[i];
    q.speed[i]=end+(v-end)*f;q.at[i]+=end*dt+(v-end)*g;
  }
  // A driven, damped spring. The solution is exact while the wind is steady.
  const we=air.density*s*s*r/liquid.tension,rest=CF/(CK*CB)*we;
  const fade=CD*liquid.viscosity/(2*liquid.density*r*r),w2=CK*liquid.tension/(liquid.density*r**3)-fade*fade;
  if(w2>0){
    const w=Math.sqrt(w2),a=q.y-rest,b=(q.vy+fade*a)/w,e=Math.exp(-fade*dt),c=Math.cos(w*dt),n=Math.sin(w*dt);
    q.y=rest+e*(a*c+b*n);q.vy=e*((b*w-fade*a)*c-(a*w+fade*b)*n);
  }else{q.y=rest;q.vy=0;}
  return q;
}
// Children keep the volume. Their size follows from the energy of the parent.
function burst(q,rand,liquid=WATER){
  const r=q.d/2,K=10/3;
  const mean=r/(1+CK*K/20+liquid.density*r**3/liquid.tension*q.vy*q.vy*(6*K-5)/120);
  const n=Math.max(2,Math.round((r/mean)**3)),d=q.d/Math.cbrt(n),out=[];
  const away=.5*r*Math.abs(q.vy),s=Math.hypot(...q.speed)||1,t=q.speed.map(v=>v/s);
  const u=Math.abs(t[1])<.9?[t[2],0,-t[0]]:[0,-t[2],t[1]],l=Math.hypot(...u),a=u.map(v=>v/l);
  const b=[t[1]*a[2]-t[2]*a[1],t[2]*a[0]-t[0]*a[2],t[0]*a[1]-t[1]*a[0]],turn=rand()*2*Math.PI;
  // Even spacing round a ring leaves the total momentum unchanged.
  for(let i=0;i<n;i++){const p=turn+2*Math.PI*i/n;out.push(drop(q.at,q.speed.map((v,k)=>v+away*(Math.cos(p)*a[k]+Math.sin(p)*b[k])),d));}
  return out;
}
// What a drop does on a solid wall: stick, or splash above K = 57.7.
function impact(speed,d,liquid=WATER){
  const {reynolds,ohnesorge}=numbers(speed,d,liquid),k=ohnesorge*Math.pow(reynolds,1.25);
  return {k,splash:k>57.7};
}
module.exports={AIR,WATER,drag,numbers,drop,fly,burst,impact};
