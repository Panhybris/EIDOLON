'use strict';
// Run the emitted desktop launcher, portable CJS module and web runtime
// without asking any of them to create a window or attach a GPU.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const assert=require('node:assert/strict'),E=require('../src/node');
const pack=require('../tools/package-node'),gameTools=require('../tools/build-game');
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-targets-'));
const at=name=>path.join(dir,name);
const norm=x=>JSON.parse(JSON.stringify(x));
function load(script){
  const module={exports:{}};
  const context={module,require,__dirname:dir,__filename:at('entry.cjs'),TextEncoder,TextDecoder,Buffer,performance,structuredClone,console};
  vm.runInNewContext(script,context);
  return module.exports;
}
function observe(start){
  try{
    const g=start();
    try{
      g.step(2);
      return norm({log:g.log,state:[g.g('balance'),g.g('tick'),g.g('seed')],warnings:g.c.warnings});
    }finally{g.game.team?.stop();}
  }catch(e){return {error:e.message,line:e.line};}
}
const fixtures=[
  'let balance:int=0\nfn mul(x:int)->int {return x*x}\non start { balance=2147483647*2147483647 log mul(2147483647) log "α"!="β" log grapheme_count("👩🏽‍💻") }',
  'array x:int[1]\nlet balance:int=73\nalways { balance+=1 let spark=random_particles() }\non start { log x[-1] log random() }',
  'on start {\n assert false\n}',
  // So do objects, and here already at the start
  'object Dot { }\nlet balance:int=0\non start { for i in 0..5000 { spawn Dot at (i,0) } }\nalways { balance=count(Dot) }',
  // A list that outgrows its room in the middle of play
  'list a:int\nlet balance:int=0\nlet last:int=0\nalways { if count(a)==0 { for i in 0..9000 { add(a,i*3) } } balance=count(a) last=a[8999] if tick==1 { log "{last}" } }'
];
try {
  for(const [i,src] of fixtures.entries()){
    const source=at('main.eid');fs.writeFileSync(source,src);
    const c=E.compile(src);
    const expected=observe(()=>E.run(src));
    if(i===0)assert.deepEqual(expected.log,['1','1','1']);
    if(i===1){assert.equal(expected.state[0],75);assert.equal(expected.warnings[0].code,'W1001');}
    if(i===2)assert.deepEqual(expected,{error:'Assertion failed',line:2});
    if(i===3)assert.equal(expected.state[0],5000);
    if(i===4){assert.equal(expected.state[0],9000);assert.deepEqual(expected.log,['26997']);}
    const node=load(pack(E,c));
    assert.deepEqual(observe(()=>node.start()),expected,'portable Node');
    fs.writeFileSync(at('game.wasm'),c.wasm);
    const desktop=load(gameTools.buildLauncher(E,c,'Example'));
    assert.deepEqual(observe(()=>desktop.start()),expected,'desktop simulation');
    const web=at('web');
    gameTools.buildGame(source,web,E,['--web']);
    const context={TextEncoder,TextDecoder,performance,structuredClone,console};
    vm.runInNewContext(fs.readFileSync(path.join(web,'eid-runtime.js'),'utf8'),context);
    const meta=JSON.parse(fs.readFileSync(path.join(web,'game.meta.json')));
    meta.wasm=fs.readFileSync(path.join(web,'game.wasm'));meta.sourceFiles={};
    const larger=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(web,'game.larger.gz')))).map(c=>({...c,wasm:Buffer.from(c.wasm,'base64')}));
    assert.deepEqual(observe(()=>context.EID.headless(context.EID.sizes(meta,larger))),expected,'web simulation');
    assert.match(fs.readFileSync(path.join(web,'index.html'),'utf8'),/E\.headless\(E\.sizes\(meta, larger\)/,'the page does not use the larger sizes');
  }
  console.log('Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded.');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
