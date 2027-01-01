'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Vector3,Quaternion,Euler}=require('three');
const {pose,sample}=require('./packet');
const {audit,evaluate}=require('./projection');

// Evaluate the actual staged look commands without building the groom again.
function performance(take,frames,fps){
  if(!take.dir)return null;
  const file=path.join(take.dir,'intermission.eid');
  if(!fs.existsSync(file))return null;
  const film={studio:true,edits:[],params:new Map(),used:new Set(),controls:new Map()};
  const game=require('../../../src/node').run(fs.readFileSync(file,'utf8'),{folder:take.dir,film,seed:1});
  game.game.team?.stop();
  const commands=kind=>film.edits.filter(e=>e.kind===kind).map(e=>e.values);
  const looks=commands('look').map(([second,x,y,z,hurry])=>({second,x,y,z,hurry}));
  if(!looks.length)return null;
  const [name,,,,height]=commands('actor')[0];
  const model=require('./glb').read(path.resolve(take.dir,name));
  const owner={keys:take.actor,matrix:pose(0,0,0)};
  const actor={model,objects:[{owner}],looks,height,clip:commands('act')[0][0]};
  const live=require('./alive').live(actor,{fps,frames,curve:'smooth'});
  const eye=side=>new Vector3().fromArray(model.place('Eye_'+side)).sub(new Vector3().fromArray(model.place('Head')));
  return {live,eyes:[eye('L'),eye('R')]};
}

function rotateAround(points,origin,turn,at){
  const pivot=new Vector3().fromArray(origin);
  const q=new Quaternion().fromArray(origin,3).normalize(),rad=Math.PI/180;
  const delta=new Quaternion().setFromEuler(new Euler(turn[at]*rad,turn[at+1]*rad,turn[at+2]*rad,'YXZ'));
  const world=q.clone().multiply(delta).multiply(q.invert());
  for(const p of points)p.sub(pivot).applyQuaternion(world).add(pivot);
}

// Re-project the exported joint centres with Studio's camera, in picture pixels.
// These pins stay available in the review player without marking the movie.
module.exports=function motionReview(take,width,height,fps){
  const count=(take.frames.length-1)*fps/take.hz;
  const cues=[[19,'Walk'],[69,'Stop'],[91,'Pivot'],[129,'Grip'],[145,'Lift'],
    [164,'Return'],[211,'Sit'],[242,'Rise'],[268,'Run'],[295,'Stumble'],[312,'Recover'],[352,'Portrait']];
  const scene={width,height,fps,frames:count,tracks:new Map(),guards:[],focus:[],
    contacts:cues.map(([frame,kind])=>({frame,kind}))};
  const review=audit([],true);
  const names={0:'hip',2:'chest',4:'head',7:'knee.R',8:'ankle.R',10:'elbow.R',11:'wrist.R',
    31:'knee.L',32:'ankle.L',34:'elbow.L',35:'wrist.L'};
  const gaze=performance(take,count,fps);
  const actor={};
  for(const [j,name] of Object.entries(names))scene.tracks.set(j,{name,point:new Vector3(),owner:actor});
  const eyes=[];
  if(gaze)for(const side of ['L','R']){
    const point=new Vector3();
    eyes.push(point);
    scene.tracks.set(side,{name:'eye.'+side,point,owner:actor});
  }
  let prop;
  scene.tracks.set('glass',{name:'glass',sample:()=>prop});
  for(let f=0;f<count;f++){
    const t=f/fps,row=take.frames[Math.round(t*take.hz)];
    actor.matrix=pose(...sample(take.actor,t,'smooth'));
    for(const j of Object.keys(names))scene.tracks.get(j).point.fromArray(row.joints[j]);
    if(gaze){
      const joint=i=>scene.tracks.get(String(i)).point;
      const head=new Quaternion().fromArray(row.joints[4],3).normalize();
      eyes.forEach((v,i)=>v.copy(gaze.eyes[i]).applyQuaternion(head).add(joint(4)));
      const {turns}=gaze.live;
      rotateAround(eyes,row.joints[4],turns.get('Head'),3*f);
      rotateAround([...eyes,joint(4)],row.joints[3],turns.get('Neck'),3*f);
      rotateAround([...eyes,...[4,10,11,34,35].map(joint)],row.joints[2],turns.get('Chest'),3*f);
    }
    prop=new Vector3().fromArray(sample(take.glass,t,'smooth'));
    const cam=sample(take.cameras,t,'smooth');
    const [focal,focus,fStop,gate=24]=cam.slice(6);
    const fov=360/Math.PI*Math.atan(gate/(2*focal));
    evaluate(scene,f,Float32Array.from([...cam.slice(0,6),fov,focus,focal/(2000*fStop)]),review);
  }
  return {scene,review,gaze};
};
