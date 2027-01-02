// The door to the skeleton that is written in EIDOLON (rig.eid). It only lays numbers into the lists
// of the compiled program, calls it, and reads what stands there afterwards. The film builder and the
// window of Panstudio use the same one, so both mean the same pose.
(function(root){
'use strict';
const MORE={exp:Math.exp,log:Math.log,pow:Math.pow,atan2:Math.atan2,past:(...a)=>{throw Error('A bone outside the list: '+a.join(' '));},busy:()=>{}};
class Rig{
  static make({wasm,lists}){const m=wasm instanceof WebAssembly.Module?wasm:new WebAssembly.Module(wasm),r=new Rig();r.x=new WebAssembly.Instance(m,{env:MORE}).exports;r.lists=lists;return r;}
  list(name,T=Float64Array){const l=this.lists[name];return new T(this.x.memory.buffer,l.a,l.n);}
  // bones: [{name,up,t:[3],q:[4],s,turn:[3]}]. root: {t,q,s} of the whole figure.
  take(bones,root){
    const n=this.n=bones.length;if(n>this.list('up',Int32Array).length)throw Error('Too many bones');this.names=bones.map(b=>b.name);const up=this.list('up',Int32Array),twin=new Map(this.names.map((m,i)=>[m,i]));this.at=twin;
    bones.forEach((b,i)=>{up[i]=b.up;this.list('put_at').set(b.t,3*i);this.list('rest').set(b.q,4*i);this.list('size')[i]=b.s;this.list('turn').set(b.turn,3*i);});this.list('root').set([...root.q,...root.t,root.s]);
    if(this.x.order(n)!==n)throw Error('These bones hang on each other in a ring');this.x.remember(n);return this;
  }
  get turn(){return this.list('turn');}get where(){return this.list('wp');}get way(){return this.list('wq');}get up(){return this.list('up',Int32Array);}
  place(i){const p=this.where;return [p[3*i],p[3*i+1],p[3*i+2]];}facing(i){return [...this.way.slice(4*i,4*i+4)];}degrees(i){return [...this.turn.slice(3*i,3*i+3)];}
  set(i,d){this.turn.set(d,3*i);}pose(){this.x.pose(this.n);}
  // The limb that ends in bone e: the two long bones above it. Small twist bones in between go along.
  limb(e){const up=this.up,line=[];for(let i=up[e];i>=0&&line.length<2;i=up[i])if(!/twist/i.test(this.names[i]))line.push(i);return line.length===2?{e,b:line[0],a:line[1],foot:/foot|ankle|paw|hoof/i.test(this.names[e]),leg:/shin|calf|lowerleg|knee|leg/i.test(this.names[line[0]])}:null;}
  // Knees bend backwards and elbows forwards, seen from the figure.
  nature(l){const q=this.list('root'),s=l.leg?1:-1,x=q[0],y=q[1],z=q[2],w=q[3];return [s*(1-2*(y*y+z*z)),s*2*(x*y+z*w),s*2*(x*z-y*w)];}
  reach(l,p,keep=l.foot){return this.x.reach(this.n,l.a,l.b,l.e,...p,...this.nature(l),keep?1:0);}
  face(i,q){this.x.face(i,...q);this.pose();}swivel(l,angle,keep=l.foot){this.x.swivel(this.n,l.a,l.e,angle,keep?1:0);}
  other(i){const n=this.names[i],m=/^(.*)_L$/.test(n)?n.slice(0,-2)+'_R':/^(.*)_R$/.test(n)?n.slice(0,-2)+'_L':/left/i.test(n)?n.replace(/left/i,a=>a[0]==='L'?'Right':'right'):/right/i.test(n)?n.replace(/right/i,a=>a[0]==='R'?'Left':'left'):n;return this.at.has(m)?this.at.get(m):i;}
  // How far the joints of people go, in degrees. A knee, an elbow and the fingers are hinges, all others turn
  // away from rest by so much. What a film says with limit comes first. Gives what holds for bone i, or nothing.
  range(i,own){const n=this.names[i],k=n.replace(/[_ ]?[LR]$/,'');if(own?.has(n))return {most:own.get(n)};if(own)return null;const most={Spine:45,Chest:40,Neck:55,Head:50,UpperArm:150,ForearmTwist:85,Hand:80,Thigh:125,Foot:50,Toe:55,Eye:35}[k];return most?{most}:/^(Forearm|Shin)$/.test(k)?{hinge:true,least:-3,most:150}:/^(Index|Middle|Ring|Little|Thumb)\d/.test(k)?{most:95}:null;}
  // Brings bone i back into what its joint can do.
  keep(i,own){const r=this.range(i,own);if(!r)return false;const was=this.degrees(i);if(r.hinge){const kid=(()=>{const up=this.up;for(let k=0;k<this.n;k++)if(up[k]===i)return k;return -1;})(),a=this.up[i];if(kid<0||a<0)return false;let e=kid;if(/twist/i.test(this.names[kid]))for(let k=0;k<this.n;k++)if(this.up[k]===kid)e=k;this.x.hinge(a,i,e,...this.nature({leg:/shin/i.test(this.names[i])}),r.least,r.most);}else this.x.within(i,r.most);this.pose();return this.degrees(i).some((v,k)=>Math.abs(v-was[k])>.01);}
  // The bones below i, itself first, from the top downwards.
  below(i){const up=this.up,out=[i];for(let k=0;k<out.length;k++)for(let j=0;j<this.n;j++)if(up[j]===out[k])out.push(j);return out;}
  mirror(list){const was=this.turn.slice(),sides=list.map(j=>this.other(j));for(const [k,j] of list.entries()){if(sides[k]===j)continue;this.x.mirror(this.n,sides[k],j);}return was;}
}
if(typeof module!=='object'||!module.exports){root.EidRig={Rig};return;}
// Compiled once from rig.eid, and again when that file changes.
const CALLS=['order','pose','remember','face','reach','swivel','mirror','within','hinge'];let kept;
function kernel(){const fs=require('node:fs'),text=fs.readFileSync(require('node:path').join(__dirname,'rig.eid'),'utf8');if(kept?.text===text)return kept.out;const c=require('../../../src/node').compileKernel(text,CALLS),lists={};for(const [n,l] of Object.entries(c.arrays))lists[n]={a:l.a,n:l.n};kept={text,out:{wasm:c.wasm,lists}};return kept.out;}
module.exports={Rig,kernel};
})(globalThis);
