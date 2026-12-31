'use strict';
const {Vector3}=require('three');
const {random}=require('./space');

// Analytic motion in the camera basis. Evaluate at absolute time so a trim
// or a change of delivery FPS leaves the path and recoil phase unchanged.
module.exports=function mount(scene) {
  const rig=scene.rig;
  if(!rig||rig.mode==='locked'||rig.amount===0)return null;
  const rng=random(rig.seed);
  const phase=Array.from({length:6},()=>rng()*Math.PI*2);
  const impulses=(scene.contacts??[]).filter(c=>Math.abs(c.gapMetres)<=.02).map(c=>({
    time:c.frame/scene.fps,gain:({kick:1,cross:.77,body:.68,jab:.42,bind:.74,high:.88,low:.81,disarm:1})[c.kind],
    sign:c.position[0]<0?-1:1
  }));
  const up=new Vector3(0,1,0);
  return (row,t)=>{
    const eye=new Vector3().fromArray(row);
    const target=new Vector3().fromArray(row,3);
    const view=target.clone().sub(eye),length=view.length();
    const right=view.clone().normalize().cross(up).normalize();
    const vertical=right.clone().cross(view).normalize();
    const wave=(i,f)=>Math.sin(2*Math.PI*f*t+phase[i]);
    let dx=0,dy=0,yaw=0,pitch=0;
    if(rig.mode==='shoulder'){
      dx=.012*wave(0,.37)+.003*wave(1,1.64);
      dy=.008*wave(2,.54)+.002*wave(3,2.1);
      yaw=.002*wave(4,.71)+.00031*wave(5,4.4);
      pitch=.0016*wave(0,.61)+.0005*wave(3,3.8);
    }
    // Damped impulse response. No kick occurs before a valid contact.
    for(const beat of impulses){
      const dt=t-beat.time;
      if(dt<0)break;
      if(dt>.7)continue;
      const weight=beat.gain*Math.exp(-12*dt);
      dx+=beat.sign*weight*.014*Math.sin(32*dt);
      dy+=weight*.015*Math.sin(43*dt);
      pitch+=weight*.004*Math.sin(30*dt);
      yaw-=beat.sign*weight*.0027*Math.sin(38*dt);
    }
    const a=rig.amount,drift=right.clone().multiplyScalar(a*dx).addScaledVector(vertical,a*dy);
    eye.add(drift).toArray(row,0);
    target.add(drift).addScaledVector(right,length*yaw*a).addScaledVector(vertical,length*pitch*a).toArray(row,3);
  };
};

