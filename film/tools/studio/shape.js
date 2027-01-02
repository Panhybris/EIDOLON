'use strict';
// The film words sculpt() and form(): a person or a solid thing whose shape was changed by hand or
// by number. The shaping itself is in sculpt.js and form.js, which the window uses too. Here are
// the files, the memory for what was worked out before, and the part of the film packet that
// carries the shapes of people to film/src/Mould.cs.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),v8=require('node:v8'),{createHash}=require('node:crypto');
const S=require('./sculpt'),F=require('./form');
const hash=(...a)=>{const h=createHash('sha256');for(const x of a)h.update(x);return h.digest('hex').slice(0,32);};
// ---- What is known already ----
// A film is built again after every change of its text. 500 strokes must not be worked out again
// each time. Results lie in the computer's folder for passing files and can be deleted any time.
const STORE=path.join(os.tmpdir(),'eidolon-shapes'),MOST=1.5e9;
const own=()=>own.key??=hash(fs.readFileSync(path.join(__dirname,'sculpt.js')),fs.readFileSync(path.join(__dirname,'form.js')),fs.readFileSync(__filename));
function recall(key){try{const f=path.join(STORE,key),r=v8.deserialize(fs.readFileSync(f));const now=new Date();fs.utimesSync(f,now,now);return r;}catch{return null;}}
function keep(key,value){
  try{
    fs.mkdirSync(STORE,{recursive:true});const f=path.join(STORE,key),t=f+'.'+process.pid;fs.writeFileSync(t,v8.serialize(value));fs.renameSync(t,f);
    const all=fs.readdirSync(STORE).map(n=>{const s=fs.statSync(path.join(STORE,n));return {n,at:s.mtimeMs,size:s.size};}).sort((a,b)=>b.at-a.at);let sum=0;for(const q of all){sum+=q.size;if(sum>MOST)fs.rmSync(path.join(STORE,q.n),{force:true});}
  }catch{/* Without a place to keep them, results are worked out each time. */}
}
// Texts of such files that an editor holds and has not saved yet, by their full path.
const given=new Map();
// The strokes of a file beside the film.
function strokes(name,folder){
  if(!/^[a-zA-Z0-9_-]+\.sculpt$/.test(name))throw Error('Keep a named .sculpt file beside the film');
  const file=path.join(folder,name);let text=given.get(path.resolve(file));if(text===undefined)try{text=fs.readFileSync(file,'utf8');}catch(e){throw Object.assign(Error('There is no file '+name+' beside the film. An empty one holds only the line "sculpt 1"'),{code:e.code,path:file});}
  return S.parse(text,name);
}
const line=s=>JSON.stringify([s.brush,s.radius,s.strength,s.hard??.2,!!s.mirror,!!s.off,s.path]);
// Strokes laid on a clay, beginning with as many as are known from before: those that lie on it
// already, or those that were put away. Every 40 strokes the clay is put away, and at the end, so
// a change near the end of a long file is quick too.
const STEP=40;
function lay(clay,list,base){
  const keys=[];let h=base;for(const s of list){h=hash(h,line(s));keys.push('clay-'+h);}
  let same=0;while(same<list.length&&same<clay.strokes.length&&line(list[same])===line(clay.strokes[same]))same++;if(same<clay.fixed)same=0;
  for(let n=list.length;n>same+2;n--)if(fs.existsSync(path.join(STORE,keys[n-1]))){const was=recall(keys[n-1]);if(!was)continue;clay.replay([]);clay.load({...clay.keepAll(),...was},list.slice(0,n));same=n;break;}
  const put=n=>{const {P,mask,...net}=clay.save();keep(keys[n-1],clay.raw===clay.first?{P,mask}:{P,mask,...net});};
  if(clay.strokes.length!==same)clay.replay(list.slice(0,same));
  for(let n=Math.ceil((same+1)/STEP)*STEP;n<list.length;n+=STEP){clay.apply(list.slice(same,n));put(n);same=n;}
  if(same<list.length){const many=list.length-same;clay.apply(list.slice(same));if(many>2)put(list.length);}return clay;
}
// ---- Solid things ----
function solid(mesh,list){
  const a=mesh.attributes,T=require('three');if(!a.normal)mesh.computeVertexNormals();
  const flat=q=>{const o=new Float32Array(3*q.count);for(let i=0;i<q.count;i++){o[3*i]=q.getX(i);o[3*i+1]=q.getY(i);o[3*i+2]=q.getZ(i);}return o;};
  const p=flat(a.position),n=flat(a.normal),t=mesh.index?Uint32Array.from(mesh.index.array):Uint32Array.from({length:a.position.count},(_,i)=>i);
  const key='solid-'+hash(own(),p,n,t,list.map(line).join('\n'));let r=recall(key);
  if(!r){const clay=lay(S.solid({p,n,t}),list,hash(own(),p,n,t));r={p:clay.places(),n:clay.normals(),t:clay.R};keep(key,r);}
  const out=new T.BufferGeometry();out.setAttribute('position',new T.BufferAttribute(r.p,3));out.setAttribute('normal',new T.BufferAttribute(r.n,3));out.setIndex(new T.BufferAttribute(r.t,1));return out;
}
// ---- People ----
// The last person stays ready, so that one more stroke costs one stroke.
let last=null;
function figure(file){
  const s=fs.statSync(file),key=file+'|'+s.size+'|'+s.mtimeMs;if(last?.key!==key){last=null;const b=fs.readFileSync(file);last={key,figure:new F.Figure(F.read(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)))};}
  return last.figure;
}
// Works out a person's shape and hands back a model that hair can grow on.
function person(model,amounts,list){
  const s=fs.statSync(model.file),key=hash(own(),path.resolve(model.file),String(s.size),String(s.mtimeMs)),all='person-'+hash(key,JSON.stringify(Object.entries(amounts).sort()),list.map(line).join('\n'));
  let r=recall(all);
  if(!r){
    const f=figure(model.file),now=q=>JSON.stringify(Object.entries(q).filter(e=>e[1]).sort());if(now(amounts)!==now(f.amounts)){if(f.strokes.length)f.sculpt([]);f.forms(amounts);}
    {const base=hash(key,JSON.stringify(Object.entries(amounts).sort()));lay(f.clay,list.map(q=>({...q})),base+'s');if(f.under)lay(f.under,list.map(q=>({...q})),base+'b');}
    const q=f.finished();r={words:f.pack(q),p:q.p,n:q.n,added:q.added,tri:q.tri,bare:f.bare,lids:q.lids,bones:q.bones,ground:q.ground,standing:q.standing,worn:clothes(f,q)};keep(all,r);
  }
  return {...model,words:r.words,ground:undefined,solids:undefined,standing:r.standing??model.standing,extras:{...model.extras,lids:r.lids},
    place:name=>{const i=model.joints.indexOf(name);return i<0?model.place(name):[r.bones[3*i],r.bones[3*i+1]+(model.extras?.sole??0)-r.ground,r.bones[3*i+2]];},
    parts:model.parts.map((part,i)=>{
      const k=r.bare.indexOf(i),pairs=k<0?[]:r.added[k],a=part.attributes,p=r.p.get(i)??r.worn.get(i),n=r.n.get(i),was=part.numbers;if(!p)return part;
      // What a finer net added lies halfway between two points, in all that is known of them.
      const more=(x,per)=>{const count=x.length/per,o=new x.constructor((count+pairs.length/2)*per);o.set(x);for(let j=0;j<pairs.length;j+=2)for(let c=0;c<per;c++)o[(count+j/2)*per+c]=(o[pairs[j]*per+c]+o[pairs[j+1]*per+c])/2;return o;};
      const joints=x=>{const o=more(x,4),count=x.length/4;for(let j=0;j<pairs.length;j+=2)for(let c=0;c<4;c++)o[4*(count+j/2)+c]=o[4*pairs[j]+c];return o;};
      return {...part,numbers:q=>q===a.POSITION?p:q===a.NORMAL&&n?n:!pairs.length?was(q):q===part.indices?Uint32Array.from(r.tri[k]):q===a.JOINTS_0?joints(was(q)):[a._REGION0,a._REGION1,a.WEIGHTS_0].includes(q)?more(was(q),4):was(q)};})};
}
// Long hair lies on the clothes, so it must know where they are now.
function clothes(f,q){
  const out=new Map();for(const r of q.parts)if(r.net){
    const part=f.model.parts[r.part],{bind,share,p}=part,old=part.net.p,o=p.slice();for(let i=0;i<p.length/3;i++)for(let k=0;k<3;k++){const v=3*bind[3*i+k],w=share[4*i+k];for(let c=0;c<3;c++)o[3*i+c]+=w*(r.net[v+c]-old[v+c]);}
    out.set(r.part,o);
  }
  return out;
}
// The words form and sculpt that stand behind groom come before it: hair grows on the finished
// skin, wherever the statement was written.
const WEAR=new Set(['act','joint','face','skin','eyes','look','alive','groom','form','sculpt']);
function early(edits){
  const out=[];for(const e of edits){let at=out.length;if(e.kind==='form'||e.kind==='sculpt')for(let i=out.length-1;i>=0&&WEAR.has(out[i].kind);i--)if(out[i].kind==='groom')at=i;out.splice(at,0,e);}
  return out;
}
// Called when hair is to grow, and once more at the end of the film text.
function finish(who){if(!who||!(who.forms||who.strokes)||who.shaped)return;who.shaped=true;who.model=person(who.model,who.forms||{},who.strokes||[]);}
function pack(scene){
  const list=(scene.people||[]).map((p,i)=>[i,p.model.words]).filter(q=>q[1]);if(!list.length)return [];
  return [new Int32Array([0x444C554D,list.length]),...list.flatMap(([i,w])=>[new Int32Array([i,w.length]),w])];
}
module.exports={given,strokes,solid,person,early,finish,pack,figure,form:F,sculpt:S};
