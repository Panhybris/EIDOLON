'use strict';
// The film examples/thin_sheet.eid, built by the real film builder. A counter and
// a rod fall from rest onto 2 mm of steel. With the old rule, where only things
// that start with a speed follow their path, both go through. So this also proves
// that the meter can show the fault.
// Run: node test/thin-sheet.js
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const studio=path.join(__dirname,'../film/tools/studio');
const forces=require(path.join(studio,'forces')),{compile,bake}=require(path.join(studio,'build')),{audit}=require(path.join(studio,'projection'));
const film=path.join(__dirname,'../examples/thin_sheet.eid'),{world,body}=forces;
const old=(R,moves)=>moves?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed();
const half=[[.0125,.001,.0125],[.15,.005,.005]];
async function fall(rule) {
  const out=[{through:false,deep:0,shown:0},{through:false,deep:0,shown:0}];
  forces.body=rule;
  forces.world=(R,rate)=>{
    const w=world(R,rate),step=w.step.bind(w),each=forces.steps(rate);let n=0;
    w.step=(...a)=>{
      step(...a);n++;let i=0;
      w.forEachRigidBody(b=>{
        if(!b.isDynamic())return;
        const p=b.translation(),q=b.rotation(),h=half[i],o=out[i++];
        if(Math.abs(p.x)>.2||Math.abs(p.z)>.12)return;
        if(p.y<-.02&&p.y>-.14)o.through=true;
        // Height of the lowest corner above the upper face of the sheet.
        const up=[2*(q.x*q.y+q.w*q.z),1-2*(q.x*q.x+q.z*q.z),2*(q.y*q.z-q.w*q.x)];
        const sink=.001-(p.y-h.reduce((s,v,k)=>s+v*Math.abs(up[k]),0));
        o.deep=Math.max(o.deep,sink);if(n%each===0)o.shown=Math.max(o.shown,sink);
      });
    };
    return w;
  };
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-thin-'));
  try { await bake(compile(film,new Map(),{}),path.join(temp,'film.eid3'),audit([0],false)); }
  finally { forces.world=world;forces.body=body;fs.rmSync(temp,{recursive:true,force:true}); }
  return out;
}
(async()=>{
  const before=await fall(old);
  assert.ok(before[0].through&&before[1].through,'the old rule no longer shows the fault, so this film proves nothing');
  const now=await fall(body);
  ['counter','rod'].forEach((name,i)=>{
    const {through,deep,shown}=now[i];
    console.log(`${name}: deepest ${(deep*1000).toFixed(2)} mm, in a shown picture ${(shown*1000).toFixed(2)} mm`);
    assert.ok(!through,`the ${name} goes through the sheet`);
    // Never out at the lower face, and nothing the eye can find in a picture.
    assert.ok(deep<.002,`the ${name} reaches the lower face of the sheet`);
    assert.ok(shown<.0005,`the ${name} stands ${(shown*1000).toFixed(2)} mm deep in a shown picture`);
  });
  console.log('Thin sheet: both stay on top of 2 mm of steel, and with the old rule both go through.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
