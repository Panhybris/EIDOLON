'use strict';
const T=require('three');
const {random,terrain,triangles}=require('./space');
const {pose}=require('./packet');

const V=T.Vector3;
const stop=x=>Math.max(0,Math.min(1,x));
const smooth=x=>stop(x)**2*(3-2*stop(x));
const material=(hex,roughness=0.76,emission=0)=>[...new T.Color('#'+hex).toArray(),roughness,0,0,emission];
const impact=new V(-.58,.13,.81).normalize();

function batch(){
  const groups=new Map();
  return {
    add(paint,a,b,c,round=false){
      if(!groups.has(paint))groups.set(paint,{paint,points:[],normals:[]});
      const g=groups.get(paint);
      const n=round?null:new V().subVectors(b,a).cross(new V().subVectors(c,a)).normalize();
      for(const p of [a,b,c]){
        g.points.push(p.x,p.y,p.z);
        const dir=round?p.clone().normalize():n;
        g.normals.push(dir.x,dir.y,dir.z);
      }
    },
    finish(local){return Array.from(groups.values(),g=>({mesh:triangles(g.points,g.normals),paint:g.paint,local}));}
  };
}

// Partition a continuous triangulated shell into warped spherical Voronoi cells.
// Shared edges are matched before displacement. Every cell gets its own solid
// underside, exposed strata, spin and time of arrival of the rupture front.
function fracture(radius,seed,hit,speed,count) {
  const rand=random(seed),earth=terrain(seed),cloud=terrain(seed+389),rift=terrain(seed+81);
  const parts=[];
  const centers=Array.from({length:count},(_,i)=>{
    const y=1-2*(i+.5)/count,theta=2.39996323*i+.37*rand();
    const r=Math.sqrt(1-y*y);
    return new V(r*Math.cos(theta),y,r*Math.sin(theta));
  });
  const hot=material('ff9d38',.7,5.3),lava=material('ff4505',.89,1.85),scoria=material('a82305',.84,.64);
  const ash=material('341e1c'),basalt=material('17141c'),stone=material('48312b');
  const crust=[material('031935',.31),material('0b3760',.29),material('146792',.24),
    material('345140'),material('6e603e'),material('a1956f'),material('547589'),
    material('91b4c4'),material('c3d6df'),material('f2f8fb')];
  const horizon=[material('407db6',.4,.31),material('66bfff',.4,1.22)];
  const cells=centers.map(center=>({center,shell:batch(),rims:batch(),edges:new Map()}));
  const mesh=new T.IcosahedronGeometry(1,103);
  const xyz=mesh.attributes.position;
  const ids=new Map(),vertices=[];
  function vertex(i){
    const u=new V().fromBufferAttribute(xyz,i);
    const id=[u.x,u.y,u.z].map(x=>Math.round(x*1e5)).join('/');
    if(ids.has(id))return ids.get(id);
    const h=earth(u.x*4,u.y*4,u.z*4);
    const relief=.024*Math.max(0,h-.533);
    const index=vertices.push({u,outer:u.clone().multiplyScalar(radius*(1+relief)),h,
      inner:u.clone().multiplyScalar(radius*(.70+.14*rift(5*u.x,5*u.y,5*u.z)))})-1;
    ids.set(id,index);
    return index;
  }
  function edge(cell,a,b){
    const k=Math.min(a,b)*1000000+Math.max(a,b);
    if(!cell.edges.delete(k))cell.edges.set(k,[a,b]);
  }
  for(let i=0;i<xyz.count;i+=3) {
    const ia=vertex(i),ib=vertex(i+1),ic=vertex(i+2);
    const a=vertices[ia],b=vertices[ib],c=vertices[ic];
    const {x,y,z}=a.u.clone().add(b.u).add(c.u).normalize();
    const h=(a.h+b.h+c.h)/3;
    const bias=new V(x+.23*(rift(8*x,8*y,8*z)-.5), y+.21*(rift(9*x+3,8*y,6*z)-.5),z+.22*(rift(6*x,9*y-4,9*z)-.5));
    let cell,best=-Infinity;
    for(const entry of cells) {
      const w=entry.center.dot(bias);
      if(w>best){best=w;cell=entry;}
    }
    const u=x-.21,v=y+.27;
    const spin=4.8*Math.exp(-11*(u*u+v*v));
    const a1=u*Math.cos(spin)-v*Math.sin(spin), b1=u*Math.sin(spin)+v*Math.cos(spin);
    const wisps=cloud(17*x+1.6,15*y,15*z);
    const haze=cloud(6*a1+2*wisps,17*b1+2.6*wisps,7.6*z+.65*a1)+.26*(wisps-.5);
    let paint=h<.39?0:h<.511?1:h<.53?2:h<.576?3:h<.64?4:5;
    if(Math.abs(y)>.88+.14*(h-.55))paint=9;
    if(haze>.498)paint=Math.max(paint,Math.min(9,6+Math.floor((haze-.498)*21)));
    // The blue limb travels with the skin, including on the separating fragments.
    const facing=z+.06*y-.06*x;
    const limb=Math.abs(facing-.22);
    cell.shell.add(limb<.085?horizon[limb<.035?1:0]:crust[paint],a.outer,b.outer,c.outer,true);
    cell.shell.add(h>.59?stone:h>.47?ash:basalt,a.inner,c.inner,b.inner);
    edge(cell,ia,ib);edge(cell,ib,ic);edge(cell,ic,ia);
  }
  for(const {center,shell,rims,edges} of cells) {
    for(const [ia,ib] of edges.values()){
      const a=vertices[ia],b=vertices[ib];
      let p=a.outer,q=b.outer;
      const heat=rift(12*a.u.x,12*a.u.y,12*a.u.z);
      const depthAt=(v,depth)=>depth>=1?1:depth*(.3+1.35*v.h);
      for(const [depth,paint] of [[.078,heat>.38?hot:lava],[.29,heat>.51?lava:scoria],[.69,a.h>.46?ash:stone],[1,basalt]]){
        const m=a.outer.clone().lerp(a.inner,depthAt(a,depth));
        const n=b.outer.clone().lerp(b.inner,depthAt(b,depth));
        const target=paint===hot||paint===lava||paint===scoria?rims:shell;
        target.add(paint,p,q,n);target.add(paint,p,n,m);
        p=m;q=n;
      }
    }
    const arrival=hit+.024+.27*Math.acos(Math.max(-1,Math.min(1,center.dot(impact))))+.055*rand();
    const axis=new V(rand()-.5,rand()-.5,rand()-.5).normalize();
    const omega=(.51+rand()*1.91)*(rand()>.5?1:-1);
    const pivot=center.clone().multiplyScalar(.884*radius);
    const toOrigin=new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z);
    const velocity=center.clone().addScaledVector(axis,.23).multiplyScalar(speed*(.69+.66*rand()));
    // Integrate a short pressure pulse, then let the fragments coast freely.
    const transform=(parent,time)=>{
      const t=Math.max(0,time-arrival);
      const travel=t+.29*Math.expm1(-t/.29);
      const translation=pivot.clone().addScaledVector(velocity,travel);
      return new T.Matrix4().makeRotationAxis(axis,omega*travel).setPosition(translation).multiply(toOrigin);
    };
    parts.push(...shell.finish(transform));
    parts.push(...rims.finish((parent,t)=>t<arrival?pose(0,0,0,0,0,0,.95):transform(parent,t)));
  }
  parts.push(...blast(radius,hit,rand,speed));
  return parts;
}

