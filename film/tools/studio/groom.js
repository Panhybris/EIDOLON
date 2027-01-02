'use strict';
// Hair for a person: head hair, brows, lashes, beard and the fine down on the
// skin. It grows where the model says that kind of skin is, and keeps to the
// shape of the head. Places are in metres in the model's own resting pose, y up
// and the face along z. film/src/People.cs carries it along and lets it swing.
const {Worker,isMainThread,workerData}=require('node:worker_threads');
const {random,pigment,find}=require('./strands');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];};
const blend=(...v)=>{const o=[0,0,0];for(let i=0;i<v.length;i+=2)for(let k=0;k<3;k++)o[k]+=v[i]*v[i+1][k];return o;};
const flat=(a,n)=>unit(blend(1,a,-dot(a,n),n));
// Smooth, repeatable waviness over the head, -1 to 1.
function wave(p,size,salt) {
  const qx=p[0]/size,qy=p[1]/size,qz=p[2]/size,ix=Math.floor(qx),iy=Math.floor(qy),iz=Math.floor(qz);
  let fx=qx-ix,fy=qy-iy,fz=qz-iz,sum=0;
  fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);
  for(let k=0;k<8;k++) {
    const a=k&1,b=k>>1&1,c=k>>2;
    let h=Math.imul(ix+a,73856093)^Math.imul(iy+b,19349663)^Math.imul(iz+c,83492791)^Math.imul(salt,2654435761|0);
    h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);h^=h>>>15;
    sum+=(a?fx:1-fx)*(b?fy:1-fy)*(c?fz:1-fz)*((h>>>0)/2147483648-1);
  }
  return sum;
}
// Numbers that several threads may read and write at once.
const common=(T,n)=>new T(new SharedArrayBuffer(T.BYTES_PER_ELEMENT*n));
const share=a=>{const b=common(a.constructor,a.length);b.set(a);return b;};
const KIND={lips:0,flush:1,oily:2,socket:3,scalp:4,beard:5,brow:6,wet:7};
function ground(model) {
  if(model.ground)return model.ground;
  const part=model.parts.findIndex(p=>p.attributes._REGION0!==undefined);
  if(part<0)throw Error('This model does not say where hair grows. Build it with tools/film_person.py');
  const {attributes:a,indices,numbers}=model.parts[part],p=share(numbers(a.POSITION)),n=share(numbers(a.NORMAL)),ix=share(numbers(indices)),r0=share(numbers(a._REGION0)),r1=share(numbers(a._REGION1));
  // Moist skin with the mark of the scalp is a dark place, in a nostril or between the lashes.
  // Nothing grows there. It is taken out here, once, so that every later reader agrees.
  for(let i=0;i<p.length/3;i++)if(r1[4*i+3]>.01)r1[4*i]=0;
  const kind=(i,k)=>k<4?r0[4*i+k]:r1[4*i+k-4];
  // The middle of the head, and how far the skin is from it in each direction.
  // The poles lie at the ears, where nothing grows.
  const lo=[9,9,9],hi=[-9,-9,-9];
  for(let i=0;i<p.length/3;i++)if(kind(i,KIND.scalp)>.5)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[3*i+k]);hi[k]=Math.max(hi[k],p[3*i+k]);}
  const mid=[(lo[0]+hi[0])/2,hi[1]-.092,(lo[2]+hi[2])/2-.004],W=192,H=96,far=common(Float32Array,W*H);
  for(let i=0;i<p.length/3;i++) {
    const v=[p[3*i]-mid[0],p[3*i+1]-mid[1],p[3*i+2]-mid[2]],l=Math.hypot(...v);
    if(l>.16||p[3*i+1]<lo[1]+.012||kind(i,KIND.flush)>.8&&Math.abs(v[0])>.06)continue;
    const u=Math.floor((Math.atan2(v[2],v[1])/(2*Math.PI)+.5)*W)%W,e=Math.min(H-1,Math.floor((Math.asin(clamp(v[0]/l,-1,1))/Math.PI+.5)*H));
    far[e*W+u]=Math.max(far[e*W+u],l);
  }
  for(let pass=0;pass<40;pass++) {
    const was=far.slice();
    for(let e=0;e<H;e++)for(let u=0;u<W;u++) {
      const at=[was[e*W+(u+1)%W],was[e*W+(u+W-1)%W],was[Math.min(H-1,e+1)*W+u],was[Math.max(0,e-1)*W+u]].filter(x=>x>0);
      if(!at.length)continue;
      const mean=at.reduce((x,y)=>x+y)/at.length,own=was[e*W+u];
      if(!own)far[e*W+u]=mean;else if(pass>36)far[e*W+u]=.5*own+.5*mean;
    }
  }
  return model.ground={...known({part,p,n,ix,r0,r1,mid,wide:W,high:H,skull:far})};
}
// The same ground with the questions one can ask it.
function known(g) {
  g.kind=(i,k)=>k<4?g.r0[4*i+k]:g.r1[4*i+k-4];
  g.reach=v=>reach(g,v[0],v[1],v[2]);
  return g;
}
// How far the skin is from the middle of the head in a direction.
function reach(g,x,y,z) {
  const W=g.wide,H=g.high,f=g.skull,l=Math.sqrt(x*x+y*y+z*z);
  const u=(Math.atan2(z,y)/(2*Math.PI)+.5)*W-.5+W,e=clamp((Math.asin(clamp(x/l,-1,1))/Math.PI+.5)*H-.5,0,H-1.001);
  const i=Math.floor(u),j=Math.floor(e),a=u-i,b=e-j,i0=i%W,i1=(i+1)%W,r=j*W;
  return (f[r+i0]*(1-a)+f[r+i1]*a)*(1-b)+(f[r+W+i0]*(1-a)+f[r+W+i1]*a)*b;
}
// The body as a grid of distances to its surface, in metres and below zero
// inside, so that long hair can lie on it. One grid for the head, one for the
// rest, each moving with its own joint. Hollows that only open through a slit,
// like the mouth, are closed: hair must not fall in.
function solids(model) {
  if(model.solids)return model.solids;
  const g=ground(model),cell=.006,room=.03,open=1.1*cell,wide=.30,low=g.mid[1]-.56,found=[],lo=[-wide,low,9],hi=[wide,-9,-9];
  let total=0;
  model.parts.forEach((part,k)=>{
    const a=part.attributes;
    if(a.JOINTS_0===undefined)return;
    const limb=model.joints.map(x=>/^(Forearm|Hand|Index|Middle|Ring|Little|Thumb|Thigh|Shin|Foot|Toe)/.test(x)),p=part.numbers(a.POSITION),n=part.numbers(a.NORMAL),j=part.numbers(a.JOINTS_0),w=part.numbers(a.WEIGHTS_0),head=model.joints.map(x=>/^(Head|Eye)/.test(x));
    const list=new Int32Array(p.length/3),set=new Uint8Array(p.length/3);let m=0;
    for(let i=0;i<p.length/3;i++) {
      if(p[3*i+1]<low||Math.abs(p[3*i])>wide)continue;
      let best=0;for(let c=1;c<4;c++)if(w[4*i+c]>w[4*i+best])best=c;
      if(limb[j[4*i+best]])continue;
      if(p[3*i+1]>hi[1])hi[1]=p[3*i+1];
      if(p[3*i+2]>hi[2])hi[2]=p[3*i+2];
      if(p[3*i+2]<lo[2])lo[2]=p[3*i+2];
      set[m]=head[j[4*i+best]]?0:1;list[m++]=i;
    }
    if(m){found.push({k,p,n,w,list,set,m,eye:/eye/i.test(part.material)});total+=m;}
  });
  // The grid ends where the body is cut off, so that no air comes in there.
  lo[2]-=room;hi[2]+=room;hi[1]+=room;
  const size=lo.map((x,c)=>Math.ceil((hi[c]-x)/cell)+1),[X,Y,Z]=size,all=X*Y*Z,at=new Float32Array(6*total),whose=new Uint8Array(total),tie=[[0,0,0],[0,0,0]];
  let m=0;
  for(const f of found)for(let q=0;q<f.m;q++,m++) {
    const i=f.list[q],own=Math.max(f.w[4*i],f.w[4*i+1],f.w[4*i+2],f.w[4*i+3]);
    for(let c=0;c<3;c++){at[6*m+c]=f.p[3*i+c]-lo[c];at[6*m+3+c]=f.n[3*i+c];}
    whose[m]=f.set[q];
    if(!f.eye&&own>tie[f.set[q]][0])tie[f.set[q]]=[own,f.k,i];
  }
  // The nearest point of the surface for the places around it, handed on from
  // neighbour to neighbour, outward from the skin.
  const queue=new Int32Array(all),waits=new Uint8Array(all);
  const spread=(near,far,use)=>{
    near.fill(-1);far.fill(9);waits.fill(0);
    let head=0,tail=0,many=0;
    const ask=(o,x,y,z,i)=>{
      const a=x*cell-at[6*i],b=y*cell-at[6*i+1],d=z*cell-at[6*i+2],l=Math.fround(a*a+b*b+d*d);
      if(l>=far[o]||l>.0025)return;
      far[o]=l;near[o]=i;
      if(!waits[o]){waits[o]=1;queue[tail]=o;tail=tail+1===all?0:tail+1;many++;}
    };
    for(let i=0;i<total;i++) {
      if(!use(i))continue;
      const x=Math.floor(at[6*i]/cell),y=Math.floor(at[6*i+1]/cell),z=Math.floor(at[6*i+2]/cell);
      for(let k=0;k<8;k++){const a=x+(k&1),b=y+(k>>1&1),c=z+(k>>2);if(a<X&&b<Y&&c<Z)ask((c*Y+b)*X+a,a,b,c,i);}
    }
    while(many) {
      const o=queue[head],i=near[o],a=o%X,b=(o/X|0)%Y,c=o/(X*Y)|0;
      head=head+1===all?0:head+1;many--;waits[o]=0;
      if(a)ask(o-1,a-1,b,c,i);if(a<X-1)ask(o+1,a+1,b,c,i);
      if(b)ask(o-X,a,b-1,c,i);if(b<Y-1)ask(o+X,a,b+1,c,i);
      if(c)ask(o-X*Y,a,b,c-1,i);if(c<Z-1)ask(o+X*Y,a,b,c+1,i);
    }
  };
  const near=new Int32Array(all),far=new Float32Array(all);
  spread(near,far,()=>true);
  // Air comes from above, in front and behind, through anything wider than a slit.
  const air=new Uint8Array(all);let head=0,tail=0;
  const visit=o=>{if(!air[o]&&far[o]>open*open){air[o]=1;queue[tail++]=o;}};
  for(let c=0;c<Z;c++)for(let b=0;b<Y;b++)for(let a=0;a<X;a++)if(!c||c===Z-1||b===Y-1)visit((c*Y+b)*X+a);
  while(head<tail) {
    const o=queue[head++],a=o%X,b=(o/X|0)%Y,c=o/(X*Y)|0;
    if(a)visit(o-1);if(a<X-1)visit(o+1);if(b)visit(o-X);if(b<Y-1)visit(o+X);if(c)visit(o-X*Y);if(c<Z-1)visit(o+X*Y);
  }
  // Only skin that looks out on that air counts.
  const seen=new Uint8Array(total);
  for(let i=0;i<total;i++) {
    const q=[0,1,2].map(c=>Math.round((at[6*i+c]+1.6*open*at[6*i+3+c])/cell));
    for(let k=0;k<27&&!seen[i];k++) {
      const x=q[0]+k%3-1,y=q[1]+(k/3|0)%3-1,z=q[2]+(k/9|0)-1;
      if(x<0||y<0||z<0||x>=X||y>=Y||z>=Z||air[(z*Y+y)*X+x])seen[i]=1;
    }
  }
  spread(near,far,i=>seen[i]);
  const owner=Uint8Array.from(near,i=>i<0?2:whose[i]),one=new Int32Array(all),off=new Float32Array(all);
  return model.solids=[0,1].filter(s=>tie[s][0]>0).map(s=>{
    spread(one,off,i=>seen[i]&&whose[i]===s);
    // Only the part of the grid where this body can be felt.
    const a0=[X,Y,Z],a1=[0,0,0];
    for(let i=0;i<total;i++)if(seen[i]&&whose[i]===s)for(let c=0;c<3;c++){const q=at[6*i+c]/cell;a0[c]=Math.min(a0[c],Math.floor(q)-5);a1[c]=Math.max(a1[c],Math.ceil(q)+5);}
    for(let c=0;c<3;c++){a0[c]=Math.max(0,a0[c]);a1[c]=Math.min(size[c]-1,a1[c]);}
    const part=a1.map((x,c)=>x-a0[c]+1),out=common(Float32Array,part[0]*part[1]*part[2]);
    for(let c=0,t=0;c<part[2];c++)for(let b=0;b<part[1];b++)for(let a=0;a<part[0];a++,t++) {
      const x=a+a0[0],y=b+a0[1],z=c+a0[2],o=(z*Y+y)*X+x,i=6*one[o],l=i<0?.05:Math.sqrt(off[o]);
      const up=i<0?1:(x*cell-at[i])*at[i+3]+(y*cell-at[i+1])*at[i+4]+(z*cell-at[i+2])*at[i+5];
      out[t]=air[o]?l:i>=0&&l<1.6*cell?up:owner[o]===s?-l:owner[o]===2?-.05:.03;
    }
    return {part:tie[s][1],point:tie[s][2],lo:lo.map((x,c)=>x+a0[c]*cell),cell,size:part,far:out};
  });
}
// Distance from a place to a body, and the way out of it in OUT.
const OUT=new Float64Array(3);
function feel(b,x,y,z) {
  const X=b.size[0],Y=b.size[1],Z=b.size[2],d=b.far,c=1/b.cell;
  x=(x-b.lo[0])*c;y=(y-b.lo[1])*c;z=(z-b.lo[2])*c;
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  if(!(i>=0&&j>=0&&k>=0&&i<X-1&&j<Y-1&&k<Z-1))return 9;
  const f=x-i,g=y-j,h=z-k,o=(k*Y+j)*X+i,q=X*Y;
  const a0=d[o]+(d[o+1]-d[o])*f,a1=d[o+X]+(d[o+X+1]-d[o+X])*f,b0=d[o+q]+(d[o+q+1]-d[o+q])*f,b1=d[o+q+X]+(d[o+q+X+1]-d[o+q+X])*f;
  const lower=a0+(a1-a0)*g,upper=b0+(b1-b0)*g;
  const wx=((d[o+1]-d[o])*(1-g)+(d[o+X+1]-d[o+X])*g)*(1-h)+((d[o+q+1]-d[o+q])*(1-g)+(d[o+q+X+1]-d[o+q+X])*g)*h;
  const wy=(a1-a0)*(1-h)+(b1-b0)*h,wz=upper-lower,l=Math.sqrt(wx*wx+wy*wy+wz*wz)||1;
  OUT[0]=wx/l;OUT[1]=wy/l;OUT[2]=wz/l;
  return lower+(upper-lower)*h;
}
// Triangles of one kind of skin, with their share of the strands.
function field(g,share,within) {
  const list=[],sums=[];let total=0;
  for(let t=0;t<g.ix.length/3;t++) {
    const a=g.ix[3*t],b=g.ix[3*t+1],c=g.ix[3*t+2];
    if(within&&!within(a))continue;
    const s=(share(a)+share(b)+share(c))/3;
    if(s<=.004)continue;
    const e=[0,1,2].map(k=>g.p[3*b+k]-g.p[3*a+k]),f=[0,1,2].map(k=>g.p[3*c+k]-g.p[3*a+k]);
    total+=.5*s*Math.hypot(...cross(e,f));list.push(t);sums.push(total);
  }
  return {list,sums,total};
}
// One root on a triangle: where it is, which way is out.
function root(g,t,rnd) {
  const u=Math.sqrt(rnd()),v=rnd(),s=[u*(1-v),u*v],w=[1-s[0]-s[1],...s],i=[g.ix[3*t],g.ix[3*t+1],g.ix[3*t+2]];
  const at=[0,0,0],up=[0,0,0];
  for(let k=0;k<3;k++)for(let c=0;c<3;c++){at[c]+=w[k]*g.p[3*i[k]+c];up[c]+=w[k]*g.n[3*i[k]+c];}
  return {t,s,at,up:unit(up)};
}
function set(g,count,per) {
  return {count,per,points:new Float32Array(count*per*4),part:new Int32Array(count).fill(g.part),tri:new Int32Array(count),spot:new Float32Array(2*count)};
}
function plant(h,s,r) {h.tri[s]=r.t;h.spot[2*s]=r.s[0];h.spot[2*s+1]=r.s[1];}
// A short hair that leaves the skin at an angle and bends along a way.
function short(h,s,r,{lie,lift,long,thick,bend=0,tip=.25}) {
  plant(h,s,r);
  let d=unit(blend(Math.sin(lift),r.up,Math.cos(lift),lie)),p=r.at.slice();
  const turn=unit(blend(1,lie,-.25,r.up)),step=long/(h.per-1);
  for(let j=0;j<h.per;j++) {
    const x=j/(h.per-1),o=4*(s*h.per+j);
    h.points[o]=p[0];h.points[o+1]=p[1];h.points[o+2]=p[2];h.points[o+3]=thick*mix(1,tip,x**1.6);
    d=unit(blend(1,d,bend/(h.per-1),turn));
    for(let k=0;k<3;k++)p[k]+=step*d[k];
  }
}

