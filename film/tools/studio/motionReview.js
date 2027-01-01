'use strict';
const {Vector3}=require('three');
const {pose,sample}=require('./packet');
const {audit,evaluate}=require('./projection');

// Re-project the exported joint centres with Studio's camera, in picture pixels.
// These pins stay available in the review player without marking the movie.
module.exports=function motionReview(take,width,height,fps){
  const count=(take.frames.length-1)*fps/take.hz;
  const cues=[[19,'Walk'],[69,'Stop'],[91,'Pivot'],[129,'Grip'],[145,'Lift'],
    [164,'Return'],[211,'Sit'],[242,'Rise'],[268,'Run'],[295,'Stumble'],[312,'Recover'],[352,'Portrait']];
  const scene={width,height,fps,frames:count,tracks:new Map(),guards:[],focus:[],
    contacts:cues.map(([frame,kind])=>({frame,kind}))};
  const review=audit([],true);
  const names={0:'hip',2:'chest',4:'head',7:'knee.L',8:'ankle.L',10:'elbow.L',11:'wrist.L',
    31:'knee.R',32:'ankle.R',34:'elbow.R',35:'wrist.R'};
  const actor={};
  for(const [j,name] of Object.entries(names))scene.tracks.set(j,{name,point:new Vector3(),owner:actor});
  let prop;
  scene.tracks.set('glass',{name:'glass',sample:()=>prop});
  for(let f=0;f<count;f++){
    const t=f/fps,row=take.frames[Math.round(t*take.hz)];
    actor.matrix=pose(...sample(take.actor,t,'smooth'));
    for(const j of Object.keys(names))scene.tracks.get(j).point.fromArray(row.joints[j]);
    prop=new Vector3().fromArray(sample(take.glass,t,'smooth'));
    const cam=sample(take.cameras,t,'smooth');
    const [focal,focus,fStop,gate=24]=cam.slice(6);
    const fov=360/Math.PI*Math.atan(gate/(2*focal));
    evaluate(scene,f,Float32Array.from([...cam.slice(0,6),fov,focus,focal/(2000*fStop)]),review);
  }
  return {scene,review};
};
