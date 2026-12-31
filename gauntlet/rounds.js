'use strict';
// Each round is a small EIDOLON film whose correct picture is known from
// physics. `cases` returns pairs of measured and true values in linear light.
const O=require('../film/tools/studio/optics');
const PI=Math.PI,rad=PI/180;
const film=(size,frames,sky,spp,bounces,body)=>`game "Gauntlet" { size ${size[0]} x ${size[1]} }
on start {
  studio_begin(${size[0]}, ${size[1]}, 1, ${frames})
  studio_sky("${sky}", 1, 0, ${spp}, ${bounces})
${body.map(l=>'  '+l).join('\n')}
}`;
const cam=(t,e,l,fov=2,focus=4,ap=0)=>`studio_camera(${[t,...e,...l,fov,focus,ap].join(', ')})`;
const linear=(c,rough=1,metal=0,coat=0,glow=0)=>`studio_linear(${[...c,rough,metal,coat,glow].join(', ')})`;
// Base index 1 removes the reflection and leaves an ideal matte surface.
const matte=a=>[linear([a,a,a]),'studio_glaze(1, 1, 1)'];
// Average over a frame, or over a centred fraction of it.
function mean(im,part=1){
  const out=[0,0,0],{w,h,data}=im;let n=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(Math.abs((x+.5)/w-.5)>part/2||Math.abs((y+.5)/h-.5)>part/2)continue;
    for(let i=0;i<3;i++)out[i]+=data[4*(y*w+x)+i];n++;
  }
  return out.map(v=>v/n);
}
// The camera accepts one degree or more, so a frame is never a single ray.
// Average the true answer over the rays of the same frame. `f` receives the
// point where a ray meets the floor plane y = 0 and the cosine it arrives at.
function overFloor(e,l,fov,f,n=24){
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const unit=a=>{const k=Math.hypot(...a);return a.map(v=>v/k);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const w=unit(sub(l,e)),u=unit(cross(w,[0,1,0])),v=cross(u,w),k=Math.tan(fov*rad/2);
  let total;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=(2*(i+.5)/n-1)*k,y=(2*(j+.5)/n-1)*k,d=unit(w.map((c,q)=>c+x*u[q]+y*v[q])),t=-e[1]/d[1];
    if(!(t>0))throw Error('A ray misses the floor');
    const r=[f(e.map((c,q)=>c+t*d[q]),-d[1])].flat();
    total=total?total.map((c,q)=>c+r[q]):r;
  }
  const out=total.map(c=>c/(n*n));
  return out.length===1?out[0]:out;
}
// A small lamp seen in a rough mirror: GGX facets, both-way Smith shadowing,
// and the light of later bounces added back (Turquin, 2019). `alpha` is the
// square of the roughness; e is the light that meets one square metre head-on.
const slopes=(nh,a2)=>a2/(PI*(1+(a2-1)*nh*nh)**2);
const hidden=(nl,nv,a2)=>2*nl*nv/(nl*Math.sqrt(a2+(1-a2)*nv*nv)+nv*Math.sqrt(a2+(1-a2)*nl*nl));
const kept=new Map();
function once(nv,a2,n=96){ // white mirror: share that leaves after one bounce
  const key=nv.toFixed(3)+a2;if(kept.has(key))return kept.get(key);
  let sum=0;const sv=Math.sqrt(1-nv*nv);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const u=(i+.5)/n,f=PI*(j+.5)/n,t2=a2*u/(1-u),c=1/Math.sqrt(1+t2),s=Math.sqrt(1-c*c),vh=nv*c+sv*s*Math.cos(f),nl=2*vh*c-nv;
    if(vh>0&&nl>0)sum+=hidden(nl,nv,a2)*vh/(nv*c);
  }
  kept.set(key,sum/(n*n));return sum/(n*n);
}
function shine(v,l,alpha,f0,fresnel){
  const h=v.map((c,i)=>c+l[i]),k=Math.hypot(...h),nh=h[1]/k,vh=h.reduce((s,c,i)=>s+c*v[i],0)/k,a2=alpha*alpha,nl=l[1],nv=v[1];
  return fresnel(vh)*(1+f0*(1/once(nv,a2)-1))*slopes(nh,a2)*hidden(nl,nv,a2)/(4*nv);
}
const grey=im=>{const m=mean(im);return (m[0]+m[1]+m[2])/3;};
const rows=(labels,truth,read)=>images=>labels.map((label,i)=>({label,got:read(images[i],i),want:truth(i)}));
const ladder=[.1,.3,.5,.75,1];
// White balls far apart in an evenly white room. They must vanish into it.
function furnace(paint,steps,bounces=12,part){
  return {source:film([24,24],steps.length,'ffffff',384,bounces,[
    ...steps.flatMap((r,i)=>[...paint(r),`studio_ball(${i*30}, 0, 0, 0.5)`]),
    ...steps.map((r,i)=>cam(i,[i*30,0,4],[i*30,0,0],16))]),
    cases:images=>steps.map((r,i)=>({label:'roughness '+r,got:mean(images[i],.7),want:[1,1,1]}))};
}
const angles=[0,30,50,60,70,78,84];
const tiltEye=(deg,x=0,R=3)=>{const t=Math.max(deg,.05)*rad;return [x,R*Math.cos(t),R*Math.sin(t)];};
const overTilt=(deg,f)=>overFloor(tiltEye(deg),[0,0,0],1,(p,c)=>f(c));
const tilted=(paint,extra=[])=>film([16,16],angles.length,'ffffff',256,2,[...paint,'studio_box(0, -0.5, 0, 60, 1, 60, 0)',...extra,
  ...angles.map((a,i)=>cam(i,tiltEye(a),[0,0,0],1))]);
