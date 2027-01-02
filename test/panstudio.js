'use strict';
// Panstudio without its window: the link between code and picture, and the small server below it.
// The window itself is driven in test/panstudio-window.js, and every film in test/panstudio-films.js.
const assert=require('node:assert'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const root=path.join(__dirname,'..'),E=require('../src/node'),L=require('../tools/panstudio/link')(E),{open}=require('../tools/panstudio/server');
let n=0;const ok=(what,f)=>{const r=f();n++;return r;};
const one=(src,name,k=0)=>L.calls(src).filter(c=>c.name===name)[k],put=(src,name,field,value,now,k)=>L.apply(src,L.set(src,one(src,name,k),field,value,now));
const film=b=>`// A note at the top.\nfilm "Test" 2s at 24 size 640x360 {\n  sky(#101418)\n  lens(0, 2,1.5,4, 0,0.5,0, 40,4.4,5.6)\n  area(-2,3,2, 0,0.4,0, 1,1, 20,18,15)\n${b}}\n`;

// ---- the link: only the characters that must change do change
ok('plain number',()=>assert.equal(put(film('  box(0, 0.25, 0, 1,1,1) // stays\n'),'box','x',1.5),film('  box(1.5, 0.25, 0, 1,1,1) // stays\n')));
ok('a formula keeps its form',()=>{const s=film('  for i in 0..3 { box(i*0.5, 0.2, sin(i)+1, 1,1,1) }\n');assert.equal(put(s,'box','x',.7,.5),s.replace('i*0.5','i*0.5 + 0.2'));assert.equal(put(s,'box','z',1.25,1),s.replace('sin(i)+1','sin(i)+1.25'));
  // What was added once is changed the second time, and vanishes when it is nothing.
  const a=put(s,'box','x',.7,.5);assert.equal(put(a,'box','x',.5,.7),s);});
ok('weak formulas get brackets',()=>{const s=film('  let a=1\n  box(a>0 ? 1 : 2, 0,0, 1,1,1)\n');assert(put(s,'box','x',2,1).includes('box((a>0 ? 1 : 2) + 1, 0,0'));});
ok('a control keeps its name',()=>{const s=film('  box(option("width",0.6), 0,0, 1,1,1)\n');assert(put(s,'box','x',.8).includes('option("width",0.8)'));});
ok('colours in their own spelling',()=>{const s=film('  paint(#c65a33, 0.4)\n  ball(0,0,0, 1)\n');assert(put(s,'paint','hex','#00FF10').includes('paint(#00ff10, 0.4)'));const t='on start {\n  studio_begin(640,360,24,48)\n  studio_paint("c65a33",0.4,0,0,0)\n}\n';assert(put(t,'paint','hex','#00ff10').includes('studio_paint("00ff10",0.4'));});
ok('a value that was left out comes by name',()=>{const s=film('  paint(#c65a33)\n  ball(0,0,0, 1)\n');assert(put(s,'paint','metalness',1).includes('paint(#c65a33, metalness:1)'));assert(put(film('  paint(#c65a33, roughness:0.2)\n'),'paint','roughness',.9).includes('roughness:0.9'));});
ok('units stay, and the value is what was asked for',()=>{const s=put(film('  box(20cm, 0,0, 1,1,1)\n'),'box','x',1.6);assert(/box\([\d.]+cm, 0,0/.test(s));assert(Math.abs(one(s,'box').args[0].value-1.6)<1e-9);});
ok('short words hold only inside their block',()=>{assert.equal(L.calls('fn box(a:num) { }\n'+film('  box(0,0,0,1,1,1)\n')).filter(c=>c.name==='box').length,1);assert.equal(L.style(film('')).set,'film');assert.equal(L.style('edit "A" 2s { title("x",0,1, 0,0,20,#ffffff) }').set,'edit');assert.equal(L.style('let x=1'),null);assert.equal(L.style('on start {\n  studio_begin(64,64,24,10)\n}').prefix,'studio_');});
ok('statements are added, taken away and put behind others',()=>{const s=film('  box(0,0,0, 1,1,1)\n'),a=L.apply(s,L.append(s,['ball(1,0,0, 0.5)']));assert(a.endsWith('  box(0,0,0, 1,1,1)\n  ball(1,0,0, 0.5)\n}\n'));assert.equal(L.apply(a,L.remove(a,one(a,'ball'))),s);assert(L.apply(s,L.after(s,one(s,'box'),'turn(0,45,0)')).includes('1,1,1)\n  turn(0,45,0)\n'));const t=film('  for i in 0..2 { box(i,0,0, 1,1,1); turn(0,i,0) }\n');assert.equal(L.apply(t,L.remove(t,one(t,'turn'))).includes('{ box(i,0,0, 1,1,1) }'),true);});
ok('places follow a change',()=>{const q=[{s:5,e:7,text:'longer'}];assert.equal(L.follow(3,q),3);assert.equal(L.follow(9,q),13);assert.equal(L.follow(6,q),null);assert.deepEqual(L.between('abcdef','abXYef'),[{s:2,e:4,text:'XY'}]);assert.throws(()=>L.apply('abcdef',[{s:0,e:3,text:''},{s:2,e:4,text:''}]),/overlap/);});
ok('numbers as somebody would type them',()=>{assert.equal(L.say(.30000000004),'0.3');assert.equal(L.say(-0),'0');assert.equal(L.say(1234.56),'1234.6');assert.equal(L.say(.01234),'0.0123');});
// Everything that is written by hand must still be a film.
ok('hundred random changes leave a film that runs',()=>{const B=require('../film/tools/studio/build');let s=film('  let r=0.3\n  paint(#c65a33, 0.4)\n  for i in 0..4 { box(i*0.5-1, r+0.1, sin(i*0.7), 0.3,0.3,0.3, bevel:0.02); turn(0,i*15,0) }\n  ball(option("x",0.4), 0.5, 0, r)\n'),seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<100;i++){const list=L.calls(s).filter(c=>['box','ball','turn','area'].includes(c.name)),c=list[Math.floor(rnd()*list.length)],f=c.info.fields.filter(f=>/^(x|y|z|degrees[XYZ]|target[XYZ])$/.test(f)),name=f[Math.floor(rnd()*f.length)],now=rnd();s=L.apply(s,L.set(s,c,name,now+rnd()-.5,now));}
  const r=B.compile('x.eid',new Map(),{text:s});assert.equal(r.objects.length,5);assert.equal(s.split('\n').length,film('').split('\n').length+4);assert(s.startsWith('// A note at the top.\n'));});

// ---- the server: only this computer, only this project, only with the key
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-pan-test-')),near=path.join(path.dirname(dir),path.basename(dir)+'-secret.eid');fs.writeFileSync(near,'secret');
  fs.writeFileSync(path.join(dir,'main.eid'),film('  paint(#c65a33, 0.4)\n  for i in 0..3 { ball(i*0.6-0.6, 0.25, 0, 0.25) }\n  box(0,-0.05,0, 6,0.1,6)\n'));fs.writeFileSync(path.join(dir,'note.txt'),'not for the list');
  const s=await open(dir,{port:0}),at='http://127.0.0.1:'+s.port,key={'x-studio':s.token};let bad=null;
  const get=(p,h=key)=>fetch(at+p,{headers:h}),send=(what,data,h=key)=>fetch(at+'/api/'+what,{method:'POST',headers:h,body:JSON.stringify(data)}),json=async r=>({status:r.status,...await r.json()});
  // fetch does not let another host be named, so this one goes by hand.
  const raw=headers=>new Promise((y,n)=>http.get({port:s.port,host:'127.0.0.1',path:'/api/project',headers},r=>{r.resume();y(r.statusCode);}).on('error',n));
  try{
    assert.equal((await get('/api/project',{})).status,403);assert.equal((await get('/api/project',{'x-studio':'0'.repeat(s.token.length)})).status,403);assert.equal((await get('/')).status,403);assert.equal(await raw({...key,host:'evil.example'}),403);assert.equal(await raw({...key,origin:'http://evil.example'}),403);assert.equal(await raw(key),200);n+=6;
    for(const p of ['../'+path.basename(near),near,'..\\'+path.basename(near),'a/../../'+path.basename(near)])assert.equal((await get('/api/file?path='+encodeURIComponent(p))).status,403,p),n++;
    assert.equal((await send('save',{path:'x.exe',text:'a'})).status,400);assert.equal((await send('save',{path:'../x.eid',text:'a'})).status,403);assert.equal((await get('/asset/main.eid')).status,403);assert.equal((await get('/three/../../../../package.json')).status,404);n+=4;
    const page=await get('/?key='+s.token);assert.equal(page.status,200);assert(/default-src 'none'/.test(page.headers.get('content-security-policy')));assert((await page.text()).includes('/page/main.js'));const p=await json(await get('/api/project'));assert.equal(p.main,'main.eid');assert(!p.files.includes('note.txt'));n+=3;

    const f=await json(await get('/api/file?path=main.eid')),b=await json(await send('build',{path:'main.eid',text:f.text,time:0}));assert(!b.trouble,b.trouble?.message);assert.equal(b.things.filter(t=>t.kind==='ball').length,3);
    // Each ball knows the statement that made it, and which one of the three it is.
    const c=L.calls(f.text).find(c=>c.name==='ball');assert.deepEqual(b.things.filter(t=>t.kind==='ball').map(t=>[t.at.s,t.n,t.of,+t.values[0].toFixed(2)]),[[c.s,0,3,-.6],[c.s,1,3,0],[c.s,2,3,.6]]);n+=2;
    const m=await get('/mesh/'+b.objects[0].mesh);assert.equal(m.status,200);assert((await m.arrayBuffer()).byteLength>5000);assert.equal((await send('build',{path:'main.eid',text:f.text.replace('#c65a33','#3344ff'),time:0}).then(json)).meshes.length,0,'a new colour needs no new shapes');n+=2;
    // A mistake says what, where and how to go on. So does one that only shows when the film runs.
    const broken=f.text.replace('ball(','bal('),t=(await json(await send('build',{path:'main.eid',text:broken,time:0}))).trouble;assert.equal(broken.slice(t.s,t.s+3),'bal');assert(t.line===7&&t.message.length<160&&t.hint);const neg=f.text.replace('0.25, 0, 0.25','0.25, 0, 0-1'),u=(await json(await send('build',{path:'main.eid',text:neg,time:0}))).trouble;assert.equal(neg.slice(u.s,u.s+4),'ball');assert(/Radius/.test(u.message));n+=2;
    // Saving: whole, never over somebody else's change, and what was not saved is offered again.
    const good=f.text.replace('0.6-0.6','0.7-0.7'),saved=await json(await send('save',{path:'main.eid',text:good,base:f.base}));assert.equal(saved.status,200);assert.equal(fs.readFileSync(path.join(dir,'main.eid'),'utf8'),good);assert.equal((await send('save',{path:'main.eid',text:'x',base:f.base})).status,409);assert.equal(fs.readFileSync(path.join(dir,'main.eid'),'utf8'),good);assert.equal((await send('save',{path:'main.eid',text:good+'// mine\n',base:f.base,force:true})).status,200);
    await send('keep',{path:'main.eid',text:'kept'});assert.equal((await json(await get('/api/file?path=main.eid'))).kept.text,'kept');assert.equal(fs.readFileSync(path.join(dir,'.eidolon/.gitignore'),'utf8'),'*\n');assert(!fs.readdirSync(dir).some(f=>f.endsWith('.saving')));n+=5;
    for(const [kind,name] of [['film','new.eid'],['edit','cut/new.eid']]){assert.equal((await send('new',{path:name,title:'New "one"\n',kind})).status,200);const text=(await json(await get('/api/file?path='+name))).text,r=await json(await send('build',{path:name,text,time:0}));assert(!r.trouble,r.trouble?.message);assert(r.things.length);assert.equal((await send('new',{path:name,kind})).status,409);n++;}
    assert.equal((await send('new',{path:'bad|name.eid'})).status,400);
    // Another program changes a file: the window is told.
    const told=new Promise((y,no)=>{const c=new AbortController(),out=setTimeout(()=>{c.abort();no(Error('Nobody told the window'));},6000);fetch(at+'/api/events?key='+s.token,{signal:c.signal}).then(async r=>{setTimeout(()=>fs.writeFileSync(path.join(dir,'main.eid'),good),80);for await(const d of r.body){const q=Buffer.from(d).toString();if(q.includes('"changed"')&&q.includes('main.eid')){clearTimeout(out);c.abort();y(true);return;}}}).catch(e=>{if(e.name!=='AbortError')no(e);});});assert(await told);n++;
    // Work that is out of date is thrown away, and the newest text wins.
    const many=await Promise.all([1,2,3,4,5,6].map(i=>send('build',{path:'main.eid',text:good.replace('0.25, 0, 0.25','0.25, 0, 0.2'+i),time:0}).then(json)));assert.deepEqual(many.map(r=>r.things.find(t=>t.kind==='ball').values[3]),[.21,.22,.23,.24,.25,.26]);n++;
  }catch(e){bad=e;}
  s.close();fs.rmSync(near,{force:true});setTimeout(()=>{fs.rmSync(dir,{recursive:true,force:true});if(bad){console.error(bad);process.exit(1);}console.log(`Panstudio: ${n} checks of the link and the server`);process.exit(0);},800);
})();
