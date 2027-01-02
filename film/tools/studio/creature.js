'use strict';
// creature("dog") … bone(…) … end_creature(): shapes of a film become one body with a skeleton. The
// body is written as a model file, and from there on it is posed and drawn like a person. Which
// bone moves which point is worked out by weigh.eid.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{Vector3,Matrix3,BufferGeometry,BufferAttribute}=require('three');
const SOFT=.75,bodies=new Map();let kept;
function kernel(){const text=fs.readFileSync(path.join(__dirname,'weigh.eid'),'utf8');if(kept?.text!==text)kept={text,c:require('../../../src/node').compileKernel(text,['weigh','piece','soften','paint'])};
  const x=new WebAssembly.Instance(new WebAssembly.Module(kept.c.wasm),{env:{past:()=>{throw Error('A creature has room for 600,000 points and 256 bones');},busy:()=>{}}}).exports;return {x,list:(n,T)=>new T(x.memory.buffer,kept.c.arrays[n].a,kept.c.arrays[n].n)};}
// Only shapes that reach each other can melt. Those that stand alone keep their own sharp form.
const touching=round=>list=>{const box=list.map(q=>{const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];for(let i=0;i<q.P.length;i++){const c=i%3;if(q.P[i]<b[c])b[c]=q.P[i];if(q.P[i]>b[c+3])b[c+3]=q.P[i];}return b;}),of=list.map((_,i)=>i),root=i=>{while(of[i]!==i)i=of[i];return i;};
  for(let i=0;i<list.length;i++)for(let j=0;j<i;j++)if([0,1,2].every(c=>box[i][c]-round/2<=box[j][c+3]&&box[j][c]-round/2<=box[i][c+3]))of[root(i)]=root(j);const out=new Map();list.forEach((q,i)=>{const r=root(i);if(!out.has(r))out.set(r,[]);out.get(r).push(q);});return [...out.values()];};
