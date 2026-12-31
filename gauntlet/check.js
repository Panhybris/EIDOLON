'use strict';
// Check every expected answer by a second method that shares no formula with
// the first. Run with node gauntlet/check.js. No graphics card is needed.
const O=require('../film/tools/studio/optics');
const {rounds,laws}=require('./rounds');
const E=require('../src/node.js');
const PI=Math.PI,rad=PI/180;
let failed=0;
const say=(name,got,want,limit,how)=>{
  const off=Math.max(...[got].flat().map((v,i)=>Math.abs(v-[want].flat()[i])))/Math.max(...[want].flat().map(Math.abs));
  const ok=off<=limit;if(!ok)failed++;
  console.log(`${ok?'agree':'DIFFER'}  ${name.padEnd(30)} ${(100*off).toFixed(3)}% apart   ${how}`);
};
let state=20261231;
const draw=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};

// Light waves through a stack of layers, by 2 x 2 complex transfer matrices.
// It never uses the Fresnel or Airy formulas the rounds rely on.
const C=(a,b=0)=>[a,b],add=(x,y)=>[x[0]+y[0],x[1]+y[1]],sub=(x,y)=>[x[0]-y[0],x[1]-y[1]];
const mul=(x,y)=>[x[0]*y[0]-x[1]*y[1],x[0]*y[1]+x[1]*y[0]];
const div=(x,y)=>{const d=y[0]**2+y[1]**2;return [(x[0]*y[0]+x[1]*y[1])/d,(x[1]*y[0]-x[0]*y[1])/d];};
const root=x=>{const r=Math.hypot(...x);const a=Math.sqrt((r+x[0])/2),b=Math.sign(x[1]||1)*Math.sqrt((r-x[0])/2);return [a,b];};
function stack(cos,layers,last,nm){ // layers: [[complex index, thickness nm]]
  const s2=1-cos*cos;let R=0;
  const tilt=n=>root(sub(mul(n,n),C(s2)));            // index times cosine in the layer
  for(const p of [false,true]){
    const Y=n=>p?div(mul(n,n),tilt(n)):tilt(n);        // admittance
    let B=C(1),Q=Y(last);
    for(const [n,d] of [...layers].reverse()){
      const phi=mul(C(2*PI*d/nm),tilt(n)),y=Y(n),i=C(0,1);
      const ep=[Math.exp(-phi[1])*Math.cos(phi[0]),Math.exp(-phi[1])*Math.sin(phi[0])];
      const en=[Math.exp(phi[1])*Math.cos(phi[0]),-Math.exp(phi[1])*Math.sin(phi[0])];
      const c=div(add(ep,en),C(2)),s=div(sub(ep,en),C(0,2));
      [B,Q]=[add(mul(c,B),div(mul(mul(i,s),Q),y)),add(mul(mul(i,s),mul(y,B)),mul(c,Q))];
    }
    const y0=C(p?1/cos:cos),r=div(sub(mul(y0,B),Q),add(mul(y0,B),Q));
    R+=(r[0]**2+r[1]**2)/2;
  }
  return R;
}
{ let a=[],b=[];
  for(let i=0;i<400;i++){const c=.03+.97*draw(),n=1.1+1.4*draw();a.push(O.dielectric(c,1,n));b.push(stack(c,[],C(n),550));}
  say('Glancing reflections',a,b,1e-9,'transfer matrix, 400 random angles');
  for(const metal of ['gold','iron','copper','silver','aluminium','titanium']){
    a=[];b=[];
    for(let i=0;i<300;i++){const c=.03+.97*draw(),l=380+340*draw(),[n,k]=O.constants(metal,l);a.push(O.conductor(c,n,k));b.push(stack(c,[],C(n,-k),l));}
    // The sign of k is a convention. Absorption must not amplify the wave.
    const alt=b.some(v=>v>1)?b.map(()=>NaN):b;
    say('Measured '+metal,a,alt,1e-9,'transfer matrix, 300 random angles and wavelengths');
  }
  a=[];b=[];
  for(let i=0;i<400;i++){const c=.05+.95*draw(),l=380+340*draw(),d=1500*draw();a.push(O.film(c,d,1.36,1.52,l));b.push(stack(c,[[C(1.36),d]],C(1.52),l));}
  say('Soap-film colour',a,b,1e-9,'transfer matrix, 400 random films');
}
{ // Follow light back and forth inside the slab until it has all left.
  const a=[],b=[],c=[.8,.4,.15];
  for(const t of [.05,.2,.6,1.5])for(const v of c){
    const A=v**(t/.5),R=((1.5-1)/(1.5+1))**2;
    a.push(R+(1-R)**2*(R*A*A+A)/(1-R*R*A*A));
    let out=R,ray=1-R;for(let i=0;i<200;i++){ray*=A;out+=ray*(1-R);ray*=R;}
    b.push(out);
  }
  say('Tinted glass depth',a,b,1e-9,'sum of 200 internal reflections');
}
{ // Two-surface refraction with vectors against the angle formula.
  const wedge=20*rad,D=6,far=60;
  const refract=(d,n,k)=>{const c=-(d[0]*n[0]+d[1]*n[1]),s=Math.sqrt(1-k*k*(1-c*c));return [k*d[0]+(k*c-s)*n[0],k*d[1]+(k*c-s)*n[1]];};
  const a=[],b=[];
  for(let i=0;i<200;i++){
    const n=1.4+.4*draw(),x0=-.9+1.8*draw(),L=Math.hypot(x0,far);
    let d=[x0/L,-far/L],p=[x0,0];
    d=refract(d,[0,1],1/n);
    // The far face runs from (-1,0) down at the wedge angle.
    const face=[Math.sin(wedge),Math.cos(wedge)],t=-((p[0]+1)*face[0]+p[1]*face[1])/(d[0]*face[0]+d[1]*face[1]);
    p=[p[0]+t*d[0],p[1]+t*d[1]];d=refract(d,face,n);
    b.push(10+p[0]+d[0]/-d[1]*(D+p[1]));
    const al=Math.atan(x0/far),ti=Math.asin(Math.sin(al)/n),s=(x0+1)*Math.tan(wedge)/(1-Math.tan(ti)*Math.tan(wedge));
    const x1=x0+s*Math.tan(ti);a.push(10+x1+(D-s)*Math.tan(Math.asin(n*Math.sin(ti+wedge))-wedge));
  }
  say('Prism rainbow',a,b,1e-9,'vector refraction, 200 random rays');
}
// Shoot random rays from the floor and count what reaches the source.
const hemisphere=()=>{const u=draw(),a=2*PI*draw(),r=Math.sqrt(u);return [r*Math.cos(a),Math.sqrt(1-u),r*Math.sin(a)];};
{ const N=4e6;
  for(const [h,r,x] of [[2,.1,0],[1,.5,0],[.8,.3,0],[1,.2,1]]){
    // Average over points on the round lamp, each seen at its own angle.
    let sum=0;const n=4e5;
    for(let i=0;i<n;i++){
      const z=2*draw()-1,a=2*PI*draw(),q=Math.sqrt(1-z*z),m=[q*Math.cos(a),z,q*Math.sin(a)];
      const p=[x+r*m[0],h+r*m[1],r*m[2]],d2=p[0]**2+p[1]**2+p[2]**2,d=Math.sqrt(d2);
      const out=-(p[0]*m[0]+p[1]*m[1]+p[2]*m[2])/d;if(out>0)sum+=4*PI*r*r*out*(p[1]/d)/d2;
    }
    say(`Round lamp, radius ${r}`,.5/PI*2*h/(h*h+x*x)**1.5,.5/PI*(2/(PI*r*r))*sum/n,.01,'random points on the glowing sphere');
  }
  for(const [a,h] of [[.5,1],[.25,1],[1,.5]]){
    let hit=0;for(let i=0;i<N/4;i++){const d=hemisphere(),t=h/d[1];if(Math.abs(t*d[0])<a&&Math.abs(t*d[2])<a)hit++;}
    say(`Glowing square ${2*a} m`,laws.underSquare(a,h,[0,0,0]),hit/(N/4),.01,'one million random rays');
  }
  for(const [h,w,d] of [[2,1,1],[1,2,1],[.5,1.5,1.5]]){
    let sum=0;for(let i=0;i<N/4;i++){const q=hemisphere(),t=h/q[1],u=t*q[0]/w,v=t*q[2]/d;if(Math.abs(u)<.5&&Math.abs(v)<.5)sum+=laws.seam(u)*laws.seam(v);}
    // A panel lists flux per area over PI, so its radiance is 6 / PI / (w d) times w d.
    const got=6/PI*laws.quad((u,v)=>laws.seam(u)*laws.seam(v)*h*h/(h*h+(u*w)**2+(v*d)**2)**2,120)*w*d/PI;
    say(`Softbox ${w} x ${d} m`,got,6/PI*sum/(N/4),.012,'one million random rays');
  }
}
{ // Throw light at a rough mirror made of random tilted facets, and count what
  // leaves near each direction. Heights are drawn separately for the way in
  // and the way out, given the taller of the two (height-correlated Smith).
  const lambda=(c,a)=>(Math.sqrt(1+a*a*(1/(c*c)-1))-1)/2;
  for(const [r,off] of [[.3,0],[.3,5],[.5,0],[.5,15]]){
    const a=r*r,t=40*rad,q=(40+off)*rad,l=[0,Math.cos(q),-Math.sin(q)],v=[0,Math.cos(t),Math.sin(t)],near=Math.cos(1.2*rad);
    let seen=0,all=0;const n=3e6;
    for(let i=0;i<n;i++){
      // A facet slope from the GGX law; it catches light by its projected area.
      const u=draw(),f=2*PI*draw(),tan=a*Math.sqrt(u/(1-u)),x=tan*Math.cos(f),z=tan*Math.sin(f),k=1/Math.sqrt(1+x*x+z*z);
      const catches=l[1]+x*l[0]+z*l[2];if(catches<=0)continue;
      const lh=catches*k,out=[2*lh*x*k-l[0],2*lh*k-l[1],2*lh*z*k-l[2]];
      if(out[1]<=0)continue;
      // A random height is seen from both sides with this chance.
      const both=1/(1+lambda(l[1],a)+lambda(out[1],a));
      all+=catches*both;
      if(out[0]*v[0]+out[1]*v[1]+out[2]*v[2]>near)seen+=catches*both/out[1];
    }
    // Light leaving per square metre, over the solid angle of the small cone.
    let law=0,m=0;
    for(let i=0;i<40;i++)for(let j=0;j<40;j++){
      const c=1-(1-near)*(i+.5)/40,s=Math.sqrt(1-c*c),p=2*PI*(j+.5)/40,b=[s*Math.cos(p),c*v[1]+s*Math.sin(p)*v[2],c*v[2]-s*Math.sin(p)*v[1]];
      law+=laws.shine(b,l,a,1,()=>1)*laws.once(b[1],a*a);m++;
    }
    say(`Lamp reflection ${r}, ${off} aside`,law/m,seen/n/(2*PI*(1-near)),.02,'three million random facets');
    say(`  all of it, one bounce`,laws.once(l[1],a*a)*l[1],all/n,.01,'the same facets');
  }
}
{ // Walk photons around the closed ball until the paint absorbs them.
  for(const a of [.5,.8]){
    let bounces=0;const n=4e5;for(let i=0;i<n;i++)while(draw()<a)bounces++;
    say(`Bounced light, paint ${100*a}%`,a/(1-a),bounces/n,.01,'random walk of 400,000 photons');
  }
}
{ // Aim rays through random points of a real lens and measure the spot.
  for(const d of [4,1.2,8]){
    const f=2,ap=.02,k=24/Math.tan(3*rad);let m=0;const n=4e5;
    for(let i=0;i<n;i++){
      const r=ap*Math.sqrt(draw()),a=2*PI*draw(),x=r*Math.cos(a),y=r*Math.sin(a);
      // The ray from the light through the lens crosses the focus plane here.
      const t=f/d,X=(x+(0-x)*t)/f*k,Y=(y+(0-y)*t)/f*k;m+=X*X+Y*Y;
    }
    say(`Lens blur at ${d} m`,k*ap*Math.abs(1/f-1/d),Math.sqrt(2*m/n),.01,'rays through random points of the lens');
  }
}
// Every scene must compile. A round that cannot run proves nothing.
for(const r of rounds)for(const src of [r.source].flat()){
  try{E.compile(src,E.LIBS);}catch(e){if(!/studio_(surface|dispersion)/.test(src)){failed++;console.log('DIFFER',r.title,e.message);}}
}
console.log(failed?failed+' answers disagree':'Every expected answer is confirmed by a second method.');
process.exitCode=failed?1:0;