// The part of a way that lies flat against a direction, one long.
function lay(o,ax,ay,az,x,y,z) {
  const d=ax*x+ay*y+az*z;ax-=d*x;ay-=d*y;az-=d*z;
  const l=Math.sqrt(ax*ax+ay*ay+az*az)||1;
  o[0]=ax/l;o[1]=ay/l;o[2]=az/l;
}
const AWAY=new Float64Array(3),DOWN=new Float64Array(3),OVER=new Float64Array(3),WAY=new Float64Array(3);
// How each cut combs the hair. Given a place on the head, as a direction from
// its middle, and that hair's own waviness: the way it goes there. And once for
// every hair: how long it is, how steeply it leaves the skin, how high it lies.
const CUTS={
  // Short at the sides, longer on top, combed over from a part on the left.
  short:{count:95000,per:14,clumps:1100,swing:[9,3.2,.58,5,1,0],
    way(x,y,z,v,o) {
      const ahead=smooth(.15,.65,z),top=smooth(.46,.74,y+.05*v.long1+.20*ahead),back=smooth(.02,-.50,z),front=smooth(.10,.66,z),left=smooth(.30,.40,x);
      lay(AWAY,.0995,-.7960,.5970,x,y,z);
      lay(DOWN,.10*Math.sign(x),-1,-.32-1.1*ahead,x,y,z);
      lay(OVER,-.90,.10,-.34-.62*front,x,y,z);
      let kx=AWAY[0]+.35*(y*AWAY[2]-z*AWAY[1]),ky=AWAY[1]+.35*(z*AWAY[0]-x*AWAY[2]),kz=AWAY[2]+.35*(x*AWAY[1]-y*AWAY[0]);
      let cx=left*DOWN[0]+(1-left)*OVER[0],cy=left*DOWN[1]+(1-left)*OVER[1],cz=left*DOWN[2]+(1-left)*OVER[2];
      const k=1/(Math.sqrt(kx*kx+ky*ky+kz*kz)||1),c=1/(Math.sqrt(cx*cx+cy*cy+cz*cz)||1);
      kx*=k;ky*=k;kz*=k;cx*=c;cy*=c;cz*=c;
      const a=1-top,b=top*(1-back),e=top*back,t=.34*v.lock1;
      lay(o,a*DOWN[0]+b*cx+e*kx+t*(y*cz-z*cy),a*DOWN[1]+b*cy+e*ky+t*(z*cx-x*cz),a*DOWN[2]+b*cz+e*kz+t*(x*cy-y*cx),x,y,z);
    },
    style(x,y,z,v) {
      const ahead=smooth(.15,.65,z),top=smooth(.46,.74,y+.05*v.long1+.20*ahead),back=smooth(.02,-.50,z),front=smooth(.10,.66,z),left=smooth(.30,.40,x);
      const low=smooth(-.55,.50,y),long=mix(mix(.0035,.021,low),mix(mix(.044,.030,back),.062,front)*mix(1,.5,left),top);
      return {long:long*(1+.20*v.long2+.16*v.lock2),lift:mix(mix(.50,.62,low),mix(.70,1.28,front*(1-left)),top)+.16*v.lock2*top,
        rise:top*mix(mix(.014,.008,back),.030,front)*(1-.6*left)*(1+.45*v.lock2),hold:mix(5,2.1,top)};
    }},
  // Long, parted near the middle, falling behind the shoulders.
  long:{count:100000,per:32,clumps:1500,locks:350,swing:[11,.30,.26,1.6,1.2,1],body:true,
    way(x,y,z,v,o) {
      // From the part outward and back, then down. Behind the crown it falls
      // away from the whorl on every side.
      const side=x>.12?1:-1,behind=smooth(-.12,-.42,z),top=smooth(.30,.80,y),front=smooth(.25,.80,z);
      lay(OVER,side,.05,-.30-.55*front,x,y,z);
      lay(AWAY,-.05,-.86,.50,x,y,z);
      // Hair from the forehead is swept to the temples, clear of the eyes.
      const clear=smooth(.30,.62,z)*smooth(.84,.60,Math.abs(x));
      lay(DOWN,side*(.12*(1-behind)+1.5*clear),-1,-.10-.25*front-.35*clear,x,y,z);
      const a=top*(1-behind),b=top*behind,c=1-top,t=.16*(v.long1+v.lock1);
      lay(o,a*OVER[0]+b*AWAY[0]+c*DOWN[0]+t*(y*DOWN[2]-z*DOWN[1]),a*OVER[1]+b*AWAY[1]+c*DOWN[1]+t*(z*DOWN[0]-x*DOWN[2]),a*OVER[2]+b*AWAY[2]+c*DOWN[2]+t*(x*DOWN[1]-y*DOWN[0]),x,y,z);
    },
    style(x,y,z,v) {
      // Close to the part it starts flat and gains height on its way.
      const top=smooth(.30,.80,y),part=smooth(.34,.06,Math.abs(x-.12))*smooth(-.35,-.05,z);
      return {long:.40*(1+.07*v.long2+.05*v.lock2),lift:mix(.30,.52,top)*(1-.45*part),rise:(.0055+.0055*top)*(1-.35*part),hold:1.5,fall:1,
        curl:.0042,turn:v.lock2*2.2+v.long2*2};
    }},
};
// The long cut, parted on her left, with a fringe that is swept over the forehead to
// the other side, shorter hair around the face and wide waves from the chin down.
const SPLIT=.27,FRINGE=new Float64Array(3);
CUTS.swept={...CUTS.long,chest:-.30,count:130000,locks:230,swing:[11,.40,.36,1.6,1.2,1],
  way(x,y,z,v,o) {
    const side=x>SPLIT?1:-1,behind=smooth(-.12,-.42,z),top=smooth(.30,.80,y),front=smooth(.25,.80,z),fringe=side<0?smooth(.30,.70,z)*smooth(-.72,-.05,x):0;
    lay(OVER,side,.05,-.30-.55*front+.80*fringe,x,y,z);
    lay(AWAY,-.05,-.86,.50,x,y,z);
    // The fringe comes forward before it goes aside. The other side is clear of the eye.
    const clear=smooth(.30,.62,z)*smooth(.84,.60,Math.abs(x))*(1-.62*fringe);
    lay(DOWN,side*(.12*(1-behind)+(side>0?.75:1.5)*clear),-1,-.10-.25*front-.35*clear+.30*fringe,x,y,z);
    const a=top*(1-behind),b=top*behind,c=1-top,t=.20*(v.long1+v.lock1);
    // From the parting the front hair runs along the hairline, a little down the forehead,
    // and only falls when it has reached the other temple.
    const over=smooth(.22,.55,z)*smooth(SPLIT+.02,SPLIT-.05,x)*smooth(-.80,-.52,x);
    lay(FRINGE,-1,-.78-.25*v.long2,.28,x,y,z);
    const e=1-over;
    // At the sides it runs back over the ear first and hangs down behind it.
    const ear=smooth(.50,.74,Math.abs(x))*smooth(-.34,-.06,z)*smooth(-.34,-.12,y)*(1-over)*(1-.55*fringe);
    lay(DOWN,mix(DOWN[0],side*.10,ear),mix(DOWN[1],-.50,ear),mix(DOWN[2],-1.05,ear),x,y,z);
    lay(o,e*(a*OVER[0]+b*AWAY[0]+c*DOWN[0]+t*(y*DOWN[2]-z*DOWN[1]))+over*FRINGE[0],e*(a*OVER[1]+b*AWAY[1]+c*DOWN[1]+t*(z*DOWN[0]-x*DOWN[2]))+over*FRINGE[1],e*(a*OVER[2]+b*AWAY[2]+c*DOWN[2]+t*(x*DOWN[1]-y*DOWN[0]))+over*FRINGE[2],x,y,z);
  },
  style(x,y,z,v) {
    const top=smooth(.30,.80,y),front=smooth(.25,.70,z),part=smooth(.34,.06,Math.abs(x-SPLIT))*smooth(-.35,-.05,z),fringe=x<SPLIT?front*smooth(-.80,-.20,x):0;
    // Around the face the hair is cut shorter, in steps.
    const step=mix(1,.70+.20*(.5+.5*v.long2),smooth(.30,.75,z)*(1-.25*fringe));
    // Full hair stands off the head by two to three centimetres and falls in wide waves.
    return {long:.43*step*(1+.09*v.long2+.07*v.lock2),lift:mix(.50,.95,top)*(1-.25*part)+.20*fringe,rise:(.019+.015*top+.010*fringe)*(1-.30*part),hold:1.35,fall:1,curl:.021,wave:.135,turn:v.lock2*1.3+v.long2*2.6};
  }};
