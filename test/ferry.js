'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {compile,bake}=require('../film/tools/studio/build');
const {audit}=require('../film/tools/studio/projection');
const foley=require('../film/tools/studio/foley');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-choreo-'));
async function main(){
  const sea=compile('examples/ferry.eid');
  assert.equal(sea.contacts.length,15);
  assert.equal(sea.frames,1800);
  assert.equal(sea.contacts.at(-1).kind,'disarm');
  assert.equal(sea.contacts.at(-1).frame,1476);
  assert(compile('examples/ferry.eid',new Map([['splash','1']])).objects.length>sea.objects.length);
  const a=compile('examples/chapel.eid');
  for(const s of [sea,a])assert(s.contacts.every(c=>c.gapMetres<.002));
  assert.equal(a.cameras.length,1200);
  assert.equal(a.contacts.length,13);
  assert.deepEqual(a.contacts.filter(c=>['sever','open'].includes(c.kind)).map(c=>c.frame),[391,1021]);
  const face=a.tracks.get('oak.face');
  assert(face.sample(17.02).distanceTo(face.sample(17.48))>.58);
  assert(face.sample(19.98).y<.18);
  for(const obj of a.objects){
    if(typeof obj.local!=='function')continue;
    for(let i=0;i<1200;i++){
      const m=obj.local(null,i/60);
      assert(m.elements.every(x=>Number.isFinite(x)&&Math.abs(x)<20),'unstable pose at '+i);
      assert(Math.abs(m.determinant())>1e-8,'degenerate transform at '+i);
    }
  }
  const wav=path.join(tmp,'foley.wav');
  foley(wav,a);
  assert.equal(fs.statSync(wav).size,44+48000*20*4);
  const info=await bake(a,path.join(tmp,'shot.eid3'),audit([],false));
  assert.equal(info.frames,1200);
  const bad=path.join(tmp,'invalid.eid');
  fs.writeFileSync(bad,'on start { studio_begin(64,64,60,120)\nstudio_fencer("a",0,0,"ffffff","000000")\nstudio_fencer("a",1,90,"ffffff","000000")\n}');
  assert.throws(()=>compile(bad),/unique fencer/);
  console.log('Ferry and Chapel passed. Contact timing, 1200 poses, audio, packet and invalid actors checked.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
