'use strict';
const T=require('three');
const {random,triangles}=require('./space');
const {pose}=require('./packet');
// Flatten a rigid assembly into one indexed draw per finish, even for
// repeated details such as grille slats, rims and hundreds of windows.
function assembly() {
  const groups=new Map();
  const mat=(color,r=.42,m=.12,emit=0)=>[...new T.Color('#'+color).toArray(),r,m,0,emit];
  function part(geo,paint,x,y,z,rx=0,ry=0,rz=0) {
    const key=paint.join(',');
    if(!groups.has(key)) groups.set(key,{paint,pos:[],norm:[]});
    const {pos,norm}=groups.get(key);
    geo.applyMatrix4(pose(x,y,z,rx,ry,rz));
    const p=geo.attributes.position,n=geo.attributes.normal;
    for(let i=0;i<(geo.index?.count||p.count);i++) {
      const j=geo.index?geo.index.getX(i):i;
      pos.push(p.getX(j),p.getY(j),p.getZ(j));
      norm.push(n.getX(j),n.getY(j),n.getZ(j));
    }
  }
  const box=(paint,w,h,d,...p)=>part(new T.BoxGeometry(w,h,d),paint,...p);
  const egg=(paint,w,h,d,...p)=>part(new T.SphereGeometry(1,24,16).scale(w,h,d),paint,...p);
  function bar(paint,r,a,b,sides=8) {
    const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from);
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize());
    part(new T.CylinderGeometry(r,r,dir.length(),sides).applyQuaternion(q),paint,...from.lerp(to,.5).toArray());
  }
  const finish=()=>Array.from(groups.values(),g=>({mesh:triangles(g.pos,g.norm),paint:g.paint}));
  return {part,mat,egg,box,bar,finish};
}
function bike(x,y,z,lean,livery,trim) {
  const {part,mat,egg,box,bar,finish}=assembly();
  const tire=mat('111322',.74,0), alloy=mat('8f929d',.25,.78), frame=mat('181829',.28,.6);
  const lacquer=mat(livery,.20,.27),suit=mat(livery,.5,.08),glass=mat('12192c',.09,.78);
  const led=mat(trim,.45,0,6),ice=mat('dcffff',.4,0,11);
  const moving=[];
  for(const axle of [-.79,.79]){
    const wheel=assembly();
    const torus=(r,t,c,dx=0)=>wheel.part(new T.TorusGeometry(r,t,14,54),c,dx,0,0,0,90);
    torus(.249,.091,tire);
    for(const s of [-1,1]) {
      torus(.185,.015,led,s*.072);
      torus(.236,.006,led,s*.090);
      torus(.141,.018,alloy,s*.063);
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7;
        wheel.bar(frame,.016,[s*.04,0,0],[s*.036,.18*Math.cos(a),.18*Math.sin(a)]);
      }
      bar(alloy,.034,[s*.116,.34,axle],[s*.120,axle>0?.95:.53,axle>0?.49:-.02]);
    }
    bar(frame,.062,[-.14,.34,axle],[.14,.34,axle]);
    for (const piece of wheel.finish()) {
      moving.push({...piece,local:(m)=>pose(0,.34,axle,(m.elements[14]-z)/.34*180/Math.PI)});
    }
  }
  egg(frame,.22,.28,.62,0,.50,0);
  egg(lacquer,.25,.225,.47,0,.72,.10,-8);
  egg(lacquer,.25,.17,.35,0,.81,.56,-13);
  egg(glass,.195,.18,.27,0,.94,.56,-35);
  box(frame,.34,.09,.63,0,.70,-.47,13);
  bar(frame,.028,[-.42,.97,.45],[.42,.97,.45]);
  egg(frame,.205,.135,.29,0,.74,-.36);
  // Hips, spine, neck, helmet, visor and chin guard.
  egg(suit,.214,.167,.40,0,1.016,-.108,-50);
  egg(suit,.27,.15,.187,0,1.223,.075,-27);
  bar(tire,.097,[0,1.23,.09],[0,1.33,.19]);
  egg(lacquer,.169,.193,.20,0,1.422,.235,11);
  egg(glass,.171,.112,.156,0,1.425,.305,12);
  egg(lacquer,.139,.054,.116,0,1.304,.302,10);
  for(const s of [-1,1]) {
    const shoulder=[s*.206,1.21,.08],elbow=[s*.342,.99,.09],wrist=[s*.35,.96,.46];
    const hip=[s*.13,.797,-.35],knee=[s*.266,.665,.176],heel=[s*.195,.343,-.253];
    for(const [a,b,r] of [[shoulder,elbow,.084],[elbow,wrist,.069],[hip,knee,.108],[knee,heel,.076]]) bar(suit,r,a,b,12);
    egg(suit,.11,.103,.119,...shoulder);
    egg(tire,.078,.084,.085,...elbow);
    egg(tire,.067,.058,.079,...wrist);
    egg(frame,.093,.1,.116,...knee);
    egg(tire,.079,.077,.155,...heel);
    bar(led,.009,[s*.334,.978,.113],[s*.37,.946,.40]);
    bar(led,.009,[s*.155,1.43,.30],[s*.129,1.404,.404]);
    egg(lacquer,.101,.21,.36,s*.197,.623,.286,-31);
    bar(led,.019,[s*.10,.754,.88],[s*.239,.863,.69]);
    bar(ice,.026,[s*.045,.794,.896],[s*.163,.85,.817]);
    bar(led,.015,[s*.289,.682,.45],[s*.213,.36,-.105]);
    bar(frame,.015,[s*.214,.912,.57],[s*.406,1.069,.56]);
    egg(lacquer,.079,.044,.055,s*.406,1.069,.56);
  }
  return [...finish(),...moving];
}
function boulevard(count,seed) {
  if (count<1 || count>32) throw Error('Use 1..32 blocks per side');
  const {part,mat,box,bar,finish}=assembly(),rng=random(seed);
  const cyan=mat('10cfff',.5,0,3.8),pink=mat('ff1465',.5,0,3.9);
  const ice=mat('ffd29d',.5,0,4),palm=mat('1b1234',.66),curb=mat('39334c');
  box(mat('282740',.19,.47),19,.12,175,0,-.062,-35);
  for(let i=0;i<32;i++) box(mat('eadca4',.32,.19),.079,.004,1.17,0,.001,26-3.1*i);
  for(let i=0;i<128;i++) {
    const t=i/128;
    const c=new T.Color('#ff7016').lerp(new T.Color('#ad195f'),Math.min(1,t*3)).lerp(new T.Color('#17113e'),Math.min(1,t**1.5));
    box([...c.toArray(),1,0,0,1.1],220,.501,.2,0,i*.5-.24,-110);
  }
  part(new T.CircleGeometry(8,96),mat('ff9e26',.8,0,3.5),0,5,-91);
  for(let i=0;i<6;i++) box(mat('e44140',.7,0,1.4),16,.24,.1,0,.23+i*1.24,-90.88);
  for(const s of [-1,1]) {
    const accent=s<0?pink:cyan;
    box(curb,4,.22,132,s*6.3,.072,-38);
    box(accent,.06,.04,130,s*4.29,.115,-38);
    box(accent,.04,.008,130,s*3.0,.003,-38);
    for(let i=0;i<count;i++) {
      const z=20-i*6.85,h=3+rng()**2*14,style=rng()<.5?pink:cyan;
      const facade=mat(['393661','43325b','56234a','1c203c'][i%4],.37,.17);
      box(facade,5,h,6.7,s*9.15,h/2,z);
      box(facade,3,h*.20,3.2,s*9.4,h*1.04,z);
      box(style,.071,h,.07,s*6.625,h/2,z+3.33);
      for(const y of [2.4,2.7,h-.12]) box(style,5.1,.051,6.78,s*9.15,y,z);
      for(let j=1;j<h-1;j+=1.36) for(let k=0;k<4;k++) {
        const c=rng()<.35?ice:style;
        if (rng()<.66) box(c,.024,.33,.79,s*6.64,j,z-2.25+k*1.5);
        if (rng()<.58) box(c,.57,.45,.024,s*(7.13+k),j,z+3.36);
      }
      const top=3.88+rng()*1.7,u=s*4.83,drop=top*.58;
      bar(palm,.12,[s*5,.1,z],[u,drop,z]);
      bar(palm,.09,[u,drop,z],[u-s*.49,top,z]);
      box(accent,.055,.064,1.62,s*4.29,.18,z);
      for(let k=0;k<11;k++) {
        const a=k*2.4+z,d=1.09+rng()*1.33,t=.4+rng()*.9;
        let last=[u-s*.49,top,z];
        const pts=[];
        for(let l=1;l<8;l++) {
          const f=l/7, center=[u-s*.49+Math.cos(a)*f*d,top+t*3*f*(1-f)-f*.67,z+Math.sin(a)*f*d];
          const w=.207*Math.sin(Math.PI*f);
          for(const j of [-1,1]) pts.push(...last,...center,center[0]+Math.sin(a)*w*j,center[1]-.14,center[2]-Math.cos(a)*w*j);
          last=center;
        }
        part(triangles(pts),palm,0,0,0);
      }
    }
  }
  return finish();
}
module.exports={bike,boulevard};
