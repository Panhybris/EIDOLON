'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const {compile,bake}=require('../film/tools/studio/build');
const {sample}=require('../film/tools/studio/packet');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-studio-test-'));
const input=path.join(temp,'test.eid'),file=path.join(temp,'test.eid3');
function scene(code) {
  fs.writeFileSync(input,'game "Test" { size 64 x 36 }\non start {\n'+code+'\n}');
  return compile(input);
}
const setup='studio_begin(64,36,30,3)\nstudio_camera(0,0,1,6,0,0,0,30,6,0)\n';
async function test(){
  assert.deepEqual(sample([[0,1],[1,3]],.25),[1.5]);
  assert.deepEqual(sample([[1,1],[2,3]],0),[1]);
  assert.deepEqual(sample([[1,1],[2,3]],3),[3]);
  assert.throws(()=>scene('studio_begin(61,36,30,1)'),/even/);
  assert.throws(()=>scene('film_begin(64,36,30,1)'),/timeline edits/);
  assert.throws(()=>scene(setup+'studio_ball(0,0,0,-1)'),/Radius/);
  assert.throws(()=>scene(setup+'studio_velocity(0,0,0)'),/dynamic body|object first/);
  assert.throws(()=>scene(setup+'studio_camera(0,0,1,5,0,0,0,30,5,0)'),/increasing/);
  assert.throws(()=>scene(setup+'studio_ball(0,0,0,1)\nstudio_body(1,1,0)\nstudio_key(0,0,0,1,0,0,0,1)'),/simulated body/);
  const a=scene(setup+'studio_box(0,0,0,1,1,1,0)\nstudio_key(0,0,0,0,0,0,0,1)\nstudio_key(1,30,0,0,0,0,0,1)');
  const summary=await bake(a,file), bytes=fs.readFileSync(file);
  assert.equal(summary.frames,3);
  assert.equal(bytes.toString('ascii',0,4),'EID1');
  assert.equal(bytes.readUInt32LE(4),64);
  assert.equal(bytes.readFloatLE(bytes.length-12),2);
  assert.throws(()=>compile(input,new Map([['missing','3']])),/Unknown control/);
  const wall=path.join(root,'examples/breakthrough.eid');
  const paint=new Map([['finish','eeeeee']]);
  const s=compile(wall,paint);
  assert.equal(s.objects.filter(o=>!o.child && o.owner.body?.[0] && o.owner.shape.dims).length,318);
  assert.ok(s.objects.filter(o=>o.child).every(o=>o.owner.body?.[0]>0));
  const stats=await bake(s,file);
  assert.equal(stats.bodies,319);
  assert.ok(stats.meshes<stats.instances);
  const v=fs.readFileSync(file);
  await bake(compile(wall,paint),file);
  assert.ok(fs.readFileSync(file).equals(v),'physics replay diverged');
  await bake(compile(wall),file);
  const variant=fs.readFileSync(file);
  assert.ok(!variant.equals(v));
  const len=4*stats.frames*(9+stats.instances*12);
  assert.ok(variant.subarray(-len).equals(v.subarray(-len)),'material change moved actors');
  for (const scene of ['shock_front','sundown']) {
    const info=await bake(compile(path.join(root,'examples/'+scene+'.eid')),file);
    assert.ok(info.triangles>10000 && info.frames>=60);
  }
  if(process.argv.includes('--gpu')) {
    const gpu=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
    const draw=(...args)=>spawnSync(gpu,['packet','--in',file,'--out',temp,...args],{encoding:'utf8',windowsHide:true});
    fs.writeFileSync(file,v.subarray(0,v.length-4));
    assert.match(draw().stderr,/motion track length/);
    fs.writeFileSync(file,v);
    assert.match(draw('--start','60').stderr,/frame range/);
    const frame=draw('--start','29','--end','30','--linear');
    assert.equal(frame.status,0,frame.stderr);
    const raw=fs.readFileSync(path.join(temp,'000029.rgba32f'));
    assert.equal(raw.length,960*540*16);
    const pixels=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
    assert.ok(pixels.every(Number.isFinite) && pixels.some(c=>c>1));
    const {w,h}=require('../film/tools/png').read(path.join(temp,'000029.png'));
    assert.deepEqual([w,h],[960,540]);
  }
  console.log('studio tests passed'+(process.argv.includes('--gpu')?' including Vulkan':''));
}
test().catch(e=>{ console.error(e);process.exitCode=1; }).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
