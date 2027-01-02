// The command line of the photo engine: eid photo ...
'use strict';
const fs=require('node:fs'),path=require('node:path');
const help=`eid photo render|frame|inspect|pixel|mask FILE.eid [--set name=value]
  render [--export NAME] [--out FOLDER]   Write the exports that the photo names, or one of them
  frame --out view.png                    Look at the picture without an export (.png, .jpg, .tif or .exr)
    --size 1600                           How many pixels wide the view is
    --rect x,y,width,height               Only this part, in points of the finished picture
    --until N                             Only the first N edits, or up to the edit with this name
  inspect [--until N]                     Every edit, its place in the code, values, masks and the histogram, as JSON
  pixel --at x,y                          One point of the opened picture before and after every edit
  mask --name NAME --out mask.png         A mask alone, white where it holds
  --set name=value                        Give a control of the photo another value
  --text FILE                             Read the code from here, as an editor does before saving
  --helpers N                             Threads beside the main one, 0 for none
  --stats                                 Say how long it took and how much memory it held`;
function say(e,src){ // file, line, what is wrong, and the line itself
  if(!e.line)return e.message;const n=e.line,name=e.site?.file||(e.lib?e.lib+' (library)':path.basename(e.file||e.photo||''));const l=!e.site?.file&&!e.lib&&src?.split('\n')[n-1];
  return name+':'+n+': '+e.message+(e.hint?' ('+e.hint+')':'')+(l?'\n    '+l.trim():'');
}
// What the window and inspect show of an edit. s is where its call begins in the text.
const tell=(doc,e,i)=>({number:i+1,id:e.id,kind:e.kind,line:e.line,file:e.site?.file||'',s:e.site?.s,on:e.on,mask:e.mask||undefined,opacity:e.opacity,blend:e.blend,space:e.space||undefined,depth:e.depth,group:e.group,values:e.values,size:e.size});
async function main(args){
  const [cmd,file,...rest]=args;if(!cmd||cmd==='--help')return console.log(help);
  if(!file||!['render','frame','inspect','pixel','mask'].includes(cmd))throw Error(help);
  const o={},params=new Map();
  while(rest.length){const k=rest.shift();if(k==='--stats'){o.stats=true;continue;}const v=rest.shift();if(v===undefined||v.startsWith('--'))throw Error('Missing value for '+k);
    if(k==='--set'){const i=v.indexOf('=');if(i<1)throw Error('Use --set name=value');params.set(v.slice(0,i),v.slice(i+1));}
    else if(['--export','--out','--until','--name','--text'].includes(k))o[k.slice(2)]=v;
    else if(['--size','--helpers'].includes(k)&&/^\d+$/.test(v))o[k.slice(2)]=Number(v);
    else if(k==='--rect'||k==='--at'){const n=v.split(',').map(Number);if(n.length!==(k==='--rect'?4:2)||n.some(x=>!Number.isFinite(x)))throw Error('Use '+(k==='--rect'?'--rect x,y,width,height':'--at x,y'));o[k.slice(2)]=n;}
    else throw Error('Invalid option or value '+k);}
  if(!fs.statSync(file,{throwIfNoEntry:false})?.isFile())throw Error('There is no file '+file);
  const {Session}=require('./render'),s=new Session(o.helpers===undefined?{}:{helpers:o.helpers}),src=o.text?fs.readFileSync(o.text,'utf8'):fs.readFileSync(file,'utf8'),t0=performance.now();let peak=0;const watch=o.stats?setInterval(()=>{peak=Math.max(peak,process.memoryUsage.rss());},20):null;
  try{
    const doc=s.read(file,{text:src,params});
    const ready=performance.now(),print=v=>console.log(JSON.stringify(v,null,2));
    if(cmd==='render'){
      let list=doc.exports;if(!list.length)throw Error('This photo names no export. Write export("name.jpg") in it, or use eid photo frame');
      if(o.export){list=list.filter(x=>[x.name,x.file,x.id].includes(o.export));if(!list.length)throw Error('There is no export "'+o.export+'". There is '+doc.exports.map(x=>x.name).join(', '));}
      const stop=new AbortController();process.once('SIGINT',()=>stop.abort());const done=[];for(const x of list)doc.guard(doc.target(x,o.out));for(const x of list)done.push(await s.export(doc,x,{to:o.out,signal:stop.signal}));
      for(const n of doc.notes)console.error('note: '+n.text);print({photo:doc.title,exports:done});
    }else if(cmd==='frame'){
      if(!o.out)throw Error('Use --out view.png');const ext=path.extname(o.out).toLowerCase(),io=require('./io'),F=io.FORMATS[ext];if(!F)throw Error('Use --out with a name that ends in '+Object.keys(io.FORMATS).join(', '));doc.guard(path.resolve(o.out));
      const light=F[0]==='exr',v=await s.view(doc,{size:o.size,rect:o.rect,until:o.until,light});let data=v.data,n=4;
      if(light){const O=require('./ops');data=O.deliver(v.data,v.width,v.height,0,0,O.target({profile:'linear-srgb',depth:32,channels:4}),{});}
      else{let full=true;for(let i=3;i<data.length;i+=4)if(data[i]<255){full=false;break;}if(full||F[0]==='jpeg'){n=3;const d=new Uint8Array(v.width*v.height*3);for(let i=0,j=0;i<data.length;i+=4,j+=3){const a=data[i+3]/255;for(let c=0;c<3;c++)d[j+c]=Math.round(data[i+c]*a+255*(1-a));}data=d;}}
      io.save(path.resolve(o.out),{w:v.width,h:v.height,channels:n,bits:light?32:8,data},{format:F[0],profile:light?'linear-srgb':'srgb',quality:92,metadata:new Set(),meta:{},dpi:72});
      for(const n of doc.notes)console.error('note: '+n.text);print({file:path.resolve(o.out),width:v.width,height:v.height,reducedBy:v.reduced});
    }else if(cmd==='mask'){
      if(!o.name||!/\.png$/i.test(o.out||''))throw Error('Use --name NAME --out mask.png');doc.guard(path.resolve(o.out));const m=s.mask(doc,o.name,{size:o.size});require('./io').save(path.resolve(o.out),{w:m.width,h:m.height,channels:1,bits:8,data:m.data},{format:'png',profile:'grey',metadata:new Set(),meta:{}});print({file:path.resolve(o.out),width:m.width,height:m.height,pointsPerPixel:m.points});
    }else if(cmd==='pixel'){if(!o.at)throw Error('Use --at x,y');print(s.pixel(doc,...o.at));}
    else{const O=require('./ops');doc.at(o.until);print({photo:doc.title,width:doc.graph.width,height:doc.graph.height,frame:doc.graph.frame,result:[doc.width,doc.height],workingSpace:'linear Rec. 2020, D65, 32-bit float, alpha multiplied in',display:doc.display,inputs:doc.inputs,controls:doc.controls,edits:doc.edits.map((e,i)=>tell(doc,e,i)),masks:doc.masks.map(m=>({name:m.name,steps:m.steps})),exports:doc.exports.map(({path:p,want,site,...x})=>x),notes:doc.notes,histogram:await s.histogram(doc,{until:o.until})});}
    if(o.stats){clearInterval(watch);console.error(JSON.stringify({readMs:Math.round(ready-t0),allMs:Math.round(performance.now()-t0),peakMemoryMB:Math.round(Math.max(peak,process.memoryUsage.rss())/1048576)}));}
  }catch(e){if(!e.file)e.photo=file;throw Error(say(e,src));
  }finally{if(watch)clearInterval(watch);await s.close();}
}
module.exports={main,say,tell};
