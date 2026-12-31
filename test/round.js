'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {compile,bake}=require('../film/tools/studio/build');
const {audit}=require('../film/tools/studio/projection');
const {contactPicks}=require('../film/tools/studio/review');
const foley=require('../film/tools/studio/foley');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-round-'));
const file=s=>path.join(tmp,s),src=file('scene.eid');
const actors=[
  'studio_fighter("a",-0.729,0,1,"f7f0e2","df4010")',
  'studio_fighter("b",0.729,0,-1,"205480","10fedc")'
].join('\n');
const jab='studio_strike("a","b","jab",6)';
function build(lines=[],options={}) {
  fs.writeFileSync(src,['game "Practice" { size 96 x 54 }','on start {',
    'studio_begin(96,54,30,15)','studio_lens(0,0,1,5,0,1,0,50,5,4,24)',
    ...lines,'}'].join('\n'));
  return compile(src,new Map(),options);
}
function cli(args,ok=true) {
  const r=spawnSync(process.execPath,[path.resolve(__dirname,'../tools/eid.js'),'studio',...args],{encoding:'utf8',windowsHide:true});
  assert.equal(r.status===0,ok,args.join(' ')+'\n'+r.stderr);
  return r.stdout;
}
async function run(){
  assert.throws(()=>build([actors,jab,jab]),/Overlapping/);
  assert.throws(()=>build([actors,jab.replace('jab','miss')]),/Expected jab/);
  assert.throws(()=>build([actors,jab.replace('"b"','"c"')]),/opposing/);
  assert.throws(()=>build([actors.replace('0,1,','0,0,')]),/Facing/);
  assert.throws(()=>build([actors,'studio_rig("bad",1,2)']),/shoulder/);
  assert.throws(()=>build([actors],{fps:50}),/integer multiple/);
  assert.throws(()=>contactPicks({},0,20),/No contacts/);
  const scene=[actors,jab,'studio_rig("shoulder",1,710)','studio_guard("a.head",0,15,0,75)'];
  const a=build(scene), b=build(scene,{fps:60});
  assert.deepEqual(contactPicks(a,0,15),[4,6,8]);
  assert.deepEqual(contactPicks(b,10,14),[12]);
  assert.equal(b.contacts[0].frame,12);
  assert(Math.abs(b.contacts[0].gapMetres)<.002);
  assert.equal(a.frames/a.fps,b.frames/b.fps);
  const ra=audit([],true),rb=audit([],true);
  await bake(a,file('a.eid3'),ra);await bake(b,file('b.eid3'),rb);
  for(const [i,row] of ra.frames.entries()){
    const points=Object.fromEntries(row.points.map(p=>[p.name,p.world]));
    const other=Object.fromEntries(rb.frames[i*2].points.map(p=>[p.name,p.world]));
    assert.deepEqual(row.camera,rb.frames[i*2].camera);
    for(const [name,v] of Object.entries(points))if(!name.endsWith('.strap'))assert.deepEqual(v,other[name]);
    const dist=(x,y)=>Math.hypot(...points[x].map((n,j)=>n-points[y][j]));
    assert(Math.abs(dist('a.shoulder-1','a.elbow-1')-.307)<1e-8);
    assert(Math.abs(dist('b.hip1','b.knee1')-.445)<1e-8);
    assert(Math.abs(points['b.ankle1'][1]-.0965)<1e-8);
  }
  assert.equal(ra.warnings.length,0);
  assert.notEqual(ra.frames[0].camera[0],ra.frames.at(-1).camera[0]);
  const fx={...a,contacts:[{...a.contacts[0],position:[4,0,0]}]};
  foley(file('fx.wav'),fx);foley(file('cut.wav'),fx,3,14);
  const sound=fs.readFileSync(file('fx.wav'));
  assert.equal(sound.readUInt16LE(22),2);
  assert.equal(sound.readUInt32LE(24),48000);
  assert.equal(sound.length,44+48000*2);
  assert.deepEqual(fs.readFileSync(file('cut.wav')).subarray(44),sound.subarray(44+3*6400,44+14*6400));
  let peak=0;for(let i=44;i<sound.length;i+=2)peak=Math.max(peak,Math.abs(sound.readInt16LE(i)));
  assert(peak>8000 && peak<=31200);
  cli(['inspect',src,'--contacts','--picks','0'],false);
  cli(['render',src,'--out',file('x.mp4'),'--contrast','2'],false);
  cli(['check',src,'--wear','2'],false);
  cli(['proof',src,'--out',file('proof.json'),'--strict','--fps','60','--size','192x108']);
  assert.equal(JSON.parse(fs.readFileSync(file('proof.json'))).trackFrames.length,30);
  const missed=build([actors.replace('0.729,0,-1','3,0,-1'),jab]);
  assert(missed.contacts[0].gapMetres>.02);
  cli(['check',src,'--strict'],false);
  if(process.argv.includes('--gpu')){
    build(scene);
    const opts=['--shutter','135','--samples','2','--wear','.6','--contrast','1.24','--haze','.002','--warmth','-.2'];
    const estimate=JSON.parse(cli(['probe',src,'--contacts',...opts]));
    cli(['frame',src,'--out',file('stock.png')]);
    cli(['frame',src,'--out',file('neutral.png'),'--warmth','0']);
    assert.deepEqual(fs.readFileSync(file('stock.png')),fs.readFileSync(file('neutral.png')));
    assert(estimate.estimatedRendererSeconds>=estimate.rendererSeconds && estimate.estimatedPngBytes>0);
    assert.deepEqual(estimate.picks,[4,6,8]);
    cli(['board',src,'--contacts','--out',file('sheet.png'),...opts]);
    const hist=JSON.parse(cli(['scopes',file('sheet.png')]));
    assert.equal(hist.pixels,(96*3+4)*54);
    assert.equal(hist.histogram.reduce((a,b)=>a+b),hist.pixels);
    cli(['render',src,'--out',file('movie.mp4'),'--foley','--review',file('review.html'),'--start','5','--end','8',...opts]);
    const metadata=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=color_space,color_transfer,color_primaries,color_range','-of','json',file('movie.mp4')],{encoding:'utf8',windowsHide:true});
    assert.equal(metadata.status,0);
    assert.deepEqual(JSON.parse(metadata.stdout).streams[0],{color_space:'bt709',color_range:'tv',color_transfer:'iec61966-2-1',color_primaries:'bt709'});
    const html=fs.readFileSync(file('review.html'),'utf8');
    assert(html.includes('data:video/mp4;base64,'));
    assert(html.includes('Live scopes') && html.includes('getVideoPlaybackQuality'));
    new (require('node:vm').Script)(html.match(/<script>([\s\S]+?)<\/script>/)[1]);
    const data=JSON.parse(html.match(/const data=(.*);/)[1]);
    assert.equal(data.pins.length,3);assert.equal(data.first,5);assert.equal(data.cues[0].frame,6);
  }
  console.log('Round checks passed'+(process.argv.includes('--gpu')?' including timing probe, scopes, sound and review':''));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));

