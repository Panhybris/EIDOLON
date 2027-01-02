'use strict';
// One worker that turns the text of a film into a scene for the window, with the
// same builder that the film renderer uses. The window never waits for it, and
// the server may end it at any moment.
const {parentPort,workerData}=require('node:worker_threads'),path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const crypto=require('node:crypto');
const E=require('../../src/node'),B=require('../../film/tools/studio/build'),{sample,turned,pose}=require('../../film/tools/studio/packet');
const finish=require('../../film/tools/studio/finish'),L=require('./link')(E),Cut=require('../../film/tools/edit'),{render}=require('../../film/tools/compose');
const media=new Map(),shots=new Map();
const sent=new Set(workerData?.have||[]);let cache=E.createCompileCache(),last=null;
const inside=(root,f)=>{const r=path.relative(root,path.resolve(root,f));return r&&!r.startsWith('..')&&!path.isAbsolute(r);};
function shape(mesh,out){
  const p=mesh.attributes?.position;if(!p||mesh.splats)return null;
  if(!mesh.attributes.normal)mesh.computeVertexNormals();
  const n=mesh.attributes.normal,v=new Float32Array(p.count*6);
  for(let i=0;i<p.count;i++){const k=i*6;v[k]=p.getX(i);v[k+1]=p.getY(i);v[k+2]=p.getZ(i);v[k+3]=n.getX(i);v[k+4]=n.getY(i);v[k+5]=n.getZ(i);}
  const t=mesh.index?Uint32Array.from(mesh.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  const id=crypto.createHash('sha1').update(new Uint8Array(v.buffer)).update(new Uint8Array(t.buffer)).digest('hex').slice(0,20);
  // A shape that the window has already is not sent again.
  if(!sent.has(id)){sent.add(id);out.push({id,v,t});}
  return id;
}
// The sky of the film, small enough to be sent: 512 ways around, 128 from the top down to the horizon.
function heaven(h,out){
  // The film keeps it in half numbers: first all greens, then all blues, then all reds.
  const b=h.data,d=new Uint16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),v=new Float32Array(512*128*3),whole=q=>{const e=q>>10&31,m=q&1023;return (q>>15?-1:1)*(e===0?m*2**-24:e===31?65504:(1+m/1024)*2**(e-15));};
  for(let y=0;y<128;y++)for(let x=0;x<512;x++)for(let c=0;c<3;c++){let a=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++)a+=whole(d[[2,0,1][c]*2048*512+(y*4+j)*2048+x*4+i]);v[(y*512+x)*3+c]=a/16;}
  const id='sky'+crypto.createHash('sha1').update(new Uint8Array(v.buffer)).digest('hex').slice(0,18);if(!sent.has(id)){sent.add(id);out.push({id,v,t:new Uint32Array(0)});}return id;
}
// Where everything stands at a moment: the same sum that the film makes.
function places(scene,time){
  const m=new Float32Array(scene.objects.length*16);let base=null;
  scene.objects.forEach((o,i)=>{
    const a=o.owner;if(!o.child)base=a.keys.length?pose(...sample(a.keys,time,scene.curve)):a.matrix;
    const local=typeof o.local==='function'?o.local(base,time):o.local;
    m.set((local?base.clone().multiply(local):base).elements,i*16);
  });return m;
}
const site=d=>d?.site&&{s:d.site.s,line:d.site.line%1e6,file:d.site.file,kind:d.kind};
// A film of layers: pictures, shots, titles and sound, each with its time and its place.
function cut({file,text}){
  const t0=performance.now(),p=Cut.read(file,new Map(),1,{text,callSites:true,cache,media,shots,draft:true}),count=new Map();
  const one=(a,more)=>{const at=site(a.declaration),key=at?at.file+':'+at.s:'-',n=count.get(key)||0;count.set(key,n+1);return {at,n,kind:a.declaration.kind,values:a.declaration.values,start:a.at,long:a.d,keys:[],changes:a.changes.map(c=>({...site(c),values:c.values})),...more};};
  const things=p.layers.map(a=>one(a,{x:a.x,y:a.y,w:a.w??null,h:a.h??null,size:a.size??null,d:a.d,first:a.first,last:a.last,name:a.text??(a.file?path.basename(a.file):null),color:a.color?'#'+a.color.slice(2):null,text:a.text??null,stroke:a.stroke??0,opacity:a.opacity,fadeIn:a.fadeIn,fadeOut:a.fadeOut,shot:!!a.scene,follow:a.motion??null,moves:a.motion?'follows':a.keys.length?'keys':'still',path:a.keys.map(({t,x,y,smooth})=>({t,x,y,smooth})),keys:a.keys.map(k=>({...site(k.declaration),t:a.at+k.t,values:k.declaration.values}))}));
  const sounds=p.audio.map(a=>one(a,{sound:true,bus:a.bus,gain:a.gain,name:path.basename(a.file),moves:'still'}));
  const all=[...things,...sounds];for(const t of all)t.of=count.get(t.at?t.at.file+':'+t.at.s:'-');
  return {result:{cut:true,ms:Math.round(performance.now()-t0),film:{width:p.width,height:p.height,fps:p.fps,frames:p.frames},things:all,layers:things.length,grade:p.lut?path.basename(p.lut):null,shots:things.some(t=>t.shot),objects:[],lights:[],cameras:[]}};
}
// One moment of it, put together by the same tool that makes the film.
function picture({file,text,frame,wide}){
  const p=Cut.read(file,new Map(),1,{text,cache,media,shots}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-look-')),out=path.join(dir,'look.png');
  try{render(p,{frame:Math.max(0,Math.min(p.frames-1,frame|0)),codec:'png',out,wide});const b=fs.readFileSync(out);return {result:{},rows:new Uint8Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};}finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function film({file,text,time=0,root}){
  if(L.style(text)?.set==='edit')return cut({file,text});
  const t0=performance.now();let scene;
  const folder=path.dirname(file),read=q=>{const p=path.resolve(folder,q);return inside(root,p)&&fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;};
  scene=B.compile(file,new Map(),{text,callSites:true,draft:true,bald:true,cache,read});
  last=scene;const print={};finish(scene,print,'frame');const meshes=[],ids=new Map(),count=new Map(),owners=[];
  const objects=scene.objects.map((o,i)=>{
    // The window makes a land by itself, from the same steps.
    if(!ids.has(o.mesh))ids.set(o.mesh,o.owner.land?'land:'+crypto.createHash('sha1').update(JSON.stringify(o.owner.land.spec)).digest('hex'):shape(o.mesh,meshes));
    let w=owners.indexOf(o.owner);if(w<0)w=owners.push(o.owner)-1;
    return {owner:w,mesh:ids.get(o.mesh),paint:[...o.paint].slice(0,7),finish:o.paint.finish,stock:o.paint.stock?.kind,glass:o.paint.finish===13,...(o.unseen&&{unseen:true})};
  });
  const things=owners.map((a,i)=>{
    const d=a.declaration,at=site(d),key=at?at.file+':'+at.s:'made:'+(d?.kind||'');const n=count.get(key)||0;count.set(key,n+1);
    const first=scene.objects.findIndex(o=>o.owner===a),coat=scene.objects[first].paint;
    return {at,kind:d?.kind||'part',values:d?.values,n,paintAt:site(coat.declaration),paintValues:coat.declaration?.values,finishAt:site(coat.finishFrom),finishValues:coat.finishFrom?.values,
      keys:(a.keySources||[]).map((k,j)=>({...site(k),values:a.keys[j]})),changes:(a.changes||[]).filter(c=>c.kind!=='key').map(c=>({...site(c),values:c.values})),
      moves:a.body?'physics':a.keys.length?'keys':a.water||a.deform||a.buoy?'simulated':'still',person:null,...(a.land&&{land:a.land.spec}),...(a.stand&&{stands:true})};
  });
  const SOLID=new Set(['box','ball','ring','lathe','plate','crag','facet','globe','meteor','cove']);
  owners.forEach((a,i)=>{const own=scene.objects.filter(o=>o.owner===a);if(own.length===1&&SOLID.has(a.declaration?.kind)&&things[i].at&&!a.body&&!a.buoy&&!a.deform&&!a.water&&!own[0].strands)things[i].clay=shape(a.unshaped||own[0].mesh,meshes);});
  for(const p of scene.people||[]){const w=owners.indexOf(p.objects[0].owner);if(w>=0)things[w].person=p.creature?{creature:p.creature,height:p.height,foot:p.foot}:{file:path.relative(root,path.resolve(folder,p.file)).replaceAll('\\','/'),height:p.height};}
  for(const t of things)t.of=count.get(t.at?t.at.file+':'+t.at.s:'made:'+t.kind);
  const zones=[...(scene.darks||[]).map(d=>({what:'darkness',at:site(d.declaration),values:d.declaration.values,box:[d.x,d.y,d.z,d.radius,d.radius,d.radius],round:true})),...(scene.fogs||[]).map(f=>({what:'fog',at:site(f.declaration),values:f.declaration.values,box:[f.x,f.y,f.z,f.width/2,f.height/2,f.depth/2],color:f.color}))];
  const answer={result:{ms:Math.round(performance.now()-t0),film:{width:scene.width,height:scene.height,fps:scene.fps,frames:scene.frames,spp:scene.spp,curve:scene.curve,sky:scene.sky,exposure:scene.exposure,bloom:scene.bloom,style:scene.style,print,horizon:scene.horizon?{id:heaven(scene.horizon,meshes),rotation:scene.horizon.rotation,gain:scene.horizon.gain,sea:things.some(t=>t.kind==='sea')}:null},
    objects,things,zones,lights:scene.lights.map((l,i)=>({v:[...l],axes:l.axes,at:site(scene.lightFrom?.[i]),kind:scene.lightFrom?.[i]?.kind,values:scene.lightFrom?.[i]?.values,changes:(l.changes||[]).map(c=>({...site(c),values:c.values}))})),
    cameras:scene.cameras.map((c,i)=>({v:c,at:site(scene.cameraFrom?.[i]),kind:scene.cameraFrom?.[i]?.kind,values:scene.cameraFrom?.[i]?.values})),places:places(scene,time),camera:scene.cameras.length?sample(scene.cameras,time,scene.curve):null,meshes:meshes.map(m=>m.id),
    heavy:things.some(t=>t.moves==='physics'||t.moves==='simulated')||!!scene.walls},meshes};
  return answer;
}
// All movement of the film, worked out once by the writer of the film itself, so
// that the window plays exactly what the finished film shows, physics as well.
// The same file, out, is what the film renderer draws its live pictures from.
async function motion({file,text,root,out,most=200e6}){
  const folder=path.dirname(file),read=q=>{const p=path.resolve(folder,q);return inside(root,p)&&fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;};
  // A film without a camera is drawn all the same. Its light is already there to be looked at.
  const scene=B.compile(file,new Map(),{text,callSites:true,cache,read,draft:true});if(!scene.cameras.length)scene.cameras.push([0,3.2,2.1,4.6,0,.5,0,40,5,0]);const before=scene.objects.length,owners=[...new Set(scene.objects.map(o=>o.owner))],print={};
  finish(scene,print,'frame');await B.bake(scene,out);
  const live={settings:finish.settings(print),samples:print.samples??1,shutter:print.shutter??0,spp:scene.spp};
  // A wall that broke is now made of pieces. They replace its blocks for as long as the film plays.
  const count=scene.objects.length,width=9+count*12,meshes=[],ids=new Map(),head={frames:scene.frames,fps:scene.fps,width,count,live};if(scene.frames*width*4>most)return {result:head};
  if(scene.walls||count!==before)head.pieces=scene.objects.map(o=>{if(!ids.has(o.mesh))ids.set(o.mesh,shape(o.mesh,meshes));return {owner:Math.max(0,owners.indexOf(o.owner.line?o.owner.line.at(-1):o.owner)),mesh:ids.get(o.mesh),paint:[...o.paint].slice(0,7),finish:o.paint.finish,glass:o.paint.finish===13};});
  // Only the rows of numbers are read back: first the head, then each shape is skipped.
  const fd=fs.openSync(out,'r');
  try{
    const some=(at,n)=>{const b=Buffer.alloc(n*4);fs.readSync(fd,b,0,n*4,at*4);return b;},u=b=>new Uint32Array(b.buffer,b.byteOffset,b.length/4),top=u(some(0,10));let p=10+5+7*top[7];
    for(let i=0;i<top[5];i++){const [v,t]=u(some(p,2));p+=2+v*6+t*3;}
    p+=top[6]*8;const rows=new Float32Array(scene.frames*width);fs.readSync(fd,new Uint8Array(rows.buffer),0,rows.byteLength,p*4);
    return {result:head,rows,meshes};
  }finally{fs.closeSync(fd);}
}
function trouble(e,text){
  if(e.code==='ENOENT'&&e.path&&!/^(node|ffmpeg|ffprobe)/.test(e.path))e=Object.assign(Error('The file '+path.basename(e.path)+' is missing beside the film'),{site:e.site,hint:'Some films bring a model or a picture that is made first. The first lines of the film say how'});
  if(/^Missing file/.test(e.message)&&!e.hint)e.hint='Some films bring a picture or a film that is made first. The first lines of the film say how';
  const whole=text||'',line=e.site?e.site.line%1e6:typeof e.line==='number'?e.line:0;let s=e.site?e.site.s:e.s,end=e.e;
  if(!Number.isInteger(s)||s<0||s>whole.length||e.lib||e.file){const rows=whole.split('\n');s=rows.slice(0,Math.max(0,line-1)).join('\n').length+(line>1?1:0);end=s+(rows[line-1]?.length||1);}
  if(e.site&&!e.site.file){const m=/^[\w]+/.exec(whole.slice(s));end=s+(m?m[0].length:1);}
  return {message:String(e.plain||e.message),hint:e.hint||'',s,e:Math.max(s+1,end||s+1),line,file:e.site?.file||e.file||e.lib||''};
}
parentPort.on('message',async m=>{
  try{
    // Strokes that are not saved yet count as well.
    const {given}=require('../../film/tools/studio/shape');given.clear();for(const [k,v] of Object.entries(m.beside||{}))given.set(path.resolve(m.root,k),v);
    if(m.job==='forget'){sent.clear();return parentPort.postMessage({id:m.id,result:{}});}
    if(m.job==='length'){const how=L.style(m.text);if(how?.set!=='film')throw Error('This file is no 3D shot');const c=B.compile(m.file,new Map(),{text:m.text,cache,draft:true});return parentPort.postMessage({id:m.id,result:{long:c.frames/c.fps,width:c.width,height:c.height,shot:true}});}
    // What the lines of the film say about a person's bones: at one moment for all, and for one bone over the whole film.
    if(m.job==='turns'){const who=last?.people?.[m.person];if(!who)return parentPort.postMessage({id:m.id,result:{now:{}}});const now={};for(const [n,k] of who.turns)now[n]=turned(k,m.time);const k=m.joint&&who.turns.get(m.joint);return parentPort.postMessage({id:m.id,result:{now,...(k&&{track:Array.from({length:last.frames},(_,f)=>turned(k,f/last.fps).map(v=>Math.round(v*100)/100))})}});}
    // How much each point of a creature follows one bone, piece after piece, in the order of their corners.
    if(m.job==='shares'){const who=last?.people?.[m.person];if(!who?.creature)return parentPort.postMessage({id:m.id,result:{none:true}});const b=who.model.joints.indexOf(m.bone),out=who.model.parts.map(p=>{const j=p.numbers(p.attributes.JOINTS_0),w=p.numbers(p.attributes.WEIGHTS_0),a=new Float32Array(j.length/4);for(let i=0;i<a.length;i++)for(let c=0;c<4;c++)if(j[4*i+c]===b)a[i]+=w[4*i+c];return Array.from(a,v=>Math.round(v*255));});return parentPort.postMessage({id:m.id,result:{parts:out}});}
    if(m.job==='places')return parentPort.postMessage({id:m.id,result:{places:last?places(last,m.time):null,camera:last?.cameras.length?sample(last.cameras,m.time,last.curve):null}});
    const r=m.job==='motion'?await motion(m):m.job==='picture'?picture(m):film(m),move=[...(r.meshes||[]).flatMap(q=>[q.v.buffer,q.t.buffer]),...(r.rows?[r.rows.buffer]:[])];
    parentPort.postMessage({id:m.id,...r},move);
  }catch(e){if(e.code===undefined&&!(e instanceof Error))e=Error(String(e));parentPort.postMessage({id:m.id,error:trouble(e,m.text)});}
});
