'use strict';
// Liquid as particles: the Navier-Stokes equations with a free surface.
//
//   dv/dt = -grad(p)/rho + (mu/rho) laplacian(v) + g
//   drho/dt = -rho div(v)
//   p = B ((rho/rho0)^7 - 1), with sound ten times faster than the flow
//
// Smoothed particles after Monaghan, "Simulating Free Surface Flows with SPH",
// 1994. Kernel: Wendland, 1995. Viscosity: Morris, Fox and Zhu, 1997. Walls:
// Adami, Hu and Adams, 2012. Density is smoothed after Molteni and Colagrossi,
// 2009, less the gradient that gravity itself makes (Fourtakas et al., 2019).
// Surface tension is not here: three formulas were tried and none kept a
// trembling drop honest. drops.js treats single drops instead.
// Written from the papers, no code copied. Units are metres, kilograms, seconds.
const WIDE=2;
class Fluid{
  // step: particle spacing. speed: fastest flow expected. flat: two dimensions.
  constructor({step,density=1000,viscosity=.001,gravity=[0,-9.81,0],speed,flat=false,damping=.02,slip=false,ramp=0}){
    Object.assign(this,{step,density,viscosity,gravity,flat,damping,slip,ramp});
    this.h=(flat?1.5:1.3)*step;this.reach=WIDE*this.h;this.c=10*speed;this.B=density*this.c*this.c/7;
    this.mass=density*(flat?step*step:step**3);
    // Wendland C2 on q=r/h up to 2.
    this.k=flat?7/(4*Math.PI*this.h**2):21/(16*Math.PI*this.h**3);
    this.time=0;this.n=0;this.walls=0;this.list=[];this.wallList=[];
  }
  add(p,v=[0,0,0]){this.list.push(...p,...v);}
  // A solid point. Give a velocity to drag the liquid along.
  wall(p,v=[0,0,0]){this.wallList.push(...p,...v);}
  start(){
    const n=this.n=this.list.length/6,w=this.walls=this.wallList.length/6,t=n+w;
    const A=()=>new Float64Array(t);
    this.x=A();this.y=A();this.z=A();this.u=A();this.v=A();this.w=A();
    this.r=A().fill(this.density);this.p=A();this.ax=A();this.ay=A();this.az=A();this.dr=A();this.heavy=A();this.ku=A();this.kv=A();this.kw=A();
    [this.list,this.wallList].forEach((l,k)=>{for(let i=0;i<l.length/6;i++){const j=i+k*n;[this.x[j],this.y[j],this.z[j],this.u[j],this.v[j],this.w[j]]=l.slice(6*i,6*i+6);}});
    this.next=new Int32Array(t);this.capacity=t*(this.flat?16:44);this.a=new Int32Array(this.capacity);this.b=new Int32Array(this.capacity);
    this.near=null;this.find();this.forces();
    return this;
  }
  // Pairs closer than the reach plus a margin, from a hashed grid.
  find(){
    const {x,y,z,n,walls,next}=this,t=n+walls,s=this.cut=this.reach*1.12,size=1<<Math.max(10,Math.ceil(Math.log2(t*2))),mask=size-1;
    if(!this.heads||this.heads.length!==size)this.heads=new Int32Array(size);
    const heads=this.heads.fill(-1),key=(i,j,k)=>((i*73856093)^(j*19349663)^(k*83492791))&mask,cut=s*s,deep=this.flat?0:1;
    let m=0;
    // Insert one by one and look only at those already there.
    for(let i=t-1;i>=0;i--){
      const X=Math.floor(x[i]/s),Y=Math.floor(y[i]/s),Z=Math.floor(z[i]/s);
      if(i<n)for(let c=-deep;c<=deep;c++)for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
        for(let j=heads[key(X+a,Y+b,Z+c)];j>=0;j=next[j]){
          // Two cells may share a slot. Count a pair in its own cell only.
          if(Math.floor(x[j]/s)!==X+a||Math.floor(y[j]/s)!==Y+b||Math.floor(z[j]/s)!==Z+c)continue;
          const dx=x[i]-x[j],dy=y[i]-y[j],dz=z[i]-z[j];
          if(dx*dx+dy*dy+dz*dz<cut){
            if(m===this.capacity){this.capacity*=2;for(const q of ['a','b']){const big=new Int32Array(this.capacity);big.set(this[q]);this[q]=big;}}
            this.a[m]=i;this.b[m++]=j;
          }
        }
      }
      const h=key(X,Y,Z);next[i]=heads[h];heads[h]=i;
    }
    this.pairs=m;this.ox=x.slice();this.oy=y.slice();this.oz=z.slice();
  }
  moved(){
    const {x,y,z,ox,oy,oz,n,walls}=this,far=((this.cut-this.reach)*.5)**2;
    for(let i=0;i<n+walls;i++){const a=x[i]-ox[i],b=y[i]-oy[i],c=z[i]-oz[i];if(a*a+b*b+c*c>far)return true;}
    return false;
  }
  forces(dt=0){
    const {x,y,z,u,v,w,r,p,ax,ay,az,dr,heavy,ku,kv,kw,n,walls,a,b,h,k,mass:m,density:R,c,B,viscosity:mu}=this,lift=this.ramp?Math.min(1,.5-.5*Math.cos(Math.PI*Math.min(1,this.time/this.ramp))):1,[gx,gy,gz]=this.gravity.map(q=>q*lift),t=n+walls,cut=this.reach**2,h2=h*h;
    // Density first, from the speeds of this very step. A step-old speed would
    // feed energy into sound.
    const soft=.01*h2,spread=.1*h*c*2;
    dr.fill(0);
    for(let q=0;q<this.pairs;q++){
      const i=a[q],j=b[q],X=x[i]-x[j],Y=y[i]-y[j],Z=z[i]-z[j],d=X*X+Y*Y+Z*Z;if(d>=cut||d===0)continue;
      const e=1-Math.sqrt(d)/h/2,F=-5*k*e*e*e/h2,ri=r[i],rj=r[j],into=((u[i]-u[j])*X+(v[i]-v[j])*Y+(w[i]-w[j])*Z)*m*F;
      dr[i]+=ri/rj*into;if(j>=n)continue;
      const mix=spread*(ri-rj-R*(gx*X+gy*Y+gz*Z)/(c*c))*m*F*d/(d+soft);
      dr[i]+=mix/rj;dr[j]+=rj/ri*into-mix/ri;
    }
    if(dt)for(let i=0;i<n;i++)r[i]+=dt*dr[i];
    for(let i=0;i<n;i++){const s=r[i]/R,s2=s*s;p[i]=Math.max(0,B*(s2*s2*s2*s-1));ax[i]=gx;ay[i]=gy;az[i]=gz;}
    if(walls){
      // A wall carries the pressure of the liquid beside it.
      for(const q of [p,heavy,ku,kv,kw])q.fill(0,n);
      for(let q=0;q<this.pairs;q++){
        const i=a[q],j=b[q];if(j<n)continue;
        const X=x[i]-x[j],Y=y[i]-y[j],Z=z[i]-z[j],d=X*X+Y*Y+Z*Z;if(d>=cut)continue;
        const s=Math.sqrt(d)/h,e=1-s/2,W=e*e*e*e*(2*s+1);
        // Vector from fluid to wall is -(X,Y,Z).
        p[j]+=W*Math.max(0,p[i]-r[i]*(gx*X+gy*Y+gz*Z));heavy[j]+=W;
        ku[j]+=W*u[i];kv[j]+=W*v[i];kw[j]+=W*w[i];
      }
      for(let j=n;j<t;j++){
        const q=heavy[j]>1e-9?1/heavy[j]:0;p[j]*=q;r[j]=R*Math.pow(p[j]/B+1,1/7);
        // Mirror the speed of the liquid so that it is at rest on the wall.
        ku[j]=2*u[j]-ku[j]*q;kv[j]=2*v[j]-kv[j]*q;kw[j]=2*w[j]-kw[j]*q;
      }
    }
    const visc=2*mu,push=this.damping*h*c;
    let fastest=0;
    for(let q=0;q<this.pairs;q++){
      const i=a[q],j=b[q],X=x[i]-x[j],Y=y[i]-y[j],Z=z[i]-z[j],d=X*X+Y*Y+Z*Z;if(d>=cut||d===0)continue;
      const l=Math.sqrt(d),s=l/h,e=1-s/2,F=-5*k*e*e*e/h2,solid=j>=n;
      const U=u[i]-u[j],V=v[i]-v[j],Q=w[i]-w[j],ri=r[i],rj=r[j],into=U*X+V*Y+Q*Z;
      // Pressure in the symmetric form, which keeps momentum exactly.
      let f=-m*(p[i]/(ri*ri)+p[j]/(rj*rj))*F;
      if(into<0&&push&&!solid)f+=m*push*into/(d+soft)*2/(ri+rj)*F;
      const g=solid&&this.slip?0:m*visc/(ri*rj)*F*d/(d+soft);
      const fx=f*X+g*(solid?u[i]-ku[j]:U),fy=f*Y+g*(solid?v[i]-kv[j]:V),fz=f*Z+g*(solid?w[i]-kw[j]:Q);
      ax[i]+=fx;ay[i]+=fy;az[i]+=fz;
      if(solid)continue;
      ax[j]-=fx;ay[j]-=fy;az[j]-=fz;
    }
    for(let i=0;i<n;i++)fastest=Math.max(fastest,ax[i]*ax[i]+ay[i]*ay[i]+az[i]*az[i]);
    // Sound, thickness and force each limit the time step.
    this.dt=Math.min(.25*h/c,.125*h2*R/Math.max(1e-12,mu),.25*Math.sqrt(h/Math.sqrt(Math.max(1e-12,fastest))));
  }
  advance(seconds,each){
    const end=this.time+seconds,{x,y,z,u,v,w,r,ax,ay,az,dr,n,walls}=this;
    while(this.time<end-1e-12){
      const dt=Math.min(this.dt,end-this.time),half=.5*dt;
      // Kick, drift, kick: a symplectic step keeps the energy honest.
      for(let i=0;i<n;i++){u[i]+=half*ax[i];v[i]+=half*ay[i];w[i]+=half*az[i];x[i]+=dt*u[i];y[i]+=dt*v[i];z[i]+=dt*w[i];}
      for(let i=n;i<n+walls;i++){x[i]+=dt*u[i];y[i]+=dt*v[i];z[i]+=dt*w[i];}
      if(this.moved())this.find();
      this.forces(dt);
      for(let i=0;i<n;i++){u[i]+=half*ax[i];v[i]+=half*ay[i];w[i]+=half*az[i];}
      this.time+=dt;each?.(this);
    }
    return this;
  }
  momentum(){const s=[0,0,0];for(let i=0;i<this.n;i++){s[0]+=this.u[i];s[1]+=this.v[i];s[2]+=this.w[i];}return s.map(q=>q*this.mass);}
}
module.exports={Fluid};
