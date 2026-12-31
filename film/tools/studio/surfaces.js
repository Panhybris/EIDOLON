'use strict';
const T=require('three');

// Coordinates are local to the transform controlled by studio_key.
function facet(points,sheet=false){
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const triangle=new T.Triangle().setFromAttributeAndIndices(mesh.attributes.position,0,1,2);
  if(!(triangle.getArea()>1e-12))throw Error('Facet needs three non-collinear points');
  if(sheet)return foldedSheet(triangle);
  mesh.computeVertexNormals();
  return mesh;
}
// A slightly bowed sheet. Faces share a continuous displacement along
// common edges, yet retain their separate normals at a fold. The crease
// rolls toward the inside of each face and gradually vanishes at corners.
function foldedSheet(tri){
  const {a,b,c}=tri,n=28,points=[],indices=[],normal=tri.getNormal(new T.Vector3());
  const p=new T.Vector3();
  const size=Math.min(.25,Math.sqrt(tri.getArea()));
  // Very narrow flaps cannot take as much bow as the broad faces.
  const longest=Math.sqrt(Math.max(a.distanceToSquared(b),b.distanceToSquared(c),c.distanceToSquared(a)));
  const amp=Math.min(.008*size,.018*tri.getArea()/longest);
  for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
    const u=i/n,v=j/n,w=1-u-v;
    p.copy(a).multiplyScalar(w).addScaledVector(b,u).addScaledVector(c,v);
    const {x,y,z}=p;
    // The global term depends on position alone, including at a seam.
    p.x+=.0017*Math.sin(16*y+12*z)*Math.sin(9*x+2*z);
    p.y+=.0024*Math.sin(23*x+4*y+9*z)+.00031*Math.sin(106*x+29*z+17*y);
    p.z+=.0022*Math.sin(11*x+23*y+3*z)+.00036*Math.sin(71*x-31*y+33*z);
    const f=Math.max(0,Math.min(w,u,v)),fold=27*w*u*v;
    const bow=fold*(1.15+.52*Math.sin(46*x-14*y+17*z)+.24*Math.sin(73*x+99*z));
    const seam=f*Math.exp(-28*f)*32;
    p.addScaledVector(normal,amp*(bow-seam));
    const k=points.length/3,h=k+n+1-i;
    points.push(p.x,p.y,p.z);
    if(j<n-i)indices.push(k,h,k+1);
    if(j<n-i-1)indices.push(k+1,h,h+1);
  }
  const out=new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(points,3));
  out.setIndex(indices);out.computeVertexNormals();
  return out;
}

// A finite wave field. Derivatives of the same components give continuous
// normals, including on coarser triangles at the outer edges of the patch.
function sea(components,width,depth,n){
  const waves=components.map(([a,length,deg,phase])=>{
    const k=2*Math.PI/length,ang=deg*Math.PI/180;
    return {a,kx:k*Math.cos(ang),kz:k*Math.sin(ang),p:phase*Math.PI/180};
  });
  const mesh=new T.BufferGeometry(),stride=n+1;
  const xyz=new Float32Array(stride*stride*3),norm=new Float32Array(xyz.length);
  const indices=new Uint32Array(6*n*n);
  const wide=7,open=Math.max(width,depth)>60;
  // Densest near the centre, where the camera and hero subject usually are.
  function coord(i,size){
    const t=2*i/n-1;
    // Open water: centimetres under the lens, metres at the horizon.
    if(open)return size*.5*Math.sinh(wide*t)/Math.sinh(wide);
    return size*.5*t*(.35+.65*t*t);
  }
  for(let j=0;j<=n;j++){
    const z=coord(j,depth);
    for(let i=0;i<=n;i++){
      const x=coord(i,width),v=j*stride+i;
      let y=0,dx=0,dz=0;
      for(const {a,kx,kz,p} of waves){
        const r=x*kx+z*kz+p,s=a*Math.cos(r);
        y+=a*Math.sin(r);dx+=kx*s;dz+=kz*s;
      }
      const inv=1/Math.hypot(dx,1,dz);
      xyz.set([x,y,z],3*v);norm.set([-dx*inv,inv,-dz*inv],3*v);
      if(i<n&&j<n)indices.set([v,v+stride,v+1,v+1,v+stride,v+stride+1],6*(j*n+i));
    }
  }
  mesh.setAttribute('position',new T.BufferAttribute(xyz,3));
  mesh.setAttribute('normal',new T.BufferAttribute(norm,3));
  mesh.setIndex(new T.BufferAttribute(indices,1));
  return mesh;
}

