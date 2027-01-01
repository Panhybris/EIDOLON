'use strict';
// A fresh checkout exercises the controller, export staging and contact sound.
// Add the local CC0 bake for mesh tests and the finished MP4 for a decode test.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const {plan,stage}=require('../tools/motion');
const {verify,sound}=require('../tools/finish_motion');
const refreshed=fs.existsSync(path.join(root,'film/out/second/take/intermission.eid'));
const out=path.resolve(root,process.argv[2]||(refreshed?'film/out/second':'film/out'));
const dir=path.join(out,'take'),movie=path.join(out,'Intermission.mp4');
const baked=fs.existsSync(path.join(dir,'intermission.glb'));
const run=spawnSync(process.execPath,['test/motion.js',...(baked?[dir]:[])],{cwd:root,windowsHide:true,stdio:'inherit'});
if(run.error)throw run.error;
assert.equal(run.status,0);
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eidolon-contacts-'));
try{
  const outputs=[];
  const data={root:[0,0,0],yaw:0,grip:0,goal:[.39,1.04,.42],left:false,right:true,
    joints:Array.from({length:33},()=>[0,.93,0])};
  const rows=[JSON.stringify({hz:120})];
  for(let i=0;i<=1800;i++){
    data.left=i>=120;
    data.joints[8]=[-.09,i>=120?.082:.15,0];
    rows.push(JSON.stringify(data));
  }
  fs.writeFileSync(path.join(temp,'poses.jsonl'),rows.join('\n'));
  const mock=plan(temp);
  assert.equal(mock.actor.length,361);
  assert.equal(mock.cameras.at(-1)[0],15);
  assert.doesNotMatch(fs.readFileSync(stage(temp),'utf8'),/\/\/ @(actor|glass|camera)/);
  const wav=path.join(temp,'step.wav');
  for(let pass=0;pass<2;pass++){
    assert.deepEqual(sound(mock,wav),{footfalls:1,knocks:0});
    const bytes=fs.readFileSync(wav);
    assert.equal(bytes.length,44+48000*15*4);
    outputs.push(bytes);
  }
  assert.ok(outputs[0].equals(outputs[1]),'sound must be repeatable');
  const level=t=>{
    let total=0;
    for(let i=0;i<4800;i++)total+=Math.abs(outputs[0].readInt16LE(44+4*(Math.round(t*48000)+i)));
    return total/4800;
  };
  assert.ok(level(1)>5*level(.6),'strike missing at plant');
  if(baked){
    const moviePlan=plan(dir);
    // The commanded velocity is a cubic ease from rest to 3.37 m/s
    // in 0.93 s. Its maximum derivative is 1.5 times the mean slope.
    let acceleration=0,pop=0;
    const {frames,hz}=moviePlan;
    for(let i=1;i<frames.length;i++){
      const a=frames[i],b=frames[i-1];
      if(i>1)acceleration=Math.max(acceleration,
        Math.abs(a.root[2]-2*b.root[2]+frames[i-2].root[2])*hz*hz);
      assert.ok(a.bend.every((x,j)=>x>=0&&x<=(j<2?2.551:2.611)),'hinge at tick '+i);
      for(let j=0;j<a.joints.length;j++){
        const [x,y,z]=a.joints[j],q=b.joints[j];
        pop=Math.max(pop,Math.hypot(x-q[0],y-q[1],z-q[2]));
      }
    }
    assert.ok(Math.abs(acceleration-1.5*3.37/.93)<.03,'root acceleration '+acceleration);
    assert.ok(pop<.08,'joint jump '+pop);
    console.log('Peak acceleration',acceleration.toFixed(3),'m/s², peak joint step',(1000*pop).toFixed(2),'mm');
    const counts=sound(moviePlan,wav);
    assert.equal(counts.footfalls,21);
    assert.equal(counts.knocks,4);
    assert.ok(moviePlan.cameras.every(row=>row.every(Number.isFinite)));
    const {review,gaze}=require('../film/tools/studio/motionReview')(moviePlan,1280,720,24);
    assert.equal(review.frames.length,360);
    const lift=review.frames[145].points.find(p=>p.name==='glass');
    assert.ok(lift.x>540&&lift.x<735&&lift.y>250&&lift.y<505,'glass tracking at lift');
    const wrist=review.frames[145].points.find(p=>p.name==='wrist.L');
    assert.ok(Math.hypot(lift.x-wrist.x,lift.y-wrist.y)<155,'grip tracking');
    if(gaze){
      const {turns,shapes}=gaze.live;
      const yaw=(name,f)=>turns.get(name)[f*3+1];
      assert.ok(yaw('Eye_L',339)>yaw('Head',339)+10,'eyes must lead the turn');
      assert.ok(yaw('Head',358)>6&&yaw('Chest',358)>1,'head and trunk follow');
      assert.ok(shapes.get('blink_L')[339]>.9&&shapes.get('blink_L')[352]<.05,'blink and reopen');
      assert.ok(Math.abs(yaw('Chest',145))<.001,'glance disturbed grip');
    }
    console.log('Verified camera keys and contact effects',counts);
  }else console.log('Optional GLB absent, skipped mesh and performance sound checks.');
  if(fs.existsSync(movie))console.log('Verified decoded pictures',verify(movie).distinct);
  else console.log('Optional MP4 absent, skipped decode.');
}finally{
  for(const name of ['step.wav','poses.jsonl','intermission.eid']){
    const file=path.join(temp,name);
    if(fs.existsSync(file))fs.unlinkSync(file);
  }
  fs.rmdirSync(temp);
}
