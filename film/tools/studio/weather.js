'use strict';
// Night skies, broken rock and lightning, all grown from noise. No pictures.
const T=require('three');
const {random,terrain}=require('./space');
const W=2048,H=512,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const half=x=>T.DataUtils.toHalfFloat(clamp(x,0,60000));

// Upper hemisphere, linear light, planes in green, blue, red order.
// cover: share of the sky under cloud. moon: [azimuth, height] in degrees.
// overcast: thick cloud follows the CIE overcast sky, three times as bright
// overhead as at the horizon (Moon and Spencer, 1942). Waves mirror the high
// sky, so a dark one turns the sea to black metal.
function night({cover,seed,moon,stars,glow,overcast}){
  const field=terrain(seed),fine=terrain(seed+77),out=new Uint16Array(W*H*3),sky=new Float32Array(W*H*3),rand=random(seed+5);
  const az=moon[0]*Math.PI/180,el=moon[1]*Math.PI/180;
  const m=[Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)];
  const density=(x,z)=>{
    const warp=field(x*.5+3,z*.5,1.7)-.5;
    const n=field(x+1.8*warp,z-1.3*warp,4.2)*.72+fine(x*2.7+2*warp,z*2.7,8.4)*.28;
    return step(.62-.42*cover,.90-.30*cover,n);
  };
  const spark=new Float32Array(W*H);
  for(let i=0;i<stars;i++){
    const y=Math.floor(Math.acos(rand())*2/Math.PI*H),x=Math.floor(rand()*W);
    if(y<H)spark[y*W+x]=.075*Math.pow(rand(),6)+.005;
  }
  for(let y=0;y<H;y++){
    const down=(y+.5)*Math.PI/(2*H),dy=Math.cos(down),s=Math.sin(down);
    for(let x=0;x<W;x++){
      const a=((x+.5)/W-.5)*2*Math.PI,dx=Math.sin(a)*s,dz=-Math.cos(a)*s;
      // A curved cloud deck keeps the horizon at a finite distance.
      const far=1/(dy+.055),px=1.15*dx*far,pz=1.15*dz*far;
      const d=density(px,pz),near=Math.max(0,dx*m[0]+dy*m[1]+dz*m[2]);
      const toward=density(px+.17*m[0],pz+.17*m[2]);
      const halo=glow*(.55*Math.pow(near,9)+1.5*Math.pow(near,90));
      const air=.021+.034*Math.pow(1-dy,5);
      const base=[air*.52,air*.8,air*1.42].map(c=>c+halo*.33);
      const billow=fine(px*1.9+5,pz*1.9,2.2)-.5,deep=field(px*.8+7,pz*.8,6.1);
      const lit=(.16+1.15*Math.exp(-2.6*toward*deep*1.6))*Math.max(.15,1+1.5*billow)*(.028+.9*halo)+.010*(1-d);
      const cloud=[lit*.80,lit*.93,lit*1.12];
      const star=spark[y*W+x]*(1-d)*step(0,.16,dy);
      const haze=step(.16,0,dy)*.75;
      const rgb=[0,1,2].map(k=>{
        const c=base[k]*(1-d)+cloud[k]*d*(1-.45*d)+star;
        return c*(1-haze)+[.022,.030,.043][k]*(1+2.2*halo)*haze;
      });
      const i=y*W+x;
      sky[i]=rgb[1];sky[i+W*H]=rgb[2];sky[i+2*W*H]=rgb[0];
    }
  }
  // Keep every cloud, but give each height the mean brightness of the law.
  // The part a camera sees, eight degrees up, stays as it was.
  const law=y=>1+2*Math.cos((y+.5)*Math.PI/(2*H)),low=Math.round(H*82/90);
  const ring=y=>{let s=0;for(let i=y*W;i<(y+1)*W;i++)s+=.7152*sky[i]+.0722*sky[i+W*H]+.2126*sky[i+2*W*H];return s/W;};
  const anchor=ring(low)/law(low);
  for(let y=0;y<H;y++){
    const gain=overcast?anchor*law(y)/ring(y):1;
    for(let i=y*W;i<(y+1)*W;i++)for(let k=0;k<3;k++)out[i+k*W*H]=half(gain*sky[i+k*W*H]);
  }
  return Buffer.from(out.buffer);
}
const skies={
  storm:{cover:.86,seed:611,moon:[26,13],stars:0,glow:.52,overcast:true},
  clearing:{cover:.55,seed:92,moon:[-31,24],stars:4200,glow:.34},
};

