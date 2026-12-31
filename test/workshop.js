'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const E=require('../src/node'),easy=require('../tools/easy');
const {compile,bake}=require('../film/tools/studio/build');
const {audit}=require('../film/tools/studio/projection');
const surface=require('../film/tools/studio/surfaces');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-workshop-'));
function close(x,y,tol=1e-10){assert(Math.abs(x-y)<=tol,x+' != '+y);}
function math(key,...v){return E.standard['math_'+key].run(null,...v);}
function numbers(){
  const solve=(a,b)=>JSON.parse(math('solve',JSON.stringify(a),JSON.stringify(b)));
  const x=solve([[0,1],[1,1],[2,1],[3,1]],[2,5,8,11]);
  close(x[0],3);close(x[1],2);
  const pivot=solve([[0,90],[1,1]],[180,5]);close(pivot[0],3);close(pivot[1],2);
  assert.throws(()=>solve([[1,2],[2,4]],[1,2]),/rank deficient/);
  assert.throws(()=>solve([[1],[1,2]],[1,2]),/rectangular/);
  assert.throws(()=>math('product','[[1,2]]','[[3]]'),/Column count/);
  assert.equal(math('product','[[1,2]]','[[3],[4]]'),'[[11]]');
  close(JSON.parse(math('stats','[1e16,1,-1e16]')).sum,1);
  close(JSON.parse(math('stats','[2,4,4,4,5,5,7,9]')).variance,4);
  assert.throws(()=>math('fft','[1,2,3]'),/power of two/);
  const a=Array.from({length:1024},(_,i)=>Math.sin(i*42*Math.PI/1024));
  const spectrum=math('fft',JSON.stringify(a));
  close(JSON.parse(spectrum)[21][1],-512,1e-9);
  JSON.parse(math('ifft',spectrum)).forEach(([r,j],i)=>{close(r,a[i]);close(j,0);});
  close(math('fresnel',1,1,1.5),.04);close(math('fresnel',.3,1.5,1),1);
  close(math('delay',34.3,343),.1);
  assert.throws(()=>math('vibration',0,1,0),/positive/);
  assert.throws(()=>math('fresnel',1.1,1,1.5),/Cosine/);
}
function waves(){
  const spec={center:[0,0,0],components:[[.05,2,0,0]]};
  const field=surface.disperse(spec,5,9.81);
  const omega=math('wave',2,5,9.81);
  close(field.waves[0].omega,omega);
  close(field.height(.5,0,0),.05);
  close(field.height(.5,0,Math.PI/omega),-.05);
  assert(math('wave',2,.08,9.81)<omega);
  const f=surface.floatPose({water:field,length:.2,beam:.1,response:.04},60);
  const pose=require('../film/tools/studio/packet').pose;
  const start=f(pose(0,0,0),0);
  assert(start.elements[1]>0);close(start.elements[13],0);
  const next=f(pose(0,0,0),1/60);
  assert(next.elements[13]<0&&next.elements[13]>-.05);
}
const short='film "Lens" 1s at 30 size 160x90 { sky() camera(0,0,1,4) lamp(-1,2,3) paint(#f90,metalness:1) ball(0,0,0,1) }';
const long='game "Lens"; on start { studio_begin(160,90,30,30) studio_sky("1b263b",1.14,0.08,32,5) studio_camera(0,0,1,4,0,0,0,35,4,0) studio_lamp(-1,2,3,0.45,12,11,10) studio_paint("ff9900",0.35,1,0.2,0) studio_ball(0,0,0,1) }';
function parse(){
  assert.throws(()=>E.parse('film 1s { paint(#fff, rough:0.1) }'),/Unknown option/);
  assert.throws(()=>E.parse('film 1s { ball(1,2,3) }'),/needs radius/);
  assert.throws(()=>E.parse('film 1s { lamp(1,2,z:5,x:1) }'),/Repeated x/);
  assert.throws(()=>E.parse('film 1s { lamp(1,z:5,3) }'),/unnamed/);
  assert.throws(()=>E.parse('film 1s size 319x240 {}'),/even/);
  assert.throws(()=>E.parse('film 0.1s at 24 {}'),/whole number/);
  assert.throws(()=>E.parse('film 1s { paint(#bade) }'),/opaque/);
  const tree=E.parse('film 500ms at 30 { key(0,0,0,0) }\nfn other() { key(0) }');
  assert.equal(tree[0].b[0].v.args[3].v,15);
  assert.equal(tree[1].b[0].v.f,'key');
  assert(easy.words(E,'lamp').includes('radius=0.45'));
  assert(easy.words(E,'math').includes('math_solve'));
  assert.equal(easy.route(E,'examples/first_cut.eid'),'film');
  assert.equal(easy.route(E,'examples/still_life.eid'),'studio');
  // The self-contained showcase exercises the same query and starter path as the CLI.
  assert(easy.words(E,'starburst').includes('angleDegrees=12'));
  const lens=path.join(dir,'aperture.eid');
  easy.create('eclipse',lens);
  const clip=compile(lens);
  assert.deepEqual([clip.width,clip.height,clip.fps,clip.frames],[3840,2160,60,240]);
  assert.equal(clip.knocks.length,8);
  assert.deepEqual(clip.diffraction,{starburst:1.04,rotation:13});
  const settings={starburst:0};
  require('../film/tools/studio/finish')(clip,settings,'render');
  assert.equal(settings.starburst,0);
  assert.equal(settings.rotation,13);
  assert.equal(settings.samples,6);
  assert.equal(settings.shutter,180);
  for(const [args,msg] of [['-1',/strength/],['3.1',/strength/],['1,365',/rotation/]]){
    fs.writeFileSync(lens,'film 1s { starburst('+args+') }');
    assert.throws(()=>compile(lens),msg);
  }
  const standalone=path.join(dir,'tide.eid');
  easy.create('tide',standalone);
  assert.throws(()=>easy.create('tide',standalone),/EEXIST/);
  assert.equal(compile(standalone).frames,180);
}
async function run(){
  numbers();waves();parse();
  const shots=[],bytes=[];
  for(const [name,source] of [['short',short],['long',long]]){
    const file=path.join(dir,name+'.eid'),out=file+'3';
    fs.writeFileSync(file,source);
    const c=E.compile(source,E.LIBS,{seed:1});
    bytes.push(c.wasm);
    await bake(compile(file),out,audit([],false));
    shots.push(fs.readFileSync(out));
  }
  assert(shots[0].equals(shots[1]));
  assert(Buffer.from(bytes[0]).equals(Buffer.from(bytes[1])));
  console.log('Same-line example',long.length,'to',short.length,'characters, identical',bytes[0].length,'byte Wasm and',shots[0].length,'byte scene.');
  const sample=path.join(dir,'sea.eid');
  fs.writeFileSync(sample,'film 1s at 4 size 144x80 { sky() camera(0,0,1,2) lamp(0,2,1) paint(#123) surface("water") wave(0.1,2) sea(0,0,0,9,10,36) tide() paint(#fff) ball(0,0,0,0.21) buoy(0.4,0.18) knock(0.25,0,1,2) }');
  const sea=compile(sample),packet=sample+'3';
  await bake(sea,packet,audit([],false));
  const wav=sample+'.wav';
  require('../film/tools/studio/foley')(wav,sea);
  assert.equal(fs.statSync(wav).size,44+48000*4);
  assert(fs.readFileSync(wav).subarray(44).some(b=>b!==0));
  const dry=compile('examples/still_life.eid');
  assert(dry.objects.some(o=>o.paint.finish===13));
  assert(dry.objects.some(o=>o.paint.finish===14));
  assert.equal(dry.knocks.length,3);
  assert(Math.abs(dry.knocks[0][0]-.2)<1e-6);
  if(process.argv.includes('--gpu')){
    const bin=path.resolve('film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
    const draw=(dest,picks)=>execFileSync(bin,['packet','--in',packet,'--out',path.join(dir,dest),'--spp','8',...picks],{windowsHide:true});
    draw('all',[]);draw('late',['--start','3','--end','4']);
    const get=(d,n)=>fs.readFileSync(path.join(dir,d,'00000'+n+'.png'));
    assert(!get('all',0).equals(get('all',3)));assert(get('late',3).equals(get('all',3)));

    // A single rear lamp should shine through the sheet while opaque paint
    // remains dark. Measure a central patch, away from antialiased edges.
    async function transmitted(kind){
      fs.writeFileSync(sample,`film 1s at 4 size 96x64 {
        sky("000000",1,0,8,2) camera(0,0,0,1.4,0,0,0,40,1.4,0)
        lamp(0,0,-1,0.07,3.54,3.54,3.54)
        paint(#fff,0.78,0,0,0) surface("${kind}") facet(-1,-1,0,1,-1,0,0,1,0)
      }`);
      await bake(compile(sample),packet,audit([],false));
      draw(kind,['--picks','0']);
      const {rgb,w}=require('../film/tools/png').read(path.join(dir,kind,'000000.png'));
      let sum=0;
      for(let y=24;y<40;y++)for(let x=40;x<56;x++)sum+=rgb[3*(x+y*w)+1];
      return sum/256;
    }
    const black=await transmitted('plain'),sheet=await transmitted('paper');
    assert(black<3&&sheet>black+20&&sheet<200,{black,sheet});

    // A compact hot source should produce six oriented rays, with
    // the same bloom and denoising in the zero-strength control.
    fs.writeFileSync(sample,`film 1s at 4 size 320x180 {
      sky(#010102,1,0.18,8,2) camera(0,0,0,2,0,0,0,44,2,0)
      paint(#ffdeae,0.3,emission:24) ball(0,0,0,0.048)
    }`);
    await bake(compile(sample),packet,audit([],false));
    const flare=(label,intensity,rotation)=>{
      draw(label,['--picks','0','--starburst',String(intensity),'--rotation',String(rotation)]);
      return require('../film/tools/png').read(path.join(dir,label,'000000.png')).rgb;
    };
    const off=flare('noRays',0,0),flat=flare('flat',1,0),rolled=flare('rolled',1,30);
    let horiz=0,vert=0;
    for(let i=12;i<28;i++)for(let j=-1;j<=1;j++){
      const h=3*(160+i+320*(90+j)),v=3*(160+j+320*(90+i));
      horiz+=flat[h]-rolled[h];vert+=rolled[v]-flat[v];
      assert(flat[h]>=off[h] && rolled[v]>=off[v]);
    }
    assert(horiz>35 && vert>35,'aperture rays must turn with the lens');
    // Flat geometry and a locked camera isolate the shader's fine waves.
    // Ask for separate frames to bypass the renderer's static-frame cache.
    for(const moving of [false,true]){
      const label=moving?'ripples':'still';
      fs.writeFileSync(sample,`film 1s at 4 size 224x126 {
        sky() camera(0,0,0.28,1.2,0,0,0,42,1.2,0)
        lamp(0,0.53,-2,0.07,1.1,0.9,0.4)
        paint(#132439) surface("water") wave(0,2) sea(0,0,0,9,10,36)
        ${moving?'tide()':''}
        paint(#cebcae) surface("plaster") ball(-0.45,0.075,0,0.12)
      }`);
      const lake=compile(sample);
      assert(lake.objects.some(o=>o.paint.finish===15));
      await bake(lake,packet,audit([],false));
      draw(label,['--picks','0,3']);
      assert.equal(get(label,0).equals(get(label,3)),!moving,label);
      if(moving){
        draw('repeat',['--picks','3']);
        assert(get(label,3).equals(get('repeat',3)));
      }
    }
  }
  console.log('Film blocks, errors, optics, vibration, ocean motion, FFT and pivoted QR passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
