'use strict';
// Feet and hands that stay where they are: plant("Foot_L", from, until). The bones turn as their keys
// say, and then the limb is pulled until its end stands where it stood at the first moment. The
// arithmetic is the skeleton in rig.eid. Afterwards the foot goes back to its keys within a moment.
const {Rig,kernel}=require('./rig'),{sample,pose}=require('./packet'),{Vector3,Quaternion}=require('three');
const LET_GO=.18;
// p: a person of the scene. tracks: the degrees of its bones for each picture, by name. They are changed.
function plant(p,tracks,{frames,fps,curve}){
  const model=p.model,rig=Rig.make(kernel()),owner=p.objects[0].owner,k=p.height/model.standing,names=model.bones('',0).map(b=>b.name),at=new Map(names.map((n,i)=>[n,i]));
  const along=f=>p.clipKeys.length?sample(p.clipKeys,f/fps)[0]:0;
  // The whole skeleton at a picture, with what stands in the tracks.
  const stand=f=>{const m=owner.keys.length?pose(...sample(owner.keys,f/fps,curve)):owner.matrix,t=new Vector3(),q=new Quaternion(),s=new Vector3();m.decompose(t,q,s);t.add(new Vector3(0,model.lift*k*s.y,0).applyQuaternion(q));
    const list=model.bones(p.clip,along(f));for(const [n,d] of tracks){const i=at.get(n);if(i!==undefined)list[i].turn=[d[3*f],d[3*f+1],d[3*f+2]];}rig.take(list,{t:t.toArray(),q:q.toArray(),s:k*s.x});};
  for(const w of p.plants){
    const e=at.get(w.name),first=Math.max(0,Math.round(w.from*fps)),last=Math.min(frames-1,Math.round(w.until*fps)),gone=Math.min(frames-1,last+Math.ceil(LET_GO*fps));stand(first);const l=rig.limb(e);if(!l)throw Error('plant holds the end of an arm or a leg, such as Foot_L or Hand_R');
    const spot=rig.place(e),face=rig.facing(e),bones=[l.a,l.b,e];for(const i of bones)if(!tracks.has(names[i]))tracks.set(names[i],new Float32Array(3*frames));
    // How far the keys alone would have carried it at the end. That much is given back while it lets go.
    let off=null,turn=null;const solved=[];
    for(let f=first;f<=gone;f++){stand(f);const here=rig.place(e),faces=rig.facing(e);let goal=spot,look=face;
      if(f>last){off??=here.map(()=>0);const u=1-(f-last)/(gone-last+1),s=u*u*(3-2*u);goal=here.map((v,c)=>v+off[c]*s);look=new Quaternion(...faces).slerp(new Quaternion(...faces).premultiply(turn),s).toArray();}
      else if(f===last){off=spot.map((v,c)=>v-here[c]);turn=new Quaternion(...face).multiply(new Quaternion(...faces).invert());}
      // The degrees follow those of the picture before, so that nothing goes the long way round.
      if(solved.length){const was=solved.at(-1);bones.forEach((i,n)=>{const d=rig.degrees(i);rig.set(i,d.map((v,c)=>v+360*Math.round((was[3*n+c]-v)/360)));});rig.pose();}
      rig.reach(l,goal,false);rig.face(e,look);solved.push(bones.flatMap(i=>rig.degrees(i)));}
    solved.forEach((d,n)=>bones.forEach((i,b)=>tracks.get(names[i]).set(d.slice(3*b,3*b+3),3*(first+n))));
  }
}
// Joints that go no further than limit says: what the keys want beyond that is taken back.
function hold(p,tracks,frames){const rig=Rig.make(kernel());rig.take(p.model.bones('',0),{t:[0,0,0],q:[0,0,0,1],s:1});for(const [n,most] of p.limits){const d=tracks.get(n),i=rig.at.get(n);if(!d||i===undefined)continue;for(let f=0;f<frames;f++){rig.set(i,[d[3*f],d[3*f+1],d[3*f+2]]);if(rig.x.within(i,most)>most)d.set(rig.degrees(i),3*f);}}}
module.exports={plant,hold};
