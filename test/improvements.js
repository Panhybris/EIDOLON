'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../src/node');
const jobs = fs.readFileSync(path.join(__dirname, '../benchmarks/jobs.eid'), 'utf8');
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok', name); }
  catch (e) { console.error('FAIL', name, e); process.exitCode = 1; }
}
const both = src => {
  const slow = E.run(src, { optimize: false }), fast = E.run(src);
  assert.deepEqual(fast.log, slow.log);
  return fast;
};
test('changing names in another function leaves planet checks unchanged', () => {
  const other = jobs.replace(/fn primes[\s\S]*?\n\}/, s => s.replace(/\bi\b/g, 'factor').replace(/\bj\b/g, 'multiple'));
  const a = E.compile(jobs), b = E.compile(other);
  assert.equal(a.stats.bounds.planets.checked, 0);
  assert.deepEqual(a.stats.bounds.planets, b.stats.bounds.planets);
  assert.ok(E.compile(jobs, E.LIBS, {optimize:false}).stats.bounds.planets.checked > 0);
});
test('shadowing and reads preserve a proof, writing through a nested block invalidates it', () => {
  const a = E.run(`array v: num[4]
fn f() { let q = 2 if true { let q = 0 q += 7 } let y = 0 y += q v[q] = y }
on start { f() log v[2] }`);
  assert.equal(a.c.stats.bounds.f.checked, 0);
  assert.deepEqual(a.log,['2']);
  const b = both(`array v: num[4]
fn f() { let q = 2 if true { q += 5 } v[q] = 9 }
on start { f() log v[2] }`);
  assert.equal(b.c.stats.bounds.f.checked, 1);
  assert.match(b.log[0], /position 7/);
  assert.equal(b.log[1], '0');
});
test('bounded integers at entry and mutation afterwards', () => {
  const code = 'array v: num[4]\nfn f(i: int[0..4]) -> num needs {} { return v[i] }\n';
  assert.equal(E.compile(code).stats.bounds.f.checked, 0);
  assert.throws(() => E.compile(code+'on start { log f(4) }'), /needs i in 0\.\.4/);
  assert.throws(() => E.run(code+'let n = -1\non start { log f(n) }'), /needs i in 0\.\.4/);
  const c = E.run(code.replace('return v', 'i += 4 return v')+'on start { log f(3) }');
  assert.match(c.log[0], /position 7/);
  assert.equal(c.c.stats.bounds.f.checked, 1);
  assert.equal(E.compile('array v: num[4]\non start { v[4] = 1 }').warnings[0].line, 2);
});
test('paired loops match scalar execution for early, late and odd exits', () => {
  const sizes = [-3,0,1,2,3,7,9,16,23,41,71];
  const src = jobs.slice(0, jobs.indexOf('array p:')) + 'on start { ' +
    sizes.map(n=>'log mandel('+n+')').join(' ') + ' }';
  const fast = both(src);
  assert.equal(fast.c.stats.optimizations.paired, 1);
  const dependent = both(src.replace('let zr = 0.0','let zr = c * 0.00001'));
  assert.equal(dependent.c.stats.optimizations.paired, 0);
});
test('independent non-fractal searches use the same paired code path', () => {
  const r = both(`fn total(n:int) -> int {
    let sum:int = 0
    for i in 0..n {
      let a = i * 0.125
      let k:int = 0
      while k < 37 {
        let q = a * a
        if q > 15 { break }
        a = a * 1.1 + 0.01
        k += 1
      }
      sum += k
    }
    return sum
  }
  on start { log total(84) log total(7) }`);
  assert.equal(r.c.stats.optimizations.paired, 1);
});
test('byte fills and strides agree on valid bounds, partial writes and empty loops', () => {
  const r = both(`array v: byte[16]
fn fill(n:int, stride:int) {
  for i in 0..n { v[i] = 0 }
  let j:int = 1
  while j <= n { v[j] = 7 j += stride }
  log j
  for i in 0..16 { log v[i] }
}
on start { fill(15, 2) fill(6, 3) fill(-1, 0) fill(16, 5) fill(18, 4) }`);
  assert.equal(r.c.stats.optimizations.bulk, 1);
  assert.equal(r.c.stats.optimizations.stride, 1);
  assert.ok(r.log.some(x=>x.includes('outside the list')));
});
test('a budget counts nested loop bodies and continue', () => {
  const s = 'fn f() budget 12 { for i in 0..3 { for j in 0..3 { continue } } } on start { f() }';
  E.run(s);
  assert.throws(()=>E.run(s.replace('12','11')), /loop budget/);
  assert.throws(()=>E.run('fn f() budget 4 { loop { continue } } on start { f() }'), /loop budget/);
  assert.throws(()=>E.run('object A {} fn f() budget 0 { for a in A { log 1 } } on start { spawn A f() }'), /loop budget/);
});
test('effects cross ordinary, recursive and waiting calls', () => {
  const s = 'fn leaf() -> bool { return saved("ok") } fn check() needs { log, storage } { log leaf() }';
  assert.deepEqual(E.compile(s).effects.check,['log','storage']);
  assert.throws(()=>E.compile(s.replace('log, storage','log')), /needs storage/);
  assert.throws(()=>E.compile('fn f() needs { wrong } {}'), /Unknown service/);
  assert.throws(()=>E.compile('fn f() needs {} { wait 1s }'), /needs clock/);
  assert.throws(()=>E.compile('fn f() needs {} { if held(space) {} }'), /needs input/);
  assert.throws(()=>E.compile('fn f() needs {} { log random() }'), /log, random/);
  assert.throws(()=>E.compile('fn f(x:num) -> num needs {} { if x > 0 { return f(x-1) } return g() } fn g() -> num { return random() }'), /needs random/);
});
test('replace storage and log, and recover the last committed save', () => {
  const store = E.memoryStore(), put = store.put, log = [];
  let writes = 0;
  store.put = (...args) => { if (++writes===2) throw Error('disk full'); put(...args); };
  const game = E.run('let score = 1\non press s { save "one" }\non press l { load "one" }\non press u { score += 1 }', {store,log:s=>log.push(s)});
  const tap = k => { game.key(k,1); game.step(); game.key(k,0); game.step(); };
  tap('s'); tap('u'); tap('s');
  assert.equal(game.g('score'),2);
  assert.match(log[0], /disk full/);
  tap('l'); assert.equal(game.g('score'),1);
});
test('seeded replays use isolated memories', () => {
  const run = seed => E.run('let r = 0.0 on start { r = random() }',{seed}).g('r');
  assert.equal(run(9),run(9));
  assert.notEqual(run(9),run(10));
  assert.throws(()=>run(0), /seed/);
});
test('incremental compilation invalidates files, libraries, capacities and unit scales', () => {
  const cache=E.createCompileCache();
  let extra = 'fn size() -> num { return 1m }';
  const read = () => extra;
  const src = 'use "util"\ngame "test" { metre 100 }\non start { log size() }';
  const run = text => E.run(text,{cache,read});
  const first = run(src);
  first.c.wasm[0]=255; first.c.cfg.width = 3;
  const next=run(src);
  assert.equal(next.c.stats.cache.image,true);
  assert.equal(next.c.wasm[0],0);
  assert.notEqual(next.c.cfg.width,3);
  assert.deepEqual(next.log,['100']);
  extra = extra.replace('1m','2m');
  const edited=run(src);
  assert.equal(edited.c.stats.cache.parsed,1);
  assert.deepEqual(edited.log,['200']);
  assert.deepEqual(run(src.replace('100','50')).log,['100']);
  const large = E.compile(src,E.LIBS,{read,cache,room:9000});
  assert.ok(large.max>=9000);
  const alt = {...E.LIBS,core:E.LIBS.core+'\n// revision'};
  assert.equal(E.compile(src,alt,{read,cache,room:9000}).stats.cache.image,false);
  extra = null;
  assert.throws(()=>run(src),/no file/);
});
test('shrinking keeps failure identity and exact replay detects drift', () => {
  const judge = draw => {
    const n = Math.floor(draw()*10);
    if (!n) return {id:'other'};
    for(let i=0;i<n;i++) draw();
    return {id:'original',n};
  };
  const numbers = [0.98,0.12,...Array(9).fill(0.35)];
  const r = E.verify.trial(judge,()=>numbers.shift());
  assert.equal(r.id,'original'); assert.ok(r.draws.length < r.before);
  assert.equal(E.verify.replay(judge,r.draws).failure.id,r.id);
  assert.equal(E.verify.replay(judge,r.draws.slice(1)).status,'drift');
  assert.equal(E.verify.property(()=>null).status,'sampled');
});
test('finite state exploration distinguishes a limit from a completed search', () => {
  const model = { initial:0, key:x=>x, actions:()=>[1,2], step:(x,a)=>(x+a)%6, check:x=>x===4 };
  assert.deepEqual(E.verify.explore(model).trace,[2,2]);
  assert.equal(E.verify.explore({...model,limit:2}).status,'bounded');
  assert.equal(E.verify.explore({...model,check:()=>false}).status,'complete');
});
test('test bodies are isolated from play and assertions identify their line', () => {
  const src = 'test "broken" {\n  assert 2 == 3\n}';
  assert.deepEqual(E.run(src).c.tests, []);
  const game = E.run(src,{tests:true});
  assert.deepEqual(game.c.tests,['broken']);
  assert.throws(()=>game.test(0), e=>e.line===2 && e.message==='Assertion failed');
  assert.throws(()=>E.compile('fn f(a:int[0..3], a:num) {}'),/Repeated parameter/);
  assert.deepEqual(E.run('fn tick() needs { clock } { let n = time } on start { tick() }').c.effects.tick,['clock']);
});
test('one dynamic limit is checked against every protected list, including fallbacks', () => {
  const r = both(`array short: byte[5]
array long: byte[9]
fn put(n:int) {
  for i in 1..n {
    short[i] = i
    long[i] = i * 2
    if i == 2 { let i = 12 short[i] = 4 }
    log short[i]
    log long[i]
  }
}
on start { put(-3) put(5) put(7) put(11) }`);
  assert.equal(r.c.stats.optimizations.hoisted,4);
  assert.ok(r.log.some(m=>m.includes('position 5')));
  assert.ok(r.log.some(m=>m.includes('position 9')));
  assert.ok(r.log.some(m=>m.includes('position 12')));
});
test('stride fast path matches checked execution across lengths and tails', () => {
  const r = both(`array arr: byte[80]
fn mark(stop:int, delta:int) {
  let index:int = 0
  while index <= stop { arr[index] = 1 index += delta }
  log index
}
on start {
  for n in 0..80 { for d in 1..11 { mark(n,d) } }
  mark(4, 600000000)
}`);
  assert.equal(r.c.stats.optimizations.stride,1);
});
test('CSV, JSON and named files work through compiled code', () => {
  const csv = fs.readFileSync(path.join(__dirname,'../examples/report.csv'),'utf8');
  const src = fs.readFileSync(path.join(__dirname,'../examples/report.eid'),'utf8');
  const files = new Map([['samples',csv]]), written = new Set();
  const g = E.run(src,{files,written,args:['Movement test'],outputs:new Set(['report'])});
  assert.deepEqual([...written],['report']);
  assert.deepEqual(JSON.parse(files.get('report')),{
    title:'Movement test', measurements:3, rejected:1, fastest:'Turn', mean_ms:11
  });
  assert.equal(g.log[0],files.get('report'));
  assert.deepEqual(g.c.effects.report,[]);
  assert.equal(JSON.parse(E.run(src,{stdin:csv}).log[0]).title,'Timing report');
  assert.throws(()=>E.run(src,{outputs:new Set()}),/Undeclared output/);
});
test('text counts code points and quoted fields round trip', () => {
  const stdin = '"a,b","a""b"\r\n"one\ntwo",""';
  const g = E.run(`on start {
    log csv_text(csv_rows(read_stdin()))
    log number_text(char_count(argument(0)))
    assert replace_all("hi","i","ello") == "hello"
    log upper(substring(argument(0),0,2))
    log line_at(read_stdin(),1)
    log part_at(argument(0),"",2)
    assert not is_number("Infinity")
    assert parse_number(" -1.5e2 ") == -150
  }`,{stdin,args:['üx🍒']});
  assert.deepEqual(g.log,[stdin,'3','ÜX','"one','🍒']);
});
test('JSON access is typed and checks own keys, with source locations on failure', () => {
  E.run(`on start {
    let v = json_put(json_object(), "__proto__", "true")
    assert json_bool(json_get(v, "__proto__"))
    assert not json_has(v, "constructor")
    assert not json_valid("1e400")
    assert json_count(json_push(json_array(), v)) == 1
  }`);
  assert.throws(()=>E.run('on start {\n log json_number("null") }'),
    e=>e.line===2 && e.message.includes('Expected a JSON number'));
  assert.throws(()=>E.run('on start { log csv_rows(read_stdin()) }',{stdin:'"bad'}),/Unclosed CSV/);
  assert.throws(()=>E.compile('fn f() needs {} { let s = read_stdin() }'),/stdin/);
  assert.throws(()=>E.run('on start { log read_text("unmapped") }'),/Missing input/);
});
test('portable Node builds use the same host and publish only successful writes', () => {
  const {spawnSync}=require('node:child_process');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'eid-standalone-'));
  const cli=path.resolve(__dirname,'../tools/eid.js'), src=path.resolve(__dirname,'../examples/report.eid');
  const run=(...args)=>spawnSync(process.execPath,args,{cwd:dir,encoding:'utf8',windowsHide:true});
  try {
    assert.equal(run(cli,'build',src,'app.cjs').status,0);
    const args=['app.cjs','--read','samples='+src.replace('.eid','.csv'),'--write','report=report.json','--','Sample'];
    const r=run(...args);
    assert.equal(r.status,0,r.stderr);
    assert.equal(JSON.parse(r.stdout).mean_ms,11);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'report.json'))).title,'Sample');
    assert.equal(run(...args).status,1);
    fs.writeFileSync(path.join(dir,'fail.eid'),'on start { write_text("x","partial") assert false }');
    assert.match(run(cli,'run','fail.eid','--write','x=partial.txt').stderr,/Assertion failed/);
    assert.equal(fs.existsSync(path.join(dir,'partial.txt')),false);
  } finally {
    for(const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,f));
    fs.rmdirSync(dir);
  }
});
test('return paths', () => require('./returns'));
test('integer products and edge cases', () => require('./integers'));
test('persistent saved fields', () => require('./save-schema'));
test('nominal and state contracts', () => require('./contracts'));
test('scheduled simulation and streams', () => require('./simulation'));
test('Unicode and text migration', () => require('./unicode'));
test('shared diagnostics and typed holes', () => require('./diagnostics'));
test('handbook examples and host reference', () => require('./documentation'));
test('target conformance', () => require('./conformance'));
test('comparison rules', () => require('./comparisons'));
test('wide things in flat games', () => require('./wide'));
test('soft edges in shaders', () => require('./shaders'));
test('gauntlet prompt, skills and craft', () => require('./gauntlet-prompt'));
console.log(passed+' regression groups passed');