// objects: what was built since creature(). bones: [{name,a:[3],b:[3],up}]. Gives the file and where the body stands.
// strokes: [{bone, points: [[x,y,z]], radius, amount}], what the brush has painted.
function places(t){const p=String(t).trim().split(/\s+/).map(q=>q.split(',').map(Number));if(!t||p.some(q=>q.length!==3||!q.every(Number.isFinite)))throw Error('A stroke is a row of places such as "0,1,0 0.1,1,0"');if(p.length>1900)throw Error('This stroke is too long');return p;}
function grow(name,objects,bones,hold,molten,strokes=[]){
  let pieces=objects.map(o=>{const g=o.mesh,p=g.attributes?.position;if(!p||g.splats||o.strands)throw Error('A creature is made of solid shapes, such as ball, box, lathe and their kind');if(!g.attributes.normal)g.computeVertexNormals();
    const m=o.owner.matrix,n=new Matrix3().getNormalMatrix(m),v=new Vector3(),P=new Float32Array(3*p.count),N=new Float32Array(3*p.count);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m).toArray(P,3*i);v.fromBufferAttribute(g.attributes.normal,i).applyMatrix3(n).normalize().toArray(N,3*i);}
    const flip=m.determinant()<0,T=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);if(flip)for(let i=0;i<T.length;i+=3)[T[i],T[i+1]]=[T[i+1],T[i]];return {P,N,T,paint:o.paint};});
  // An editor builds the film again after every change. A body that is still the same is there at once.
  const hash=crypto.createHash('sha1').update(JSON.stringify([bones,hold,molten,strokes,pieces.map(q=>[q.paint,q.paint.finish,q.paint.stock?.kind])]));for(const q of pieces)for(const a of [q.P,q.N,q.T])hash.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));const key=hash.digest('hex'),had=bodies.get(key);if(had&&fs.existsSync(had.file))return had;
  // Shapes of the same paint become one skin. What has another paint, such as an eye, stays a piece of its own.
  if(molten){const coats=new Map();for(const q of pieces){const k=JSON.stringify(q.paint)+(q.paint.finish??'')+(q.paint.stock?.kind??'');if(!coats.has(k))coats.set(k,[]);coats.get(k).push(q);}pieces=[...coats.values()].flatMap(touching(molten.round)).map(list=>list.length>1?{...require('./melt').melt(list,molten.round,molten.fine),paint:list[0].paint,whole:true}:list[0]).map(q=>({...q,P:q.P.slice()}));}
  let low=Infinity,high=-Infinity,total=0;for(const q of pieces){total+=q.P.length/3;for(let i=1;i<q.P.length;i+=3){low=Math.min(low,q.P[i]);high=Math.max(high,q.P[i]);}}if(!(high>low))throw Error('A creature needs a body before its bones');
  // It stands on the lowest point, below its first bone. There it is moved and turned.
  const foot=[bones[0].a[0],low,bones[0].a[2]];for(const q of pieces)for(let i=0;i<q.P.length;i++)q.P[i]-=foot[i%3];
  const at=new Map(bones.map((b,i)=>[b.name,i])),n=bones.length,{x,list}=kernel(),point=list('point',Float32Array);if(3*total>point.length-3||n>256)throw Error('A creature has room for 600,000 points and 256 bones');
  const line=list('bone',Float64Array),kin=list('kin',Uint8Array),up=bones.map(b=>b.up?at.get(b.up):-1);bones.forEach((b,i)=>{line.set([...b.a,...b.b].map((v,k)=>v-foot[k%3]),6*i);for(let k=0;k<n;k++)kin[i*n+k]=i===k||up[i]===k||up[k]===i||up[i]>=0&&up[i]===up[k]?1:0;});
  let first=0;for(const q of pieces){const many=q.P.length/3;point.set(q.P,3*first);if(hold==='stiff')x.piece(first,first+many,n);else{x.weigh(first,first+many,n,SOFT);if(q.whole&&q.T.length<=3.6e6){list('side',Int32Array).set(q.T);x.soften(first,first+many,q.T.length/3,n,Math.min(90,Math.ceil((.05*(high-low)/q.cell)**2)));}}q.first=first;first+=many;}
  for(const q of strokes){const b=at.get(q.bone);if(b===undefined)throw Error('follow names a bone "'+q.bone+'" that is not there');list('path',Float64Array).set(q.points.flatMap(p=>p.map((v,k)=>v-foot[k])));x.paint(0,total0(pieces),b,q.points.length,q.radius,q.amount);}
  const who=list('who',Int32Array),share=list('share',Float32Array);
  // Every bone that has none below it gets a tip, so that an arm or a leg can be pulled at its end.
  const nodes=bones.map((b,i)=>({name:b.name,translation:b.a.map((v,k)=>v-(up[i]<0?foot[k]:bones[up[i]].a[k]))}));bones.forEach((b,i)=>{if(!up.includes(i))nodes.push({name:b.name+' tip',translation:b.b.map((v,k)=>v-b.a[k]),up:i});});
  nodes.forEach((m,i)=>{const u=m.up??up[i];delete m.up;if(u>=0)(nodes[u].children??=[]).push(i);});const heads=[...bones.map(b=>b.a),...bones.flatMap((b,i)=>up.includes(i)?[]:[b.b])].map(p=>p.map((v,k)=>v-foot[k]));
  const bin=[],views=[],accessors=[];let size=0;const put=(a,type,count,extra={})=>{const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength),pad=Buffer.alloc((4-b.length%4)%4);views.push({buffer:0,byteOffset:size,byteLength:b.length});bin.push(b,pad);size+=b.length+pad.length;accessors.push({bufferView:views.length-1,componentType:a instanceof Float32Array?5126:a instanceof Uint16Array?5123:5125,count,type,...extra});return accessors.length-1;};
  const back=put(Float32Array.from(heads.flatMap(p=>[1,0,0,0,0,1,0,0,0,0,1,0,-p[0],-p[1],-p[2],1])),'MAT4',nodes.length),joints=nodes.map((_,i)=>i),roots=nodes.map((_,i)=>i).filter(i=>i<n&&up[i]<0);
  const meshes=pieces.map((q,i)=>{const m=q.P.length/3,lo=[0,1,2].map(k=>{let v=Infinity;for(let j=k;j<q.P.length;j+=3)v=Math.min(v,q.P[j]);return v;}),hi=[0,1,2].map(k=>{let v=-Infinity;for(let j=k;j<q.P.length;j+=3)v=Math.max(v,q.P[j]);return v;});
    return {name:'piece'+i,primitives:[{attributes:{POSITION:put(q.P,'VEC3',m,{min:lo,max:hi}),NORMAL:put(q.N,'VEC3',m),JOINTS_0:put(Uint16Array.from(who.subarray(4*q.first,4*(q.first+m))),'VEC4',m),WEIGHTS_0:put(share.slice(4*q.first,4*(q.first+m)),'VEC4',m)},indices:put(q.T,'SCALAR',q.T.length),material:i}]};});
  const json={asset:{version:'2.0',generator:'EIDOLON'},extras:{creature:true,standing:high-low,sole:0},scene:0,scenes:[{nodes:[...roots,...meshes.map((_,i)=>nodes.length+i)]}],nodes:[...nodes,...meshes.map((m,i)=>({name:m.name,mesh:i,skin:0}))],meshes,skins:[{joints,inverseBindMatrices:back}],
    materials:pieces.map((q,i)=>({name:'paint'+i,pbrMetallicRoughness:{baseColorFactor:[...q.paint.slice(0,3).map(v=>Math.max(0,Math.min(1,v))),1],roughnessFactor:q.paint[3],metallicFactor:q.paint[4]}})),accessors,bufferViews:views,buffers:[{byteLength:size}]};
  let text=Buffer.from(JSON.stringify(json));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);const head=Buffer.alloc(20),mid=Buffer.alloc(8);head.writeUInt32LE(0x46546C67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+text.length+size,8);head.writeUInt32LE(text.length,12);head.writeUInt32LE(0x4E4F534A,16);mid.writeUInt32LE(size,0);mid.writeUInt32LE(0x004E4942,4);
  const all=Buffer.concat([head,text,mid,...bin]),dir=path.join(os.tmpdir(),'eidolon-kept','creatures'),file=path.join(dir,crypto.createHash('sha1').update(all).digest('hex').slice(0,24)+'.glb');
  // The same body has the same name, so it is written once. Another program may be reading it.
  if(!fs.existsSync(file)){fs.mkdirSync(dir,{recursive:true});const t=file+'.'+process.pid+'.part';fs.writeFileSync(t,all);try{fs.renameSync(t,file);}catch(e){fs.rmSync(t,{force:true});if(!fs.existsSync(file))throw e;}}
  const body={file,foot,height:high-low,parts:pieces.map(q=>({paint:q.paint,mesh:solid(q)}))};
  if(bodies.size>12)bodies.delete(bodies.keys().next().value);bodies.set(key,body);return body;
}
// The same pieces as they stand in the body, for a window that shows the film without the renderer.
function solid(q){const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(q.P,3));g.setAttribute('normal',new BufferAttribute(q.N,3));g.setIndex(new BufferAttribute(q.T,1));return g;}
const total0=list=>list.reduce((n,q)=>n+q.P.length/3,0);
module.exports={grow,places};
