'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const E = require('../src/node');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-app-'));
const exe = path.join(dir,process.platform==='win32'?'test.exe':'test');
const file = path.join(dir,'sample.eid');
function run(bin,args,input='') {
  const r=spawnSync(bin,args,{input,encoding:'utf8',windowsHide:true,timeout:600000});
  if (r.error) throw r.error;
  return r;
}
function build(src,flag='--O2') {
  fs.writeFileSync(file,src);
  return run(process.execPath,[path.join(__dirname,'../tools/eid.js'),'native',file,exe,'--app',flag]);
}
function compare(src,steps,args,stdin) {
  const r=run(exe,['--steps',String(steps),'--stdin','--',...args],stdin);
  assert.equal(r.status,0,r.stderr);
  const ref=E.run(src,{args,stdin});
  try { ref.step(steps); } finally { ref.game.team?.stop(); }
  assert.equal(r.stdout.replaceAll('\r\n','\n'),ref.log.map(s=>s+'\n').join(''));
  assert.equal(r.stderr,'');
}
try {
  const src=fs.readFileSync(path.join(__dirname,'../examples/orders.eid'),'utf8');
  const app=build(src);
  assert.equal(app.status,0,app.stderr);
  assert.equal(JSON.parse(app.stdout).entry,'--app');
  compare(src,0,[],'');
  compare(src,3,['Café 📦'],'  Coffee, 2.5\r\nCrème,4\rδοκιμή,1e1\n\nBad,-1\nNo qty\na,Infinity\na,0x10\n');
  compare(src,2,['--steps'],'a,1\nb,+.25\n,1\nx,2,3\n');
  if (process.platform==='win32') compare(src,1,['Cafe\u0301'],'te\u0301,2');
  for(const args of [['--steps'],['--steps','-1'],['--steps','4x'],['--read','f=x']])
    assert.notEqual(run(exe,args).status,0);
  assert.match(run(exe,['--stdin'],'a'.repeat(270000)).stderr,/storage|large/);
  const other=`enum Stage { Ready, Running }
    struct Order { value:num, state:Stage = Stage.Ready }
    let item:Order=Order { value:2.5 }
    array a:num[35]
    on start {
      log "Ready ✓"
      if arg_count() > 0 { log substring(argument(0),1,-1) }
      if arg_count() > 1 { log argument(2) }
      if arg_count() == 0 { log parse_number("bad") }
      item.state = Stage.Running
      together for i in 0..35 { a[i] = i * 0.125 }
    }
    always {
      if item.state == Stage.Running { item.value += a[17] }
      log "value {item.value:3}"
    }`;
  const r=build(other,'--O0');
  assert.equal(r.status,0,r.stderr);
  compare(other,4,['[ready]'],'');
  assert.match(run(exe,[]).stderr,/finite decimal/);
  assert.match(run(exe,['--','a','b']).stderr,/Index 2/);
  // Positions, trimming and splitting count characters, never bytes of UTF-8.
  const world=`on start {
      let s=argument(0)
      log "{char_count(s)} [{trim(s)}]"
      for i in 0..char_count(s) { log substring(s,i,i+1) }
      log substring(s,-3,-1)
      let dot="·"
      let every=""
      log "{part_count(s,dot)} {part_at(s,dot,1)} {part_count(s,every)} {part_at(s,every,4)}"
      log "Ακρόπολη — 📦"
    }`;
  const w=build(world,'--O0');
  assert.equal(w.status,0,w.stderr);
  compare(world,0,['\u3000é·Ωδ—📦·x\u00a0'],'');
  // Texts stay as they are while thousands of others are made, those of the
  // host too: an argument, all of stdin and a part of it.
  const crowd=`let kept="none"
    array list:text[300]
    fn label(n:int)->text { return "item {n}" }
    fn both(a:text,b:text)->text {
      for i in 0..9000 { kept="noise {i}" }
      return a+"/"+b
    }
    on start {
      let own=if arg_count()>0 then argument(0) else label(1)
      let all=read_stdin()
      let first=line_at(all,0)
      for i in 0..300 { list[i]=label(i) }
      for i in 0..9000 { kept=substring("outside {i}",0,9) }
      log both(own,first)
      log "{line_count(read_stdin())} {line_at(all,1)} {list[0]} {list[299]} {char_count(all)}"
      let long="0123456789"
      for i in 0..12 { long=long+long }
      log "{char_count(long)} {substring(long,40950,40960)}"
    }
    always { log both(label(2),line_at(read_stdin(),1)) }`;
  for (const flag of ['--O0','--O2']) {
    const k=build(crowd,flag);
    assert.equal(k.status,0,k.stderr);
    compare(crowd,2,['Café'],'première\nzweite\n');
  }
  // A store that is really full ends the program and names the line.
  const full=build(`array a:text[9000]
on start {
  for i in 0..9000 {
    a[i]="a long enough text to fill the store {i}"
  }
}`,'--O0');
  assert.equal(full.status,0,full.stderr);
  const stop=run(exe,[]);
  assert.notEqual(stop.status,0);
  assert.match(stop.stderr,/:4: There is no room for a text of \d+ bytes/);
  const binary=fs.readFileSync(exe);
  for (const [source,why] of [
    ['on start { log json_object() }',/json_object/],
    ['on start { save "x" }',/storage|save/],
    ['on start { log read_text("disk") }',/read_text/]
  ]) {
    const bad=build(source);
    assert.notEqual(bad.status,0);
    assert.match(bad.stderr,why);
    assert.deepEqual(fs.readFileSync(exe),binary);
  }
} finally {
  for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
  fs.rmdirSync(dir);
}
console.log('Native headless text, arguments, input, diagnostics, state, structs, enums and steps passed.');
