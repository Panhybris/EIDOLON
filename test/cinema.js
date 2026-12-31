'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {compile,bake}=require('../film/tools/studio/build');
const {sample}=require('../film/tools/studio/packet');
const {audit}=require('../film/tools/studio/projection');
const {picksFor}=require('../film/tools/studio/review');
const {read}=require('../film/tools/edit');
const png=require('../film/tools/png');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-cinema-'));
const file=name=>path.join(temp,name);
const shot=file('shot.eid'),edit=file('cut.eid'),packet=file('test.eid3');
const stub='game "Cinema" { size 96 x 54 }\non start {\n';
const camera='studio_begin(96,54,30,31)\nstudio_lens(0,0,0,10,0,0,0,50,10,2,24)\n';
function scene(src) {fs.writeFileSync(shot,stub+camera+src+'\n}'); return compile(shot);}
function checkEdit(len=1,control='speed',n=4){
  fs.writeFileSync(edit,stub+'film_begin(96,54,30,'+len+')\nfilm_scene("shot.eid",0,'+len+',0,0,0,96,54)\n'+
    'film_param("'+control+'", 3)\nfilm_shutter(180,'+n+')\n}');
  return read(edit);
}
function cli(args,ok=true) {
  const r=spawnSync(process.execPath,[path.resolve(__dirname,'../tools/eid.js'),...args],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status===0,ok,args.join(' ')+'\n'+r.stderr);
  return r.stdout;
}
async function run(){
  const all=JSON.parse(cli(['schema'])).functions;
  assert.deepEqual(all.find(f=>f.name==='studio_guard').parameters.at(-1),{name:'maxPixelsPerFrame',type:'num'});
  assert(all.some(f=>f.name==='film_scene'));
  assert.deepEqual(picksFor(3,5),[3,4]);
  assert.deepEqual(picksFor(0,4,'3,1'),[3,1]);
  assert.throws(()=>picksFor(0,3,'1,1'),/distinct/);
  const keys=[[0,0],[1,1],[1.2,1.1],[2,0]];
  for(let i=0;i<200;i++){
    const [v]=sample(keys,i*.01,'smooth');
    assert(v>=0 && v<=1.1);
  }
  assert.equal(sample(keys,.12,'smooth')[0]<.12,true);
  assert.throws(()=>scene('studio_guard("x",0,10,0,0)'),/studio_track/);
  assert.throws(()=>scene('studio_lens(1,0,0,1,0,0,0,90,0.01,2,24)'),/Focus/);
  const body='studio_ball(0,0,0,0.3)\nstudio_track("ball",0,0,0)\n';
  const review=audit([],true);
  const falling=scene(body+'studio_body(1,0,0)\nstudio_focus("ball",0,31)\nstudio_guard("ball",0,31,0.03,1)');
  await bake(falling,packet,review);
  assert.equal(review.frames.length,31);
  const start=review.frames[0],end=review.frames[30];
  assert.equal(start.points[0].x,48);
  assert.equal(start.points[0].y,27);
  assert(Math.abs(start.camera[6]-2*Math.atan(.24)*180/Math.PI)<.00001);
  assert(Math.abs(start.camera[8]-.0125)<1e-6);
  assert(Math.abs(end.points[0].world[1]+4.905)<.035,'free fall in metres over one second');
  assert(review.warnings.some(w=>w.rule==='outside_margin'));
  assert(review.warnings.some(w=>w.rule==='screen_step'));
  cli(['studio','check',shot,'--strict'],false);
  const collider=scene('studio_box(0,-0.01,0,6,0.02,6,0)\nstudio_body(0,0.3,0)\n'+
    'studio_ball(0,1,0,0.05)\nstudio_body(1,0,0)\nstudio_velocity(0,-400,0)\nstudio_track("fast",0,0,0)');
  const contact=audit([],true);
  await bake(collider,packet,contact);
  assert(contact.frames.every(f=>f.points[0].world[1]>-0.01),'fast sphere escaped through thin floor');
  const animated='studio_curve("smooth")\nstudio_paint("ff9911",0.5,0,0,4)\n'+body+
    'studio_key(0,-1,0,0,0,0,0,1)\nstudio_key(1,1,0,film_num("speed",2),0,100,0,1)\nstudio_focus("ball",0,31)';
  scene(animated);
  const meta=JSON.parse(cli(['studio','inspect',shot,'--picks','30,0','--shutter','180','--samples','4']));
  assert.deepEqual(meta.cameras.map(x=>x.focusMetres),[8,10]);
  assert.equal(meta.raysPerTime,2);
  assert.equal(meta.controls[0].name,'speed');
  cli(['studio','check',shot,'--samples','3','--shutter','90'],false);
  cli(['studio','check',shot,'--size','95x54'],false);
  for(const name of ['a','b']) cli(['studio','proof',shot,'--out',file(name+'.json')]);
  assert.deepEqual(fs.readFileSync(file('a.json')),fs.readFileSync(file('b.json')));
  assert.throws(()=>checkEdit(2),/too short/);
  assert.throws(()=>checkEdit(1,'unknown'),/Unknown control/);
  assert.throws(()=>checkEdit(1,'speed',3),/divide/);
  scene(animated+'\nstudio_guard("ball",0,31,0.49,0)');
  checkEdit();
  const warnings=JSON.parse(cli(['film','check',edit])).warnings;
  assert(warnings.some(w=>w.includes('ball outside_margin')));
  cli(['film','check',edit,'--strict'],false);
  scene(animated);
  const p=checkEdit();
  cli(['film','check',edit,'--strict']);
  assert.equal(p.layers[0].scene.parameters[0].value,3);
  assert.equal(p.layers[0].scene.samples,4);
  const fault=compile(path.resolve(__dirname,'../examples/faultline.eid'));
  const root=fault.objects[1].owner;
  const plates=fault.objects.filter(o=>o.local instanceof Function && o.owner!==root);
  const extent=t=>plates[0].local(null,t).elements.slice(12,15).reduce((s,n)=>s+n*n,0);
  assert(extent(1)<1e-12 && extent(3)>0.1);
  if(process.argv.includes('--gpu')){
    const shutter=['--shutter','180','--samples','4'];
    cli(['studio','plates',shot,'--out',file('plates'),'--picks','0,15,30','--linear',...shutter]);
    const a=fs.readFileSync(file('plates/000015.png'));
    cli(['studio','frame',shot,'--frame','15','--out',file('still.png'),...shutter]);
    assert.deepEqual(fs.readFileSync(file('still.png')),a);
    cli(['studio','frame',shot,'--frame','15','--out',file('sharp.png')]);
    assert(!fs.readFileSync(file('sharp.png')).equals(a));
    cli(['studio','frame',shot,'--frame','15','--out',file('still.exr'),...shutter]);
    const linear=fs.readFileSync(file('plates/000015.rgba32f'));
    const decoded=spawnSync('ffmpeg',['-v','error','-i',file('still.exr'),'-f','rawvideo','-pix_fmt','gbrapf32le','-'],{windowsHide:true});
    assert.equal(decoded.status,0);
    assert.equal(decoded.stdout.length,linear.length);
    for(let i=0;i<96*54;i++) for(const [j,c] of [1,2,0,3].entries())
      assert.equal(decoded.stdout.readFloatLE((j*96*54+i)*4),linear.readFloatLE(i*16+c*4));
    cli(['studio','board',shot,'--out',file('board.png'),'--picks','0,15,30','--size','80x48']);
    assert.equal(png.read(file('board.png')).w,244);
    cli(['film','frame',edit,'--frame','12','--out',file('film.png')]);
    assert(png.read(file('film.png')).rgb.some(x=>x>200));
  }
  console.log('Cinema checks passed'+(process.argv.includes('--gpu')?' including shutter, random access, EXR round trip and timeline seek':''));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(temp,{recursive:true,force:true}));