const floorEye=[0,3,.02],floorCam=i=>cam(i,floorEye,[0,0,0],1);
const overSpot=f=>overFloor(floorEye,[0,0,0],1,f);
const quad=(f,n=200)=>{let s=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++)s+=f((i+.5)/n-.5,(j+.5)/n-.5);return s/(n*n);};
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
const seam=u=>smooth((.5-Math.abs(u))/.073)/.927;
// Share of the light arriving at floor point p that comes from a parallel
// square of half-width a at height h.
const underSquare=(a,h,p)=>4*a*a*quad((u,v)=>h*h/(PI*(h*h+(2*a*u-p[0])**2+(2*a*v-p[2])**2)**2),60);

// Lamp light on a table behind glass, both polarisations followed apart.
const faces=(c1,n1,n2)=>{const s2=(1-c1*c1)*(n1/n2)**2;if(s2>=1)return {s:1,p:1,c:0};const c2=Math.sqrt(1-s2);
  return {s:((n1*c1-n2*c2)/(n1*c1+n2*c2))**2,p:((n2*c1-n1*c2)/(n2*c1+n1*c2))**2,c:c2};};
// A flat slab of thickness t, lamp of strength I at height h, table at 0.
// A ray at angle a lands at x(a). The light in da spreads over the ring dx.
function underSlab(I,h,t,n,x){
  let sum=0;
  for(let m=0;m<6;m++){
    const land=a=>(h-t)*Math.tan(a)+(2*m+1)*t*Math.tan(Math.asin(Math.sin(a)/n));
    let lo=0,hi=1.5;for(let i=0;i<60;i++){const q=(lo+hi)/2;if(land(q)<x)lo=q;else hi=q;}
    const a=Math.max(lo,1e-5),e=1e-6,r=faces(Math.cos(a),1,n),part=['s','p'].reduce((q,k)=>q+.5*(1-r[k])**2*r[k]**(2*m),0);
    sum+=I*part*Math.sin(a)/(land(a)*(land(a+e)-land(a-e))/(2*e));
  }
  return sum;
}
// A glass ball of radius R at height y. Rays from the lamp stay in the plane
// through its axis. Follow each one with all its inner reflections and count
// the light that lands in each ring of the table.
function underBall(I,h,R,y,n,most,step=.002){
  const ring=new Float64Array(Math.ceil(most/step)),N=400000,D=h-y,top=Math.asin(R/D);
  const land=(x,z,dx,dz,w)=>{if(dz>=0)return;const at=Math.abs(x-dx*z/dz);if(at<most)ring[Math.floor(at/step)]+=w;};
  for(let i=0;i<N;i++){
    const a=top*(i+.5)/N,w=I*2*PI*Math.sin(a)*top/N;
    let dx=Math.sin(a),dz=-Math.cos(a),b=D*Math.cos(a),t=b-Math.sqrt(Math.max(0,b*b-D*D+R*R)),x=t*dx,z=h+t*dz;
    let nx=x/R,nz=(z-y)/R,c=-(dx*nx+dz*nz),f=faces(c,1,n);
    land(x,z,dx+2*c*nx,dz+2*c*nz,w*(f.s+f.p)/2);
    let S=.5*(1-f.s),P=.5*(1-f.p);const k=c/n-f.c;dx=dx/n+k*nx;dz=dz/n+k*nz;
    for(let q=0;q<12;q++){
      const l=-2*(dx*(x)+dz*(z-y));x+=l*dx;z+=l*dz;nx=-x/R;nz=-(z-y)/R;c=-(dx*nx+dz*nz);f=faces(c,n,1);
      const g=c*n-f.c;land(x,z,dx*n+g*nx,dz*n+g*nz,w*(S*(1-f.s)+P*(1-f.p)));
      S*=f.s;P*=f.p;dx+=2*c*nx;dz+=2*c*nz;
    }
  }
  return p=>{const i=Math.floor(Math.hypot(p[0],p[2])/step);return ring[i]/(PI*step*step*((i+1)**2-i**2));};
}

