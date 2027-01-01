'use strict';
// Smart rays against the ordinary way, on one picture with plain sky, a matte
// wall, glass out of focus and a ball that moves while the shutter is open.
// node test/smart.js --gpu needs the renderer and a graphics card.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const W=704,H=416,at=process.argv.indexOf('--renderer');
const bin=at>0?path.resolve(process.argv[at+1]):path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film');
const source=`film "Smart" 0.125s at 24 size ${W}x${H} {
  sky(#b9d4ff, exposure:1.1, bloom:0, spp:64, bounces:8)
  day(40, 30, 0, 0.34)
  paint(#b0a89c, 0.9)
  box(0, -0.05, 0, 3, 0.1, 3)
  paint(#e8f6ff, 0.02, clearcoat:0)
  glass(1.5, 0.5)
  ball(-0.22, 0.1, 0, 0.1)
  ball(0.02, 0.06, -0.35, 0.06)
  paint(#c8321e, 0.35)
  ball(0, 0, 0, 0.1)
  key(0, 0.24, 0.1, 0.05)
  key(0.125, 0.36, 0.1, 0.05)
  lens(0, 0, 0.22, 1.1, 0, 0.11, 0, 50, 1.1, 2, 24)
}`;
const clouds=`on start {
  studio_begin(736, 704, 24, 3)
  studio_sky("ffffff", 20, 0, 32, 2)
  studio_day(40, 30, 0, 0.34)
  studio_clouds(0.24, 900, 14, 80, 11)
  studio_paint("b0a89c", 0.9, 0, 0, 0)
  studio_box(0, -0.05, 0, 3, 0.1, 3, 0)
  studio_camera(0, 0, 0.9, 1.1, 0, 0, 0, 30, 1.4, 0)
}`;
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-smart-'));
  try{
    const {compile,bake}=require('../film/tools/studio/build');
    const build=async(name,text)=>{
      const file=path.join(dir,name+'.eid');fs.writeFileSync(file,text);
      await bake(compile(file),file+'3',require('../film/tools/studio/projection').audit([],false));
      return file+'3';
    };
    const packet=await build('smart',source),solid=await build('solid',source.replace('  glass(1.5, 0.5)\n','')),cloudy=await build('cloudy',clouds);
    if(!process.argv.includes('--gpu'))return console.log('Smart rays: the test film builds. Add --gpu to test the renderer.');
    const draw=(name,spp,samples,...more)=>{
      const scene=name.startsWith('solid')?solid:name.startsWith('cloud')?cloudy:packet;
      const out=path.join(dir,name);
      const r=spawnSync(bin,['packet','--in',scene,'--out',out,'--spp',String(spp),'--samples',String(samples),'--shutter',samples>1?'180':'0','--picks','1','--linear','--starburst','0',...more],{encoding:'utf8',windowsHide:true});
      assert.equal(r.status,0,(r.stderr||r.error?.message||'The renderer stopped with code '+r.status).slice(0,400));
      const b=fs.readFileSync(path.join(out,'000001.rgba32f'));
      return {light:new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),rays:Number(/smart rays, ([\d.]+) a pixel/.exec(r.stdout)?.[1]??spp),png:fs.readFileSync(path.join(out,'000001.png'))};
    };
    // Printed brightness, where grain is seen.
    const print=v=>Math.sqrt(Math.max(0,v*1.1)/(1+Math.max(0,v*1.1)));
    const judge=(a,truth)=>{
      let square=0,sum=0,want=0,worst=0;const tile=32;
      for(let i=0;i<W*H;i++)for(let k=0;k<3;k++){square+=(print(a.light[4*i+k])-print(truth.light[4*i+k]))**2;sum+=a.light[4*i+k];want+=truth.light[4*i+k];}
      // The moving edge is where an unfair share of the shutter would show.
      for(let y=0;y<H;y+=tile)for(let x=0;x<W;x+=tile){
        let d=0;
        for(let v=y;v<y+tile;v++)for(let u=x;u<x+tile;u++)d+=print(a.light[4*(v*W+u)+1])-print(truth.light[4*(v*W+u)+1]);
        worst=Math.max(worst,Math.abs(d)/tile**2);
      }
      return {grain:Math.sqrt(square/(3*W*H)),light:sum/want,worst};
    };
    const said=[];
    for(const [samples,spp] of [[1,64],[4,256]]){
      const truth=draw('truth'+samples,2048,samples),plain=draw('plain'+samples,spp,samples),smart=draw('smart'+samples,spp,samples,'--smart');
      const a=judge(plain,truth),b=judge(smart,truth);
      said.push(`${samples} moment${samples>1?'s':''}: ${smart.rays} rays a pixel in place of ${spp}, grain ${b.grain.toFixed(4)} against ${a.grain.toFixed(4)}, light ${b.light.toFixed(4)} of the true light, worst tile off by ${b.worst.toFixed(4)}`);
      console.log('  '+said.at(-1));
      assert(smart.rays<.8*spp,'Smart rays should save at least a fifth of the rays');
      assert(b.grain<=1.1*a.grain,'Smart rays left more grain than the ordinary way');
      assert(Math.abs(b.light-1)<.01,'Smart rays changed the amount of light');
      assert(b.worst<Math.max(.006,1.6*a.worst),'One part of the picture came out too bright or too dark');
    }
    // Twice the same. Without glass, because the light that glass gathers is added
    // up in a different order every time, with smart rays or without.
    assert(draw('solid1',64,1,'--smart').png.equals(draw('solid2',64,1,'--smart').png),'The same film came out different the second time');
    // A quick picture gains nothing, so it has to come out the ordinary way.
    assert(draw('solidquick',32,4,'--smart').png.equals(draw('solidusual',32,4).png),'A quick picture should not use smart rays');
    // Full HD with 8 rays a moment is enough without glass. With glass it would
    // send too little sunlight through it, and clouds never gain.
    const big=(file,w,h)=>{const b=fs.readFileSync(file);b.writeUInt32LE(w,4);b.writeUInt32LE(h,8);fs.writeFileSync(file,b);};
    big(packet,1920,1088);big(solid,1920,1088);
    assert(draw('solidbig',32,4,'--smart').rays<32,'A big picture without glass should use smart rays');
    assert.equal(draw('glassbig',32,4,'--smart').rays,32,'Glass with few rays a moment should not use smart rays');
    assert.equal(draw('cloudbig',32,1,'--smart').rays,32,'A film with clouds should not use smart rays');
    process.env.EIDOLON_PEOPLE='1';
    assert.equal(draw('solidpeople',32,4,'--smart').rays,32,'A film with people should not use smart rays');
    console.log('Smart rays: 14 checks passed.');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
