'use strict';
// Every film made so far opens in Panstudio, plays, is changed by hand and is drawn in the true light.
//   node test/panstudio-films.js              a few films of each kind, under a minute
//   node test/panstudio-films.js --all        every film of the repository, some work on their physics for minutes
//   node test/panstudio-films.js NAME...      only these
//   --same                                    the picture is also held against the one from the command line
// It needs the built renderer and a graphics card. Without them it says so and ends well.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert'),{execFile}=require('node:child_process');
const root=path.join(__dirname,'..'),{open}=require('../tools/panstudio/server'),E=require('../src/node'),L=require('../tools/panstudio/link')(E);
const exe=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
if(!fs.existsSync(exe)){console.log('Skipped: the film renderer is not built (node tools/build-studio.js)');process.exit(0);}
const args=process.argv.slice(2),all=args.includes('--all'),same=args.includes('--same'),names=args.filter(a=>!a.startsWith('--'));
const films=[];for(const d of ['examples','examples/full-circle','film/people'])for(const f of fs.readdirSync(path.join(root,d)).sort())if(f.endsWith('.eid')&&L.style(fs.readFileSync(path.join(root,d,f),'utf8')))films.push(d+'/'+f);
const FEW=['examples/first_light.eid','examples/still_life.eid','examples/chapel.eid','examples/shock_front.eid','examples/tide.eid','examples/first_cut.eid','examples/kinetic.eid','examples/full-circle/sun.eid'];
const list=names.length?films.filter(f=>names.includes(path.basename(f,'.eid'))):all?films:FEW;
// A film that waits for a model which is made first is no mistake of Panstudio. It must say so in plain words.
const waits=/is missing beside the film|^Missing file|Keep a named/;
async function one(s,f){
  const t0=performance.now(),key={'x-studio':s.token},at=s.url.split('/?')[0],send=(what,data)=>fetch(at+'/api/'+what,{method:'POST',headers:key,body:JSON.stringify(data)}),json=async(what,data)=>{const r=await send(what,data),j=await r.json();if(!r.ok)throw Error(j.error);return j;};
  const file=path.relative(s.root,path.join(root,f)).replaceAll('\\','/'),text=(await(await fetch(at+'/api/file?path='+encodeURIComponent(file),{headers:key})).json()).text,b=await json('build',{path:file,text,time:0});
  if(b.trouble){if(waits.test(b.trouble.message))return {note:'waits for a file: '+b.trouble.message};throw Error(b.trouble.message);}
  const built=Math.round(performance.now()-t0),middle=Math.floor(b.film.frames/2);assert(b.things.length,'nothing in it');const out={what:b.cut?b.things.length+' layers':b.objects.length+' things',built};
  // By hand: one thing is moved, and only its numbers change in the code.
  const thing=b.things.find(t=>t.at&&!t.at.file&&L.at(text,t.at.s)?.info.fields.includes('x'));
  if(thing){const c=L.at(text,thing.at.s),now=thing.values[c.info.fields.indexOf('x')],by=b.cut?10:.05,edits=L.set(text,c,'x',now+by,now),after=L.apply(text,edits),n=await json('build',{path:file,text:after,time:0});assert(!n.trouble,'after moving: '+n.trouble?.message);assert.equal(after.split('\n').length,text.split('\n').length);assert.equal(n.things.length,b.things.length);const t=n.things.find(q=>q.at&&q.at.s===thing.at.s&&q.n===thing.n);assert(Math.abs(t.values[c.info.fields.indexOf('x')]-now-by)<by*.02,'it did not move');out.moved=thing.kind;}
  if(b.cut){const r=await send('picture',{path:file,text,frame:middle,wide:480});if(!/png/.test(r.headers.get('content-type'))){const j=await r.json();if(waits.test(j.trouble?.message||j.error||''))return {...out,note:'waits for a file: '+(j.trouble?.message||j.error)};throw Error(j.trouble?.message||j.error);}assert((await r.arrayBuffer()).byteLength>2000,'an empty picture');out.picture=Math.round(performance.now()-t0);return out;}
  const t1=performance.now(),r=await send('motion',{path:file,text}),h=Buffer.from(await r.arrayBuffer());if(/json/.test(r.headers.get('content-type')))throw Error(JSON.parse(h).trouble?.message||h.toString());
  const head=JSON.parse(h.subarray(4,4+h.readUInt32LE(0)));out.movement=Math.round(performance.now()-t1);assert.equal(head.frames,b.film.frames);assert(h.length>4+h.readUInt32LE(0),'too long to play as a whole');
  const w=480,height=Math.round(480*b.film.height/b.film.width/2)*2,see=async(frame,more={})=>{const r=await send('look',{film:head.live.film,frame,width:w,height,spp:head.live.spp,samples:head.live.samples,shutter:head.live.shutter,...more});if(/json/.test(r.headers.get('content-type')))throw Error(JSON.stringify(await r.json()));return new Uint8Array(await r.arrayBuffer());};
  const t2=performance.now(),p=await see(middle);out.picture=Math.round(performance.now()-t2);assert.equal(p.length,w*height*4);let lo=255,hi=0;for(let i=0;i<p.length;i+=4){const l=(p[i]+p[i+1]+p[i+2])/3;lo=Math.min(lo,l);hi=Math.max(hi,l);}assert(hi-lo>12,'the picture is empty: '+lo+' to '+hi);
  // From a place that the film never had.
  const c=b.camera,free=await see(middle,{eye:[[0,c[0]+(c[0]-c[3])*.2+.1,c[1]+.1,c[2]+(c[2]-c[5])*.2,c[3],c[4],c[5],c[6],c[7],0]]});let off=0;for(let i=0;i<p.length;i++)off+=Math.abs(p[i]-free[i]);assert(off/p.length>.2,'the other point of view shows the same');
  if(same){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-same-')),png=path.join(dir,'a.png');try{await new Promise((y,n)=>execFile(process.execPath,[path.join(root,'tools/eid.js'),'studio','frame',path.join(root,f),'--frame',String(middle),'--size',w+'x'+height,'--out',png],{maxBuffer:1e8},e=>e?n(e):y()));const q=require('../film/tools/png').read(png);let d=0,most=0;for(let i=0,j=0;i<p.length;i+=4,j+=3)for(let k=0;k<3;k++){const e=Math.abs(p[i+k]-q.rgb[j+k]);d+=e;most=Math.max(most,e);}out.off=(d/(w*height*3)).toFixed(3);// Hair and glass do not repeat themselves to the last bit, not even in two runs of the command.
    assert(d/(w*height*3)<(b.things.some(t=>t.person)?1:.35),'the window and the command line differ by '+out.off+' of 255');}finally{fs.rmSync(dir,{recursive:true,force:true});}}
  return out;
}
(async()=>{
  const t0=performance.now(),wait=[...list],bad=[];let good=0;
  // Two windows at the same time, each with a renderer of its own.
  await Promise.all([0,1].map(async()=>{const s=await open(root,{port:0});try{for(let f;f=wait.shift();)try{const r=await one(s,f);good++;console.log('ok   '+f.padEnd(34)+(r.note||`${r.what}, ${r.built} ms${r.movement?`, movement ${r.movement} ms`:''}, picture ${r.picture} ms${r.moved?', moved a '+r.moved:''}${r.off?', off by '+r.off:''}`));}catch(e){bad.push(f);console.log('FAIL '+f+'  '+e.message);}}finally{s.close();}}));
  console.log(`${good} of ${list.length} films, ${Math.round((performance.now()-t0)/1000)} s`);setTimeout(()=>process.exit(bad.length?1:0),700);
})().catch(e=>{console.error(e);process.exit(1);});
