'use strict';
// Panstudio, the window of EIDOLON. A small server on this computer only. It holds the files of one
// project, builds films in workers, and calls the film renderer for true pictures.
//   eid panstudio FOLDER|FILE.eid [--port 8140] [--no-window]
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),os=require('node:os');
const {Worker}=require('node:worker_threads'),{spawn}=require('node:child_process');
const ROOT=path.join(__dirname,'../..'),THREE=path.join(ROOT,'film/tools/studio/node_modules/three');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.glb':'model/gltf-binary','.png':'image/png','.svg':'image/svg+xml'};
const hash=t=>crypto.createHash('sha1').update(t).digest('hex').slice(0,16);
const EMPTY=(name,kind='film',picture)=>kind==='photo'?`// ${name}. Each line is one edit. The picture itself is never changed.
photo "${name}" {
  open("${picture||'picture.jpg'}")
  export("${(picture||'picture').replace(/\.\w+$/,'')}-edited.jpg")
}
`:kind==='edit'?`// ${name}. Layers in the order in which they are painted. Times in seconds, places in points.
edit "${name}" 6s at 30 size 1920x1080 {
  card(#141a22,0,6, 0,0,1920,1080)
  title("${name}",0.5,5, 190,470,120,#f2ede2)
  fade(0.5,0.5)
}
`:`// ${name}. Lengths are metres, up is y.
film "${name}" 4s {
  sky(#2b3440)
  lens(0, 2.6,1.7,4.2, 0,0.5,0, 40,4.9,5.6)
  area(-2.4,3.2,2.2, 0,0.4,0, 1.4,1.8, 30,25,20)
  paint(#8d8f92, 0.8)
  box(0,-0.05,0, 9,0.1,9)
  paint(#c65a33, 0.35)
  ball(0,0.5,0, 0.5)
}
`;
// A worker that can be ended. Work that nobody waits for any more is thrown away.
class Crew{
  constructor(program='work.js'){this.program=program;this.n=0;this.wait=new Map();this.meshes=new Map();}
  start(){
    const w=this.w=new Worker(path.join(__dirname,this.program),{resourceLimits:{maxOldGenerationSizeMb:2048},workerData:{have:[...this.meshes.keys()]}});
    w.on('message',m=>{for(const q of m.meshes||[])this.meshes.set(q.id,q);const t=this.wait.get(m.id);this.wait.delete(m.id);if(!t)return;clearTimeout(t.timer);if(m.error)t.no(Object.assign(Error(m.error.message),{trouble:m.error}));else t.yes(m);});
    const gone=()=>{if(this.w===w)this.w=null;for(const [id,t] of this.wait)if(t.w===w){this.wait.delete(id);clearTimeout(t.timer);t.no(Object.assign(Error('Stopped'),{stopped:true}));}};
    w.on('error',gone);w.on('exit',gone);return w;
  }
  ask(m,limit=20000){return new Promise((yes,no)=>{const w=this.w||this.start(),id=++this.n,timer=setTimeout(()=>{this.stop();no(Object.assign(Error('This took longer than '+limit/1000+' seconds and was stopped'),{trouble:{message:'This took longer than '+limit/1000+' seconds and was stopped',hint:'Look for a loop that never ends, or a very large number of objects',s:0,e:1,line:1}}));},limit);this.wait.set(id,{yes,no,w,timer});w.postMessage({...m,id});});}
  stop(){const w=this.w;this.w=null;w?.terminate();}
}
// The film renderer as it stands open beside the window. It holds one film and answers with true
// pictures of it. Questions wait in line there, so only one picture at a time is asked for.
class Room{
  constructor(tell){this.tell=tell;this.wait=new Map();this.n=0;this.film=0;this.parts=[];this.have=0;this.need=16;}
  start(){
    const exe=path.join(ROOT,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));if(!fs.existsSync(exe))throw Error('The film renderer is not built yet. Run: node tools/build-studio.js');
    const c=this.child=spawn(exe,['room'],{windowsHide:true,stdio:['pipe','pipe','pipe']});this.parts=[];this.have=0;this.top=null;this.said='';
    c.stdout.on('data',d=>{if(this.child===c){this.parts.push(d);this.have+=d.length;this.read();}});c.stderr.on('data',d=>{this.said=(this.said+d).slice(-1500);});c.stdin.on('error',()=>{});
    const gone=()=>{if(this.child!==c)return;this.child=null;this.film=0;for(const t of this.wait.values())t.no(Error('The film renderer stopped. '+this.said.trim().split('\n').at(-1)));this.wait.clear();};c.on('error',gone);c.on('exit',gone);
  }
  take(n){const b=Buffer.concat(this.parts),a=b.subarray(0,n);this.parts=n<b.length?[b.subarray(n)]:[];this.have-=n;return a;}
  read(){for(;;){if(!this.top){if(this.have<16)return;const b=this.take(16);this.top={id:b.readInt32LE(0),width:b.readInt32LE(4),height:b.readInt32LE(8),size:b.readInt32LE(12)};}
    const t=this.top;if(this.have<t.size)return;const data=this.take(t.size);this.top=null;if(!t.id){this.card=data.toString();continue;}
    const w=this.wait.get(t.id);this.wait.delete(t.id);if(!w)continue;if(t.width===-2)w.yes(null);else if(t.width<0)w.no(Error(data.toString()));else w.yes({...t,data});}}
  ask(q){return new Promise((yes,no)=>{try{if(!this.child)this.start();}catch(e){return no(e);}const id=++this.n;this.wait.set(id,{yes,no});this.child.stdin.write(JSON.stringify({id,...q})+'\n');});}
  // A film is taken over. Its file is thrown away when the next one has come, because the renderer reads from it.
  async load(file,settings,film){const old=this.file;this.file=file;this.settings=settings;this.coming=film;try{await this.ask({load:file,settings});if(this.coming===film)this.film=film;}catch(e){if(this.coming===film)this.why=e.message;throw e;}finally{if(old&&old!==file)fs.rmSync(old,{force:true});}}
  async look(film,q){if(film!==this.film&&!(this.coming===film&&this.child))return null;
    // The renderer may have stopped, for example when the card was needed elsewhere. It is started again once.
    try{return await this.ask(q);}catch(e){if(this.child||!this.file)throw e;await this.load(this.file,this.settings,film);return this.ask(q);}}
  stop(){const c=this.child;this.child=null;c?.stdin.end('\n');setTimeout(()=>c?.kill(),300).unref();}
}
function project(target){
  const full=path.resolve(target||'.');let root,main;
  if(fs.existsSync(full)&&fs.statSync(full).isFile()){root=path.dirname(full);main=path.basename(full);}
  else{root=full;if(!fs.existsSync(root)){if(path.extname(root)==='.eid')throw Error('There is no file '+root+'. Use eid new light '+path.basename(root));fs.mkdirSync(root,{recursive:true});}
    const all=fs.readdirSync(root).filter(f=>f.endsWith('.eid'));main=all.includes('main.eid')?'main.eid':all[0];
    if(!main){main='main.eid';fs.writeFileSync(path.join(root,main),EMPTY(path.basename(root)));}}
  return {root,main};
}
function open(target,{port=8140}={}){
  const {root,main}=project(target),token=crypto.randomBytes(18).toString('hex'),safe=path.join(root,'.eidolon');
  const view=new Crew(),move=new Crew(),dark=new Crew('darkroom.js'),packets=fs.mkdtempSync(path.join(os.tmpdir(),'eid-room-'));let films=0;
  const stills=new Map(),listeners=new Set(),mine=new Map();let builds=0;
  // Only files of this project. A link that leads out of it does not count.
  const inside=f=>{if(typeof f!=='string'||!f||f.includes('\0'))throw Object.assign(Error('Name a file'),{status:400});const p=path.resolve(root,f),r=path.relative(root,p);if(!r||r.startsWith('..')||path.isAbsolute(r))throw Object.assign(Error('This file is outside the project'),{status:403});
    if(fs.existsSync(p)){const q=path.relative(fs.realpathSync(root),fs.realpathSync(p));if(q.startsWith('..')||path.isAbsolute(q))throw Object.assign(Error('This file is outside the project'),{status:403});}return p;};
  const tree=()=>{const out=[];const walk=(d,deep)=>{if(deep>6||out.length>2000)return;for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name.startsWith('.')||e.name==='node_modules')continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,deep+1);else if(/\.(eid|ink|sculpt|strokes|glb|gltf|png|jpg|jpeg|webp|tif|tiff|exr|eidmat|wav|mp3|flac|ogg|mp4|mkv|mov|webm|cube|json)$/i.test(e.name))out.push(path.relative(root,p).replaceAll('\\','/'));}};walk(root,0);return out.sort();};
  const tell=m=>{for(const r of listeners)r.write('data: '+JSON.stringify(m)+'\n\n');};
  const body=(q,most=8e6)=>new Promise((yes,no)=>{const p=[];let n=0;q.on('data',c=>{n+=c.length;if(n>most){no(Object.assign(Error('Too much at once'),{status:413}));q.destroy();}else p.push(c);});q.on('end',()=>{try{yes(JSON.parse(Buffer.concat(p).toString('utf8')||'{}'));}catch{no(Object.assign(Error('Not readable'),{status:400}));}});q.on('error',no);});
  // Another program changed a file: the window is told and decides with its user.
  let watch=null,due=null;try{watch=fs.watch(root,{recursive:process.platform!=='linux'},(_,f)=>{if(!f||f.startsWith('.eidolon'))return;const n=f.replaceAll('\\','/');clearTimeout(due);due=setTimeout(()=>{if(n.endsWith('.eid')){try{const t=fs.readFileSync(inside(n),'utf8');if(mine.get(n)!==hash(t))tell({kind:'changed',path:n,base:hash(t)});}catch{tell({kind:'changed',path:n,base:null});}}else tell({kind:'files'});},120);});watch.on('error',()=>{});}catch{}
  const room=new Room(),L=require('./link')(require('../../src/node')),isPhoto=t=>L.style(t)?.set==='photo';
  const api={
    // A view of the photo: any part of it, at any size, up to any edit.
    'POST develop':async(q,u,s)=>{const {job,...m}=await body(q);if(!['view','mask','point','histogram'].includes(job))throw Object.assign(Error('Unknown question'),{status:400});let r;try{r=await dark.ask({...m,job},120000);}catch(e){if(e.trouble?.stopped)return {old:true};if(e.trouble)return {trouble:e.trouble};throw e;}
      if(!r.rows)return r.result;s.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Size':r.result.width+'x'+r.result.height,'X-Took':(r.result.ms||0).toFixed(1)});s.end(Buffer.from(r.rows.buffer));return null;},
    'GET project':async()=>({name:path.basename(root),root,main,files:tree()}),
    'GET file':async(q,u)=>{const f=u.searchParams.get('path'),t=fs.readFileSync(inside(f),'utf8');mine.set(f,hash(t));let kept=null;const r=path.join(safe,hash(f)+'.json');if(fs.existsSync(r))try{kept=JSON.parse(fs.readFileSync(r,'utf8'));if(kept.text===t)kept=null;}catch{}return {text:t,base:hash(t),kept};},
    'POST save':async q=>{const {path:f,text,base,force}=await body(q);if(!/\.(eid|sculpt)$/i.test(f||'')||typeof text!=='string')throw Object.assign(Error('Panstudio writes .eid files and the files of strokes'),{status:400});const p=inside(f);
      const now=fs.existsSync(p)?hash(fs.readFileSync(p,'utf8')):null;if(now&&base!==now&&!force)throw Object.assign(Error('Another program changed this file'),{status:409});
      // Written whole beside it first, so a crash can never leave half a file.
      fs.mkdirSync(path.dirname(p),{recursive:true});const t=p+'.saving';mine.set(f,hash(text));fs.writeFileSync(t,text);fs.renameSync(t,p);fs.rmSync(path.join(safe,hash(f)+'.json'),{force:true});return {base:hash(text)};},
    'POST new':async q=>{const {path:f,title,kind,picture}=await body(q);if(!/^[\w ./-]+\.eid$/.test(f||''))throw Object.assign(Error('Use letters, numbers, spaces and - for the name'),{status:400});const p=inside(f);if(fs.existsSync(p))throw Object.assign(Error('There is a file with this name already'),{status:409});fs.mkdirSync(path.dirname(p),{recursive:true});const t=EMPTY(String(title||'Film').replace(/["\n\r]/g,'').slice(0,80),kind,String(picture||'').replace(/["\n\r]/g,''));mine.set(f,hash(t));fs.writeFileSync(p,t);return {};},
    // One of the two people that come with EIDOLON, laid beside the film. The file is large, so it is linked where that is possible.
    'POST person':async q=>{const {path:f,who}=await body(q);if(!['woman','man'].includes(who))throw Object.assign(Error('Choose woman or man'),{status:400});const at=path.join(path.dirname(inside(f)),who+'.glb');if(!fs.existsSync(at)){const from=path.join(ROOT,'film/people',who+'.glb');if(!fs.existsSync(from))throw Object.assign(Error('The people are not built yet. docs/PEOPLE.md says how: one command, about 45 seconds'),{status:409});try{fs.linkSync(from,at);}catch{fs.copyFileSync(from,at);}}return {file:who+'.glb'};},
    'POST keep':async q=>{const {path:f,text,beside}=await body(q,64e6);inside(f);if(!fs.existsSync(safe)){fs.mkdirSync(safe,{recursive:true});fs.writeFileSync(path.join(safe,'.gitignore'),'*\n');}fs.writeFileSync(path.join(safe,hash(f)+'.json'),JSON.stringify({text,beside,when:Date.now()}));return {};},
    'POST build':async q=>{const {path:f,text,time,beside}=await body(q,64e6),n=++builds;if(isPhoto(text))try{return {n,...(await dark.ask({job:'photo',file:inside(f),text},60000)).result};}catch(e){if(e.trouble)return {n,trouble:e.trouble};throw e;}
      try{const r=await view.ask({job:'film',file:inside(f),text,time,root,beside});return {n,...r.result,...(r.result.places&&{places:Buffer.from(r.result.places.buffer,r.result.places.byteOffset,r.result.places.byteLength).toString('base64')})};}catch(e){if(e.trouble)return {n,trouble:e.trouble};throw e;}},
    // The skeleton: the program that works it out, where the renderer has the bones, and what the code says about them.
    'GET rig':async()=>{const k=require('../../film/tools/studio/rig').kernel();return {wasm:Buffer.from(k.wasm).toString('base64'),lists:k.lists};},
    'POST bones':async q=>{const {film,frame,person}=await body(q),r=await room.look(film,{frame:frame|0,bones:person|0});return r?JSON.parse(r.data.toString('utf8')):{old:true};},
    'POST turns':async q=>{const {person,time,joint}=await body(q);return (await view.ask({job:'turns',person:person|0,time:+time||0,joint:typeof joint==='string'?joint:null})).result;},
    'POST shares':async q=>{const {person,bone}=await body(q);return (await view.ask({job:'shares',person:person|0,bone:String(bone||'')})).result;},
    'POST places':async q=>{const {time}=await body(q),r=await view.ask({job:'places',time});return {camera:r.result.camera,places:r.result.places&&Buffer.from(r.result.places.buffer,r.result.places.byteOffset,r.result.places.byteLength).toString('base64')};},
    // Only the newest text counts. What is still being worked out for an older one is ended.
    'POST motion':async(q,u,s)=>{const {path:f,text,beside}=await body(q,64e6);if(move.wait.size)move.stop();const film=++films,out=path.join(packets,film+'.eid3');try{const r=await move.ask({job:'motion',file:inside(f),text,root,out,beside},900000),{live,...head}=r.result;
      // The film renderer takes the same file over. It answers the window as soon as it has it.
      head.live={film,samples:live.samples,shutter:live.shutter,spp:live.spp};room.load(out,live.settings,film).catch(e=>tell({kind:'room',film,why:e.message}));
      // First what moves, when that is not the scene as it was built, then the numbers.
      const t=Buffer.from(JSON.stringify(head)),fill=Buffer.alloc((4-t.length%4)%4,32),n=Buffer.alloc(4);n.writeUInt32LE(t.length+fill.length);
      s.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'});s.write(n);s.write(t);s.write(fill);s.end(r.rows?Buffer.from(r.rows.buffer):undefined);return null;}catch(e){fs.rmSync(out,{force:true});if(e.trouble)return {trouble:e.trouble};if(e.stopped)return {stopped:true};throw e;}},
    // One true picture of the film that the renderer holds, from its camera or from any place.
    'POST look':async(q,u,s)=>{const {film,frame,width,height,spp,samples,shutter,...held}=await body(q,64e6),hand={};for(const k of ['rest','hair','stiff'])if(Number.isInteger(held[k]))hand[k]=held[k];for(const k of ['eye','move','light','paint','air','clay','mould'])if(Array.isArray(held[k])&&held[k].length)hand[k]=held[k];if(Array.isArray(held.bend)&&held.bend.length)hand.bend=held.bend.filter(b=>Array.isArray(b)&&b.length===5&&typeof b[1]==='string');
      const t0=performance.now(),r=await room.look(film,{frame:frame|0,width:width|0,height:height|0,spp:spp|0,samples:samples|0,shutter:+shutter||0,...hand});if(!r)return {old:true};
      s.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Size':r.width+'x'+r.height,'X-Took':(performance.now()-t0).toFixed(1),'X-Card':encodeURIComponent(room.card||'')});s.end(r.data);return null;},
    'POST picture':async(q,u,s)=>{const {path:f,text,frame,wide}=await body(q),r=await move.ask({job:'picture',file:inside(f),text,frame,wide:Math.max(64,Math.min(3840,wide|0))},60000).catch(e=>{if(e.trouble)return {trouble:e.trouble};if(e.stopped)return {stopped:true};throw e;});if(!r.rows)return r;s.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});s.end(Buffer.from(r.rows.buffer));return null;},
    // A true picture, or a quick film of all layers with sound. The renderer runs by itself and can be ended.
    'POST still':async q=>{const {path:f,text,frame,width,height,spp,film,cut}=await body(q),id=crypto.randomBytes(6).toString('hex'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-still-')),src=path.join(dir,'text.eid'),out=path.join(dir,film?'film.webm':'still.png');const size=n=>Math.max(64,Math.min(3840,Math.round(n/2)*2)),at=String(Math.max(0,frame|0)),tool=path.join(ROOT,'tools/eid.js');
      fs.writeFileSync(src,text);for(const j of stills.values())if(j.child){j.state='ended';stop(j.child);}
      const args=film?[tool,'film','render',inside(f),'--text',src,'--wide',String(size(width)),'--out',out]:cut?[tool,'film','frame',inside(f),'--text',src,'--frame',at,'--out',out]:[tool,'studio','frame',inside(f),'--text',src,'--frame',at,'--size',size(width)+'x'+size(height),'--spp',String(Math.max(1,Math.min(1024,spp|0))),'--out',out];
      const child=spawn(process.execPath,args,{windowsHide:true}),job={child,dir,out,type:film?'video/webm':'image/png',started:Date.now(),state:'running',said:''};
      stills.set(id,job);const hear=c=>{job.said=(job.said+c).slice(-2000);};child.stdout.on('data',hear);child.stderr.on('data',hear);
      child.on('exit',c=>{job.child=null;job.state=c===0&&fs.existsSync(out)?'done':job.state==='ended'?'ended':'failed';if(job.state==='done')job.png=fs.readFileSync(out);fs.rmSync(dir,{recursive:true,force:true});tell({kind:'still',id,film:!!film,state:job.state,ms:Date.now()-job.started,said:job.state==='failed'?job.said.trim().split('\n').at(-1):''});setTimeout(()=>stills.delete(id),120000).unref();});
      return {id};},
    'POST endstill':async q=>{const {id}=await body(q),j=stills.get(id);if(j?.child){j.state='ended';stop(j.child);}return {};},
    // Finished films go into the project, one after another. Their pictures are counted while they are made.
    'POST make':async q=>{const {path:f,text,cut,frames,size,spp,codec='h264',still,photo}=await body(q);inside(f);if(photo){const job={id:crypto.randomBytes(6).toString('hex'),file:f,text,cut:true,tool:'photo',way:'render',more:typeof photo==='string'?['--export',photo]:[],frames:0,out:null,name:'The pictures of '+path.basename(f),state:'waiting',done:0,ms:0,said:''};queue.push(job);next();return {id:job.id,name:job.name};}
      if(!['h264','hevc','ffv1','png','exr'].includes(codec))throw Object.assign(Error('This kind of film is not known'),{status:400});
      const even=n=>Math.max(16,Math.min(8192,Math.round(n/2)*2)),end=still!==undefined?(codec==='exr'?'.exr':'.png'):{h264:'.mp4',hevc:'.mp4',ffv1:'.mkv'}[codec]||'',dir=path.join(root,'renders');fs.mkdirSync(dir,{recursive:true});const name=path.basename(f,'.eid')+(still!==undefined?'-'+String(still).padStart(4,'0'):'');let n=1,out;do out=path.join(dir,name+(n>1?'-'+n:'')+end);while((fs.existsSync(out)||queue.some(j=>j.out===out&&j.state!=='failed'&&j.state!=='ended'))&&++n);
      const more=[];if(Array.isArray(size)&&!cut)more.push('--size',even(size[0])+'x'+even(size[1]));if(spp&&!cut)more.push('--spp',String(Math.max(1,Math.min(4096,spp|0))));if(still!==undefined)more.push('--frame',String(Math.max(0,still|0)));else if(codec!=='h264'&&!(cut&&codec==='ffv1'))more.push('--codec',codec);
      const way=still!==undefined?'frame':cut&&(codec==='png'||codec==='exr')?'sequence':'render',job={id:crypto.randomBytes(6).toString('hex'),file:f,text,cut:!!cut,way,more,frames:still!==undefined?1:frames|0,out,name:path.relative(root,out).replaceAll('\\','/'),state:'waiting',done:0,ms:0,said:''};queue.push(job);if(queue.length>50)queue.splice(0,queue.findIndex(j=>j.state==='waiting'||j.state==='running')||1);next();return {id:job.id,name:job.name};},
    'POST endmake':async q=>{const {id}=await body(q),j=queue.find(j=>j.id===id);if(j?.state==='waiting')j.state='ended';else if(j?.child){j.state='ended';stop(j.child);}report();return {};},
    'GET queue':async()=>({queue:queue.map(plain)}),
    // How long a picture, a film or a sound is, before it is laid on the timeline.
    'GET probe':async(q,u)=>{const f=inside(u.searchParams.get('path')||'');if(/\.eid$/i.test(f))return (await move.ask({job:'length',file:f,text:fs.readFileSync(f,'utf8'),root},60000)).result;const d=require('../../film/tools/edit').probe(f),v=d.streams.find(a=>a.codec_type==='video'),a=d.streams.find(a=>a.codec_type==='audio'),n=Number(v?.duration??a?.duration??d.format.duration);return {width:v?.width||0,height:v?.height||0,sound:!!a,long:/_pipe$|^image2$/.test(d.format.format_name)||!Number.isFinite(n)?0:n};},
    'GET events':async(q,u,s)=>{s.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store',Connection:'keep-alive'});s.write(': hello\n\n');listeners.add(s);q.on('close',()=>listeners.delete(s));return null;}
  };
  const queue=[],plain=({id,file,name,state,done,frames,ms,said,tool})=>({id,file,name,state,done,frames,ms,said,...(tool==='photo'&&{photo:true})}),report=()=>tell({kind:'queue',queue:queue.map(plain)});
  const count=d=>{let n=0;const walk=(p,deep)=>{for(const e of fs.readdirSync(p,{withFileTypes:true}))if(e.isDirectory()){if(deep<3)walk(path.join(p,e.name),deep+1);}else if(/^\d{6}\.(png|exr)$/.test(e.name))n++;};try{walk(d,0);}catch{}return n;};
  function next(){
    if(queue.some(j=>j.state==='running'))return report();const j=queue.find(j=>j.state==='waiting');if(!j)return report();
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-make-')),src=path.join(dir,'text.eid'),t0=Date.now();fs.writeFileSync(src,j.text);j.state='running';
    const child=j.child=spawn(process.execPath,[path.join(ROOT,'tools/eid.js'),j.tool||(j.cut?'film':'studio'),j.way,inside(j.file),'--text',src,...j.more,...(j.out?['--out',j.out]:[])],{windowsHide:true,env:{...process.env,TMP:dir,TEMP:dir,TMPDIR:dir}}),hear=c=>{j.said=(j.said+c).slice(-2000);};child.stdout.on('data',hear);child.stderr.on('data',hear);
    const watch=setInterval(()=>{j.done=Math.max(j.done,count(dir));j.ms=Date.now()-t0;report();},700);
    child.on('exit',c=>{clearInterval(watch);j.child=null;j.ms=Date.now()-t0;if(j.state!=='ended')j.state=c===0&&(!j.out||fs.existsSync(j.out))?'done':'failed';if(j.out&&j.state!=='done')fs.rmSync(j.out,{recursive:true,force:true});j.said=j.state==='failed'?j.said.trim().split('\n').at(-1):'';j.text='';setTimeout(()=>fs.rmSync(dir,{recursive:true,force:true}),300);next();});report();
  }
  const stop=child=>{if(process.platform==='win32')spawn('taskkill',['/pid',String(child.pid),'/t','/f'],{windowsHide:true});else child.kill();};
  const give=(s,p,more={})=>{const b=fs.readFileSync(p);s.writeHead(200,{'Content-Type':TYPES[path.extname(p).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache',...more});s.end(b);};
  const server=http.createServer(async(q,s)=>{
    try{
      const host=String(q.headers.host||''),u=new URL(q.url,'http://127.0.0.1');
      // Another page in the browser may not talk to Panstudio, whatever name it uses.
      if(!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))throw Object.assign(Error('Only from this computer'),{status:403});
      if(q.headers.origin&&q.headers.origin!=='http://'+host)throw Object.assign(Error('Only from Panstudio'),{status:403});
      const p=decodeURIComponent(u.pathname);
      if(p==='/'){if(u.searchParams.get('key')!==token)throw Object.assign(Error('Open Panstudio with the address that it printed'),{status:403});
        s.writeHead(200,{'Content-Type':TYPES['.html'],'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'nonce-"+token.slice(0,16)+"'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; connect-src 'self' blob:; worker-src 'self'",'Referrer-Policy':'no-referrer','Cache-Control':'no-store'});return s.end(fs.readFileSync(path.join(__dirname,'page/index.html'),'utf8').replaceAll('{{KEY}}',token).replaceAll('{{NONCE}}',token.slice(0,16)));}
      if(p.startsWith('/page/')&&/^\/page\/[\w.-]+$/.test(p))return give(s,path.join(__dirname,p));
      if(p==='/link.js')return give(s,path.join(__dirname,'link.js'));
      if(p==='/place.js')return give(s,path.join(ROOT,'film/tools/place.js'));
      if(p==='/sculpt.js'||p==='/form.js'||p==='/rig.js')return give(s,path.join(ROOT,'film/tools/studio',p));
      if(p==='/land.js')return give(s,path.join(ROOT,'film/tools/studio/land.js'));
      if(/^\/src\/(units|parser|verify|standard)\.js$/.test(p))return give(s,path.join(ROOT,p));
      if(/^\/three\/(build|examples\/jsm)\/[\w./-]+\.js$/.test(p)&&!p.includes('..'))return give(s,path.join(THREE,p.slice(7)));
      const key=q.headers['x-studio']||u.searchParams.get('key');if(typeof key!=='string'||key.length!==token.length||!crypto.timingSafeEqual(Buffer.from(key),Buffer.from(token)))throw Object.assign(Error('Not allowed'),{status:403});
      if(p.startsWith('/mesh/')){const m=view.meshes.get(p.slice(6));if(!m)throw Object.assign(Error('No such shape'),{status:404});const head=Buffer.alloc(8);head.writeUInt32LE(m.v.length/6,0);head.writeUInt32LE(m.t.length/3,4);s.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'max-age=31536000, immutable'});s.write(head);s.write(Buffer.from(m.v.buffer));return s.end(Buffer.from(m.t.buffer));}
      if(p.startsWith('/still/')){const j=stills.get(p.slice(7));if(!j?.png)throw Object.assign(Error('No such picture'),{status:404});s.writeHead(200,{'Content-Type':j.type,'Cache-Control':'no-store'});return s.end(j.png);}
      if(p.startsWith('/asset/')){const f=inside(p.slice(7));if(!/\.(glb|gltf|png|jpg|webp)$/i.test(f))throw Object.assign(Error('Not a picture or a model'),{status:403});return give(s,f);}
      const run=api[q.method+' '+p.slice(5)];if(!p.startsWith('/api/')||!run)throw Object.assign(Error('Nothing here'),{status:404});
      const r=await run(q,u,s);if(r){s.writeHead(200,{'Content-Type':TYPES['.json'],'Cache-Control':'no-store'});s.end(JSON.stringify(r));}
    }catch(e){if(!s.headersSent)s.writeHead(e.status||(e.code==='ENOENT'?404:500),{'Content-Type':TYPES['.json']});if(!s.writableEnded)s.end(JSON.stringify({error:e.message,stopped:!!e.stopped}));}
  });
  const close=()=>{watch?.close();for(const r of listeners)r.end();for(const j of [...stills.values(),...queue])if(j.child)stop(j.child);view.stop();move.stop();dark.stop();room.stop();setTimeout(()=>fs.rmSync(packets,{recursive:true,force:true}),500);server.close();server.closeAllConnections?.();};
  return new Promise((yes,no)=>{let tries=0;server.on('error',e=>{if(e.code==='EADDRINUSE'&&++tries<20)server.listen(port?port+tries:0,'127.0.0.1');else no(e);});server.on('listening',()=>yes({url:'http://127.0.0.1:'+server.address().port+'/?key='+token,port:server.address().port,token,root,main,close,server}));server.listen(port,'127.0.0.1');});
}
function window_(url){
  // A window of its own without the bars of a browser, where one is found.
  if(process.platform==='win32'){const at=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(f=>fs.existsSync(f));if(at)return spawn(at,['--app='+url,'--window-size=1600,980'],{detached:true,stdio:'ignore'}).unref();return spawn('cmd',['/c','start','',url.replaceAll('&','^&')],{detached:true,stdio:'ignore'}).unref();}
  spawn(process.platform==='darwin'?'open':'xdg-open',[url],{detached:true,stdio:'ignore'}).on('error',()=>{}).unref();
}
async function main(args){
  const opt=k=>{const i=args.indexOf(k);return i<0?undefined:args.splice(i,2)[1];},port=Number(opt('--port')??8140),quiet=args.includes('--no-window'),target=args.find(a=>!a.startsWith('--'));
  const s=await open(target,{port});console.log('Panstudio: '+s.root+'\n'+s.url+'\nStop it with Ctrl+C.');if(!quiet)window_(s.url);
  process.on('SIGINT',()=>{s.close();process.exit(0);});return s;
}
module.exports={open,main,project,EMPTY,Room};
