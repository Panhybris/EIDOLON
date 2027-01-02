'use strict';
// The worker for photographs. It holds one open session of the photo engine, so each change costs
// only what it touches. A question for a picture ends the one before it, because nobody waits for
// an old view.
const {parentPort}=require('node:worker_threads'),path=require('node:path');
const {Session}=require('../../film/tools/photo/render'),{tell}=require('../../film/tools/photo/index'),E=require('../../src/node'),L=require('./link')(E);
const s=new Session(),cache=E.createCompileCache();let doc=null,busy=null,given=null,uncut=null;
// The hand that crops wants to see what lies outside as well: the same edits, without the crop.
function whole(){
  if(uncut)return uncut;const c=L.calls(given.text).find(c=>c.set==='photo'&&c.name==='crop'),f=doc.graph.frame;if(!c)return uncut=doc;
  const more=['turn','flip'].map(k=>c.args.find(a=>a.field===k)).filter(Boolean).map(a=>a.field+': '+given.text.slice(a.vs,a.ve));
  return uncut=s.read(given.file,{text:given.text.slice(0,c.s)+`${/^photo_/.test(given.text.slice(c.s))?'photo_crop':'crop'}(0, 0, ${doc.graph.width}, ${doc.graph.height}${more.length?', '+more.join(', '):''})`+given.text.slice(c.e),cache});
}
function trouble(e,text){
  const whole=text||'',line=e.site?e.site.line%1e6:typeof e.line==='number'?e.line:0;let at=e.site?e.site.s:e.s,end=e.e;
  if(!Number.isInteger(at)||at<0||at>whole.length||e.lib){const rows=whole.split('\n');at=rows.slice(0,Math.max(0,line-1)).join('\n').length+(line>1?1:0);end=at+(rows[line-1]?.length||1);}
  if(e.site&&!e.site.file){const m=/^[\w]+/.exec(whole.slice(at));end=at+(m?m[0].length:1);}
  return {message:String(e.plain||e.message),hint:e.hint||'',s:at,e:Math.max(at+1,end||at+1),line,file:e.site?.file||e.lib||''};
}
parentPort.on('message',async m=>{
  try{
    if(m.job==='photo'){
      const t0=performance.now();busy?.abort();const d=s.read(m.file,{text:m.text,cache});doc=d;uncut=null;given={file:m.file,text:m.text};const edits=d.edits.map((e,i)=>({...tell(d,e,i),values:E.filmWords.photo[e.kind]?.fields.map(f=>e.values[f])||[],named:e.values.name||''}));
      return parentPort.postMessage({id:m.id,result:{photo:true,ms:Math.round(performance.now()-t0),title:d.title,width:d.graph.width,height:d.graph.height,frame:d.graph.frame,size:[d.width,d.height],edits,masks:d.masks.map(q=>({name:q.name,steps:q.steps})),exports:d.exports.map(x=>({file:x.file,width:x.width,height:x.height,profile:x.profile,depth:x.depth,format:x.format})),notes:d.notes.map(n=>n.text),inputs:d.inputs.map(q=>({file:q.file,...(q.profile&&{profile:q.profile})}))}});
    }
    if(!doc)throw Error('No photo is open');
    if(m.job==='view'){
      busy?.abort();const b=busy=new AbortController(),t0=performance.now(),v=await s.view(m.whole?whole():doc,{rect:m.rect,size:m.size,until:m.until||undefined,signal:b.signal}),d=new Uint8Array(v.data.length);d.set(v.data);
      return parentPort.postMessage({id:m.id,result:{width:v.width,height:v.height,ms:performance.now()-t0},rows:d},[d.buffer]);
    }
    if(m.job==='mask'){const v=s.mask(doc,m.name,{size:m.size}),d=new Uint8Array(v.data.length);d.set(v.data);return parentPort.postMessage({id:m.id,result:{width:v.width,height:v.height},rows:d},[d.buffer]);}
    if(m.job==='point')return parentPort.postMessage({id:m.id,result:s.pixel(doc,m.x,m.y)});
    if(m.job==='histogram'){const h=await s.histogram(doc,{size:500});return parentPort.postMessage({id:m.id,result:{bins:h.bins,black:h.blackPercent,white:h.whitePercent,light:h.light}});}
    throw Error('Unknown job');
  }catch(e){parentPort.postMessage({id:m.id,error:e.stopped?{message:'Stopped',stopped:true}:trouble(e,m.text)});}
});
