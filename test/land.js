'use strict';
// Land: known heights, strokes, rain, what stands on it, bodies that roll, and clear errors.
// With --gpu also the picture: a mountain before the sky, and old films that did not change.
const assert=require('assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm');
const Land=require('../film/tools/studio/land'),{compile,bake,inspect}=require('../film/tools/studio/build'),E=require('../src/node');
const {height,make,add,points}=Land;let seen=0;
const ok=(v,what)=>{seen++;assert(v,what);};
const near=(a,b,off,what)=>{seen++;assert(Math.abs(a-b)<=off,`${what}: ${a} against ${b}`);};
const same=(a,b,what)=>{seen++;assert.equal(a.length,b.length,what);for(let i=0;i<a.length;i++)if(!Object.is(a[i],b[i]))assert.fail(`${what}: place ${i} is ${a[i]} and ${b[i]}`);};
const plain=(steps,more={})=>make({x:0,y:0,z:0,width:64,depth:64,divisions:128,...more,steps});
const S=(kind,...values)=>({kind,values});
// Shapes with known answers.
{
  const l=plain([S('hill',4,-6,10,5,0)],{y:2});
  near(height(l,4,-6),7,1e-6,'top of a hill');near(height(l,4,-16.5),2,1e-6,'beside the hill');near(height(l,9,-6),2+5*.75*.75,1e-5,'half way down');
  ok(Number.isNaN(height(l,40,0)),'beside the land');
  const n=Land.normal(l,4,-6);near(n[1],1,1e-6,'a top is level');ok(Land.normal(l,9,-6)[0]>.3,'the slope looks outwards');
  for(const shape of [-1,0,1])near(height(plain([S('hill',0,0,10,-3,shape)]),0,0),-3,1e-6,'bottom of a hollow');
  ok(height(plain([S('hill',0,0,10,5,-1)]),4,0)>4.99,'a flat top is flat');ok(height(plain([S('hill',0,0,10,5,1)]),4,0)<height(plain([S('hill',0,0,10,5,0)]),4,0)-.5,'a pointed hill is lean');
  const r=plain([S('ridge',-10,0,10,0,8,6,0)]);for(const x of [-10,-3.5,0,10])near(height(r,x,0),6,1e-6,'crest of a ridge');near(height(r,0,4),0,1e-6,'foot of a ridge');
  const p=plain([S('rough',9,20,3,.4),S('level',3,5,6,1.5,.5)]);for(const [x,z] of [[3,5],[7,5],[3,0],[6.5,8.5]])near(height(p,x,z),1.5,1e-6,'a level place');
  const t=plain([S('hill',0,0,30,12,0),S('terrace',2,1)]);let flat=0;for(let o=0;o<t.heights.length;o++){const i=o%t.nx,k=(o-i)/t.nx;if(i>0&&k>0&&Math.abs(t.heights[o]-t.heights[o-1])<.01&&Math.abs(t.heights[o]-t.heights[o-t.nx])<.01&&t.heights[o]>1)flat++;}
  ok(flat>700,'terraces have level steps: '+flat);
  const u=plain([S('rough',10,30,7,.3)]),h=[...u.heights],span=Math.max(...h)-Math.min(...h);ok(span>4&&span<14,'unevenness of 10 m: '+span);
  const wide=make({x:0,y:0,z:0,width:30,depth:20,divisions:60,steps:[]});seen++;assert.deepEqual([wide.nx,wide.nz,wide.cell],[61,41,.5]);
}
// A stroke is the union of its path: its height does not hang on the number of points.
{
  const few='-20 0 20 0',many=Array.from({length:161},(_,i)=>`${-20+i/4} 0`).join(' ');
  const a=plain([S('brush','raise',5,2,few)]),b=plain([S('brush','raise',5,2,many)]);
  for(const x of [-20,-7.3,0,12])near(height(a,x,0),2,1e-5,'middle of a stroke');
  for(let o=0;o<a.heights.length;o++)assert(Math.abs(a.heights[o]-b.heights[o])<1e-5,'two points against 161');seen++;
  near(height(plain([S('brush','dig',5,2,'0 0')]),0,0),-2,1e-6,'one dab digs');
  const cross=plain([S('brush','raise',4,1,'-15 0 15 0 15 15 0 15 0 -15')]);near(Math.max(...cross.heights),1,.01,'a stroke that crosses itself is no higher there');
  // Three points make a bend, not a corner: the path leaves the straight line before it.
  const bent=plain([S('brush','raise',2,1,'-20 0 0 0 0 20')]);ok(height(bent,-10,-1.2)>height(bent,-10,1.2)+.1,'a stroke bends like a hand');
  const rough=plain([S('rough',6,14,2,.5)]),spread=(l,r)=>{let n=0,s=0,q=0;for(let z=-r;z<=r;z+=.5)for(let x=-r;x<=r;x+=.5){const h=height(l,x,z);n++;s+=h;q+=h*h;}return Math.sqrt(q/n-(s/n)**2);},was=spread(rough,3),begin=height(rough,0,0);
  const l=plain([S('rough',6,14,2,.5),S('brush','level',8,1,'0 0')]);near(height(l,1,1),begin,1e-5,'level takes the height where it begins');near(height(l,20,20),height(rough,20,20),0,'nothing changes beside a stroke');
  const wavy=plain([S('rough',3,3,2,.5)]),calm=plain([S('rough',3,3,2,.5),S('brush','smooth',9,1,'-3 0 3 0')]);ok(spread(calm,3)<.6*spread(wavy,3),'smooth calms the ground');ok(was>0,'there was something to smooth');
  const snow=plain([S('brush','snow',5,1,'0 0'),S('brush','grass',5,1,'3 0')]);ok(snow.paint.snow[64*129+58]>100&&snow.paint.snow[64*129+72]<30&&snow.paint.grass[64*129+70]>100,'one cover takes the place of another');
  ok(plain([S('brush','snow',5,-1,'0 0')]).paint.snow[64*129+64]===-127,'a cover can be taken away');
}
// Points as text.
{
  const line=Array.from({length:200},(_,i)=>[i*.05,Math.sin(i*.03)*4]),text=points.write(line),back=points.read(text);
  ok(back.length<80&&!/\.\d{3}/.test(text),'short: '+text.length+' letters');
  for(const [x,z] of line){let d=1e9;for(let j=0;j+3<back.length;j+=2){const ax=back[j],az=back[j+1],dx=back[j+2]-ax,dz=back[j+3]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-ax-t*dx,z-az-t*dz));}assert(d<.03,'a stroke keeps its path: '+d);}seen++;
  seen+=2;assert.equal(points.write([1,2,1,2]),'1 2');assert.equal(points.write([0,-.001,5,0]),'0 0 5 0');
  for(const [bad,why] of [['',/needs points/],['1 2 3',/an x and a z/],['1 a',/as numbers/]]){seen++;assert.throws(()=>points.read(bad),why);}
}
// The same again is the same to the last bit, and step by step is the same as all at once.
const long=[S('hill',-8,-10,22,13,0),S('rough',7,22,1,.3),S('erode',.5,1),S('ridge',5,5,20,14,7,-2,0),S('terrace',1.5,.4),S('brush','rough',6,1,'0 0 9 3 12 9'),S('brush','smooth',5,.7,'0 0 9 3'),S('brush','rock',5,.8,'0 0 9 3'),S('level',-4,12,5,3,.5),S('cover','alps',0,0,.5,.5)];
{
  const a=plain(long),b=plain(long),c=plain([]);
  for(const step of long)add(c,step);
  for(const q of [b,c]){same(a.heights,q.heights,'heights');same(a.flow,q.flow,'water');same(a.settled,q.settled,'earth');same(a.paint.rock,q.paint.rock,'paint');}
  // Only the corners in the rectangle have changed.
  const was=a.heights.slice(),r=add(a,S('brush','raise',4,1,'6 6 9 9'));
  for(let o=0;o<was.length;o++){const i=o%a.nx,k=(o-i)/a.nx;if(was[o]!==a.heights[o])assert(i>=r[0]&&i<=r[2]&&k>=r[1]&&k<=r[3],'a change beside the rectangle');}seen++;
  // A land that exists is taken over when only the end of the list is new.
  const t0=performance.now(),d=make({...a.spec,steps:[...long,S('brush','dig',4,1,'1 1')]},a),took=performance.now()-t0;
  same(d.heights,plain([...long,S('brush','dig',4,1,'1 1')]).heights,'taken over');ok(took<60,'without raining again: '+took.toFixed(1)+' ms');
  // A mesh that is brought up to date equals a new one.
  const e=plain(long),m=Land.mesh(e),q=add(e,S('brush','raise',4,1,'6 6 9 9'));Land.refresh(e,m,q);same(m.v,Land.mesh(e).v,'mesh after a stroke');
  ok(m.v.length===6*e.nx*e.nz&&m.t.length===6*128*128,'corners and triangles');
  // A stroke that is still being drawn leaves nothing behind.
  const before=e.heights.slice(),hand=Land.trial(e);hand.show(S('brush','raise',4,1,'0 0'));hand.show(S('brush','snow',4,1,'0 0 3 3'));hand.show(S('brush','raise',4,1,'0 0 5 5'));ok(height(e,2,2)>height(plain(long),2,2)+.9,'a stroke on trial shows');hand.drop();
  same(e.heights,before,'taken back');ok(!e.paint.snow&&e.spec.steps.length===long.length+1,'no step is left');
  // The browser loads the same file as a plain script.
  const page=vm.createContext({performance});vm.runInContext(fs.readFileSync(path.join(__dirname,'../film/tools/studio/land.js'),'utf8'),page);
  same(vm.runInContext('EidLand',page).make({...plain([]).spec,steps:long}).heights,plain(long).heights,'the same land in a page');
}
// Rain: nothing gets lost, every cell finds its way down, and the water gathers in rivers.
{
  const steps=[S('rough',60,110,3,.4)],spec={x:0,y:0,z:0,width:200,depth:200,divisions:200},dry=make({...spec,steps}),wet=make({...spec,steps:[...steps,S('erode',.7,4)]}),e=wet.erosion;
  let a=0,b=0;for(const h of dry.heights)a+=h;for(const h of wet.heights)b+=h;
  near(a-b,e.carried/(wet.cell**2),1e-3*Math.abs(a-b)+1,'what is missing was carried away');near(e.cut,e.settled+e.carried,1e-6*e.cut,'cut is settled and carried');
  near(e.rivers,e.carried,.02*e.cut,'what left over the edge was weighed');ok(e.cut>1000&&e.settled>.02*e.cut&&e.carried>0,'it rained');
  const lowest=Math.min(...dry.heights),highest=Math.max(...dry.heights);ok(Math.min(...wet.heights)>=lowest-.5&&Math.max(...wet.heights)<=highest+.5,'rain piles nothing up');
  // Cells in a closed hollow: noise has many, a land made by rivers has few.
  const holes=l=>{let n=0;for(let k=1;k<l.nz-1;k++)for(let i=1;i<l.nx-1;i++){const o=k*l.nx+i,h=l.heights[o];if([-1,1,-l.nx,l.nx,-l.nx-1,-l.nx+1,l.nx-1,l.nx+1].every(d=>l.heights[o+d]>h))n++;}return n;};
  ok(holes(wet)<.5*holes(dry),`closed hollows: ${holes(dry)} before the rain, ${holes(wet)} after`);
  // Rivers branch: few places carry much water, and big ones lie lower than their sides.
  let much=0,deep=0,all=0;for(let k=3;k<wet.nz-3;k++)for(let i=3;i<wet.nx-3;i++){const o=k*wet.nx+i;if(wet.flow[o]<128)continue;much++;const h=wet.heights,side=(h[o-3]+h[o+3]+h[o-3*wet.nx]+h[o+3*wet.nx])/4;all++;if(side>h[o])deep++;}
  ok(much>50&&much<.15*wet.heights.length,'rivers are narrow: '+much);ok(deep>.75*all,'and lie in valleys: '+(deep/all).toFixed(2));
  const other=make({...spec,steps:[...steps,S('erode',.7,5)]});ok(other.heights.some((h,i)=>h!==wet.heights[i]),'another seed, another rain');
  same(make({...spec,steps:[...steps,S('erode',0,5)]}).heights,dry.heights,'no rain changes nothing');
  // Flat ground stays flat and finite at every size, strength and seed.
  for(const d of [32,128,300])for(const s of [1,2])for(const h of make({x:0,y:0,z:0,width:40,depth:40,divisions:d,steps:[S('hill',-6,-4,15,7,0),S('rough',1.2,9,1,.3),S('erode',1,s)]}).heights)assert(h>-2&&h<8.5,'rain went wild: '+h);seen++;
}
// Words. Short names in a film block, long names elsewhere, one scene.
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-land-')),file=path.join(dir,'land.eid');
const scene=(body,opt={})=>compile(file,new Map(),{text:`film "Land" 2s at 24 size 64x36 {\n  camera(0, 0,12,30, 0,0,0)\n${body}\n}`,...opt});
const ground='  land(0,1,0, 40,40,64)\n  hill(2,3, 12,4)\n  rough(1,8, seed:5)\n';
{
  const a=scene(ground+'  erode(0.4,2)\n  brush("raise",3,1,"0 0 5 5")\n  cover("meadow")\n'),l=a.lands.list[0].land;
  const b=compile(file,new Map(),{text:'on start {\n  studio_begin(64,36,24,48)\n  studio_camera(0, 0,12,30, 0,0,0, 35,4,0)\n  studio_land(0,1,0, 40,40,64)\n  studio_hill(2,3, 12,4, 0)\n  studio_rough(1,8,5,0.3)\n  studio_erode(0.4,2)\n  studio_brush("raise",3,1,"0 0 5 5")\n  studio_cover("meadow",0,0,0.5,0.5)\n}'}).lands.list[0].land;
  same(l.heights,b.heights,'short and long names');seen++;assert.deepEqual(l.spec.steps,b.spec.steps);
  const m=a.objects[0];ok(m.paint.finish===17&&m.owner.declaration.kind==='land','a cover has a surface of its own');
  ok(scene(ground).objects[0].paint.finish===undefined,'a land without cover takes the paint');
  // The window finds every statement again, with its place.
  const w=scene(ground+'  paint(#aa3322)\n  ball(0,9,0,1)\n  brush("snow",3,1,"0 0")\n  blades(50,0.4)\n  cover("alps")\n',{callSites:true}),own=w.objects[0].owner;
  seen++;assert.deepEqual(own.changes.map(c=>[c.kind,c.line]),[['hill','Line 4'],['rough','Line 5'],['brush','Line 8'],['blades','Line 9'],['cover','Line 10']]);ok(own.changes.every(c=>c.site&&c.site.s>=0),'with its place in the text');
}
// ground() tells the height so far, and what stands goes along when the land changes.
{
  const say=(body)=>{const s=scene(body);return s.objects.filter(o=>!o.owner.land&&!o.child).map(o=>o.owner.matrix.elements[13]);};
  const now=plain([]);const l=make({x:0,y:1,z:0,width:40,depth:40,divisions:64,steps:[S('hill',2,3,12,4,0),S('rough',1,8,5,.3)]});
  const [a,b]=say(ground+'  box(3, ground(3,4)+0.25, 4, 1,0.5,1)\n  brush("raise",4,2,"3 4")\n  box(3, ground(3,4)+0.25, 4, 1,0.5,1)\n');
  near(a,height(l,3,4)+.25,1e-6,'a box on ground()');near(b,a+2,.08,'ground() after one more stroke');ok(now.nx>0,'a land');
  const [c,d]=say(ground+'  box(3, 0.25, 4, 1,0.5,1)\n  stand()\n  box(3, 0.25, 4, 1,0.5,1)\n  stand(0.1)\n  brush("raise",4,2,"3 4")\n');
  near(c,height(l,3,4)+2.25,.08,'stand() knows the finished land');near(d,c-.1,1e-9,'sunk by 0.1');
  // A moving thing keeps to the ground at its keys and between them.
  const s=scene(ground+'  ball(0,0.5,0,0.5)\n  key(0, -8,0.5,-2)\n  key(2, 9,0.5,6)\n  stand()\n'),end=s.lands.list[0].land;
  for(const t of [0,.37,1,1.6,2]){const e=inspect(s,1,t).matrix,x=-8+17*t/2,z=-2+8*t/2;near(e[12],x,1e-9,'x of a key');near(e[13],height(end,x,z)+.5,1e-6,'above the ground at '+t+' s');}
}
// Clear errors, at the statement that is wrong.
for(const [text,why] of [
  ['  hill(0,0,5,1)','Use hill after a land'],['  stand()','Use stand after a land'],['  box(0,ground(0,0),0,1,1,1)','There is no land yet'],
  [ground+'  box(0,ground(90,0),0,1,1,1)','There is no land at 90, 0. It reaches from -20, -20 to 20, 20'],[ground+'  ball(50,0,0,1)\n  stand()','There is no land at 50, 0'],
  ['  land(0,0,0,40,40,2000)','Divisions must be a whole number in 8..1024'],['  land(0,0,0,0,40)','Width must be in 0.1..20000'],
  [ground+'  hill(0,0,-5,1)','Radius must be in 0.01..20000'],[ground+'  hill(0,0,5,1,3)','Shape must be in -1..1'],[ground+'  rough(-1)','Height must be in 0..10000'],[ground+'  erode(2)','Amount must be in 0..1'],
  [ground+'  brush("paint",3,1,"0 0")','Unknown brush paint. Try raise, dig, smooth, level, rough, grass, soil, rock, sand, snow'],[ground+'  brush("raise",3,1,"0 0 4")','Every point of a stroke needs an x and a z'],[ground+'  brush("snow",3,4,"0 0")','Strength of snow must be in -1..1'],
  [ground+'  cover("jungle")','Unknown cover jungle. Try alps, meadow, desert, beach, moon, snow'],[ground+'  cover("alps")\n  cover("snow")','Use cover once for each land'],
  [ground+'  key(0,1,1,1)','A land stays where it is'],[ground+'  blades(99)\n  blades(99)','Use blades once'],[ground+'  cover("moon")\n  blades(99)','No grass grows where the camera looks'],['  surface("wool")\n'+ground+'  cover("alps")','A land with a cover has its own surface'],
  [ground+'  box(0,1,0,1,1,1)\n  stand()\n  stand()','Use stand once'],
])
  {seen++;try{scene(text);assert.fail('no error: '+text);}catch(e){assert(e.message.includes(why)&&/land\.eid:Line \d+ studio_|studio_ground/.test(e.message),`${text}\n${e.message}`);}}
