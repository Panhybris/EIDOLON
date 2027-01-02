// The bones of a person in the picture: seen through the body, chosen with a click, turned with a
// handle, and hands and feet pulled so that the limb follows. How bones turn is worked out by rig.eid.
import * as T from 'three';
const Rig=window.EidRig.Rig,same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-4);
const PALE=new T.Color(0xd9cfbf),WARM=new T.Color(0xff7a3c),DIM=new T.Color(0x8c8377);
export const boneName=n=>{const side=/_L$/.test(n)?'Left ':/_R$/.test(n)?'Right ':'',w=n.replace(/_[LR]$/,'').replace(/([a-z])([A-Z0-9])/g,'$1 $2').toLowerCase().replace('forearm twist','wrist turn');return side?side+w:w[0].toUpperCase()+w.slice(1);};
export class Bones{
  constructor(view,{kernel,ask}){
    Object.assign(this,{view,kernel,ask,person:null,bone:-1,pull:false,rig:null,turn:0});const g=this.group=new T.Group();g.visible=false;g.renderOrder=9;view.help.add(g);
    this.solid=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.5,depthTest:false,depthWrite:false,side:T.DoubleSide}));this.wire=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.95,depthTest:false,depthWrite:false}));
    this.ends=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({size:11,sizeAttenuation:false,color:0xff7a3c,depthTest:false,depthWrite:false,transparent:true}));for(const o of [this.solid,this.wire,this.ends]){o.frustumCulled=false;g.add(o);}
  }
  get on(){return this.group.visible;}
  get chosen(){return this.grid?this.spot?.name||null:this.bone>=0&&this.rig?this.rig.names[this.bone]:null;}
  // Building: the bones as their lines in the code have them. list: [{name,a,b,up,s}], a and b in the world.
  plan(list){this.turn++;const was=this.grid,keep=was&&this.spot!==null?was.find(b=>b.name===this.spot?.name):null;this.grid=list;this.rig=null;this.bone=-1;this.view.bend=null;this.spot=this.spot&&list.some(b=>b.name===this.spot.name)?this.spot:null;void keep;this.group.visible=true;this.draw();this.grip();}
  get building(){return this.on&&!!this.grid;}
  point(q=this.spot){const b=q&&this.grid?.find(b=>b.name===q.name);return b?q.end?b.b:b.a:null;}
  hide(){this.grid=null;this.spot=null;this.turn++;this.group.visible=false;this.person=null;this.bone=-1;this.rig=null;this.view.bend=null;this.view.need();}
  // Asks the renderer where the bones are now. code: the degrees that the film's own lines give at this moment.
  async show(person,film,frame,time){
    const turn=++this.turn,keep=this.person===person?this.chosen:null;if(!this.kernel_)this.kernel_=await this.kernel();const [b,code]=await Promise.all([this.ask('bones',{film,frame,person}),this.ask('turns',{person,time})]);if(turn!==this.turn||!b||b.old)return false;
    const seen=b.bones.map((q,i)=>({...q,up:q.up}));this.rig=(this.rig||Rig.make(this.kernel_)).take(seen,b.root);this.joint=seen.map(q=>q.joint);this.start=this.film0=this.rig.turn.slice(0,3*seen.length);this.marks=new Map();this.code=code.now;this.grid=null;this.spot=null;this.person=person;this.film=film;this.frame=frame;this.time=time;this.view.bend=null;
    this.links=[];const up=this.rig.up;for(let i=0;i<seen.length;i++)if(this.joint[i]&&!/^Eye| tip$/.test(seen[i].name)){const kids=[];for(let k=0;k<seen.length;k++)if(up[k]===i&&this.joint[k]&&!/^Eye/.test(seen[k].name))kids.push(k);if(!kids.length)this.links.push([i,-1]);else for(const k of kids)this.links.push([i,k]);}
    this.limbs=[];for(let i=0;i<seen.length;i++)if(this.joint[i]&&(/^(hand|foot|paw|hoof)(_|$)/i.test(seen[i].name)||/ tip$/.test(seen[i].name)&&!/^(hand|foot|paw|hoof)(_|$)/i.test(seen[i].name))){const l=this.rig.limb(i);if(l)this.limbs.push(l);}
    this.hips=this.rig.at.get('Hips')??seen.findIndex((q,i)=>q.joint&&!(q.up>=0&&this.joint[q.up]));this.shift=null;
    this.bone=keep?this.rig.at.get(keep)??-1:-1;if(this.bone<0)this.pull=false;this.group.visible=true;this.draw();this.grip();return true;
  }
  tail(i,k){const a=this.rig.place(i);if(k>=0)return this.rig.place(k);const p=this.rig.up[i],b=p>=0?this.rig.place(p):a,far=/^Head$/i.test(this.rig.names[i])?1.9:.7;return a.map((v,c)=>v+(v-b[c])*far);}
  draw(){
    if(!this.rig&&!this.grid)return;const p=[],c=[],lp=[],lc=[],all=this.grid?this.grid.map(b=>[b.a,b.b,b.name===this.spot?.name,false]):this.links.map(([i,k])=>[this.rig.place(i),this.tail(i,k),i===this.bone,/twist/i.test(this.rig.names[i])]);for(const [A,Z,on,dim] of all){const a=new T.Vector3(...A),z=new T.Vector3(...Z),d=z.clone().sub(a),l=d.length();if(l<1e-5)continue;d.divideScalar(l);const u=Math.abs(d.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0).cross(d).normalize(),v=d.clone().cross(u),w=Math.min(.022,l*.09),m=a.clone().addScaledVector(d,l*.14),r=[u,v,u.clone().negate(),v.clone().negate()].map(q=>m.clone().addScaledVector(q,w)),col=on?WARM:dim?DIM:PALE;
      for(let s=0;s<4;s++){const e=r[s],f=r[(s+1)%4];for(const q of [a,e,f,z,f,e]){p.push(q.x,q.y,q.z);c.push(col.r,col.g,col.b);}for(const [q,o] of [[a,e],[e,z],[e,f]]){lp.push(q.x,q.y,q.z,o.x,o.y,o.z);lc.push(col.r,col.g,col.b,col.r,col.g,col.b);}}}
    const put=(g,n,d)=>{const o=g.getAttribute(n);if(o&&o.array.length===d.length){o.array.set(d);o.needsUpdate=true;}else g.setAttribute(n,new T.Float32BufferAttribute(d,3));};put(this.solid.geometry,'position',p);put(this.solid.geometry,'color',c);put(this.wire.geometry,'position',lp);put(this.wire.geometry,'color',lc);put(this.ends.geometry,'position',this.grid?this.grid.flatMap(b=>[...b.a,...b.b]):[...this.limbs.map(l=>l.e),this.hips].flatMap(i=>this.rig.place(i)));this.view.need();
  }
  // From the world to the window, in points.
  flat(p){const v=this.view,k=v.cam===v.film&&v.box?v.box:{x:0,y:0,w:v.w,h:v.h},q=new T.Vector3(...p).project(v.cam);return q.z>1?null:[k.x+(q.x+1)/2*k.w,k.y+(1-q.y)/2*k.h,q.z];}
  // What lies under the hand: first the ends of arms and legs, then the nearest bone.
  under(e){
    if(this.building)return this.beneath(e);if(!this.on)return null;const r=this.view.canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,far=13;
    for(const l of this.limbs){const q=this.flat(this.rig.place(l.e));if(!q)continue;const d=Math.hypot(q[0]-x,q[1]-y);if(d<far){far=d;best={bone:l.e,pull:true};}}{const q=this.flat(this.rig.place(this.hips));if(q){const d=Math.hypot(q[0]-x,q[1]-y);if(d<far){far=d;best={bone:this.hips,pull:true};}}}if(best)return best;far=10;
    for(const [i,k] of this.links){const a=this.flat(this.rig.place(i)),b=this.flat(this.tail(i,k));if(!a||!b)continue;const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y)+(Math.hypot(dx,dy)<4?2:0);if(d<far){far=d;best={bone:i,pull:false};}}return best;
  }
  beneath(e){const r=this.view.canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,far=13;for(const b of this.grid)for(const end of [true,false]){const q=this.flat(end?b.b:b.a);if(!q)continue;const d=Math.hypot(q[0]-x,q[1]-y)+(end?0:.5);if(d<far){far=d;best={name:b.name,end};}}if(best)return {spot:best};far=9;
    for(const b of this.grid){const A=this.flat(b.a),Z=this.flat(b.b);if(!A||!Z)continue;const dx=Z[0]-A[0],dy=Z[1]-A[1],t=Math.max(0,Math.min(1,((x-A[0])*dx+(y-A[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(A[0]+dx*t-x,A[1]+dy*t-y);if(d<far){far=d;best={name:b.name,end:true};}}return best&&{spot:best};}
  hold(spot){this.spot=spot;this.draw();this.grip();}
  // All ends that lie on the same place move together, so that bones stay joined.
  joined(){const p=this.point();return this.grid.flatMap(b=>[[b,false],[b,true]].filter(([b,end])=>same(end?b.b:b.a,p)).map(([b,end])=>({name:b.name,s:b.s,end,was:end?b.b:b.a})));}
  choose(i,pull=false){this.bone=i;this.pull=pull&&!!(this.rig?.limb(i)||i===this.hips);this.draw();this.grip();}
  // The handle sits on the chosen bone: three rings to turn it, or three arrows to pull the end of a limb.
  grip(){const v=this.view,g=v.gizmo;if(this.grid){const p=this.point();if(!p){g.enabled=false;g.getHelper().visible=false;v.hooked=null;return v.need();}v.hooked=new T.Vector3(...p);v.hook.position.copy(v.hooked);v.hook.quaternion.identity();v.hook.scale.set(1,1,1);v.hook.updateMatrixWorld();g.setMode('translate');g.setSpace('world');g.enabled=true;g.getHelper().visible=true;return v.need();}if(!this.rig||this.bone<0){g.enabled=false;g.getHelper().visible=false;v.hooked=null;return v.need();}v.hooked=new T.Vector3(...this.rig.place(this.bone));v.hook.position.copy(v.hooked);v.hook.quaternion.set(...this.rig.facing(this.bone));v.hook.scale.set(1,1,1);v.hook.updateMatrixWorld();g.setMode(this.pull?'translate':'rotate');g.setSpace(this.pull?'world':'local');g.enabled=true;g.getHelper().visible=true;v.need();}
  // Which pose belongs to which state of the code. A film that was still on its way when the next pull
  // began brings an older pose with it, and so does an answer that was still on its way. What the hand has done since then is counted from there.
  mark(text){this.turn++;this.marks?.set(text,this.rig.turn.slice(0,3*this.rig.n));}
  rebase(text){const m=this.rig&&this.marks?.get(text);if(!m)return false;this.film0=m;this.tell();return true;}
  begin(){this.from=this.rig.turn.slice(0,3*this.rig.n);this.base=this.rig.list('root').slice();this.feet=this.limbs.filter(l=>l.foot).map(l=>[l,this.rig.place(l.e),this.rig.facing(l.e)]);this.seat=this.rig.place(this.bone);}
  // The handle moved. The rig follows, and the renderer hears by how many degrees each bone differs from its film.
  move(){const h=this.view.hook;this.rig.turn.set(this.from);this.rig.list('root').set(this.base);this.rig.pose();if(this.pull&&this.bone===this.hips){const d=h.position.toArray().map((v,k)=>v-this.seat[k]),r=this.rig.list('root');for(let k=0;k<3;k++)r[4+k]+=d[k];this.rig.pose();for(const [l,p,q] of this.feet){this.rig.reach(l,p,false);this.rig.face(l.e,q);}this.shift=d;}else if(this.pull)this.rig.reach(this.rig.limb(this.bone),h.position.toArray());else this.rig.face(this.bone,h.quaternion.toArray());this.tell();}
  tell(){const t=this.rig.turn,out=[];for(let i=0;i<this.rig.n;i++){const d=[0,1,2].map(k=>Math.round((t[3*i+k]-this.film0[3*i+k])*1000)/1000);if(d.some(n=>n))out.push([this.person,this.rig.names[i],...d]);}this.view.bend=out.length?out:null;this.draw();}
  // Each bone that is turned otherwise than in the code, with the degrees that its line must say.
  changed(){const t=this.rig.turn,out=[];for(let i=0;i<this.rig.n;i++){const d=[0,1,2].map(k=>t[3*i+k]-this.start[3*i+k]);if(d.some(n=>Math.abs(n)>.004)){const was=this.code[this.rig.names[i]]||[0,0,0];out.push({name:this.rig.names[i],to:was.map((v,k)=>Math.round((v+d[k])*100)/100)});}}return out;}
  // Sets bones to the degrees that their lines shall say, without the hand.
  lay(all){for(const [n,d] of Object.entries(all)){const i=this.rig.at.get(n);if(i===undefined)continue;const was=this.code[n]||[0,0,0];this.rig.set(i,d.map((v,k)=>this.start[3*i+k]+v-was[k]));}this.rig.pose();this.tell();this.grip();}
}
