'use strict';
// A material group is one mesh in bone space. Reuse shared geometry for rigid trim.
const T=require('three');
const {RoundedBoxGeometry}=require('three/addons/geometries/RoundedBoxGeometry.js');
const V=T.Vector3, M=T.Matrix4;
const mat=(hex,r=.5,m=0,c=0,e=0,finish=0)=>{
  const p=[...new T.Color('#'+hex).toArray(),r,m,c,e];
  if(finish)p.finish=finish;
  return p;
};
function matrix(x,y,z,rx=0,ry=0,rz=0){
  return new M().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);
}
function aim(a,b,normal=new V(0,0,1)){
  const y=b.clone().sub(a).normalize();
  const x=y.clone().cross(normal);
  if(x.lengthSq()<1e-8)x.crossVectors(y,new V(1,0,0));
  x.normalize();
  return new M().makeBasis(x,y,x.clone().cross(y)).setPosition(a);
}
const box=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,18,12);
class Kit {
  groups=new Map();
  part(paint,mesh,transform=new M()){
    if(!this.groups.has(paint))this.groups.set(paint,{xyz:[],norm:[],ix:[]});
    const {xyz,norm,ix}=this.groups.get(paint), offset=xyz.length/3,vec=new V();
    if(!mesh.attributes.normal)mesh.computeVertexNormals();
    const nm=new T.Matrix3().getNormalMatrix(transform);
    for(let i=0;i<mesh.attributes.position.count;i++){
      vec.fromBufferAttribute(mesh.attributes.position,i).applyMatrix4(transform);
      xyz.push(vec.x,vec.y,vec.z);
      vec.fromBufferAttribute(mesh.attributes.normal,i).applyMatrix3(nm).normalize();
      norm.push(vec.x,vec.y,vec.z);
    }
    const idx=mesh.index?.array;
    for(let i=0,n=idx?.length??mesh.attributes.position.count;i<n;i++)ix.push(offset+(idx?idx[i]:i));
  }
  block(p,x,y,z,w,h,d,bevel=0,rx=0,ry=0,rz=0){
    const t=matrix(x,y,z,rx,ry,rz);
    if(bevel>0)this.part(p,new RoundedBoxGeometry(w,h,d,1,bevel),t);
    else this.part(p,box,t.scale(new V(w,h,d)));
  }
  oval(p,x,y,z,w,h,d,rx=0,ry=0,rz=0){this.part(p,sphere,matrix(x,y,z,rx,ry,rz).scale(new V(w,h,d)));}
  bar(p,a,b,width,r2=width,segments=10){
    const start=new V(...a),end=new V(...b);
    const length=start.distanceTo(end);
    this.part(p,new T.CylinderGeometry(r2,width,length,segments),aim(start,end).setPosition(start.lerp(end,.5)));
  }
  // Loft elliptical contours (height, forward and lateral radii, forward offset).
  loft(p,rows,n=28){
    const xyz=[],ix=[];
    for(const [j,[y,w,d,x=0]] of rows.entries())for(let i=0;i<n;i++){
      const angle=i*2*Math.PI/n;
      xyz.push(x+w*Math.cos(angle),y,d*Math.sin(angle));
      if(j){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
        ix.push(a,a+n,b,b,a+n,b+n);
      }
    }
    const last=(rows.length-1)*n;
    for(let i=1;i<n-1;i++)ix.push(0,i,i+1,last,last+i+1,last+i);
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    mesh.setIndex(ix);
    this.part(p,mesh);
  }
  finish(local){
    return [...this.groups].map(([paint,{xyz,norm,ix}])=>{
      const mesh=new T.BufferGeometry();
      mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      mesh.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
      mesh.setIndex(ix);
      return {paint,mesh,local};
    });
  }
}
module.exports={Kit,mat,aim,matrix};