// A boulder: rock splits along flat planes, then weathers. Cut a ball by
// random planes and roughen what is left at every scale.
function crag(radius,seed,n=230){
  const rand=random(seed),field=terrain(seed+13),planes=[];
  for(let i=0;i<26;i++){
    const v=new T.Vector3(rand()-.5,(rand()-.5)*.9,rand()-.5).normalize();
    planes.push([v,.62+.36*rand()]);
  }
  const mesh=new T.SphereGeometry(1,2*n,n),p=mesh.attributes.position,d=new T.Vector3();
  for(let i=0;i<p.count;i++){
    d.fromBufferAttribute(p,i).normalize();
    let r=1.05;
    for(const [v,h] of planes){const c=d.dot(v);if(c>.05)r=Math.min(r,h/c);}
    const x=d.x*r,y=d.y*r,z=d.z*r;
    const ridge=1-Math.abs(2*field(x*2.3+9,y*2.3,z*2.3)-1.02);
    const layer=Math.sin(17*(y+.35*x+.32*field(x*1.7,y*1.7,z*1.7)));
    const g=r*(.86+.22*field(x*3,y*3,z*3)-.10*ridge*ridge+.012*layer+.055*(field(x*13,y*13,z*13)-.5)+.02*(field(x*41,y*41,z*41)-.5));
    p.setXYZ(i,radius*1.14*d.x*g,radius*.86*d.y*g,radius*d.z*g);
  }
  mesh.computeVertexNormals();
  // The ball has a seam where the first and last columns meet.
  const q=mesh.attributes.normal,row=2*n+1;
  for(let j=0;j<=n;j++){
    const a=j*row,b=a+2*n;
    d.set(q.getX(a)+q.getX(b),q.getY(a)+q.getY(b),q.getZ(a)+q.getZ(b)).normalize();
    q.setXYZ(a,...d);q.setXYZ(b,...d);
  }
  mesh.deleteAttribute('uv');
  return mesh;
}

// A lightning channel: halve each stretch and push the middle sideways,
// then let side branches leave it, thinner each time.
function bolt(from,to,width,seed){
  const rand=random(seed),pos=[],nor=[],idx=[];
  const around=()=>new T.Vector3(rand()-.5,rand()-.5,rand()-.5);
  function channel(a,b,r,depth){
    let line=[a,b],push=a.distanceTo(b)*.10;
    for(let k=0;k<8;k++){
      const next=[line[0]];
      for(let i=1;i<line.length;i++)next.push(line[i-1].clone().lerp(line[i],.5).addScaledVector(around(),push),line[i]);
      line=next;push*=.60;
    }
    const base=pos.length/3,sides=5,u=new T.Vector3(),v=new T.Vector3(),t=new T.Vector3();
    line.forEach((p,i)=>{
      t.subVectors(line[Math.min(i+1,line.length-1)],line[Math.max(0,i-1)]).normalize();
      u.set(0,0,1).cross(t).normalize();v.crossVectors(t,u);
      const size=r*(1-.75*i/line.length*(depth?1:.35));
      for(let j=0;j<sides;j++){
        const c=Math.cos(j*2*Math.PI/sides),s=Math.sin(j*2*Math.PI/sides),n=u.clone().multiplyScalar(c).addScaledVector(v,s);
        pos.push(p.x+n.x*size,p.y+n.y*size,p.z+n.z*size);nor.push(n.x,n.y,n.z);
        if(i){const q=base+(i-1)*sides,k=(j+1)%sides;idx.push(q+j,q+k,q+j+sides,q+k,q+k+sides,q+j+sides);}
      }
    });
    if(depth<2)for(let i=0;i<(depth?2:7);i++){
      const at=Math.floor((.12+.7*rand())*line.length),p=line[at],length=a.distanceTo(b)*(.14+.22*rand());
      const way=new T.Vector3().subVectors(b,a).normalize().addScaledVector(around(),1.0).normalize();
      channel(p,p.clone().addScaledVector(way,length),r*.24,depth+1);
    }
  }
  channel(new T.Vector3(...from),new T.Vector3(...to),width,0);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  g.setIndex(idx);
  return g;
}
module.exports={night:name=>night(skies[name]),names:Object.keys(skies),crag,bolt};
