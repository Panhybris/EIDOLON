'use strict';
// A person can be described in a small file: clothes, bare feet, face, hair, jewellery.
// 1. The face is found from marks on a picture. The picture is a phantom: the base head,
//    pulled and turned by a known amount, so the right answer is known exactly.
// 2. An invented person from film/people/example.json is sewn, dressed and measured:
//    no skin comes through, the clothes do not go through themselves, hands and feet are bare.
// Needs Python with NumPy and SciPy, and for the second part the film renderer.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),python=process.env.PYTHON||'python',run=(c,a,t=300000)=>spawnSync(c,a,{cwd:root,encoding:'utf8',timeout:t,windowsHide:true,maxBuffer:1<<26});
if(run(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eidolon-look-'));
try {
  const phantom=run(python,['-c',`
import sys,json,math,numpy as np
sys.path.insert(0,'tools'); import film_person as F, fit_face as T
d=F.load('film/people','female'); M=F.FEMALE; dz=M['eye']-F.MALE['eye']
d['p3']=F.pull(d['p3'],F.UNEVEN,dz)
for s in 'LR': d['eye'+s]=F.pull(d['eye'+s][None],F.UNEVEN,dz)[0]
at,_=T.places(d,M); T.C0=np.array([0,-60,M['eye']-20.])
reach=dict(chin=30.,corner=15.,wing=15.)
def went(q):
    # Skin moves together: a pull is felt around the place where it is made.
    out=np.zeros(3)
    for k,b in known.items():
        for s in ('_L','_R') if k+'_L' in at else ('',): out=out+math.exp(-(((q-at[k+s])/reach.get(k,18.))**2).sum())*np.array(b)*[-1 if s=='_R' else 1,1,1]
    return out
known={'corner':[2.,0,1.5],'chin':[0,0,-4.],'wing':[-1.5,0,0],'brow_in':[1.5,0,2.],'brow_top':[1.,0,3.],'brow_out':[1.,0,3.]}
view=[math.radians(${'%s'}),math.radians(5),math.radians(3),3.,400.,420.,700.]
for turn in (-28,0,20):
    view[0]=math.radians(turn); marks={}
    for k,v in at.items():
        base=k[:-2] if k[-2:] in ('_L','_R') else k; side=-1 if k.endswith('_R') else 1; w=went(v); marks[k]=T.seen((v+w)[None],view)[0].round(2).tolist()
    json.dump(dict(marks=marks,noise=.2),open(sys.argv[1]+'/m%d.json'%turn,'w')); json.dump({},open(sys.argv[1]+'/l%d.json'%turn,'w'))
# From the front and from her left side together. Now places also lie deeper or nearer.
known=dict(known,chin=[0,3.,-4.],tip=[0,-2.5,1.]); views=[]
for turn,left in ((0,()),(-90,('_R',))):
    view[0]=math.radians(turn); marks={}
    for k,v in at.items():
        if k.endswith('_R') and left: continue
        base=k[:-2] if k[-2:] in ('_L','_R') else k; side=-1 if k.endswith('_R') else 1; w=went(v); marks[k]=T.seen((v+w)[None],view)[0].round(2).tolist()
    views.append(dict(marks=marks,turn=turn))
json.dump({k:(v+went(v)*[1,1,1]).tolist() for k,v in at.items()},open(sys.argv[1]+'/truth.json','w')); json.dump(dict(views=views,noise=.2),open(sys.argv[1]+'/m2.json','w')); json.dump({},open(sys.argv[1]+'/l2.json','w'))
`.replace("math.radians(%s)",'0.'),temp]);
  assert.equal(phantom.status,0,phantom.stderr);
  for(const turn of [-28,0,20]) {
    const r=run(python,['tools/fit_face.py','film/people','female',path.join(temp,`m${turn}.json`),path.join(temp,`l${turn}.json`)]);assert.equal(r.status,0,r.stderr);
    const found=Number(/head turned (-?\d+)/.exec(r.stdout)[1]),left=Number(/middle [\d.]+ mm before, ([\d.]+) after/.exec(r.stdout)[1]),look=JSON.parse(fs.readFileSync(path.join(temp,`l${turn}.json`),'utf8'));
    assert(Math.abs(found-turn)<=3,`the head was turned by ${turn} degrees and ${found} was found`);assert(left<.8,`the marks are still ${left} mm off`);assert(look.warp.at.length>30);
    console.log(`Phantom turned by ${turn} degrees: found ${found}, marks ${left} mm off.`);
  }
  {
    const r=run(python,['tools/fit_face.py','film/people','female',path.join(temp,'m2.json'),path.join(temp,'l2.json')]);assert.equal(r.status,0,r.stderr);
    const turns=[...r.stdout.matchAll(/head turned (-?\d+)/g)].map(m=>Number(m[1])),left=[...r.stdout.matchAll(/middle [\d.]+ mm before, ([\d.]+) after/g)].map(m=>Number(m[1]));
    assert(Math.abs(turns[0])<=3&&Math.abs(turns[1]+90)<=3,'two views, turned '+turns);assert(Math.max(...left)<.8,'two views, off by '+left);
    // Pictures cannot tell a head that is a little larger, tipped or shifted from another shape.
    // So the found face is laid over the true one first: turned, moved and sized as a whole.
    const fit=run(python,['-c',`
import json,sys,numpy as np
t=json.load(open(sys.argv[1]+'/truth.json')); f=json.load(open(sys.argv[1]+'/l2.json'))['places']; names=[k for k in f if k in t]; i=names.index('chin')
def off(a,b):
    p,q=a-a.mean(0),b-b.mean(0); u,s,v=np.linalg.svd(p.T@q); d=np.diag([1,1,np.sign(np.linalg.det(u@v))]); return np.linalg.norm(p@u@d@v*(s*np.diag(d)).sum()/(p**2).sum()-q,axis=1)
a,b=(np.array([w[k] for k in names]) for w in (f,t)); still=a.copy(); still[i]-=[0,3.,-4.]; e=off(a,b); print(json.dumps(dict(many=len(names),chin=e[i],middle=np.median(e),worst=e.max(),which=names[int(e.argmax())],still=off(still,b)[i])))`,temp]);assert.equal(fit.status,0,fit.stderr);
    const shape=JSON.parse(fit.stdout);assert(shape.many>20);assert(shape.chin<1.2,`the chin has the wrong shape by ${shape.chin} mm`);assert(shape.still>1.2,'this check would not notice a chin that stayed where it was');
    console.log(`Phantom from two sides: turned ${turns.join(' and ')}, marks ${left.join(' and ')} mm off. Shape of ${shape.many} places: chin ${shape.chin.toFixed(2)} mm off, middle ${shape.middle.toFixed(2)}, worst ${shape.worst.toFixed(2)} at ${shape.which}. A chin left in place would be ${shape.still.toFixed(2)} off.`);
  }
  const renderer=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
  if(!fs.existsSync(renderer)){console.log('Look passed, without the clothes: they need the film renderer.');process.exit(0);}
  const model=path.join(temp,'person.glb'),b=run(python,['tools/film_person.py','film/people','female',model,'--fine','1.3','--look','film/people/example.json']);assert.equal(b.status,0,b.stderr);
  const raw=fs.readFileSync(model),doc=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12))),names=doc.meshes.map(m=>m.name);
  for(const n of ['Skin foot L','Skin foot R','Bracelet R','Jeans','Shirt'])assert(names.includes(n),'the person has no '+n);assert(!names.some(n=>/Shoe|Sole|Lace|Socks/.test(n)),'bare feet in shoes');
  const film=path.join(temp,'person.eid'),packet=path.join(temp,'person.eid3');
  fs.writeFileSync(film,'film "look" 2s at 24 fps size 320x480 {\n  lens(0, 0,1.05,4.2, 0,.92,0, 75,4.2,8)\n  actor("person.glb",0,0,0,1.66,0)\n  act("stand",1,1)\n  groom("swept",.3,.5,0)\n}\n');
  let r=run(process.execPath,['tools/eid.js','studio','bake',film,'--out',packet]);assert.equal(r.status,0,r.stderr);
  r=run(renderer,['packet','--in',packet,'--out',path.join(temp,'o'),'--start','0','--end','48','--picks','0,40','--clothes']);assert.equal(r.status,0,r.stderr);
  const all=[...r.stdout.matchAll(/^clothes (\{.*\})/gm)].map(m=>JSON.parse(m[1]));assert.equal(all.length,2,r.stdout.slice(-400));
  // The throat stands free in the open hood. Only skin below the neck has to stay covered.
  for(const m of all)m.out=[...m.whereSkinCm.matchAll(/\((-?\d+) (-?\d+) (-?\d+)\):(\d+)/g)].filter(k=>Number(k[2])<=130).reduce((n,k)=>n+Number(k[4]),0);
  for(const m of all){assert(m.points>9000&&m.stretch<.03,JSON.stringify(m));assert(m.out<20,`${m.out} points of the skin come through the clothes: ${m.whereSkinCm}`);assert(m.itself<260&&m.other<200,`the clothes go through themselves at ${m.itself} places, and through each other at ${m.other}`);}
  console.log(`An invented person in hoodie and loose trousers: ${Math.max(...all.map(m=>m.out))} points of skin come through below the neck, ${Math.max(...all.map(m=>m.itself))} edges go through the same cloth, ${Math.max(...all.map(m=>m.other))} through the other.`);
  console.log('Look passed.');
}catch(e){console.error(e.message);process.exitCode=1;}finally{fs.rmSync(temp,{recursive:true,force:true});}
