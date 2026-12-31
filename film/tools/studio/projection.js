'use strict';
const {Vector3}=require('three');

// Coordinates are measured at the centre of exposure, up to the image boundary.
// These checks concern framing. Geometry between the eye and the pin can occlude it.
function audit(picks,all=false) {
  return {picks:new Set(picks),all,frames:[],warnings:[],issues:new Map(),last:new Map()};
}
function evaluate(scene,frame,row,review) {
  const {width:w,height:h}=scene;
  const eye=new Vector3().fromArray(row);
  const forward=new Vector3().fromArray(row,3).sub(eye).normalize();
  const right=forward.clone().cross(new Vector3(0,1,0));
  if(right.lengthSq()<1e-12) throw Error('Degenerate camera at frame '+frame);
  right.normalize();
  const up=right.clone().cross(forward);
  const focal=h/(2*Math.tan(Math.PI*row[6]/360));
  const focusing=scene.focus.find(f=>frame>=f.first&&frame<f.end)?.track;
  const save=review&&(review.all||review.picks.has(frame));
  const points=[];
  for(const track of scene.tracks.values()){
    const world=track.sample?track.sample(frame/scene.fps):track.point.clone().applyMatrix4(track.owner.matrix);
    const delta=world.clone().sub(eye);
    const depth=delta.dot(forward);
    const x=depth>0?w*.5+focal*delta.dot(right)/depth:null;
    const y=depth>0?h*.5-focal*delta.dot(up)/depth:null;
    if(focusing===track) {
      if(depth<.001) throw Error('Focus target '+track.name+' is behind or too close to the camera at frame '+frame);
      row[7]=depth;
    }
    if(!review) continue;
    const last=review.last.get(track);
    const step=last && last.x!==null && x!==null ? Math.hypot(x-last.x,y-last.y) : null;
    review.last.set(track,{x,y});
    for(const g of scene.guards) {
      if(g.track!==track || frame<g.first || frame>=g.end) continue;
      function warn(rule){
        const id=g.line+'-'+track.name+'-'+rule;
        if(!review.issues.has(id)){
          const item={rule,line:g.line,track:track.name,firstFrame:frame,frames:0};
          review.issues.set(id,item); review.warnings.push(item);
        }
        review.issues.get(id).frames++;
      }
      if(depth<=0) warn('behind_camera');
      else if(x<w*g.margin || y<h*g.margin || x>=w*(1-g.margin) || y>=h*(1-g.margin)) warn('outside_margin');
      if(frame>g.first && g.step>0 && step>g.step) warn('screen_step');
    }
    if(save) points.push({name:track.name,world:world.toArray(),depth,x,y,step});
  }
  if(save) review.frames.push({frame,seconds:frame/scene.fps,camera:Array.from(row.subarray(0,9)),points});
}
module.exports={evaluate,audit};
