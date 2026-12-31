'use strict';
const T=require('three'),{aim,matrix}=require('./kit'),dress=require('./wardrobe');
const V=T.Vector3,M=T.Matrix4,Y=new V(0,1,0),Z=new V(0,0,1);
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*x*(10+x*(6*x-15));};
const pulse=(u,r,f)=>smooth(1+(u<0?u/r:-u/f));
const arc=(a,b,t)=>a+(b-a)*t;
const bone=(a,b)=>aim(a,b,Z).scale(new V(1,a.distanceTo(b),1));
function joint(a,b,l1,l2,pole){
  const v=b.clone().sub(a),d=Math.max(.035,Math.min(l1+l2-.001,v.length()));
  v.normalize();
  const bend=pole.addScaledVector(v,-pole.dot(v)).normalize(),len=(l1*l1-l2*l2+d*d)/(2*d);
  b.copy(a).addScaledVector(v,d);
  return a.clone().addScaledVector(v,len).addScaledVector(bend,Math.sqrt(Math.max(.0001,l1*l1-len*len)));
}
function sword(p,q,twist){
  const u=q.clone().sub(p).normalize();
  return aim(p,p.clone().add(u),Math.abs(u.y)>.94?Z:Y).multiply(new M().makeRotationY(twist));
}
function action(events,t){
  const s={distance:0,back:0,attack:0,block:0,parry:0,push:0,slash:0,tilt:0,fall:0,hit:0,side:1,wind:0,lunge:0,high:0,guardSide:0,low:0,follow:0,flinch:0};
  for(const beat of events){
    const u=t-beat.time,guard=beat.kind==='parry',jab=beat.kind==='thrust';
    if(beat.kind==='finish'||beat.kind==='sever'){s.fall=smooth((u-.062)/.875);s.drop=smooth((u-.077)/.57);}
    if(u<-.96||u>1.17)continue;
    s.distance=Math.max(s.distance,pulse(u,.88,1.12));
    s.hit+=pulse(u-.074,.074,.268);
    s.lunge+=pulse(u,.34,.47);
    if(guard){
      s.guardSide+=beat.side*pulse(u,.62,.56);
      s.attack+=pulse(u,.294,.437);
      s.wind+=pulse(u+.313,.412,.303);
      s.parry+=pulse(u,.283,.388);
    }else{
      s.back+=pulse(u-.18,.202,.537);
      s.block+=pulse(u,.44,.49);
      if(beat.kind==='sever')s.high=pulse(u,.42,.49);
      if(beat.kind==='open'||jab)s.low=pulse(u,.42,.49);
      s.flinch+=beat.side*pulse(u-.157,.176,.52);
      if(jab)s.push+=pulse(u,.331,.535);
      else{
        if(u>=-.54&&u<=.66)s.side=beat.side;
        s.follow+=beat.side*(pulse(u+.174,.21,.174)-pulse(u-.17,.17,.24));
        s.slash+=pulse(u,.333,.455);
        s.tilt+=pulse(u+.255,.285,.255)-pulse(u-.226,.226,.438);
      }
    }
  }
  return s;
}
function poseFencer(actor,t,state,focus){
  const s=state,p=actor.index,n=p?1:-1;
  const gait=t*(p?5.77:6.26);
  const approach=smooth((t-(p?9.31:.041))/.834);
  const x=.204*Math.sin(1.64*t+p*1.14)+n*.103*s.wind+.103*s.flinch;
  const z=-2.21+.484*approach-.337*(1-s.distance)*(.5+.5*Math.sin(3*t))+.272*s.distance+.152*s.attack-.25*s.back-.059*Math.cos(2.42*t);
  const h=.911+.044*p+.022*Math.sin(gait)-.087*s.lunge-.084*s.back-.18*Math.sin(Math.PI*s.fall);
  const root=matrix(x,0,z,0,0,0);
  const collapse=s.fall;
  // Lower the hips, pivot about the supporting foot and settle onto the side.
  root.multiply(matrix(.012*collapse,.157*collapse,-.159*collapse,-.073*collapse,.41*collapse,-1.568*collapse));
  const transform=matrix(0,0,0,0,actor.yaw,0);
  const rig=transform.clone().multiply(root);
  const posture=.043+.17*s.attack-.243*s.back+.084*s.wind;
  const twist=-.291-.061*Math.sin(4*t)+.64*s.wind-.27*s.attack+.327*s.back-.387*s.flinch+.349*s.guardSide;
  const torso=matrix(0,h,0,posture,twist,.038*Math.sin(gait*.59)-.166*s.back+.21*s.flinch);
  const neck=new V(0,.616,0).applyMatrix4(torso);
  const head=matrix(...neck.toArray(),-.046+.084*s.wind-.161*s.back+.072*s.lunge,-.47*x+.03*Math.sin(gait),.14*s.back+.038*Math.sin(4*t));
  const data={body:torso,head},points={};
  const guardPoint=new V(-.046+.108*s.guardSide,1.397+.064*s.guardSide,-.83);
  const foot=(side,time)=>{
    const phase=time*1.83+(side+1)*.25;
    const i=Math.floor(phase),u=phase-i;
    const at=i=>.155*Math.sin((i-(side+1)*.25)*1.64/1.83+p*1.14);
    return arc(at(i),at(i+1),smooth((u-.52)/.48));
  };
  for(const d of [-1,1]){
    const hip=new V(.101*d,h,0);
    const step=t*1.83+(d+1)*.25;
    const lift=.059*Math.sin(Math.PI*smooth((step-Math.floor(step)-.52)/.48));
    const ankle=new V(d*.185+foot(d,t)-x,.079+lift,-d*(.204+.145*s.distance));
    ankle.lerp(new V(d*.048,d<0?.36:.069,d<0?-.55:.14),collapse);
    const knee=joint(hip,ankle,.46+.021*p,.445+.022*p,new V(d*.35,0,1));
    data['thigh'+d]=bone(hip,knee);data['shin'+d]=bone(knee,ankle);
    data['shoe'+d]=matrix(ankle.x,ankle.y-.079,ankle.z,0,d*.19);
    const shoulder=new V(.206*d,.427,0).applyMatrix4(torso);
    const grip=new V(d*(.284+.032*Math.cos(gait*.73)),h+.291+.077*p+.029*Math.sin(gait),d<0?.434:.342);
    if(d<0){
      grip.lerp(new V(-.321+.249*s.guardSide,h+.726,-.033),s.wind);
      grip.lerp(new V(-.25,1.369+.142*s.guardSide,.401),s.attack);
      grip.lerp(new V(-.46,1.061,.221),s.block);
      grip.lerp(new V(-.441,.874,.168),s.back);
    }else{
      grip.lerp(new V(.226,h+.46,.391),s.wind);
      grip.lerp(new V(.353,h+.151,.312),s.attack);
      grip.lerp(new V(.205,h+.19,.249),s.back);
    }
    grip.lerp(d>0?new V(.116,.87,.455):new V(-.063,.99,-.37),collapse);
    const elbow=joint(shoulder,grip,.31+.017*p,.32+.012*p,new V(.73*d*(1-.89*collapse),-1,-.28));
    data['upper'+d]=bone(shoulder,elbow);
    data['fore'+d]=bone(elbow,grip);
    data['hand'+d]=matrix(...grip.toArray(),0,0,-d*.06);
    points['wrist'+d]=grip.clone().applyMatrix4(rig);
    if(d===-1){
      const target=grip.clone().add(new V(-.078+.426*Math.sin(2.5*t+p),.536+.2*Math.cos(gait*.68),.497+.067*Math.sin(gait)));
      target.lerp(grip.clone().add(new V(-.283+.41*s.guardSide,.447,-.629)),s.wind);
      target.lerp(guardPoint.clone().applyMatrix4(root.clone().invert()),s.attack);
      target.lerp(grip.clone().add(new V(-.691,-.418,.033)),s.block);
      const hand=grip.clone();
      if(s.drop){
        hand.lerp(new V(-.472,.053,.723).applyMatrix4(root.clone().invert()),s.drop);
        target.lerp(new V(-1.292,.034,.152).applyMatrix4(root.clone().invert()),s.drop);
      }
      data.weapon=sword(hand,target,.58+.68*s.wind);
    }
  }
  points.face=neck.clone().applyMatrix4(rig);
  points.chest=new V(0,.255,.181).applyMatrix4(torso).applyMatrix4(rig);
  points.target=new V(0,.255+.287*s.high-.096*s.low,.181-.119*s.high).applyMatrix4(torso).applyMatrix4(rig);
  for(const key in data)data[key].premultiply(rig);
  points.tip=new V(0,1.006,0).applyMatrix4(data.weapon);
  points.crossing=guardPoint.applyMatrix4(transform);
  return {data,points};
}
function camera(t,view,s,focus,turn){
  const right=new V(Math.cos(view),0,-Math.sin(view)),direction=new V(-Math.sin(view),0,-Math.cos(view));
  const shake=.012*s.hit,handed=s.side;
  const eye=right.clone().multiplyScalar(.202*Math.sin(1.57*t)+.022*Math.sin(t*5.2)+.028*s.tilt+shake);
  eye.y=1.572+.025*Math.sin(t*2.7)+.018*Math.cos(t*7.7)-.087*s.push-.061*s.slash+.016*s.hit;
  eye.addScaledVector(direction,.065-.101*Math.cos(1.967*t)+.118*s.push+.094*s.slash);
  const aimAt=eye.clone().addScaledVector(direction,1.64);
  aimAt.y=1.263+.028*Math.sin(t*3)-.118*s.push+.099*s.parry-.093*s.slash-.12*Math.sin(turn*Math.PI)+.188*s.high-.096*s.low;
  aimAt.addScaledVector(right,.056*Math.cos(t*1.73)-.112*s.tilt-.13*Math.sin(1.57*t));
  if(s.fall)aimAt.lerp(focus.chest,.91*s.fall*(1-smooth((t-8.98)/.59)+smooth((t-12)/.65)));
  const forward=aimAt.clone().sub(eye).normalize();
  const elevated=right.clone().cross(forward).normalize();
  const local=(x,y,z)=>eye.clone().addScaledVector(right,x).addScaledVector(elevated,y).addScaledVector(forward,z);
  const grip=local(.281,-.232+.018*Math.sin(3*t),.504);
  const tip=local(.379+.097*Math.sin(2*t),.517,1.274);
  grip.lerp(local(.273+.067*s.guardSide,-.093+.084*s.guardSide,.493),s.parry);
  tip.lerp(focus.crossing,s.parry);
  grip.lerp(local(.245,-.169,.624),s.push);
  tip.lerp(focus.target,s.push);
  grip.addScaledVector(right,.177*s.follow).addScaledVector(elevated,.074*s.tilt);
  tip.addScaledVector(right,.66*s.follow).addScaledVector(elevated,-.22*s.tilt);
  grip.lerp(local(.196+.31*s.follow,-.161+.147*s.high,.569),s.slash);
  tip.lerp(focus.target.clone().addScaledVector(right,.628*s.follow),s.slash);
  const weapon=sword(grip,tip,-.63*s.tilt+.77);
  const hand={weapon,grip:weapon.clone(),arm:bone(local(.342+.207*s.follow,-.451,.109),grip)};
  const bladeTip=new V(0,1.046,0).applyMatrix4(weapon);
  return {hand,tip:bladeTip,eye,target:aimAt,row:[t,...eye.toArray(),...aimAt.toArray(),54+.84*s.hit,Math.max(.79,focus.face.distanceTo(eye)*.92),.0056]};
}
function duel(scene,actors,beats){
  if(actors.length!==2||scene.frames>12000)throw Error('Use two chapel fencers and up to 12000 frames');
  if(scene.cameras.length)throw Error('The first-person duel controls its own camera');
  const sets=actors.map(a=>beats.filter(b=>b.actor===a.name));
  const at=t=>Math.max(0,Math.min(scene.frames-1,Math.round(t*scene.fps)));
  const hand=[],frames=[[],[]],pins=[];
  const switchAt=actors[1].enter;
  for(let i=0;i<scene.frames;i++){
    const t=i/scene.fps,turn=smooth((t-switchAt+.57)/1.14);
    const actions=sets.map(b=>action(b,t));
    for(let n=0;n<2;n++){
      const end=sets[n].find(b=>b.kind==='finish'||b.kind==='sever');
      const bodyTime=end?Math.min(t,end.time+.972):t;
      frames[n].push(poseFencer(actors[n],bodyTime,action(sets[n],bodyTime)));
    }
    const victim=t<switchAt?0:1;
    const view=arc(actors[0].yaw,actors[1].yaw,turn);
    const state=actions[victim];
    const c=camera(t,view,state,frames[victim][i].points,turn);
    scene.cameras.push(c.row);hand.push(c.hand);pins.push(c.tip);
  }
  const parts=dress(null,t=>hand[at(t)]);
  scene.tracks.set('blade.tip',{name:'blade.tip',sample:t=>pins[at(t)]});
  for(const a of actors){
    const f=frames[a.index];
    parts.push(...dress(a,t=>f[at(t)].data));
    for(const key of ['wrist-1','wrist1','face','chest','tip']){
      const name=a.name+'.'+key;scene.tracks.set(name,{name,sample:t=>f[at(t)].points[key]});
    }
  }
  scene.contacts=beats.map(b=>{
    const f=at(b.time),idx=actors.find(a=>a.name===b.actor).index;
    const p=frames[idx][f].points;
    const spot=b.kind==='parry'?p.crossing:p.target;
    const origin=new V().setFromMatrixPosition(hand[f].weapon);
    const delta=spot.clone().sub(origin);
    const dir=pins[f].clone().sub(origin).normalize();
    const length=delta.dot(dir);
    const gap=spot.distanceTo(origin.addScaledVector(dir,Math.max(.115,Math.min(1.046,length))));
    const otherOrigin=new V().setFromMatrixPosition(frames[idx][f].data.weapon);
    const otherGap=b.kind==='parry'?new T.Line3(otherOrigin,p.tip).closestPointToPoint(spot,true,new V()).distanceTo(spot):0;
    return {frame:f,kind:b.kind,attacker:b.kind==='parry'?b.actor:'player',defender:b.kind==='parry'?'player':b.actor,
      position:spot.toArray(),gapMetres:Math.max(gap,otherGap)};
  });
  parts.push(...require('./impact')(scene,actors,beats,frames,hand,at));
  return parts;
}
module.exports=duel;

