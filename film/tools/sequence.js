// Split a shot at exact frame boundaries. Never append a different edit
// to an existing folder. Record checksums only after the batch succeeds.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {render}=require('./compose');
const {command}=require('./edit');
function checksum(file) {
  const fd=fs.openSync(file,'r'), block=Buffer.alloc(1024*1024), h=createHash('sha256');
  try {
    let n;
    while ((n=fs.readSync(fd,block))>0) h.update(block.subarray(0,n));
    return h.digest('hex');
  } finally { fs.closeSync(fd); }
}
function sequence(p,{out,codec='png',start=0,end=p.frames,resume},font) {
  start=Number(start); end=Number(end);
  if(!out || !['png','exr'].includes(codec)) throw Error('Choose --out DIR and --codec png or exr');
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>p.frames)
    throw Error('Use a nonempty frame interval within 0..'+p.frames);
  const dir=path.resolve(out);
  if (dir.includes('%')) throw Error('Use a sequence directory without a percent sign');
  const files=new Set([p.lut,font,...p.layers.flatMap(a=>[a.file,a.mask]),__filename,require.resolve('./compose')].filter(Boolean));
  if (p.layers.some(a=>['drawn','shape','gradient'].includes(a.kind))) files.add(require.resolve('./drawn')).add(require.resolve('./drawnface'));
  if (p.layers.some(a=>a.scene)) {
    for (const name of fs.readdirSync(path.join(__dirname,'studio')).filter(n=>/\.js$|^package-lock\.json$/.test(n)))
      files.add(path.join(__dirname,'studio',name));
    for(const name of ['eidolon-film.dll','shaders/studio.spv','shaders/post.spv'])
      files.add(path.resolve(__dirname,'../build/bin',name));
  }
  if(!font && process.platform==='win32' && p.layers.some(a=>a.kind==='title'))
    files.add(path.join(process.env.WINDIR||'C:/Windows','Fonts','arialbd.ttf'));
  const version=command('ffmpeg',['-version']).stdout.toString();
  const key=createHash('sha256').update(JSON.stringify([p,codec,version,[...files].map(checksum)])).digest('hex');
  const index=path.join(dir,'sequence.json');
  if(!fs.existsSync(dir)) fs.mkdirSync(dir);
  const entries=fs.readdirSync(dir);
  if(entries.length) {
    if(!resume || !fs.existsSync(index)) throw Error('Use an empty directory or --resume a matching sequence');
    if(JSON.parse(fs.readFileSync(index,'utf8')).key!==key) throw Error('Edit, codec, source media or renderer changed. Use a new directory');
  } else fs.writeFileSync(index,JSON.stringify({key,codec,frames:p.frames,fps:p.fps}),{flag:'wx'});
  const name=i=>path.join(dir,'frame-'+String(i).padStart(8,'0')+'.'+codec);
  const complete=new Map();
  for(const entry of entries) if(/^batch-\d+-\d+\.json$/.test(entry)) {
    const {from,hashes}=JSON.parse(fs.readFileSync(path.join(dir,entry),'utf8'));
    hashes.forEach((v,i)=>complete.set(from+i,v));
  }
  let rendered=0,from;
  function flush(until) {
    if(from===undefined) return;
    const pattern=path.join(dir,'frame-%08d.'+codec);
    render(p,{font,codec,out:pattern,range:[from,until]});
    const hashes=Array.from({length:until-from},(_,i)=>checksum(name(from+i)));
    fs.writeFileSync(path.join(dir,'batch-'+from+'-'+until+'.json'),JSON.stringify({from,hashes}),{flag:'wx'});
    rendered+=until-from;
    from=undefined;
  }
  for(let i=start;i<end;i++) {
    if(complete.has(i)) {
      if(!fs.existsSync(name(i))||checksum(name(i))!==complete.get(i)) throw Error('Missing or modified frame '+i+'. Use a fresh directory');
      flush(i);
    } else {
      if(fs.existsSync(name(i))) throw Error('Unverified file at frame '+i+'. Use a fresh directory');
      from??=i;
      if(i-from===31) flush(i+1);
    }
  }
  flush(end);
  return {dir,codec,start,end,rendered,reused:end-start-rendered};
}
module.exports={sequence};
