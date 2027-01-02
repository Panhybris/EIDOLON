// Validate a recorded .eid edit and resolve media before starting a render.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const E = require('../../src/node');
const {position} = require('./place');

function command(bin, args, cwd) {
  const r = spawnSync(bin,args,{cwd,windowsHide:true,maxBuffer:64*1024*1024});
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(bin + ' failed\n' + r.stderr.toString().slice(-1800));
  return r;
}
function probe(file) {
  const res = command('ffprobe',['-v','error','-show_streams','-show_format','-of','json',file]);
  return JSON.parse(res.stdout);
}
// Sample all attached layers in one forward simulation. Check the generation
// as well as the slot so a destroyed object never hands its track to a new one.
function follow(p,game,film) {
  const attached=p.layers.filter(a=>a.follow!==undefined);
  if (!attached.length) return;
  const count=film.edits.length, hz=game.c.cfg.tick;
  if (!Number.isFinite(hz) || hz<=0 || hz>10000) throw Error('Invalid simulation tick rate');
  let tick=0;
  const last=Math.max(...attached.map(a=>a.last));
  for(let i=0;i<last;i++) {
    const target=Math.floor(i*hz/p.fps);
    game.step(target-tick); tick=target;
    if(film.edits.length!==count) throw Error('Declare film edits during startup only');
    for(const a of attached) {
      if(i<a.first || i>=a.last) continue;
      const slot=a.follow&65535;
      if(!slot || !game.p('alive',slot) || game.p('gen',slot)!==(a.follow>>>16))
        throw Error(a.line+' — tracked entity is gone at frame '+i);
      const point=[Math.round(a.x+game.p('x',slot)),Math.round(a.y+game.p('y',slot))];
      if(!point.every(Number.isSafeInteger)) throw Error('Invalid tracked position at frame '+i);
      (a.motion??=[]).push(point);
    }
  }
}
// options: text instead of the file's own, callSites for an editor, and stores that remember
// what was asked of media files and of 3D shots, so that the next look at the same edit is quick.
function read(file, params = new Map(), seed = 1, options = {}) {
  const folder = path.dirname(path.resolve(file));
  const film = { edits:[], params, used:new Set(), controls:new Map() };
  const game = E.run(options.text ?? fs.readFileSync(file,'utf8'), { folder, film, seed, callSites:options.callSites, cache:options.cache });
  try {
    const p = resolve(film,params,folder,file,options);
    p.controls=Array.from(film.controls.values(),c=>({...c,value:c.type==='num'?Number(params.get(c.name)??c.default):params.get(c.name)??c.default}));
    follow(p,game,film);
    return p;
  } finally { game.game.team?.stop(); }
}
function resolve(film,params,folder,file,options={}) {
  for (const k of params.keys()) if (!film.used.has(k)) throw Error('Unknown film parameter "' + k + '"');
  const p = {layers:[],audio:[],warnings:[]}, media = options.media ?? new Map(), shots = options.shots ?? new Map();
  const stamp = f => { const s = fs.statSync(f); return f+'|'+s.size+'|'+s.mtimeMs; };
  // Where a layer comes from in the code, and what was said about it afterwards. Not part of the plan.
  const from = a => Object.defineProperties(a,{declaration:{value:edit},changes:{value:[]}});
  let current, edit;
  const fail = s => {
    const e = edit?.declaration ?? edit;
    throw Object.assign(Error((e?.line || file) + ' — ' + s),{site:e?.site,plain:s});
  };
  const range = (n,l,h,k) => { if (!Number.isFinite(n) || n<l || n>h) fail(k+' must be within '+l+'..'+h); };
  const color = c => {
    if (!/^#?[\da-fA-F]{6}$/.test(c)) fail('Write a six-digit RGB colour');
    return '0x'+c.replace('#','');
  };
  const asset = name => {
    const f = path.resolve(folder,name);
    if (!fs.statSync(f,{throwIfNoEntry:false})?.isFile()) fail('Missing file '+name);
    return f;
  };
  const track = (f,kind,need) => {
    const id = stamp(f);
    if (!media.has(id)) media.set(id,probe(f));
    const data = media.get(id);
    const s = data.streams.find(s=>s.codec_type===kind);
    if (!s) fail('No '+kind+' stream in '+f);
    const d = Number(s.duration ?? data.format.duration);
    const still = kind==='video' && /^(png|jpeg|webp|bmp|tiff|exr)_pipe$|^image2$/.test(data.format.format_name);
    if (!still && Number.isFinite(d) && need > d+0.001) fail(path.basename(f)+' ends at '+d+' s, need '+need+' s');
    return still;
  };
  const interval = (at,d) => {
    range(at,0,p.duration,'Start');
    range(d,1/p.fps-1e-8,p.duration-at+1e-8,'Duration');
  };
  for (edit of film.edits) {
    const {values:v,line}=edit;
    const kind=edit.kind==='scene'?'clip':edit.kind;
    if (v.some(n=>typeof n==='number' && !Number.isFinite(n))) fail('Non-finite edit value');
    if (kind==='begin') {
      if (p.width) fail('Use only one film_begin');
      const [width,height,fps,duration]=v;
      range(width,16,8192,'Width'); range(height,16,8192,'Height');
      if (width%2 || height%2) fail('Use even output dimensions');
      range(fps,1,120,'Frames per second'); range(duration,1/fps,86400,'Duration');
      const frames=Math.round(fps*duration);
      if (Math.abs(frames-fps*duration)>1e-6) fail('Duration must cover whole frames');
      Object.assign(p,{width,height,fps,duration,frames});
      Object.defineProperty(p,'declaration',{value:edit});
    } else if (!p.width) fail('Start with film_begin');
    else if (kind==='drawn') {
      // A drawn figure stands with its feet at x,y. Its drawings come from tools/trace_drawing.py.
      const [name,at,d,pose,x,y,height]=v, drawn=require('./drawn');
      interval(at,d); range(height,8,16384,'Height of the figure');
      current={kind,at,d,x,y,height,line,keys:[],opacity:1,fadeIn:0,fadeOut:0,start:1,end:1,rate:12,thick:1,acts:[],file:asset(name)};
      try { Object.assign(current,drawn.pose(drawn.open(current.file),pose)); } catch(e) { fail(e.message); }
      p.layers.push(from(current));
    } else if (kind==='shape') {
      // A flat shape from the points of its edge: "x,y x,y x,y". round above 0 makes soft corners.
      const [rgb,at,d,points,round]=v, q=points.trim().split(/[\s;]+/).map(s=>s.split(',').map(Number));
      interval(at,d); range(round,0,1,'Roundness');
      if (q.length<3||q.length>4096||q.some(a=>a.length!==2||!a.every(Number.isFinite))) fail('Write at least three points like "0,700 640,520 1280,700"');
      color(rgb); current={kind,at,d,x:0,y:0,line,keys:[],opacity:1,fadeIn:0,fadeOut:0,start:1,end:1,points:q,round,rgb:'#'+rgb.replace('#','')};
      p.layers.push(from(current));
    }
    else if (kind==='gradient') {
      // A soft change of colours from top to bottom: "#3b3f73 #d98a8c #fde6c0".
      const [stops,at,d,x,y,w,h]=v, list=stops.trim().split(/[\s,]+/).map(c=>'#'+c.replace('#',''));
      interval(at,d); range(w,1,8192,'Layer width'); range(h,1,8192,'Layer height'); if(list.length<2) fail('A gradient needs two colours or more'); list.forEach(color);
      current={kind,at,d,x,y,w,h,line,keys:[],opacity:1,fadeIn:0,fadeOut:0,start:1,end:1,stops:list};
      p.layers.push(from(current));
    }
    else if (['clip','disc','card','title'].includes(kind)) {
      const [value,at,d,...args]=v;
      interval(at,d);
      const offset=kind==='clip'?args.shift():0;
      const [x,y,w,h]=args;
      current={kind,at,d,x,y,offset,line,keys:[],opacity:1,fadeIn:0,fadeOut:0,start:1,end:1};
      if (kind==='disc') {
        range(w,1,4096,'Disc diameter'); range(h,0,w/2,'Ring thickness');
        Object.assign(current,{w,h:w,stroke:h,color:color(value)});
      } else if (kind==='title') {
        range(w,1,2048,'Text size');
        if (!value || value.includes('\0')) fail('Empty or invalid title');
        Object.assign(current,{text:value,size:w,color:color(h)});
      } else {
        range(w,1,8192,'Layer width'); range(h,1,8192,'Layer height');
        Object.assign(current,{w,h});
        if (kind==='clip') {
          range(offset,0,1e8,'Source offset');
          current.file=asset(value);
          if (edit.kind==='scene') {
            if (!/\.eid$/i.test(value)) fail('film_scene expects an EIDOLON source file');
            current.scene={controls:[],shutter:0,samples:1};
          }
        } else current.color=color(value);
      }
      p.layers.push(from(current));
    } else if (kind==='audio') {
      const [bus,name,at,d,offset,gain]=v;
      if (!['voice','bed','effect'].includes(bus)) fail('Expected voice, bed or effect');
      range(offset,0,1e8,'Source offset'); range(gain,0,16,'Gain'); interval(at,d);
      const f=asset(name);
      track(f,'audio',offset+d);
      p.audio.push(from({file:f,bus,at,d,offset,gain,line}));
      current=null;
    } else if (kind==='master') {
      range(v[0],-40,-10,'LUFS'); range(v[1],-9,0,'True peak');
      p.master=from({lufs:v[0],peak:v[1]});
    } else if (kind==='grade') {
      p.lut=asset(v[0]);
      if (!/\.cube$/i.test(p.lut)) fail('A grade needs a .cube LUT');
    } else {
      if (!current) fail('Put film_'+kind+' after a visual layer');
      const a=current;
      a.changes.push(edit);
      if (kind==='control'||kind==='param') {
        if (!a.scene) fail('Put film_'+kind+' after film_scene');
        if (!v[0] || v[0].includes('=') || a.scene.controls.some(c=>c[0]===v[0])) fail('Invalid or duplicate control '+v[0]);
        a.scene.controls.push([v[0],String(v[1])]);
      } else if (kind==='shutter') {
        if (!a.scene) fail('Put film_shutter after film_scene');
        range(v[0],0,360,'Shutter angle'); range(v[1],1,32,'Time samples');
        if((v[0]>0)!==(v[1]>1)) fail('An open shutter needs multiple time samples, a closed shutter needs one');
        [a.scene.shutter,a.scene.samples]=v;
      } else if (['rate','walk','flip','ink','mood','blink','gaze','say','breath','act','wind','light','shadow'].includes(kind)) {
        if (a.kind!=='drawn') fail('Put '+kind+' after drawn');
        const within=(t,long)=>{ range(t,0,a.d,'Start inside the layer'); if(long!==undefined) range(long,0,60,'Length'); };
        if (kind==='rate') { range(v[0],1,120,'Drawings per second'); a.rate=v[0]; }
        else if (kind==='walk') { range(v[0],.05,8,'Walking speed'); if(!a.steps&&!a.figure) fail('"'+a.pose+'" has no steps to walk with. Draw a movement with one foot on the ground'); a.walk=v[0]; if(a.figure&&!a.acts.some(e=>e.act)) a.acts.push({act:'walk',at:0}); }
        else if (kind==='act') { if(!a.figure) fail('Only a figure with bones can act. "'+a.pose+'" is a drawing'); const L=require('./drawnbones').library(); if(!L[v[0]]) fail('There is no movement "'+v[0]+'". There are '+Object.keys(L).join(', ')); within(v[1]); a.acts.push({act:v[0],at:v[1]}); }
        else if (kind==='wind') { range(v[0],0,10,'Wind'); a.wind=v[0]; }
        else if (kind==='flip') a.flip=v[0]!==0;
        else if (kind==='ink') { range(v[0],0,8,'Thickness of the lines'); a.thick=v[0]; }
        else if (kind==='light') { color(v[0]); range(v[1],0,1,'Strength of the light'); a.light={rgb:'#'+v[0].replace('#',''),much:v[1],from:v[2]}; }
        else if (kind==='shadow') { range(v[0],0,4,'Length of the shadow'); range(v[1],-6,6,'Lean of the shadow'); range(v[2],0,1,'Darkness of the shadow'); a.shadow={long:v[0],lean:v[1],much:v[2]}; }
        else if (kind==='breath') { range(v[0],0,10,'Breath'); a.breath=v[0]; }
        else if (kind==='mood') { const M=require('./drawn').MOODS; if(!M[v[0]]) fail('There is no mood "'+v[0]+'". There are '+Object.keys(M).join(', ')); within(v[1],v[2]); a.acts.push({mood:v[0],at:v[1],over:v[2]}); }
        else if (kind==='blink') { within(v[0]); a.acts.push({blink:true,at:v[0]}); }
        else if (kind==='gaze') { range(v[0],-1,1,'Look to the side'); range(v[1],-1,1,'Look up or down'); within(v[2],v[3]); a.acts.push({look:[v[0],v[1]],at:v[2],over:v[3]}); }
        else { within(v[1],v[2]); if(!v[0].trim()) fail('Nothing to say'); a.acts.push({say:v[0],at:v[1],long:v[2]||Math.max(.3,v[0].length*.065)}); }
      } else if (kind==='follow') {
        if (a.keys.length || a.follow!==undefined) fail('Use a single motion source per layer');
        a.follow=v[0];
      } else if (kind==='speed') {
        if (a.kind!=='clip') fail('Only a video clip can change speed');
        v.forEach(s=>range(s,0.05,16,'Playback speed'));
        [a.start,a.end]=v;
      } else if (kind==='mask') {
        if (a.kind==='title'||a.kind==='drawn'||a.kind==='shape'||a.kind==='gradient') fail('Masks apply to clips and cards');
        a.mask=asset(v[0]);
        a.maskStill=track(a.mask,'video',a.d);
      } else if (kind==='opacity') {
        range(v[0],0,1,'Opacity'); a.opacity=v[0];
      } else if (kind==='fade') {
        range(v[0],0,a.d,'Fade in'); range(v[1],0,a.d-v[0]+1e-8,'Fade out');
        [a.fadeIn,a.fadeOut]=v;
      } else if (kind==='move'||kind==='key') {
        if (a.follow!==undefined) fail('Use either keyframes or entity tracking');
        const [t,x,y]=kind==='key'?v:[a.d,...v];
        if (t <= (a.keys.at(-1)?.t ?? 0) || t>a.d || a.keys.length>=128) fail('Use up to 128 increasing local key times inside the layer');
        a.keys.push(Object.defineProperty({t,x,y,smooth:kind==='move'},'declaration',{value:edit}));
      }
    }
  }
  if (!p.layers.length && !options.draft) fail('Add at least one visual layer');
  if (p.master && !p.audio.length) fail('Mastering needs an audio track');
  for (const a of p.layers) {
    edit=a;
    if (a.file && a.kind!=='drawn') {
      a.take=a.d*(a.start+a.end)/2;
      if(a.scene) {
        const id=stamp(a.file)+JSON.stringify(a.scene.controls);
        if (!shots.has(id)) {
          const {fps,frames,spp,controls,guards,focus}=require('./studio/build').compile(a.file,new Map(a.scene.controls));
          shots.set(id,{fps,frames,spp,controls,guards,focus});
        }
        const scene=shots.get(id);
        if (a.offset+a.take>scene.frames/scene.fps+.00001) fail('3D shot too short for this edit');
        if (scene.spp%a.scene.samples) fail('Time samples must divide the sample budget');
        Object.assign(a.scene,{fps:scene.fps,frames:scene.frames,spp:scene.spp,parameters:scene.controls,
          checkMotion:!!(scene.guards.length||scene.focus.length)});
        a.still=false;
      } else a.still=track(a.file,'video',a.offset+a.take);
      if (a.still && (a.offset||a.start!==1||a.end!==1)) fail('Still pictures have no offset or speed');
    }
    a.first=Math.round(a.at*p.fps+1e-8);
    a.last=Math.round((a.at+a.d)*p.fps+1e-8);
    if (a.last<=a.first) fail('The visual layer does not cover a frame');
  }
  return p;
}
function inspect(p, frame) {
  const time=frame/p.fps;
  const layers=[];
  for (const [index,a] of p.layers.entries()) {
    if (frame<a.first||frame>=a.last) continue;
    const t=(frame-a.first)/p.fps;
    const [x,y]=a.motion?.[frame-a.first]??position(a,t);
    const speed=a.start+(a.end-a.start)*t/a.d;
    const source=a.kind==='clip'?a.offset+t*(a.start+speed)/2:undefined;
    const shown=a.kind==='drawn'?require('./drawn').moment(a,p.fps,frame-a.first):null;
    layers.push({index,kind:a.kind,line:a.line,x:Math.round(shown?.x??x),y:Math.round(shown?.y??y),source,...(shown?{drawing:shown.drawing}:{})});
  }
  return {frame,time,layers,audio:p.audio.filter(a=>time>=a.at && time<a.at+a.d).map(a=>a.line)};
}
function audit(p) {
  // A nested 3D shot may have focus or framing obligations. Check each take once.
  const seenTakes=new Set();
  for(const a of p.layers) if(a.scene?.checkMotion) {
    const id=JSON.stringify([a.file,a.scene.controls]);
    if(seenTakes.has(id)) continue;
    seenTakes.add(id);
    const child=command(process.execPath,[path.join(__dirname,'../../tools/eid.js'),'studio','check',a.file,
      ...a.scene.controls.flatMap(([k,v])=>['--set',k+'='+v])]);
    for(const w of JSON.parse(child.stdout.toString()).warnings)
      p.warnings.push(path.basename(a.file)+' source frame '+w.firstFrame+' — '+w.track+' '+w.rule+' ('+w.frames+' frames)');
  }
  const seen=new Set(), warn=(s,i)=>{if(!seen.has(s)){seen.add(s);p.warnings.push('Frame '+i+' — '+s);}};
  for (let i=0;i<p.frames;i++) {
    const {layers}=inspect(p,i);
    if (!layers.length) warn('No visible layers scheduled',i);
    for (const {index,x,y,line} of layers) {
      const a=p.layers[index];
      if (a.kind==='drawn'?x+a.height*.5<=0||x-a.height*.5>=p.width||y<=0||y-a.height>=p.height:x>=p.width||y>=p.height||(a.w && x+a.w<=0)||(a.h && y+a.h<=0)) warn(line+' is outside the picture',i);
      if (a.kind==='title' && (x<0||y<0||y+a.size>p.height)) warn(line+' title may be cropped',i);
    }
  }
  return p.warnings;
}
module.exports={command,probe,read,inspect,audit,position};
