'use strict';
// Water thrown into the air. Crests that fold over shed drops into the wind,
// and a hull that slaps the water throws a fan. Each drop then flies, slows,
// trembles and breaks by the equations in drops.js until it lands.
const T=require('three');
const {random}=require('./space'),D=require('./drops');
const SUB=8;
// How far the surface has folded over at one spot: 1 calm, below 0 broken.
function fold(water,u,v,t){
  let xx=0,zz=0,xz=0,y=0,rise=0,go=0,side=0;
  for(const w of water.waves){
    const a=u*w.kx+v*w.kz+w.phase-w.omega*t,s=w.a*Math.sin(a),c=w.a*Math.cos(a),k=Math.hypot(w.kx,w.kz),q=water.chop*s/k;
    xx-=q*w.kx*w.kx;zz-=q*w.kz*w.kz;xz-=q*w.kx*w.kz;y+=s;rise-=w.omega*c;
    go+=water.chop*s*w.omega*w.kx/k;side+=water.chop*s*w.omega*w.kz/k;
  }
  return {j:(1+xx)*(1+zz)-xz*xz,y,speed:[go,rise,side]};
}
function throwSpray({water,amount,wind,scene,look,hulls,centre,level,seed=9}){
  const rand=random(seed),frames=scene.frames,dt=1/(scene.fps*SUB),live=[],free=[],slots=[];
  const gauss=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
  // Most drops are small. Mean near 1 mm, as in spume and splash counts.
  const size=()=>Math.min(.0045,.0009*Math.exp(.55*gauss()));
  const add=(at,speed,d)=>{
    if(live.length>=30000)return;
    const id=free.length?free.pop():slots.push([])-1;live.push({q:D.drop(at,speed,d),id});
  };
  const wet=[];let n0=0;
  for(let f=-Math.round(scene.fps*.7);f<frames;f++)for(let s=0;s<SUB;s++){
    const t=f/scene.fps+s*dt,eye=look(Math.max(0,t));
    // Crests, tried at random spots in front of the lens.
    const tries=Math.round(900*amount);
    for(let i=0;i<tries;i++){
      const far=.4+5*Math.sqrt(rand()),turn=eye.turn+(rand()-.5)*1.5,x=eye.x+far*Math.sin(turn),z=eye.z-far*Math.cos(turn);
      const g=fold(water,x-centre[0],z-centre[2],t);
      // Three parts in a hundred of this sea are folded below 0.42.
      if(g.j>.42||g.speed[1]<-.5)continue;
      const w=water.waves,drift=[0,0];for(const k of w){const c=water.chop*k.a*Math.cos((x-centre[0])*k.kx+(z-centre[2])*k.kz+k.phase-k.omega*t)/Math.hypot(k.kx,k.kz);drift[0]+=c*k.kx;drift[1]+=c*k.kz;}
      const many=Math.floor(1+26*rand()*Math.min(1,3*(.42-g.j)));
      for(let k=0;k<many;k++)add([x+drift[0]+.05*gauss(),centre[1]+g.y+.004,z+drift[1]+.05*gauss()],
        [g.speed[0]*1.2+.25*gauss()+.25*wind[0]*rand(),Math.max(0,g.speed[1])+.3+.9*Math.abs(gauss()),g.speed[2]*1.2+.25*gauss()+.25*wind[2]*rand()],size());
    }
    // A hull falls onto rising water: speed squared sets the amount thrown.
    if(s===0)for(const h of hulls){
      const m=h.at(Math.max(0,t));if(!m)continue;
      const e=m.elements,ends=[[-.09,0],[.09,0],[0,.045],[0,-.045]].map(([a,b])=>[e[0]*a+e[8]*b+e[12],e[1]*a+e[9]*b+e[13],e[2]*a+e[10]*b+e[14]]);
      ends.forEach((p,i)=>{
        const y=level(p[0],p[2],t),gap=y-p[1],old=h.gap?.[i]??gap,hit=(gap-old)*scene.fps;(h.next??=[])[i]=gap;
        if(hit<.12)return;
        const out=new T.Vector3(p[0]-e[12],0,p[2]-e[14]).normalize();
        for(let k=0,n=Math.min(200,Math.round(3000*amount*hit*hit));k<n;k++){
          const a=(rand()-.5)*2.2,c=Math.cos(a),q=Math.sin(a),v=(.5+.9*rand())*(.5+1.1*hit);
          add([p[0]+.02*gauss(),y+.004,p[2]+.02*gauss()],[v*(out.x*c-out.z*q),v*(.7+.9*rand()),v*(out.z*c+out.x*q)],size());
        }
      });
      h.gap=h.next.slice();
    }
    for(let i=live.length-1;i>=0;i--){
      const {q,id}=live[i];D.fly(q,dt,{wind});
      if(q.y>1){for(const c of D.burst(q,rand).slice(0,12))add(c.at,c.speed,c.d);live[i]=live.at(-1);live.pop();free.push(id);slots[id].push(null);continue;}
      if(s===SUB-1&&f+1>=0&&f+1<frames)(slots[id][f+1]=[...q.at,q.d]);
      if(q.at[1]<centre[1]-3||s===SUB-1&&q.at[1]<level(q.at[0],q.at[2],t)-.01){live[i]=live.at(-1);live.pop();free.push(id);}
    }
  }
  return slots.map(s=>s.filter(v=>v).length?Array.from({length:frames},(_,f)=>Array.isArray(s[f])?s[f]:null):null).filter(Boolean);
}
function join(scene){
  const {water,amount,wind}=scene.spray,{sample,pose}=require('./packet'),{floatPose}=require('./surfaces');
  const seen=new Set(),hulls=[];
  for(const {owner:o} of scene.objects)if(o.buoy){
    const id=JSON.stringify([o.keys,o.buoy.length]);if(seen.has(id))continue;seen.add(id);
    const ride=floatPose(o.buoy,scene.fps),still=o.matrix;
    hulls.push({at:t=>ride(o.keys.length?pose(...sample(o.keys,t,scene.curve)):still,t).clone()});
  }
  const look=t=>{const c=sample(scene.cameras,t,scene.curve);return {x:c[0],z:c[2],turn:Math.atan2(c[3]-c[0],c[2]-c[5])};};
  const drops=throwSpray({water,amount,wind,scene,look,hulls,centre:water.centre,level:water.height});
  const mesh=new T.IcosahedronGeometry(.5,1),m=new T.Matrix4();mesh.computeVertexNormals();
  const n=mesh.attributes.normal,p=mesh.attributes.position,v=new T.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();n.setXYZ(i,...v);}
  // A drop absorbs nothing and spreads nearly all light that meets it. Lamps
  // cannot be aimed through clear glass here, so a white glossy ball carries
  // that light instead. It misses the strong forward glow of real drops.
  const way=new T.Vector3(),size=new T.Vector3(),up=new T.Vector3(0,1,0),turn=new T.Quaternion();
  const paint=[.86,.90,.92,.18,0,.6,0];
  for(const d of drops){
    let last=null;const rows=d.map(r=>r);
    // A drop that is not there yet waits, too small to see, where it will be.
    for(let f=rows.length-1;f>=0;f--){if(rows[f])last=rows[f];else if(last&&rows[f+1]?.[3]>1e-6)rows[f]=[...last.slice(0,3),1e-7];}
    for(let f=1;f<rows.length;f++)if(!rows[f])rows[f]=rows[f-1]?[...rows[f-1].slice(0,3),1e-7]:null;
    const first=rows.find(Boolean);for(let f=0;f<rows.length&&!rows[f];f++)rows[f]=[...first.slice(0,3),1e-7];
    scene.objects.push({owner:{matrix:new T.Matrix4(),keys:[]},child:false,paint,mesh,
      local:(_,t)=>{
        const f=Math.min(rows.length-1,Math.round(t*scene.fps)),r=rows[f],a=rows[Math.max(0,f-1)],b=rows[Math.min(rows.length-1,f+1)];
        // The shutter takes 16 looks in half a frame. A fast drop would leave
        // a dotted line. Draw it as long as its path between two looks, and
        // thinner, so it covers the same area as the round drop.
        way.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).multiplyScalar(a===r||b===r?1:.5);
        const path=way.length(),long=Math.max(r[3],r[3]>1e-6?1.1*path/32:0),thin=r[3]*Math.sqrt(r[3]/long);
        turn.setFromUnitVectors(up,path>1e-9?way.divideScalar(path):up);
        return m.compose(v.set(r[0],r[1],r[2]),turn,size.set(thin,long,thin));
      }});
  }
  return drops.length;
}
module.exports={throwSpray,fold,join};
