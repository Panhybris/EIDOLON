'use strict';
// Dust from broken walls. Every crack lets go a weighed amount. The grains are
// carried by moving air, sink at their own speed and push back on the air. The
// air follows the Navier-Stokes equations without friction, solved on a grid
// after Stam, "Stable Fluids", 1999. Grains are followed one by one, so none
// are lost and the weight stays right.
const T=require('three');
const {random}=require('./space');
const AIR=1.2,VISCOSITY=1.81e-5,GRAIN=2600,G=9.81;
// A crack grinds a thin skin of both its faces to powder. How thin is my own
// estimate. No measurement stands behind it.
const SKIN=5e-6;
// Grain sizes: half of the weight is below 25 micrometres.
const MIDDLE=25e-6,SPREAD=.7;
// Stokes: time to follow the air, and speed of sinking.
const lag=d=>GRAIN*d*d/(18*VISCOSITY),sink=d=>lag(d)*G;
// Shadow area per kilogram. A grain much larger than a wave of light takes out
// twice its own shadow, but half of that only bends by a fraction of a degree
// and is seen as light that went straight on. So count the shadow once.
const cover=d=>1.5/(GRAIN*d);
class Air{
  constructor(low,size,cell){
    const [nx,ny,nz]=size;Object.assign(this,{low,size,cell});
    this.u=[new Float32Array((nx+1)*ny*nz),new Float32Array(nx*(ny+1)*nz),new Float32Array(nx*ny*(nz+1))];
    this.next=this.u.map(a=>new Float32Array(a.length));this.p=new Float32Array(nx*ny*nz);this.load=new Float32Array(nx*ny*nz);this.push=[0,1,2].map(()=>new Float32Array(nx*ny*nz));
  }
  dims(k){const s=this.size.slice();s[k]++;return s;}
  // Speed along k at a point in cell units.
  one(k,x,y,z,a=this.u[k]){
    const [nx,ny,nz]=this.size,X=nx+(k===0),Y=ny+(k===1),Z=nz+(k===2);
    x-=k===0?0:.5;y-=k===1?0:.5;z-=k===2?0:.5;
    x=x<0?0:x>X-1.001?X-1.001:x;y=y<0?0:y>Y-1.001?Y-1.001:y;z=z<0?0:z>Z-1.001?Z-1.001:z;
    const i=x|0,j=y|0,l=z|0,f=x-i,g=y-j,h=z-l,b=i+X*(j+Y*l),X1=X*Y;
    return (1-h)*((1-g)*((1-f)*a[b]+f*a[b+1])+g*((1-f)*a[b+X]+f*a[b+X+1]))+h*((1-g)*((1-f)*a[b+X1]+f*a[b+X1+1])+g*((1-f)*a[b+X1+X]+f*a[b+X1+X+1]));
  }
  // Carry the motion of the air along with itself.
  carry(dt){
    const c=dt/this.cell,[nx,ny,nz]=this.size,[U,V,W]=this.u,X1=nx+1,Y1=ny+1,S=nx*ny,cap=(v,n)=>v<0?0:v>n?n:v;
    // Speeds across a face are the mean of the four faces around it.
    const at=(a,X,Y,i,j,l,mx,my,mz)=>{const i0=cap(i,mx),j0=cap(j,my),l0=cap(l,mz);return a[i0+X*(j0+Y*l0)];};
    for(let k=0;k<3;k++){
      const [X,Y,Z]=this.dims(k),to=this.next[k],from=this.u[k],ox=k===0?0:.5,oy=k===1?0:.5,oz=k===2?0:.5,di=+(k===0),dj=+(k===1),dl=+(k===2);
      const su=[1,X1,X1*ny][k],sv=[1,nx,nx*Y1][k],sw=[1,nx,S][k];
      const near=(a,AX,AY,mx,my,mz,i,j,l,pi,pj,pl)=>.25*(at(a,AX,AY,i,j,l,mx,my,mz)+at(a,AX,AY,i+pi,j+pj,l+pl,mx,my,mz)+at(a,AX,AY,i-di,j-dj,l-dl,mx,my,mz)+at(a,AX,AY,i-di+pi,j-dj+pj,l-dl+pl,mx,my,mz));
      for(let l=0,e=0;l<Z;l++)for(let j=0;j<Y;j++)for(let i=0;i<X;i++,e++){
        let u,v,w;
        if(i&&j&&l&&i<nx&&j<ny&&l<nz){
          const bu=i+X1*(j+ny*l),bv=i+nx*(j+Y1*l),bw=i+nx*(j+ny*l);
          u=k===0?from[e]:.25*(U[bu]+U[bu+1]+U[bu-su]+U[bu-su+1]);
          v=k===1?from[e]:.25*(V[bv]+V[bv+nx]+V[bv-sv]+V[bv-sv+nx]);
          w=k===2?from[e]:.25*(W[bw]+W[bw+S]+W[bw-sw]+W[bw-sw+S]);
        }else{
          u=k===0?from[e]:near(U,X1,ny,nx,ny-1,nz-1,i,j,l,1,0,0);v=k===1?from[e]:near(V,nx,Y1,nx-1,ny,nz-1,i,j,l,0,1,0);w=k===2?from[e]:near(W,nx,ny,nx-1,ny-1,nz,i,j,l,0,0,1);
        }
        const fast=u*u+v*v+w*w;
        // Slower than a centimetre per second it moves nothing that shows.
        if(fast<1e-4){to[e]=from[e];continue;}
        const x=i+ox,y=j+oy,z=l+oz;
        if(fast*c*c<.04){to[e]=this.one(k,x-c*u,y-c*v,z-c*w,from);continue;}
        // Where it is fast, look back half way first, then all the way.
        const a=x-.5*c*u,b=y-.5*c*v,d=z-.5*c*w;
        to[e]=this.one(k,x-c*this.one(0,a,b,d,U),y-c*this.one(1,a,b,d,V),z-c*this.one(2,a,b,d,W),from);
      }
    }
    [this.u,this.next]=[this.next,this.u];
  }
  // Air cannot be squeezed: find the pressure that keeps every cell full. The
  // floor is closed. All other sides are open.
  settle(rounds=20){
    const [nx,ny,nz]=this.size,[u,v,w]=this.u,p=this.p,X=nx+1,Y=ny+1;
    v.fill(0,0,0);for(let l=0;l<nz;l++)for(let i=0;i<nx;i++)v[i+nx*Y*l]=0;
    const need=this.next[0];
    for(let l=0,e=0;l<nz;l++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,e++)
      need[e]=u[i+1+X*(j+ny*l)]-u[i+X*(j+ny*l)]+v[i+nx*(j+1+Y*l)]-v[i+nx*(j+Y*l)]+w[i+nx*(j+ny*(l+1))]-w[i+nx*(j+ny*l)];
    const S=nx*ny;
    for(let r=0;r<rounds;r++)for(let odd=0;odd<2;odd++)for(let l=0;l<nz;l++)for(let j=0;j<ny;j++){
      const row=nx*(j+ny*l),n=j?6:5;
      for(let i=(j+l+odd)&1;i<nx;i+=2){
        const e=row+i,sum=(i?p[e-1]:0)+(i<nx-1?p[e+1]:0)+(j?p[e-nx]:0)+(j<ny-1?p[e+nx]:0)+(l?p[e-S]:0)+(l<nz-1?p[e+S]:0);
        p[e]+=1.8*((sum-need[e])/n-p[e]);
      }
    }
    for(let l=0;l<nz;l++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const e=i+nx*(j+ny*l),q=p[e];
      u[i+X*(j+ny*l)]-=q-(i?p[e-1]:0);if(i===nx-1)u[i+1+X*(j+ny*l)]+=q;
      if(j)v[i+nx*(j+Y*l)]-=q-p[e-nx];if(j===ny-1)v[i+nx*(j+1+Y*l)]+=q;
      w[e]-=q-(l?p[e-S]:0);if(l===nz-1)w[e+S]+=q;
    }
  }
  // Pull the air in one cell towards a speed, by a share between 0 and 1.
  drag(x,y,z,speed,share){
    const [nx,ny,nz]=this.size,i=Math.floor(x),j=Math.floor(y),l=Math.floor(z);if(i<0||j<0||l<0||i>=nx||j>=ny||l>=nz)return;
    const a=this.u,put=(k,e)=>{a[k][e]+=(speed[k]-a[k][e])*share;};
    put(0,i+(nx+1)*(j+ny*l));put(0,i+1+(nx+1)*(j+ny*l));put(1,i+nx*(j+(ny+1)*l));put(1,i+nx*(j+1+(ny+1)*l));put(2,i+nx*(j+ny*l));put(2,i+nx*(j+ny*(l+1)));
  }
}
// events: {time, at, speed, mass}. movers(time, step): solid things at that
// moment, as spots {at, speed, radius} or {at, speed, area}, in metres.
function blow({events,movers,frames,fps,ground=0,most=400000,grains=150000,seed=17,amount=1}){
  const total=events.reduce((s,e)=>s+e.mass,0)*amount;if(!(total>0))return null;
  // The box of air that matters: where nearly all of the dust is made.
  const range=k=>{const l=events.map(e=>[e.at[k],e.mass]).sort((a,b)=>a[0]-b[0]);let s=0;const q=t=>{let c=0;for(const [v,m] of l){c+=m*amount;if(c>=t*total)return v;}return l.at(-1)[0];};return [q(.02),q(.98)];};
  const [x,y,z]=[0,1,2].map(range),low=[x[0]-1.3,ground,z[0]-1.6],high=[x[1]+1.3,Math.max(y[1]+1,ground+1.5),z[1]+1.3];
  const wide=high.map((v,k)=>v-low[k]),cell=Math.max(.035,Math.cbrt(wide[0]*wide[1]*wide[2]/most)),size=wide.map(v=>Math.ceil(v/cell/8)*8),air=new Air(low,size,cell);
  const rand=random(seed),bell=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
  const unit=total/grains,room=Math.ceil(grains*1.2)+events.length,P=new Float32Array(room*3),V=new Float32Array(room*3),D=new Float32Array(room),M=new Float32Array(room);
  let n=0,fallen=0,away=0,made=0,left=0;const list=events.slice().sort((a,b)=>a.time-b.time),steps=Math.max(1,Math.ceil(60/fps)),dt=1/(fps*steps),out=[];let next=0;
  const [nx,ny,nz]=size,S=nx*ny,air1=AIR*cell**3,where=i=>[(P[3*i]-low[0])/cell,(P[3*i+1]-low[1])/cell,(P[3*i+2]-low[2])/cell];
  for(let f=0;f<frames;f++){
    if(f)for(let s=0;s<steps;s++){
      const now=(f-1+(s+1)/steps)/fps;
      for(;next<list.length&&list[next].time<=now;next++){
        const e=list[next];left+=e.mass*amount/unit;const many=Math.min(Math.floor(left),room-n);left-=many;
        for(let i=0;i<many;i++){
          D[n]=Math.min(1.2e-4,MIDDLE*Math.exp(SPREAD*bell()));M[n]=unit;made+=unit;
          for(let k=0;k<3;k++){P[3*n+k]=e.at[k]+(e.spread??.03)*bell();V[3*n+k]=e.speed[k]+.12*Math.hypot(...e.speed)*bell()+.25*bell();}
          if(P[3*n+1]<ground+.002)P[3*n+1]=ground+.002;n++;
        }
      }
      if(!n)continue;
      // Solid things push the air out of their way and drag it along.
      for(const b of movers(now-dt,dt)){
        const r=(b.radius??0)/cell,m=Math.ceil(r),c=b.at.map((v,k)=>(v-low[k])/cell),fast=Math.hypot(...b.speed);
        // Fast things cross many cells in one step. Follow their way.
        const way=fast*dt/cell,many=Math.max(1,Math.ceil(way/Math.max(1,r))),share=b.full?.9:1-Math.exp(-.5*b.area*fast*dt/cell**3/many);
        for(let s=0;s<many;s++){
          const [x,y,z]=c.map((v,k)=>v+b.speed[k]*dt/cell*(s+.5)/many);
          if(!(r>=.6))air.drag(x,y,z,b.speed,share);else for(let i=-m;i<=m;i++)for(let j=-m;j<=m;j++)for(let l=-m;l<=m;l++)if(i*i+j*j+l*l<=r*r)air.drag(x+i,y+j,z+l,b.speed,1);
        }
      }
      air.carry(dt);
      // Grains and air pull at each other. Weigh the grains in each cell first.
      air.load.fill(0);for(const a of air.push)a.fill(0);
      for(let i=0;i<n;i++){
        const [a,b,c]=where(i);if(a<0||b<0||c<0||a>=nx||b>=ny||c>=nz)continue;
        const e=(a|0)+nx*((b|0)+ny*(c|0)),m=M[i]*(1-Math.exp(-dt/lag(D[i])));air.load[e]+=m;for(let k=0;k<3;k++)air.push[k][e]+=m*V[3*i+k];
      }
      for(let l=0,e=0;l<nz;l++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,e++){const m=air.load[e];if(m>0)air.drag(i+.5,j+.5,l+.5,[air.push[0][e]/m,air.push[1][e]/m,air.push[2][e]/m],m/(m+air1));}
      air.settle();
      for(let i=0;i<n;i++){
        const [a,b,c]=where(i),t=lag(D[i]),keep=Math.exp(-dt/t),inside=a>=0&&b>=0&&c>=0&&a<nx&&b<ny&&c<nz;
        for(let k=0;k<3;k++){
          // Exact answer for a grain in air that moves steadily during the step.
          const goal=(inside?air.one(k,a,b,c):0)-(k===1?t*G:0),v=V[3*i+k];
          P[3*i+k]+=goal*dt+(v-goal)*t*(1-keep);V[3*i+k]=goal+(v-goal)*keep;
        }
        if(P[3*i+1]<=ground||!inside&&(b<-1||a<-20||c<-20||a>nx+20||c>nz+20||b>ny+20)){
          if(P[3*i+1]<=ground)fallen+=M[i];else away+=M[i];
          n--;for(let k=0;k<3;k++){P[3*i+k]=P[3*n+k];V[3*i+k]=V[3*n+k];}D[i]=D[n];M[i]=M[n];i--;
        }
      }
    }
    // Shadow area per cubic metre, shared between the eight nearest points.
    const thick=new Float32Array(S*nz);let peak=0;
    for(let i=0;i<n;i++){
      let [a,b,c]=where(i);a-=.5;b-=.5;c-=.5;const x0=Math.floor(a),y0=Math.floor(b),z0=Math.floor(c),w=M[i]*cover(D[i])/cell**3;
      for(let q=0;q<8;q++){const X=x0+(q&1),Y=Math.max(0,y0+(q>>1&1)),Z=z0+(q>>2);if(X<0||Z<0||X>=nx||Y>=ny||Z>=nz)continue;
        thick[X+nx*(Y+ny*Z)]+=w*((q&1)?a-x0:1-a+x0)*((q>>1&1)?b-y0:1-b+y0)*((q>>2)?c-z0:1-c+z0);}
    }
    for(const v of thick)if(v>peak)peak=v;out.push({thick,peak,mass:n*unit});
  }
  let aloft=0;for(let i=0;i<n;i++)aloft+=M[i];
  return {low,size,cell,frames:out,made,aloft,fallen,away,total};
}
// Powder looks paler than the solid, because light meets a surface sooner and
// takes up less colour on its way (Kubelka and Munk, 1931): (1 - R)^2 / 2R grows
// with the size of the grains. My own guess: the solid acts like grains four
// times as large as the dust.
function powder(R){const k=(1-R)**2/(2*R)/4;return 1+k-Math.sqrt(k*k+2*k);}
// Share of light one grain throws on, from the colour of a deep heap of them
// (van de Hulst, 1980): R = (1 - s)(1 - .139 s) / (1 + 1.17 s) with
// s^2 = (1 - w) / (1 - g w), w the share thrown on and g how far forward it goes.
function pale(R,g=0){let a=0,b=1;for(let i=0;i<40;i++){const s=(a+b)/2;if((1-s)*(1-.139*s)/(1+1.17*s)>R)a=s;else b=s;}return (1-a*a)/(1-g*a*a);}
// Bytes for the renderer: the size of the grid, then for each frame its peak,
// the largest value in each block of 8 cells and all cells. A byte holds the
// root of the value, so thin haze keeps its steps small.
function pack(cloud,tint,lean){
  const [nx,ny,nz]=cloud.size,B=[nx/8,ny/8,nz/8],blocks=Math.ceil(B[0]*B[1]*B[2]/4)*4,head=new ArrayBuffer(48),h=new DataView(head);
  h.setUint32(0,0x54535544,true);cloud.size.forEach((v,k)=>h.setUint32(4+4*k,v,true));cloud.low.forEach((v,k)=>h.setFloat32(16+4*k,v,true));h.setFloat32(28,cloud.cell,true);tint.forEach((v,k)=>h.setFloat32(32+4*k,v,true));h.setFloat32(44,lean,true);
  const parts=[new Uint8Array(head)];
  for(const {thick,peak} of cloud.frames){
    const bytes=new Uint8Array(thick.length),tops=new Uint8Array(blocks),top=peak||1;
    for(let l=0,e=0;l<nz;l++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,e++){
      const v=thick[e];if(!(v>0))continue;const b=bytes[e]=Math.min(255,Math.round(255*Math.sqrt(v/top)));if(!b)continue;
      // Smoothing reaches one cell further, so tell the next block too.
      for(let r=0;r<8;r++){const x=i+((r&1)?1:-1)>>3,y=j+((r>>1&1)?1:-1)>>3,z=l+((r>>2)?1:-1)>>3;if(x<0||y<0||z<0||x>=B[0]||y>=B[1]||z>=B[2])continue;const t=x+B[0]*(y+B[1]*z);if(b>tops[t])tops[t]=b;}
    }
    parts.push(new Uint8Array(Float32Array.of(peak).buffer),tops,bytes);
  }
  return parts;
}
// Dust of a whole film: weigh the cracks, note where solid things are, blow.
function film(scene,log){
  const amount=scene.dust??1,walls=(scene.walls??[]).filter(w=>w.stuff.dusty);if(!(amount>0)||!walls.length)return null;
  const events=[],colour=[0,0,0];let all=0;
  for(const w of walls)for(const e of w.standing.dust??[]){
    const mass=2*e.area*SKIN*e.stuff.density,c=e.stuff===w.stuff?w.paint:[.4,.367,.306];events.push({time:e.time,at:e.at,speed:e.speed,mass});
    for(let k=0;k<3;k++)colour[k]+=mass*powder(Math.max(.01,Math.min(.95,c[k])));all+=mass;
  }
  if(!(all>0))return null;
  const {fps,frames}=scene,T3=new T.Quaternion(),V3=new T.Vector3();
  const shape=new Map();for(const a of log[0].keys())if(a.rb){const c=a.rb.numColliders()?a.rb.collider(0):null,ball=c?.shape.radius;shape.set(a,{fixed:!a.rb.isDynamic(),radius:ball});}
  const movers=(time)=>{
    const x=Math.min(frames-1.0001,Math.max(0,time*fps)),f=Math.floor(x),u=x-f,A=log[f],B=log[Math.min(frames-1,f+1)],out=[];
    for(const [a,p] of A){
      const q=B.get(a),s=shape.get(a);if(s?.fixed)continue;
      const speed=q?q.at.map((v,k)=>(v-p.at[k])*fps):[0,0,0],at=p.at.map((v,k)=>v+speed[k]*u/fps);
      if(a.cell){
        // A brick fills the air it stands in, along its whole length.
        const size=a.cell.wall.cells[a.cell.i].size,k=size.indexOf(Math.max(...size));T3.set(p.turn.x,p.turn.y,p.turn.z,p.turn.w);
        for(const e of [-1/3,0,1/3]){V3.set(0,0,0).setComponent(k,e*size[k]).applyQuaternion(T3);out.push({at:[at[0]+V3.x,at[1]+V3.y,at[2]+V3.z],speed,full:true});}
      }else if(a.solid){V3.set(...a.solid.at).applyQuaternion(T3.set(p.turn.x,p.turn.y,p.turn.z,p.turn.w));out.push({at:[at[0]+V3.x,at[1]+V3.y,at[2]+V3.z],speed,area:a.solid.volume**(2/3)});}
      else if(s?.radius)out.push({at,speed,radius:s.radius,area:Math.PI*s.radius**2});
    }
    return out;
  };
  const cloud=blow({events,movers,frames,fps,amount,ground:Math.min(...walls.map(w=>w.floor??0))});if(!cloud)return null;
  const lean=.4;cloud.parts=pack(cloud,colour.map(v=>pale(v/all,lean)),lean);return cloud;
}
module.exports={SKIN,film,powder,lag,sink,cover,blow,pack,pale,Air};