// Linear finite-depth gravity waves. Wave vectors live in the sea's local
// coordinates. Send the actual angular frequencies to the vertex updater.
function disperse(ocean,depth,gravity){
  const waves=ocean.components.map(([a,length,deg,p])=>{
    const k=2*Math.PI/length,ang=deg*Math.PI/180;
    return {a,kx:k*Math.cos(ang),kz:k*Math.sin(ang),phase:p*Math.PI/180,
      omega:Math.sqrt(gravity*k*Math.tanh(depth*k))};
  });
  const [x0,y0,z0]=ocean.center;
  function height(x,z,t){
    let h=y0,u=x-x0,v=z-z0;
    // Water also moves sideways. Find the piece that is now under this spot.
    if(sea.chop)for(let i=0;i<14;i++){
      let dx=0,dz=0;
      for(const w of waves){
        const c=sea.chop*w.a*Math.cos(u*w.kx+v*w.kz+w.phase-w.omega*t)/Math.hypot(w.kx,w.kz);
        dx+=c*w.kx;dz+=c*w.kz;
      }
      u=.45*u+.55*(x-x0-dx);v=.45*v+.55*(z-z0-dz);
    }
    for(const w of waves)h+=w.a*Math.sin(u*w.kx+v*w.kz+w.phase-w.omega*t);
    return h;
  }
  function swell(x,z,t){
    let h=0;
    for(const w of waves)if(Math.hypot(w.kx,w.kz)<3.5)h+=w.a*Math.sin((x-x0)*w.kx+(z-z0)*w.kz+w.phase-w.omega*t);
    return h;
  }
  // Sideways motion of the water itself under the long waves.
  function drift(x,z,t){
    let dx=0,dz=0;
    if(sea.chop)for(const w of waves){
      const k=Math.hypot(w.kx,w.kz);
      if(k>=3.5)continue;
      const c=sea.chop*w.a*Math.cos((x-x0)*w.kx+(z-z0)*w.kz+w.phase-w.omega*t)/k;
      dx+=c*w.kx;dz+=c*w.kz;
    }
    return [dx,dz];
  }
  const sea={waves,height,swell,drift,centre:ocean.center};
  return sea;
}

// Nine waterline probes estimate the average water level and its slopes
// along the vessel. An exactly integrated, critically damped response
// smooths heave, pitch and roll. Horizontal travel stays under author control.
function floatPose({water,length,beam,response},fps){
  const state=[0,0,0],rate=[0,0,0],level=water.height;
  const dt=1/fps,w=1/response,decay=Math.exp(-w*dt);
  const axis=new T.Vector3(),tilt=new T.Quaternion(),out=new T.Matrix4();
  return (pose,time)=>{
    const e=pose.elements,[ox,oz]=water.drift(e[12],e[14],time),x=e[12]+ox,z=e[14]+oz,u=Math.atan2(-e[2],e[0]);
    const c=Math.cos(u),s=Math.sin(u);
    let h=0,hx=0,hz=0;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const a=i*length*.5,b=j*beam*.5;
      const y=level(x+c*a+s*b,z-s*a+c*b,time);
      h+=y;hx+=i*y;hz+=j*y;
    }
    const target=[h/9,hx/(3*length),hz/(3*beam)];
    for(let i=0;i<3;i++){
      if(time===0){state[i]=target[i];rate[i]=0;continue;}
      const d=state[i]-target[i],v=rate[i]+w*d;
      state[i]=target[i]+(d+dt*v)*decay;
      rate[i]=(rate[i]-w*dt*v)*decay;
    }
    const normal=axis.set(-c*state[1]-s*state[2],1,s*state[1]-c*state[2]).normalize();
    tilt.setFromUnitVectors(T.Object3D.DEFAULT_UP,normal);
    return out.makeRotationFromQuaternion(tilt).multiply(pose).setPosition(x,e[13]+state[0],z);
  };
}
module.exports={facet,sea,disperse,floatPose};
