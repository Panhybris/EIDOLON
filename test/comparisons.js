'use strict';
const assert = require('node:assert/strict');
const E = require('../src/node');
for (const optimize of [false,true]) {
  const run = (s,opt) => E.run(s,{optimize,...opt});
  for (const op of ['<','>','<=','>=','≤','≥']) {
    const src = 'fn lt(a:text,b:text) -> bool { return a '+op+' b }';
    assert.throws(()=>run(src),e=>e.code==='E1001' && src.slice(e.s,e.e)===op && e.line===1);
  }
  assert.deepEqual(run('on start { log "α" == "α" log "α" != "β" log "x" != "x" log "a" == "b" }').log,['1','1','0','0']);
  const src = 'fn inside(x:int) -> bool { return 0 < x < 10 }\non start { log inside(-1) log inside(0) log inside(1) log inside(10) log inside(100) }';
  assert.throws(()=>run(src),e=>{
    assert.equal(e.code,'E1002');
    assert.equal(e.s,src.lastIndexOf('<'));
    const [edit]=e.edits;
    assert.match(edit.text,/0 < x and x < 10/);
    const fixed=src.slice(0,edit.s)+edit.text+src.slice(edit.e);
    assert.deepEqual(run(fixed).log,['0','0','1','0','0']);
    return true;
  });
  for (const expr of ['0 < random() < 1','f() == x > 3','0 < x < 10 < 20','x != x == true','0 < x+1 <= 2']) {
    assert.throws(()=>run('on start { log '+expr+' }'),e=>e.code==='E1002' && !e.edits.length && /once/.test(e.hint));
  }
  assert.deepEqual(run('on start { log (0 < 1) == true log false == (2 < 1) }').log,['1','1']);
  const legacy=run(src,{edition:'legacy'});
  assert.deepEqual(legacy.log,['1','1','1','1','1']);
  assert.equal(legacy.c.warnings[0].code,'E1002');
  assert.throws(()=>run(src),{code:'E1002'});
}
console.log('Comparisons passed in both compiler modes.');
