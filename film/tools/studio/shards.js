'use strict';
// Irregular broken pieces. A block is cut in two by a flat crack, then one of
// the pieces is cut again, and so on. Real stone breaks this way: 556 rock
// fragments had 6.63 faces and 8.93 corners on average, and repeated flat cuts
// tend to 6 and 8 (Domokos, Jerolmack, Kun, Torok, "Plato's cube and the
// natural geometry of fragmentation", PNAS 117, 2020). Voronoi cells, the usual
// choice in games, have 15.5 faces and 27 corners.
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
// A convex solid is a list of flat faces, corners counter-clockwise from outside.
function box(size){
  const h=size.map(v=>v/2),faces=[];
  for(let q=0;q<3;q++)for(const s of [1,-1]){
    const a=(q+1)%3,b=(q+2)%3,p=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([u,v])=>{const c=[0,0,0];c[q]=s*h[q];c[a]=u*h[a];c[b]=v*h[b];return c;});
    faces.push(s>0?p:p.reverse());
  }
  return measure(faces);
}
function measure(faces){
  let volume=0;const at=[0,0,0],o=faces[0][0];
  for(const f of faces)for(let i=2;i<f.length;i++){
    const a=sub(f[0],o),b=sub(f[i-1],o),c=sub(f[i],o),v=dot(a,cross(b,c))/6;volume+=v;for(let k=0;k<3;k++)at[k]+=v*(a[k]+b[k]+c[k])/4;
  }
  return {faces,volume,at:at.map((v,k)=>v/volume+o[k])};
}
const corners=s=>{const m=new Map();for(const f of s.faces)for(const p of f)m.set(p.map(v=>Math.round(v*1e7)).join(),p);return [...m.values()];};
// Split by the plane through `p` across `n`. Returns both halves and the area.
function cut(solid,p,n){
  const size=Math.cbrt(solid.volume),eps=1e-7*size,sides=[[],[]],rim=[];
  for(const f of solid.faces){
    const d=f.map(c=>dot(sub(c,p),n)),out=[[],[]];
    f.forEach((c,i)=>{
      const j=(i+1)%f.length,a=d[i],b=d[j];
      if(a>=-eps)out[0].push(c);if(a<=eps)out[1].push(c);
      if(Math.abs(a)<=eps)rim.push(c);
      if(a>eps&&b<-eps||a<-eps&&b>eps){const q=mix(c,f[j],a/(a-b));out[0].push(q);out[1].push(q);rim.push(q);}
    });
    for(const k of [0,1])if(out[k].length>2&&d.some(v=>k?v<-eps:v>eps))sides[k].push(out[k]);
  }
  if(!sides[0].length||!sides[1].length)return null;
  const mid=[0,1,2].map(k=>rim.reduce((s,c)=>s+c[k],0)/rim.length),u=unit(cross(n,Math.abs(n[0])<.6?[1,0,0]:[0,1,0])),w=cross(n,u);
  const ring=rim.map(c=>[Math.atan2(dot(sub(c,mid),w),dot(sub(c,mid),u)),c]).sort((a,b)=>a[0]-b[0]).map(r=>r[1]).filter((c,i,l)=>Math.hypot(...sub(c,l[(i+1)%l.length]))>eps);
  if(ring.length<3)return null;
  let area=0;for(let i=2;i<ring.length;i++)area+=dot(cross(sub(ring[i-1],ring[0]),sub(ring[i],ring[0])),n)/2;
  sides[0].push(ring.slice().reverse());sides[1].push(ring);
  return {parts:sides.map(measure),area};
}
// Crack a block until the energy is spent. `hit` is where the blow landed:
// pieces near it are cut more often, so they end up smaller. `snap` is the
// section where bending is strongest. The first crack runs there.
// The smallest piece followed on its own, 2 cm across. Finer dirt is left out.
const LEAST=8e-6;
function shatter(solid,{area,snap,hit=[0,0,0],rand,most=24,least=LEAST}){
  let spent=0;const parts=[solid],reach=Math.cbrt(solid.volume);
  const ball=()=>{for(;;){const v=[0,1,2].map(()=>2*rand()-1),l=Math.hypot(...v);if(l<1&&l>.05)return v.map(x=>x/l);}};
  for(let k=0;k<400&&parts.length<most&&(spent<area||parts.length<2);k++){
    const pull=parts.map(p=>p.volume>2*least?p.volume**(2/3)*(.25+Math.exp(-Math.hypot(...sub(p.at,hit))/reach)):0),sum=pull.reduce((a,b)=>a+b,0);if(!(sum>0))break;
    let r=rand()*sum,i=0;while((r-=pull[i])>0&&i<parts.length-1)i++;
    // Cracks run across the long way of a piece, where bending is largest.
    const c=corners(parts[i]);let long=ball();
    for(const a of c)for(const b of c){const d=sub(a,b);if(dot(d,d)>dot(long,long)*(long.far?1:0)){long=d;long.far=true;}}
    const n=unit(mix(unit(long),ball(),.42)),inside=mix(parts[i].at,c[Math.floor(rand()*c.length)],.35*rand()),done=k||!snap?cut(parts[i],inside,n):cut(solid,snap.at,unit(mix(snap.across,ball(),.22)));
    if(!done||done.parts.some(p=>p.volume<least))continue;
    parts.splice(i,1,...done.parts);spent+=done.area;
  }
  return {parts,area:spent};
}
// Broken faces are rough. Every point of the block is moved by one smooth
// field that fades to nothing at the old outer faces, so neighbours still fit
// together exactly and no material is lost.
function roughness(size,seed){
  const waves=[];const {random}=require('./space'),rand=random(seed),small=Math.min(...size);
  for(const [length,amount] of [[.55,.030],[.23,.010],[.10,.0035]])for(let i=0;i<5;i++){
    const d=unit([0,1,2].map(()=>rand()-.5)),k=2*Math.PI/(length*small)*(.75+.5*rand());
    waves.push([...d.map(v=>v*k),2*Math.PI*rand(),...unit([0,1,2].map(()=>rand()-.5)).map(v=>v*amount*small*.75)]);
  }
  return p=>{
    const o=[0,0,0];for(const w of waves){const s=Math.sin(w[0]*p[0]+w[1]*p[1]+w[2]*p[2]+w[3]);o[0]+=s*w[4];o[1]+=s*w[5];o[2]+=s*w[6];}
    return p.map((v,k)=>{const e=2*v/size[k];return v+o[k]*Math.max(0,1-e*e);});
  };
}
// The look of a block: a little smaller than its cell, with rounded edges and
// rough breaks. Used on every point, so all pieces share one shape.
function fit(size,gap,round,seed){
  const rough=roughness(size,seed),h=size.map(v=>(v-gap)/2);
  return p=>{
    const c=rough(p).map((v,k)=>v*2*h[k]/size[k]),d=c.map((v,k)=>Math.sign(v)*Math.max(0,Math.abs(v)-h[k]+round)),l=Math.hypot(...d);
    if(l<1e-12)return c;const m=Math.max(...d.map(Math.abs))/l;return c.map((v,k)=>v-d[k]+d[k]*m);
  };
}
// Triangles of a piece in the frame of the whole block.
function skin(part,warp,fine=.007){
  const points=[],normals=[];let edge=0;
  for(const f of part.faces)f.forEach((c,i)=>{edge=Math.max(edge,Math.hypot(...sub(c,f[(i+1)%f.length])));});
  const n=Math.max(1,Math.min(14,Math.ceil(edge/fine)));
  for(const f of part.faces){
    const mid=[0,1,2].map(k=>f.reduce((s,c)=>s+c[k],0)/f.length),sum=new Map(),tris=[],flat=unit(cross(sub(f[1],f[0]),sub(f[2],f[0])));
    const key=p=>p.map(v=>Math.round(v*1e8)).join();
    f.forEach((a,i)=>{
      const b=f[(i+1)%f.length],at=(u,v)=>mid.map((m,k)=>m+(a[k]-m)*u/n+(b[k]-m)*v/n);
      for(let u=0;u<n;u++)for(let v=0;v<n-u;v++){tris.push([at(u,v),at(u+1,v),at(u,v+1)]);if(u+v+1<n)tris.push([at(u+1,v),at(u+1,v+1),at(u,v+1)]);}
    });
    const moved=tris.map(t=>t.map(p=>{const k=key(p);if(!sum.has(k))sum.set(k,{p:warp(p),n:[0,0,0]});return sum.get(k);}));
    for(const [a,b,c] of moved){const q=cross(sub(b.p,a.p),sub(c.p,a.p));for(const e of [a,b,c])for(let k=0;k<3;k++)e.n[k]+=q[k];}
    for(const t of moved)for(const e of t){points.push(...e.p);normals.push(...(Math.hypot(...e.n)>1e-14?unit(e.n):flat));}
  }
  return {points,normals};
}
// The part of a layer on the outside of a block that goes with one piece: the
// layer is cut by the same cracks. `at` is the middle of the layer.
function within(size,at,part,block){
  let s=box(size);s=measure(s.faces.map(f=>f.map(p=>p.map((v,k)=>v+at[k]))));
  for(const f of part.faces){
    const n=unit(cross(sub(f[1],f[0]),sub(f[2],f[0]))),k=n.findIndex(v=>Math.abs(v)>1-1e-6);
    if(k>=0&&Math.abs(Math.abs(f[0][k])-block[k]/2)<1e-6)continue;
    const d=corners(s).map(c=>dot(sub(c,f[0]),n));
    if(Math.max(...d)<=1e-9)continue;if(Math.min(...d)>=-1e-9)return null;
    const c=cut(s,f[0],n);if(!c)return null;s=c.parts[1];
  }
  return s.volume>1e-8?s:null;
}
// Flat triangles of a solid.
function plain(s){
  const points=[],normals=[];
  for(const f of s.faces){const n=unit(cross(sub(f[1],f[0]),sub(f[2],f[0])));for(let i=2;i<f.length;i++){points.push(...f[0],...f[i-1],...f[i]);normals.push(...n,...n,...n);}}
  return [points,normals];
}
module.exports={LEAST,within,plain,box,cut,shatter,skin,fit,roughness,corners,measure};