const rounds=[
{id:'matte',title:'Matte energy',plain:'A white matte ball in an evenly lit white room must vanish.',law:'Lambert, conservation of energy',tolerance:.01,
  ...furnace(()=>matte(1),[1])},
{id:'metal',title:'Rough metal energy',plain:'White metal must return all its light, polished or rough.',law:'Microfacet multiple scattering',tolerance:.015,
  ...furnace(r=>[linear([1,1,1],r,1)],ladder)},
{id:'gloss',title:'Gloss and plastic energy',plain:'White glossy plastic must return all its light.',law:'Fresnel reflection plus the light let through',tolerance:.015,
  ...furnace(r=>[linear([1,1,1],r)],ladder)},
{id:'varnish',title:'Varnish energy',plain:'A clear varnish over white must not lose light.',law:'Layered energy balance',tolerance:.015,
  ...furnace(r=>[linear([1,1,1],r,0,1)],ladder)},
{id:'glass',title:'Clear glass energy',plain:'A clear glass ball bends light but absorbs none.',law:'Snell, Fresnel, total internal reflection',tolerance:.01,
  ...furnace(()=>[linear([1,1,1],0),'studio_glass(1.5, 1)'],[0],24,.99)},
{id:'fresnel',title:'Glancing reflections',plain:'Black gloss reflects 4% face-on and nearly everything at a glance.',law:'Fresnel equations, n = 1.5',tolerance:.02,
  source:tilted([linear([0,0,0],0)]),cases:rows(angles.map(a=>a+'°'),i=>overTilt(angles[i],c=>O.dielectric(c,1,1.5)),grey)},
{id:'gold',title:'Measured gold',plain:'Gold must match gold measured in a laboratory, at every angle.',law:'Fresnel equations with complex index n + ik',tolerance:.02,
  source:tilted([linear([...O.metalPaint('gold').f0.map(v=>+v.toFixed(5))],0,1),'studio_surface("gold")']),
  fallback:tilted([linear([...O.metalPaint('gold').f0.map(v=>+v.toFixed(5))],0,1)]),
  cases:rows(angles.map(a=>a+'°'),i=>overTilt(angles[i],c=>O.metal('gold',c)),im=>mean(im))},
{id:'iron',title:'Measured iron',plain:'Iron darkens slightly before it brightens at the edge. Simple formulas miss that dip.',law:'Fresnel equations with complex index n + ik',tolerance:.02,
  source:tilted([linear([...O.metalPaint('iron').f0.map(v=>+v.toFixed(5))],0,1),'studio_surface("iron")']),
  fallback:tilted([linear([...O.metalPaint('iron').f0.map(v=>+v.toFixed(5))],0,1)]),
  cases:rows(angles.map(a=>a+'°'),i=>overTilt(angles[i],c=>O.metal('iron',c)),im=>mean(im))},
{id:'bubble',title:'Soap-film colour',plain:'A thin film must show the colour that real light waves produce.',law:'Airy interference over the visible spectrum',tolerance:.05,scale:.1,
  ...(()=>{
    const list=[[180,0],[320,0],[480,0],[480,50],[700,30],[1100,0]];
    return {source:film([16,16],list.length,'ffffff',256,2,[
      ...list.flatMap(([nm],i)=>[linear([0,0,0],0),`studio_iridescence(${nm}, 1.36)`,`studio_box(${i*40}, -0.5, 0, 30, 1, 30, 0)`]),
      ...list.map(([,a],i)=>cam(i,tiltEye(a,i*40),[i*40,0,0],1))]),
    cases:rows(list.map(([n,a])=>n+' nm '+a+'°'),i=>overTilt(list[i][1],c=>O.integrate(l=>O.film(c,list[i][0],1.36,1.52,l))),im=>mean(im))};
  })()},
{id:'tint',title:'Tinted glass depth',plain:'Thicker coloured glass must look deeper in colour, by an exact law.',law:'Beer-Lambert absorption with inner reflections',tolerance:.01,
  ...(()=>{
    const list=[.05,.2,.6,1.5],c=[.8,.4,.15];
    return {source:film([16,16],list.length,'ffffff',512,16,[
      ...list.flatMap((t,i)=>[linear(c,0),'studio_glass(1.5, 0.5)',`studio_box(${i*40}, 0, 0, 20, ${t}, 20, 0)`]),
      ...list.map((t,i)=>cam(i,[i*40,3,.004],[i*40,0,0],1))]),
    cases:rows(list.map(t=>t+' m'),i=>c.map(v=>{const a=v**(list[i]/.5),R=.04;return R+(1-R)**2*(R*a*a+a)/(1-R*R*a*a);}),im=>mean(im))};
  })()},
{id:'prism',title:'Prism rainbow',plain:'Glass must split white light into colours, as real glass does.',law:'Sellmeier dispersion of BK7 and Snell',tolerance:.08,
  ...(()=>{
    // A wedge bends a view of a thin white bar. Compare where red, green
    // and blue land, in pixels, with a two-surface Snell calculation.
    const wedge=20*rad,D=6,W=240,H=202,fov=9;
    const bend=n=>{const a=Math.asin(Math.sin(wedge)*n);return a-wedge;};
    const h=Math.tan(wedge)*2,x=v=>+v.toFixed(5);
    const at=n=>Math.tan(bend(n))*D;
    const mid=at(1.5168);
    const pts=[[-1,0],[1,0],[1,h]],z=[.8,-.8],f=(a,b,c)=>`studio_facet(${[...a,...b,...c].map(x).join(', ')})`;
    // The flat face looks at the camera and the sloped face at the bar.
    const P=(i,s)=>[pts[i][0],s,-pts[i][1]];
    const faces=[f(P(0,-.8),P(1,-.8),P(1,.8)),f(P(0,-.8),P(1,.8),P(0,.8)),f(P(1,-.8),P(2,-.8),P(2,.8)),f(P(1,-.8),P(2,.8),P(1,.8)),
      f(P(0,-.8),P(0,.8),P(2,.8)),f(P(0,-.8),P(2,.8),P(2,-.8)),f(P(0,-.8),P(2,-.8),P(1,-.8)),f(P(0,.8),P(1,.8),P(2,.8))];
    // A parallel view is approximated by a distant camera.
    const far=60,pixel=2*far*Math.tan(fov/60*4*rad)/W;
    const place=n=>{
      let lo=-.9,hi=.9;
      const land=x0=>{const a=Math.atan(x0/far),t=Math.asin(Math.sin(a)/n),s=(x0+1)*Math.tan(wedge)/(1-Math.tan(t)*Math.tan(wedge));
        const x1=x0+s*Math.tan(t),e=n*Math.sin(t+wedge),o=Math.asin(e)-wedge;return x1+(D-s)*Math.tan(o);};
      for(let i=0;i<60;i++){const m=(lo+hi)/2;if(land(m)<mid)lo=m;else hi=m;}
      return (lo+hi)/2/pixel;
    };
    const want=O.integrate(l=>place(O.bk7(l)));
    const view=2*Math.atan(Math.tan(fov/60*4*rad)*(H/W))/rad;
    return {source:film([W,H],1,'000000',256,6,[
      linear([1,1,1],0),'studio_glass(1.5168, 1)','studio_dispersion(64.17)',...faces,
      linear([1,1,1],1,0,0,8),`studio_box(${x(mid)}, 0, ${-D}, 0.02, 3, 0.02, 0)`,
      cam(0,[0,0,far],[0,0,0],view,far)]),
    fallback:film([W,H],1,'000000',256,6,[linear([1,1,1],0),'studio_glass(1.5168, 1)',...faces,
      linear([1,1,1],1,0,0,8),`studio_box(${x(mid)}, 0, ${-D}, 0.02, 3, 0.02, 0)`,cam(0,[0,0,far],[0,0,0],view,far)]),
    // Spread between channels. No dispersion scores a spread of zero.
    cases:([im])=>{
      const m=[0,0,0],s=[0,0,0];
      for(let i=0;i<im.w*im.h;i++)for(let k=0;k<3;k++){const v=im.data[4*i+k];s[k]+=v;m[k]+=v*((i%im.w)+.5-im.w/2);}
      const c=m.map((v,k)=>v/s[k]);
      return [{label:'red to green, px',got:c[1]-c[0],want:want[1]-want[0]},{label:'green to blue, px',got:c[2]-c[1],want:want[2]-want[1]}];
    }};
  })()},
{id:'lamp',title:'Round lamps',plain:'Twice as far from a lamp must be exactly a quarter of the light.',law:'Inverse-square law and Lambert cosine',tolerance:.01,
  ...(()=>{
    const list=[[2,.1,0],[1,.5,0],[.8,.3,0],[1,.2,1]];
    return {source:list.map(([h,r,x])=>film([12,12],1,'000000',512,1,[...matte(.5),'studio_box(0, -0.5, 0, 40, 1, 40, 0)',
      `studio_lamp(${x}, ${h}, 0, ${r}, 2, 2, 2)`,floorCam(0)])),
    cases:rows(list.map(([h,r,x])=>`${h} m up, ${x} m aside, radius ${r}`),i=>{const [h,,x]=list[i];return overSpot(p=>.5/PI*2*h/(h*h+(p[0]-x)**2+p[2]**2)**1.5);},grey)};
  })()},
{id:'shine',title:'Lamp reflections',plain:'A lamp mirrored in metal or gloss must be exactly as bright as the law says.',law:'Microfacet reflection of a distant lamp',tolerance:.02,
  ...(()=>{
    // Roughness, degrees away from the mirror direction, and metal or not.
    const list=[[.3,0,1],[.3,5,1],[.5,0,1],[.5,15,1],[.3,0,0],[.5,10,0]],eye=tiltEye(40),far=100;
    const lampAt=off=>[0,far*Math.cos((40+off)*rad),-far*Math.sin((40+off)*rad)];
    const glass=c=>O.dielectric(c,1,1.5);
    return {source:list.map(([r,off,metal])=>film([16,16],1,'000000',512,1,[linear(metal?[1,1,1]:[0,0,0],r,metal),'studio_box(0, -0.5, 0, 60, 1, 60, 0)',
      `studio_lamp(${lampAt(off).join(', ')}, 0.01, 10000, 10000, 10000)`,cam(0,eye,[0,0,0],1)])),
    cases:rows(list.map(([r,off,m])=>`${m?'metal':'gloss'}, roughness ${r}, ${off} degrees aside`),i=>{const [r,off,m]=list[i],L=lampAt(off);
      return overFloor(eye,[0,0,0],1,p=>{const to=L.map((c,q)=>c-p[q]),d=Math.hypot(...to),v=eye.map((c,q)=>c-p[q]),e=Math.hypot(...v);
        return 1e4/(d*d)*shine(v.map(c=>c/e),to.map(c=>c/d),r*r,m?1:.04,m?()=>1:glass);});},grey)};
  })()},
{id:'caustic',title:'Focused light',plain:'Light that shines through glass must arrive behind it, and a glass ball must gather it into a bright spot.',law:'Snell, Fresnel and the conservation of light',tolerance:.03,
  ...(()=>{
    // Thickness of a slab, index, metres aside, seen from above through it or from below.
    const slabs=[[.2,1.5,0,0],[.5,1.33,.8,0],[.2,1.5,.3,1]],h=3;
    // Height of a ball of radius 0.5, metres aside, field of view: before the
    // focus, its bright rim, behind the focus, and the shadow beside it.
    const balls=[[.7,.01,3],[.7,.1,3],[1.5,.01,6],[1.5,.42,6]],eye=(x,y)=>y<1?[x+.5,.17,.02]:[x+.8,.3,.02],lamp=8;
    const spot=(x,above)=>above?[x,2.6,.02]:[x+.5,.8,.02],glass=n=>[linear([1,1,1],0),`studio_glass(${n}, 1)`];
    return {source:[...slabs.map(([t,n,x,up])=>film([12,12],1,'000000',1024,up?3:1,[...matte(.5),'studio_box(0, -0.5, 0, 40, 1, 40, 0)',
        ...glass(n),`studio_box(0, ${1.5+t/2}, 0, 20, ${t}, 20, 0)`,`studio_lamp(0, ${h}, 0, 0.005, 20, 20, 20)`,cam(0,spot(x,up),[x,0,0],1.5)])),
      ...balls.map(([y,x,fov])=>film([12,12],1,'000000',1024,1,[...matte(.5),'studio_box(0, -0.5, 0, 40, 1, 40, 0)',
        ...glass(1.5),`studio_ball(0, ${y}, 0, 0.5)`,`studio_lamp(0, ${lamp}, 0, 0.005, 20, 20, 20)`,cam(0,eye(x,y),[x,0,0],fov)]))],
    cases:rows([...slabs.map(([t,n,x,up])=>`slab ${t} m, index ${n}, ${x} m aside${up?', seen through it':''}`),...balls.map(([y,x])=>`ball ${y} m up, ${x} m aside`)],i=>{
      if(i<slabs.length){const [t,n,x,up]=slabs[i],through=up?(1-((n-1)/(n+1))**2)**2:1;return through*.5/PI*overFloor(spot(x,up),[x,0,0],1.5,p=>underSlab(20,h,t,n,Math.hypot(p[0],p[2])),8);}
      const [y,x,fov]=balls[i-slabs.length],E=underBall(20,lamp,.5,y,1.5,2);return .5/PI*overFloor(eye(x,y),[x,0,0],fov,E,200);},grey)};
  })()},
{id:'softbox',title:'Softboxes',plain:'A big soft light close to a table must light it by the right amount.',law:'Radiative transfer from an area source',tolerance:.01,
  ...(()=>{
    const list=[[2,1,1],[1,2,1],[.5,1.5,1.5]];
    return {source:list.map(([h,w,d])=>film([12,12],1,'000000',1024,1,[...matte(.5),'studio_box(0, -0.5, 0, 40, 1, 40, 0)',
      `studio_area(0, ${h}, 0, 0, 0, 0, ${w}, ${d}, 6, 6, 6)`,floorCam(0)])),
    cases:rows(list.map(([h,w,d])=>`${w} x ${d} m at ${h} m`),i=>{const [h,w,d]=list[i];
      return overSpot(p=>.5/PI*6/PI*quad((u,v)=>seam(u)*seam(v)*h*h/(h*h+(u*w-p[0])**2+(v*d-p[2])**2)**2,60));},grey)};
  })()},
{id:'glow',title:'Glowing objects',plain:'Anything that glows must light the things around it.',law:'Form factor of a luminous square',tolerance:.02,
  ...(()=>{
    const list=[[.5,1,2],[.25,1,20],[1,.5,.8]];
    return {source:list.map(([a,h,e])=>film([12,12],1,'000000',1024,2,[...matte(.5),'studio_box(0, -0.5, 0, 40, 1, 40, 0)',
      linear([1,1,1],1,0,0,e),`studio_box(0, ${h+.0005}, 0, ${2*a}, 0.001, ${2*a}, 0)`,cam(0,[2.6,.8,.02],[0,0,0],1)])),
    cases:rows(list.map(([a,h,e])=>`${2*a} m square, brightness ${e}`),i=>{const [a,h,e]=list[i];return .5*e*overFloor([2.6,.8,.02],[0,0,0],1,p=>underSquare(a,h,p));},grey)};
  })()},
{id:'bounce',title:'Bounced light',plain:'Light in a closed white room must build up through many bounces.',law:'Integrating sphere, sum of a geometric series',tolerance:.015,
  ...(()=>{
    const list=[[.5,2],[.8,2],[.8,60]];
    return {source:list.map(([a,p])=>film([12,12],1,'000000',512,32,[...matte(a),'studio_ball(0, 0, 0, 2)',
      `studio_lamp(0, 0, 0, 0.001, ${p}, ${p}, ${p})`,cam(0,[.3,.2,0],[1,.3,.4],20,1)])),
    // The ball is a faceted mesh, so the wall is slightly nearer than 2 m.
    cases:rows(list.map(([a,p])=>`paint ${a*100}%, lamp ${p}`),i=>{const [a,p]=list[i];return p/(4*PI)*a/(1-a);},grey)};
  })()},
{id:'focus',title:'Lens blur',plain:'Out-of-focus lights must blur to the size a real lens gives.',law:'Thin lens circle of confusion',tolerance:.03,
  ...(()=>{
    const f=2,ap=.02,list=[4,1.2,8],W=48,H=48,fov=6,k=H/2/Math.tan(fov/2*rad),r=.004;
    return {source:list.map(d=>film([W,H],1,'000000',1024,1,[linear([1,1,1],1,0,0,5),
      `studio_ball(0, 0, ${-d}, ${r})`,cam(0,[0,0,0],[0,0,-1],fov,f,ap)])),
    cases:images=>images.map((im,i)=>{
      let s=0,m=0;for(let j=0;j<W*H;j++){const v=im.data[4*j],x=j%W+.5-W/2,y=Math.floor(j/W)+.5-H/2;s+=v;m+=v*(x*x+y*y);}
      const d=list[i],coc=k*ap*Math.abs(1/f-1/d),spot=k*r/d;
      // Second moment of a disc is R^2/2. The pixel filter adds its own.
      const filter=2*.89*.89/6;
      return {label:`focus 2 m, light at ${d} m`,got:Math.sqrt(Math.max(0,2*(m/s-filter))),want:Math.hypot(coc,spot)};
    })};
  })()},
{id:'exposure',title:'Film response',plain:'Grey must stay grey, never clip early, and a photographer\'s grey card must land in the middle.',law:'18% grey card, sRGB encoding',tolerance:.02,picture:true,
  ...(()=>{
    const stops=[-6,-4,-2,0,2,4,6];
    return {source:film([16,16],stops.length,'000000',4,1,[
      ...stops.flatMap((s,i)=>[linear([1,1,1],1,0,0,+(.18*2**s).toPrecision(6)),`studio_box(${i*40}, 0, 0, 20, 20, 1, 0)`]),
      ...stops.map((s,i)=>cam(i,[i*40,0,4],[i*40,0,0],20))]),
    cases:images=>{
      const m=images.map(im=>mean(im)),y=m.map(v=>v[1]);
      const drift=Math.max(...m.map(v=>Math.max(...v)-Math.min(...v)));
      const order=y.slice(1).every((v,i)=>v>y[i]+.004);
      return [{label:'grey card',got:y[3],want:1.055*.18**(1/2.4)-.055},{label:'neutral',got:1-drift,want:1},
        {label:'every stop visible',got:order?1:0,want:1},{label:'headroom at +6 stops',got:y[6]<1?1:0,want:1}];
    }};
  })()},
];

