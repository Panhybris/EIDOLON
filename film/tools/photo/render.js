// From a document to pixels: views of any part at any size, exports, single points. Everything the
// Panstudio window needs is a Session: open it once, give it the text again after each change,
// and it only works out what that change touched.
'use strict';
const os=require('node:os'),path=require('node:path'),fs=require('node:fs'),{Worker}=require('node:worker_threads');
const O=require('./ops'),io=require('./io'),docs=require('./doc'),{Engine,level}=require('./engine');
const {piece,lay}=require('./piece');
// An error of the pixel work knows its edit. From the document come its line and place in the code.
const named=(doc,e)=>{const q=e.edit!==undefined&&e.line===undefined&&doc.edits.find(q=>q.id===e.edit);if(q)Object.assign(e,{plain:e.message,message:q.kind+': '+e.message,line:q.line,site:q.site,file:doc.file});return e;};
const stopped=()=>Object.assign(Error('Stopped'),{stopped:true});
class Session{
  // helpers: how many threads work beside this one. 0 does everything here. budget: bytes of tiles to remember.
  constructor({helpers=Math.max(0,Math.min(6,(os.availableParallelism()>>1)-1)),budget=1e9}={}){
    this.count=helpers;this.budget=budget;this.engine=new Engine({budget:helpers?budget/4:budget});this.pictures=new Map();this.pool=null;this.flag=new Int32Array(new SharedArrayBuffer(4));this.job=0;this.now=null;this.waiting=new Map();this.next=0;this.line=Promise.resolve();this.compiled=null;
  }
  // Reads the file, or the text that an editor holds and has not saved yet.
  read(file,more={}){return docs.read(file,{pictures:this.pictures,...more});}
  // Looking at the middle of a group adds a step that closes it, so the length counts as well.
  use(doc){const n=doc.graph.nodes.length;if(this.now===doc.graph&&this.sent===n)return;this.now=doc.graph;this.sent=n;this.engine.set(doc.graph);this.engine.stop=null;
    // Where a repair takes its clean piece from is looked up once, here, and not by every helper.
    if(this.count)for(const q of doc.graph.nodes)if(q.op==='remove'&&!q.where)try{q.where=this.engine.search(q);}catch{}
    if(this.pool)for(const w of this.pool)w.postMessage({graph:clean(doc.graph)});}
  start(){
    if(this.pool||!this.count)return;this.pool=Array.from({length:this.count},()=>{const w=new Worker(path.join(__dirname,'worker.js'),{workerData:{budget:this.budget*.75/this.count,flag:this.flag.buffer}});w.unref();w.postMessage({graph:clean(this.now)});
      w.on('message',m=>{const d=this.waiting.get(m.id);if(d){this.waiting.delete(m.id);d(m);}});w.on('error',e=>{for(const [id,d] of this.waiting)d({id,error:e.message});this.waiting.clear();});return w;});
  }
  // Works a whole rectangle out, in blocks. Blocks of a view go to the same helper again, because that
  // one remembers their tiles, and neighbours go to one helper, because they share some. signal is an AbortSignal.
  paint(doc,t,rect,T,n,{signal,block=256,alone,free}={}){
    const go=async()=>{
      if(signal?.aborted)throw stopped();this.use(doc);const {x:x0,y:y0,w:W,h:H}=rect,shared=new SharedArrayBuffer(W*H*n*T.BYTES_PER_ELEMENT),whole=new T(shared),tally={gamut:0,white:0},blocks=[];
      for(let y=0;y<H;y+=block)for(let x=0;x<W;x+=block)blocks.push([x,y,Math.min(block,W-x),Math.min(block,H-y)]);
      if(alone||!this.count||W*H<4e5){
        this.engine.stop=signal?()=>signal.aborted:null;
        for(const [x,y,w,h] of blocks){const r=piece(this.engine,t,x+x0,y+y0,w,h);lay(whole,W,n,r.data,x,y,w,h);tally.gamut+=r.tally.gamut;tally.white+=r.tally.white;await new Promise(setImmediate);if(signal?.aborted)throw stopped();}
        return {data:whole,tally};
      }
      this.start();const job=++this.job,cancel=()=>Atomics.store(this.flag,0,job);signal?.addEventListener('abort',cancel,{once:true});let bad=null,at=0;
      const ask=(w,[x,y,bw,bh])=>new Promise(done=>{const id=++this.next;this.waiting.set(id,done);w.postMessage({id,job,t,x:x+x0,y:y+y0,w:bw,h:bh,x0,y0,W,n,shared});}).then(r=>{if(r.error){bad??=r;cancel();}else{tally.gamut+=r.tally.gamut;tally.white+=r.tally.white;}});
      await Promise.all(this.pool.map(async(w,i)=>{const own=free?null:blocks.slice(Math.floor(i*blocks.length/this.pool.length),Math.floor((i+1)*blocks.length/this.pool.length));if(own)for(const b of own){if(bad)return;await ask(w,b);}else while(at<blocks.length&&!bad)await ask(w,blocks[at++]);}));
      signal?.removeEventListener('abort',cancel);if(signal?.aborted||bad?.stopped)throw stopped();if(bad)throw Object.assign(Error(bad.error),{edit:bad.edit});return {data:whole,tally};
    };
    const r=this.line.then(go).catch(e=>{throw named(doc,e);});this.line=r.catch(()=>{});return r;
  }
  // A view: part of the finished picture, x, y, width and height in its full-size points, drawn
  // `size` pixels wide. until: the last edit that counts. Gives sRGB with alpha, 8 bits, or light.
  async view(doc,{size,rect,until,light=false,signal}={}){
    const f=doc.graph.frame,[x,y,w,h]=rect||[0,0,f.w,f.h];if(!(w>0&&h>0))throw Error('The part to show needs a width and a height');if(x>=f.w||y>=f.h||x+w<=0||y+h<=0)throw Error('This part lies outside the finished picture, which is '+Math.round(f.w)+' by '+Math.round(f.h)+' points');if(size!==undefined&&!(size>=1))throw Error('A view is 1 pixel wide or more');
    const s=(size||Math.min(w,1600))/w,W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s));if(W*H>2e8)throw Error('This view is too large');
    const t={node:doc.at(until),out:{width:f.w*s,height:f.h*s,left:x*s,top:y*s},full:false,light,target:{profile:'srgb',depth:8,channels:4,display:doc.display,background:'ffffff',dither:false}};
    const r=await this.paint(doc,t,{x:0,y:0,w:W,h:H},light?Float32Array:Uint8Array,4,{signal});
    return {width:W,height:H,data:r.data,reduced:level(1/Math.max(1,1/s)),...r.tally};
  }
  // Writes one export. to: another folder. Gives what was written, for a report.
  async export(doc,x,{to,signal}={}){
    const t0=performance.now(),file=doc.target(x,to);doc.guard(file);
    const clear=doc.transparent??=await this.holes(doc),n=x.profile==='grey'?1:clear&&x.format!=='jpeg'?4:3,exr=x.format==='exr',depth=x.depth===32||exr?32:x.depth,meta=doc.meta||{};
    const t={node:doc.top,out:{width:x.width,height:x.height},full:true,sharpen:x.sharpen,target:{profile:x.profile,depth,channels:n,display:exr?null:doc.display,background:x.background,dither:x.dither}};
    const r=await this.paint(doc,t,{x:0,y:0,w:x.width,h:x.height},depth===32?Float32Array:depth===16?Uint16Array:Uint8Array,n,{signal,block:1024,free:true});
    if(signal?.aborted)throw stopped();
    const metadata=new Set(x.metadata),dpi=x.dpi||doc.inputs[0]?.dpi||72;let small=null;
    if(metadata.has('thumbnail')){const v=await this.view(doc,{size:Math.max(1,Math.round(160*Math.min(1,doc.graph.frame.w/doc.graph.frame.h)))}),d=new Uint8Array(v.width*v.height*3);for(let i=0;i<v.width*v.height;i++)for(let c=0;c<3;c++)d[i*3+c]=v.data[i*4+c];small={w:v.width,h:v.height,data:d};}
    const t1=performance.now(),bytes=io.save(file,{w:x.width,h:x.height,channels:n,bits:x.depth,data:r.data,small},{format:x.format,profile:x.profile,quality:x.quality,dpi,metadata,meta,notes:exr&&doc.display.gain!==1?{displayGain:doc.display.gain}:{}});
    const all=x.width*x.height;return {file,width:x.width,height:x.height,profile:x.profile,depth:x.depth,channels:n,bytes,dpi,outsideProfilePercent:+(100*r.tally.gamut/all).toFixed(3),clippedPercent:+(100*r.tally.white/all).toFixed(3),workMs:Math.round(t1-t0),writeMs:Math.round(performance.now()-t1)};
  }
  // Is there a place where nothing lies? Only then does a file need an alpha channel.
  async holes(doc){
    if(doc.edits.some(e=>e.kind==='canvas'&&e.values.hex==='none')||doc.graph.sources.length&&doc.edits[0].kind==='open'&&[2,4].includes(doc.graph.sources[0].channels)||doc.notes.some(n=>n.edit==='crop.1')){
      const f=doc.graph.frame,v=await this.view(doc,{size:Math.min(f.w,1200)});for(let i=3;i<v.data.length;i+=4)if(v.data[i]<255)return true;}
    return false;
  }
  // One point of the opened picture, before and after every edit, and how much each mask covers it.
  pixel(doc,x,y){try{return this.point(doc,x,y);}catch(e){throw named(doc,e);}}
  point(doc,x,y){
    const g=doc.graph;x=Math.floor(x);y=Math.floor(y);if(!(x>=0&&y>=0&&x<g.width&&y<g.height))throw Error('This point lies outside the picture, which is '+g.width+' by '+g.height);
    this.use(doc);const e=this.engine;e.stop=null;const how=O.target({profile:'srgb',depth:8,channels:3,display:doc.display,background:'ffffff'}),tell=n=>{const b=e.grab(n,1,x,y,1,1),a=b[3],c=a>0?[b[0]/a,b[1]/a,b[2]/a]:[0,0,0];return {light:c.map(v=>+v.toPrecision(7)),alpha:+a.toFixed(5),grey:+(100*O.enc(O.luma(c))).toFixed(3),hex:'#'+Buffer.from(O.deliver(b,1,1,x,y,how,{})).toString('hex')};};
    const src=doc.inputs[0]&&doc.edits[0].kind==='open'?(()=>{const s=g.sources[0],i=(y*s.w+x)*s.channels;return {file:doc.inputs[0].file,values:Array.from(s.data.subarray(i,i+s.channels)),bits:s.bits};})():null;
    const steps=doc.edits.filter(q=>q.input!==undefined&&!['crop','size','display','export'].includes(q.kind)).map(q=>{
      const r={id:q.id,kind:q.kind,line:q.line,file:q.site?.file||'',s:q.site?.s,on:q.on,space:q.space};if(q.kind.startsWith('mask_')){r.mask=q.values.mask;return r;}
      r.before=q.kind==='open'||q.kind==='canvas'?null:tell(q.input);r.after=tell(q.node);if(q.mask){r.mask=q.mask;const k=g.nodes[q.node]?.mask;r.coverage=q.on&&k>=0?+e.grab(k,1,x,y,1,1,1)[0].toFixed(5):null;}r.opacity=q.opacity;r.changed=!r.before||r.before.light.some((v,i)=>v!==r.after.light[i])||r.before.alpha!==r.after.alpha;return r;});
    const out=tell(doc.top);return {x,y,space:'light is linear Rec. 2020, grey is the perceptual scale from 0 to 100, hex is sRGB as displayed',source:src,masks:doc.masks.map(m=>({name:m.name,coverage:+e.grab(m.index,1,x,y,1,1,1)[0].toFixed(5)})),steps,result:out};
  }
  // A mask alone, as grey values from 0 to 255, in the points of the opened picture.
  mask(doc,name,o={}){try{return this.cover(doc,name,o);}catch(e){throw named(doc,e);}}
  cover(doc,name,{size}={}){
    const m=doc.masks.find(q=>q.name===name);if(!m)throw Error('There is no mask called "'+name+'"');this.use(doc);this.engine.stop=null;const k=level((size||doc.graph.width)/doc.graph.width),[w,h]=this.engine.size(k),b=this.engine.grab(m.index,k,0,0,w,h,1),d=new Uint8Array(w*h);for(let i=0;i<d.length;i++)d[i]=Math.round(O.clamp(b[i],0,1)*255);return {width:w,height:h,data:d,points:k};
  }
  // How often each brightness occurs, on the displayed picture, and what lies above white in the light.
  async histogram(doc,{size=1000,until}={}){
    const f=doc.graph.frame,v=await this.view(doc,{size:Math.min(size,f.w),until}),l=await this.view(doc,{size:Math.min(size,f.w),until,light:true}),H={red:[],green:[],blue:[],light:[]};for(const k in H)H[k]=new Array(256).fill(0);let max=0,above=0,min=Infinity,n=0;
    for(let i=0;i<v.data.length;i+=4){if(!v.data[i+3])continue;n++;const [r,g,b]=[v.data[i],v.data[i+1],v.data[i+2]];H.red[r]++;H.green[g]++;H.blue[b]++;const a=l.data[i+3],y=(O.LUMA[0]*l.data[i]+O.LUMA[1]*l.data[i+1]+O.LUMA[2]*l.data[i+2])/a;H.light[Math.round(.2126*r+.7152*g+.0722*b)]++;max=Math.max(max,y);min=Math.min(min,y);if(y>1)above++;}
    const share=v=>+(100*v/Math.max(1,n)).toFixed(3),at=p=>{let s=0;for(let i=0;i<256;i++){s+=H.light[i];if(s>=n*p)return i;}return 255;};
    return {points:n,bins:H,percentiles:{p1:at(.01),p50:at(.5),p99:at(.99)},blackPercent:share(H.light[0]),whitePercent:share(H.light[255]),light:{least:+min.toPrecision(5),most:+max.toPrecision(5),abovePaperWhitePercent:share(above)}};
  }
  async close(){if(this.pool)await Promise.all(this.pool.map(w=>w.terminate()));this.pool=null;}
}
const clean=g=>({width:g.width,height:g.height,frame:g.frame,sources:g.sources,nodes:g.nodes,masks:g.masks});
module.exports={Session};
