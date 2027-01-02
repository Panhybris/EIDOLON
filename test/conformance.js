'use strict';
// Run the emitted desktop launcher, portable CJS module and web runtime
// without asking any of them to create a window or attach a GPU.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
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
      g.step(3);
      return norm({log:g.log,state:[g.g('balance'),g.g('tick'),g.g('seed')],warnings:g.c.warnings});
    }finally{g.game.team?.stop();}
  }catch(e){return {error:e.message,line:e.line};}
}
const fixtures=[
  'let balance:int=0\nfn mul(x:int)->int {return x*x}\non start { balance=2147483647*2147483647 log mul(2147483647) log "α"!="β" log grapheme_count("👩🏽‍💻") }',
  'array x:int[1]\nlet balance:int=73\nalways { balance+=1 let spark=random_particles() }\non start { log x[-1] log random() }',
  'on start {\n assert false\n}',
  // lists that grow, saved and loaded, and a place that is not there
  'list names: text\nlist marks: num\nlet balance:int=0\non start { for i in 0..400 { push(names, "n{i}")  push(marks, i/4) } }\nalways { balance=count(names)  if tick==1 { log names[400]  push(names, "late {tick}")  save "a" }  if tick==2 { log "{names[399]}\\n{names[400]} {marks[399]} {count(names)}"  clear(names)  pop(marks)  push(names, "x")  load "a" } }'
];
try {
  for(const [i,src] of fixtures.entries()){
    const source=at('main.eid');fs.writeFileSync(source,src);
    const c=E.compile(src);
    const expected=observe(()=>E.run(src));
    if(i===0)assert.deepEqual(expected.log,['1','1','1']);
    if(i===1){assert.equal(expected.state[0],76);assert.equal(expected.warnings[0].code,'W1001');}
    if(i===2)assert.deepEqual(expected,{error:'Assertion failed',line:2});
    if(i===3)assert.deepEqual(expected.log,['Line 5: position 400 is outside the list, which has places 0 to 399. Nothing was changed there','','n399\nlate 1 99.75 401','n399\nlate 1 99.75 401']);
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
    assert.deepEqual(observe(()=>context.EID.headless(()=>meta)),expected,'web simulation');
  }
  console.log('Outputs, warnings, state and failures agree across development, portable Node, web and desktop simulation. GPU presentation excluded.');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
