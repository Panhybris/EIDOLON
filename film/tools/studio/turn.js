'use strict';
const T=require('three');

// Coordinates are radius and height, in metres. Only the turning step
// creates geometry. This lets several profiles share a single finish.
class Profile {
  points=[];
  point(r,h){
    if(r<0||r>1e5||Math.abs(h)>1e5)throw Error('Profile outside the turning envelope');
    if(this.points.length>=8192)throw Error('Too many profile points');
    const p=new T.Vector2(r,h),prev=this.points.at(-1);
    if(!prev||prev.distanceToSquared(p)>1e-18)this.points.push(p);
  }
  arc(a,b,c,d,e,f){
    const p=this.points.at(-1);
    if(!p)throw Error('Start the curve with studio_section');
    const curve=new T.CubicBezierCurve(p,new T.Vector2(a,b),new T.Vector2(c,d),new T.Vector2(e,f));
    const steps=Math.max(8,Math.min(64,Math.ceil(curve.getLength()*380)));
    for(let i=1;i<=steps;i++){
      const v=curve.getPoint(i/steps);
      this.point(v.x,v.y);
    }
  }
  turn(sides){
    if(!Number.isInteger(sides)||sides<8||sides>2048||this.points.length*sides>1500000)
      throw Error('Use 8 to 2048 sides and at most 1.5M turn vertices');
    if(this.points.length<2||!this.points.some(p=>p.x>0))throw Error('Empty turn profile');
    const m=new T.LatheGeometry(this.points,sides);
    // Blend tangent frames at the joined ends of closed sections.
    const n=this.points.length;
    if(this.points[0].distanceToSquared(this.points.at(-1))<1e-16){
      const attr=m.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
      for(let j=0;j<=sides;j++){
        const a=j*n,b=a+n-1;
        v.fromBufferAttribute(attr,a).add(w.fromBufferAttribute(attr,b)).normalize();
        for(const i of [a,b])attr.setXYZ(i,v.x,v.y,v.z);
      }
    }
    this.points=[];
    return m;
  }
}

// Seamless studio floor and back wall with a quarter circle joining them.
function cove(width,front,back,radius,top){
  if(!(width>0&&radius>0&&top>radius&&front>back+radius))throw Error('Invalid cove dimensions');
  const positions=[],indices=[],normals=[];
  function strip(z,y,a){
    const i=positions.length/3;
    for(const d of [-1,1]){
      positions.push(d*width*.5,y,z);
      normals.push(0,Math.cos(a),Math.sin(a));
    }
    if(i)indices.push(i-2,i-1,i,i,i-1,i+1);
  }
  strip(front,0,0);
  for(let i=0;i<=64;i++){
    const a=i*Math.PI/128;
    strip(back+radius*(1-Math.sin(a)),radius*(1-Math.cos(a)),a);
  }
  strip(back,top,Math.PI/2);
  const m=new T.BufferGeometry();
  m.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  m.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  m.setIndex(indices);return m;
}
function panel(x,y,z,tx,ty,tz,width,height,r,g,b){
  const normal=new T.Vector3(tx-x,ty-y,tz-z);
  if(normal.lengthSq()<1e-16||width<=0||height<=0||Math.min(r,g,b)<0)throw Error('Invalid area light');
  normal.normalize();
  const up=Math.abs(normal.y)>.99999?new T.Vector3(0,0,1):new T.Vector3(0,1,0);
  const across=new T.Vector3().crossVectors(up,normal).normalize();
  const vertical=new T.Vector3().crossVectors(normal,across);
  const axes=[...across.multiplyScalar(width).toArray(),...vertical.multiplyScalar(height).toArray()];
  const l=[x,y,z,Math.sqrt(width*height/Math.PI),r/Math.PI,g/Math.PI,b/Math.PI];
  l.axes=axes;return l;
}
module.exports={Profile,cove,panel};
