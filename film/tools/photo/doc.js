// Reads a .eid file with a photo block into a document: every edit with its own name, its place
// in the code, its values, its mask and what it is laid on. The document never holds
// pixels of its own. From it comes the plain stack that engine.js works out.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const E=require('../../../src/node'),O=require('./ops'),io=require('./io');
const sha=(...a)=>{const h=crypto.createHash('sha256');for(const v of a)h.update(typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v)).update('\0');return h.digest('hex').slice(0,24);};
const GLOBAL=new Set(['open','canvas','crop','size','display','export','end_group','begin']);
const ADJUST=new Set([...Object.keys(O.MAKE),...Object.keys(O.AREA)]);
const CHANNELS=['all','red','green','blue','light'];
const neat=v=>typeof v==='number'?Number(v.toPrecision(12)):v;
// Strokes as a text, "x,y x,y x,y,pressure", or the name of a file that holds many of them:
//   EIDOLON strokes 1
//   stroke radius:42 hardness:30 flow:80        (radius, hardness and flow are optional; "erase" takes away)
//   312.5,204.1,0.8 318,209,0.9
function path2(text){
  const points=[];for(const w of text.trim().split(/\s+/)){const n=w.split(',').map(Number);if(n.length<2||n.length>3||n.some(v=>!Number.isFinite(v)))throw Error('"'+w.slice(0,40)+'" is no point. Write points as x,y with blanks between them, like "120,80 140,92"');points.push(n[0],n[1],O.clamp(n[2]??1,0,4));}
  return points;
}
function strokes(text,folder,{radius,hardness,flow=100},used){
  const own={radius,hardness,flow,erase:false};
  if(/^[\s\d.,+\-e]+$/i.test(text)&&/\d/.test(text))return [{...own,points:path2(text)}];
  const file=path.resolve(folder,text);if(!fs.existsSync(file))throw Error('The strokes "'+text+'" are neither points like "120,80 140,92" nor a file beside the photo');
  used?.push(file);const lines=fs.readFileSync(file,'utf8').split(/\r?\n/);if(!/^EIDOLON strokes 1\s*$/.test(lines[0]))throw Error(text+' is no file of strokes. Its first line must be: EIDOLON strokes 1');
  const out=[];let now=null;
  for(const [i,raw] of lines.entries()){const l=raw.replace(/#.*/,'').trim();if(!i||!l)continue;
    if(/^stroke\b/.test(l)){now={...own,points:[]};for(const w of l.split(/\s+/).slice(1)){if(w==='erase'){now.erase=true;continue;}const m=/^(radius|hardness|flow):(-?[\d.]+)$/.exec(w);if(!m)throw Error(text+' line '+(i+1)+': "'+w+'" is not known here. Use radius:, hardness:, flow: or erase');now[m[1]]=Number(m[2]);}out.push(now);}
    else{if(!now)out.push(now={...own,points:[]});try{now.points.push(...path2(l));}catch(e){throw Error(text+' line '+(i+1)+': '+e.message);}}}
  const list=out.filter(s=>s.points.length);if(!list.length)throw Error(text+' holds no strokes yet');
  for(const s of list)if(!(s.radius>0&&s.radius<=20000)||!(s.hardness>=0&&s.hardness<=100)||!(s.flow>=0&&s.flow<=100))throw Error(text+': a stroke needs a radius above 0, and hardness and flow from 0 to 100');
  return list;
}
function write(list){return 'EIDOLON strokes 1\n'+list.map(s=>'stroke'+['radius','hardness','flow'].filter(k=>s[k]!==undefined).map(k=>' '+k+':'+neat(s[k])).join('')+(s.erase?' erase':'')+'\n'+Array.from({length:s.points.length/3},(_,i)=>s.points.slice(i*3,i*3+3).map(v=>+v.toFixed(2)).join(',').replace(/,1$/,'')).reduce((t,p,i)=>t+p+(i%8===7?'\n':' '),'').trimEnd()+'\n').join('');}
// On Windows A.jpg and a.jpg are one file.
const folded=f=>process.platform==='win32'?f.toLowerCase():f;
const boundsOf=list=>{let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;for(const s of list)for(let i=0;i<s.points.length;i+=3){const R=s.radius*s.points[i+2]+1;l=Math.min(l,s.points[i]-R);r=Math.max(r,s.points[i]+R);t=Math.min(t,s.points[i+1]-R);b=Math.max(b,s.points[i+1]+R);}return [l,t,r,b];};
const loopBounds=loops=>{let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;for(const p of loops)for(let i=0;i<p.length;i+=2){l=Math.min(l,p[i]);r=Math.max(r,p[i]);t=Math.min(t,p[i+1]);b=Math.max(b,p[i+1]);}return [l,t,r,b];};

// Options: text (what an editor holds, not yet saved), callSites (exact places), params (--set),
// pictures (a Map that remembers opened files), cache (the compiler's), render (a still of a film).
function read(file,{text,params=new Map(),callSites=true,pictures=new Map(),cache}={}){
  const folder=path.dirname(path.resolve(file)),used=[],film={photo:{size:n=>io.size(asset(n))},edits:[],params,used:new Set(),controls:new Map()};
  const asset=n=>{const f=path.resolve(folder,n);if(!fs.statSync(f,{throwIfNoEntry:false})?.isFile())throw Error('The file "'+n+'" is missing');used.push(f);return f;};
  const src=text??fs.readFileSync(file,'utf8'),game=E.run(src,{folder,film,seed:1,callSites,cache});game.game.team?.stop();
  for(const k of params.keys())if(!film.used.has(k))throw Error('Unknown control '+k+(film.controls.size?'. This photo has '+[...film.controls.keys()].join(', '):''));
  const doc={title:'',file:path.resolve(file),folder,edits:[],masks:[],exports:[],notes:[],inputs:[],used,controls:[...film.controls.values()].map(c=>({...c,value:params.has(c.name)?c.type==='num'?Number(params.get(c.name)):params.get(c.name):c.default})),display:{curve:'auto',contrast:0,gain:1}};
  const g=doc.graph={width:0,height:0,frame:null,sources:[],nodes:[],masks:[]},count=new Map(),selections=new Map(),groups=[],after=[],asked=new Set();let top=-1,base=null,crop=null,size=null,edit;
  const range=(v,a,b,what,unit='')=>{if(!Number.isFinite(v)||v<a||v>b)throw Error(what+' must be from '+a+' to '+b+unit);};
  const one=(v,list,what)=>{if(!list.includes(v))throw Error(what+' "'+v+'" is not known. Use '+list.join(', '));};
  const node=(op,p,more={})=>{const n={op,p,in:-1,mask:-1,opacity:1,blend:'normal',...more,edit:edit?.id};n.key=sha(op,p,n.in>=0?g.nodes[n.in].key:'',n.sub>=0?g.nodes[n.sub].key:'',n.mask>=0?g.masks[n.mask].key:'',[n.opacity,n.blend],more.also??'');n.own=sha(op,p,[n.opacity,n.blend],more.also??'');delete n.also;const old=g.nodes.findIndex(q=>q.key===n.key);if(old>=0)return old;g.nodes.push(n);return g.nodes.length-1;};
  const picture=(name,profile,frame,samples)=>{
    const f=asset(name);let id,o;
    if(/\.eid$/i.test(name)){if(f===doc.file)throw Error('A photo cannot open itself');const s=require('./still').still(f,frame,samples);id=s.id;o=pictures.get(id);if(!o){o={...io.open(s.file,{profile}),gain:s.exposure,film:true};o.info.how='linear light from EIDOLON';o.info.kind='film frame';pictures.set(id,o);}}
    else{const s=fs.statSync(f);id=f+'|'+s.size+'|'+s.mtimeMs+'|'+profile;o=pictures.get(id);if(!o){o=io.open(f,{profile});pictures.set(id,o);}}
    let i=g.sources.indexOf(o.source);if(i<0){g.sources.push(o.source);i=g.sources.length-1;doc.inputs.push({file:name,hash:o.hash,...o.info,film:!!o.film,edits:[]});for(const t of o.info.notes)doc.notes.push({text:name+': '+t});}
    return {i,o};
  };
  // A mask as it stands now. Later changes of the same name make a new one and leave this alone.
  const selection=name=>{if(!selections.has(name))throw Error('There is no mask called "'+name+'" yet'+(selections.size?'. There is '+[...selections.keys()].join(', '):'. Make it first, for example with mask_ellipse'));asked.add(name);return selections.get(name);};
  const choose=(kind,name,p,how,invert,extra={})=>{
    if(!name.trim())throw Error('Give the mask a name');one(how,['add','subtract','intersect'],'The way to join a mask');
    const prev=selections.get(name)??-1;if(prev<0&&how!=='add')throw Error('The mask "'+name+'" is still empty, so there is nothing to '+(how==='subtract'?'subtract from':'intersect with'));
    const m={kind,p,prev,how,invert:!!invert,...extra};m.own=sha(kind,p);if(p.loops)m.bounds=loopBounds(p.loops);m.key=sha('mask',kind,p,prev>=0?g.masks[prev].key:'',how,!!invert,m.at>=0?g.nodes[m.at].key:'',p.other>=0?g.masks[p.other].key:'');
    g.masks.push(m);selections.set(name,g.masks.length-1);if(!doc.masks.some(q=>q.name===name))doc.masks.push({name,steps:[]});const d=doc.masks.find(q=>q.name===name);d.index=g.masks.length-1;d.steps.push(edit.id);
  };
  // The frame may be needed before its line is reached: a vignette follows a crop that stands below.
  let seen=null;const framing=early=>{
    if(seen)return seen;const c=film.edits.find(q=>q.kind==='crop'),v=c&&Object.fromEntries(E.filmWords.photo.crop.fields.map((n,i)=>[n,neat(c.values[i])]));
    try{const f=frame(g,v,doc);if(!early||f)seen=f;return f;}catch(e){if(early)return {x:0,y:0,w:g.width,h:g.height,turn:0,flip:'none'};throw e;}
  };
  // What a mask of colour or light looks at is the picture as it stands at its line. Edits
  // further down cannot change the selection that drives them.
  // The line as a number. Without exact places the compiler only says it in words.
  const lineOf=q=>q.site?q.site.line%1e6:Number(/(\d+)\D*$/.exec(String(q.line))?.[1])||0;
  for(const q of film.edits){
    q.line=lineOf(q);const names=E.filmWords.photo[q.kind]?.fields||['title'],v=Object.fromEntries(names.map((n,i)=>[n,neat(q.values[i])])),n=(count.get(q.kind)||0)+1;count.set(q.kind,n);
    edit={index:doc.edits.length,id:q.kind+'.'+n,kind:q.kind,line:q.line,site:q.site,values:v,on:v.on===undefined?true:!!v.on,mask:'blend' in v?v.mask:'',opacity:v.opacity===undefined?100:v.opacity,blend:v.blend||'normal',depth:groups.length,space:null,node:-1};
    try{
      if(!q.photo)throw Error('This word belongs to a film. Use the words of a photo here');
      for(const [k,x] of Object.entries(v))if(typeof x==='number'&&!Number.isFinite(x))throw Error(k+' is not a number');
      if(q.kind==='begin'){if(doc.began)throw Error('One file holds one photo');doc.began=true;doc.title=v.title;continue;}
      if(!doc.began)throw Error('Start with photo "Name" { ... }');
      doc.edits.push(edit);if(v.name){if(doc.edits.some(e=>e!==edit&&e.id===v.name))throw Error('Two edits are called "'+v.name+'"');edit.id=v.name;}
      if(!base&&!['open','canvas'].includes(q.kind))throw Error('Start with open("picture.jpg") or canvas(width, height)');
      const mask='blend' in v&&v.mask?selection(v.mask):-1;
      if('blend' in v){if(v.blend==='colour')v.blend=edit.blend='color';one(v.blend,Object.keys(O.BLEND),'The blend mode');range(v.opacity,0,100,'Opacity');}
      const put=(op,p,more={})=>{if(!edit.on){edit.node=top;return;}top=node(op,p,{in:top,mask,opacity:v.opacity/100,blend:v.blend,...more});edit.node=top;edit.input=g.nodes[top].in;};
      const shape=(loops,hex)=>{O.hex(hex);edit.space='linear light';put('shape',{loops:loops.map(l=>l.map(neat)),bounds:loopBounds(loops),hex});};
      const size3=(w,h)=>{range(w,.01,1e5,'Width');range(h,.01,1e5,'Height');};
      const beside=([l,t,r,b])=>{if(r<=0||b<=0||l>=g.width||t>=g.height)throw Error('This place lies outside the picture');};
      const S=(more={})=>{range(v.radius,.1,20000,'Brush radius');range(v.hardness,0,100,'Hardness');if(v.flow!==undefined)range(v.flow,0,100,'Flow');const s=strokes(v.stroke,folder,{radius:v.radius,hardness:v.hardness,flow:v.flow},used);return {strokes:s,bounds:boundsOf(s),...more};};
      switch(q.kind){
        case 'open':{if(base)throw Error('A photo opens one picture. Put more pictures on it with layer');range(v.frame,0,1e6,'Frame');range(v.samples,1,4096,'Samples');if(v.frame&&!/\.eid$/i.test(v.file))throw Error('Only a film has frames. '+v.file+' is one picture');const {i,o}=picture(v.file,v.profile,v.frame,v.samples);base={i,o};doc.inputs[i].edits.push(edit.id);[g.width,g.height]=[o.source.w,o.source.h];doc.meta=o.info.meta;if(o.gain)doc.display.gain=o.gain;doc.linear=!!o.film;top=node('picture',{source:i,is:o.hash});edit.node=top;break;}
        case 'canvas':range(v.width,1,32768,'Width');range(v.height,1,32768,'Height');if(base)throw Error('This photo already has a picture or a canvas');base={};[g.width,g.height]=[Math.round(v.width),Math.round(v.height)];top=node('clear',{w:g.width,h:g.height});if(v.hex!=='none')top=node('fill',{hex:v.hex},{in:top,also:O.hex(v.hex)});edit.node=top;break;
        case 'crop':if(crop)throw Error('A photo has one crop. Change the first one');range(v.turn,-180,180,'Turn',' degrees');one(v.flip,['none','horizontal','vertical','both'],'The flip');crop=v;framing();edit.node=top;break;
        case 'size':if(size)throw Error('A photo has one size. Change the first one');if(!v.width&&!v.height)throw Error('Give a width or a height');for(const k of ['width','height'])if(v[k])range(v[k],1,32768,k==='width'?'Width':'Height');size=v;edit.node=top;break;
        case 'display':one(v.curve,['auto','plain','film'],'The display curve');range(v.contrast,-100,100,'Contrast');Object.assign(doc.display,{curve:v.curve,contrast:v.contrast});edit.node=top;break;
        case 'exposure':range(v.stops,-20,20,'Exposure',' stops');put(q.kind,{stops:v.stops});break;
        case 'white':range(v.kelvin,1700,25000,'Temperature',' kelvin');range(v.tint,-150,150,'Tint');put(q.kind,{kelvin:v.kelvin,tint:v.tint});break;
        case 'contrast':range(v.amount,-100,100,'Contrast');range(v.pivot,.5,90,'Pivot',' percent grey');put(q.kind,{amount:v.amount,pivot:v.pivot});break;
        case 'curve':{one(v.channel,CHANNELS,'The channel');const t=v.points.trim().split(/\s+/).map(w=>w.split(',').map(Number));if(t.length<2||t.some(p=>p.length!==2||p.some(x=>!Number.isFinite(x))))throw Error('Write a curve as two or more points from 0 to 100, like "0,0 25,20 75,82 100,100"');for(const p of t)for(const x of p)range(x,-100,400,'A point of a curve');for(let i=1;i<t.length;i++)if(t[i][0]<=t[i-1][0])throw Error('The points of a curve go from left to right. '+t[i][0]+' does not lie after '+t[i-1][0]);put(q.kind,{points:t,channel:v.channel});break;}
        case 'levels':one(v.channel,CHANNELS,'The channel');if(!(v.white>v.black))throw Error('White must lie above black');range(v.black,-100,400,'Black');range(v.white,-100,1600,'White');range(v.gamma,.05,20,'Gamma');range(v.low,0,100,'Low');range(v.high,0,400,'High');put(q.kind,{black:v.black,white:v.white,gamma:v.gamma,low:v.low,high:v.high,channel:v.channel});break;
        case 'tone':for(const k of ['highlights','shadows','whites','blacks'])range(v[k],-100,100,k[0].toUpperCase()+k.slice(1));put(q.kind,{highlights:v.highlights,shadows:v.shadows,whites:v.whites,blacks:v.blacks});break;
        case 'saturation':case 'vibrance':range(v.amount,-100,300,'The amount');put(q.kind,{amount:v.amount});break;
        case 'hsl':{const c=O.hex(v.hex);O.toLab(c);if(Math.hypot(c[1],c[2])<.02)throw Error('Choose a colour that is not grey. hsl changes one range of hues');range(v.hue,-180,180,'Hue',' degrees');range(v.saturation,-100,300,'Saturation');range(v.lightness,-100,100,'Lightness');range(v.width,5,360,'Width',' degrees');put(q.kind,{hex:v.hex,hue:v.hue,saturation:v.saturation,lightness:v.lightness,width:v.width});break;}
        case 'recolor':O.hex(v.fromHex);O.hex(v.toHex);if(O.luma(O.hex(v.fromHex))<1e-4)throw Error('Black has no light that could take another colour. Choose a brighter spot of the thing');put(q.kind,{fromHex:v.fromHex,toHex:v.toHex});break;
        case 'monochrome':for(const k of ['red','green','blue'])range(v[k],-200,300,k[0].toUpperCase()+k.slice(1));if(!(v.red+v.green+v.blue>.01))throw Error('Red, green and blue must add up to more than 0');put(q.kind,{red:v.red,green:v.green,blue:v.blue});break;
        case 'sharpen':range(v.amount,0,500,'The amount');range(v.radius,.1,50,'Radius',' points');range(v.threshold,0,50,'Threshold');put(q.kind,{amount:v.amount,radius:v.radius,threshold:v.threshold});break;
        case 'blur':range(v.radius,0,2000,'Radius',' points');put(q.kind,{radius:v.radius});break;
        case 'grain':range(v.amount,0,100,'The amount');range(v.size,.5,50,'Size',' points');range(v.color,0,100,'Color');put(q.kind,{amount:v.amount,size:v.size,color:v.color,seed:v.seed});break;
        case 'vignette':range(v.amount,-100,100,'The amount');range(v.size,0,100,'Size');range(v.softness,0,100,'Softness');range(v.roundness,0,100,'Roundness');put(q.kind,{amount:v.amount,size:v.size,softness:v.softness,roundness:v.roundness},{also:framing(true)});break;
        case 'layer':{const {i,o}=picture(v.file,v.profile,0,64),s=o.source;doc.inputs[i].edits.push(edit.id);if(v.width<0||v.height<0)throw Error('Width and height cannot be below 0');range(v.turn,-360,360,'Turn',' degrees');const w=v.width||(v.height?v.height*s.w/s.h:s.w),h=v.height||w*s.h/s.w;size3(w,h);const loop=O.rectangle(v.x,v.y,w,h,0,v.turn);edit.size=[w,h];put('layer',{source:i,is:o.hash,x:v.x,y:v.y,width:w,height:h,turn:v.turn,loops:[loop],bounds:loopBounds([loop])});break;}
        case 'fill':O.hex(v.hex);put('fill',{hex:v.hex});break;
        case 'gradient':O.hex(v.fromHex);O.hex(v.toHex);one(v.shape,['linear','radial'],'The shape');if(Math.hypot(v.x2-v.x1,v.y2-v.y1)<.01)throw Error('The two ends of a gradient must lie apart');put('gradient',{fromHex:v.fromHex,toHex:v.toHex,x1:v.x1,y1:v.y1,x2:v.x2,y2:v.y2,shape:v.shape});break;
        case 'rect':size3(v.width,v.height);range(v.round,0,1e5,'Round corners');shape([O.rectangle(v.x,v.y,v.width,v.height,v.round,v.turn)],v.hex);break;
        case 'ellipse':size3(v.width,v.height);shape([O.oval(v.centerX,v.centerY,v.width,v.height,v.turn)],v.hex);break;
        case 'polygon':{const p=path2(v.points);if(p.length<9)throw Error('A polygon needs three points or more');shape([p.filter((_,i)=>i%3<2)],v.hex);break;}
        case 'line':{range(v.width,.1,1e4,'Width');O.hex(v.hex);const s=[{points:path2(v.points),radius:v.width/2,hardness:100,flow:100,erase:false}];put('line',{strokes:s,bounds:boundsOf(s),hex:v.hex});break;}
        case 'text':{if(!v.text.trim())throw Error('There is no text');range(v.size,1,1e4,'Size',' points');one(v.align,['left','center','right'],'The alignment');range(v.tracking,-200,2000,'Tracking');range(v.leading,.5,5,'Leading');shape(require('./text').outline(v,folder),v.hex);break;}
        case 'group':groups.push({edit,input:top,mask,mode:v.blend,opacity:v.opacity/100,on:edit.on});top=node('clear',{w:g.width,h:g.height});edit.node=top;break;
        case 'end_group':{const o=groups.pop();if(!o)throw Error('There is no open group to end');edit.depth=groups.length;edit.group=o.edit.id;edit.on=o.on;top=o.on?node('group',{},{in:o.input,sub:top,mask:o.mask,opacity:o.opacity,blend:o.mode}):o.input;edit.node=top;edit.input=o.input;break;}
        case 'heal':case 'clone':{const p=S(),f=p.strokes[0].points;if(!edit.values.fromX&&!edit.values.fromY&&v.fromX===undefined)throw Error('Give a source');const dx=v.fromX-f[0],dy=v.fromY-f[1];if(Math.hypot(dx,dy)<.5)throw Error('The source lies on the place itself. Choose a clean place beside it');beside(p.bounds);
          // Only the part of the brush that touches the picture needs a source. Beyond the border there is nothing to copy.
          let over=0;for(const s of p.strokes)for(let i=0;i<s.points.length;i+=3){const [x,y]=s.points.slice(i,i+2),R=s.radius*s.points[i+2],X=x+dx,Y=y+dy;if(x<0||y<0||x>g.width||y>g.height)continue;
            if(X<0||Y<0||X>g.width||Y>g.height)throw Error('The source lies outside the picture, which is '+g.width+' by '+g.height+(i||s!==p.strokes[0]?'. It moves along with the stroke and leaves the picture at '+Math.round(X)+','+Math.round(Y):''));
            over=Math.max(over,Math.max(0,x-R)+dx<-1?1:0,Math.max(0,y-R)+dy<-1?1:0,Math.min(g.width,x+R)+dx>g.width+1?1:0,Math.min(g.height,y+R)+dy>g.height+1?1:0);}
          if(over&&edit.on)doc.notes.push({text:edit.id+': the source reaches over the edge of the picture. The border is repeated there',edit:edit.id});put(q.kind,{...p,dx,dy});break;}
        case 'remove':case 'patch':{const p=S(),[l,t,r,b]=p.bounds;beside(p.bounds);if(q.kind==='patch'&&Math.max(r-l,b-t)>1200)throw Error('patch fills places up to 1200 points wide. Use several smaller ones');put(q.kind,p);break;}
        case 'mask_rect':size3(v.width,v.height);range(v.feather,0,5000,'Feather');choose('shape',v.mask,{loops:[O.rectangle(v.x,v.y,v.width,v.height,v.round,v.turn)],feather:v.feather},v.how,v.invert);break;
        case 'mask_ellipse':size3(v.width,v.height);range(v.feather,0,5000,'Feather');choose('shape',v.mask,{loops:[O.oval(v.centerX,v.centerY,v.width,v.height,v.turn)],feather:v.feather},v.how,v.invert);break;
        case 'mask_linear':if(Math.hypot(v.x2-v.x1,v.y2-v.y1)<.01)throw Error('The two ends of a gradient must lie apart');choose('ramp',v.mask,{x1:v.x1,y1:v.y1,x2:v.x2,y2:v.y2},v.how,v.invert);break;
        case 'mask_radial':range(v.radius,.1,1e5,'Radius');range(v.inner,0,99,'The inner part');choose('ramp',v.mask,{x1:v.centerX,y1:v.centerY,x2:v.centerX,y2:v.centerY,radius:v.radius,inner:v.inner},v.how,v.invert);break;
        case 'mask_brush':choose('brush',v.mask,S(),v.how,v.invert);break;
        case 'mask_color':O.hex(v.hex);range(v.range,0,100,'Range');range(v.soft,0,100,'Softness');range(v.light,0,100,'Light');range(v.sample,0,200,'Sample',' points');choose('color',v.mask,{hex:v.hex,range:v.range,soft:v.soft,light:v.light,sample:v.sample},v.how,v.invert,{at:top});break;
        case 'mask_light':range(v.from,0,1600,'From');range(v.to,0,1600,'To');range(v.soft,0,100,'Softness');if(v.to<v.from)throw Error('The darkest value stands first');range(v.sample,0,200,'Sample',' points');choose('light',v.mask,{from:v.from,to:v.to,soft:v.soft,sample:v.sample},v.how,v.invert,{at:top});break;
        case 'mask_use':choose('use',v.mask,{other:selection(v.other)},v.how,v.invert);break;
        case 'mask_feather':selection(v.mask);range(v.radius,0,5000,'Radius',' points');choose('feather',v.mask,{radius:v.radius},'add',false);break;
        case 'mask_grow':selection(v.mask);range(v.radius,-300,300,'Radius',' points');choose('grow',v.mask,{radius:v.radius},'add',false);break;
        case 'mask_invert':selection(v.mask);choose('invert',v.mask,{},'add',false);break;
        case 'export':{const ext=path.extname(v.file).toLowerCase(),F=io.FORMATS[ext];if(!F)throw Error('Name a file that ends in '+Object.keys(io.FORMATS).join(', '));
          const target=path.resolve(folder,v.file);if(doc.exports.some(e=>folded(e.path)===folded(target)))throw Error('Two exports write '+v.file);
          const depth=v.depth||F[1];if(!F[2].includes(depth))throw Error(ext+' can hold '+F[2].join(' or ')+' bits, not '+depth);
          let profile=({p3:'display-p3',adobe:'a98-rgb',prophoto:'prophoto-rgb'})[v.profile]||v.profile;if(profile==='auto')profile=F[0]==='exr'?'linear-srgb':'srgb';one(profile,[...Object.keys(O.SPACES),'grey'],'The colour profile');
          const linear=/^linear-/.test(profile);if(F[0]==='exr'&&!linear)throw Error('EXR holds linear light. Use the profile linear-srgb or linear-rec2020');if(linear&&depth<16)throw Error('Linear light needs 16 bits or more');if(profile==='grey'&&F[0]==='webp')throw Error('WebP has no grey pictures');
          range(v.quality,1,100,'Quality');range(v.sharpen,0,200,'Output sharpening');range(v.dpi,0,10000,'Points an inch');O.hex(v.backgroundHex);for(const k of ['width','height'])if(v[k])range(v[k],1,32768,k==='width'?'Width':'Height');
          const rules=v.metadata.toLowerCase().split(/[\s,]+/).filter(Boolean);for(const r of rules)one(r,['none','basic','description','location','serial','thumbnail'],'The metadata rule');
          doc.exports.push({id:edit.id,name:path.basename(v.file,path.extname(v.file)),file:v.file,path:target,format:F[0],depth,profile,quality:v.quality,sharpen:v.sharpen,metadata:rules.filter(r=>r!=='none'),dpi:v.dpi,background:v.backgroundHex,dither:!!v.dither,want:[v.width,v.height],line:q.line,site:q.site});edit.node=top;break;}
        default:throw Error('This word is not known in a photo');
      }
      if(edit.node<0)edit.node=top;if(edit.input===undefined)edit.input=edit.node;
      if(ADJUST.has(q.kind)||q.kind==='remove'||q.kind==='heal'||q.kind==='clone'||q.kind==='patch')edit.space=SPACE[q.kind];else if('blend' in v)edit.space=O.SPACE_OF_BLEND[v.blend];
      after.push({node:top,groups:groups.slice()});
    }catch(e){throw Object.assign(Error(q.kind+': '+e.message),{line:q.line,site:q.site,plain:e.message,file:doc.file,stopped:e.stopped});}
  }
  const end=(m,e)=>{throw Object.assign(Error(m),{line:e?.line,site:e?.site,plain:m,file:doc.file});};
  if(!doc.began)end('This file has no photo. Write photo "Name" { open("picture.jpg") }');if(!base)end('This photo is empty. Start with open("picture.jpg") or canvas(width, height)');
  if(groups.length)end('This group is never ended. Write end_group() after its last edit',groups.at(-1).edit);
  g.frame=framing();
  if(doc.display.curve==='auto')doc.display.curve=doc.linear?'film':'plain';
  for(const m of doc.masks)if(!asked.has(m.name))doc.notes.push({text:'The mask "'+m.name+'" is not used by any edit'});
  const full=outSize(g.frame,size?[size.width,size.height]:[0,0],size&&doc.edits.find(e=>e.kind==='size'));doc.width=full[0];doc.height=full[1];
  for(const x of doc.exports){[x.width,x.height]=x.want[0]||x.want[1]?outSize(g.frame,x.want,x):full;if(x.format==='jpeg'&&Math.max(x.width,x.height)>65500)end('A JPEG can be 65500 points wide at most',x);}
  // An original is never written to, whatever the code says.
  const same=f=>{let r=f;try{r=fs.realpathSync.native(f);}catch{}return folded(r);},guarded=new Set([doc.file,...used].map(same));
  doc.guard=f=>{if(guarded.has(same(f)))throw Error('This would write over '+path.basename(f)+', which the photo is made from. Choose another name');};
  for(const x of doc.exports)try{doc.guard(x.path);}catch(e){end(e.message,x);}
  // Where an export goes when somebody names another folder. Its own folders are kept below that one, so that
  // web/a.jpg and print/a.jpg stay two files. What leads out of the folder is left away.
  doc.target=(x,to)=>{
    if(!to)return x.path;const into=q=>path.join(path.resolve(to),...(path.isAbsolute(q.file)||/^[a-z]:/i.test(q.file)?[path.basename(q.file)]:q.file.split(/[\\/]+/).filter(w=>w&&w!=='.'&&w!=='..'))),f=into(x);
    for(const q of doc.exports)if(q!==x&&folded(into(q))===folded(f))throw Object.assign(Error(x.file+' and '+q.file+' would be one file in '+to+'. Give one of them another name'),{line:x.line,site:x.site,file:doc.file});
    return f;
  };
  // The picture as it stands after one edit. Groups that are still open there are closed as they are.
  doc.at=until=>{
    let i=doc.edits.length-1;if(until!==undefined&&until!==null&&until!==''){i=doc.edits.findIndex(e=>e.id===String(until));if(i<0&&/^\d+$/.test(String(until)))i=Number(until)-1;if(!(i>=0&&i<doc.edits.length))throw Error('There is no edit "'+until+'". This photo has 1 to '+doc.edits.length+', or use a name like '+doc.edits.at(-1).id);}
    let {node:n,groups:o}=after[i];for(const q of [...o].reverse())n=q.on?node('group',{},{in:q.input,sub:n,mask:q.mask,opacity:q.opacity,blend:q.mode}):q.input;return n;
  };
  doc.top=doc.at();return doc;
}
const SPACE={exposure:'linear light',white:'linear light',contrast:'perceptual scale',curve:'perceptual scale',levels:'perceptual scale',tone:'judged on the perceptual scale, applied in linear light',saturation:'OKLab',vibrance:'OKLab',hsl:'OKLab',recolor:'OKLab',monochrome:'linear light',sharpen:'brightness on the perceptual scale',blur:'linear light',grain:'perceptual scale',vignette:'linear light',heal:'perceptual scale',clone:'linear light',remove:'perceptual scale',patch:'perceptual scale'};
// The crop says which part is seen. It moves nothing: places in the code stay places in the
// opened picture, so a crop can change at any time and every mask stays where it was.
function frame(g,c,doc){
  const W=g.width,H=g.height;if(!c)return {x:0,y:0,w:W,h:H,turn:0,flip:'none'};
  const a=c.turn*Math.PI/180,C=Math.abs(Math.cos(a)),S=Math.abs(Math.sin(a)),side=Math.round(c.turn/90)%2!==0;let {x,y,width:w,height:h}=c;
  if(w<0||h<0)throw Error('A crop cannot be smaller than nothing');
  if(!w&&!h){const p=side?H:W,q=side?W:H,s=Math.min(1,W/(p*C+q*S),H/(p*S+q*C));w=p*s;h=q*s;if(!x&&!y){x=(W-w)/2;y=(H-h)/2;}}
  else{if(!w)w=h*W/H;if(!h)h=w*H/W;}
  if(!c.turn||side&&Math.abs(c.turn)%90===0||Math.abs(c.turn)===180){x=Math.round(x*2)/2;y=Math.round(y*2)/2;w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));if(!c.turn){x=Math.round(x);y=Math.round(y);}}
  const cx=x+w/2,cy=y+h/2,cs=Math.cos(a),sn=Math.sin(a),out=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].some(([u,v])=>{const X=cx+u*cs+v*sn,Y=cy-u*sn+v*cs;return X<-.51||Y<-.51||X>W+.51||Y>H+.51;});
  if(out){if(!c.turn)throw Error('The crop reaches outside the picture, which is '+W+' by '+H+' points');doc.notes.push({text:'The turned crop reaches over the picture. Its corners stay empty. Leave width and height out and it will fit',edit:'crop.1'});}
  return {x:neat(x),y:neat(y),w:neat(w),h:neat(h),turn:c.turn,flip:c.flip};
}
function outSize(f,[w,h],e){
  if(!w&&!h)return [Math.max(1,Math.round(f.w)),Math.max(1,Math.round(f.h))];if(!h)h=w*f.h/f.w;else if(!w)w=h*f.w/f.h;
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));const want=w*f.h/f.w;
  if(Math.abs(want-h)>Math.max(1,h*.006))throw Object.assign(Error(w+' by '+h+' would stretch the picture, which is '+Math.round(f.w)+' by '+Math.round(f.h)+'. Give only the width, or crop first'),{line:e?.line,site:e?.site});return [w,h];
}
module.exports={read,strokes,write,sha,GLOBAL,ADJUST};
