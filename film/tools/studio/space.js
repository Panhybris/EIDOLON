'use strict';
const T = require('three');


function random(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function terrain(seed) {
  const rand = random(seed), table = Float32Array.from({length:32768},rand);
  const at = (x,y,z)=>table[(x&31) | ((y&31)<<5) | ((z&31)<<10)];
  const mix = (a,b,t)=>a+(b-a)*t;
  const smooth = t=>t*t*(3-2*t);
  function value(x,y,z) {
    const i=Math.floor(x), j=Math.floor(y), k=Math.floor(z);
    const u=smooth(x-i), v=smooth(y-j), w=smooth(z-k);
    const plane = k=>mix(mix(at(i,j,k),at(i+1,j,k),u),mix(at(i,j+1,k),at(i+1,j+1,k),u),v);
    return mix(plane(k),plane(k+1),w);
  }
  return (x,y,z)=>{
    let a=0, amp=.52;
    for (let i=0;i<6;i++) {
      a += value(x,y,z)*amp;
      x=x*2.08+4; y=y*2.08-3; z=z*2.08+2; amp *= .50;
    }
    return a;
  };
}
function triangles(points, normals) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  if (normals) g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  else g.computeVertexNormals();
  return g;
}

// Allocate one mesh per material. The planet is continuous across the seams
// because all elevations, normals and cloud bands use object-space coordinates.
function globe(radius,seed) {
  const field = terrain(seed), weather = terrain(seed+7919);
  const p = new T.IcosahedronGeometry(1,100).attributes.position.array;
  const groups = new Map(), result = [];
  const palette = ['02132e','033267','0866a4','1bafc8','6b8760','50644a','ac936c','d7dddd','effaff'];
  const ice = new T.Color('#44aaff');
  for (let i=0;i<p.length;i+=9) {
    let x = (p[i]+p[i+3]+p[i+6])/3, y = (p[i+1]+p[i+4]+p[i+7])/3, z = (p[i+2]+p[i+5]+p[i+8])/3;
    const h = field(3*x,3*y,3*z);
    const wind = 7*y+.85*field(6*x,6*y,6*z)+Math.sin(6*x+2*z+y)*.32;
    const cloud = weather(x*5+.6*wind,wind*2,z*5+.4*wind);
    const band = Math.abs(y)>.88+.14*(h-.52) ? 7 :
      h<.36?0:h<.48?1:h<.53?2:h<.548?3:h<.60?4:h<.68?5:6;
    const c = Math.max(0,Math.min(4,Math.floor((cloud-.485)*20)));
    const limb = Math.abs(z)<.265 ? 4 : 0;
    const id = (band*5+c)*7+limb;
    if (!groups.has(id)) {
      const col = new T.Color('#'+palette[band]).lerp(new T.Color('#f5fcff'),[0,.13,.32,.61,.92][c]);
      col.lerp(ice,limb/6);
      groups.set(id,{pos:[],norm:[],paint:[...col.toArray(),c===0&&band<4?.27:.78,0,0,limb>1?.21*limb:0]});
    }
    const group = groups.get(id);
    for(let j=i;j<i+9;j++){ group.pos.push(radius*p[j]); group.norm.push(p[j]); }
  }
  for(const g of groups.values()) result.push({mesh:triangles(g.pos,g.norm),paint:g.paint});
  // Thin luminous limb around the equator facing the lens.
  for (const [r,w,e] of [[1.021,.006,3.8],[1.029,.003,1.15],[1.034,.002,.42]]) {
    result.push({mesh:new T.TorusGeometry(radius*r,radius*w,6,220),paint:[.025,.34,1,.8,0,0,e]});
  }
  return result;
}
function meteor(radius,seed) {
  const field=terrain(seed);
  const mesh=new T.IcosahedronGeometry(radius,20);
  const p=mesh.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const t=2.4/radius;
    const g=.54+.90*field(x*t,y*t,z*t);
    p.setXYZ(i,1.18*x*g,.84*y*g,z*g);
  }
  mesh.computeVertexNormals();
  return mesh;
}
function stars(radius,count,seed) {
  const rng=random(seed), parts=[];
  for(let l=0;l<3;l++) {
    const p=[];
    for(let i=l;i<count;i+=3) {
      const x=radius*(rng()-.5)*2.1, y=radius*(rng()-.5)*1.25, z=-radius*(.86+.25*rng());
      const r=radius*(.00022+.00074*Math.pow(rng(),9));
      p.push(x-r,y-r,z,x+r,y-r,z,x,y+r,z);
    }
    if (p.length) parts.push({mesh:triangles(p),paint:[...[[.53,.76,1],[1,.68,.44],[.92,.98,1]][l],1,0,0,[4,2,7][l]]});
  }
  return parts;
}
// Layered, closed ribbons. Each crest has its own correlated contour and
// tongues of hot gas attached to the local normal, so the profile can turn.
function plasma(radius,width,seed) {
  const pos=[], rand=random(seed),field=terrain(seed);
  const point=(theta,r,z)=>[radius*r*Math.cos(theta),radius*r*Math.sin(theta),radius*z];
  const layers=720;
  let previous;
  for(let i=0;i<=layers;i++) {
    const t=i*2*Math.PI/layers;
    const h=field(13*Math.cos(t),13*Math.sin(t),.1)-.5;
    const w=width/radius;
    const r=1+h*.17;
    const low=point(t,r-w,.023*h), high=point(t,r+w*(.6+rand()*2),.052*h);
    if(previous) {
      const [a,b]=previous;
      pos.push(...a,...b,...high,...a,...high,...low);
      const size=w*(1+rand()**3*4.5);
      pos.push(...a,...b,...point(t+size*.23,r+(rand()<.22?size:-size),size*.75));
    }
    previous=[low,high];
  }
  return triangles(pos);
}
module.exports={terrain,globe,meteor,stars,random,triangles,plasma};
