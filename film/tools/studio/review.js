'use strict';
const path = require('node:path');
const png = require('../png');

function picksFor(first,end,list) {
  const count=Math.min(9,end-first);
  if (!list) return Array.from({length:count},(_,i)=>first+Math.round(i*(end-first-1)/Math.max(1,count-1)));
  if (!/^\d+(,\d+)*$/.test(list)) throw Error('Expected frame numbers separated by commas');
  const picks=list.split(',').map(Number);
  if (new Set(picks).size!==picks.length || picks.length>36 || picks.some(f=>f<first || f>=end))
    throw Error('Choose up to 36 distinct frames inside the selected range');
  return picks;
}
const filename=(dir,f)=>path.join(dir,String(f).padStart(6,'0')+'.png');
function board(dir,picks,out,columns=3) {
  const cols=Math.min(picks.length,columns);
  if (cols<1 || cols>6) throw Error('Choose 1 to 6 columns');
  for (let i=0,grid,w,h,tw,th;i<picks.length;i++) {
    const src=png.read(filename(dir,picks[i]));
    const divisor=Math.min(src.w,src.h,Math.max(1,Math.ceil(src.w/480),Math.ceil(src.h/480)));
    if (!i) {
      tw=Math.floor(src.w/divisor); th=Math.floor(src.h/divisor);
      w=(tw+2)*cols-2; h=(th+2)*Math.ceil(picks.length/cols)-2;
      grid=Buffer.alloc(w*h*3,12);
    }
    const offset=i%cols*(tw+2)+w*Math.floor(i/cols)*(th+2);
    for(let y=0;y<th;y++) for(let x=0;x<tw;x++) {
      const dst=3*(offset+y*w+x);
      let r=0,g=0,b=0;
      for(let j=0;j<divisor;j++) {
        let p=((y*divisor+j)*src.w+x*divisor)*3;
        for(let k=0;k<divisor;k++) { r+=src.rgb[p++]; g+=src.rgb[p++]; b+=src.rgb[p++]; }
      }
      grid[dst]=r/(divisor**2); grid[dst+1]=g/(divisor**2); grid[dst+2]=b/(divisor**2);
    }
    if(i===picks.length-1) png.write(out,w,h,grid);
  }
}
function inspect(scene,picks,shutter,samples,review) {
  return {controls:scene.controls, durationSeconds:scene.frames/scene.fps, shutterDegrees:shutter,
    exposureSeconds:shutter/(360*scene.fps), timeSamples:samples, raysPerTime:scene.spp/samples,
    cameras:picks.map(frame=>{
      const {camera:v,points}=review.frames.find(r=>r.frame===frame);
      return {frame,time:frame/scene.fps,points,eye:v.slice(0,3),target:v.slice(3,6),verticalFov:v[6],
        focusMetres:v[7],lensRadiusMetres:v[8]};
    })};
}
function contactPicks(scene,first,end){
  const picks=new Set();
  const stride=Math.max(1,Math.round(scene.fps/20));
  for (const {frame} of scene.contacts??[]) {
    if(frame<first||frame>=end)continue;
    for(const f of [frame-stride,frame,frame+stride])if(f>=first&&f<end)picks.add(f);
    if(picks.size>36)throw Error('Use a shorter range for a maximum of 36 contact frames');
  }
  if(!picks.size)throw Error('No contacts in this range');
  return [...picks].sort((a,b)=>a-b);
}
function profile(data,picks,total,dir){
  const times=data.samplesMs;
  if(times.length!==picks.length||!times.every(t=>Number.isFinite(t)&&t>=0))throw Error('Incomplete timing data');
  // Count setup and first-frame compilation once. Later frames include queue back pressure.
  const sorted=(times.length>1?times.slice(1):times.slice()).sort((a,b)=>a-b);
  const mean=sorted.reduce((a,b)=>a+b)/sorted.length;
  const bytes=picks.map(f=>require('node:fs').statSync(filename(dir,f)).size);
  return {...data,picks,framesToRender:total,
    warmFrameMeanMs:mean,
    estimatedRendererSeconds:data.rendererSeconds+mean*(total-times.length)/1000,
    estimatedPngBytes:Math.ceil(total*bytes.reduce((a,b)=>a+b)/bytes.length),
    excludes:['scene preparation','sound','MP4 encoding','review export']};
}
module.exports={board,filename,picksFor,inspect,contactPicks,profile};
