'use strict';
// Hair for a person: head hair, brows, lashes, beard and the fine down on the
// skin. It grows where the model says that kind of skin is, and keeps to the
// shape of the head. Places are in metres in the model's own resting pose, y up
// and the face along z. film/src/People.cs carries it along and lets it swing.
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
  const q=p.map(x=>x/size),i=q.map(Math.floor),f=q.map((x,k)=>{const t=x-i[k];return t*t*(3-2*t);});
  let sum=0;
  for(let k=0;k<8;k++) {
    const c=[k&1,k>>1&1,k>>2];
    let h=Math.imul(i[0]+c[0],73856093)^Math.imul(i[1]+c[1],19349663)^Math.imul(i[2]+c[2],83492791)^Math.imul(salt,2654435761|0);
    h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);h^=h>>>15;
    sum+=(c[0]?f[0]:1-f[0])*(c[1]?f[1]:1-f[1])*(c[2]?f[2]:1-f[2])*((h>>>0)/2147483648-1);
  }
  return sum;
}
const KIND={lips:0,flush:1,oily:2,socket:3,scalp:4,beard:5,brow:6,wet:7};
function ground(model) {
  if(model.ground)return model.ground;
  const part=model.parts.findIndex(p=>p.attributes._REGION0!==undefined);
  if(part<0)throw Error('This model does not say where hair grows. Build it with tools/film_person.py');
  const {attributes:a,indices,numbers}=model.parts[part],p=numbers(a.POSITION),n=numbers(a.NORMAL),ix=numbers(indices),r0=numbers(a._REGION0),r1=numbers(a._REGION1);
  const kind=(i,k)=>k<4?r0[4*i+k]:r1[4*i+k-4];
  // The middle of the head, and how far the skin is from it in each direction.
  // The poles lie at the ears, where nothing grows.
  const lo=[9,9,9],hi=[-9,-9,-9];
  for(let i=0;i<p.length/3;i++)if(kind(i,KIND.scalp)>.5)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[3*i+k]);hi[k]=Math.max(hi[k],p[3*i+k]);}
  const mid=[(lo[0]+hi[0])/2,hi[1]-.092,(lo[2]+hi[2])/2-.004],W=192,H=96,far=new Float32Array(W*H);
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
  const reach=v=>{
    const l=Math.hypot(v[0],v[1],v[2]);
    const u=(Math.atan2(v[2],v[1])/(2*Math.PI)+.5)*W-.5+W,e=clamp((Math.asin(clamp(v[0]/l,-1,1))/Math.PI+.5)*H-.5,0,H-1.001);
    const i=Math.floor(u),j=Math.floor(e),f=u-i,g=e-j,at=(x,y)=>far[y*W+x%W];
    return (at(i,j)*(1-f)+at(i+1,j)*f)*(1-g)+(at(i,j+1)*(1-f)+at(i+1,j+1)*f)*g;
  };
  return model.ground={part,p,n,ix,kind,mid,reach,wide:W,high:H,skull:far};
}
// The body as a grid of distances to its surface, in metres and below zero
// inside, so that long hair can lie on it. One grid for the head, one for the
// rest, each moving with its own joint.
function solids(model) {
  if(model.solids)return model.solids;
  const g=ground(model),sets=[[],[]],cell=.006,room=.03;
  model.parts.forEach((part,k)=>{
    const a=part.attributes;
    if(/eye/i.test(part.material)||a.JOINTS_0===undefined)return;
    const p=part.numbers(a.POSITION),n=part.numbers(a.NORMAL),j=part.numbers(a.JOINTS_0),w=part.numbers(a.WEIGHTS_0);
    for(let i=0;i<p.length/3;i++) {
      let best=0;for(let c=1;c<4;c++)if(w[4*i+c]>w[4*i+best])best=c;
      if(p[3*i+1]<g.mid[1]-.56||Math.abs(p[3*i])>.30)continue;
      sets[model.joints[j[4*i+best]]==='Head'?0:1].push([p[3*i],p[3*i+1],p[3*i+2],n[3*i],n[3*i+1],n[3*i+2],k,i,w[4*i+best]]);
    }
  });
  return model.solids=sets.filter(s=>s.length).map(s=>{
    const lo=[9,9,9],hi=[-9,-9,-9];
    for(const v of s)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}
    for(let k=0;k<3;k++){lo[k]-=room;hi[k]+=room;}
    const size=lo.map((x,k)=>Math.ceil((hi[k]-x)/cell)+1),[X,Y,Z]=size,near=new Int32Array(X*Y*Z).fill(-1),far=new Float32Array(X*Y*Z).fill(9);
    const ask=(c,x,y,z,i)=>{
      if(i<0)return;
      const v=s[i],l=(lo[0]+x*cell-v[0])**2+(lo[1]+y*cell-v[1])**2+(lo[2]+z*cell-v[2])**2;
      if(l<far[c]){far[c]=l;near[c]=i;}
    };
    s.forEach((v,i)=>{
      const x=Math.floor((v[0]-lo[0])/cell),y=Math.floor((v[1]-lo[1])/cell),z=Math.floor((v[2]-lo[2])/cell);
      for(let k=0;k<8;k++){const a=x+(k&1),b=y+(k>>1&1),c=z+(k>>2);ask(c*X*Y+b*X+a,a,b,c,i);}
    });
    for(let pass=0;pass<4;pass++) {
      const back=pass&1,step=back?-1:1;
      for(let c=back?Z-1:0;c>=0&&c<Z;c+=step)for(let b=back?Y-1:0;b>=0&&b<Y;b+=step)for(let a=back?X-1:0;a>=0&&a<X;a+=step) {
        const at=c*X*Y+b*X+a;
        for(let dz=-1;dz<2;dz++)for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++) {
          const x=a+dx,y=b+dy,z=c+dz;
          if((dx||dy||dz)&&x>=0&&y>=0&&z>=0&&x<X&&y<Y&&z<Z)ask(at,a,b,c,near[z*X*Y+y*X+x]);
        }
      }
    }
    for(let c=0,at=0;c<Z;c++)for(let b=0;b<Y;b++)for(let a=0;a<X;a++,at++) {
      const v=s[near[at]],l=Math.sqrt(far[at]),off=(lo[0]+a*cell-v[0])*v[3]+(lo[1]+b*cell-v[1])*v[4]+(lo[2]+c*cell-v[2])*v[5];
      far[at]=l<2*cell?off:Math.sign(off||1)*l;
    }
    const tie=s.reduce((a,b)=>b[8]>a[8]?b:a);
    const at=(x,y,z)=>far[clamp(z,0,Z-1)*X*Y+clamp(y,0,Y-1)*X+clamp(x,0,X-1)];
    // Distance at a place, and the way out.
    const feel=p=>{
      const q=p.map((x,k)=>(x-lo[k])/cell),i=q.map(Math.floor),f=q.map((x,k)=>x-i[k]);
      if(i.some((x,k)=>x<0||x>=size[k]-1))return null;
      let d=0;const way=[0,0,0];
      for(let k=0;k<8;k++) {
        const o=[k&1,k>>1&1,k>>2],v=at(i[0]+o[0],i[1]+o[1],i[2]+o[2]),w=o.map((x,c)=>x?f[c]:1-f[c]);
        d+=v*w[0]*w[1]*w[2];
        way[0]+=(o[0]?v:-v)*w[1]*w[2];way[1]+=(o[1]?v:-v)*w[0]*w[2];way[2]+=(o[2]?v:-v)*w[0]*w[1];
      }
      return {d,way:unit(way)};
    };
    return {part:tie[6],point:tie[7],lo,cell,size,far,feel};
  });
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