seen++;assert.throws(()=>E.run('let y: num = 0\non start { y = studio_ground(0,0) }'),/Run this program with eid studio/);
// Bodies: a ball let go above a slope lands on it and rolls down. A wall gets a footing.
async function fall(){
  const s=scene('  land(0,0,0, 40,40,96)\n  hill(-6,0, 16,7)\n  for i in 0..3 {\n    ball(0, 1.1, -4+4*i, 0.4)\n    stand()\n    body(2000)\n  }\n  masonry(8,0,9, 4,1,0.3, 1,0.5, "concrete")\n  stand()\n  hill(9.5,9, 4,-1)\n'),l=s.lands.list[0].land,out=path.join(dir,'fall.eid3');
  const wall=s.walls[0],low=Math.min(...wall.cells.map(c=>c.at[1]-c.size[1]/2)),foot=s.objects.at(-1).owner;
  let high=-9,deep=9;for(let x=6;x<=10;x+=.1)for(const z of [8.85,9,9.15]){const h=height(l,x,z);high=Math.max(high,h);deep=Math.min(deep,h);}
  near(low,high,.02,'the lowest row lies on the highest ground below it');const y=foot.matrix.elements[13],h=foot.shape.dims[1]/2;near(y+h,low,1e-6,'the footing carries the wall');ok(y-h<deep,'and goes down into the lowest ground');
  const info=await bake(s,out),b=fs.readFileSync(out);ok(info.bodies===3,'three bodies fall');
  // Read back where the balls are in each picture.
  let at=40+20+28*info.lights;for(let i=0;i<info.meshes;i++){const v=b.readUInt32LE(at),t=b.readUInt32LE(at+4);at+=8+24*v+12*t;}
  at+=32*info.instances;const row=4*(9+12*info.instances),where=(f,i)=>[9,10,11].map(k=>b.readFloatLE(at+f*row+4*(9+12*i+k)));
  for(let i=1;i<=3;i++){
    const a=where(0,i),e=where(47,i);ok(e[0]>a[0]+3&&e[1]<a[1]-1.5,'rolled down: '+a.map(n=>n.toFixed(2))+' to '+e.map(n=>n.toFixed(2)));
    for(let f=0;f<48;f++){const p=where(f,i),n=Land.normal(l,p[0],p[2]);assert((p[1]-height(l,p[0],p[2]))*n[1]>.38,'a ball in the ground in picture '+f);}seen++;
    near((e[1]-height(l,e[0],e[2]))*Land.normal(l,e[0],e[2])[1],.4,.06,'it rolls on the ground');
  }
}
async function pictures(){
  const {spawnSync}=require('child_process'),P=require('../film/tools/png'),eid=path.join(__dirname,'../tools/eid.js');
  const shot=(film,out,...more)=>{const r=spawnSync(process.execPath,[eid,'studio','frame',film,'--out',out,...more],{encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);return P.read(out);};
  // A mountain 700 m away is seen, snow is brighter than rock, and it stands before the sky.
  fs.writeFileSync(file,'film "Far" 1s at 24 size 320x180 {\n  sky(#6688bb, 1)\n  lamp(0,3000,3000, 100, 60000000,60000000,60000000)\n  land(0,0,-500, 900,900, 128)\n  hill(0,-700, 300,260)\n  cover("alps")\n  camera(0, 0,90,0, 0,120,-700, 40,500,0)\n}');
  const a=shot(file,path.join(dir,'far.png'),'--spp','8'),mean=(x,y)=>{let s=[0,0,0];for(let k=-3;k<=3;k++)for(let i=-3;i<=3;i++)for(let j=0;j<3;j++)s[j]+=a.rgb[3*((y+k)*a.w+x+i)+j]/49;return s;};
  const sky=mean(20,10),top=mean(160,48),low=mean(160,120);ok(sky[2]>sky[0]+20,'sky beside the mountain');ok(top[0]>low[0]+30&&Math.abs(top[0]-top[2])<45,'snow on the top: '+top.map(Math.round)+' over '+low.map(Math.round));
  // Films without land come out as they did before land was added.
  const sums={first_light:'48084c8590510085c0a0e28d6faf75ae099070517c268c03c978ebc9e04ebd2c',sundown:'977deff861c5b9b111f526064ef4625da91712936ea0e347234ad8e4a008c680',tide:'dc7a1e5c5bcec28ee4db5f0f7a4359546894647b86003ef214de245ec1220c4e'};
  for(const [name,sum] of Object.entries(sums)){const out=path.join(dir,name+'.png');shot(path.join(__dirname,'../examples',name+'.eid'),out,'--frame','24','--size','480x270','--spp','16');const got=require('crypto').createHash('sha256').update(fs.readFileSync(out)).digest('hex');seen++;if(got!==sum)console.log('note: '+name+' differs from the picture of an RTX 3080 with this driver');if(process.argv.includes('--same-card'))assert.equal(got,sum,name);}
}
(async()=>{try{await fall();if(process.argv.includes('--gpu'))await pictures();console.log(seen+' checks of land passed.');}finally{fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