// A shag: layers from short on top to long at the neck. It parts softly a little to her left
// of the middle. The fringe opens there like a curtain: pointed locks reach the brows in the
// middle and the cheeks at the sides. Behind the ears it falls to the collar and turns out.
const WHORL=[.06,.86,-.42],OPEN=.10;
CUTS.shag={count:125000,per:30,clumps:2300,locks:470,taper:.66,stray:.09,swing:[9,1.7,.52,3.6,1.1,0],body:true,chest:.10,
  way(x,y,z,v,o) {
    const t=.30*v.lock1+.26*v.long1,near=smooth(.55,.12,Math.hypot(x-WHORL[0],y-WHORL[1],z-WHORL[2]));
    lay(AWAY,x-WHORL[0]+.35*near*v.long2,y-WHORL[1],z-WHORL[2]+.35*near*v.long1,x,y,z);
    const low=smooth(.84,.22,y),face=smooth(.22,.60,z)*smooth(-.10,.22,y);
    // From the opening the fringe swings to both sides and comes back to the cheek lower down.
    const side=x>OPEN?1:-1,apart=smooth(.01,.34,Math.abs(x-OPEN))*smooth(-.05,.40,y),home=smooth(.20,-.25,y)*smooth(.30,.70,Math.abs(x));
    lay(DOWN,.34*x+face*side*(1.05*apart-.55*home)+.10*v.long2,-1,.22*face,x,y,z);
    // Over the ear it runs back and hangs down behind it. In front of it a few locks fall on the cheek.
    const tuck=smooth(.50,.78,v.long2),ear=smooth(.40,.60,Math.abs(x))*smooth(.74,.50,z+.45*tuck)*smooth(-.52,-.24,z)*smooth(.62,.26,y)*smooth(-.38,-.14,y);
    lay(DOWN,mix(DOWN[0],.15*Math.sign(x),ear),mix(DOWN[1],-.34,ear),mix(DOWN[2],-1,ear),x,y,z);
    const a=mix(1,.30,low),b=mix(.22,1.15,low)+.75*face;
    lay(o,a*AWAY[0]+b*DOWN[0]+t*(y*DOWN[2]-z*DOWN[1]),a*AWAY[1]+b*DOWN[1]+t*(z*DOWN[0]-x*DOWN[2]),a*AWAY[2]+b*DOWN[2]+t*(x*DOWN[1]-y*DOWN[0]),x,y,z);
  },
  // Where hair is tucked behind the ear it hardly feels its weight, or it would hang over it.
  light(x,y,z,v) {const tuck=smooth(.50,.78,v.long2);return 1-.88*smooth(.40,.60,Math.abs(x))*smooth(.74,.50,z+.45*tuck)*smooth(-.45,-.18,z)*smooth(.62,.30,y)*smooth(-.30,-.10,y);},
  style(x,y,z,v) {
    const top=smooth(.35,.85,y),back=smooth(.10,-.30,z),front=smooth(.34,.70,z)*smooth(.66,.36,Math.abs(x-OPEN*.5)),cheek=smooth(.28,.50,z)*smooth(.46,.68,Math.abs(x)),off=Math.abs(x-OPEN);
    // The fringe: short in the opening, longer to the sides, and longer the farther up it grows.
    const fringe=(.056+.085*smooth(.55,.98,y)+.062*smooth(.05,.50,off))*(1+.42*v.lock1+.30*v.long2);
    const crown=.190+.045*v.lock1+.03*v.long2,rear=mix(.190,.185,smooth(-.15,.55,y)),side=.178,lock=mix(.155,.140,smooth(.50,.78,v.long2));
    const long=mix(mix(mix(side,rear,back),crown,top*(1-.3*back)),mix(fringe,lock,cheek),Math.max(front,cheek));
    return {long:long*(1+.20*v.long2+.26*v.lock2),lift:mix(mix(.42,.56,back),1.05,top)*(1-.62*front)+.14*v.lock2,
      rise:(mix(mix(.015,.021,back),.046,top)*(1-.62*front))*(1+.45*v.lock1),hold:1.55,fall:1,open:1,
      curl:.0085+.003*v.lock2,wave:.135,turn:v.lock2*3+v.long2*2,flick:(1.15*(1-front)*(1-.7*cheek)*mix(1.15,.85,smooth(-.45,.15,y))+.10)*(.45+1.1*Math.max(0,.5+v.lock1))};
  }};
