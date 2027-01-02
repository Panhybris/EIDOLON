'use strict';
// The part of a film packet that carries people and hair. Read by film/src/People.cs.
const words=(...v)=>new Int32Array(v);
function text(s) {
  const b=Buffer.from(s,'utf8'),out=new Uint8Array(4+Math.ceil(b.length/4)*4);
  new Int32Array(out.buffer,0,1)[0]=b.length;out.set(b,4);
  return out;
}
function pack(scene) {
  const {objects,frames,fps}=scene,people=scene.people??[],hair=objects.filter(o=>o.strands);
  if(!people.length&&!hair.length)return [];
  const {sample,turned}=require('./packet');
  // A clip runs evenly, whatever curve the camera follows.
  const line=keys=>Float32Array.from({length:frames},(_,f)=>keys.length?sample(keys,f/fps)[0]:0);
  const parts=[words(0x4B4C4F46,1,fps),new Float32Array([...(scene.breeze??[0,0,0,0])]),words(people.length)];
  for(const [number,p] of people.entries()) {
    // What the film asks for, and the small movements of someone alive.
    // Turns always start and end softly, whatever curve the camera follows.
    const own=require('./alive').live(p,scene,number),both=(keys,map,name,width,join)=>{
      const out=new Float32Array(frames*width),add=map?.get(name);
      for(let f=0;f<frames;f++)if(keys?.length)out.set(width===3?turned(keys,f/fps):sample(keys,f/fps,'smooth'),f*width);
      if(add)for(let i=0;i<out.length;i++)out[i]=join(out[i],add[i]);
      return out;
    },names=(a,b)=>[...new Set([...a.keys(),...b?.keys()??[]])];
    const turns=names(p.turns,own?.turns),shapes=names(p.shapes,own?.shapes);
    parts.push(text(p.file),new Float32Array([p.height]),words(objects.indexOf(p.objects[0]),p.objects.length),new Float32Array(p.look),
      text(p.clip),line(p.clipKeys));
    const tracks=new Map(turns.map(joint=>[joint,both(p.turns.get(joint),own?.turns,joint,3,(a,b)=>a+b)]));
    if(p.limits?.size)require('./plant').hold(p,tracks,frames);
    if(p.plants?.length)require('./plant').plant(p,tracks,scene);
    parts.push(words(tracks.size));for(const [joint,d] of tracks)parts.push(text(joint),d);
    parts.push(words(shapes.length));
    for(const shape of shapes)parts.push(text(shape),both(p.shapes.get(shape),own?.shapes,shape,1,(a,b)=>1-(1-a)*(1-b)));
  }
  parts.push(words(hair.length));
  for(const o of hair) {
    const h=o.strands,person=o.person?people.indexOf(o.person):-1;
    parts.push(words(objects.indexOf(o),person,h.count,h.per),new Float32Array([h.along??.3,h.around??.3,(h.scales??2)+16*(h.wisp??0),(h.vary??.25)+4*Math.round(64*(h.tips??0)),...h.pigment,0]),h.points);
    if(person>=0){
      const lead=h.lead;
      parts.push(h.part,h.tri,h.spot,words(lead?.count??0));
      if(lead)parts.push(new Float32Array(lead.how),lead.points,h.near,h.share,new Float32Array(lead.mid),words(lead.wide,lead.high),lead.skull,words(lead.solids.length));
      for(const b of lead?.solids??[])parts.push(words(b.part,b.point,...b.size),new Float32Array([...b.lo,b.cell]),b.far);
    }
  }
  return parts;
}
module.exports={pack};