// How each cut combs the hair. Given a place on the head, as a direction from
// its middle, and the height above the eyes: the way, the length and the lift.
const CUTS={
  // Short at the sides, longer on top, combed over from a part on the left.
  short:{count:95000,per:14,clumps:1100,swing:[9,3.2,.35,5,1],
    comb(d,g,v) {
      const whorl=unit([-.10,.80,-.60]),away=flat(blend(-1,whorl),d),swirl=cross(d,away);
      const ahead=smooth(.15,.65,d[2]),edge=d[1]+.05*v.long1+.20*ahead,top=smooth(.46,.74,edge),back=smooth(.02,-.50,d[2]),front=smooth(.10,.66,d[2]),left=smooth(.30,.40,d[0]);
      const down=flat([.10*Math.sign(d[0]),-1,-.32-1.1*ahead],d),over=flat([-.90,.10,-.34-.62*front],d);
      const crown=unit(blend(1,away,.35,swirl)),comb=unit(blend(left,down,1-left,over));
      const way=flat(blend(1-top,down,top*(1-back),comb,top*back,crown,.34*v.lock1,cross(d,comb)),d);
      const low=smooth(-.55,.50,d[1]),long=mix(mix(.0035,.021,low),mix(mix(.044,.030,back),.062,front)*mix(1,.5,left),top);
      return {way,long:long*(1+.20*v.long2+.16*v.lock2),lift:mix(mix(.50,.62,low),mix(.70,1.28,front*(1-left)),top)+.16*v.lock2*top,
        rise:top*mix(mix(.014,.008,back),.030,front)*(1-.6*left)*(1+.45*v.lock2),hold:mix(5,2.1,top)};
    }},
  // Long, parted near the middle, falling behind the shoulders.
  long:{count:100000,per:32,clumps:1500,swing:[5,.25,.10,2.6,1.6,1],body:true,
    comb(d,g,v) {
      // From the part outward and back, then down. Behind the crown, down at once.
      const side=d[0]>.12?1:-1,top=smooth(.30,.80,d[1]),behind=smooth(.05,-.55,d[2]),front=smooth(.25,.80,d[2]);
      const over=flat([side,.05,-.30-.55*front],d),down=flat([side*.12,-1,-.10-.25*front],d);
      const way=flat(blend(top*(1-.8*behind),over,1-top*(1-.8*behind),down,.16*v.long1+.16*v.lock1,cross(d,down)),d);
      return {way,long:.40*(1+.07*v.long2+.05*v.lock2),lift:mix(.30,.85,top*(.35+.65*front)),rise:.006+.011*top,hold:1.5,fall:1,
        curl:.0042,turn:v.lock2*2.2+v.long2*2};
    }},
};
function head(model,{cut,length=1,mess=1,seed=7}) {
  const g=ground(model),c=CUTS[cut];
  if(!c)throw Error('Unknown haircut '+cut+'. Try '+Object.keys(CUTS).join(', '));
  const feel=c.body?solids(model):[],rnd=random(seed),area=field(g,i=>g.kind(i,KIND.scalp)**1.7),h=set(g,c.count,c.per),per=c.per;
  const grow=(r,own,into,at)=>{
    const v0=r.at.map((x,k)=>x-g.mid[k]),d0=unit(v0);
    const look={long1:wave(r.at,.045,seed+1),long2:wave(r.at,.028,seed+2),lock1:wave(r.at,.011,seed+3),lock2:wave(r.at,.014,seed+4)};
    // At the edge the hair is shorter and finer, and there is less of it.
    const near=smooth(.15,.95,(g.kind(g.ix[3*r.t],KIND.scalp)+g.kind(g.ix[3*r.t+1],KIND.scalp))/2);
    const s=c.comb(d0,g,look),long=s.long*length*(1+.16*(own()-.5))*mix(.45,1,near),step=long/(per-1);
    const twist=mess*.16*(own()+own()-1),layer=s.rise*own()**.8*Math.sqrt(length);
    let way=s.way,side=cross(d0,way),d=unit(blend(Math.sin(s.lift),r.up,Math.cos(s.lift),way,twist,side)),p=r.at.slice();
    for(let j=0;j<per;j++) {
      const o=at+3*j;into[o]=p[0];into[o+1]=p[1];into[o+2]=p[2];
      const v=p.map((x,k)=>x-g.mid[k]),l=Math.hypot(...v),n=v.map(x=>x/l),high=l-g.reach(v);
      // Keep along the head at this hair's own height, and go the combed way.
      const here=high<.03&&!(s.fall&&p[1]<g.mid[1]-.02)?c.comb(n,g,look).way:[0,-1,0];
      const want=clamp((layer+.0012-high)*60,-1.4,1.6);
      const pull=clamp(s.hold*step/.012,0,.9);
      let to=blend(1,here,want,n,s.fall?.9*smooth(.0,.10,j*step):.12,[0,-1,0],twist,cross(n,here));
      d=unit(blend(1-pull,d,pull,unit(to)));
      for(let k=0;k<3;k++)p[k]+=step*d[k];
      const v2=p.map((x,k)=>x-g.mid[k]),l2=Math.hypot(...v2),least=g.reach(v2)+.0006+.5*layer*Math.min(1,j/3);
      if(l2<least&&!(s.fall&&p[1]<g.mid[1]-.045))for(let k=0;k<3;k++)p[k]=g.mid[k]+v2[k]*least/l2;
      if(j>2)for(const b of feel) {
        const t=b.feel(p),room=.0035+.5*layer;
        if(t&&t.d<room){for(let k=0;k<3;k++)p[k]+=(room-t.d)*t.way[k];const into=dot(d,t.way);if(into<0)d=unit(blend(1,d,-into,t.way));}
      }
      if(s.curl) {
        // A soft wave that begins below the ears.
        const x=(j+1)/(per-1),y=s.curl*smooth(.30,.85,x)*mess,b=j*step/.075*6.283+s.turn;
        into[o]+=y*Math.sin(b);into[o+2]+=y*Math.cos(b+.6);
      }
    }
    return long;
  };
  // Leading hairs first. The others gather toward the nearest one.
  const lead=Array.from({length:c.clumps},(_,i)=>root(g,area.list[find(area.sums,(i+rnd())/c.clumps*area.total)],rnd));
  const lines=new Float32Array(c.clumps*per*3);
  lead.forEach((r,i)=>grow(r,rnd,lines,3*per*i));
  const cell=.012,grid=new Map(),key=(x,y,z)=>x*73856093^y*19349663^z*83492791;
  lead.forEach((r,i)=>{const k=key(...r.at.map(x=>Math.floor(x/cell)));if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);});
  const own=new Float32Array(per*3);
  h.near=new Int32Array(3*h.count);h.share=new Float32Array(3*h.count);
  for(let s=0;s<h.count;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/h.count*area.total)],rnd),q=r.at.map(x=>Math.floor(x/cell));
    plant(h,s,r);
    grow(r,rnd,own,0);
    const best=[[9,0],[9,0],[9,0]];
    for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)for(const i of grid.get(key(q[0]+x,q[1]+y,q[2]+z))??[]) {
      const a=lead[i].at,l=Math.hypot(a[0]-r.at[0],a[1]-r.at[1],a[2]-r.at[2]);
      if(l<best[2][0]&&!best.some(b=>b[1]===i&&b[0]<9)){best[2]=[l,i];best.sort((u,v)=>u[0]-v[0]);}
    }
    let all=0;
    for(let k=0;k<3;k++){const w=best[k][0]<9?1/(1e-6+best[k][0]**2):0;h.near[3*s+k]=best[k][1];h.share[3*s+k]=w;all+=w;}
    for(let k=0;k<3;k++)h.share[3*s+k]=all?h.share[3*s+k]/all:k?0:1;
    const i=best[0][1],a=lead[i].at,gather=best[0][0]<9?(.62+.36*rnd())*(1-.30*mess*rnd()):0,off=[0,1,2].map(k=>r.at[k]-a[k]);
    const edge=g.kind(g.ix[3*r.t],KIND.scalp),thick=.0000375*(.82+.36*rnd())*mix(.55,1,smooth(.1,.9,edge)),stray=rnd()<.05*mess?1:0,curl=[rnd()*6.283,rnd()*6.283],amp=mess*(.0005+.0011*rnd()+.004*stray*rnd());
    for(let j=0;j<per;j++) {
      const x=j/(per-1),o=4*(s*per+j),b=3*(i*per+j),w=gather*(1-stray)*smooth(.05,.95,x);
      for(let k=0;k<3;k++) {
        const led=lines[b+k]+off[k]*mix(1,.28,x);
        h.points[o+k]=mix(own[3*j+k],led,w)+amp*x*Math.sin(curl[k%2]+k*2.1+x*(5+k));
      }
      h.points[o+3]=thick*mix(1,.72,x*x);
    }
  }
  // How it swings: beats a second at the root and at the tip, how well it keeps
  // its bends, how much the air holds it, and seconds to settle in wind.
  h.lead={count:c.clumps,per,points:lines,how:[...c.swing,0].slice(0,6),solids:feel,mid:g.mid,wide:g.wide,high:g.high,skull:g.skull};
  return h;
}
function brows(model,{seed=3,thick=1}={}) {
  const g=ground(model),rnd=random(seed),area=field(g,i=>g.kind(i,KIND.brow)),n=Math.round(1150*thick),h=set(g,n,7);
  // The brow's own line, found from the skin it grows on.
  let lo=9,hi=-9;
  for(let i=0;i<g.p.length/3;i++)if(g.kind(i,KIND.brow)>.5){lo=Math.min(lo,Math.abs(g.p[3*i]));hi=Math.max(hi,Math.abs(g.p[3*i]));}
  const bins=24,mean=new Float64Array(bins),many=new Float64Array(bins);
  for(let i=0;i<g.p.length/3;i++)if(g.kind(i,KIND.brow)>.5){const b=clamp(Math.floor((Math.abs(g.p[3*i])-lo)/(hi-lo)*bins),0,bins-1);mean[b]+=g.p[3*i+1];many[b]++;}
  const line=b=>mean[clamp(b,0,bins-1)]/Math.max(1,many[clamp(b,0,bins-1)]);
  for(let s=0;s<n;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/n*area.total)],rnd),side=Math.sign(r.at[0]),x=clamp((Math.abs(r.at[0])-lo)/(hi-lo),0,1);
    const b=Math.floor(x*bins),above=(r.at[1]-line(b))/.005;
    // Up at the nose, outward along the middle, down at the tail. Hairs from
    // above and below lean toward the line between them.
    const rise=mix(1.25,-.25,smooth(0,.55,x))-.55*clamp(above,-1,1)*smooth(.08,.4,x)+.35*(rnd()-.5);
    const lie=flat([side*mix(.45,1,smooth(0,.25,x)),rise,0],r.up);
    short(h,s,r,{lie,lift:mix(.16,.26,x)+.18*rnd(),long:mix(.0076,.0058,x)*(.5+.6*rnd()),thick:.000034*(.8+.4*rnd()),bend:.55,tip:.18});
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
function lashes(model,{seed=5,long=1}={}) {
  const g=ground(model),rnd=random(seed),lids=model.extras?.lids;
  if(!lids)return null;
  const many=[135,70],h=set(g,2*(many[0]+many[1]),9);
  let s=0;
  for(const side of ['L','R'])for(let k=0;k<2;k++) {
    const {edge,way}=lids[side][k],mid=edge[edge.length>>1],close=[];
    for(let t=0;t<g.ix.length/3;t++){const i=g.ix[3*t];if(Math.hypot(g.p[3*i]-mid[0],g.p[3*i+1]-mid[1],g.p[3*i+2]-mid[2])<.022)close.push(t);}
    const out=side==='L'?1:-1;
    let group=0,lean=[0,0];
    for(let j=0;j<many[k];j++,s++) {
      if(group--<=0){group=1+Math.floor(3*rnd());lean=[rnd()-.5,rnd()-.5];}
      const u=(j+.8*rnd())/many[k]*.90,x=u*(edge.length-1),i=Math.floor(x),f=x-i,i2=Math.min(edge.length-1,i+1);
      const at=edge[i].map((a,c)=>mix(a,edge[i2][c],f)),up=unit(way[i].map((a,c)=>mix(a,way[i2][c],f)));
      // Two or three rows, a little in front of the edge.
      for(let c=0;c<3;c++)at[c]+=up[c]*-.0001+(k?-1:1)*(c===1?.00035*rnd():0);
      const t=nearest(g,at,close),a=[0,1,2].map(c=>g.p[3*g.ix[3*t]+c]),e1=[0,1,2].map(c=>g.p[3*g.ix[3*t+1]+c]-a[c]),e2=[0,1,2].map(c=>g.p[3*g.ix[3*t+2]+c]-a[c]);
      const q=at.map((v,c)=>v-a[c]),d11=dot(e1,e1),d12=dot(e1,e2),d22=dot(e2,e2),q1=dot(q,e1),q2=dot(q,e2),det=d11*d22-d12*d12||1e-20;
      h.tri[s]=t;h.spot[2*s]=clamp((d22*q1-d12*q2)/det,0,1);h.spot[2*s+1]=clamp((d11*q2-d12*q1)/det,0,1);
      // Inner lashes lean to the nose, outer ones to the temple, all curl away.
      const fan=mix(.95,-.55,u/.90)*out,length=(k?.0058:.0094)*long*mix(1,.62,smooth(.45,1,u/.90))*mix(.72,1,smooth(0,.14,u))*(.72+.4*rnd());
      let d=unit([fan*.55+.16*lean[0],k?-.42:-.10+.14*lean[1],1]),p=at.slice();
      const bend=unit([fan*.45,k?-.15:1,.35]),thick=.000050*(.8+.35*rnd())*(k?.72:1);
      for(let m=0;m<h.per;m++) {
        const y=m/(h.per-1),o=4*(s*h.per+m);
        h.points[o]=p[0];h.points[o+1]=p[1];h.points[o+2]=p[2];h.points[o+3]=thick*mix(1,.12,y**1.5);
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
function down(model,{seed=13}={}) {
  const g=ground(model),rnd=random(seed),face=i=>Math.max(0,1-g.kind(i,KIND.lips)-g.kind(i,KIND.wet)-g.kind(i,KIND.scalp));
  const area=field(g,face,i=>g.p[3*i+1]>g.mid[1]-.20),n=26000,h=set(g,n,4);
  for(let s=0;s<n;s++) {
    const r=root(g,area.list[find(area.sums,(s+rnd())/n*area.total)],rnd),side=Math.sign(r.at[0])||1;
    short(h,s,r,{lie:flat([side*.7+.4*wave(r.at,.02,seed),-1,-.1],r.up),lift:.35+.4*rnd(),long:.0005+.0012*rnd()**2,thick:.0000085*(.7+.6*rnd()),bend:.4,tip:.3});
  }
  return h;
}
module.exports={head,brows,lashes,beard,down,pigment,cuts:Object.keys(CUTS)};