// Hair after pictures. Three things come from them (tools/trace_hair.py): locks that were drawn
// over the picture, how far the mass of the hair stands off the head, and where its ends lie.
//
// The hair fills the room between the skull and that outline in layers. Locks lie on those
// layers and go the way of the drawn ones near them. Each ends in a point at its own height and
// turns out there. Locks gather in families of four to six. A lock is made of thin strands, a
// strand of a dozen hairs that stick together: at arm's length these strands are what one sees.
CUTS.drawn={...CUTS.shag,drawn:true,count:156000,clumps:1500,families:330,strand:12};
const STEPS=28,ROWS=24,ROUND=72,FALLS=.5;
// Where an ear is, seen from the side: its middle, half its height and depth, and the side.
function ears(g) {
  const out=[],[mx,my]=g.mid;
  for(const side of [-1,1]){
    const q=[];for(let i=0;i<g.p.length/3;i++)if(g.kind(i,KIND.flush)>.8&&side*(g.p[3*i]-mx)>.060&&Math.abs(g.p[3*i+1]-my)<.09)q.push([g.p[3*i],g.p[3*i+1],g.p[3*i+2]]);
    if(q.length<20)continue;
    const mean=[0,1,2].map(c=>q.reduce((a,b)=>a+b[c],0)/q.length),near=q.filter(a=>Math.hypot(a[1]-mean[1],a[2]-mean[2])<.05),y=near.map(a=>a[1]).sort((a,b)=>a-b),z=near.map(a=>a[2]).sort((a,b)=>a-b),at=(l,t)=>l[Math.min(l.length-1,Math.floor(t*l.length))];
    out.push({side,y:(at(y,.01)+at(y,.99))/2,z:(at(z,.01)+at(z,.99))/2,h:(at(y,.99)-at(y,.01))/2,d:(at(z,.99)-at(z,.01))/2});
  }
  return out;
}
// The drawn locks, evenly divided, in this model's own places.
function locks(model,g) {
  const look=model.extras?.look||{},list=look.locks;if(!list?.length)throw Error('The cut "drawn" needs locks. Draw them over a picture and run tools/trace_hair.py');
  const[sx,sy,sz,k]=model.extras.head||[0,0,0,1],many=look.lock_share||list.map(()=>1),from=look.lock_from||[];
  const all=list.map((l,i)=>{
    const n=l.length/3,p=[];for(let j=0;j<n;j++)p.push([l[3*j]*k+sx,l[3*j+1]*k+sy,l[3*j+2]*k+sz]);
    const d=[0];for(let j=1;j<n;j++)d.push(d[j-1]+Math.hypot(p[j][0]-p[j-1][0],p[j][1]-p[j-1][1],p[j][2]-p[j-1][2]));
    const at=[];for(let s=0,j=0;s<STEPS;s++){const u=d[n-1]*s/(STEPS-1);while(j<n-2&&d[j+1]<u)j++;const t=clamp((u-d[j])/Math.max(1e-9,d[j+1]-d[j]),0,1);at.push([0,1,2].map(c=>mix(p[j][c],p[j+1][c],t)));}
    return {at,long:d[n-1],many:many[i],from:from[i]};
  });
  const o=look.hair_outline;if(!o)throw Error('The cut "drawn" needs the outline of the hair. Name the picture in LOCKS.json and run tools/trace_hair.py');
  const line={top:o.top*k+sy-g.mid[1],y:o.y.map(y=>y*k+sy-g.mid[1])};for(const c of ['right','left','front','back'])line[c]=o[c].map(v=>v*k);
  return {all,line,seen:from.length>0,views:[...new Map(from.map(v=>[String(v),v])).values()]};
}
// The room that the hair fills. Above the ears a place is measured from the middle of the head,
// below them from the upright line through it. A row of the tables is one height of the eye or
// one depth below it, a column one direction around the head.
function room(g,L,model) {
  const line=L.line,[mx,my,mz]=g.mid,low=-.11,half=(k,y)=>{y=clamp(y,low,line.top);const a=line.y;let i=0;while(i<a.length-2&&a[i+1]>y)i++;return mix(line[k][i],line[k][i+1],clamp((a[i]-y)/(a[i]-a[i+1]),0,1));};
  const WIDE=2.35,fits=(x,y,z)=>{if(y>line.top)return false;const a=half(x<0?'right':'left',y),b=half(z>0?'front':'back',z>0?Math.max(y,.005):y);return (Math.abs(x)/Math.max(.004,a))**WIDE+(Math.abs(z)/Math.max(.004,b))**WIDE<1;};
  const outer=new Float32Array(ROWS*2*ROUND),inner=new Float32Array(ROWS*2*ROUND);
  for(let e=0;e<2*ROWS;e++)for(let a=0;a<ROUND;a++){
    const t=a/ROUND*2*Math.PI,up=e<ROWS,el=up?(1-e/(ROWS-1))*Math.PI/2:0,y0=up?0:-(e-ROWS+1)/ROWS*.24,x=Math.sin(t)*Math.cos(el),y=Math.sin(el),z=Math.cos(t)*Math.cos(el);
    const skin=reach(g,x,y||1e-4,z)*(up?1:1-.17*smooth(0,.11,-y0));let lo=skin,hi=.24;for(let k=0;k<18;k++){const m=(lo+hi)/2;if(fits(x*m,y*m+y0,z*m))lo=m;else hi=m;}
    inner[e*ROUND+a]=skin;outer[e*ROUND+a]=Math.max(skin+.006,lo);
  }
  // The outline is known from four sides only. Between them it is made even.
  for(let pass=0;pass<4;pass++){const was=outer.slice();for(let e=0;e<2*ROWS;e++)for(let a=0;a<ROUND;a++){const at=(f,b)=>was[clamp(f,0,2*ROWS-1)*ROUND+(b+ROUND)%ROUND];outer[e*ROUND+a]=.4*at(e,a)+.15*(at(e-1,a)+at(e+1,a)+at(e,a-1)+at(e,a+1));}}
  // A collar that stands: hair hangs outside it at the back and the sides, and inside it in front.
  const wall=new Float32Array(ROWS*2*ROUND),slim=new Float32Array(ROWS*2*ROUND).fill(9);
  for(const part of model?.parts||[])if(/coat|hoodie|shirt/i.test(part.material||'')){const p=part.numbers(part.attributes.POSITION);for(let i=0;i<p.length;i+=3){const x=p[i]-mx,y=p[i+1]-my,z=p[i+2]-mz,r=Math.hypot(x,z);if(y>-.01||y<-.148||r>.19)continue;const e=ROWS-1+-y/.24*ROWS,a=(Math.atan2(x,z)/(2*Math.PI)+1)%1*ROUND;for(let d=-1;d<2;d++)for(let u=-1;u<2;u++){const k=clamp(Math.round(e)+d,ROWS,2*ROWS-1)*ROUND+(Math.round(a)+u+ROUND)%ROUND;wall[k]=Math.max(wall[k],r);slim[k]=Math.min(slim[k],r);}}}
  for(let a=0;a<ROUND;a++){const t=Math.abs((a/ROUND*360+180)%360-180),back=t>78;
    for(let e=2*ROWS-1;e>=ROWS;e--){const i=e*ROUND+a;
      if(back){if(wall[i])inner[i]=Math.max(inner[i],wall[i]+.0045);if(e<2*ROWS-1)inner[i]=Math.max(inner[i],inner[i+ROUND]-.011);outer[i]=Math.max(outer[i],inner[i]+.012);}
      else if(slim[i]<9){outer[i]=Math.max(inner[i]+.004,Math.min(outer[i],slim[i]-.006));}}
  }
  const s={inner,outer,wall,
    // Where a place is: row, column, how far out, and the way out of the head there.
    find(x,y,z,o){x-=mx;y-=my;z-=mz;const up=y>=0,r=up?Math.sqrt(x*x+y*y+z*z):Math.sqrt(x*x+z*z);o.r=r;o.e=up?(1-Math.asin(clamp(y/(r||1),-1,1))*2/Math.PI)*(ROWS-1):Math.min(2*ROWS-1.001,ROWS-1+-y/.24*ROWS);o.a=(Math.atan2(x,z)/(2*Math.PI)+1)%1*ROUND;o.nx=x/r;o.ny=up?y/r:0;o.nz=z/r;return o;},
    read(t,o){const e=Math.min(2*ROWS-2,Math.floor(o.e)),a=Math.floor(o.a),f=o.e-e,h=o.a-a,a0=a%ROUND,a1=(a+1)%ROUND;return (t[e*ROUND+a0]*(1-h)+t[e*ROUND+a1]*h)*(1-f)+(t[(e+1)*ROUND+a0]*(1-h)+t[(e+1)*ROUND+a1]*h)*f;}};
  return s;
}
// Which way the hair goes at each place of the room, and how low its ends hang on each side.
function current(g,L,R,E,seen=L.seen) {
  // A picture shows which way hair goes only where the head faces its camera. From the front
  // nobody sees that the hair at the sides runs back, so there the side pictures decide.
  const [mx,my,mz]=g.mid,way=[0,1,2].map(()=>new Float32Array(2*ROWS*ROUND)),parts=[],tops=[];
  for(const l of L.all)for(let s=0;s<STEPS-1;s++){const a=l.at[s],b=l.at[s+1];parts.push([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,...unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]),s<2?.3:l.many<.9?.35:1,l.from]);}
  for(const l of L.all)if(l.at[0][1]>my+.075&&l.many>.9)tops.push(l.at[0]);
  const whorl=tops.length?[0,1,2].map(c=>tops.reduce((a,b)=>a+b[c],0)/tops.length):[mx,my+.09,mz-.02],o={};
  for(let e=0;e<2*ROWS;e++)for(let a=0;a<ROUND;a++){
    const i=e*ROUND+a,t=a/ROUND*2*Math.PI,up=e<ROWS,el=up?(1-e/(ROWS-1))*Math.PI/2:0,y0=up?0:-(e-ROWS+1)/ROWS*.24,r=mix(R.inner[i],R.outer[i],.75),n=[Math.sin(t)*Math.cos(el),Math.sin(el),Math.cos(t)*Math.cos(el)],p=[mx+n[0]*r,my+y0+n[1]*r,mz+n[2]*r];
    // Away from the whorl and down, where no lock was drawn.
    const from=unit([p[0]-whorl[0],p[1]-whorl[1],p[2]-whorl[2]]),sum=blend(.05,from,.05*smooth(.09,.02,p[1]-my),[0,-1,0]);
    // No camera looks at the crown from above. So a picture is weighed against the best view of the place.
    const high=smooth(.50,.80,n[1]),best=seen?Math.max(.05,...L.views.map(v=>dot(n,v))):1;
    for(const q of parts){const d=((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2),w=q[6]*(seen?mix(.06+.94*smooth(.15,.65,dot(n,q[7])/best),1,high):1)*(Math.exp(-d/.00034)+.05*Math.exp(-d/.0018));sum[0]+=w*q[3];sum[1]+=w*q[4];sum[2]+=w*q[5];}
    const f=flat(sum,n),back=(seen?mix(smooth(-.74,-.97,n[2]),smooth(-.42,-.86,n[2]),high):smooth(-.42,-.86,n[2]))*smooth(.9,.55,n[1]),side=unit([n[2],0,-n[0]]),s=dot(f,side);
    // The locks drawn on the two sides do not meet at the back of the head: there it falls down.
    for(let c=0;c<3;c++)f[c]-=.85*back*s*side[c];f[1]-=.25*back;const q=flat(f,n);for(let c=0;c<3;c++)way[c][i]=q[c];
  }
  const low=new Float32Array(ROUND).fill(9);
  for(const l of L.all)if(l.many>=.45){const e=l.at[STEPS-1];R.find(e[0],e[1],e[2],o);for(let a=0;a<ROUND;a++){const d=Math.abs((a-o.a+1.5*ROUND)%ROUND-ROUND/2);if(d<3.2)low[a]=Math.min(low[a],e[1]-my+.004*d);}}
  for(let pass=0;pass<ROUND;pass++){const was=low.slice();for(let a=0;a<ROUND;a++)if(was[a]>8){const x=was[(a+1)%ROUND],y=was[(a+ROUND-1)%ROUND];low[a]=x>8?y:y>8?x:(x+y)/2;}}
  // Behind the ears the longest lock nearby says how low the hair hangs. In front of them
  // nothing but the drawn locks themselves goes lower than the eyes.
  const ear=E[0]||{y:my,z:mz,h:.03,d:.018},ahead=a=>Math.cos(a/ROUND*2*Math.PI)*.085>ear.z+.3*ear.d-mz,all=low.slice();
  for(let a=0;a<ROUND;a++)if(ahead(a))low[a]=Math.max(Math.min(low[a],Math.abs(Math.sin(a/ROUND*2*Math.PI))>.66?-.052:9),Math.abs(Math.sin(a/ROUND*2*Math.PI))>.66?-.052:ear.y-my+.50*ear.h);else for(let d=-7;d<8;d++){const b=(a+d+ROUND)%ROUND;if(!ahead(b))low[a]=Math.min(low[a],all[b]);}
  for(let pass=0;pass<2;pass++){const was=low.slice();for(let a=0;a<ROUND;a++)low[a]=.5*was[a]+.25*(was[(a+1)%ROUND]+was[(a+ROUND-1)%ROUND]);}
  // The mean of two ways is neither. Half of the families run back as the side pictures show, the
  // others fall beside the neck, where the front picture shows full hair.
  const fall=seen?current(g,L,R,E,false).way:way;
  return {way,fall,low,whorl,seen:L.seen,front:low.map((_,a)=>ahead(a)?1:0)};
}
// One lock, step by step. "k" is its character: how far out it lies, where it ends, how it turns.
function path(g,R,F,E,bodies,at,up,k,per,into,to) {
  const bit=.0025,most=Math.round(.34/bit),W=k.falls?F.fall:F.way,P=[at.slice()],o={},my=g.mid[1];let x=at[0],y=at[1],z=at[2],dx=0,dy=0,dz=0,end=most;
  for(let pass=0;pass<2;pass++) {
    // The first time shows how long it gets, the second time it is shaped along that length.
    x=at[0];y=at[1];z=at[2];P.length=1;
    for(let j=0;j<end;j++) {
      R.find(x,y,z,o);const t=pass?j/end:0,in_=R.read(R.inner,o),out=R.read(R.outer,o),s=j*bit;
      let wx=R.read(W[0],o),wy=R.read(W[1],o),wz=R.read(W[2],o),l=Math.sqrt(wx*wx+wy*wy+wz*wz)||1;wx/=l;wy/=l;wz/=l;
      if(k.guide){const a=k.guide,i=Math.min(STEPS-2,Math.floor(s/a.long*(STEPS-1))),A=a.at[i],B=a.at[i+1],L=Math.hypot(B[0]-A[0],B[1]-A[1],B[2]-A[2])||1,q=.85*smooth(a.long*1.25,a.long*.95,s);wx=mix(wx,(B[0]-A[0])/L,q);wy=mix(wy,(B[1]-A[1])/L,q);wz=mix(wz,(B[2]-A[2])/L,q);}
      // Lifts off at the root, lies on its layer, dips a little, and turns out at the end.
      const lift=smooth(0,.014+.020*k.layer,s)**.7,bend=pass?k.flick*smooth(.62,1,t)-.16*k.flick*smooth(.30,.55,t)*smooth(.80,.60,t):0,want=mix(in_+.0012,out,clamp(k.layer*lift,0,1.05))+clamp(bend*(out-in_),-.008,.021);
      if(k.over){const a=k.over*smooth(.060,.018,s),q=Math.cos(a),u=Math.sin(a),ax=o.ny*wz-o.nz*wy,ay=o.nz*wx-o.nx*wz,az=o.nx*wy-o.ny*wx;wx=q*wx+u*ax;wy=q*wy+u*ay;wz=q*wz+u*az;}
      // The last few centimetres turn out of the lock's own line, most of them away from the head.
      // How far is a matter of length, not of share: a long lock does not turn sooner than a short one.
      const curl=pass?Math.min(1.25,Math.max(0,k.flick))*smooth(.052,.006,(end-j)*bit):0;
      // At the sides of the head "away from it" points at whoever looks at her from there, and the turn
      // is not seen. So there it goes along the head: beside the neck forward, behind it most ends back.
      if(curl){
        const keep=1-.62*Math.min(1,curl),b=(k.along>0?k.along*(1-2*smooth(-.50,-.20,o.nz)):k.along)*smooth(.30,.70,Math.abs(o.nx)),n=.80*(1-.75*Math.abs(b)),c=1.8*b*Math.sign(o.nx),l=Math.hypot(wx,wy,wz)||1,ax=(o.ny*wz-o.nz*wy)/l,ay=(o.nz*wx-o.nx*wz)/l,az=(o.nx*wy-o.ny*wx)/l;
        wx=wx*keep+curl*(n*o.nx+c*ax);wy=wy*keep+curl*(n*o.ny+.12+c*ay);wz=wz*keep+curl*(n*o.nz+c*az);
      }
      // Once past the ear nothing holds a lock, and it sways more.
      const sway=k.along?1+2.5*smooth(.01,-.05,y-my):1,side=pass?k.side*sway*Math.sin(k.beat*t+k.turn)*smooth(.05,.3,t)+k.hook*smooth(.66,1,t):0,cx=o.ny*wz-o.nz*wy,cy=o.nz*wx-o.nx*wz,cz=o.nx*wy-o.ny*wx,off=clamp((want-o.r)*90,-.9,s<.03?2.2:.9)*(1-Math.min(1,curl));
      wx+=side*cx+off*o.nx;wy+=side*cy+off*o.ny+(pass?.35*Math.max(0,k.flick)*smooth(.78,1,t):0);wz+=side*cz+off*o.nz;
      // Around the ear, never over it.
      for(const e of E)if(e.side*(x-g.mid[0])>.045) {
        const H=e.h+.005,D=e.d+.005,a=(y-e.y)/H,b=(z-e.z)/D,q=Math.sqrt(a*a+b*b)||1e-6;if(q>1.7)continue;
        let ny=a/q/H,nz=b/q/D;const m=Math.sqrt(ny*ny+nz*nz);ny/=m;nz/=m;const go=wy*ny+wz*nz,c=smooth(1.7,1.04,q);
        if(go<0){wy-=c*go*ny*1.02;wz-=c*go*nz*1.02;if(a>-.2){const turn=-c*go*(ny>=0?1:-1);wy+=turn*nz;wz-=turn*ny;}}
        if(q<1.03){const push=(1.03-q)*.35*Math.min(H,D);y+=push*ny;z+=push*nz;}
      }
      if(j>4)for(const b of bodies) {
        const away=feel(b,x,y,z),space=.0025+.004*k.layer;if(away>space+.016)continue;
        l=Math.sqrt(wx*wx+wy*wy+wz*wz)||1;wx/=l;wy/=l;wz/=l;
        const c=smooth(space+.016,space,away),e=Math.min(0,wx*OUT[0]+wy*OUT[1]+wz*OUT[2])*c;wx-=e*OUT[0];wy-=e*OUT[1];wz-=e*OUT[2];
        if(away<space){const m=Math.min(.0015,(space-away)*.5);x+=m*OUT[0];y+=m*OUT[1];z+=m*OUT[2];}
      }
      l=Math.sqrt(wx*wx+wy*wy+wz*wz)||1;const pull=j?.20:1;
      if(!j){dx=1.5*up[0]+.7*wx/l;dy=1.5*up[1]+.7*wy/l;dz=1.5*up[2]+.7*wz/l;}else{dx+=pull*(wx/l-dx);dy+=pull*(wy/l-dy);dz+=pull*(wz/l-dz);}
      l=Math.sqrt(dx*dx+dy*dy+dz*dz)||1;x+=bit*dx/l;y+=bit*dy/l;z+=bit*dz/l;P.push([x,y,z]);
      if(!pass&&s>.045){R.find(x,y,z,o);const a=Math.floor(o.a)%ROUND;if(y-my<F.low[a]-.012*k.long_+k.up*Math.max(.02,.035-F.low[a])){end=j+1;break;}}
      // The turn can bring a lock to the other side of the ear, where hair is shorter. It ends there too.
      if(pass&&F.seen&&!k.guide&&s>.045){R.find(x,y,z,o);const a=Math.floor(o.a)%ROUND;if(F.front[a]&&y-my<F.low[a]-.012*k.long_-.012)break;}
    }
  }
  for(let j=0;j<per;j++){const u=(P.length-1)*j/(per-1),i=Math.min(P.length-2,Math.floor(u)),f=u-i;for(let c=0;c<3;c++)into[to+3*j+c]=mix(P[i][c],P[i+1][c],f);}
  return (P.length-1)*bit;
}
// One of the locks that were drawn from behind the ear near this root, the nearest most often.
function fan(L,g,E,at,rnd) {
  const e=E.find(e=>e.side*(at[0]-g.mid[0])>.03);if(!e||at[2]>e.z||at[1]>e.y+e.h*1.3)return null;
  const near=L.all.filter(l=>e.side*(l.at[0][0]-g.mid[0])>.03&&l.at[0][2]<e.z+.01&&l.at[0][1]<e.y+e.h*1.6),d=near.map(l=>Math.exp(-((l.at[0][0]-at[0])**2+(l.at[0][1]-at[1])**2+(l.at[0][2]-at[2])**2)/.0012)),all=d.reduce((a,b)=>a+b,0);
  if(all<.02)return null;let u=rnd()*all,i=0;while(i<near.length-1&&(u-=d[i])>0)i++;return near[i];
}
function drawn(model,g,c,{length,mess,seed}) {
  const bodies=solids(model),L=locks(model,g),R=room(g,L,model),E=ears(g),F=current(g,L,R,E),rnd=random(seed),per=c.per,o={};
  const area=field(g,i=>g.kind(i,KIND.scalp)**1.7*(1+2.2*Math.exp(-((g.p[3*i]-F.whorl[0])**2+(g.p[3*i+2]-F.whorl[2])**2)/.0006)*(g.p[3*i+1]>F.whorl[1]-.03?1:0))),pick=(i,n,r)=>root(g,area.list[find(area.sums,(i+r())/n*area.total)],r);
  // Families first: what the locks of one family have in common.
  const family=[];
  for(let i=0;i<c.families;i++) {
    const r=pick(i,c.families,rnd);R.find(...r.at,o);const front=smooth(.42,.62,o.nz),temple=o.nz>.12&&o.nz<.74&&Math.abs(o.nx)>.5&&r.at[1]-g.mid[1]<.062,near=Math.hypot(r.at[0]-F.whorl[0],r.at[1]-F.whorl[1],r.at[2]-F.whorl[2]),layer=clamp(mix(1.02,.50,smooth(.015,.115,near))-mix(.62,.34,smooth(.015,.115,near))*rnd()**1.3+.06*rnd(),.14,1),k={at:r.at,layer,front,up:temple?(rnd()<.40?.30*rnd():.35+.60*rnd()):mix(rnd()<.15?.10*rnd():(rnd()**.9*(.30+.60*layer)),.60*rnd()**1.5,front),flick:mix(.15+1.05*rnd()**1.2*(.4+.6*layer),-.05+.18*rnd(),front)*(temple?.35:1)*mess,hook:(rnd()-.5)*mix(1.5,.7,front)*mess,side:(.10+.24*rnd())*mess,beat:5+5*rnd(),turn:6.283*rnd(),long_:rnd()};
    k.along=front>.5||temple?0:((k.turn*3.77)%1<.25?-1:1)*(.55+.45*((k.beat*5.13)%1));
    if(!front&&Math.abs(o.nx)>.42)k.hook=Math.sign(o.nx)*(Math.abs(k.hook)*.9-.06);
    // Behind the ear locks part like a fan: back, down, and forward over the neck. Their mean
    // would hang straight, so a family there follows one drawn lock.
    if(L.seen){k.falls=!front&&(k.turn*7.31)%1<FALLS;k.guide=fan(L,g,E,r.at,rnd);}
    k.path=new Float64Array(3*per);k.long=path(g,R,F,E,bodies,r.at,r.up,k,per,k.path,0);family.push(k);
  }
  const own=L.all,n=c.clumps+own.length,lines=common(Float32Array,3*per*n),leads=new Float32Array(3*n),long=new Float32Array(n),many=new Float32Array(n).fill(1),spread=new Float32Array(n),ahead=new Float32Array(n);
  for(let i=0;i<c.clumps;i++) {
    const r=pick(i,c.clumps,rnd),b=3*per*i;let f=null,near=9;
    for(const k of family){const d=Math.hypot(k.at[0]-r.at[0],k.at[1]-r.at[1],k.at[2]-r.at[2]);if(d<near){near=d;f=k;}}
    R.find(...r.at,o);const near_=Math.hypot(r.at[0]-F.whorl[0],r.at[1]-F.whorl[1],r.at[2]-F.whorl[2]),over=near_<.034?smooth(.034,.008,near_)*(rnd()<.5?-1:1)*(.7+2.1*rnd()):0;
    const k={...f,over,layer:clamp(f.layer*(.80+.34*rnd()),.12,1.05),up:clamp(f.up+.16*(rnd()-.5),0,1),flick:f.flick*(.6+.8*rnd()),hook:f.hook+.22*(rnd()-.5)*mess,turn:f.turn+.8*(rnd()-.5)};
    long[i]=path(g,R,F,E,bodies,r.at,r.up,k,per,lines,b);leads.set(r.at,3*i);spread[i]=.75+.5*rnd();
    // A fringe is cut thin: its hairs end at many heights. Locks that turn out end together.
    ahead[i]=f.front;
    // The family holds together in the middle and opens again at the ends.
    const e=3*(per-1),far=Math.hypot(lines[b+e]-f.path[e],lines[b+e+1]-f.path[e+1],lines[b+e+2]-f.path[e+2]);
    if(far<.07&&!over){const hold=.35+.40*rnd(),open=.25+.5*rnd();for(let j=1;j<per;j++){const x=j/(per-1),w=hold*smooth(.05,.55,x)*(1-open*smooth(.65,1,x));for(let q=0;q<3;q++)lines[b+3*j+q]=mix(lines[b+3*j+q],f.path[3*j+q]+(r.at[q]-f.at[q])*.45,w);}}
  }
  // The drawn locks themselves, as they were drawn.
  own.forEach((l,i)=>{const m=c.clumps+i;
    l.at.forEach((p,s)=>{R.find(...p,o);const most=mix(R.read(R.inner,o)+.002,R.read(R.outer,o)+.006*s/STEPS,smooth(0,5,s)),far=o.r-most;if(far>0&&o.nz<.9){p[0]-=far*o.nx;p[1]-=far*o.ny;p[2]-=far*o.nz;}});
    for(let j=0;j<per;j++){const u=(STEPS-1)*j/(per-1),a=Math.min(STEPS-2,Math.floor(u));for(let q=0;q<3;q++)lines[3*(m*per+j)+q]=mix(l.at[a][q],l.at[a+1][q],u-a);}leads.set(l.at[0],3*m);R.find(...l.at[0],o);ahead[m]=smooth(.42,.62,o.nz);long[m]=l.long;many[m]=l.many>.9?1.6:l.many;spread[m]=l.many>.9?.9:.5;});
  const N=Math.floor(c.count/c.strand)*c.strand,h={count:N,per,points:common(Float32Array,4*per*N),part:new Int32Array(N).fill(g.part),tri:common(Int32Array,N),spot:common(Float32Array,2*N),near:common(Int32Array,3*N),share:common(Float32Array,3*N)};
  const cell=.014,grid=new Map(),key=(a,b,d)=>(a+512)*1048576+(b+512)*1024+d+512;
  for(let i=0;i<n;i++){const k=key(...[0,1,2].map(q=>Math.floor(leads[3*i+q]/cell)));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);}
  const strands=N/c.strand,mid=new Float64Array(3*per),END=new Float64Array(3);
  // A shorter strand of a lock keeps the turn at its own tip. Cutting the lock off would take
  // the turn away first, and every end would hang straight. So the turn of the last TURN metres
  // is what the lock does beside its own straight line, and each strand adds it where it ends.
  const TURN=.055,line=(i,u,k)=>{const f=clamp(Math.floor(u),0,per-2),t=u-f,b=3*(i*per+f)+k;return mix(lines[b],lines[b+3],t);},
    straight=(i,u,K,k)=>u<=K?line(i,u,k):line(i,K,k)+(u-K)*(line(i,K,k)-line(i,K-1,k));
  const turned=(i,u,last)=>{
    const K=Math.max(1,(per-1)*(1-TURN/Math.max(TURN,long[i]))),own=per-1-(last-u);
    // In front a lock bends around the forehead. Carried on straight it would go into the face.
    for(let k=0;k<3;k++)END[k]=mix(straight(i,u,K,k)+(own>K?line(i,own,k)-straight(i,own,K,k):0),line(i,u,k),ahead[i]);
  };
  for(let s=0;s<strands;s++) {
    const r=pick(s,strands,rnd),q=r.at.map(v=>Math.floor(v/cell));let i=0,best=9;
    for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let d=-1;d<2;d++)for(const m of grid.get(key(q[0]+a,q[1]+b,q[2]+d))||[]){const l=((leads[3*m]-r.at[0])**2+(leads[3*m+1]-r.at[1])**2+(leads[3*m+2]-r.at[2])**2+2e-6)/many[m]**2;if(l<best){best=l;i=m;}}
    const edge=g.kind(g.ix[3*r.t],KIND.scalp),under=rnd()<.16&&edge>.55,loose=!under&&rnd()<.030*mess,trim=(1-mix(.11,.50,ahead[i])*rnd()**1.7)*mix(.55,1,smooth(.1,.75,edge)),wide=spread[i]*(.75+.5*rnd()),a1=6.283*rnd(),a2=6.283*rnd(),b1=3+5*rnd(),amp=(.0006+.0016*rnd()**2)*mess;
    // The strand runs along its lock. Beside each other at the root, together at the tip.
    for(let j=0;j<per;j++) {
      const x=j/(per-1),u=j*trim,w=mix(1,.06,smooth(.02,1,u/(per-1))**.8)*wide,m=amp*smooth(0,.4,x);
      turned(i,u,(per-1)*trim);
      for(let k=0;k<3;k++)mid[3*j+k]=END[k]+(r.at[k]-leads[3*i+k])*(j?w:1)+m*Math.sin(b1*x+(k===1?a2:a1)+2.1*k);
    }
    if(under) {
      // A short hair that lies on the scalp and hides it. At the whorl it lies every way.
      R.find(...r.at,o);const any=smooth(.030,.008,Math.hypot(r.at[0]-F.whorl[0],r.at[1]-F.whorl[1],r.at[2]-F.whorl[2])),turn=6.283*rnd(),reachy=.018+.016*rnd();let p=r.at.slice(),w=[0,1,2].map(k=>R.read(F.way[k],o)),e1=flat([1,.1,.2],r.up),e2=cross(r.up,e1);
      w=unit(blend(1-any,w,any*Math.cos(turn)+.35*(rnd()-.5),e1,any*Math.sin(turn)+.35*(rnd()-.5),e2));let d=unit(blend(1,w,.55,r.up));
      for(let j=0;j<per;j++){for(let k=0;k<3;k++)mid[3*j+k]=p[k];R.find(...p,o);const off=clamp((R.read(R.inner,o)+.004-o.r)*120,-.6,.6);d=unit([d[0]+.25*off*o.nx,d[1]+.25*off*o.ny,d[2]+.25*off*o.nz]);p=p.map((v,k)=>v+reachy/(per-1)*d[k]);}
    }
    const thick=.0000375*(.85+.3*rnd())*mix(.6,1,smooth(.1,.9,edge));
    for(let e=0;e<c.strand;e++) {
      const v=s*c.strand+e;h.tri[v]=r.t;h.spot[2*v]=r.s[0];h.spot[2*v+1]=r.s[1];h.near[3*v]=h.near[3*v+1]=h.near[3*v+2]=i;h.share[3*v]=1;
      const px=rnd()-.5,py=rnd()-.5,pz=rnd()-.5,far=loose?.003+.008*rnd()**2:0,c1=6.283*rnd(),c2=6.283*rnd(),c3=2+5*rnd(),single=rnd()<.05?.0022*mess:.00022,cut=1-.07*rnd(),fine=thick*(.85+.3*rnd());
      for(let j=0;j<per;j++) {
        const x=j/(per-1),p=4*(v*per+j),u=j*cut,f=Math.min(per-2,Math.floor(u)),t=u-f,w=mix(.0020,.00042,smooth(0,.25,x))*mix(1,.5,x),m=(single+far)*smooth(.02,.7,x);
        for(let k=0;k<3;k++)h.points[p+k]=mix(mid[3*f+k],mid[3*f+3+k],t)+(k?k===1?py:pz:px)*w*(j?1:.6)+m*Math.sin(c3*x+(k===1?c2:c1)+2.1*k);
        h.points[p+3]=fine*mix(1,.38,x**1.7);
        if(j>1) {
          // Nothing of it lies inside her or her clothes.
          let a=h.points[p],b=h.points[p+1],d=h.points[p+2];
          if(b-g.mid[1]<-.05){R.find(a,b,d,o);if(o.nz<.2&&R.read(R.wall,o)>.02){const m=R.read(R.inner,o)-.0015-o.r;if(m>0&&m<.030){a+=m*o.nx;d+=m*o.nz;}}}
          for(const s of bodies){const away=feel(s,a,b,d);if(away<.0016){const m=.0016-away;a+=m*OUT[0];b+=m*OUT[1];d+=m*OUT[2];}}
          h.points[p]=a;h.points[p+1]=b;h.points[p+2]=d;
        }
      }
    }
  }
  h.lead={count:n,per,points:lines,how:c.swing,solids:bodies,mid:g.mid,wide:g.wide,high:g.high,skull:g.skull};
  return h;
}
// One hair, from its root to its tip, into a list of places.
function grow(g,c,bodies,r,own,{length,mess,seed},into,at) {
  const per=c.per,[mx,my,mz]=g.mid;
  let px=r.at[0],py=r.at[1],pz=r.at[2],vx=px-mx,vy=py-my,vz=pz-mz,l=Math.sqrt(vx*vx+vy*vy+vz*vz);
  let nx=vx/l,ny=vy/l,nz=vz/l;
  const v={long1:wave(r.at,.045,seed+1),long2:wave(r.at,.028,seed+2),lock1:wave(r.at,.011,seed+3),lock2:wave(r.at,.014,seed+4)};
  // At the edge the hair is shorter and finer, and there is less of it.
  const near=smooth(.15,.95,(g.kind(g.ix[3*r.t],KIND.scalp)+g.kind(g.ix[3*r.t+1],KIND.scalp))/2);
  const s=c.style(nx,ny,nz,v);
  const long=s.long*length*(1+.16*(own()-.5))*mix(.45,1,near),step=long/(per-1);
  const twist=mess*.16*(own()+own()-1),layer=s.rise*own()**.8*Math.sqrt(length),fall=s.fall?1:0;
  c.way(nx,ny,nz,v,WAY);
  // Long hair is laid in small steps, so that it bends softly over a shoulder.
  const fine=fall?Math.max(1,Math.ceil(step/.0035)):1,bit=step/fine;
  const up=Math.sin(s.lift),on=Math.cos(s.lift),pull=fall?1-Math.exp(-s.hold*bit/.012):clamp(s.hold*step/.012,0,.9);
  // In front of the ears it falls over the chest, behind them down the back.
  const ahead=nz>(c.chest??.02)+.22*v.long2?1:-1;
  let dx=up*r.up[0]+on*WAY[0]+twist*(ny*WAY[2]-nz*WAY[1]),dy=up*r.up[1]+on*WAY[1]+twist*(nz*WAY[0]-nx*WAY[2]),dz=up*r.up[2]+on*WAY[2]+twist*(nx*WAY[1]-ny*WAY[0]);
  let d=1/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1);dx*=d;dy*=d;dz*=d;
  for(let j=0;j<per;j++) {
    const o=at+3*j;
    into[o]=px;into[o+1]=py;into[o+2]=pz;
    if(s.curl&&j) {
      // A soft wave that begins below the ears.
      const x=j/(per-1),y=s.curl*smooth(.30,.85,x)*mess,b=j*step/(s.wave||.075)*6.283+s.turn;
      into[o]+=y*Math.sin(b);into[o+2]+=y*Math.cos(b+.6);
    }
    for(let i=0;i<fine;i++) {
      vx=px-mx;vy=py-my;vz=pz-mz;l=Math.sqrt(vx*vx+vy*vy+vz*vz);nx=vx/l;ny=vy/l;nz=vz/l;
      const high=l-reach(g,vx,vy,vz),held=fall?smooth(-.05,.01,vy):1;
      // Keep along the head at this hair's own height, and go the combed way.
      // Below the ears long hair lets go of the head and hangs.
      if(high<(fall?.05:.03)&&held>0) {
        c.way(nx,ny,nz,v,WAY);
        WAY[0]*=held;WAY[1]=mix(-1,WAY[1],held);WAY[2]*=held;
      }else{WAY[0]=0;WAY[1]=-1;WAY[2]=0;}
      const want=clamp((layer+.0012-high)*60,-1.4,1.6)*held,weight=fall?.9*smooth(0,.10,(j+i/fine)*step)*(s.open?1:mix(1,smooth(.30,.72,Math.abs(nx)),smooth(.15,.5,nz)*smooth(-.1,.15,ny)))*(c.light?c.light(nx,ny,nz,v):1):.12;
      let tx=WAY[0]+want*nx+twist*(ny*WAY[2]-nz*WAY[1]),ty=WAY[1]+want*ny-weight+twist*(nz*WAY[0]-nx*WAY[2]),tz=WAY[2]+want*nz+twist*(nx*WAY[1]-ny*WAY[0]);
      if(s.flick) {
        // The ends turn outward and a little up.
        const k=s.flick*smooth(.62,1,(j+i/fine)/(per-1)),f=k/(Math.hypot(nx,nz)||1);
        tx+=f*nx;tz+=f*nz;ty+=.55*k;
      }
      if(fall&&j>1)for(const b of bodies) {
        // Near a body it goes along the skin instead of into it.
        const away=feel(b,px,py,pz),room=.0035+.6*layer;
        if(away>room+.03)continue;
        const k=smooth(room+.03,room,away)*(1-.7*held),t=Math.sqrt(tx*tx+ty*ty+tz*tz)||1,out=Math.max(0,OUT[1]);
        tx/=t;ty/=t;tz=tz/t+1.1*k*out*ahead;
        const into=Math.min(0,tx*OUT[0]+ty*OUT[1]+tz*OUT[2])*k;
        tx-=into*OUT[0];ty-=into*OUT[1];tz-=into*OUT[2];
        if(away<room){px+=(room-away)*.5*OUT[0];py+=(room-away)*.5*OUT[1];pz+=(room-away)*.5*OUT[2];}
      }
      d=pull/(Math.sqrt(tx*tx+ty*ty+tz*tz)||1);
      dx=(1-pull)*dx+d*tx;dy=(1-pull)*dy+d*ty;dz=(1-pull)*dz+d*tz;
      d=1/(Math.sqrt(dx*dx+dy*dy+dz*dz)||1);dx*=d;dy*=d;dz*=d;
      px+=bit*dx;py+=bit*dy;pz+=bit*dz;
      vx=px-mx;vy=py-my;vz=pz-mz;
      if(!(fall&&vy<-.045)) {
        const far=Math.sqrt(vx*vx+vy*vy+vz*vz),least=reach(g,vx,vy,vz)+.0006+.5*layer*Math.min(1,(j+i/fine)/3);
        if(far<least){const k=least/far;px=mx+vx*k;py=my+vy*k;pz=mz+vz*k;}
      }
    }
  }
  return long;
}
// The most that two ways lie apart, both begun at one place. Hair divides on the
// head and the shoulder, so only the first 40 cm count: further down two long
// hairs part by their length alone.
function apart(own,lines,i,per,step) {
  const b=3*i*per;let most=0;
  for(let j=3;j<per&&(j-3)*step<.4;j+=3) {
    const o=3*j,x=own[o]-own[0]-lines[b+o]+lines[b],y=own[o+1]-own[1]-lines[b+o+1]+lines[b+1],z=own[o+2]-own[2]-lines[b+o+2]+lines[b+2];
    most=Math.max(most,x*x+y*y+z*z);
  }
  return Math.sqrt(most);
}
// Leading hairs gather into big locks, three to five in each, no two alike. The
// roots stay loose, or bald lines show on the scalp. A leader whose way parts
// from that of its lock stays out, so no lock crosses a parting.
function bundle(c,leads,ways,lines,bodies,seed) {
  const per=c.per,rnd=random(seed*13+5),locks=[];
  for(let k=0;k<c.locks;k++) {
    const i=Math.min(c.clumps-1,Math.floor((k+rnd())*c.clumps/c.locks));
    locks.push({i,grip:.60+.36*rnd(),full:.30+.45*rnd(),open:rnd()<.35?.25+.4*rnd():0,sway:.002+.006*rnd(),beat:3+4*rnd(),turn:6.283*rnd(),lean:6.283*rnd()});
  }
  const own=new Float64Array(3*per);
  for(let i=0;i<c.clumps;i++) {
    const b=3*i*per,step=Math.hypot(ways[b+3]-ways[b],ways[b+4]-ways[b+1],ways[b+5]-ways[b+2]);
    for(let j=0;j<3*per;j++)own[j]=ways[b+j];
    // Short hair has room for little sway, and leaves its lock sooner.
    const size=Math.min(1,step*(per-1)/.36);
    let lock=null,near=.03;
    for(const k of locks) {
      const l=Math.hypot(leads[3*k.i]-own[0],leads[3*k.i+1]-own[1],leads[3*k.i+2]-own[2]);
      if(l<near&&apart(own,ways,k.i,per,step)<.05*size){near=l;lock=k;}
    }
    if(!lock)continue;
    for(let j=1;j<per;j++) {
      const x=j/(per-1),o=b+3*j,q=3*(lock.i*per+j),hold=lock.grip*smooth(.08,lock.full,x)*(1-lock.open*smooth(.7,1,x));
      const aside=size*lock.sway*smooth(.15,.9,x)*Math.sin(lock.beat*x+lock.turn);
      for(let k=0;k<3;k++)lines[o+k]=mix(ways[o+k],ways[q+k],hold);
      lines[o]+=aside*Math.cos(lock.lean);lines[o+2]+=aside*Math.sin(lock.lean);
      for(const s of bodies) {
        const away=feel(s,lines[o],lines[o+1],lines[o+2]),was=Math.min(.0045,feel(s,ways[o],ways[o+1],ways[o+2]));
        if(away<was){feel(s,lines[o],lines[o+1],lines[o+2]);for(let k=0;k<3;k++)lines[o+k]+=(was-away)*OUT[k];}
      }
    }
  }
}
// The hairs of a head, a few thousand at a time. Each has its own luck, so it
// does not matter which thread grows it.
const BATCH=2500;
function follow(job,from,to) {
  const {g,cut,bodies,look,sums,list,leads,ways,lines,h}=job,c=CUTS[cut],per=c.per,{mess,seed}=look,cell=.012;
  if(!job.grid) {
    job.grid=new Map();
    for(let i=0;i<c.clumps;i++) {
      const k=Math.floor(leads[3*i]/cell)*73856093^Math.floor(leads[3*i+1]/cell)*19349663^Math.floor(leads[3*i+2]/cell)*83492791;
      if(!job.grid.has(k))job.grid.set(k,[]);
      job.grid.get(k).push(i);
    }
  }
  const own=new Float64Array(3*per),dist=[9,9,9],who=[0,0,0];
  for(let s=from;s<to;s++) {
    const rnd=random(seed*7+s*3+1),r=root(g,list[find(sums,(s+rnd())/h.count*sums[sums.length-1])],rnd),at=r.at;
    plant(h,s,r);h.part[s]=g.part;
    // Beside the parting, and where the hair divides over the shoulder, the
    // nearest leader may fall to the other side. A hair that gathers to it is
    // drawn straight across the throat, so it only follows one that goes its way.
    const long=grow(g,c,bodies,r,rnd,look,own,0),far=clamp(.8*long,.05,.08);
    const qx=Math.floor(at[0]/cell),qy=Math.floor(at[1]/cell),qz=Math.floor(at[2]/cell);
    dist.fill(9);who.fill(0);let first=0,close0=9;
    for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++) {
      const close=job.grid.get((qx+x)*73856093^(qy+y)*19349663^(qz+z)*83492791);
      if(close)for(const i of close) {
        const l=Math.sqrt((leads[3*i]-at[0])**2+(leads[3*i+1]-at[1])**2+(leads[3*i+2]-at[2])**2);
        if(l<close0){close0=l;first=i;}
        if(l>=dist[2]||(who[0]===i&&dist[0]<9)||(who[1]===i&&dist[1]<9)||apart(own,ways,i,per,long/(per-1))>far)continue;
        let k=2;while(k>0&&dist[k-1]>l){dist[k]=dist[k-1];who[k]=who[k-1];k--;}
        dist[k]=l;who[k]=i;
      }
    }
    // With none that goes its way it keeps its own, and swings with the nearest.
    if(dist[0]===9)who[0]=first;
    let all=0;
    for(let k=0;k<3;k++){const w=dist[k]<9?1/(1e-6+dist[k]**2):0;h.near[3*s+k]=who[k];h.share[3*s+k]=w;all+=w;}
    for(let k=0;k<3;k++)h.share[3*s+k]=all?h.share[3*s+k]/all:k?0:1;
    const i=who[0],gather=dist[0]<9?(.62+.36*rnd())*(1-.30*mess*rnd()):0;
    const edge=g.kind(g.ix[3*r.t],KIND.scalp),thick=.0000375*(.82+.36*rnd())*mix(.55,1,smooth(.1,.9,edge)),stray=rnd()<(c.stray??.05)*mess?1:0,c0=rnd()*6.283,c1=rnd()*6.283,amp=mess*(.0005+.0011*rnd()+.004*stray*rnd());
    // A hair leans to its lock by a part of its own length at most. Hair of a few
    // millimetres would else stand in tufts, with bare skin between them.
    let aim=0;for(let k=0;k<3;k++)aim+=(own[3*(per-1)+k]-lines[3*(i*per+per-1)+k]-(at[k]-leads[3*i+k])*.28)**2;
    const lean=c.locks?1:Math.min(1,.08*long/Math.max(1e-9,gather*Math.sqrt(aim)));
    const thickLock=(.0015+.0025*random(seed*17+i)())*(c.taper?.6:1),close=c.taper?.06:.28;
    // Scissors leave hairs of every length in a lock. That makes its end a point.
    const trim=c.taper?1-c.taper*rnd()**1.4:1,between=(a,o,j,k)=>{const u=j*trim,f=Math.floor(u),t=u-f;return t?a[3*(o+f)+k]*(1-t)+a[3*(o+f+1)+k]*t:a[3*(o+f)+k];};
    for(let j=0;j<per;j++) {
      const x=j/(per-1),o=4*(s*per+j),b=i*per,w=gather*lean*(1-stray)*smooth(.05,.95,x);
      // A hair may leave its lock by as much as the lock is thick. Without that
      // limit it runs 9 mm beside its leader, with the next one 4 mm away, and all
      // locks melt into one sheet.
      let free=1;
      if(c.locks&&gather&&!stray) {
        let l=0;for(let k=0;k<3;k++)l+=(between(own,0,j,k)-between(ways,b,j,k)-(at[k]-leads[3*i+k])*mix(1,close,x))**2;
        free=1/(1+(1-w)*Math.sqrt(l)/mix(.008,thickLock,smooth(0,.45,x)));
      }
      for(let k=0;k<3;k++) {
        const beside=(at[k]-leads[3*i+k])*mix(1,close,x),led=between(c.locks&&free>=1?ways:lines,b,j,k)+beside,mine=between(own,0,j,k);
        h.points[o+k]=(c.locks?led+(1-w)*free*(mine-between(ways,b,j,k)-beside):mix(mine,led,w))+amp*x*Math.sin((k&1?c1:c0)+k*2.1+x*(5+k));
      }
      h.points[o+3]=thick*mix(1,.72,x*x);
    }
  }
}
// Takes one batch after another until none is left. 0 free, 1 taken, 2 done.
function work(job) {
  const {state}=job;
  for(let b=0;b<state.length;b++) {
    if(Atomics.compareExchange(state,b,0,1)!==0)continue;
    follow(job,b*BATCH,Math.min(job.h.count,(b+1)*BATCH));
    Atomics.store(state,b,2);Atomics.notify(state,b);
  }
}
function head(model,{cut,length=1,mess=1,seed=7}) {
  const g=ground(model),c=CUTS[cut];
  if(!c)throw Error('Unknown haircut '+cut+'. Try '+Object.keys(CUTS).join(', '));
  if(c.drawn)return drawn(model,g,c,{length,mess,seed});
  const bodies=c.body?solids(model):[],rnd=random(seed),look={length,mess,seed},per=c.per;
  const area=field(g,i=>g.kind(i,KIND.scalp)**1.7),sums=share(Float64Array.from(area.sums)),list=share(Int32Array.from(area.list));
  // Leading hairs first. The others gather toward the nearest one.
  const lines=common(Float32Array,3*per*c.clumps),leads=common(Float32Array,3*c.clumps);
  for(let i=0;i<c.clumps;i++) {
    const r=root(g,list[find(sums,(i+rnd())/c.clumps*area.total)],rnd);
    leads.set(r.at,3*i);grow(g,c,bodies,r,rnd,look,lines,3*per*i);
  }
  const ways=c.locks?share(lines):lines;
  if(c.locks)bundle(c,leads,ways,lines,bodies,seed);
  const n=c.count,h={count:n,per,points:common(Float32Array,4*per*n),part:common(Int32Array,n),tri:common(Int32Array,n),spot:common(Float32Array,2*n),near:common(Int32Array,3*n),share:common(Float32Array,3*n)};
  const {part,p,n:out,ix,r0,r1,mid,wide,high,skull}=g,job={g:{part,p,n:out,ix,r0,r1,mid,wide,high,skull},cut,bodies,look,sums,list,leads,ways,lines,h,state:common(Int32Array,Math.ceil(n/BATCH))};
  // Half the processor helps. This thread works too, and finishes alone if it must.
  const hands=Math.max(0,Math.min(6,(require('node:os').cpus().length>>1)-1)),help=[];
  for(let i=0;i<hands;i++)try{const w=new Worker(__filename,{workerData:{groom:job}});w.on('error',()=>{});w.unref();help.push(w);}catch{break;}
  work({...job,g});
  for(let b=0;b<job.state.length;b++)if(Atomics.load(job.state,b)!==2&&Atomics.wait(job.state,b,1,20000)==='timed-out')follow({...job,g},b*BATCH,Math.min(n,(b+1)*BATCH));
  // How it swings: beats a second at the root and at the tip, how well it keeps
  // its bends, how much the air holds it, seconds to settle, and whether it
  // hangs by its own weight.
  h.lead={count:c.clumps,per,points:lines,how:c.swing,solids:bodies,mid:g.mid,wide:g.wide,high:g.high,skull:g.skull};
  return h;
}
function brows(model,{seed=3,thick=1,soft=0,long=1,fine=1}={}) {
  // thick: more hairs, and each a little stronger. soft: few and fine at both ends. fine: how wide each hair is.
  const g=ground(model),rnd=random(seed),area=field(g,i=>g.kind(i,KIND.brow)),n=Math.round(1150*thick),h=set(g,n,7),strong=Math.min(1.35,Math.sqrt(thick))*fine;
  // The brow's own line, found from the skin it grows on.
  let lo=9,hi=-9;
  for(let i=0;i<g.p.length/3;i++)if(g.kind(i,KIND.brow)>.5){lo=Math.min(lo,Math.abs(g.p[3*i]));hi=Math.max(hi,Math.abs(g.p[3*i]));}
  const bins=24,mean=new Float64Array(bins),many=new Float64Array(bins);
  for(let i=0;i<g.p.length/3;i++)if(g.kind(i,KIND.brow)>.5){const b=clamp(Math.floor((Math.abs(g.p[3*i])-lo)/(hi-lo)*bins),0,bins-1);mean[b]+=g.p[3*i+1];many[b]++;}
  const line=b=>mean[clamp(b,0,bins-1)]/Math.max(1,many[clamp(b,0,bins-1)]);
  for(let s=0;s<n;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/n*area.total)],rnd),side=Math.sign(r.at[0]),x=clamp((Math.abs(r.at[0])-lo)/(hi-lo),0,1);
    const end=soft?mix(1,smooth(-.04,.22,x)*mix(1,.55,smooth(.62,1,x)),soft):1;if(soft&&rnd()>.15+.85*end){short(h,s,r,{lie:[side,0,0],lift:.1,long:.0008,thick:.000008});continue;}
    const b=Math.floor(x*bins),above=(r.at[1]-line(b))/.005;
    // Up at the nose, outward along the middle, down at the tail. Hairs from
    // above and below lean toward the line between them.
    const rise=mix(1.25,-.25,smooth(0,.55,x))-.55*clamp(above,-1,1)*smooth(.08,.4,x)+.35*(rnd()-.5);
    const lie=flat([side*mix(.45,1,smooth(0,.25,x)),rise,0],r.up);
    short(h,s,r,{lie,lift:mix(.16,.26,x)+.18*rnd(),long:long*mix(.0076,.0058,x)*(.5+.6*rnd()),thick:.000034*strong*(.8+.4*rnd())*mix(.72,1,end),bend:.55,tip:.18});
  }
  return h;
}
function nearest(g,at,close) {
  let best=-1,far=9;
  for(const t of close) {
    const i=g.ix[3*t],l=(g.p[3*i]-at[0])**2+(g.p[3*i+1]-at[1])**2+(g.p[3*i+2]-at[2])**2;
    if(l<far){far=l;best=t;}
  }
  return best;
}
// low: the lower lashes against the usual number. join: how far lashes lean together into
// points, so many on each lid, as they do with water or mascara. uneven: how much those differ.
function lashes(model,{seed=5,long=1,thick=1,many:more=1,low=1,lowLong=1,join=0,points=17,uneven=.4}={}) {
  const g=ground(model),rnd=random(seed),lids=model.extras?.lids;
  if(!lids)return null;
  const many=[Math.round(135*more),Math.round(70*more*low)],h=set(g,2*(many[0]+many[1]),9);
  let s=0;
  for(const side of ['L','R'])for(let k=0;k<2;k++) {
    const {edge,way}=lids[side][k],mid=edge[edge.length>>1],close=[];
    for(let t=0;t<g.ix.length/3;t++){const i=g.ix[3*t];if(Math.hypot(g.p[3*i]-mid[0],g.p[3*i+1]-mid[1],g.p[3*i+2]-mid[2])<.022)close.push(t);}
    const out=side==='L'?1:-1;
    let group=0,lean=[0,0],size=1,own=1;
    for(let j=0;j<many[k];j++,s++) {
      if(group--<=0){group=join?Math.max(1,Math.round(many[k]/points*(.6+.8*rnd()))-1):1+Math.floor(3*rnd());lean=[rnd()-.5,rnd()-.5];size=group+1;own=join?1-uneven*rnd():1;}
      const aside=join?(size-1)/2-(size-1-group):0;
      const u=(j+.8*rnd())/many[k]*.90,x=u*(edge.length-1),i=Math.floor(x),f=x-i,i2=Math.min(edge.length-1,i+1);
      const at=edge[i].map((a,c)=>mix(a,edge[i2][c],f)),up=unit(way[i].map((a,c)=>mix(a,way[i2][c],f)));
      // Two or three rows, a little in front of the edge.
      for(let c=0;c<3;c++)at[c]+=up[c]*(join?-.00035:-.0001)+(k?-1:1)*(c===1?.00035*rnd()-(join&&!k?.00035:0):0);
      const t=nearest(g,at,close),a=[0,1,2].map(c=>g.p[3*g.ix[3*t]+c]),e1=[0,1,2].map(c=>g.p[3*g.ix[3*t+1]+c]-a[c]),e2=[0,1,2].map(c=>g.p[3*g.ix[3*t+2]+c]-a[c]);
      const q=at.map((v,c)=>v-a[c]),d11=dot(e1,e1),d12=dot(e1,e2),d22=dot(e2,e2),q1=dot(q,e1),q2=dot(q,e2),det=d11*d22-d12*d12||1e-20;
      h.tri[s]=t;h.spot[2*s]=clamp((d22*q1-d12*q2)/det,0,1);h.spot[2*s+1]=clamp((d11*q2-d12*q1)/det,0,1);
      // Inner lashes lean to the nose, outer ones to the temple, all curl away.
      const fan=mix(.95,-.55,u/.90)*out,length=(k?.0058:.0094)*long*mix(1,.62,smooth(.45,1,u/.90))*mix(.72,1,smooth(0,.14,u))*(join?own*(.86+.18*rnd())*(k?lowLong:1):.72+.4*rnd());
      // Lashes of one point start beside each other and meet where it ends.
      const step=Math.hypot(...[0,1,2].map(c=>edge[i2][c]-edge[i][c]))*(edge.length-1)*.90/many[k],meet=join*(.72+.36*rnd())*aside*step/length*out*-1;
      let d=unit([fan*.55+(join?.42:.16)*lean[0]+meet,k?-.42:-.10+.14*lean[1],1]),p=at.slice();
      const bend=unit([fan*.45,k?-.15:1,.35]),strong=.000050*thick*(.8+.35*rnd())*(k?.72:1);
      for(let m=0;m<h.per;m++) {
        const y=m/(h.per-1),o=4*(s*h.per+m);
        h.points[o]=p[0];h.points[o+1]=p[1];h.points[o+2]=p[2];h.points[o+3]=strong*mix(1,.12,y**1.5);
        d=unit(blend(1,d,(k?.12:.22)*(.7+.6*y),bend));
        for(let c=0;c<3;c++)p[c]+=length/(h.per-1)*d[c];
      }
    }
  }
  return h;
}
// Beard hair, from a shadow a fraction of a millimetre long to a full beard.
function beard(model,{millimetres,seed=11}) {
  const g=ground(model),rnd=random(seed),area=field(g,i=>g.kind(i,KIND.beard)),full=smooth(0,8,millimetres);
  const n=Math.round(mix(15000,22000,full)),h=set(g,n,millimetres>4?9:4);
  for(let s=0;s<n;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/n*area.total)],rnd),side=Math.sign(r.at[0])||1;
    const lie=flat([side*.25+.5*wave(r.at,.02,seed),-1+.45*wave(r.at,.014,seed+1),.18],r.up);
    short(h,s,r,{lie,lift:.62+.3*rnd(),long:.001*millimetres*(.55+.75*rnd()),thick:.000052*(.72+.5*rnd()),bend:.5*full+.15,tip:mix(.8,.45,full)});
  }
  return h;
}
// The fine pale down that catches light along the edge of a face.
function down(model,{seed=13,much=1}={}) {
  const g=ground(model),rnd=random(seed),face=i=>Math.max(0,1-g.kind(i,KIND.lips)-g.kind(i,KIND.wet)-g.kind(i,KIND.scalp));
  const area=field(g,face,i=>g.p[3*i+1]>g.mid[1]-.20),n=Math.max(1,Math.round(26000*much)),h=set(g,n,4);
  for(let s=0;s<n;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/n*area.total)],rnd),side=Math.sign(r.at[0])||1;
    short(h,s,r,{lie:flat([side*.7+.4*wave(r.at,.02,seed),-1,-.1],r.up),lift:.35+.4*rnd(),long:.0005+.0012*rnd()**2,thick:.0000085*(.7+.6*rnd()),bend:.4,tip:.3});
  }
  return h;
}
if(!isMainThread&&workerData?.groom)work({...workerData.groom,g:known(workerData.groom.g)});
module.exports={head,solids,brows,lashes,beard,down,pigment,cuts:Object.keys(CUTS)};
