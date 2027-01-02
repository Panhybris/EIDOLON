// End-to-end tests with synthetic colours, a matte and non-musical test noise.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {read,inspect,audit,command,probe}=require('../film/tools/edit');
const {render}=require('../film/tools/compose');
const png=require('../film/tools/png');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-tests-'));
const file=n=>path.join(dir,n);
const ff=(...args)=>command('ffmpeg',['-hide_banner','-v','error','-nostdin',...args],dir);
function make(body,params) {
  fs.writeFileSync(file('scene.eid'),'on start { film_begin(160,96,24,4)\n'+body+'\n}');
  return read(file('scene.eid'),params);
}
function get(p,frame,name) {
  const out=file(name+'.png');
  render(p,{frame,out,codec:'png'});
  const {w,rgb}=png.read(out);
  return (x,y)=>[...rgb.subarray((y*w+x)*3,(y*w+x)*3+3)];
}
const near=(actual,expected,tol=3)=>assert.ok(actual.every((x,i)=>Math.abs(x-expected[i])<=tol),actual+' expected '+expected);
const bg='film_card("000040",0,4,0,0,160,96)\n';
try {
  assert.throws(()=>make(bg+'film_move(2,2) film_key(3,50,5)'),/increasing/);
  assert.throws(()=>make(bg+'film_clip("missing.mp4",0,4,0,0,0,160,96)'),/Missing file/);
  assert.throws(()=>make(bg+'film_master(-16,-1)'),/audio track/);
  assert.throws(()=>make(bg,new Map([['missing','5']])),/Unknown film parameter/);
  assert.throws(()=>make(bg+'film_num("x", 1)',new Map([['x','bad']])),/finite number/);
  assert.equal(audit(make(bg+'film_card("ffffff",0,1,200,0,2,2)')).length,1);
  console.log('ok invalid timelines, unused parameters and off-screen QA');
  const p=make(bg+`film_card("ff0000",0.5,2,0,0,40,40)
    film_key(1,40,20)
    film_move(80,40)
    film_title(film_text("label","100%"),0,4,4,66,18,"ffffff")`,new Map([['label',"50%: [title]"]]));
  assert.equal(inspect(p,36).layers[1].x,40);
  near(get(p,11,'before')(10,10),[0,0,64]);
  near(get(p,12,'first')(10,10),[255,0,0]);
  near(get(p,36,'mid')(45,35),[255,0,0]);
  near(get(p,60,'after')(90,45),[0,0,64]);
  get(p,36,'again');
  assert.deepEqual(png.read(file('again.png')).rgb,png.read(file('mid.png')).rgb);
  console.log('ok exact cut, keyframe, literal text and out-of-order frame repeat');
  const mask=Buffer.alloc(64*64*3);
  for(let y=0;y<64;y++) mask.fill(255,64*y*3,(64*y+32)*3);
  png.write(file('mask.png'),64,64,mask);
  const a=make(bg+'film_card("00ff00",0,4,0,0,64,64) film_mask("mask.png") film_opacity(0.5) film_fade(1,1)');
  const still=get(a,48,'masked');
  near(still(12,10),[0,128,32]); near(still(48,10),[0,0,64]);
  near(get(a,12,'fading')(12,10),[0,64,48]);
  console.log('ok mask, opacity and fade');
  fs.writeFileSync(file('identity.cube'),'LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n');
  ff('-f','lavfi','-i','color=red:s=160x96:r=24:d=1','-f','lavfi','-i','color=lime:s=160x96:r=24:d=1',
    '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0[v]','-map','[v]','-c:v','ffv1','source.mkv');
  const ramp=make(bg+'film_clip("source.mkv",1,2,0,0,0,160,96) film_speed(0.5,1.5) film_grade("identity.cube")');
  assert.equal(inspect(ramp,48).layers[1].source,0.75);
  near(get(ramp,48,'red')(80,40),[255,0,0],6);
  near(get(ramp,60,'green')(80,40),[0,255,0],6);
  assert.throws(()=>make(bg+'film_clip("source.mkv",0,3,0,0,0,160,96)'),/ends at/);
  console.log('ok continuous speed ramp, LUT, source length validation');
  for(const [codec,ext] of [['hevc','mp4'],['ffv1','mkv'],['exr','exr']]) {
    const out=file(codec+'.'+ext);
    render(ramp,{out,codec,frame:codec==='exr'?35:undefined});
    const v=probe(out).streams[0];
    assert.equal(v.codec_name,codec);
    // An MKV file does not say how many pictures it has, so they are counted.
    if(codec==='ffv1') assert.equal(+require('node:child_process').execFileSync('ffprobe',['-v','error','-count_packets','-select_streams','v:0','-show_entries','stream=nb_read_packets','-of','csv=p=0',out]).toString().trim().replace(',',''),96);
    else if(codec!=='exr') assert.equal(+v.nb_frames,96);
  }
  console.log('ok HEVC, FFV1 and EXR');
  ff('-f','lavfi','-i','anoisesrc=color=pink:seed=9:d=4:r=48000:amplitude=0.16','signal.wav');
  const mixed=make(bg+`film_audio("bed","signal.wav",0,4,0,0.8)
    film_audio("voice","signal.wav",1,1.5,0,1.5)
    film_audio("effect","signal.wav",3,0.2,0,0.4)
    film_master(-18,-1.5)`);
  const out=file('audio.mp4');
  const {master}=render(mixed,{codec:'h264',out});
  assert.ok(Math.abs(+master.output_i+18)<1,JSON.stringify(master));
  assert.ok(+master.output_tp<=-1.4);
  const data=probe(out);
  assert.equal(+data.streams[0].nb_frames,96);
  assert.equal(+data.streams[1].sample_rate,48000);
  assert.ok(Math.abs(+data.streams[1].duration-4)<0.03);
  console.log('ok H.264 and 48 kHz multi-track mix, measured',master.output_i,'LUFS before encoding');
  const physics=read(path.join(__dirname,'../examples/kinetic.eid'));
  assert.equal(physics.layers.filter(a=>a.motion).length,8);
  const ball=inspect(physics,33).layers[3];
  assert.ok(ball.y>100);
  near(get(physics,33,'live')(ball.x+15,ball.y+15),[251,161,107]);
  const clip=file('live.mp4');
  render(physics,{out:clip,codec:'h264'});
  ff('-i',clip,'-vf','select=eq(n\\,33)','-frames:v','1','actual.png');
  const actual=png.read(file('actual.png')), q=((ball.y+15)*640+ball.x+15)*3;
  near([...actual.rgb.subarray(q,q+3)],[251,161,107],12);
  console.log('ok eight tracked physics bodies, single frame agrees with encoded frame');
  const {sequence}=require('../film/tools/sequence');
  const batch=file('frames');
  try {
    assert.equal(sequence(p,{out:batch,start:35,end:38}).rendered,3);
    const second=sequence(p,{out:batch,start:34,end:39,resume:true});
    assert.equal(second.rendered,2);
    assert.equal(second.reused,3);
    const saved=path.join(batch,'frame-00000036.png');
    assert.deepEqual(png.read(saved).rgb,png.read(file('mid.png')).rgb);
    assert.throws(()=>sequence(ramp,{out:batch,resume:true}),/changed/);
    fs.appendFileSync(saved,'modified');
    assert.throws(()=>sequence(p,{out:batch,start:36,end:37,resume:true}),/modified/);
  } finally {
    if(fs.existsSync(batch)) {
      for(const entry of fs.readdirSync(batch)) fs.unlinkSync(path.join(batch,entry));
      fs.rmdirSync(batch);
    }
  }
  console.log('ok exact sequence, resume, changed timeline and modified file detection');
  console.log('All timeline checks passed');
} finally {
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})) if(entry.isFile()) fs.unlinkSync(file(entry.name));
  fs.rmdirSync(dir);
}
