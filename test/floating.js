'use strict';
// Floating bodies against exact answers.
const assert=require('node:assert/strict');
const R=require('../film/tools/studio/node_modules/@dimforge/rapier3d-compat');
const T=require('../film/tools/studio/node_modules/three');
const forces=require('../film/tools/studio/forces'),{floater,EVERY,RHO}=require('../film/tools/studio/floating');
const calm={height:()=>0};let checks=0;
const near=(got,want,slack,name)=>{checks++;if(process.argv.includes('-v'))console.log(name,got,want);assert.ok(Math.abs(got-want)<slack,`${name}: ${got} against ${want}`);};
function run({box,ball,density,at=[0,0,0],tilt=0,seconds,drag,water=calm,each}){
  const w=forces.world(R,60),q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),tilt);
  const rb=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...at).setRotation(q).setCanSleep(false));
  w.createCollider((ball?R.ColliderDesc.ball(ball):R.ColliderDesc.cuboid(...box.map(v=>v/2))).setDensity(density),rb);w.step();
  const mesh=ball?new T.SphereGeometry(ball,40,24):new T.BoxGeometry(...box),wet=floater(rb,mesh,water,{drag});
  let info,t=0,sum=0,vol=0,n=0;const dt=w.timestep;
  for(let i=0;t<seconds;i++,t+=dt){if(i%EVERY===0)info=wet(t,EVERY*dt);w.step();each?.(t,rb,info);if(t>seconds/3){sum+=rb.translation().y;vol+=info.volume;n++;}}
  const p=rb.translation(),v=rb.linvel(),r=new T.Quaternion().copy(rb.rotation());
  const out={mean:sum/n,moved:vol/n,y:p.y,x:p.x,vy:v.y,volume:info.volume,up:new T.Vector3(0,1,0).applyQuaternion(r),r};w.free();return out;
}
(async()=>{
  await R.init();
  // Archimedes, averaged over many bobs: the share under water equals the ratio of densities.
  for(const part of [.1,.3,.6,.9]){
    const a=run({box:[1,.2,1],density:part*RHO,at:[0,.1-.2*part+.004,0],seconds:12});
    near(a.mean,.1-.2*part,.0015,`Raft of density ${part}`);near(a.moved,.2*part,.0015,'Water moved aside');
  }
  near(run({ball:.3,density:RHO/2,at:[0,.01,0],seconds:12}).mean,0,.003,'Ball of half density');
  // Denser than water: it sinks and reaches a steady speed.
  {const d=2400,r=.1,a=run({ball:r,density:d,at:[0,-1,0],seconds:4,drag:1});
    // Drag on the front half of a ball with force along the normal, v^2 cos^2: half of rho pi r^2 v^2 / 2.
    const v=Math.sqrt((d-RHO)*9.81*4/3*Math.PI*r**3/(.5*RHO*Math.PI*r*r*.5));near(a.vy,-v,.03*v,'Sinking speed');}
  // A deep light ball starts up as if it carried half its volume in water.
  {let v=0;run({ball:.2,density:100,at:[0,-5,0],seconds:.05,drag:0,each:(t,b)=>{v=b.linvel().y/(t+1/1920);}});
    const g=9.81*(RHO-100)/(100+.5*RHO);near(v,g,.02*g,'Start of a deep light ball');}
  // Heave of a raft: w^2 = rho g A / (m + half the water moved aside).
  {const part=.5,ys=[],c=.1-.2*part;run({box:[1,.2,1],density:part*RHO,at:[0,c+.01,0],seconds:6,drag:0,each:(t,b)=>ys.push([t,b.translation().y-c])});
    const x=[];for(let i=1;i<ys.length;i++)if(ys[i-1][1]>0!==ys[i][1]>0)x.push(ys[i][0]);
    const want=2*Math.PI*Math.sqrt(.2*part*1.5/9.81);near((x[8]-x[0])/4,want,.02*want,'Heave period');}
  // A long square beam of half density cannot float flat. It turns to 45 degrees.
  {let sum=0,n=0;const up=new T.Vector3(),q=new T.Quaternion();
    run({box:[.2,.2,2],density:RHO/2,tilt:.05,seconds:40,each:(t,b)=>{if(t>10){sum+=Math.acos(Math.min(1,Math.abs(up.set(0,1,0).applyQuaternion(q.copy(b.rotation())).y)));n++;}}});
    near(sum/n*180/Math.PI,45,2,'Tilt of a square beam');}
  // A wide plank pushed over rights itself.
  near(run({box:[1,.1,2],density:RHO/2,tilt:.4,seconds:15}).up.y,1,.0005,'Plank rights itself');
  // Long low waves carry a small raft up and down with the water.
  {const water={height:(x,z,t)=>.2*Math.sin(2*Math.PI*x/40-1.2*t)};let worst=0;
    run({box:[.4,.1,.4],density:RHO/2,seconds:10,water,each:(t,b)=>{if(t>4)worst=Math.max(worst,Math.abs(b.translation().y-water.height(b.translation().x,0,t)));}});
    near(worst,0,.02,'Raft on a swell');}
  console.log(checks+' floating answers match.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
