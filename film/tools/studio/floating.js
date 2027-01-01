'use strict';
// Bodies in water. The pressure of the water is added up over the part of the
// real surface that is under water, so lift, tilt and sinking all follow from
// the shape (Archimedes). Assumptions, all common for small bodies in waves:
//  - pressure grows with depth below the wave straight above;
//  - drag is 1/2 rho Cd A v^2 on panels that move into the water;
//  - the water that must move along is half the displaced mass, the exact
//    value for a deep ball (Lamb, 1932);
//  - the body makes no waves, so in calm water it bobs longer than a real one.
const T=require('three');
const RHO=998.2,G=9.81,CD=1,EVERY=8;
function panels(mesh,most=400){
  const p=mesh.attributes.position,ix=mesh.index,n=(ix?ix.count:p.count)/3,out=[];
  const at=i=>new T.Vector3().fromBufferAttribute(p,ix?ix.getX(i):i);
  for(let t=0;t<n;t++)out.push([at(3*t),at(3*t+1),at(3*t+2)]);
  // Halve the longest side until the panels follow the waves well enough.
  while(out.length<most){
    let big=0,best=-1;
    for(let i=0;i<out.length;i++){const [a,b,c]=out[i],s=Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a));if(s>best){best=s;big=i;}}
    let [a,b,c]=out[big];const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
    if(bc>=ab&&bc>=ca)[a,b,c]=[b,c,a];else if(ca>=ab)[a,b,c]=[c,a,b];
    const m=a.clone().lerp(b,.5);out[big]=[a,m,c];out.push([m,b,c]);
  }
  return out;
}
function floater(rb,mesh,water,{drag=CD}={}){
  const list=panels(mesh),q=new T.Quaternion(),o=new T.Vector3(),v=[0,1,2].map(()=>new T.Vector3());
  const e=new T.Vector3(),f=new T.Vector3(),nn=new T.Vector3(),centre=new T.Vector3(),arm=new T.Vector3(),push=new T.Vector3();
  const force=new T.Vector3(),turn=new T.Vector3(),speed=new T.Vector3(),reach=Math.max(...list.flat().map(p=>p.length()));
  // Exact closed-mesh rest volume for submergedFraction reporting.
  let bodyVolume=0;
  for(const [a,b,c] of list)bodyVolume+=e.copy(b).cross(c).dot(a)/6;
  bodyVolume=Math.max(1e-6,Math.abs(bodyVolume));
  const N=5,grid=new Float64Array(N*N),was=new Float64Array(N*N);let before=null;
  const info={volume:0,submergedFraction:0,force,turn};
  function wet(t,dt){
    o.copy(rb.translation());q.copy(rb.rotation());
    const c=rb.worldCom(),lv=rb.linvel(),av=rb.angvel(),mass=rb.mass(),cell=2*reach/(N-1);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++)grid[j*N+i]=water.height(o.x-reach+i*cell,o.z-reach+j*cell,t);
    const level=(x,z,g)=>{
      const a=Math.max(0,Math.min(N-1.001,(x-o.x+reach)/cell)),b=Math.max(0,Math.min(N-1.001,(z-o.z+reach)/cell)),i=a|0,j=b|0,s=a-i,r=b-j;
      return (g[j*N+i]*(1-s)+g[j*N+i+1]*s)*(1-r)+(g[(j+1)*N+i]*(1-s)+g[(j+1)*N+i+1]*s)*r;
    };
    const rise=before===null?0:1/(t-before);
    force.set(0,0,0);turn.set(0,0,0);let volume=0,stiff=0;
    for(const tri of list){
      let poly=tri.map((p,i)=>v[i].copy(p).applyQuaternion(q).add(o));
      const d=poly.map(p=>level(p.x,p.z,grid)-p.y);
      if(d[0]<=0&&d[1]<=0&&d[2]<=0)continue;
      nn.crossVectors(e.subVectors(poly[1],poly[0]),f.subVectors(poly[2],poly[0]));
      const l=nn.length();if(l<1e-14)continue;nn.divideScalar(l);
      let pts=poly.map((p,i)=>[p.x,p.y,p.z,d[i]]);
      if(Math.min(...d)<0){
        const cut=[];
        for(let i=0;i<3;i++){const a=pts[i],b=pts[(i+1)%3];if(a[3]>=0)cut.push(a);if(a[3]*b[3]<0){const s=a[3]/(a[3]-b[3]);cut.push(a.map((x,k)=>x+s*(b[k]-x)));}}
        pts=cut;
      }
      for(let i=1;i+1<pts.length;i++){
        const A=pts[0],B=pts[i],C=pts[i+1];
        e.set(B[0]-A[0],B[1]-A[1],B[2]-A[2]);f.set(C[0]-A[0],C[1]-A[1],C[2]-A[2]);
        const area=.5*e.cross(f).length(),sum=A[3]+B[3]+C[3];if(!(sum>0))continue;
        // Centre of pressure of a linear load on a triangle, exact.
        const w=[A,B,C].map(p=>.25*(1+p[3]/sum));
        centre.set(0,0,0);[A,B,C].forEach((p,k)=>{centre.x+=w[k]*p[0];centre.y+=w[k]*p[1];centre.z+=w[k]*p[2];});
        const load=RHO*G*sum/3*area;
        volume-=sum/3*area*nn.y;
        push.copy(nn).multiplyScalar(-load);
        arm.copy(centre).sub(c);
        // Speed of this spot through the water.
        speed.set(av.x,av.y,av.z).cross(arm);speed.x+=lv.x;speed.y+=lv.y;speed.z+=lv.z;
        if(rise)speed.y-=(level(centre.x,centre.z,grid)-level(centre.x,centre.z,was))*rise;
        const into=speed.dot(nn),s=speed.length();
        if(into>0&&drag){
          const k=.5*RHO*drag*area*into;stiff+=.5*RHO*drag*area*s;
          // Never take away more speed than there is.
          push.addScaledVector(nn,-k*into/(1+k*dt/mass));
        }
        force.add(push);turn.add(arm.cross(push));
      }
    }
    was.set(grid);before=t;
    const extra=.5*RHO*Math.max(0,volume),share=mass/(mass+extra);
    force.y-=mass*G;force.multiplyScalar(share);force.y+=mass*G;
    info.volume=volume;info.submergedFraction=Math.min(1,Math.max(0,volume/bodyVolume));info.share=share;
    rb.resetForces(false);rb.resetTorques(false);
    rb.addForce(force,true);rb.addTorque(turn.multiplyScalar(share),true);
    return info;
  }
  return wet;
}
module.exports={floater,EVERY,RHO};
