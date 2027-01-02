'use strict';
// eid character: a sheet or a folder of drawings becomes a figure for films, with one command.
// What is done already is kept, so that a second run only does what changed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),{spawnSync}=require('node:child_process');
const HELP=`eid character FOLDER|SHEET --name NAME

Give a folder with drawings of your character, or one sheet with all sides on a plain background.
You get NAME.ink, a figure that films can show, and NAME-check.jpg with your drawings above and
the copies below. Nothing leaves this computer.

  --names front,three,side,back  What the figures on a sheet are, from left to right
  --photos                       The pictures are photos. Shows the way to a realistic person
  --touch HAND.json              What a person corrected by hand (eyes, bones, wrong lines)
  --colours 40                   How many colours the copy may use
  --holes yes|no                 Gaps inside the figure are background. On white paper the answer
                                 is no unless you say yes, because eyes and shirts are white too
  --flat yes|no                  Flat colours like a cartoon (yes) or painted (no). Found by itself
  --again                        Do everything again

Drawings named walk_0, walk_1, walk_2 become one movement called "walk".`;
class Trouble extends Error {}
const say=text=>console.log(text);
const sum=data=>crypto.createHash('sha256').update(data).digest('hex').slice(0,20);
const short=p=>{const r=path.relative(process.cwd(),p);return (r.startsWith('..')||path.isAbsolute(r)?path.resolve(p):r).replaceAll('\\','/');};
const quote=p=>/[\s()&]/.test(p)?'"'+p+'"':p;
let interpreter;
function python(){
  if(interpreter)return interpreter;
  for(const name of [process.env.EID_PYTHON,'python','python3'].filter(Boolean)){
    const r=spawnSync(name,['-c','import numpy,scipy,PIL,numba'],{encoding:'utf8',windowsHide:true});
    if(r.status===0)return interpreter=name;
    if(!r.error&&/No module named '?(\w+)/.test(r.stderr))throw new Trouble('Python is there, but a part is missing: '+RegExp.$1+'. Install it with: '+name+' -m pip install numpy scipy pillow numba');
  }
  throw new Trouble('Python 3 was not found. Tracing needs it. Install it from python.org and then run: python -m pip install numpy scipy pillow numba');
}
function run(tool,args,show,again=false){
  const r=spawnSync(python(),[path.join(__dirname,tool),...args],{encoding:'utf8',windowsHide:true,maxBuffer:1<<28,env:{...process.env,PYTHONIOENCODING:'utf8'}});
  if(show)for(const line of r.stdout.split(/\r?\n/))show(line);
  let last;try{last=JSON.parse(r.stdout.trim().split('\n').pop());}catch{}
  if(last?.trouble)throw new Trouble(last.trouble);
  if(r.status!==0){
    const why=(r.stderr||'').trim().split('\n').pop()||'it stopped without a reason';
    if(/Insufficient system resources|MemoryError|paging file|Unable to allocate|BrokenProcessPool/i.test(r.stderr||'')){
      if(again)throw new Trouble('The computer has no memory left. Close other programs and run the same command again. What is done already is kept.');
      say('The computer is short of memory. Trying once more in five seconds.');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5000);return run(tool,args,show,true);
    }
    throw new Trouble('The step '+tool+' failed: '+why);
  }
  return last;
}
const load=file=>{const b=fs.readFileSync(file);return JSON.parse(b[0]===31&&b[1]===139?zlib.gunzipSync(b):b);};
function options(args){
  const o={},files=[],values=['name','names','touch','colours','holes','flat'],flags=['photos','again'];
  for(let i=0;i<args.length;i++){
    const a=args[i];
    if(!a.startsWith('--')){files.push(a);continue;}
    const k=a.slice(2);
    if(flags.includes(k))o[k]=true;
    else if(values.includes(k)){
      if(args[i+1]===undefined||args[i+1].startsWith('--'))throw new Trouble('Something has to follow '+a+'.');
      o[k]=args[++i];
    }else throw new Trouble('There is no option '+a+'.\n\n'+HELP);
  }
  if(files.length!==1)throw new Trouble(files.length?'Give one folder or one sheet, not '+files.length+'.':HELP);
  if(!o.name)throw new Trouble('Give the character a name, for example: --name hero');
  if(!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,60}$/u.test(o.name))throw new Trouble('A name has letters, numbers, spaces, - and _ only. "'+o.name+'" has something else in it.');
  if(o.colours!==undefined&&!(Number.isInteger(+o.colours)&&+o.colours>=4&&+o.colours<=120))throw new Trouble('--colours needs a whole number from 4 to 120.');
  if(o.holes!==undefined&&!['yes','no'].includes(o.holes))throw new Trouble('--holes needs yes or no.');
  if(o.flat!==undefined&&!['yes','no'].includes(o.flat))throw new Trouble('--flat needs yes or no.');
  if(o.touch&&!fs.existsSync(o.touch))throw new Trouble('There is no file '+o.touch+'.');
  return {...o,input:files[0]};
}
// Files called hero-walk_0, hero-walk_1, hero-front: the part that all of them share says nothing.
function titles(files){
  const stems=files.map(f=>path.basename(f).replace(/\.[^.]+$/,''));
  let share='';
  if(stems.length>1){
    share=stems.reduce((a,b)=>{let i=0;while(i<a.length&&a[i]===b[i])i++;return a.slice(0,i);});
    share=share.slice(0,Math.max(share.lastIndexOf('-'),share.lastIndexOf('_'),share.lastIndexOf(' '))+1);
    // walk_0, walk_1 and nothing else: "walk_" is the name of the movement.
    if(stems.some(s=>/^\d*$/.test(s.slice(share.length))))share=share.replace(/[^-_ ]+[-_ ]$/,'');
  }
  const used=new Map();
  return stems.map((s,i)=>{
    const name=s.slice(share.length).trim().replace(/[\s.]+/g,'_').replace(/[^\p{L}\p{N}_-]/gu,'')||'drawing_'+i;
    if(used.has(name.toLowerCase()))throw new Trouble('Two drawings would both be called "'+name+'": '+path.basename(files[used.get(name.toLowerCase())])+' and '+path.basename(files[i])+'. Rename one.');
    used.set(name.toLowerCase(),i);return name;
  });
}
const clip=name=>name.match(/^(.+?)[_-]?\d+$/)?.[1]??name;
function photos(o){
  const at=fs.statSync(o.input).isDirectory()?o.input:path.dirname(o.input),p=n=>quote(path.join(at,n).replaceAll('\\','/'));
  const person=p(o.name+'.glb'),look=p(o.name+'.json'),marks=p('marks.json'),tint=p(o.name+'-skin.png'),locks=p(o.name+'-locks.json'),folds=p(o.name+'-folds.npy');
  say(`These are photos or painted pictures without a plain background. A realistic person is not made
with one command yet. These steps exist today. They run on this computer.

1. By hand, about 10 minutes: mark the lines of the face in front, three-quarter and side
   pictures and write them to ${marks}. docs/CHARACTERS.md shows how.
2. Camera and face, 15 s:
   python tools/fit_face.py film/people female ${marks} ${look}
3. Head, body and clothes, 70 s, later 30 s:
   python tools/film_person.py film/people female ${person} --fine 1.0 --look ${look} --drape ${folds}
4. Skin colours from the pictures, 30 s, then step 3 again:
   python tools/trace_skin.py ${person} ${look} ${marks} ${tint}
5. Hair along locks that you draw over the pictures, 20 s, then step 3 again:
   python tools/trace_hair.py ${person} ${look} ${locks}
6. Look at it beside the pictures, 25 s a view:
   python tools/beside.py ${person} ${look} ${marks} ${p(o.name+'-check.png')}

A man needs film/people male instead of female. A real person has to agree first.
If these are drawings after all, give them one even background colour, or cut them out and save
them as PNG, and run the same command again.`);
}
// A movement walks when its steps lead somewhere. Breathing on the spot does not.
const striding=(F,c)=>{const s=F.clips[c].steps;return !!s&&Math.abs(s.reduce((a,b)=>a+b,0))>.12*(F.drawings[F.clips[c].drawings[0]]?.height||1);};
function starter(o,ink,F){
  const file=ink.replace(/\.ink$/,'.eid'),all=Object.keys(F.drawings),one=all.includes('front')?'front':all.find(n=>!/^(head_|detail_)/.test(n)&&!n.includes('.'))||all[0];
  const walk=Object.keys(F.clips).find(c=>striding(F,c)),other=all.includes('three')?'three':all.includes('side')?'side':null;
  const q=JSON.stringify,act=walk?`  drawn(${q(path.basename(ink))},2,2, ${q(walk)}, 300,660,560)\n  walk(1)\n`:`  drawn(${q(path.basename(ink))},2,2, ${q(other||one)}, 640,660,560)\n`;
  const text=`edit ${q(o.name)} 4s at 24 size 1280x720 {\n  gradient("#f6e3d3 #d9b8ae",0,4,0,0,1280,720)\n  drawn(${q(path.basename(ink))},0,2, ${q(one)}, 640,660,560)\n${act}}\n`;
  if(!fs.existsSync(file))fs.writeFileSync(file,text);
  return file;
}
function main(args){
  if(!args.length||args.includes('--help'))return say(HELP);
  const o=options(args),t0=Date.now(),seconds=()=>Math.round((Date.now()-t0)/100)/10;
  if(!fs.existsSync(o.input))throw new Trouble('There is nothing at '+o.input+'.');
  if(o.photos)return photos(o);
  const folder=fs.statSync(o.input).isDirectory(),home=folder?o.input:path.dirname(o.input),at=n=>path.join(home,n);
  const ink=at(o.name+'.ink'),check=at(o.name+'-check.jpg'),parts=at(o.name+'-parts'),book=path.join(parts,'steps.json');
  let done={};try{done=JSON.parse(fs.readFileSync(book,'utf8'));}catch{}
  if(o.again)done={};
  const old=new Map(Object.entries(done.files||{})),kinds=/\.(png|webp|jpe?g|bmp|tiff?)$/i;
  const listed=folder?fs.readdirSync(o.input).filter(f=>kinds.test(f)&&!f.startsWith('.')&&!/-check\.[^.]+$/.test(f)).sort():[path.basename(o.input)];
  const hash=Object.fromEntries(listed.map(f=>[f,sum(fs.readFileSync(at(f)))])),asked=JSON.stringify([o.names||'',o.holes||'']);
  // 1. What is it, and single drawings with a clear background.
  const same=done.asked===asked&&listed.length===old.size&&listed.every(f=>old.get(f)===hash[f])&&(done.parts||[]).every(n=>fs.existsSync(path.join(parts,n+'.png')))&&done.parts?.length;
  let names=done.parts||[];
  if(same)say('Single drawings: '+names.length+', already done.');
  else{
    const seen=run('split_sheet.py',['--look',o.input]);
    if(seen.kind==='photos')return photos(o);
    fs.mkdirSync(parts,{recursive:true});
    if(seen.kind==='sheet'){
      for(const n of names)fs.rmSync(path.join(parts,n+'.png'),{force:true});
      const r=run('split_sheet.py',[o.input,parts,...(o.names?['--names',o.names]:[]),...(o.holes?['--holes',o.holes]:[])]);
      names=[...r.figures,...r.heads,...r.details].map(x=>x.name);
      say('On the sheet: '+r.figures.length+' whole figure'+(r.figures.length===1?'':'s')+' ('+r.figures.map(x=>x.name).join(', ')+')'+(r.heads.length?', '+r.heads.length+' heads':'')+(r.details.length?', '+r.details.length+' details':'')+'.');
      if(!o.names)say('The names were given from left to right. If one is wrong, add --names with the right ones.');
      if(r.white&&!o.holes)say('The paper is white. Gaps between arms and body stay white, because eyes and shirts are white too. Add --holes yes if the figure has no white.');
      const low=Math.min(...r.figures.map(x=>x.height));
      if(low<300)say('The figures are only '+low+' points high. Fine lines will be rough. A larger sheet gives a cleaner copy.');
    }else{
      const files=seen.pictures.map(p=>p.file),names2=titles(files),tall=seen.pictures.map(p=>p.tall).filter(Boolean).sort((a,b)=>a-b),mid=tall[tall.length>>1];
      // Lines wider than five points are no longer seen as lines, so very large drawings become smaller.
      const scale=mid>1100?900/mid:1;
      if(scale!==1)say('The drawings are '+mid+' points high. They are traced at 900.');
      if(mid<300)say('The figures are only '+mid+' points high. Fine lines will be rough. Larger drawings give a cleaner copy.');
      const jobs=files.map((f,i)=>({from:path.resolve(f),to:path.resolve(parts,names2[i]+'.png'),scale,...(o.holes?{holes:o.holes==='yes'}:{}),name:path.basename(f)}))
        .filter(j=>o.again||done.asked!==asked||done.scale!==scale||old.get(j.name)!==hash[j.name]||!fs.existsSync(j.to));
      for(const n of names)if(!names2.includes(n))fs.rmSync(path.join(parts,n+'.png'),{force:true});
      if(jobs.length){const list=path.join(parts,'jobs.json');fs.writeFileSync(list,JSON.stringify(jobs));try{run('split_sheet.py',['--clear',list]);}finally{fs.rmSync(list,{force:true});}}
      names=names2;done.scale=scale;
      const moves=[...new Set(names.map(clip))].filter(c=>names.filter(n=>clip(n)===c).length>1);
      say('Drawings: '+names.length+(moves.length?'. Movements by their file names: '+moves.map(c=>c+' ('+names.filter(n=>clip(n)===c).length+')').join(', '):'')+'.');
    }
    Object.assign(done,{files:hash,asked,parts:names});fs.writeFileSync(book,JSON.stringify(done));
  }
  // 2. Trace what is new. Somebody may have corrected a single drawing by hand: that counts too.
  const now=Object.fromEntries(names.map(n=>[n,sum(fs.readFileSync(path.join(parts,n+'.png')))])),was=done.traced||{},touched=(o.touch?sum(fs.readFileSync(o.touch)):'')+':'+(o.colours||40);
  // A cartoon in flat colours keeps its ink as a shape. In a painting the lines have to be found.
  if(done.even===undefined||names.some(n=>now[n]!==was[n])){done.even=run('split_sheet.py',['--even',...names.filter(n=>!/^(head|detail)_/.test(n)).slice(0,6).map(n=>path.join(parts,n+'.png'))]).even;fs.writeFileSync(book,JSON.stringify(done));}
  const flat=o.flat?o.flat==='yes':done.even>.4;
  const tool=sum(fs.readFileSync(path.join(__dirname,'trace_drawing.py'))),fresh=names.filter(n=>now[n]!==was[n]),gone=Object.keys(was).filter(n=>!now[n]);
  const hand=touched+':'+flat,whole=!fs.existsSync(ink)||done.hand!==hand||gone.length>0||fresh.length>names.length*.6;
  let lines=[];
  if(!whole&&!fresh.length){
    say('Tracing: already done.');
    if(done.tool!==tool)say('The tracing tool has changed since. Add --again to use the new one.');
  }else{
    // A drawing that is new in a movement needs the others, because they share one place to stand.
    const moved=new Set(fresh.filter(n=>!(n in was)).map(clip)),list=whole?names:names.filter(n=>fresh.includes(n)||moved.has(clip(n)));
    say(flat?'The drawings are in flat colours. The ink keeps the shape it was drawn with.':'The drawings are painted. Lines are found, soft shading becomes flat areas.');
    say('Tracing '+list.length+' drawing'+(list.length===1?'':'s')+'. This takes '+(list.length<4?'about half a minute':'about '+Math.max(1,Math.round(list.length*5/60))+' minute'+(list.length*5/60<1.5?'':'s'))+'.');
    const next=ink+'.new',s0=Date.now();
    try{
      run('trace_drawing.py',[...(whole&&list.length>150?[parts]:list.map(n=>path.join(parts,n+'.png'))),next,'--colours',o.colours||'40',...(flat?['--flat']:[]),...(o.touch?['--touch',o.touch]:[]),...(whole?[]:['--into',ink])],l=>{if(/ areas /.test(l))lines.push(l);});
      fs.renameSync(next,ink);
    }finally{fs.rmSync(next,{force:true});}
    Object.assign(done,{traced:now,hand,tool,took:Math.round((Date.now()-s0)/1000)});delete done.measured;fs.writeFileSync(book,JSON.stringify(done));
    say('Traced in '+done.took+' s.');
  }
  // 3. Compare with the originals.
  if(!done.measured||!fs.existsSync(check)){
    done.measured=run('split_sheet.py',['--beside',ink,parts,check]).drawings;fs.writeFileSync(book,JSON.stringify(done));
  }
  const F=load(ink),m=Object.entries(done.measured);
  if(m.length){
    const mean=k=>m.reduce((s,[,v])=>s+v[k],0)/m.length,colour=mean('colour'),edge=mean('edge'),line=mean('line'),[bad,worst]=m.reduce((a,b)=>b[1].colour>a[1].colour?b:a),high=Math.round(F.drawings[bad]?.height||0);
    say('');
    say('How close the copy is ('+m.length+' of '+names.length+' drawings measured):');
    say('  Colour   '+colour.toFixed(1)+' of 255 steps away on average. '+(colour<4?'You will hardly see it.':colour<9?'You see it when both lie side by side: soft shading has become flat areas.':'That is clearly visible. Soft painting turns into flat areas.'));
    say('  Outline  '+edge.toFixed(2)+' points away'+(high?' on a figure '+high+' points high':'')+'.');
    if(!flat)say('  Lines    '+Math.round(line*100)+' of 100 alike. '+(line>.9?'The lines sit where yours are.':line>.75?'Most lines sit where yours are, fine ones are missing.':'Many fine lines are missing. Look at the check picture.'));
    if(m.length>1&&worst.colour>colour*1.5)say('  The worst one is "'+bad+'" with '+worst.colour.toFixed(1)+'. Look at it first.');
  }
  const film=starter(o,ink,F),walks=Object.keys(F.clips).filter(c=>striding(F,c)),faces=Object.keys(F.drawings).filter(n=>F.drawings[n].face),bones=Object.keys(F.figures||{});
  say('');
  say('Figure:   '+short(ink)+' ('+Math.round(fs.statSync(ink).size/1024)+' KB)');
  say('Check:    '+short(check));
  say('Film:     '+short(film)+'\n          Show it with: node tools/eid.js make '+quote(short(film)));
  const plain=Object.keys(F.drawings).filter(n=>!n.includes('.')&&!Object.values(F.clips).some(c=>c.drawings.includes(n)));
  if(plain.length)say('Drawings: '+plain.slice(0,20).join(', ')+(plain.length>20?' and '+(plain.length-20)+' more':''));
  if(Object.keys(F.clips).length)say('Moves:    '+Object.entries(F.clips).map(([c,v])=>c+' ('+v.drawings.length+')').join(', '));
  say('');
  say('It can: stand, move over the picture, change size'+(Object.keys(F.clips).length?', play its movements':'')+(walks.length?', walk over the ground ('+walks.join(', ')+')':'')+', cast a shadow, take light'+(faces.length?', blink, speak and show moods ('+faces.slice(0,6).join(', ')+')':'')+(bones.length?', act with bones ('+bones.join(', ')+')':'')+'.');
  const not=[...(faces.length?[]:['blink, speak or show moods, because nobody marked its eyes and mouth']),...(bones.length?[]:['bend its arms and legs by itself, because it has no bones'])];
  if(not.length)say('It cannot yet: '+not.join(', or ')+'. '+(not.length>1?'Both are':'That is')+' marked by hand in a file for --touch. docs/CHARACTERS.md says how.');
  say('Took '+seconds()+' s.');
}
module.exports={main:args=>{try{main(args);}catch(e){if(!(e instanceof Trouble))throw e;console.error(e.message);process.exitCode=1;}},titles,python,Trouble};
