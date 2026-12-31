'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {compile,bake}=require('../film/tools/studio/build'),{audit}=require('../film/tools/studio/projection');
const stock=require('../film/tools/studio/stock'),surfaces=require('../film/tools/studio/surfaces');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-mat-'));
async function main(){
  const n=512,re=new Float64Array(n*n),im=new Float64Array(n*n);
  re[19*n+2]=.34;re[99*n+342]=.51;
  const src=re.slice();
  stock.transform(re,im);assert(Math.abs(re[0]-.85)<1e-10);
  stock.transform(re,im,true);assert(src.every((x,j)=>Math.abs(x-re[j])<1e-10&&Math.abs(im[j])<1e-10));
  for(const name of ['wood','timber','paper','wool','leather','basalt']){
    const m=stock.load(name,dir);
    assert.equal(m.source.license,'CC0-1.0');
    assert(m.colour.power.some(t=>t>0));
  }
  const image={w:1024,h:1024,rgb:Buffer.alloc(1024*1024*3)};
  for(let i=0;i<1024*1024;i++)image.rgb.fill(104+Math.round(20*Math.sin(i/1024*1.6)+8*Math.cos(i*.75)),3*i,3*i+3);
  const a=stock.train(image,null,'wood',.39);
  assert(a.validation.colour.rmsDifference<a.validation.colour.constantSurfaceError);
  for(let y=512;y<1024;y++)image.rgb.fill(90,(y*1024+512)*3,(y*1024+1024)*3);
  const b=stock.train(image,null,'wood',.39);
  assert.deepEqual(a.profile,b.profile,'validation data must not enter the fit');
  assert.notDeepEqual(a.validation,b.validation);
  const bytes=stock.synthesize(a.profile);
  assert.equal(bytes.length,stock.words*4);
  assert(bytes.every((v,i)=>i%4!==3||v===128));
  assert.throws(()=>stock.load('../bad.eidmat',dir));
  assert.throws(()=>stock.validate({...a.profile,span:NaN}));
  const face=surfaces.facet([0,0,0,1,0,0,0,.4,0],true);
  assert(face.index.array.every(i=>i<face.attributes.position.count));
  assert(face.attributes.normal.array.every(Number.isFinite));
  const coords=face.attributes.position.array;
  assert(coords.some((v,i)=>i%3===2&&Math.abs(v)>.001));
  fs.writeFileSync(path.join(dir,'sample.eidmat'),JSON.stringify(a.profile));
  const file=path.join(dir,'show.eid'),packet=file+'3';
  const base='film 1s at 2 size 160x90 { sky(#456) horizon("dusk",-23,3.8) camera(0,0,1,2) lamp(0,2,1) paint(#f6c587) ';
  const draw=async surface=>{
    fs.writeFileSync(file,base+surface+' box(0,0,0,4,.2,2) }');
    await bake(compile(file),packet,audit([],false));
  };
  await draw('surface("sample.eidmat")');
  const bytesA=fs.readFileSync(packet);
  await draw('surface("sample.eidmat")');
  assert(bytesA.equals(fs.readFileSync(packet)));
  const pool=compile('examples/tide.eid');
  assert(pool.horizon&&pool.objects.some(o=>o.owner.water));
  assert(pool.objects.some(o=>o.owner.buoy&&o.paint.finish===10));
  assert(pool.objects.some(o=>o.paint.stock?.kind==='basalt'));
  if(process.argv.includes('--gpu')){
    const bin=path.resolve('film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
    const render=()=>{
      execFileSync(bin,['packet','--in',packet,'--out',dir,'--end','1','--spp','12'],{windowsHide:true,stdio:'pipe'});
      return fs.readFileSync(path.join(dir,'000000.png'));
    };
    const custom=render();assert(custom.equals(render()));
    await draw('');assert(!custom.equals(render()));
    fs.writeFileSync(packet,bytesA.subarray(0,bytesA.length-4));
    assert.throws(render,/truncated material data/);
  }
  console.log('Material fit, held-out isolation, 2D transform, mip data, buoyant geometry, packet and sky passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));

// Measured metals and splitting glass reach the packet with the right numbers.
{
  const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict');
  const {compile}=require('../film/tools/studio/build');
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'eid-metal-')),'a.eid');
  const film=body=>{fs.writeFileSync(file,`game "M" { size 16 x 16 }\non start {\n  studio_begin(16, 16, 1, 1)\n  ${body}\n  studio_ball(0, 0, 0, 1)\n  studio_camera(0, 0, 0, 4, 0, 0, 0, 30, 4, 0)\n}`);return compile(file).objects[0].paint;};
  const gold=film('studio_linear(1, 1, 1, 0.3, 0, 0, 0)\n  studio_surface("gold")');
  assert.equal(gold.finish,16);assert.equal(gold[3],.3);assert.equal(gold[4],1);assert(gold[0]>gold[1]&&gold[1]>gold[2]);
  const glass=film('studio_glass(1.5168, 1)\n  studio_dispersion(64.17)');
  assert.equal(glass.finish,13);assert.equal(glass[5],64.17);
  assert.throws(()=>film('studio_dispersion(64.17)'),/after studio_glass/);
  fs.rmSync(path.dirname(file),{recursive:true});
  console.log('ok measured metals and dispersion');
}
