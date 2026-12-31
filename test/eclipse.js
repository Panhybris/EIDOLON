'use strict';
// This test uses the compiler and camera projection. No GPU is necessary.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-eclipse-'));
function cli(...args){
  const child=spawnSync(process.execPath,['tools/eid.js',...args],{cwd:root,windowsHide:true,encoding:'utf8'});
  if(child.error)throw child.error;
  assert.equal(child.status,0,child.stderr);
}
try {
  const film=path.join(temp,'eclipse.eid'),json=path.join(temp,'proof.json');
  cli('new','eclipse',film);
  cli('studio','proof',film,'--strict','--out',json);
  const proof=JSON.parse(fs.readFileSync(json,'utf8'));
  const {width:w,height:h,fps,frames,spp,bounces,shutter,samples,trackFrames}=proof;
  assert.deepEqual([w,h,fps,frames,spp,bounces,shutter,samples],[3840,2160,60,240,48,7,180,6]);
  assert.deepEqual(proof.warnings,[]);
  const controls=Object.fromEntries(proof.controls.map(c=>[c.name,c.value]));
  assert.deepEqual(controls,{haze:0.001,contrast:1.46,bloom:0.061,fstop:6.3,rays:1.04,angle:13,drive:1,sun:'ffb14f'});
  assert.equal(trackFrames.length,frames);
  const separation=trackFrames.map(({frame,points},i)=>{
    assert.equal(frame,i);
    const get=name=>points.find(p=>p.name===name);
    const sun=get('sun'),moon=get('moon'),glass=get('glass');
    for(const p of [sun,moon,glass]){
      assert(p.depth>0&&p.x>w*.04&&p.x<w*.96&&p.y>h*.04&&p.y<h*.96);
      if(i)assert(p.step<80);
    }
    const distance=Math.hypot(sun.x-moon.x,sun.y-moon.y);
    if(distance<24)assert(moon.depth<sun.depth,'moon must occlude the light');
    return distance;
  });
  const closest=Math.min(...separation),at=separation.indexOf(closest);
  assert(at>120&&at<145&&closest<16,'expected transit near 2.2 seconds');
  assert(separation[0]>250&&separation.at(-1)>200,'enter and leave the transit');
  const {compile}=require('../film/tools/studio/build');
  const changes=new Map([['sun','bbddff'],['drive','-1'],['rays','0'],['angle','30'],['fstop','8']]);
  const alt=compile(film,changes);
  assert.equal(alt.knocks.length,8);
  assert.deepEqual(alt.diffraction,{starburst:0,rotation:30});
  console.log('Eclipse passed. Checked',frames,'frames and three tracks. Closest alignment at frame',at,'with',closest.toFixed(2),'pixels between centers.');
  console.log('Baked geometry and motion SHA-256',proof.sha256);
}finally{fs.rmSync(temp,{recursive:true,force:true});}
