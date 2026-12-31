'use strict';
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const E=require('../src/node'),brief=require('../tools/brief');
const {compile,bake}=require('../film/tools/studio/build');
const {audit}=require('../film/tools/studio/projection');
const finish=require('../film/tools/studio/finish');
const {Profile,panel}=require('../film/tools/studio/turn');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'eid-authoring-'));
function cli(args,bin=process.execPath) {
  const r=spawnSync(bin,args,{encoding:'utf8',windowsHide:true});
  assert.equal(r.status,0,r.stderr);return r.stdout;
}
function editor(){
  const uri='untitled:Eidolon',p={uri,version:1,text:'on start {\n  log xyz_1()\n}\n'};
  const valid='fn sum(x: num) -> num needs {} { return x }\non start {\n  log sum(1.0)\n  log table_rows("unmapped")\n}';
  const msgs=[{id:1,method:'initialize',params:{}},
    {method:'textDocument/didOpen',params:{textDocument:p}},
    {method:'textDocument/didChange',params:{textDocument:{uri,version:2},contentChanges:[{text:valid}]}},
    {id:2,method:'textDocument/hover',params:{textDocument:{uri},position:{line:3,character:10}}},
    {id:3,method:'textDocument/definition',params:{textDocument:{uri},position:{line:2,character:8}}},
    {id:4,method:'textDocument/completion',params:{textDocument:{uri},position:{line:2,character:2}}},
    {id:5,method:'shutdown'},{method:'exit'}];
  const wire=msgs.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).map(s=>'Content-Length: '+Buffer.byteLength(s)+'\r\n\r\n'+s).join('');
  const r=spawnSync(process.execPath,['tools/eid.js','lsp'],{input:wire,windowsHide:true});
  assert.equal(r.status,0,r.stderr.toString());
  const output=[];let bytes=r.stdout;
  while(bytes.length){
    const i=bytes.indexOf('\r\n\r\n');assert(i>0);
    const length=Number(bytes.subarray(0,i).toString().split(':')[1]);
    output.push(JSON.parse(bytes.subarray(i+4,i+4+length)));bytes=bytes.subarray(i+4+length);
  }
  const get=id=>output.find(m=>m.id===id).result;
  assert.equal(get(1).capabilities.textDocumentSync,1);
  const reports=output.filter(m=>m.method==='textDocument/publishDiagnostics');
  assert.match(reports[0].params.diagnostics[0].message,/xyz_1/);
  assert.equal(reports[0].params.diagnostics[0].range.start.line,1);
  assert.deepEqual(reports[1].params.diagnostics,[]);
  assert.match(get(2).contents.value,/table_rows/);
  assert.equal(get(3).range.start.line,0);
  assert(get(4).some(o=>o.label==='studio_lathe'));
}
async function main(){
  editor();
  assert.match(brief(E,'studio','a ceramic vase'),/studio_area\(x: num/);
  assert.match(brief(E,'code','CSV sales by quarter'),/table_numeric/);
  assert.match(brief(E,'studio','brass orrery'),/eclipse\.eid/);
  const water=brief(E,'studio','a buoy in a tide pool with waves');
  for (const word of ['tide.eid','studio_facet','studio_wave','studio_sea'])assert(water.includes(word));
  const {facet,sea}=require('../film/tools/studio/surfaces');
  assert.throws(()=>facet([0,0,0,1,1,1,2,2,2]),/non-collinear/);
  const grid=sea([[.1,2,0,0],[.02,3,90,90]],4,6,8);
  const position=grid.attributes.position,normal=grid.attributes.normal;
  assert.equal(position.count,81);assert.equal(grid.index.count,384);
  assert.equal(position.getX(0),-2);assert.equal(position.getZ(80),3);
  assert(Math.abs(position.getY(40)-.02)<1e-6);
  assert(Math.abs(normal.getX(40)/normal.getY(40)+Math.PI*.1)<1e-6);
  assert(Math.abs(normal.getZ(40))<1e-6);
  for(let i=0;i<position.count;i++){
    assert(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-6);
  }
  const pool=compile('examples/tide.eid');
  assert.equal(pool.frames,180);assert.equal(pool.fps,60);
  assert(pool.objects.some(o=>o.owner.buoy));
  const patch=path.join(tmp,'patch.eid');
  fs.writeFileSync(patch,`film "Hinge" 1s {
    camera(0,0,1,3)
    paint(#c5d3ec) surface("paper")
    for s in 0..2 {
      facet(0,0,0,0,1,0,2*s-1,0,0)
      key(0,0,0,0)
      key(1,0,0,0,0,0,25)
    }
  }`);
  const folds=compile(patch).objects;
  assert.equal(folds.length,2);
  assert.deepEqual(folds[0].owner.keys,folds[1].owner.keys);
  assert(folds[0].owner.keys.some(k=>Math.abs(k[6])>3));
  const bad=path.join(tmp,'unfinished.eid');
  fs.writeFileSync(bad,'on start { studio_begin(64,36,30,30) studio_wave(0.1,4,0,0) }');
  assert.throws(()=>compile(bad),/studio_sea/);
  const csv=path.join(tmp,'large.csv'),cjs=path.join(tmp,'total.cjs');
  fs.writeFileSync(csv,'label,ms\r\n'+'"ab,cd",2.5\r\n'.repeat(100000));
  const options=['--read','samples='+csv];
  const raw=cli(['tools/eid.js','run','examples/table.eid',...options]);
  assert.equal(Number(raw),250000);
  cli(['tools/eid.js','build','examples/table.eid',cjs]);
  assert.equal(cli([cjs,...options]),raw);
  cli(['tools/eid.js','test','examples/table.eid']);
  const p=new Profile();
  assert.throws(()=>p.turn(3),/sides/);
  assert.throws(()=>p.point(-1,0),/envelope/);
  assert.throws(()=>panel(0,0,0,0,0,0,1,1,1,0,0),/area light/);
  const optical=path.join(tmp,'panels.eid');
  fs.writeFileSync(optical,`film "Panels" 2s at 60 size 160x90 {
    sky(#152438,1,0.12,24,4)
    grade(1.2,1,0,0,0) atmosphere(0,0)
    camera(0,0,0.4,2) camera(2,0,0.4,2)
    for i in 0..2 {
      area(2*i-1,1,1,0,0,0,0.2,0.4,4,3,2)
    }
    paint(#c68350) ball(0,0,0,0.4)
  }`);
  const a=compile(optical);
  const o={};finish(a,o,'render');
  assert.equal(o.samples,6);assert.equal(o.wear,0);
  const explicit={wear:1,shutter:0,spp:1};finish(a,explicit,'render');
  assert.equal(explicit.wear,1);assert.equal(explicit.shutter,0);assert(!explicit.samples);
  assert.equal(a.lights.length,2);
  assert.equal(compile('examples/eclipse.eid').lights.length,8);
  assert(a.lights.every(l=>l.axes.length===6));
  const file=path.join(tmp,'panels.eid3');
  const result=await bake(a,file,audit([],false));
  assert.equal(result.frames,120);
  const packet=fs.readFileSync(file);
  assert.equal(packet.readUInt32LE(packet.length-4-a.lights.length*24-a.objects.length*12),0x31584645);
  if(process.argv.includes('--gpu')){
    const frames=path.join(tmp,'test');
    const renderer=path.resolve('film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
    const r=cli(['packet','--in',file,'--out',frames,'--spp','4','--start','0','--end','3'],renderer);
    assert.match(r,/2 held/);
    const png=i=>fs.readFileSync(path.join(frames,'00000'+i+'.png'));
    assert(png(0).equals(png(2)));
    fs.truncateSync(file,packet.length-1);
    const bad=spawnSync(renderer,['packet','--in',file,'--out',frames],{windowsHide:true});
    assert.notEqual(bad.status,0);
  }
  console.log('Editor protocol, brief signatures, 100000 CSV rows, portable build, profiles, optics and packets passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
