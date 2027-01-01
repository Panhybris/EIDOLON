'use strict';
// Veins on hands and arms: they lie on the back of the hand and never in the palm, no
// two hands have the same ones, hers are fainter than his, and only arms have them.
// Needs Python with NumPy and SciPy.
const {spawn,spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),python=process.env.PYTHON||'python';
if(spawnSync(python,['-c','import numpy,scipy']).status!==0){console.log('Skipped: this needs Python with NumPy and SciPy.');process.exit(0);}
const measure=sex=>new Promise((done,fail)=>{const p=spawn(python,['tools/people_lab/veins.py',sex],{cwd:root});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',fail);p.on('close',code=>code?fail(Error(err)):done(JSON.parse(out)));});
const alike=(a,b)=>{const m=x=>x.reduce((s,y)=>s+y,0)/x.length,p=m(a),q=m(b);let s=0,t=0,u=0;a.forEach((x,i)=>{s+=(x-p)*(b[i]-q);t+=(x-p)**2;u+=(b[i]-q)**2;});return s/Math.sqrt(t*u);};
(async()=>{
  const [her,him]=await Promise.all(['female','male'].map(measure));
  for(const who of [her,him]) {
    for(const s of 'LR') {
      const a=who[s];assert.equal(a.bad,0);assert.equal(a.palm,0,who.sex+': a vein in the palm');
      assert(a.back>.06&&a.back<.25,`${who.sex} ${s}: veins under ${(100*a.back).toFixed(0)}% of the back of the hand`);assert(a.fore>.05&&a.fore<.25,who.sex+': the forearm');
      // From one point of the net to the next a vein may not jump, or it gets teeth.
      assert(a.step<.4,`${who.sex} ${s}: a vein jumps by ${a.step} between two points`);
    }
    for(const [part,[low,high]] of Object.entries(who.arms||{})) if(/arm/.test(part))assert.equal(low,1,part+' does not say that it is an arm');else assert(high<.5,part+' says that it is an arm');
  }
  const hands=[...her.pattern,...him.pattern];
  for(let i=0;i<4;i++)for(let k=0;k<i;k++)assert(alike(hands[i],hands[k])<.9,`hands ${k} and ${i} have the same veins`);
  assert(her.lift<him.lift,'hers stand out as much as his');
  console.log(`Veins passed. They lie under ${(100*him.L.back).toFixed(0)}% of the back of his hand, none in the palm, and no two of the four hands are the same.`);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
