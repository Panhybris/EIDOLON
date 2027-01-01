'use strict';
// Hair, fur and grass. Strands are grown here as lists of points with a
// radius; film/shaders/hair.glsl gives them their light.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function random(seed) {
  let a=(seed*2654435761)>>>0;
  return ()=>{
    a=(a+0x6d2b79f5)>>>0;
    let t=Math.imul(a^(a>>>15),1|a);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
// Light lost inside a fibre. Brown-black pigment (eumelanin) and red-yellow
// pigment (pheomelanin), per radius, after d'Eon et al., 2011.
function pigment(melanin,red) {
  // 0 is white, 0.15 blond, 0.4 brown, 1 black.
  const dark=8*melanin**2.2*(1-.85*red),warm=3.2*melanin**1.1*red+.18*melanin*(1-red);
  return [.419*dark+.187*warm,.697*dark+.4*warm,1.37*dark+1.05*warm];
}
// The pigment that makes a mass of hair look like a given colour (Chiang et al., 2016).
function colored(rgb,around=.3) {
  const b=around,d=5.969-.215*b+2.532*b**2-10.73*b**3+5.574*b**4+.245*b**5;
  return rgb.map(c=>(Math.log(clamp(c,.001,.995))/d)**2);
}
function triangles(mesh) {
  const p=mesh.attributes.position,ix=mesh.index?mesh.index.array:Uint32Array.from({length:p.count},(_,i)=>i);
  const sums=new Float64Array(ix.length/3);
  let total=0;
  for(let t=0;t<sums.length;t++) {
    const [a,b,c]=[0,1,2].map(k=>[p.getX(ix[3*t+k]),p.getY(ix[3*t+k]),p.getZ(ix[3*t+k])]);
    const e=b.map((x,i)=>x-a[i]),f=c.map((x,i)=>x-a[i]);
    total+=.5*Math.hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]);
    sums[t]=total;
  }
  if(!(total>0))throw Error('This object has no surface to grow on');
  return {p,ix,sums,total};
}
function find(sums,x) {
  let lo=0,hi=sums.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(sums[m]>x)hi=m;else lo=m+1;}
  return lo;
}
// Even fur over a whole object. Lean is how far the tips hang, mess how much
// each strand goes its own way, width the thickness at the root in millimetres.
function fur(mesh,{count,length,width,lean,mess,seed,per=9}) {
  const {p,ix,sums,total}=triangles(mesh),n=mesh.attributes.normal,rnd=random(seed);
  const points=new Float32Array(count*per*4);
  for(let s=0;s<count;s++) {
    const t=find(sums,(s+rnd())/count*total),u=Math.sqrt(rnd()),v=rnd(),w=[1-u,u*(1-v),u*v];
    const at=[0,0,0],up=[0,0,0];
    for(let k=0;k<3;k++){
      const i=ix[3*t+k];
      at[0]+=w[k]*p.getX(i);at[1]+=w[k]*p.getY(i);at[2]+=w[k]*p.getZ(i);
      if(n){up[0]+=w[k]*n.getX(i);up[1]+=w[k]*n.getY(i);up[2]+=w[k]*n.getZ(i);}
    }
    const size=Math.hypot(...up)||1;
    const dir=up.map(x=>x/size+mess*(rnd()+rnd()-1));
    const unit=Math.hypot(...dir)||1,long=length*(.72+.28*rnd())*(1-.5*mess*rnd());
    const drift=[mess*(rnd()-.5),-lean,mess*(rnd()-.5)];
    for(let j=0;j<per;j++){
      const x=j/(per-1),o=4*(s*per+j);
      for(let k=0;k<3;k++)points[o+k]=at[k]+long*(x*dir[k]/unit+x*x*drift[k]*.8);
      points[o+3]=.0005*width*Math.sqrt(1-.96*x**2.5);
    }
  }
  return {count,per,points};
}
module.exports={random,pigment,colored,triangles,find,fur};
