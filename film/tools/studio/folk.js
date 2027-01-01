'use strict';
// The part of a film packet that carries people and hair. Read by film/src/People.cs.
const words=(...v)=>new Int32Array(v);
function text(s) {
  const b=Buffer.from(s,'utf8'),out=new Uint8Array(4+Math.ceil(b.length/4)*4);
  new Int32Array(out.buffer,0,1)[0]=b.length;out.set(b,4);
  return out;
}
function pack(scene) {
  const {objects,frames,fps,curve}=scene,people=scene.people??[],hair=objects.filter(o=>o.strands);
  if(!people.length&&!hair.length)return [];
  const {sample}=require('./packet');
  const track=(keys,width,still)=>{
    const out=new Float32Array(frames*width);
    for(let f=0;f<frames;f++)out.set(keys?.length?sample(keys,f/fps,curve):still,f*width);
    return out;
  };
  // A clip runs evenly, whatever curve the camera follows.
  const line=keys=>Float32Array.from({length:frames},(_,f)=>keys.length?sample(keys,f/fps)[0]:0);
  const parts=[words(0x4B4C4F46,1,fps),new Float32Array([...(scene.breeze??[0,0,0,0])]),words(people.length)];
  for(const p of people) {
    parts.push(text(p.file),new Float32Array([p.height]),words(objects.indexOf(p.objects[0]),p.objects.length),new Float32Array(p.look),
      text(p.clip),line(p.clipKeys),words(p.turns.size));
    for(const [joint,keys] of p.turns)parts.push(text(joint),track(keys,3,[0,0,0]));
    parts.push(words(p.shapes.size));
    for(const [shape,keys] of p.shapes)parts.push(text(shape),track(keys,1,[0]));
  }
  parts.push(words(hair.length));
  for(const o of hair) {
    const h=o.strands,person=o.person?people.indexOf(o.person):-1;
    parts.push(words(objects.indexOf(o),person,h.count,h.per),new Float32Array([h.along??.3,h.around??.3,h.scales??2,h.vary??.25,...h.pigment,0]),h.points);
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