// Two rounds without a closed form. They compare a small budget with a
// very long exposure of the same scene from the same renderer.
const still=(spp,bounces=6)=>film([96,54],1,'0b0e14',spp,bounces,[
  linear([.55,.5,.45],.6),'studio_box(0, -0.5, 0, 12, 1, 12, 0)',
  linear([.6,.18,.12],.5),'studio_box(-2.2, 1, -1, 0.2, 4, 6, 0)',
  linear([.95,.7,.35],.25,1),'studio_ball(-0.9, 0.6, 0, 0.6)',
  linear([.7,.75,.8],.35,0,1),'studio_ball(0.45, 0.5, 0.4, 0.5)',
  linear([.95,.97,1],0),'studio_glass(1.5, 1)','studio_ball(1.5, 0.45, 0.2, 0.45)',
  linear([1,.6,.3],1,0,0,24),'studio_ball(0.1, 1.9, -0.9, 0.16)',
  'studio_area(2.5, 3, 2, 0, 0.4, 0, 1, 1.4, 18, 20, 24)',
  cam(0,[.6,1.3,4.6],[.1,.6,0],34,4.6)]);
const rmse=(a,b,lum)=>{let s=0;const n=a.w*a.h;for(let i=0;i<n;i++)for(let k=0;k<3;k++){
  let x=a.data[4*i+k],y=b.data[4*i+k];if(lum){x=x/(1+x);y=y/(1+y);}s+=(x-y)**2;}return Math.sqrt(s/(3*n));};
rounds.push(
{id:'noise',title:'Grain',plain:'A quick render should already look close to a very long one.',law:'Monte Carlo variance at 16 paths per pixel',tolerance:.03,scale:1,
  source:[still(16),still(1024)],reference:1,
  cases:([a,b])=>[{label:'16 paths against 1024',got:rmse(a,b,true),want:0}]},
{id:'budget',title:'Game budget',plain:'The cleaned-up picture at only 4 paths per pixel, close to what a live game can afford.',law:'Reconstruction error at 4 paths per pixel',tolerance:.03,scale:1,picture:true,denoise:[true,false],
  source:[still(4),still(1024)],reference:1,
  cases:([a,b])=>[{label:'4 cleaned paths against 1024',got:rmse(a,b),want:0}]});
module.exports={rounds,still,laws:{overFloor,underSquare,quad,seam,shine,once,underSlab,underBall}};
