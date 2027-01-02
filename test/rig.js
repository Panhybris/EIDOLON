'use strict';
// The skeleton that is written in EIDOLON (film/tools/studio/rig.eid), held against a second calculation
// with three.js, and its hands and feet pulled to thousands of goals.
const assert=require('node:assert'),path=require('node:path'),fs=require('node:fs'),root=path.join(__dirname,'..'),E=require('../src/node');
(async()=>{
  const T=await import('file://'+path.join(root,'film/tools/studio/node_modules/three/build/three.module.js').replaceAll('\\','/')),{Rig,kernel}=require('../film/tools/studio/rig');
  const k=kernel(),rig=Rig.make(k);let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;},some=(a,b)=>a+(b-a)*rnd(),rad=Math.PI/180;
  const turnOf=d=>new T.Quaternion().setFromEuler(new T.Euler(d[0]*rad,d[1]*rad,d[2]*rad,'YXZ')),free=()=>new T.Quaternion(some(-1,1),some(-1,1),some(-1,1),some(-1,1)).normalize();
  // 1. Random trees of bones, in any order, against the scene of three.js.
  let worst=0,angle=0,n=0;
  for(let round=0;round<400;round++){
    const many=50,names=[...Array(many).keys()],bones=names.map(i=>({name:'b'+i,up:i?Math.floor(rnd()*i):-1,t:[some(-1,1),some(-1,1),some(-1,1)],q:free().toArray(),s:round%3?1:some(.5,1.5),turn:[some(-85,85),some(-170,170),some(-170,170)]}));
    const mix=[...names].sort(()=>rnd()-.5),back=[];mix.forEach((o,i)=>back[o]=i);const list=mix.map(o=>({...bones[o],up:bones[o].up<0?-1:back[bones[o].up]})),whole={t:[some(-3,3),some(-3,3),some(-3,3)],q:free().toArray(),s:some(.4,2)};
    rig.take(list,whole);const top=new T.Object3D();top.position.set(...whole.t);top.quaternion.set(...whole.q);top.scale.setScalar(whole.s);const nodes=list.map(b=>{const o=new T.Object3D();o.position.set(...b.t);o.quaternion.set(...b.q).multiply(turnOf(b.turn));o.scale.setScalar(b.s);return o;});list.forEach((b,i)=>(b.up<0?top:nodes[b.up]).add(nodes[i]));top.updateMatrixWorld(true);
    nodes.forEach((o,i)=>{const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();o.matrixWorld.decompose(p,q,s);worst=Math.max(worst,p.distanceTo(new T.Vector3(...rig.place(i))));angle=Math.max(angle,q.angleTo(new T.Quaternion(...rig.facing(i)))/rad);n++;});
    // A bone that is told how to face does so, and its degrees say the same.
    const i=Math.floor(rnd()*many),to=free();rig.face(i,to.toArray());assert(new T.Quaternion(...rig.facing(i)).angleTo(to)<1e-6,'a bone does not face where it should');
  }
  assert(worst<1e-9&&angle<1e-5,`places ${worst}, turns ${angle}`);assert.throws(()=>rig.take([{name:'a',up:1,t:[0,0,0],q:[0,0,0,1],s:1,turn:[0,0,0]},{name:'b',up:0,t:[0,0,0],q:[0,0,0,1],s:1,turn:[0,0,0]}],{t:[0,0,0],q:[0,0,0,1],s:1}),/ring/);
  // 2. A figure with arms and legs. Its hands come to every goal within their length, knees and elbows bend as in people.
  const b=(name,up,t,turn=[0,0,0])=>({name,up,t,q:[0,0,0,1],s:1,turn}),body=()=>[b('Hips',-1,[0,1,0]),b('Chest',0,[0,.35,0]),b('UpperArm_L',1,[.18,.1,0]),b('Forearm_L',2,[0,-.28,0]),b('ForearmTwist_L',3,[0,-.12,0]),b('Hand_L',4,[0,-.13,0]),b('UpperArm_R',1,[-.18,.1,0]),b('Forearm_R',6,[0,-.28,0]),b('ForearmTwist_R',7,[0,-.12,0]),b('Hand_R',8,[0,-.13,0]),
    b('Thigh_L',0,[.1,-.05,0]),b('Shin_L',10,[0,-.44,0]),b('Foot_L',11,[0,-.43,0]),b('Thigh_R',0,[-.1,-.05,0]),b('Shin_R',13,[0,-.44,0]),b('Foot_R',14,[0,-.43,0])];
  let miss=0,slip=0,twist=0,tries=0,wrong=0;
  for(let round=0;round<3000;round++){
    const h=free();h.set(0,h.y,0,h.w).normalize();rig.take(body(),{t:[some(-2,2),0,some(-2,2)],q:h.toArray(),s:some(.8,1.2)});const limbs=['Hand_L','Hand_R','Foot_L','Foot_R'].map(m=>rig.limb(rig.at.get(m)));for(const l of limbs)assert(l&&/Upper|Thigh/.test(rig.names[l.a]),'the limb');
    for(let hop=0;hop<3;hop++){const l=limbs[Math.floor(rnd()*4)],s=rig.place(l.a),k=rig.list('root')[7],far=(l.leg?.87:.53)*k,d=new T.Vector3(some(-1,1),some(-1,.6),some(-.3,1)).normalize().multiplyScalar(far*some(.35,.99)).applyQuaternion(h),goal=[s[0]+d.x,s[1]+d.y,s[2]+d.z],was=new T.Quaternion(...rig.facing(l.e)),la=new T.Vector3(...rig.place(l.b)).distanceTo(new T.Vector3(...s));
      const off=rig.reach(l,goal);tries++;miss=Math.max(miss,off);const e=new T.Vector3(...rig.place(l.e));slip=Math.max(slip,Math.abs(e.distanceTo(new T.Vector3(...goal))-off));assert(Math.abs(new T.Vector3(...rig.place(l.b)).distanceTo(new T.Vector3(...rig.place(l.a)))-la)<1e-9,'a bone changed its length');
      if(l.foot)twist=Math.max(twist,was.angleTo(new T.Quaternion(...rig.facing(l.e)))/rad);
      // From standing straight, the first pull bends the joint the natural way.
      if(!hop){const A=new T.Vector3(...rig.place(l.a)),B=new T.Vector3(...rig.place(l.b)),N=new T.Vector3(...rig.nature(l)),c=B.clone().sub(A).cross(e.clone().sub(B));if(c.length()>1e-4&&off<1e-6){const local=new T.Quaternion(...rig.facing(l.a)).multiply(h.clone().invert());if(c.normalize().dot(N.applyQuaternion(local))<.5)wrong++;}}
      const before=rig.place(l.e);rig.swivel(l,some(-1,1));assert(new T.Vector3(...before).distanceTo(new T.Vector3(...rig.place(l.e)))<1e-9,'the hand moved with the elbow');}
  }
  assert(miss<1e-6,`a hand missed its goal by ${miss}`);assert(slip<1e-9);assert(twist<1e-4,`a foot turned by ${twist}`);assert.equal(wrong,0,wrong+' joints bent the wrong way');
  // A goal that is too far: the limb goes towards it and stays a little bent.
  rig.take(body(),{t:[0,0,0],q:[0,0,0,1],s:1});let l=rig.limb(5);rig.reach(l,[5,1.45,0]);let p=rig.place(5);assert(p[0]>.68&&Math.abs(p[1]-1.45)<.01&&Math.hypot(p[0]-.18,p[1]-1.45,p[2])<.53,p.join());
  // 3. The mirror: left becomes right, also in a figure that is turned. Twice gives the first pose again.
  for(let round=0;round<300;round++){const h=free();rig.take(body(),{t:[1,0,2],q:h.toArray(),s:1.1});for(const i of [2,3,5,10,11,12])rig.set(i,[some(-60,60),some(-60,60),some(-60,60)]);rig.pose();const flip=i=>{const v=new T.Vector3(...rig.place(i)).sub(new T.Vector3(1,0,2)).applyQuaternion(h.clone().invert());return v;},left=[3,5,11,12].map(flip);rig.mirror([2,3,4,5,10,11,12]);[7,9,14,15].map(flip).forEach((v,i)=>{const m=left[i].clone();m.x=-m.x;assert(v.distanceTo(m)<1e-9,'the mirror is crooked');});}
  // Joints with limits: a neck turns so far and no further, a knee bends one way only and keeps its plane.
  {let past=0,side=0,least=9,most=0;for(let round=0;round<2000;round++){const h=free();rig.take([...body(),b('Neck',1,[0,.15,0]),b('Head',16,[0,.1,0])],{t:[0,0,0],q:h.toArray(),s:1});const i=16;rig.face(i,free().toArray());const wish=new T.Quaternion(...turnOf(rig.degrees(i)).toArray());rig.keep(i);const got=turnOf(rig.degrees(i)),a=2*Math.acos(Math.min(1,Math.abs(got.w)))/rad,w=2*Math.acos(Math.min(1,Math.abs(wish.w)))/rad;past=Math.max(past,a-55);assert(w<=55?got.angleTo(wish)<1e-6:Math.abs(a-55)<1e-4,'the neck goes '+a);
      rig.face(10,free().toArray());const k=11;rig.face(k,free().toArray());rig.keep(k);const A=new T.Vector3(...rig.place(10)),B=new T.Vector3(...rig.place(11)),C=new T.Vector3(...rig.place(12)),u=B.clone().sub(A).normalize(),v=C.clone().sub(B).normalize(),axis=new T.Vector3(1,0,0).applyQuaternion(new T.Quaternion(...rig.facing(10))),bend=Math.atan2(u.clone().cross(v).dot(axis),u.dot(v))/rad;side=Math.max(side,Math.abs(v.dot(axis)));least=Math.min(least,bend);most=Math.max(most,bend);}
    assert(past<1e-4&&side<1e-9&&least>=-3.0001&&most<=150.0001,[past,side,least,most].join());const only=new Map([['Neck',20]]);rig.take([...body(),b('Neck',1,[0,.15,0],[60,0,0])],{t:[0,0,0],q:[0,0,0,1],s:1});assert.equal(rig.keep(16,only),true);assert(Math.abs(rig.degrees(16)[0]-20)<1e-9);assert.equal(rig.keep(11,only),false);}
  // 4. The way from one key to the next is the short one: small pulls make small changes of the degrees.
  rig.take(body(),{t:[0,0,0],q:[0,0,0,1],s:1});l=rig.limb(5);let last=null,jump=0,real=0,facing=null;for(let t=0;t<=400;t++){const a=t/400*Math.PI*4;rig.reach(l,[.3+.18*Math.cos(a),1.35+.22*Math.sin(a),.25]);const now=[2,3].flatMap(i=>rig.degrees(i)),q=[2,3].map(i=>new T.Quaternion(...rig.facing(i)));if(last&&t>2){jump=Math.max(jump,...now.map((v,i)=>Math.abs(v-last[i])));real=Math.max(real,...q.map((v,i)=>v.angleTo(facing[i])/rad));}last=now;facing=q;}
  // A bone that points straight up changes its three numbers faster than it moves. It never goes the long way round.
  assert(real<4&&jump<60,`bones move by ${real}, degrees by ${jump}`);
  console.log(`Skeleton in EIDOLON: ${n} bones agree with three.js to ${worst.toExponential(1)} m, ${tries} pulls reach their goal to ${miss.toExponential(1)} m, feet keep their turn, knees bend one way only, the largest step of a bone between two pictures ${real.toFixed(1)} degrees`);
})().catch(e=>{console.error(e);process.exit(1);});
