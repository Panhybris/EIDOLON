// One frame of a 3D film as light, before any display curve. Made by the renderer once and kept in
// the computer's folder for passing files. Its name comes from what the renderer gets, so
// a change in any file the film is made from, however deep, gives a new picture.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const mark=f=>{const s=fs.statSync(f,{throwIfNoEntry:false});return s?s.isFile()?s.size+'/'+s.mtimeMs:'folder':'none';};
const known=new Map();
// What the film is made of. An editor asks again after every key, so the answer is kept as long as
// every file that was read, and every file that was looked for, is still as it was.
function weigh(file,frame,samples){
  const key=file+'|'+frame+'|'+samples,was=known.get(key);if(was&&was.files.every(([f,m])=>mark(f)===m))return was;
  const r=spawnSync(process.execPath,[path.join(__dirname,'weigh.js'),file,String(frame),String(samples)],{windowsHide:true,encoding:'utf8',maxBuffer:1e8});
  if(r.status!==0)throw Error('The film '+path.basename(file)+' does not run: '+((r.stderr||'').trim().split(/\r?\n/)[0]||'it ended too early').slice(0,300));
  const v=JSON.parse(r.stdout.slice(r.stdout.lastIndexOf('\n')));v.files=v.files.map(f=>[f,mark(f)]);known.set(key,v);return v;
}
function still(file,frame,samples){
  const film=weigh(file,frame,samples);if(frame>=film.frames)throw Error('This film has frames 0 to '+(film.frames-1));
  const bin=path.resolve(__dirname,'../../build/bin/eidolon-film'+(process.platform==='win32'?'.exe':'')),h=crypto.createHash('sha256').update(film.id);
  // A new renderer may draw the same film another way.
  h.update(mark(bin.replace(/\.exe$/,'')+'.dll'));const id=h.digest('hex').slice(0,24),home=path.join(os.tmpdir(),'eidolon-photo'),out=path.join(home,id+'.exr');
  if(!fs.existsSync(out)){
    fs.mkdirSync(home,{recursive:true});const part=path.join(home,id+'.'+process.pid+'.exr');
    const r=spawnSync(process.execPath,[path.resolve(__dirname,'../../../tools/eid.js'),'studio','frame',file,'--frame',String(frame),'--spp',String(samples),'--out',part],{windowsHide:true,encoding:'utf8'});
    const lines=(r.stderr||r.stdout||'').trim().split(/\r?\n/);
    if(r.status!==0||!fs.existsSync(part))throw Error('The film could not be rendered: '+(lines.find(l=>/exception|error/i.test(l))||lines.at(-1)).slice(0,300));
    require('./io').move(part,out);
  }
  return {file:out,id,exposure:film.exposure};
}
module.exports={still,weigh};
