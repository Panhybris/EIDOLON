'use strict';
// Shaping by hand and by number: every brush against numbers worked out by hand, volume kept,
// seams closed, a grab that stays on its lip, strokes as text and back bit by bit, the word form,
// eyes and lids that stay whole, a shaped person that moves without tearing, and the open renderer
// with clay against a film that was read anew. The parts with people need the built models and the
// film renderer (docs/PEOPLE.md) and say so when these are missing.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm'),{spawn,spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),studio=path.join(root,'film/tools/studio'),S=require(path.join(studio,'sculpt.js')),B=require(path.join(studio,'build.js')),T=require(path.join(studio,'node_modules/three'));
const begun=performance.now(),near=(a,b,e,what)=>assert(Math.abs(a-b)<=e,`${what}: ${a}, expected ${b}`);
// ---- A flat sheet, one point each millimetre, in the plane z = 0 and facing forward ----
function sheet(n=81,step=.001,high=()=>0){const p=new Float32Array(3*n*n),t=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=3*(j*n+i),x=(i-(n-1)/2)*step,y=(j-(n-1)/2)*step;p[k]=x;p[k+1]=y;p[k+2]=high(x,y);}for(let j=0;j+1<n;j++)for(let i=0;i+1<n;i++){const a=j*n+i;t.push(a,a+1,a+n+1,a,a+n+1,a+n);}return {p,t:Uint32Array.from(t),at:(x,y)=>3*(Math.round(y/step+(n-1)/2)*n+Math.round(x/step+(n-1)/2))};}
const make=(g,more)=>new S.Clay({p:g.p,t:g.t,...more}),once=(c,brush,place,normal=[0,0,1],move)=>{c.start(brush);const r=c.dab(place,normal,move);c.finish();return r;};
{
  const g=sheet(),c=make(g),z=(x,y=0)=>c.places()[g.at(x,y)+2]*1000;
  const r=once(c,{brush:'draw',radius:20,strength:2,hard:0},[0,0,0]);
  near(z(0),2,1e-4,'draw: its strength in the middle');near(z(.01),2*.75**2,.01,'draw: half way out');near(z(.02),0,1e-4,'draw: nothing at the edge');near(z(.01*Math.SQRT1_2*1,.01*Math.SQRT1_2),z(.0071,.0071),1e-9,'draw');near(z(.007,.007),2*(1-.0098/.04)**2/1,.02,'draw: the same in every direction, not only along the net');
  assert(r.count>1200&&r.count<1500,'only the region is reported');const k=[...r.index].indexOf(g.at(.01,0)/3);assert(k>=0&&r.n[3*k]>.1&&Math.abs(Math.hypot(...r.n.subarray(3*k,3*k+3))-1)<1e-5,'the slope turns the normal to the side');
  // Going over the same place twice in one stroke adds nothing, so a slow mouse and a quick one agree.
  c.undo();c.start({brush:'draw',radius:20,strength:2,hard:0});for(let i=0;i<5;i++)c.dab([0,0,0],[0,0,1]);c.finish();near(z(0),2,1e-4,'draw: once is enough');c.undo();assert.deepEqual(c.places(),g.p,'undo brings back every bit');
  once(c,{brush:'dig',radius:20,strength:2},[0,0,0]);near(z(0),-2,1e-4,'dig');c.undo();
  once(c,{brush:'inflate',radius:20,strength:1.5},[0,0,0]);near(z(0),1.5,1e-4,'inflate');c.undo();
  once(c,{brush:'grab',radius:20,strength:1,hard:0},[0,0,0],[0,0,1],[.004,0,.003]);near(z(0),3,1e-4,'grab goes with the hand');near(c.places()[g.at(0,0)]*1000,4,1e-4,'grab to the side');near(z(.01),3*.75**2,.01,'grab half way out');c.undo();
  once(c,{brush:'crease',radius:10,strength:1},[0,0,0]);near(z(0),-1,1e-4,'crease cuts as deep as it says');assert(c.places()[g.at(.005,0)]<.0049,'and draws its sides together');c.undo();
  once(c,{brush:'pinch',radius:20,strength:1},[0,0,0]);const q=c.places();assert(q[g.at(.01,0)]<.0096&&q[g.at(-.01,0)]>-.0096&&Math.abs(q[g.at(.01,0)+2])<1e-9,'pinch draws together and stays in the plane');c.undo();
  once(c,{brush:'mask',radius:12,strength:1,hard:1},[.01,0,0]);once(c,{brush:'draw',radius:25,strength:2,hard:0},[0,0,0]);assert.equal(z(.01),0,'what is masked stays');assert(z(-.01)>1,'what is free moves');once(c,{brush:'unmask',radius:30,strength:1,hard:1},[.01,0,0]);once(c,{brush:'draw',radius:8,strength:1},[.01,0,0]);near(z(.01),1,1e-3,'and it moves again when it is free');
}
{ // A hill of 3 mm on the sheet is taken down by flatten and evened by smooth.
  const g=sheet(81,.001,(x,y)=>.003*Math.exp(-(x*x+y*y)/.00003)),c=make(g);once(c,{brush:'flatten',radius:25,strength:10,hard:1},[0,0,.003]);const z=c.places();assert(Math.abs(z[g.at(0,0)+2]-z[g.at(.008,0)+2])<.0002,'flatten makes a plane');
  const d=make(g),v=volume(d);d.start({brush:'smooth',radius:25,strength:10});for(let i=0;i<6;i++)d.dab([0,0,.003],[0,0,1]);d.finish();assert(d.places()[g.at(0,0)+2]<.0024,'smooth evens the hill');near(volume(d)/v,1,2e-4,'smooth keeps the volume');
}
function volume(c){const p=c.P,t=c.T;let s=0;for(let i=0;i<t.length;i+=3){const a=3*t[i],b=3*t[i+1],d=3*t[i+2];s+=p[a]*(p[b+1]*p[d+2]-p[b+2]*p[d+1])+p[a+1]*(p[b+2]*p[d]-p[b]*p[d+2])+p[a+2]*(p[b]*p[d+1]-p[b+1]*p[d]);}return s/6;}
const same=(a,b,what)=>{const p=a.places(),q=b.places();let n=p.length===q.length?0:1;for(let i=0;i<p.length;i++)if(p[i]!==q[i])n++;assert.equal(n,0,what+': numbers that differ');};
const ball=(r,a,b)=>{const g=new T.SphereGeometry(r,a,b);return {p:g.attributes.position.array,t:Uint32Array.from(g.index.array),n:g.attributes.normal.array};};
const closed=c=>{const e=new Map();for(let i=0;i<c.T.length;i+=3){const q=[c.T[i],c.T[i+1],c.T[i+2]];if(q[0]===q[1]||q[1]===q[2]||q[0]===q[2])continue;for(let k=0;k<3;k++){const a=q[k],b=q[(k+1)%3],key=a+'>'+b;assert(!e.has(key),'an edge is used twice');e.set(key,1);}}for(const k of e.keys()){const [a,b]=k.split('>');assert(e.has(b+'>'+a),'the surface has a hole at '+k);}};
{ // The seam of a ball, mirrored strokes, and the volume of a closed body.
  const g=ball(.1,120,80),c=make(g,{mirror:true}),v=volume(c);closed(c);
  c.start({brush:'draw',radius:30,strength:4});c.dab([.06,.02,.0775],[.6,.2,.775]);c.dab([.05,.05,.0707],[.5,.5,.7]);c.finish();
  const p=c.places();let worst=0;for(let i=0;i<c.n;i++){const a=3*i,m=c.near(-c.P[a],c.P[a+1],c.P[a+2]);worst=Math.max(worst,Math.hypot(c.P[3*m]+c.P[a],c.P[3*m+1]-c.P[a+1],c.P[3*m+2]-c.P[a+2]));}// The triangles of this ball lean to one side, so the two sides agree only as well as the net is fine.
  assert(worst<1e-4,'left and right are the same, off by '+worst);
  const two=make(g);for(const s of [1,-1]){two.start({brush:'draw',radius:30,strength:4});two.dab([s*.06,.02,.0775],[s*.6,.2,.775]);two.dab([s*.05,.05,.0707],[s*.5,.5,.7]);two.finish();}const half=two.places();let other=0;for(let i=0;i<p.length;i++)other=Math.max(other,Math.abs(half[i]-p[i]));assert(other<1e-7,'a mirrored stroke is two strokes, off by '+other);
  const key=new Map();for(let i=0;i<g.p.length/3;i++){const k=[0,1,2].map(e=>Math.round(g.p[3*i+e]*1e7)+0).join();if(!key.has(k))key.set(k,i);const j=key.get(k);for(let e=0;e<3;e++)near(p[3*i+e],p[3*j+e],1e-6,'the seam stays closed');}
  assert(volume(c)>v*1.001,'draw adds volume');const w=volume(c);c.start({brush:'smooth',radius:40,strength:5});for(let i=0;i<8;i++)c.dab([.05,.03,.08],[.5,.3,.8]);c.finish();near(volume(c)/w,1,1e-5,'smooth keeps the volume of a body');
  // A hand on the middle line does not count twice.
  const d=make(g,{mirror:true});once(d,{brush:'draw',radius:30,strength:4},[0,0,.1]);near(Math.max(...d.places().filter((_,i)=>i%3===2)),.104,2e-5,'the middle line');
  // Finer where it is needed: the net stays whole, and undo takes it back.
  const many=c.T.length;c.start({brush:'fine',radius:20,strength:1.5,mirror:false});c.dab([0,0,-.1],[0,0,-1]);c.finish();assert(c.T.length>many*1.05,'fine adds triangles');closed(c);near(volume(c)/w,1,1e-3,'fine keeps the form');c.undo();assert.equal(c.T.length,many);
}
{ // Two lips that touch, as one skin that runs into the mouth and out again, 24 mm deep.
  const n=121,m=41,p=new Float32Array(3*n*m),t=[];for(let i=0;i<n;i++)for(let j=0;j<m;j++){const s=(i-60)*.0008,a=Math.abs(s),up=s<0?-1:1,k=3*(i*m+j);p[k]=(j-20)*.001;p[k+1]=a>.024?up*(.0001+(a-.024)):up*.0001;p[k+2]=a>.024?0:-(.024-a);}
  for(let i=0;i+1<n;i++)for(let j=0;j+1<m;j++){const a=i*m+j;t.push(a,a+1,a+m+1,a,a+m+1,a+m);}
  const c=new S.Clay({p,t:Uint32Array.from(t)});once(c,{brush:'grab',radius:14,strength:1},[0,.004,0],[0,0,1],[0,.005,0]);const q=c.places();let upper=0,lower=0;for(let i=0;i<p.length;i+=3){const d=q[i+1]-p[i+1];if(p[i+1]<-.00005)lower=Math.max(lower,Math.abs(d));else upper=Math.max(upper,d);}
  near(upper,.005,2e-4,'the upper lip goes with the hand');assert.equal(lower,0,'the lower lip stays');
}
{ // Every brush, as text and back, in another realm as a page has it, bit by bit.
  const g=ball(.1,200,130),c=make(g);let k=0;
  for(const brush of ['draw','grab','smooth','fine','crease','pinch','flatten','inflate','mask','dig','unmask','smooth']){c.start({brush,radius:9+2.3*k,strength:['mask','unmask','grab'].includes(brush)?.9:brush==='fine'?1.1:1.3,hard:k/12,mirror:k%2===0});const a=.3+.11*k;for(let i=0;i<5;i++){const u=a+.03*i,d=[Math.sin(u)*.8,Math.cos(u)*.8,.6];c.dab(d.map(v=>v*.1),d,[.001*i,-.0007*i,.0004*i]);}c.finish().name='stroke '+k++;}
  const text=S.write(c.strokes,'For the test'),list=S.parse(text,'test.sculpt');assert.equal(S.write(list,'For the test'),text,'a file that is read and written is the same');assert.equal(list.length,12);assert.equal(list[3].name,'stroke 3');
  const page=vm.createContext({console});vm.runInContext(fs.readFileSync(path.join(studio,'sculpt.js'),'utf8'),page);vm.runInContext(fs.readFileSync(path.join(studio,'form.js'),'utf8'),page);assert(page.EidSculpt&&page.EidForm,'a page can load both files');
  page.input={p:g.p,t:g.t,text};vm.runInContext('p=Float32Array.from(input.p);t=Uint32Array.from(input.t);clay=new EidSculpt.Clay({p,t});clay.replay(EidSculpt.parse(input.text));out=clay.places();tri=clay.R',page);
  assert.deepEqual(Buffer.from(page.out.buffer),Buffer.from(c.places().buffer),'the page gives the same bits');assert.deepEqual([...page.tri],[...c.R]);
  // Another order, one left out, and back again: only the strokes count, not how one came there.
  const other=make(g),turned=[list[4],...list.slice(0,4),...list.slice(6)];other.replay(list);other.replay(turned);const plain=make(g);plain.replay(turned);same(other,plain,'another order gives what a fresh start gives');assert(plain.places().length!==c.places().length||plain.places().some((v,i)=>v!==c.places()[i]),'the order counts');
  other.replay(list);same(other,c,'and back');const off=list.map((s,i)=>i===0?{...s,off:true}:s);other.replay(off);assert.match(S.write(off),/^draw .* off "stroke 0": /m);plain.replay(list.slice(1));same(other,plain,'a stroke that is off does nothing');
}
{ // Short, clear errors.
  const bad=(f,re)=>assert.throws(f,e=>{assert.match(e.message,re);assert(e.message.length<260,e.message);return true;});
  const c=make(sheet(9));bad(()=>c.start({brush:'melt',radius:3}),/Unknown brush "melt". Try grab/);bad(()=>c.start({brush:'draw',radius:0}),/Radius in millimetres of draw must be in/);bad(()=>c.dab([0,0,0]),/Call start first/);c.start({brush:'draw',radius:3});bad(()=>c.dab([0,NaN,0]),/plain numbers/);
  bad(()=>S.parse('','a.sculpt'),/a.sculpt is empty/);bad(()=>S.parse('draw radius 3: 1 2 3','a.sculpt'),/line 1: A file of strokes begins with "sculpt 1"/);bad(()=>S.parse('sculpt 1\ndraw radios 3: 1 2 3','a.sculpt'),/line 2: Unknown word "radios"/);bad(()=>S.parse('sculpt 1\n\ndraw radius 3: 1 2','a.sculpt'),/line 3: A place needs x y z/);bad(()=>S.parse('sculpt 1\ngrab radius 3: 1 2 3','a.sculpt'),/grab needs its way/);
}
{ // How long one dab takes on a skin of 100,000 points, radius 3 cm.
  const g=ball(.1,400,250),c=make(g);for(const brush of ['draw','smooth','grab','crease']){const t=[];c.start({brush,radius:30,strength:1});for(let i=0;i<40;i++){const a=.05*i,at=performance.now();c.dab([.1*Math.sin(a),0,.1*Math.cos(a)],[Math.sin(a),0,Math.cos(a)],[0,0,.0001*i]);t.push(performance.now()-at);}c.finish();t.sort((a,b)=>a-b);console.log(brush+': one dab on '+c.n+' points takes '+t[20].toFixed(1)+' ms (the slowest '+t.at(-1).toFixed(1)+')');assert(t[20]<20,brush+' is too slow for a hand');}
}
// ---- Films ----
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-sculpt-')),people=path.join(root,'film/people'),file=path.join(dir,'t.eid'),exe=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
const film=body=>`film "t" 1s at 24 size 320x320 {\n  sky(#808890)\n  lens(0, 0,1.6,1.2, 0,1.55,0, 50,1.15,8)\n  area(-1,2.4,1.6, 0,1.5,0, 1,1, 14,13,12)\n${body}\n}\n`;
const build=(body,more)=>B.compile(file,new Map(),{text:film(body),...more});
async function main(){
  const old=build('  paint(#c04020)\n  ball(0,1.5,0,.2)');assert(!Object.keys(require.cache).some(k=>/[\\/]shape\.js$/.test(k)),'a film without the new words never touches them');const plain=old.objects[0].mesh;assert.equal(plain.attributes.position.count,65*33);
  fs.writeFileSync(path.join(dir,'dent.sculpt'),'sculpt 1\ndig radius 60 strength 30: 0 0 200 0 0 1\n');fs.writeFileSync(path.join(dir,'none.sculpt'),'sculpt 1\n');
  const s=build('  ball(0,1.5,0,.2)\n  sculpt("dent.sculpt")\n  turn(0,90,0)',{callSites:true}),m=s.objects[0].mesh.attributes;let front=0,round=0;for(let i=0;i<m.position.count;i++){const q=[m.position.getX(i),m.position.getY(i),m.position.getZ(i)],r=Math.hypot(...q);if(Math.hypot(q[0],q[1])<.002&&q[2]>0)front=q[2];if(q[2]<0)round=Math.max(round,Math.abs(r-.2));}
  near(front,.17,.0006,'the ball has its dent');assert(round<.0002,'the rest of it stays round, off by '+round);assert(m.position.count>20000,'a coarse ball is made fine first');assert.deepEqual(s.objects[0].owner.changes.map(c=>c.kind),['sculpt','turn'],'statements keep their place');
  const box=build('  box(0,1.5,0,.3,.3,.3)\n  sculpt("none.sculpt")').objects[0].mesh.attributes;let sharp=1;for(let i=0;i<box.position.count;i++)sharp=Math.min(sharp,Math.max(...['getX','getY','getZ'].map(k=>Math.abs(box.normal[k](i)))));near(sharp,1,1e-6,'a box keeps its sharp edges');
  // 45 strokes, then one more and one other: what was put away before gives the same bits as a fresh start.
  const many=Array.from({length:45},(_,i)=>`${['draw','smooth','crease'][i%3]} radius ${20+i} strength 2: ${[.3*i,1,200-i].join(' ')} 0 0 1; ${[30,2*i,190].join(' ')} 0 0 1`),put=q=>fs.writeFileSync(path.join(dir,'many.sculpt'),'sculpt 1\n'+q.join('\n')+'\n'),laid=()=>build('  ball(0,1.5,0,.2)\n  sculpt("many.sculpt")').objects[0].mesh.attributes.position.array;put(many);laid();many[42]=many[42].replace('strength 2','strength 3');many.push(many[0]);put(many);
  const kept=laid(),a0=plain.attributes,whole=S.solid({p:Float32Array.from(a0.position.array),n:Float32Array.from(a0.normal.array),t:Uint32Array.from(plain.index.array)});whole.replay(S.parse(fs.readFileSync(path.join(dir,'many.sculpt'),'utf8')));assert(Buffer.from(kept.buffer,kept.byteOffset,kept.byteLength).equals(Buffer.from(whole.places().buffer)),'what was kept is the same as a fresh start');
  const same=B.compile(file,new Map(),{text:`on start {\n  studio_begin(320,320,24,24)\n  studio_ball(0.0,1.5,0.0,0.2)\n  studio_sculpt("dent.sculpt")\n  studio_camera(0.0,0.0,1.6,1.2,0.0,1.55,0.0,40.0,1.2,0.0)\n}\n`}).objects[0].mesh.attributes.position.array;assert.deepEqual(same,m.position.array,'the long name does the same');
  const fails=(body,re)=>assert.throws(()=>build(body),e=>{assert.match(e.message,re);return true;});
  fails('  ball(0,1,0,.2)\n  form("jaw width",.5)',/Use form after studio_actor/);fails('  ball(0,1,0,.2)\n  sculpt("gone.sculpt")',/no file gone.sculpt beside the film/);fails('  ball(0,1,0,.2)\n  sculpt("../x.sculpt")',/Keep a named .sculpt file/);fails('  ball(0,1,0,.2)\n  sculpt("none.sculpt")\n  sculpt("none.sculpt")',/once for each thing/);fails('  ball(0,1,0,.2)\n  body(900)\n  sculpt("none.sculpt")',/does not fall or float/);
  console.log('brushes, file, mirror, seams, lips, solid things and errors hold');
  if(!fs.existsSync(path.join(people,'woman.glb'))||!fs.existsSync(exe)){console.log('The parts with people were left out: they need film/people/woman.glb and the film renderer.');return;}
  await shaped(fails);
}
async function shaped(fails){
  const F=require(path.join(studio,'form.js')),glb=path.join(dir,'woman.glb');fs.copyFileSync(path.join(people,'woman.glb'),glb);
  const b=fs.readFileSync(glb),f=new F.Figure(F.read(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))),c=f.clay,L=f.marks(),rest=c.P.slice(),e=f.eyes[0].at;
  // Each form moves something, no further than a human face or body goes, and 0 is the model itself.
  for(const {name,least} of F.forms)for(const less of least<0?[false,true]:[false])for(const set of [f.skin]){const {i,d}=f.ways(name,less,set),body=f.ways(name,less,f.body);let most=0;for(const a of [d,body.d])for(let k=0;k<a.length;k+=3)most=Math.max(most,Math.hypot(a[k],a[k+1],a[k+2]));assert(most>.0008&&most<.075,name+' moves '+most*1000+' mm');assert(d.every(Number.isFinite));}
  f.form('jaw width',1);const at=(x,y,z)=>3*c.near(x,y,z),j=c.near(.056,L.y0+(L.mouth[1]-6)/1000,.054);assert(c.P[3*j]-rest[3*j]>.004,'a wider jaw');f.form('jaw width',0);assert.deepEqual(c.P,rest,'0 is the model itself');
  // No form tears the skin: neighbours go nearly the same way.
  f.forms({age:1,weight:-.8,cheekbones:1,'eye tilt':1,'eye size':1,'nose length':1,'neck length':1,'ears out':1,'arm length':1});let jump=0;for(let i=0;i<c.T.length;i++){const u=3*c.T[i],v=3*c.T[i-i%3+(i%3+1)%3],d=Math.hypot(...[0,1,2].map(k=>c.P[u+k]-rest[u+k]-c.P[v+k]+rest[v+k])),l=Math.hypot(...[0,1,2].map(k=>rest[u+k]-rest[v+k]));jump=Math.max(jump,d-.9*l);}assert(jump<.0006,'neighbours part by '+jump*1000+' mm');
  // Longer arms have longer bones, and the hand stands where the skin of the hand is.
  const bones=f.bones(),hand=f.numberOf.get('Hand_L'),arm=f.numberOf.get('UpperArm_L'),far=(q,a,b)=>Math.hypot(...[0,1,2].map(k=>q[3*a+k]-q[3*b+k])),was=Float32Array.from(f.model.joints.flatMap(q=>q.at));near(far(bones,hand,arm)/far(was,hand,arm),1.075,.004,'the arm bones');
  // The eye: the lids slide on the ball, also under the hand.
  f.forms({cheekbones:1,'eye distance':-1,'eye depth':.5});f.start({brush:'draw',radius:16,strength:4});f.dab([e[0]+.012,e[1]-.022,e[2]+.004],[.3,0,.95]);f.finish();f.start({brush:'grab',radius:10,strength:1});f.dab([e[0],e[1]+.008,e[2]+.012],[0,.5,.86],[0,.002,.003]);f.finish();
  const done=f.finished(),face=done.p.get(f.bare[0]),eye=f.eyesOf()[0].go.map((v,k)=>v+e[k]+f.eyeStep[0][k]),model=f.model.parts[f.bare[0]].p;let lift=0;for(let i=0;i<model.length;i+=3){const r=Math.hypot(model[i]-e[0],model[i+1]-e[1],model[i+2]-e[2]);if(r<.0136)lift=Math.max(lift,Math.abs(Math.hypot(face[i]-eye[0],face[i+1]-eye[1],face[i+2]-eye[2])-r));}assert(lift<.0002,'a lid is '+lift*1000+' mm off the ball');
  // Shut, both lids meet on the same line as before.
  const shut=done.shapes.find(q=>q.number===Object.keys(f.model.parts[f.bare[0]].shapes).indexOf('blink_L')),base=f.model.parts[f.bare[0]].shapes.blink_L,rims=f.model.lids.L.flatMap(r=>r.edge);let open=0,tried=0;for(let k=0;k<shut.index.length;k++){const i=3*shut.index[k];if(!rims.some(a=>Math.hypot(a[0]-model[i],a[1]-model[i+1],a[2]-model[i+2])<.0008))continue;tried++;open=Math.max(open,Math.hypot(...[0,1,2].map(q=>face[i+q]+shut.d[3*k+q]-(model[i+q]+base[i+q]+eye[q]-e[q]))));}assert(tried>200&&open<.0004,'shut lids are '+open*1000+' mm beside their line');
  fails('  actor("woman.glb")\n  form("nose size",1)',/Unknown form "nose size". Try face length/);fails('  actor("woman.glb")\n  form("age",1.4)',/"age" goes from -1 to 1/);fails('  actor("woman.glb")\n  form("uneven",-1)',/from 0 to 1/);
  console.log(F.forms.length+' forms hold, eyes stay in their sockets, lids close');
  // A film with a shaped person, its hair written before the forms, through the clip.
  const strokes='sculpt 1\ngrab radius 22 strength 1: 0 '+(L.y0*1000-20)+' 155 0 0 1 > 3 0 2\ndraw radius 12 strength 2 mirror: 45 '+(L.y0*1000-28)+' 105 0.5 0 0.85\nfine radius 8 strength 0.35: 10 '+(L.y0*1000+30)+' 140 0 0 1\n';fs.writeFileSync(path.join(dir,'face.sculpt'),strokes);
  const shape='  form("weight",.6)\n  form("arm length",.8)\n  form("leg length",-.7)\n  form("cheeks",.7)\n  form("nose length",.5)\n',packet=path.join(dir,'a.eid3');
  const move='  act("stand",6.4,2)\n  joint("Head",0,0,0,0)\n  joint("Head",.9,12,38,6)\n  joint("Forearm_L",0,0,0,0)\n  joint("Forearm_L",.9,-70,0,0)\n  look(0, 2,1.9,2)\n  face("blink_L",0,0)\n  face("blink_L",.9,1)\n';
  const s=build('  actor("woman.glb",0,0,0,1.64,0)\n'+move+'  groom("none",.5,.1,0)\n'+shape+'  sculpt("face.sculpt")');const who=s.people[0],lashes=s.objects.find(o=>o.strands?.count===410).strands,skin=who.model.parts[0],p=skin.numbers(skin.attributes.POSITION),t=skin.numbers(skin.indices);
  for(let i=0;i<lashes.count;i+=7){const k=3*lashes.tri[i],q=[0,1,2].map(d=>lashes.points[4*i*lashes.per+d]),a=3*t[k];assert(Math.hypot(...q.map((v,d)=>v-p[a+d]))<.002,'a lash grows beside its skin');}
  await B.bake(s,packet);const run=(...a)=>{const r=spawnSync(exe,a,{encoding:'utf8',windowsHide:true,timeout:60000});assert.equal(r.status,0,r.stderr);return r.stdout.trim().split('\n').map(l=>JSON.parse(l.slice(l.indexOf('{'))));};
  const same=path.join(dir,'z.eid3');await B.bake(build('  actor("woman.glb",0,0,0,1.64,0)\n'+move),same);const ask=p=>run('packet','--in',p,'--out',dir,'--picks','0,12,23','--stretch'),as=ask(same);for(const [i,r] of ask(packet).entries()){// At a bent elbow the skin of the model itself stretches by 3.6 mm. A torn neck parts by 10 mm.
    assert(r.mostMm<1.2*as[i].mostMm+.3&&r.torn<5e-4*r.edges,'the skin tears: '+JSON.stringify([r,as[i]]));assert(r.inEyeMm<as[i].inEyeMm+.25,'the lid goes into the eye: '+JSON.stringify([r,as[i]]));console.log('moving:',JSON.stringify(r),'the model itself:',JSON.stringify(as[i]));}
  await room(F,glb,strokes,shape);
}
// The renderer as it stays open: clay in the hand must look like a film that was read anew.
async function room(F,glb,strokes,shape){
  const child=spawn(exe,['room'],{windowsHide:true,stdio:['pipe','pipe','inherit']}),wait=new Map();let have=Buffer.alloc(0),n=0;const gone=new Promise(y=>child.on('exit',y));
  child.stdout.on('data',d=>{have=Buffer.concat([have,d]);while(have.length>=16&&have.length>=16+have.readInt32LE(12)){const id=have.readInt32LE(0),w=have.readInt32LE(4),size=have.readInt32LE(12),data=Buffer.from(have.subarray(16,16+size));have=have.subarray(16+size);wait.get(id)?.(w<0?Error(data.toString()):data);wait.delete(id);}});
  const ask=q=>new Promise((yes,no)=>{wait.set(++n,r=>r instanceof Error?no(r):yes(r));child.stdin.write(JSON.stringify({id:n,...q})+'\n');});
  try{
    const plain=strokes.replace(/^fine.*$/m,''),list=S.parse(plain,'face.sculpt');fs.writeFileSync(path.join(dir,'face.sculpt'),plain);const person='  actor("woman.glb",0,0,0,1.64,0)\n',film1=path.join(dir,'b.eid3'),film2=path.join(dir,'c.eid3');
    await B.bake(build(person+shape+'  sculpt("face.sculpt")\n  box(.2,1.62,0,.12,.12,.12)\n  sculpt("none.sculpt")'),film1);await B.bake(build(person+'  box(.2,1.62,0,.12,.12,.12)\n  sculpt("none.sculpt")'),film2);
    const q={frame:0,width:400,height:400,spp:16,samples:1,shutter:0,rest:1,eye:[[0,.15,1.55,.95,.02,1.5,.05,30,.9,.0005]]},apart=(a,b)=>{let far=0;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>10)far++;return far/a.length;};
    await ask({load:film1,settings:[]});const fresh=await ask(q),again=await ask(q);
    await ask({load:film2,settings:[]});const before=await ask(q),b=fs.readFileSync(glb),f=new F.Figure(F.read(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)));f.forms({weight:.6,'arm length':.8,'leg length':-.7,cheeks:.7,'nose length':.5});f.sculpt(list);const hand=await ask({...q,mould:[[0,F.text(f.pack(f.all()))]]}),kept=await ask(q);
    console.log('pixels that differ: '+(100*apart(fresh,before)).toFixed(2)+'% by the shape, '+(100*apart(fresh,hand)).toFixed(3)+'% between the open renderer and a fresh film');
    assert(apart(fresh,before)>.01,'the shape can be seen');assert(apart(fresh,hand)<=apart(fresh,again)+.0004,'clay in the open renderer is '+apart(fresh,hand)+' beside a fresh film');assert(apart(hand,kept)<.0004,'it stays until the next film');
    // One dab as a plain list, and a thing that is no person.
    const L=f.marks(),on=x=>{const y=L.y0-.03;let best=-1;for(let v=0;v<f.clay.n;v++){const k=3*v,P=f.clay.P;if(Math.abs(P[k]-x)<.0015&&Math.abs(P[k+1]-y)<.0015&&(best<0||P[k+2]>P[3*best+2]))best=v;}return [[...f.clay.P.subarray(3*best,3*best+3)],[...f.clay.N.subarray(3*best,3*best+3)]];};f.start({brush:'draw',radius:12,strength:5});const d=f.dab(...on(.045));f.finish();const clay=d.parts.filter(x=>x.index).flatMap(x=>[...x.index].map((i,k)=>[x.part,i,...x.p.subarray(3*k,3*k+3)]));const dab=await ask({...q,clay});assert(apart(dab,hand)>.0002,'a dab can be seen, '+apart(dab,hand)+' of '+clay.length+' points');
    const boxAt=f.model.parts.length,cube=build('  box(.2,1.62,0,.12,.12,.12)\n  sculpt("none.sculpt")').objects[0].mesh.attributes.position,rows=[];for(let i=0;i<cube.count;i++)if(cube.getZ(i)>.059)rows.push([boxAt,i,cube.getX(i)*.5,cube.getY(i),.12]);const lump=await ask({...q,clay:rows});assert(apart(lump,dab)>.0003,'a box can be pressed');await assert.rejects(ask({...q,clay:[[0,9e6,0,0,0]]}),/point that is not there/);await assert.rejects(ask({...q,mould:[[3,'AAAAAA==']]}),/person that is not there/);
    const times=[],alone=[];for(let i=0;i<9;i++){let t=performance.now();await ask({...q,width:960,height:540,spp:8});alone.push(performance.now()-t);f.start({brush:'draw',radius:8,strength:1});const spot=on(-.045+.001*i);t=performance.now();const e=f.dab(...spot);await ask({...q,width:960,height:540,spp:8,mould:[[0,F.text(f.pack(e))]]});times.push(performance.now()-t);f.finish();}
    const mid=a=>a.sort((x,y)=>x-y)[a.length>>1].toFixed(0);console.log('from one dab on the face to its true picture, 960x540 with 8 samples: '+mid(times)+' ms, of which the picture alone '+mid(alone)+' ms');
  }finally{child.stdin.end('\n');await gone;}
}
main().then(()=>console.log('sculpt: all holds, '+((performance.now()-begun)/1000).toFixed(0)+' s')).catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
