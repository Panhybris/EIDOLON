'use strict';
// The eyes and the mouth of a person made from pictures, as they look from close by.
// 1. Moist dark places carry the mark of the scalp. No hair may grow there: once it grew out
//    of the nostrils and the lids.
// 2. The corners of the eyes are closed. What fills them lies behind the lids, ends in the ball
//    and does not reach the iris.
// 3. Lashes stand on the lid, lean together into points, and the lower ones are few.
// 4. The lower lid leaves the white of the eye free down to the line that was traced.
// 5. An eye can be told to stand a few degrees outward.
// 6. The camera that compares a face with its picture is sharp on the face, not behind it.
// Needs Python with NumPy and SciPy. No graphics card.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),python=process.env.PYTHON||'python',run=(c,a)=>spawnSync(c,a,{cwd:root,encoding:'utf8',timeout:200000,windowsHide:true,maxBuffer:1<<26});
if(run(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eidolon-eyes-')),G=require('../film/tools/studio/groom'),{read}=require('../film/tools/studio/glb');
try{
  const look=path.join(temp,'look.json'),glb=path.join(temp,'p.glb');
  // A change of the head by nothing: it turns on all that a traced person gets.
  fs.writeFileSync(look,JSON.stringify({warp:{at:[[0,-100,1500]],weight:[[0,0,0]]},ball:1.1,iris:1.15,eye_size:.95,fold:{above:2.8,deep:.45},lash_line:.9,gaze:[4,0],lashes:{long:1.3,thick:1.6,many:2,low:.45,join:1,points:20}}));
  let r=run(python,['tools/film_person.py','film/people','female',glb,'--bust','--look',look]);assert.equal(r.status,0,r.stderr);
  const m=read(glb),skin=m.parts.find(p=>p.mesh==='Skin'),p=skin.numbers(skin.attributes.POSITION),r1=skin.numbers(skin.attributes._REGION1),ix=skin.numbers(skin.indices);
  let dark=0;const nose=[];for(let i=0;i<p.length/3;i++)if(r1[4*i]>.3&&r1[4*i+3]>.1){dark++;if(Math.abs(p[3*i])<.016)nose.push(i);}
  assert(dark>800&&nose.length>200,'nostrils and lash lines are marked dark: '+dark+', '+nose.length);
  const h=G.head(read(glb),{cut:'short',length:.06,mess:.2,seed:7}),wet=i=>r1[4*i+3]>.1;
  let wrong=0;for(let s=0;s<h.tri.length;s++)if([0,1,2].every(k=>wet(ix[3*h.tri[s]+k])))wrong++;
  assert.equal(wrong,0,wrong+' hairs grow on moist skin');assert(h.tri.length>20000);
  // The corners.
  const lids=m.extras.lids;let reach=0;
  for(const side of ['L','R']){
    const eye=m.parts.find(p=>p.mesh==='Eye_'+side),e=eye.numbers(eye.attributes.POSITION),mid=[0,1,2].map(c=>{let a=9,b=-9;for(let i=c;i<e.length;i+=3){a=Math.min(a,e[i]);b=Math.max(b,e[i]);}return (a+b)/2;});
    // The iris stands further out than the line of sight, or the face squints.
    let dome=0,top=null;for(let i=0;i<e.length;i+=3){const d=Math.hypot(e[i]-mid[0],e[i+1]-mid[1],e[i+2]-mid[2]);if(d>dome){dome=d;top=[e[i]-mid[0],e[i+1]-mid[1],e[i+2]-mid[2]];}}
    const out=Math.atan2(top[0]*(side==='L'?1:-1),top[2])*180/Math.PI;assert(Math.abs(out-2.4)<1.5,'the iris of '+side+' looks '+out.toFixed(1)+' degrees outward');
    let ball=0;for(let i=0;i<e.length;i+=3)if(e[i+2]<mid[2])ball=Math.max(ball,Math.hypot(e[i]-mid[0],e[i+1]-mid[1],e[i+2]-mid[2]));
    for(const end of ['',' out']){
      const c=m.parts.find(p=>p.mesh==='Skin corner '+side+end);assert(c,'corner '+side+end);const q=c.numbers(c.attributes.POSITION),inner=end?0:1;let sunk=0,free=0,near=9;
      const corner=lids[side][0].edge.at(inner?-1:0);
      for(let i=0;i<q.length;i+=3){const d=Math.hypot(q[i]-mid[0],q[i+1]-mid[1],q[i+2]-mid[2]);if(d<ball-.0001)sunk++;else{free++;near=Math.min(near,Math.abs(q[i]-mid[0]));}assert(q[i+2]<corner[2]+.0035,'the corner stands out of the lids');}
      // At the temple the ball of this woman nearly fills the corner by itself, at the nose it never does.
      assert(sunk>20&&free>(inner?40:0),'the sheet at the '+(inner?'nose':'temple')+' begins outside and ends in the ball: '+sunk+' '+free);assert(near>.0066,'the sheet covers the iris: '+(1000*near).toFixed(1)+' mm');reach=Math.max(reach,near);
    }
  }
  // Lashes.
  const l=G.lashes(m,m.extras.look.lashes),old=G.lashes(m,{}),tip=(h,s)=>[...h.points.slice(4*((s+1)*h.per-1),4*((s+1)*h.per-1)+3)],foot=(h,s)=>[...h.points.slice(4*s*h.per,4*s*h.per+3)],gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const spreads=h=>{let a=0,b=0,n=Math.round(h.count*.2);for(let s=1;s<n;s++){a+=gap(foot(h,s),foot(h,s-1));b+=gap(tip(h,s),tip(h,s-1));}return b/a;};
  assert.equal(l.count,2*(270+Math.round(70*2*.45)));assert(spreads(l)<.8*spreads(old),'tips lean together: '+spreads(l).toFixed(2)+' against '+spreads(old).toFixed(2));
  // The rim of the lids in the fit, and the sharpness of the camera.
  r=run(python,['-c',`
import sys,json,math,numpy as np
sys.path.insert(0,'tools'); import film_person as F, fit_face as T, beside as B
d=F.load('film/people','female'); M=F.FEMALE; dz=M['eye']-F.MALE['eye']; d['p3']=F.pull(d['p3'],F.UNEVEN,dz)
for s in 'LR': d['eye'+s]=F.pull(d['eye'+s][None],F.UNEVEN,dz)[0]
C=np.array([0,-60,M['eye']-20.]); at,_=T.places(d,M); T.C0=C; w=[0,.05,0,2.,400.,420.,1500.]; marks={k:T.seen(np.array([v]),w)[0].tolist() for k,v in at.items() if k.startswith(('lid','corner','wing','eye_','chin','iris'))}
def low(rims):
    f=T.Face(d,M,dict(views=[dict(turn=0,marks=marks)],far=1500,rims=rims),C).solve(); k=[i for i,n in enumerate(f.names) if n=='lidlow4_L'][0]; return f.m[k][2]
move=low([.35,.95])-low([0,0]); print(json.dumps(dict(move=move)))
view=dict(turn=[0,0,0],far=1500,about=[0,-60,1500],scale=2,middle=[0,0]); _,text=B.film('x.glb',view,(520,650),'"none",.6,.3','"#4a3526",4.0','.1,.1,.5,.2,1',(300,340),1.7,0,np.eye(4)); lens=[float(x) for x in text[text.index('lens(')+5:].split(')')[0].split(',')]; focal,focus,stop=lens[7:10]; wide=focal/1000/stop
# The face lies between 65 and 105 mm before the middle of the head. How wide a point is drawn there, on the skin.
print(json.dumps(dict(blur=max(wide*abs(focus-(1.5-x))/(1.5-x)*1000 for x in (.065,.105)))))
`]);assert.equal(r.status,0,r.stderr);const [a,b]=r.stdout.trim().split('\n').map(x=>JSON.parse(x));
  // The smoothness of the face holds back a part of the 0.95 mm.
  assert(a.move<-.3&&a.move>-1.,'the lower lid makes room for the white of the eye: '+a.move.toFixed(2)+' mm');assert(b.blur<.12,'a point on the face is drawn '+b.blur.toFixed(2)+' mm wide');
  console.log(`Eyes: ${dark} dark moist points and no hair on them, corners closed to ${(1000*reach).toFixed(1)} mm beside the pupil, lash tips ${(100*spreads(l)/spreads(old)).toFixed(0)}% as far apart, lower lid ${(-a.move).toFixed(2)} mm lower, face sharp to ${b.blur.toFixed(2)} mm.`);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
