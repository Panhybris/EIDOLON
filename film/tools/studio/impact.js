'use strict';
// A cache of world-space poses so renderers, motion samples and scrubbing agree.
const T=require('three'),{mat,Kit,matrix,aim}=require('./kit'),{random}=require('./space');
const V=T.Vector3,up=new V(0,1,0),hidden=matrix(0,-3,0);
const ramp=x=>Math.min(1,Math.max(0,x));
const pigment=mat('8d0811',.16,.061,.74,.08),dark=mat('49080d',.25,0,.37);
const flesh=mat('ae4842',.29,0,.64),bone=mat('dfb998',.4,0,.21);
const fat=mat('c88b58',.39,0,.45),muscle=mat('8c2228',.36,0,.37);
const drop=new T.SphereGeometry(.009,7,5),hot=mat('ffbb61',.31,.3,0,9);
const center=m=>new V().setFromMatrixPosition(m);
function eventKit(out,time,k,sample){
  out.push(...k.finish((_,t)=>t+1e-6<time?hidden:sample(t,t-time)));
}
function trail(parts,frames,scene,beat,at){
  // The cut releases loops of tissue. Integrate their inertia at 120 Hz
  // or faster, project the length constraints, then resolve coat and floor.
  const n=39,nodes=[],prev=[],path=[],sub=Math.ceil(120/scene.fps),dt=1/(scene.fps*sub);
  const position=(i,b,s)=>new V((i/n-.5)*.177,.15,.187+.012*Math.sin(6*Math.PI*i/n)+s*.041).applyMatrix4(b);
  const start=at(beat.time);
  for(let i=0;i<=n;i++){
    const p=position(i,frames[start].data.body,0);
    nodes.push(p);prev.push(p.clone());
  }
  for(let f=start;f<scene.frames;f++){
    const b=frames[f].data.body,inv=b.clone().invert();
    for(let substep=0;substep<sub;substep++){
      const t=(f-start+substep/sub)/scene.fps,open=ramp(t/.42);
      for(let i=0;i<=n;i++){
        const point=nodes[i],last=prev[i],d=point.clone().sub(last).multiplyScalar(.971);
        last.copy(point);
        point.add(d);point.y-=9.81*dt*dt;
        if(t<.145)point.addScaledVector(new V(.64*Math.cos(i*.32),0,1).transformDirection(b),dt*dt*10);
      }
      for(let pass=0;pass<8;pass++){
        for(let i=0;i<=n;i++){
          const p=nodes[i];
          if(!(i%13)){p.copy(position(i,b,.32));continue;}
          const a=p.clone().applyMatrix4(inv);
          if(a.y<.41&&a.y>-.51&&a.z<.198&&Math.abs(a.x)<.199){a.z=.198;p.copy(a.applyMatrix4(b));}
          if(p.y<.025)p.y=.025;
        }
        for(let i=1;i<=n;i++){
          const a=nodes[i-1],p=nodes[i],v=p.clone().sub(a);
          const length=.006+open*(.043+.016*Math.sin(i*.48));
          const d=v.length();if(d<.00001)continue;
          v.multiplyScalar((d-length)/d);
          if((i-1)%13)a.addScaledVector(v,i%13?.5:1);
          if(i%13)p.addScaledVector(v,(i-1)%13 ? -.5 : -1);
        }
      }
    }
    path[f]=nodes.map(p=>p.clone());
  }
  const geo=new T.SphereGeometry(.022,12,8);
  for(let j=0;j<n;j++){
    parts.push({mesh:geo,paint:[flesh,muscle,flesh][Math.floor(j/13)],local:(_,t)=>{
      const p=path[at(t)];if(!p)return hidden;
      const a=p[j],b=p[j+1],w=.28+.72*ramp((t-beat.time)/.31);
      return aim(a,b).setPosition(a.clone().lerp(b,.5)).scale(new V(w,.93*w+a.distanceTo(b)/.044,w));
    }});
  }
}
function release(parts,frames,scene,beat,actor,at){
  const first=at(beat.time),m=frames[first].data.head.clone(),p=center(m);
  const v=new V(beat.side*1.52,1.88,-.65).applyAxisAngle(up,actor.yaw);
  const dt=1/scene.fps,orientation=m.clone().setPosition(0,0,0);
  let speed=-beat.side*5.7;
  for(let f=first;f<scene.frames;f++){
    if(f>first){
      p.addScaledVector(v,dt);v.y-=9.81*dt;
      if(p.y<.173){
        p.y=.173;
        if(v.y<0)v.y*=-.246;
        v.x*=Math.pow(.922,60*dt);v.z*=Math.pow(.922,60*dt);
        speed*=Math.pow(.91,60*dt);
      }
      orientation.multiply(matrix(0,0,0,speed*.73*dt,.51*speed*dt,speed*dt));
    }
    frames[f].data.head=orientation.clone().setPosition(p);
    frames[f].points.face.copy(p);
  }
  for(const [pose,offset,radius] of [['body',.549,.094],['head',-.154,.076]]){
    const k=new Kit();
    k.oval(pigment,0,offset,0,radius,.022,radius*.98);
    const y=offset+(pose==='body'?.016:-.016);
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7;
      k.oval(i%3?muscle:fat,radius*.65*Math.cos(a),y,radius*.67*Math.sin(a),.024,.012,.018);
    }
    k.oval(bone,0,y,-.021,.021,.015,.022);
    k.oval(dark,0,y,.031,.019,.016,.018);
    eventKit(parts,beat.time,k,t=>frames[at(t)].data[pose]);
  }
}
module.exports=function impact(scene,actors,beats,frames,hand,at){
  const out=[],rand=random(9325),events=[];
  for(const [idx,b] of beats.entries()){
    const c=scene.contacts[idx],a=actors.find(x=>x.name===b.actor),track=frames[a.index];
    const pos=new V(...c.position),spark=b.kind==='parry',cut=b.kind==='open';
    if(c.gapMetres>.02)continue;
    events.push({time:b.time,spark,side:b.side,yaw:a.yaw,pos});
    if(spark)continue;
    if(cut)trail(out,track,scene,b,at);
    if(b.kind==='sever')release(out,track,scene,b,a,at);
    const y=b.kind==='sever'?.49:cut||b.kind==='thrust'?.157:.258;
    const k=new Kit(),width=b.kind==='thrust'?.045:cut?.166:.103;
    for(let j=0;j<21;j++){
      const x=width*(j/10-1),h=.012+rand()*.028;
      const z=.167-.92*x*x;
      k.oval(j%2?dark:pigment,x,y-.06*x,z,.023,h,.018);
      if(cut)k.oval(j%3?muscle:fat,x,y-.026-.06*x,z+.009,.016,h*.59,.014);
      if(j%2){
        const len=.027+rand()*.135;
        k.bar(pigment,[x,y,z],[x+.013,y-len,z-.004],.006,.0018,6);
      }
    }
    eventKit(out,b.time,k,(t,u)=>track[at(t)].data.body.clone().multiply(matrix(0,0,0,0,0,.059*b.side)).scale(new V(.08+.92*ramp(u/.143),1,1)));
    const pool=new Kit();
    for(let j=0;j<34;j++){
      const x=rand()-.5,z=rand()-.5,w=j<12?.045+rand()*.087:.005+rand()*.022;
      pool.oval(j%4?dark:pigment,x*.82,.001,z*.64,w,.0018,w*.67);
    }
    eventKit(out,b.time+.42,pool,(t,u)=>matrix(pos.x,.004,pos.z).scale(new V(.12+.88*ramp(u/.83),1,.12+.88*ramp(u/.83))));
  }
  const first=events.find(c=>!c.spark);
  if(first){
    const edge=new Kit();
    for(let j=0;j<42;j++){
      const y=.53+rand()*.423,x=(rand()-.5)*.023,z=.009*(j%2?1:-1);
      edge.oval(j%2?pigment:dark,x,y,z,.002+rand()*.007,.017+rand()*.049,.002);
    }
    eventKit(out,first.time,edge,t=>hand[at(t)].weapon);
  }
  // Short-lived sprays recycle their mesh instances between distinct contacts.
  for(const spark of [true,false]){
    const shots=events.filter(e=>e.spark===spark);
    if(!shots.length)continue;
    for(let j=0;j<(spark?22:64);j++){
      const values=shots.map(e=>{
        const delay=rand()**3*(spark?.037:.185);
        const vx=(rand()-.5)*3.76-(spark?0:e.side*.79);
        const vy=rand()*(spark?3.5:2.81)-.9,vz=.09+rand()*(spark?.67:1.55);
        return {...e,v:new V(vx,vy,vz).applyAxisAngle(up,e.yaw),start:e.time+delay,r:.23+rand()**2*.99};
      });
      out.push({mesh:drop,paint:spark?hot:j%4?pigment:dark,local:(_,t)=>{
        const e=values.findLast(x=>x.start<=t);
        if(!e)return hidden;
        const u=t-e.start;
        if(u>(spark?.159:.72))return hidden;
        const p=e.pos.clone().addScaledVector(e.v,u);p.y-=4.905*u*u;
        if(p.y<.008)return hidden;
        const v=e.v.clone();v.y-=u*9.81;
        const w=e.r*(spark?.21:.96);
        return aim(p,p.clone().add(v)).scale(new V(w,spark?1.64:1.81*w,w));
      }});
    }
  }
  return out;
};
