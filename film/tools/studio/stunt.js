'use strict';
const T=require('three'),{Kit,mat,aim,matrix}=require('./kit');
const {random}=require('./space');
const armour=require('./armour');
const V=T.Vector3,M=T.Matrix4;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
const pulse=(t,up,down)=>t<0?ease(1+t/up):ease(1-t/down);
const axis=new V(0,1,0);
const names=['jab','cross','body','kick'];
function reach(root,end,a,b,pole) {
  const d=end.clone().sub(root);
  const length=Math.min(a+b-.0001,Math.max(Math.abs(a-b)+.0001,d.length()));
  d.normalize();
  const along=(length*length+a*a-b*b)/(2*length);
  const bend=pole.addScaledVector(d,-pole.dot(d)).normalize();
  end.copy(root).addScaledVector(d,length);
  return root.clone().addScaledVector(d,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
}
function state(actor,frame,scene,beat) {
  const {x,z,dir:D}=actor,t=frame/scene.fps;
  const dt=beat?(frame-beat.frame)/scene.fps:100;
  const attacking=beat?.source===actor;
  const cue=attacking?beat.kind:'',strike=cue==='jab'?-1:1;
  const kick=cue==='kick';
  const power=attacking?pulse(dt,kick?.36:.225,kick?.37:.25):0;
  const wind=attacking?pulse(dt+.21,.16,.17):0;
  const defend=attacking?0:pulse(dt,.24,.25);
  const recoil=attacking?0:pulse(dt-.103,.103,.38);
  const bounce=Math.sin(t*7+D);
  const close=kick?.233*power:.126*power;
  const hipX=x+D*(close-.058*wind-.081*recoil+.03*Math.sin(5.3*t+D));
  const hipZ=z+.031*Math.sin(t*4.2+D);
  let hipY=.893+.026*bounce-.026*wind-.063*recoil-(cue==='body'?.087:0)*power;
  const foot={};
  for (const s of [-1,1]){
    foot[s]=new V(x-D*s*.328,.0965,z+D*s*.182);
    const reachX=hipX-foot[s].x,reachZ=hipZ+D*s*.096-foot[s].z;
    hipY=Math.min(hipY,.0965+Math.sqrt(.887**2-reachX**2-reachZ**2));
  }
  const pitch=.156+(kick?-.33:.107)*power-.35*recoil-.096*wind+.047*Math.sin(t*4.7);
  const twist=-.32+.072*Math.sin(t*6+D)+(strike*.86+.32)*power-.27*wind*strike+.18*defend;
  const hip=new V(hipX,hipY,hipZ);
  const spine=new V(D*Math.sin(pitch),Math.cos(pitch),.049*Math.sin(t*3+D)).normalize();
  const lateral=new V(D*Math.sin(twist),0,D*Math.cos(twist));
  const forward=spine.clone().cross(lateral).normalize();
  const body=new M().makeBasis(forward,spine,forward.clone().cross(spine)).setPosition(hip);
  const skull=hip.clone().addScaledVector(spine,.674).add(new V(.048*D,.003,.022*Math.sin(t*6)));
  const head=matrix(...skull.toArray(),0,(D<0?Math.PI:0)+twist*.18,-.12-.06*wind+.16*recoil);
  const data={body,head},points={head:skull,hip};
  for(const s of [-1,1]){
    const shoulder=new V(0,.454,s*.215).applyMatrix4(body);
    const guard=hip.clone().add(new V(D*(.32-s*.037+.014*bounce-.044*recoil),.542-s*.034+.02*Math.sin(t*7+D),s*D*.171));
    const blocking=defend>0 && s===(beat.kind==='jab'?1:-1);
    if(blocking)guard.lerp(new V(x+D*(.333-.124*recoil),beat.kind==='body'||beat.kind==='kick'?1.208:1.524,z+s*D*.147),defend);
    if(power && s!==strike)guard.lerp(skull.clone().add(new V(D*.161,-.131,D*s*.152)),power);
    if(attacking && s===strike && !kick)guard.x-=D*.102*wind;
    Object.assign(points,{['shoulder'+s]:shoulder,['glove'+s]:guard,['ankle'+s]:foot[s]});
  }
  return {actor,points,data,power,wind,dt,kick,attacking,strike};
}
function prepareContact(a,b,beat) {
  const {points:p,actor:{dir:D},strike:s,power:w,dt,kick}=a;
  const glove=b.points['glove'+(-s)];
  const target=glove.clone().add(new V(-D*(kick?.286:.166),kick?.022:0,0));
  const extension=dt<0 ? ease(1+dt/(kick?.195:.154))**1.25 : pulse(dt,.01,kick?.20:.16);
  if(kick) {
    const ankle=p.ankle1;
    const folded=p.hip.clone().add(new V(.33*D,-.337,.256*D));
    ankle.lerp(folded,pulse(dt,.50,.5)**.77).lerp(target,extension);
  } else {
    p['glove'+s].lerp(target,extension);
    if(beat.kind==='cross')p['glove'+s].z+=D*.107*Math.sin(Math.PI*extension);
  }
}
function finish(a){
  const {data,points:p,actor:{dir:D},power,kick,dt}=a;
  for(const s of [-1,1]){
    const shoulder=p['shoulder'+s],glove=p['glove'+s];
    const elbow=reach(shoulder,glove,.307,.338,new V(-D*.44,-1,D*s*(.37+.39*power)));
    const hip=p.hip.clone().add(new V(0,0,.096*D*s)),ankle=p['ankle'+s];
    const lift=kick&&s===1?pulse(dt,.5,.5):0;
    const knee=reach(hip,ankle,.445,.445,new V(D,.37+2.05*lift,D*s*.34));
    const hint=new V(0,0,-D);
    data['upper'+s]=aim(shoulder,elbow,hint);
    data['fore'+s]=aim(elbow,glove,hint);
    data['thigh'+s]=aim(hip,knee,hint);
    data['shin'+s]=aim(knee,ankle,hint);
    const raised=lift;
    data['foot'+s]=matrix(...ankle.toArray(),0,(D<0?Math.PI:0)-s*(.235-.235*raised),-.2*raised);
    p['elbow'+s]=elbow;p['knee'+s]=knee;p['hip'+s]=hip;
  }
}
// Precompute a ribbon under gravity using fixed-time Verlet steps and length constraints.
// The attachment is sampled along the moving belt between film frames.
function sash(frames,actor,scene){
  const steps=Math.max(1,Math.ceil(180/scene.fps)),step=1/(steps*scene.fps);
  const D=actor.dir,count=10,len=.039,pts=[],old=[];
  const ribbon=new Kit(),paint=mat(actor.trim,.69,.08);
  ribbon.block(paint,0,len*.5,0,.007,len+.003,.061);
  ribbon.block(mat('eee4c6',.7),0,len*.5,.024,.009,len+.002,.005);
  const base=ribbon.finish();
  let last;
  for(let f=0;f<frames.length;f++){
    const {points,data}=frames[f],root=new V(-.105,.075,.142*D).applyMatrix4(data.body);
    if(!f)for(let i=0;i<=count;i++){
      pts.push(root.clone().add(new V(-D*i*.025,-i*.03,0)));old.push(pts[i].clone());
    }
    for(let sub=1;sub<=steps;sub++){
      const time=(f+sub/steps)/scene.fps;
      pts[0].lerpVectors(last??root,root,sub/steps);
      for(let j=1;j<=count;j++){
        const v=pts[j].clone().sub(old[j]).multiplyScalar(.987);
        old[j].copy(pts[j]);
        pts[j].add(v).addScaledVector(new V(-D*(7+3*Math.sin(time*8+j*.22)),-9.81,3.8*Math.sin(time*6)),step*step);
      }
      for(let k=0;k<14;k++) for(let j=1;j<=count;j++){
        const v=pts[j].clone().sub(pts[j-1]);
        v.multiplyScalar(1-len/Math.max(.00001,v.length()));
        if(j>1)pts[j-1].addScaledVector(v,.5);
        pts[j].addScaledVector(v,j===1?-1:-.5);
        pts[j].x=D*Math.min(D*pts[j].x,D*pts[0].x-.012*j);
      }
    }
    last=root;
    for(let i=0;i<count;i++)data['strap'+i]=aim(pts[i],pts[i+1]);
    points.strap=pts[count].clone();
  }
  return Array.from({length:count},(_,i)=>base.map(p=>({...p,local:(_,t)=>frames[Math.round(t*scene.fps)].data['strap'+i]}))).flat();
}
function spray(cue,point,dir,seed){
  // Millimetre geometry keeps the transforms well-conditioned across renderers.
  const rng=random(seed),geo=new T.SphereGeometry(.01,7,5).scale(.39,1,.39);
  const paint=mat('cde5fa',.14,.36,.95,.93);
  return Array.from({length:60},()=>{
    const velocity=new V(dir*(.05+2.7*rng()),rng()*3.7-.85,4*rng()-2);
    const scale=.0024+rng()**4*.011;
    const offset=new V((rng()-.5)*.069,(rng()-.5)*.065,(rng()-.5)*.051);
    return {mesh:geo,paint,local:(_,time)=>{
      const t=time-cue;
      if(t<0)return matrix(...point.toArray()).scale(new V(.01,.01,.01));
      const position=point.clone().add(offset).addScaledVector(velocity,t);
      position.y-=4.905*t*t;
      const r=Math.max(.01,100*scale*(1-ease((t-.18)/.5)));
      if(position.y<0)return matrix(position.x,-.03,position.z).scale(new V(.01,.01,.01));
      return aim(position,position.clone().add(velocity).add(new V(0,-9.81*t,0))).scale(new V(r,r,r));
    }};
  });
}
function assemble(scene,actors,beats) {
  if(!actors.size)return;
  const seq=new Map([...actors.values()].map(a=>[a,[]]));
  const parts=[],contacts=[];
  for(let f=0;f<scene.frames;f++){
    const active=new Map();
    for(const beat of beats){
      if(Math.abs(f-beat.frame)/scene.fps>.5)continue;
      for(const actor of [beat.source,beat.target]){
        const last=active.get(actor);
        if(!last||Math.abs(f-beat.frame)<Math.abs(f-last.frame))active.set(actor,beat);
      }
    }
    const now=new Map();
    for(const [actor,frames] of seq){
      const a=state(actor,f,scene,active.get(actor));frames.push(a);now.set(actor,a);
    }
    for(const [actor,beat] of active)if(beat.source===actor)prepareContact(now.get(actor),now.get(beat.target),beat);
    for(const a of now.values())finish(a);
  }
  for(const [actor,frames] of seq){
    const sample=t=>frames[Math.min(frames.length-1,Math.round(t*scene.fps))];
    parts.push(...armour(actor.name,actor.base,actor.trim,(_,key,t)=>sample(t).data[key]));
    parts.push(...sash(frames,actor,scene));
    for(const joint of Object.keys(frames[0].points)){
      const name=actor.name+'.'+joint;
      if(scene.tracks.has(name)) throw Error('Duplicate joint '+name);
      scene.tracks.set(name,{name,sample:t=>sample(t).points[joint]});
    }
  }
  for(const beat of beats){
    const {source,target,frame,kind}=beat;
    const a=seq.get(source)[frame], b=seq.get(target)[frame];
    const p=a.points[a.kick?'ankle1':'glove'+a.strike], q=b.points['glove'+(-a.strike)];
    const spot=q.clone().add(new V(-source.dir*.083,0,0));
    const gap=p.distanceTo(q)-(a.kick?.286:.166);
    contacts.push({frame,kind,attacker:source.name,defender:target.name,gapMetres:gap,position:spot.toArray()});
    if(Math.abs(gap)<.02)parts.push(...spray(frame/scene.fps,spot,source.dir,Math.round(frame*(scene.sourceFps??scene.fps)/scene.fps)+122));
  }
  scene.contacts=contacts;
  return parts;
}
module.exports={assemble,names};