function blast(radius,hit,rand,speed) {
  const parts=[];
  const point=impact.clone().multiplyScalar(radius);
  // Fixed material regions on a turbulent expanding fireball.
  const heat=[material('8b2208',.8,.4),material('e04005',.8,1.2),material('ff700e',.8,2.4),
    material('ff9716',.8,4.7),material('ffb234',.8,7.3),material('ffe29d',.8,12)];
  const fire=batch(),noise=terrain(Math.floor(rand()*1e6));
  const map=new T.IcosahedronGeometry(1,21).attributes.position;
  function lobe(i) {
    const n=new V().fromBufferAttribute(map,i);
    return n.multiplyScalar(.57+.83*noise(4*n.x,4*n.y,4*n.z));
  }
  for(let i=0;i<map.count;i+=3) {
    const p=lobe(i),q=lobe(i+1),r=lobe(i+2);
    const f=noise(8*p.x+6,10*p.y,9*p.z);
    const t=Math.floor(Math.min(5,Math.max(0,3.18+13*(f-.5)+9*(.96-p.length()))));
    fire.add(heat[t],p,q,r);
  }
  const fireMesh=fire.finish();
  for(let i=0;i<15;i++){
    const source=i===0?point:i===1?new V():new V(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(radius*.51);
    const start=hit+(i===0?0:i===1?.08:.18+rand()*.65);
    const extent=radius*(i===0?.37:i===1?.81:.15+rand()*.30);
    const duration=i===0?.70:i===1?1.98:.7+rand()*.91;
    const rate=rand()*50+6,drift=i<2?0:speed*(.28+rand()*.47);
    const local=(_,time)=>{
      const dt=Math.max(0,time-start);
      const q=source.clone().multiplyScalar(1+dt*drift/radius);
      const scale=extent*smooth(dt/(i===0?.10:.29))*(1-smooth((dt/duration-.51)*2.05));
      if(scale<.001)return pose(0,0,0,0,0,0,.001);
      return pose(q.x,q.y,q.z,dt*rate,i*99+dt*37,-dt*rate*.6,scale);
    };
    for(const g of fireMesh)parts.push({...g,local});
  }
  // An oblique shock front follows the rock's contact normal.
  const align=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,0,1),impact));
  const front= new T.TorusGeometry(1,.008,6,192);
  for(let i=0;i<3;i++){
    const mesh=i===0?front:require('./space').plasma(1,.017,99+i);
    parts.push({mesh,paint:heat[4-i],local:(_,t)=>{
      const a=(t-hit-.02-i*.036)*3.1;
      if(a<=.01 || a>3.1)return pose(0,0,0,0,0,0,.001);
      const q=impact.clone().multiplyScalar(Math.cos(a)*radius*1.028);
      return new T.Matrix4().makeTranslation(q.x,q.y,q.z).multiply(align).multiply(pose(0,0,0,0,0,a*15,radius*1.028*Math.sin(a)));
    }});
  }
  const stones=Array.from({length:9},(_,i)=>require('./space').meteor(1,38+i).scale(.57+rand(),.43+rand(),.39+rand()));
  const smoke=material('231d21',.74),iron=material('491d13',.55),cinder=material('6b2b18',.8,.14);
  const trail=new T.CylinderGeometry(.036,.16,2,5).rotateX(Math.PI/2);
  for(let i=0;i<1000;i++){
    const localImpact=i<249, spark=i%4!==0;
    const dir=new V(rand()-.5,rand()-.5,rand()-.5).normalize();
    const origin=localImpact?point:dir.clone().multiplyScalar(.69*radius);
    const latency=localImpact?rand()*.36:.27+rand()*.67;
    const velocity=dir.clone().addScaledVector(impact,localImpact?.41:0).normalize().multiplyScalar(speed*(.7+rand()*1.7)*(spark?2:1));
    const axis=new V(rand()-.5,rand()-.5,rand()-.5).normalize();
    const angular=2+rand()*8;
    const rest=spark?new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,0,1),velocity.clone().normalize())):null;
    const size=radius*(spark?.009+rand()*.022:.005+rand()**3*.041);
    const life=.54+rand()*1.36;
    const paint=spark?heat[2+i%4]:[smoke,iron,cinder][(i/4)%3];
    parts.push({mesh:spark?trail:stones[(i/4)%9],paint,local:(_,t)=>{
      const age=t-hit-latency;
      if(age<=0)return pose(0,0,0,0,0,0,.001);
      const q=origin.clone().addScaledVector(velocity,age);
      const s=Math.max(.0005,size*(spark?1-smooth(age/life):1));
      const m=rest?rest.clone():new T.Matrix4().makeRotationAxis(axis,angular*age);
      return m.scale(new V(s,s,s)).setPosition(q);
    }});
  }
  return parts;
}
module.exports={fracture};

