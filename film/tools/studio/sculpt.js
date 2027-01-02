// Clay under the hand. A surface of triangles that is pulled, raised, cut and smoothed by
// strokes, and the strokes themselves as text that can be changed later.
//
// The same file runs in Node and in a browser page. It uses only + - * / and the square root,
// because every computer gives the same bits for those. So the strokes of a file always make
// exactly the same surface, wherever they are worked out.
//
// Lengths are metres inside and millimetres in a stroke. Distances run along the surface, so a
// brush on the upper lip does not reach the lower one. They are found by unfolding triangle
// after triangle (the idea of Novotni and Klein, "Computing geodesic distances on triangular
// meshes", 2002). Smoothing gives back the volume it took. Written from the papers.
(function(root,make){const api=make();if(typeof module==='object'&&module.exports)module.exports=api;else root.EidSculpt=api;})(globalThis,function(){
'use strict';
const BRUSHES={
  grab:'takes hold of a region and moves it with the hand',
  draw:'raises the surface along the way the region faces',
  dig:'the opposite of draw',
  inflate:'raises every point along its own way out',
  smooth:'evens the surface and keeps its volume',
  flatten:'brings the region onto one plane',
  pinch:'draws the surface together toward the line of the hand',
  crease:'cuts a sharp line and draws its sides together',
  mask:'protects the region from all later strokes',
  unmask:'takes the protection away',
  fine:'makes the net finer, until its edges are as short as the strength says'};
const SHELVES=512,um=x=>Math.round(x*1e6),clamp=(x,a,b)=>x<a?a:x>b?b:x;
const grown=(a,n)=>{const b=new a.constructor(n);b.set(a);return b;};
// How much of a stroke arrives at a part x of its radius. hard: how far the full strength goes.
function falloff(x,hard){if(x>=1)return 0;const a=hard*.85,t=x<=a?0:(x-a)/(1-a),q=1-t*t;return q*q;}
function check(s){
  if(!Object.hasOwn(BRUSHES,s.brush))throw Error('Unknown brush "'+s.brush+'". Try '+Object.keys(BRUSHES).join(', '));
  const need=(v,a,b,what)=>{if(!(typeof v==='number'&&v>=a&&v<=b))throw Error(what+' of '+s.brush+' must be in '+a+'..'+b);};
  need(s.radius,.05,100000,'Radius in millimetres');
  const soft=s.brush==='mask'||s.brush==='unmask';
  need(s.strength,soft||s.brush==='grab'?0:.0001,soft||s.brush==='grab'?1:10000,'Strength');need(s.hard,0,1,'Hardness');
  return s;
}
class Clay{
  // p: places. t: triangles. n: their normals, when sharp edges are to stay sharp. base: the
  // places that strokes are written down in, when p has been shaped before, as by form().
  constructor({p,t,n,base,mirror=false}){
    if(!(p instanceof Float32Array)||p.length%3||!p.length)throw Error('Clay needs its places as a Float32Array');
    if(base&&base.length!==p.length)throw Error('The places before and after must be equally many');
    this.mirror=!!mirror;this.strokes=[];this.past=[];this.future=[];this.stroke=null;this.fixed=0;
    this.raw=p.length/3;this.R=Uint32Array.from(t);this.parents=new Int32Array(0);this.first=this.raw;
    this.join(p,base,n);this.net();this.turnAll();this.n0=n?Float32Array.from(n):null;this.N0=n?this.N.slice():null;
    this.mask=new Float32Array(this.n);this.work();this.sort();
  }
  // Points on the same spot are one point to the hand, or the skin would open at its seams.
  join(p,base,n){
    const raw=this.raw,of=this.of=new Int32Array(raw),at=base||p;let size=1,lo=Infinity,hi=-Infinity;while(size<raw*2)size*=2;for(let i=0;i<at.length;i++){if(!Number.isFinite(at[i]))throw Error('Clay needs finite places');if(at[i]<lo)lo=at[i];if(at[i]>hi)hi=at[i];}
    // Where a round shape closes, its two ends differ by the last bits. A millionth of the size is the same spot.
    const head=new Int32Array(size).fill(-1),next=new Int32Array(raw),from=new Int32Array(raw),e=Math.max(1e-12,(hi-lo)*1e-6),c=4*e;let m=0;
    for(let i=0;i<raw;i++){
      const x=at[3*i],y=at[3*i+1],z=at[3*i+2],x0=Math.floor((x-e)/c),x1=Math.floor((x+e)/c),y0=Math.floor((y-e)/c),y1=Math.floor((y+e)/c),z0=Math.floor((z-e)/c),z1=Math.floor((z+e)/c);let found=-1;
      for(let a=x0;a<=x1;a++)for(let b=y0;b<=y1;b++)for(let d=z0;d<=z1;d++){let h=Math.imul(a,73856093)^Math.imul(b,19349663)^Math.imul(d,83492791);h=(h^h>>>13)&size-1;for(let k=head[h];k>=0;k=next[k]){const j=3*from[k];if(Math.abs(at[j]-x)<=e&&Math.abs(at[j+1]-y)<=e&&Math.abs(at[j+2]-z)<=e&&(found<0||k<found))found=k;}}
      if(found<0){found=m++;from[found]=i;let h=Math.imul(Math.floor(x/c),73856093)^Math.imul(Math.floor(y/c),19349663)^Math.imul(Math.floor(z/c),83492791);h=(h^h>>>13)&size-1;next[found]=head[h];head[h]=found;}
      of[i]=found;
    }
    this.n=m;this.P=new Float32Array(3*m);this.B=base?new Float32Array(3*m):null;
    for(let k=0;k<m;k++)for(let c=0;c<3;c++){this.P[3*k+c]=p[3*from[k]+c];if(base)this.B[3*k+c]=base[3*from[k]+c];}
    this.F0=base?this.P.slice():null;this.backs();
  }
  // Which points of the model stand on a point of the clay.
  backs(){
    const s=this.rs=new Int32Array(this.n+1),l=this.rl=new Int32Array(this.raw);
    for(let i=0;i<this.raw;i++)s[this.of[i]+1]++;for(let i=0;i<this.n;i++)s[i+1]+=s[i];const at=s.slice();for(let i=0;i<this.raw;i++)l[at[this.of[i]]++]=i;
  }
  // The triangles around each point.
  net(){
    const m=this.R.length,T=this.T=new Uint32Array(m);for(let i=0;i<m;i++){if(this.R[i]>=this.raw)throw Error('A triangle names a point that is not there');T[i]=this.of[this.R[i]];}
    const s=this.vs=new Int32Array(this.n+1),l=this.vt=new Int32Array(m),flat=i=>T[i]===T[i+1]||T[i+1]===T[i+2]||T[i]===T[i+2];
    for(let i=0;i<m;i+=3)if(!flat(i))for(let c=0;c<3;c++)s[T[i+c]+1]++;
    for(let i=0;i<this.n;i++)s[i+1]+=s[i];const at=s.slice();for(let i=0;i<m;i+=3)if(!flat(i))for(let c=0;c<3;c++)l[at[T[i+c]]++]=i;
    // A point at an open edge has one triangle more than it has pairs of neighbours.
    this.rim=new Uint8Array(this.n);
    for(let v=0;v<this.n;v++){let sum=0;for(let k=s[v];k<s[v+1];k++){const i=l[k];for(let c=0;c<3;c++)if(T[i+c]===v){const a=T[i+(c+1)%3],b=T[i+(c+2)%3];sum=sum+Math.imul(a+1,2654435761|0)-Math.imul(b+1,2654435761|0)|0;}}if(sum)this.rim[v]=1;}
  }
  turn(v){
    const {P,T,vs,vt}=this;let x=0,y=0,z=0;
    for(let k=vs[v];k<vs[v+1];k++){const i=vt[k],a=3*T[i],b=3*T[i+1],c=3*T[i+2],ax=P[b]-P[a],ay=P[b+1]-P[a+1],az=P[b+2]-P[a+2],bx=P[c]-P[a],by=P[c+1]-P[a+1],bz=P[c+2]-P[a+2];x+=ay*bz-az*by;y+=az*bx-ax*bz;z+=ax*by-ay*bx;}
    const l=Math.sqrt(x*x+y*y+z*z)||1;this.N[3*v]=x/l;this.N[3*v+1]=y/l;this.N[3*v+2]=z/l;
  }
  turnAll(){this.N=new Float32Array(3*this.n);for(let v=0;v<this.n;v++)this.turn(v);}
  // Room to work in, as large as the clay.
  work(){
    const n=this.n;this.D=new Float32Array(n);this.seen=new Int32Array(n);this.turnNo=0;this.done=new Uint8Array(n);
    this.shelf=new Int32Array(SHELVES+1);this.wv=new Int32Array(4096);this.wn=new Int32Array(4096);this.list=new Int32Array(n);this.W=new Float32Array(n);
    this.F=new Float32Array(3*n);this.held=new Int32Array(n);this.heldNo=0;this.touched=new Int32Array(n);this.many=0;
    this.U=new Float32Array(n);this.V=new Float32Array(3*n);this.K=new Float32Array(n);this.S=new Float32Array(3*n);this.G=new Float32Array(3*n);
    this.say=new Int32Array(n);this.sayNo=0;this.told=new Int32Array(n);this.oi=new Int32Array(this.raw);this.op=new Float32Array(3*this.raw);this.on=new Float32Array(3*this.raw);
  }
  // A grid of cells in which points are found by their place.
  sort(){
    this.stale=false;
    let sum=0,k=0;for(let i=0;i<this.T.length;i+=3*Math.max(1,Math.floor(this.T.length/3/4000))){const a=3*this.T[i],b=3*this.T[i+1];const x=this.P[a]-this.P[b],y=this.P[a+1]-this.P[b+1],z=this.P[a+2]-this.P[b+2];sum+=Math.sqrt(x*x+y*y+z*z);k++;}
    this.cell=Math.max(1e-6,3*sum/Math.max(1,k));let size=1;while(size<this.n)size*=2;this.gs=size-1;this.gh=new Int32Array(size).fill(-1);this.gn=new Int32Array(this.n);this.gp=new Int32Array(this.n);this.gc=new Int32Array(this.n);
    for(let v=0;v<this.n;v++)this.put(v,this.bin(this.P[3*v],this.P[3*v+1],this.P[3*v+2]));
  }
  hash(x,y,z){const h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791);return (h^h>>>15)&this.gs;}
  bin(x,y,z){const c=this.cell;return this.hash(Math.floor(x/c),Math.floor(y/c),Math.floor(z/c));}
  put(v,h){const a=this.gh[h];this.gn[v]=a;this.gp[v]=-1;if(a>=0)this.gp[a]=v;this.gh[h]=v;this.gc[v]=h;}
  shift(v){if(this.stale)return;const h=this.bin(this.P[3*v],this.P[3*v+1],this.P[3*v+2]),o=this.gc[v];if(h===o)return;const a=this.gp[v],b=this.gn[v];if(a>=0)this.gn[a]=b;else this.gh[o]=b;if(b>=0)this.gp[b]=a;this.put(v,h);}
  // The nearest point to a place. With a normal, one that faces the same way is preferred: an
  // ear is thin, and the hand means the side that it sees. lean: what the wrong way costs.
  near(x,y,z,nx=0,ny=0,nz=0,lean=0,P=this.P,N=this.N){
    if(this.stale)this.sort();const c=this.cell,{gh,gn}=this,ix=Math.floor(x/c),iy=Math.floor(y/c),iz=Math.floor(z/c);let best=-1,cost=Infinity;
    for(let s=0;s<400;s++){
      if(best>=0&&(s-1)*c>0&&((s-1)*c)*((s-1)*c)>cost)break;
      // Far from everything, all points are asked at once.
      if(s>12){for(let v=0;v<this.n;v++){const a=P[3*v]-x,b=P[3*v+1]-y,d=P[3*v+2]-z,l=a*a+b*b+d*d+(1-(N[3*v]*nx+N[3*v+1]*ny+N[3*v+2]*nz))*lean;if(l<cost){cost=l;best=v;}}break;}
      for(let i=-s;i<=s;i++)for(let j=-s;j<=s;j++){const inner=i>-s&&i<s&&j>-s&&j<s;for(let k=-s;k<=s;k+=inner&&s?2*s:1){
        for(let v=gh[this.hash(ix+i,iy+j,iz+k)];v>=0;v=gn[v]){const a=P[3*v]-x,b=P[3*v+1]-y,d=P[3*v+2]-z,l=a*a+b*b+d*d+(1-(N[3*v]*nx+N[3*v+1]*ny+N[3*v+2]*nz))*lean;if(l<cost||l===cost&&v<best){cost=l;best=v;}}}}
    }
    return best;
  }
  // Strokes are written down in the places the model had before any form() shaped it, so that
  // they stay on the nose when the face gets longer.
  turnTo(x,y,z,A,B){
    const C=this.cell;this.maps??=new Map();if(!this.maps.has(A))this.maps.set(A,new Grid(A,this.n,C));
    const v=this.maps.get(A).near(x,y,z),{T,vs,vt}=this;let w=0,a=0,b=0,c=0;const e=C*C*.01,add=u=>{const p=A[3*u]-x,q=A[3*u+1]-y,r=A[3*u+2]-z,k=1/(p*p+q*q+r*r+e);w+=k;a+=k*(B[3*u]-A[3*u]);b+=k*(B[3*u+1]-A[3*u+1]);c+=k*(B[3*u+2]-A[3*u+2]);};
    add(v);for(let k=vs[v];k<vs[v+1];k++){const i=vt[k];for(let j=0;j<3;j++)if(T[i+j]!==v)add(T[i+j]);}
    return [x+a/w,y+b/w,z+c/w];
  }
  // Gives the strokes the shape that form() made. Changing it works all strokes out again.
  reform(p){
    if(!this.B)throw Error('This clay was made without the places before its forms');
    if(this.stroke)this.finish();const keep=this.strokes;this.future=[];
    if(keep.length||this.lift){
      this.lift=null;if(this.fixed){this.restore(this.keep0);this.whole=false;this.fixed=0;this.past=[];}while(this.past.length)this.back();this.strokes=[];this.many=0;
      // Undoing brings back the places of before. They are laid anew here.
      for(let v=0;v<this.n;v++)this.P[3*v]=NaN;
    }
    const {P,F0,say,told,T,vs,vt,rs,rl}=this,no=++this.sayNo;let m=0;
    for(let v=0;v<this.n;v++){const i=3*rl[rs[v]],o=3*v;if(P[o]!==p[i]||P[o+1]!==p[i+1]||P[o+2]!==p[i+2]){P[o]=F0[o]=p[i];P[o+1]=F0[o+1]=p[i+1];P[o+2]=F0[o+2]=p[i+2];say[v]=no;told[m++]=v;}}
    const inner=m;for(let k=0;k<inner;k++){const v=told[k];for(let j=vs[v];j<vs[v+1];j++){const t=vt[j];for(let c=0;c<3;c++){const u=T[t+c];if(say[u]!==no){say[u]=no;told[m++]=u;}}}}
    for(let k=0;k<m;k++)this.turn(told[k]);
    if(m){this.stale=true;this.A=this.Q=null;this.stillOf=-1;this.maps?.delete(F0);this.N0=null;this.keep0=null;}
    if(keep.length){this.replay(keep);return this.everything();}
    return this.give(told,m);
  }
  // The same for a moment, while a slider moves: what the strokes did stays as it lies.
  ride(p){
    if(!this.lift){this.lift=new Float32Array(this.P.length);for(let i=0;i<this.lift.length;i++)this.lift[i]=this.P[i]-this.F0[i];}
    const first=p.length/3,all=this.raw>first?grown(p,3*this.raw):p;for(let i=first;i<this.raw;i++){const o=2*(i-first),a=3*this.parents[o],b=3*this.parents[o+1];for(let c=0;c<3;c++)all[3*i+c]=.5*(all[a+c]+all[b+c]);}
    for(let v=0;v<this.n;v++){const i=3*this.rl[this.rs[v]];for(let c=0;c<3;c++)this.P[3*v+c]=all[i+c]+this.lift[3*v+c];}this.turnAll();
  }
  // All points within r of a place, by the way along the surface. They are in list, their
  // distances in D. P: the surface that is asked.
  region(seed,x,y,z,r,P){
    const {D,seen,done,T,vs,vt,list,shelf}=this,no=++this.turnNo,step=SHELVES/r;let m=0,many=0,now=0;shelf.fill(-1);
    // Points wait on shelves by their distance. The nearest shelf is emptied first.
    const ask=(v,d)=>{
      if(d>=r)return;if(seen[v]!==no){seen[v]=no;done[v]=0;}else if(done[v]||D[v]<=d)return;D[v]=d;
      if(many===this.wv.length){this.wv=grown(this.wv,2*many);this.wn=grown(this.wn,2*many);}let k=(d*step)|0;if(k<now)k=now;this.wv[many]=v;this.wn[many]=shelf[k];shelf[k]=many++;
    };
    const far=v=>{const a=P[3*v]-x,b=P[3*v+1]-y,c=P[3*v+2]-z;return Math.sqrt(a*a+b*b+c*c);};
    // Right around the hand the distance is the straight one, so nothing jumps from point to point.
    ask(seed,far(seed));for(let k=vs[seed];k<vs[seed+1];k++){const i=vt[k];for(let c=0;c<3;c++)ask(T[i+c],far(T[i+c]));}
    for(;now<SHELVES;now++)while(shelf[now]>=0){
      const e=shelf[now],v=this.wv[e];shelf[now]=this.wn[e];if(done[v])continue;done[v]=1;list[m++]=v;const dv=D[v];
      for(let k=vs[v];k<vs[v+1];k++){
        const i=vt[k];let a=T[i],b=T[i+1];if(a===v)a=T[i+2];else if(b===v)b=T[i+2];
        const ka=seen[a]===no&&done[a]===1,kb=seen[b]===no&&done[b]===1;if(ka&&kb)continue;
        if(ka)ask(b,this.unfold(P,v,a,b,dv,D[a]));else if(kb)ask(a,this.unfold(P,v,b,a,dv,D[b]));
        else{ask(a,dv+this.gap(P,v,a));ask(b,dv+this.gap(P,v,b));}
      }
    }
    return this.size=m;
  }
  // What lies close under the region goes along, such as the inner side of a nostril or of a lip.
  // It hangs on the skin above it. Left behind, it would come through. The other lip lies beside
  // the region, not under it, and stays. A is the surface, Q its ways out.
  lining(m,x,y,z,r,A,Q){
    const {list,D,seen,done}=this,no=this.turnNo,thick=Math.min(.014,.9*r),c=this.cell,own=new Float32Array(3*m);for(let k=0;k<m;k++){const i=3*list[k];own[3*k]=A[i];own[3*k+1]=A[i+1];own[3*k+2]=A[i+2];}
    const grid=new Grid(own,m,Math.max(c,.0015)),all=m,R=r+thick,a0=Math.floor((x-R)/c),a1=Math.floor((x+R)/c),b0=Math.floor((y-R)/c),b1=Math.floor((y+R)/c),c0=Math.floor((z-R)/c),c1=Math.floor((z+R)/c);
    const look=v=>{
      if(seen[v]===no)return;const i=3*v,px=A[i],py=A[i+1],pz=A[i+2];if((px-x)*(px-x)+(py-y)*(py-y)+(pz-z)*(pz-z)>R*R)return;seen[v]=no;done[v]=2;
      const k=grid.near(px,py,pz,null,thick);if(k<0)return;const o=3*list[k],ex=A[o]-px,ey=A[o+1]-py,ez=A[o+2]-pz,d=ex*Q[o]+ey*Q[o+1]+ez*Q[o+2];
      if(!(d>0)||Q[i]*Q[o]+Q[i+1]*Q[o+1]+Q[i+2]*Q[o+2]>.35)return;const l=ex*ex+ey*ey+ez*ez;if(d*d<.3*l)return;
      const far=D[list[k]]+Math.max(0,Math.sqrt(l)-.005)*r/.012;if(far<r){D[v]=far;list[m++]=v;}
    };
    if((a1-a0+1)*(b1-b0+1)*(c1-c0+1)>200000)for(let v=0;v<this.n;v++)look(v);
    else for(let i=a0;i<=a1;i++)for(let j=b0;j<=b1;j++)for(let k=c0;k<=c1;k++)for(let v=this.gh[this.hash(i,j,k)];v>=0;v=this.gn[v])look(v);
    return m;
  }
  gap(P,u,v){const a=P[3*u]-P[3*v],b=P[3*u+1]-P[3*v+1],c=P[3*u+2]-P[3*v+2];return Math.sqrt(a*a+b*b+c*c);}
  // How far v is, when u and w of its triangle are known: the source is laid into their plane.
  unfold(P,u,w,v,du,dw){
    const ex=P[3*w]-P[3*u],ey=P[3*w+1]-P[3*u+1],ez=P[3*w+2]-P[3*u+2],fx=P[3*v]-P[3*u],fy=P[3*v+1]-P[3*u+1],fz=P[3*v+2]-P[3*u+2];
    const L=Math.sqrt(ex*ex+ey*ey+ez*ez),uv=Math.sqrt(fx*fx+fy*fy+fz*fz),least=Math.min(du+uv,dw+this.gap(P,w,v));if(L<1e-12)return least;
    const vx=(ex*fx+ey*fy+ez*fz)/L,vy=Math.sqrt(Math.max(0,uv*uv-vx*vx)),sx=(du*du-dw*dw+L*L)/(2*L),sy=Math.sqrt(Math.max(0,du*du-sx*sx));
    const all=vy+sy;if(all<1e-12)return least;const cross=sx+(vx-sx)*sy/all;if(cross<0||cross>L)return least;
    return Math.min(least,Math.sqrt((vx-sx)*(vx-sx)+all*all));
  }
  // ---- One stroke ----
  // brush: {brush,radius,strength,hard,mirror}. Radius and strength are millimetres.
  start(brush){
    if(this.stroke)this.finish();
    const s=this.stroke=check({brush:brush.brush,radius:+brush.radius,strength:brush.strength===undefined?1:+brush.strength,hard:brush.hard===undefined?.2:+brush.hard,mirror:brush.mirror===undefined?this.mirror:!!brush.mirror,path:[]});
    this.future=[];this.begin(s);return s;
  }
  begin(s){
    if(++this.heldNo>2e9){this.held.fill(0);this.heldNo=1;}this.many=0;this.sides=[];this.last=null;this.before=null;this.lines=[];
    if(s.brush==='fine')this.before=this.keepAll();
    s.r=s.radius/1000;s.k=s.strength/1000;
  }
  // Remembers where a point was before this stroke.
  hold(v){
    if(this.held[v]===this.heldNo)return;this.held[v]=this.heldNo;this.touched[this.many++]=v;
    const i=3*v;this.F[i]=this.P[i];this.F[i+1]=this.P[i+1];this.F[i+2]=this.P[i+2];this.K[v]=this.mask[v];this.U[v]=0;this.V[i]=this.V[i+1]=this.V[i+2]=0;this.G[i]=this.G[i+1]=this.G[i+2]=0;
  }
  // place: where the hand is, in the places of the model. normal: which way the surface faces
  // there. move: for grab, how far the hand has gone since the stroke began. In metres.
  dab(place,normal=[0,0,0],move=null){
    for(const v of [...place,...normal])if(!Number.isFinite(v))throw Error('A stroke needs plain numbers');
    return this.dabAt(this.note(place,normal),move);
  }
  // The same with a place that note() has written down already.
  dabAt(note,move=null){
    const s=this.stroke;if(!s)throw Error('Call start first');if(move&&!move.every(Number.isFinite))throw Error('A stroke needs plain numbers');
    if(s.brush==='grab'){
      // The region is taken once. Only how far the hand has gone by now counts.
      if(!s.path.length)s.path.push(note);const m=move||[0,0,0];s.path.length=1;s.path.push([um(m[0]),um(m[1]),um(m[2])]);
      this.step(s,1);return this.report();
    }
    // A place so near the last one that it would change nothing is not written down at all.
    s.path.push(note);if(!this.step(s,s.path.length-1)){s.path.pop();return this.give(this.told,0);}return this.report();
  }
  // A place as it stands in the file: whole micrometres, and normals in thousandths.
  note(p,n){const q=this.B?this.turnTo(p[0],p[1],p[2],this.F0,this.B):p;return [um(q[0]),um(q[1]),um(q[2]),Math.round(n[0]*1000),Math.round(n[1]*1000),Math.round(n[2]*1000)];}
  // The same place on the shaped model.
  real(q,flip){const x=(flip?-q[0]:q[0])*1e-6,y=q[1]*1e-6,z=q[2]*1e-6;return this.B?this.turnTo(x,y,z,this.B,this.F0):[x,y,z];}
  // Works out one point of the path. The same lines run while the hand moves and when a file is read.
  step(s,i){
    if(s.brush==='grab'){if(i>0){if(!this.sides.length)this.take(s);this.pull(s,s.path[i]);}return true;}
    const flips=s.mirror?[false,true]:[false],q=s.path[i],was=this.last;
    // Between two places the hand went straight. A quick hand leaves no gaps.
    const gap=was?Math.sqrt((q[0]-was[0])*(q[0]-was[0])+(q[1]-was[1])*(q[1]-was[1])+(q[2]-was[2])*(q[2]-was[2]))*1e-6:0,every=s.r*(s.brush==='crease'?.08:s.brush==='smooth'?.5:s.brush==='fine'?.6:.2),n=was?Math.min(400,Math.max(1,Math.ceil(gap/every))):1;
    if(was&&s.brush!=='smooth'&&gap<s.r*(s.brush==='crease'?.05:.12))return false;this.last=q;
    for(let k=1;k<=n;k++){const at=was?q.map((v,c)=>was[c]+(v-was[c])*k/n):q;for(const f of flips)this.touch(s,at,f);}
    return true;
  }
  touch(s,q,flip){
    const [x,y,z]=this.real(q,flip);let nx=(flip?-q[3]:q[3])/1000,ny=q[4]/1000,nz=q[5]/1000;const r=s.r,{D,W,list,N,F,V,U,G,mask}=this,brush=s.brush;
    if(brush==='fine')return this.finer(s,this.near(x,y,z,nx,ny,nz,nx||ny||nz?r*r*.06:0),x,y,z);
    // All of a stroke looks at the surface as it was when it began, so it does not matter how
    // often the window asks in between. Only smoothing looks at it as it is.
    const P=this.P,still=this.still(),now=brush==='smooth',seed=this.near(x,y,z,nx,ny,nz,nx||ny||nz?r*r*.06:0,still,this.Q);
    const A=now?P:still,skin=this.region(seed,x,y,z,r,A);if(!skin)return;const m=brush==='dig'?this.lining(skin,x,y,z,r,A,this.Q):skin;
    for(let k=0;k<m;k++){const v=list[k];this.hold(v);const e=D[v]/r;W[v]=brush==='crease'?(1-e)*(1-e):falloff(e,s.hard);}
    if(brush==='mask'){for(let k=0;k<m;k++){const v=list[k];const w=W[v]*s.strength;if(w>mask[v])mask[v]=w;}return;}
    if(brush==='unmask'){for(let k=0;k<m;k++){const v=list[k];const w=1-W[v]*s.strength;if(w<mask[v])mask[v]=w;}return;}
    if(now)return this.even(s,m);
    // Where the region faces, and its middle.
    let ax=0,ay=0,az=0,cx=0,cy=0,cz=0,all=0;const B=this.ways();
    for(let k=0;k<skin;k++){const v=list[k],w=W[v],i=3*v;ax+=w*B[i];ay+=w*B[i+1];az+=w*B[i+2];cx+=w*A[i];cy+=w*A[i+1];cz+=w*A[i+2];all+=w;}
    const l=Math.sqrt(ax*ax+ay*ay+az*az)||1;ax/=l;ay/=l;az/=l;if(!(all>0))return;cx/=all;cy/=all;cz/=all;
    for(let k=0;k<m;k++){
      const v=list[k],i=3*v,w=W[v];if(!(w>0))continue;
      if(brush==='draw'||brush==='dig'){V[i]+=w*ax;V[i+1]+=w*ay;V[i+2]+=w*az;if(w>U[v])U[v]=w;}
      else if(brush==='inflate'){if(w>U[v])U[v]=w;}
      else if(w>U[v]){
        U[v]=w;
        if(brush==='flatten'){const d=(A[i]-cx)*ax+(A[i+1]-cy)*ay+(A[i+2]-cz)*az;V[i]=-d*ax;V[i+1]=-d*ay;V[i+2]=-d*az;}
        else{const qx=x-A[i],qy=y-A[i+1],qz=z-A[i+2],d=qx*ax+qy*ay+qz*az;V[i]=qx-d*ax;V[i+1]=qy-d*ay;V[i+2]=qz-d*az;G[i]=ax;G[i+1]=ay;G[i+2]=az;}
      }
    }
    for(let k=0;k<m;k++){
      const v=list[k],i=3*v,w=U[v],free=1-mask[v];if(!(w>0)||!(free>0))continue;let a,b,c;
      if(brush==='draw'||brush==='dig'){const d=Math.sqrt(V[i]*V[i]+V[i+1]*V[i+1]+V[i+2]*V[i+2])||1,f=(brush==='dig'?-1:1)*s.k*w/d;a=V[i]*f;b=V[i+1]*f;c=V[i+2]*f;}
      else if(brush==='inflate'){const f=s.k*w;a=B[i]*f;b=B[i+1]*f;c=B[i+2]*f;}
      else{
        const d=Math.sqrt(V[i]*V[i]+V[i+1]*V[i+1]+V[i+2]*V[i+2]);
        if(brush==='flatten'){const f=w*(d>s.k?s.k/d:1);a=V[i]*f;b=V[i+1]*f;c=V[i+2]*f;}
        else if(brush==='pinch'){const f=w*Math.min(.8,s.k/(d+1e-12));a=V[i]*f;b=V[i+1]*f;c=V[i+2]*f;}
        else{const f=Math.min(.35,.5*s.k/(d+1e-12))*w;a=V[i]*f-G[i]*s.k*w;b=V[i+1]*f-G[i+1]*s.k*w;c=V[i+2]*f-G[i+2]*s.k*w;}
      }
      P[i]=F[i]+a*free;P[i+1]=F[i+1]+b*free;P[i+2]=F[i+2]+c*free;
    }
  }
  // The surface and its ways out as they were when the stroke began.
  still(){
    if(this.stillOf!==this.heldNo){
      // Only what the last strokes changed is copied.
      if(!this.A||this.A.length!==this.P.length){this.A=this.P.slice();this.Q=this.N.slice();}
      else for(const v of this.fresh||[]){const i=3*v;this.A[i]=this.P[i];this.A[i+1]=this.P[i+1];this.A[i+2]=this.P[i+2];this.Q[i]=this.N[i];this.Q[i+1]=this.N[i+1];this.Q[i+2]=this.N[i+2];}
      this.fresh=[];this.stillOf=this.heldNo;
    }
    return this.A;
  }
  ways(){this.still();return this.Q;}
  take(s){
    const A=this.still(),q=s.path[0];
    for(const flip of s.mirror?[false,true]:[false]){
      const [x,y,z]=this.real(q,flip),nx=(flip?-q[3]:q[3])/1000,ny=q[4]/1000,nz=q[5]/1000,seed=this.near(x,y,z,nx,ny,nz,nx||ny||nz?s.r*s.r*.06:0,A,this.Q);
      const m=this.lining(this.region(seed,x,y,z,s.r,A),x,y,z,s.r,A,this.Q),ids=new Int32Array(m),w=new Float32Array(m);for(let k=0;k<m;k++){ids[k]=this.list[k];this.hold(ids[k]);w[k]=falloff(this.D[ids[k]]/s.r,s.hard);}
      this.sides.push({flip,ids,w});
    }
  }
  pull(s,q){
    const {P,F,V,U,mask}=this;for(let k=0;k<this.many;k++){const v=this.touched[k],i=3*v;U[v]=0;V[i]=V[i+1]=V[i+2]=0;}
    const x=q[0]*1e-6*s.strength,y=q[1]*1e-6*s.strength,z=q[2]*1e-6*s.strength;
    // Where the two hands of a mirrored stroke meet, they share the point between them.
    for(const {flip,ids,w} of this.sides)for(let k=0;k<ids.length;k++){const v=ids[k],i=3*v,e=w[k]*w[k];U[v]+=w[k];V[i]+=flip?-e*x:e*x;V[i+1]+=e*y;V[i+2]+=e*z;}
    for(let k=0;k<this.many;k++){const v=this.touched[k],i=3*v,f=U[v]>0?(1-mask[v])/U[v]:0;P[i]=F[i]+V[i]*f;P[i+1]=F[i+1]+V[i+1]*f;P[i+2]=F[i+2]+V[i+2]*f;}
  }
  // Smoothing takes the mean of the neighbours, mostly along the way out, and then gives the
  // region back exactly as much as it took.
  even(s,m){
    const {P,F,S,N,W,list,T,vs,vt,mask,rim}=this;let edge=0,many=0;
    for(let k=0;k<m;k+=Math.max(1,m>>5)){const v=list[k];if(vs[v]<vs[v+1]){const i=vt[vs[v]];edge+=this.gap(P,T[i],T[i+1]);many++;}}
    const rounds=clamp(Math.round(s.r/(edge/Math.max(1,many)||1)/6),1,5);
    // The ways out follow from the places alone, whoever asked for a picture in between.
    for(let k=0;k<m;k++)this.turn(list[k]);
    // The volume is measured from a place that does not move with the region.
    this.pin=P.slice(3*list[0],3*list[0]+3);const was=this.volume(m);
    for(let round=0;round<rounds;round++){
      for(let k=0;k<m;k++){
        const v=list[k],i=3*v,a=vs[v],b=vs[v+1];if(rim[v]||a===b){S[i]=S[i+1]=S[i+2]=0;continue;}let x=0,y=0,z=0;
        for(let j=a;j<b;j++){const t=vt[j];x+=P[3*T[t]]+P[3*T[t+1]]+P[3*T[t+2]];y+=P[3*T[t]+1]+P[3*T[t+1]+1]+P[3*T[t+2]+1];z+=P[3*T[t]+2]+P[3*T[t+1]+2]+P[3*T[t+2]+2];}
        const c=b-a,f=1/(2*c);x=(x-c*P[i])*f-P[i];y=(y-c*P[i+1])*f-P[i+1];z=(z-c*P[i+2])*f-P[i+2];
        const d=(x*N[i]+y*N[i+1]+z*N[i+2])*.75,w=.6*W[v]*(1-mask[v]);S[i]=w*(.25*x+d*N[i]);S[i+1]=w*(.25*y+d*N[i+1]);S[i+2]=w*(.25*z+d*N[i+2]);
      }
      for(let k=0;k<m;k++){const i=3*list[k];P[i]+=S[i];P[i+1]+=S[i+1];P[i+2]+=S[i+2];}
    }
    // No point goes further than the strength says.
    const far=s.k;for(let k=0;k<m;k++){const i=3*list[k],x=P[i]-F[i],y=P[i+1]-F[i+1],z=P[i+2]-F[i+2],l=Math.sqrt(x*x+y*y+z*z);if(l>far){const f=far/l;P[i]=F[i]+x*f;P[i+1]=F[i+1]+y*f;P[i+2]=F[i+2]+z*f;}}
    for(let turn=0;turn<2;turn++){
      const lost=this.volume(m)-was;let sum=0;
      for(let k=0;k<m;k++){const v=list[k],w=rim[v]?0:W[v]*(1-mask[v]);if(!(w>0))continue;let x=0,y=0,z=0;for(let j=vs[v];j<vs[v+1];j++){const t=vt[j],a=3*T[t],b=3*T[t+1],c=3*T[t+2],ax=P[b]-P[a],ay=P[b+1]-P[a+1],az=P[b+2]-P[a+2],bx=P[c]-P[a],by=P[c+1]-P[a+1],bz=P[c+2]-P[a+2];x+=ay*bz-az*by;y+=az*bx-ax*bz;z+=ax*by-ay*bx;}sum+=w*(x*N[3*v]+y*N[3*v+1]+z*N[3*v+2])/6;}
      if(!(sum>0))break;const h=-lost/sum;for(let k=0;k<m;k++){const v=list[k],i=3*v,w=rim[v]?0:W[v]*(1-mask[v]);P[i]+=h*w*N[i];P[i+1]+=h*w*N[i+1];P[i+2]+=h*w*N[i+2];}
    }
  }
  // Six times the volume between the region and one place, a sixth of it given back.
  volume(m){
    const {P,T,vs,vt,list}=this,no=++this.turnNo,tri=this.triSeen&&this.triSeen.length>=T.length/3?this.triSeen:this.triSeen=new Int32Array(T.length/3);const [x,y,z]=this.pin;let sum=0;
    for(let k=0;k<m;k++){const v=list[k];for(let j=vs[v];j<vs[v+1];j++){const t=vt[j];if(tri[t/3]===no)continue;tri[t/3]=no;const a=3*T[t],b=3*T[t+1],c=3*T[t+2],ax=P[a]-x,ay=P[a+1]-y,az=P[a+2]-z,bx=P[b]-x,by=P[b+1]-y,bz=P[b+2]-z,cx=P[c]-x,cy=P[c+1]-y,cz=P[c+2]-z;sum+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);}}
    return sum/6;
  }
  // The points that changed, their new places and their new normals. Made new at each call, and
  // good until the next one.
  report(){
    const {say,told,T,vs,vt,rs,rl}=this;if(this.whole){this.whole=false;return this.everything();}
    const no=++this.sayNo;let m=0;for(let k=0;k<this.many;k++){const v=this.touched[k];if(say[v]!==no){say[v]=no;told[m++]=v;}}
    const inner=m;for(let k=0;k<inner;k++){const v=told[k];for(let j=vs[v];j<vs[v+1];j++){const t=vt[j];for(let c=0;c<3;c++){const u=T[t+c];if(say[u]!==no){say[u]=no;told[m++]=u;}}}}
    for(let k=0;k<m;k++)this.turn(told[k]);
    return this.give(told,m);
  }
  give(told,m){
    const {rs,rl,P,N,N0,n0,oi,op,on}=this;let q=0;
    for(let k=0;k<m;k++){const v=told[k],i=3*v;for(let j=rs[v];j<rs[v+1];j++,q++){
      const u=rl[j],o=3*q;oi[q]=u;op[o]=P[i];op[o+1]=P[i+1];op[o+2]=P[i+2];let x=N[i],y=N[i+1],z=N[i+2];
      // A sharp edge has several normals on one spot. Each turns as the surface turns.
      if(n0){const w=3*u;x+=n0[w]-N0[i];y+=n0[w+1]-N0[i+1];z+=n0[w+2]-N0[i+2];const l=Math.sqrt(x*x+y*y+z*z)||1;x/=l;y/=l;z/=l;}
      on[o]=x;on[o+1]=y;on[o+2]=z;}}
    return {count:q,index:oi.subarray(0,q),p:op.subarray(0,3*q),n:on.subarray(0,3*q)};
  }
  everything(){this.whole=false;const all=new Int32Array(this.n);for(let i=0;i<all.length;i++)all[i]=i;return {...this.give(all,this.n),net:true,parents:this.parents,triangles:this.R};}
  // Ends the stroke. It comes back as data that JSON can hold, and as the last of strokes.
  finish(){
    const s=this.stroke;if(!s)return null;this.stroke=null;this.seal(s);
    const {r,k,...plain}=s;if(!plain.path.length){this.past.pop();return null;}this.strokes.push(plain);return plain;
  }
  // What undo needs, and what the next stroke must copy.
  seal(s){
    const ids=this.touched.slice(0,this.many),one={all:this.before};
    if(!this.before){one.ids=ids;one.p=new Float32Array(3*ids.length);one.mask=s.brush==='mask'||s.brush==='unmask'?new Float32Array(ids.length):null;for(let k=0;k<ids.length;k++){const v=ids[k];one.p.set(this.F.subarray(3*v,3*v+3),3*k);if(one.mask)one.mask[k]=this.K[v];}this.freshen(ids);}
    this.past.push(one);this.many=0;this.before=null;
  }
  // The grid and the copies follow only between strokes. Inside one they stand still.
  freshen(ids){for(const v of ids)this.shift(v);if(!this.fresh)return;const {T,vs,vt}=this;for(const v of ids){this.fresh.push(v);for(let j=vs[v];j<vs[v+1];j++){const t=vt[j];this.fresh.push(T[t],T[t+1],T[t+2]);}}}
  back(){
    const one=this.past.pop();if(one.all){this.restore(one.all);this.whole=false;return null;}
    if(++this.heldNo>2e9){this.held.fill(0);this.heldNo=1;}this.many=0;for(let k=0;k<one.ids.length;k++){const v=one.ids[k];this.P.set(one.p.subarray(3*k,3*k+3),3*v);if(one.mask)this.mask[v]=one.mask[k];this.touched[this.many++]=v;}
    this.freshen(one.ids);return one;
  }
  // Takes the last stroke away. Gives the points that changed, or null when there is none.
  undo(){if(this.stroke)this.finish();if(!this.strokes.length)return null;if(!this.past.length){const last=this.strokes.at(-1),r=this.replay(this.strokes.slice(0,-1));this.future=[last];return r;}this.future.push(this.strokes.pop());const r=this.back()?this.report():this.everything();this.many=0;return r;}
  redo(){const s=this.future.pop();if(!s)return null;const rest=this.future;this.apply([s]);this.future=rest;return this.last2;}
  // Puts strokes on top of those that are there.
  apply(strokes){
    if(this.stroke)this.finish();
    for(const one of strokes){
      const s=check({hard:.2,mirror:false,...one,path:one.path});
      if(s.off){this.begin(s);this.seal(s);}
      else{this.begin(s);for(let i=s.brush==='grab'?s.path.length-1:0;i<s.path.length;i++)this.step(s,i);this.last2=this.report();this.seal(s);}
      const {r,k,...plain}=s;this.strokes.push(plain);
    }
    return this;
  }
  // Makes the surface what these strokes say. Those at the beginning that are the same as before
  // stay as they are; only what comes after the first change is worked out again.
  replay(strokes){
    if(this.stroke)this.finish();let same=0;const key=s=>JSON.stringify([s.brush,s.radius,s.strength,s.hard??.2,!!s.mirror,!!s.off,s.path]);
    while(same<strokes.length&&same<this.strokes.length&&key(strokes[same])===key(this.strokes[same]))same++;
    // What came out of a cache cannot be taken back stroke by stroke. It begins anew.
    if(same<this.fixed){const plain=strokes.slice();this.restore(this.keep0);this.whole=false;this.fixed=0;this.past=[];this.strokes=[];this.future=[];this.apply(plain);return this.everything();}
    const list=strokes.slice(same);while(this.fixed+this.past.length>same)if(this.back()){this.report();this.many=0;}
    this.strokes.length=same;this.future=[];this.apply(list);return this.everything();
  }
  // ---- A finer net ----
  keepAll(){const {n,raw,P,B,N0,n0,mask,of,R,parents,F0}=this;return {n,raw,P:P.slice(),B,N0,n0,mask:mask.slice(),of,R,parents,F0};}
  restore(a){Object.assign(this,a);this.P=a.P.slice();this.mask=a.mask.slice();this.whole=true;this.rebuild();}
  rebuild(){this.backs();this.net();this.turnAll();this.work();this.sort();this.A=this.Q=null;this.maps=null;this.stillOf=-1;this.triSeen=null;}
  // Every triangle in reach whose edges are too long becomes four. Its neighbours are cut so that
  // they fit: into two when one edge was cut, into three when two were.
  finer(s,seed,x,y,z){
    for(let round=0;round<4;round++){
      const m=this.region(seed,x,y,z,s.r,this.P),{T,R,P,vs,vt,list}=this,marked=new Uint8Array(T.length/3),cut=new Map(),key=(a,b)=>a<b?a*this.n+b:b*this.n+a;let any=0;
      for(let k=0;k<m;k++)for(let j=vs[list[k]];j<vs[list[k]+1];j++){const t=vt[j];if(marked[t/3])continue;const l=Math.max(this.gap(P,T[t],T[t+1]),this.gap(P,T[t+1],T[t+2]),this.gap(P,T[t+2],T[t]));if(l>s.k){marked[t/3]=1;any++;for(let c=0;c<3;c++)cut.set(key(T[t+c],T[t+(c+1)%3]),-1);}}
      if(!any)break;if(this.raw+cut.size>8e6||R.length/3+4*any>6e6)throw Error('This would need more than six million triangles. Use a smaller radius or a longer edge');
      this.divide(cut,key);
      seed=this.near(x,y,z);
    }
  }
  // Cuts the edges in cut. round: new points follow the curve that the normals tell, for solid
  // things made of few triangles (the idea of Boubekeur and Alexa, "Phong tessellation", 2008).
  divide(cut,key,round=false){
    const {T,R,P,B,N0,n0,mask,F0}=this;let n=this.n,raw=this.raw;const pairs=[],own=new Map(),places=[],tri=[],of=[];
    const mid=(a,b)=>{const k=key(a,b);let v=cut.get(k);if(v<0){v=n++;cut.set(k,v);places.push(a,b);}return v;};
    const point=(i,j)=>{const a=R[i],b=R[j],k=a<b?a*this.raw+b:b*this.raw+a;let u=own.get(k);if(u===undefined){u=raw++;own.set(k,u);pairs.push(a<b?a:b,a<b?b:a);of.push(mid(T[i],T[j]));}return u;};
    for(let i=0;i<T.length;i+=3){
      const c=[0,1,2].map(e=>cut.has(key(T[i+e],T[i+(e+1)%3]))),many=c[0]+c[1]+c[2];if(!many){tri.push(R[i],R[i+1],R[i+2]);continue;}
      const m=c.map((yes,e)=>yes?point(i+e,i+(e+1)%3):-1);
      if(many===3)tri.push(R[i],m[0],m[2],m[0],R[i+1],m[1],m[2],m[1],R[i+2],m[0],m[1],m[2]);
      else if(many===1){const e=c.indexOf(true),a=i+e,b=i+(e+1)%3,d=i+(e+2)%3;tri.push(R[a],m[e],R[d],m[e],R[b],R[d]);}
      else{const e=(c.indexOf(false)+1)%3,a=i+e,b=i+(e+1)%3,d=i+(e+2)%3,p=m[e],q=m[(e+1)%3];
        // e and the next edge are cut. The four-sided rest is cut along its shorter way.
        tri.push(p,R[b],q);if(this.gap(P,T[a],T[b])<=this.gap(P,T[b],T[d]))tri.push(R[a],p,q,R[a],q,R[d]);else tri.push(R[a],p,R[d],p,q,R[d]);}
    }
    const more=(A,w,f)=>{if(!A)return A;const b=grown(A,w*n);for(let i=0;i<places.length;i+=2)for(let c=0;c<w;c++)b[w*(this.n+i/2)+c]=.5*(A[w*places[i]+c]+A[w*places[i+1]+c]);f?.(b);return b;};
    const P2=more(P,3),off=round?new Float32Array(n):null;
    if(round)pairs.forEach((a,i)=>{if(i%2)return;const b=pairs[i+1],v=of[i/2],p=3*this.of[a],q=3*this.of[b];let x=0,y=0,z=0;for(const [o,k] of [[p,3*a],[q,3*b]]){const d=(P[o]-(P[p]+P[q])*.5)*n0[k]+(P[o+1]-(P[p+1]+P[q+1])*.5)*n0[k+1]+(P[o+2]-(P[p+2]+P[q+2])*.5)*n0[k+2];x+=.25*d*n0[k];y+=.25*d*n0[k+1];z+=.25*d*n0[k+2];}
      // Of several normals on one edge, the one that bends most says where it lies.
      const l=Math.sqrt(x*x+y*y+z*z);if(l>off[v]){off[v]=l;const m=3*v;P2[m]=(P[p]+P[q])*.5+x;P2[m+1]=(P[p+1]+P[q+1])*.5+y;P2[m+2]=(P[p+2]+P[q+2])*.5+z;}});
    const even=(b,from,count)=>{for(let i=from;i<from+count;i++){const l=Math.sqrt(b[3*i]*b[3*i]+b[3*i+1]*b[3*i+1]+b[3*i+2]*b[3*i+2])||1;b[3*i]/=l;b[3*i+1]/=l;b[3*i+2]/=l;}};
    let n2=null;if(n0){n2=grown(n0,3*raw);for(let i=0;i<pairs.length;i+=2)for(let c=0;c<3;c++)n2[3*(this.raw+i/2)+c]=n0[3*pairs[i]+c]+n0[3*pairs[i+1]+c];even(n2,this.raw,pairs.length/2);}
    const N2=N0?more(N0,3,b=>even(b,this.n,n-this.n)):null,parents=grown(this.parents,this.parents.length+pairs.length);parents.set(pairs,this.parents.length);
    const was=this.raw;this.B=more(B,3);this.F0=more(F0,3);this.mask=more(mask,1);this.N0=N2;this.n0=n2;this.parents=parents;const o2=grown(this.of,raw);o2.set(of,was);this.of=o2;this.P=P2;this.n=n;this.raw=raw;this.R=Uint32Array.from(tri);this.rebuild();this.whole=true;
  }
  // Makes the whole net fine enough to be shaped: no edge longer than this, in metres.
  refine(edge,most=400000){
    if(this.strokes.length)throw Error('Make the net fine before the first stroke');
    for(let round=0;round<12&&this.R.length/3<most;round++){
      const {T,P}=this,cut=new Map(),key=(a,b)=>a<b?a*this.n+b:b*this.n+a;
      for(let i=0;i<T.length;i+=3)for(let c=0;c<3;c++){const a=T[i+c],b=T[i+(c+1)%3];if(a!==b&&this.gap(P,a,b)>edge)cut.set(key(a,b),-1);}
      if(!cut.size||T.length/3+2*cut.size>1.5*most)break;this.divide(cut,key,!!this.n0);
      this.turnAll();this.N0=this.n0?this.N.slice():null;
    }
    this.past=[];this.whole=false;return this;
  }
  // All places and normals as the model has them, for the points it had and those that were added.
  places(){const p=new Float32Array(3*this.raw);for(let i=0;i<this.raw;i++){const k=3*this.of[i];p[3*i]=this.P[k];p[3*i+1]=this.P[k+1];p[3*i+2]=this.P[k+2];}return p;}
  normals(){const r=this.everything(),n=new Float32Array(3*this.raw);for(let i=0;i<r.count;i++){n[3*r.index[i]]=r.n[3*i];n[3*r.index[i]+1]=r.n[3*i+1];n[3*r.index[i]+2]=r.n[3*i+2];}return n;}
  // The state after all strokes as plain arrays, for a cache, and back.
  save(){const {n,raw,P,B,N0,n0,mask,of,R,parents,F0}=this;return {n,raw,P,B,N0,n0,mask,of,R,parents,F0};}
  load(a,strokes){this.keep0??=this.keepAll();this.restore(a);this.strokes=strokes.slice();this.fixed=strokes.length;this.past=[];this.whole=false;return this;}
}
// A grid over places that do not move.
class Grid{
  constructor(P,n,cell){let size=1;while(size<n)size*=2;this.P=P;this.n=n;this.c=cell;this.m=size-1;this.h=new Int32Array(size).fill(-1);this.x=new Int32Array(n);for(let v=n-1;v>=0;v--){const k=this.hash(Math.floor(P[3*v]/cell),Math.floor(P[3*v+1]/cell),Math.floor(P[3*v+2]/cell));this.x[v]=this.h[k];this.h[k]=v;}}
  hash(x,y,z){const h=Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791);return (h^h>>>15)&this.m;}
  near(x,y,z,use,most=Infinity){
    if(!this.n)return -1;const {P,c,h,x:next}=this,ix=Math.floor(x/c),iy=Math.floor(y/c),iz=Math.floor(z/c);let best=-1,cost=Infinity;
    const ask=v=>{if(use&&!use(v))return;const a=P[3*v]-x,b=P[3*v+1]-y,d=P[3*v+2]-z,l=a*a+b*b+d*d;if(l<cost||l===cost&&v<best){cost=l;best=v;}};
    for(let s=0;;s++){
      if(best>=0&&s>1&&((s-1)*c)*((s-1)*c)>cost)break;if((s-1)*c>most)break;if(s>14){for(let v=0;v<this.n;v++)ask(v);break;}
      for(let i=-s;i<=s;i++)for(let j=-s;j<=s;j++){const inner=i>-s&&i<s&&j>-s&&j<s;for(let k=-s;k<=s;k+=inner&&s?2*s:1)for(let v=h[this.hash(ix+i,iy+j,iz+k)];v>=0;v=next[v])ask(v);}
    }
    return best;
  }
}
// A solid thing ready to be shaped: its edges stay sharp, its round sides stay round, and its net
// is fine enough for the hand. The film and the window make it in the same way.
function solid({p,n,t},mirror=false){
  let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i++){const c=i%3;if(p[i]<lo[c])lo[c]=p[i];if(p[i]>hi[c])hi[c]=p[i];}
  const clay=new Clay({p,n,t,mirror});return clay.refine(Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/64);
}
// ---- The file ----
// sculpt 1
// draw radius 12 strength 1.5 hard 0.3 mirror "cheekbone": 41.2 1562 104.7 0.5 0.1 0.86; 44 1561 102 ...
// grab radius 30 strength 1: 0 1480.1 120.3 0 0 1 > 0 -4 2.5
const HEAD='sculpt 1';
function parse(text,name='This file'){
  const lines=String(text).split(/\r?\n/),out=[];let begun=false;
  lines.forEach((line,at)=>{
    const where=why=>Error(name+', line '+(at+1)+': '+why),bare=line.replace(/\/\/.*$/,'').trim();if(!bare)return;
    if(!begun){if(bare!==HEAD)throw where('A file of strokes begins with "'+HEAD+'"');begun=true;return;}
    const cut=/^([^":]*)(?:"([^"]*)"\s*)?:(.*)$/.exec(bare);if(!cut)throw where('A stroke needs a brush, its numbers, a colon and its path');
    const words=cut[1].trim().split(/\s+/),s={brush:words.shift(),radius:10,strength:1,hard:.2,mirror:false,path:[]};
    for(let i=0;i<words.length;i++){
      if(words[i]==='mirror')s.mirror=true;else if(words[i]==='off')s.off=true;
      else if(['radius','strength','hard'].includes(words[i])){const v=Number(words[i+1]);if(words[i+1]===undefined||!Number.isFinite(v))throw where(words[i]+' needs a number');s[words[i++]]=v;}
      else throw where('Unknown word "'+words[i]+'". Try radius, strength, hard, mirror, off');
    }
    if(cut[2]!==undefined)s.name=cut[2];
    const row=(t,least,most)=>{const v=t.trim().split(/[\s,]+/).filter(Boolean).map(Number);if(v.length<least||v.length>most||!v.every(Number.isFinite))throw where('A place needs x y z and the way the skin faces there');return v;};
    const point=t=>{const v=row(t,3,6);while(v.length<6)v.push(0);return v.map(q=>Math.round(q*1000));};
    if(s.brush==='grab'){const [a,b]=cut[3].split('>');if(b===undefined)throw where('grab needs its way after the sign >');s.path=[point(a),row(b,3,3).map(q=>Math.round(q*1000))];}
    else s.path=cut[3].split(';').filter(q=>q.trim()).map(point);
    if(!s.path.length)throw where('This stroke has no path');
    try{check(s);}catch(e){throw where(e.message);}
    out.push(s);
  });
  if(!begun)throw Error(name+' is empty. A file of strokes begins with "'+HEAD+'"');
  return out;
}
function write(strokes,note=''){
  const mm=v=>String(v/1000),point=q=>q.slice(0,q[3]||q[4]||q[5]?6:3).map(mm).join(' ');
  return HEAD+'\n'+(note?'// '+note.replace(/\s+/g,' ')+'\n':'')+'// One line for each stroke, in the order in which they are made. All lengths are millimetres.\n'+strokes.map(s=>{
    check({hard:.2,mirror:false,...s});
    return s.brush+' radius '+s.radius+' strength '+s.strength+((s.hard??.2)!==.2?' hard '+s.hard:'')+(s.mirror?' mirror':'')+(s.off?' off':'')+(s.name?' "'+s.name.replace(/["\r\n]/g,'')+'"':'')+': '+
      (s.brush==='grab'?point(s.path[0])+' > '+s.path[1].map(mm).join(' '):s.path.map(point).join('; '));}).join('\n')+'\n';
}
return {Clay,Grid,solid,parse,write,falloff,brushes:BRUSHES};
});
