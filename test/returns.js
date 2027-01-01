'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
for (const optimize of [false,true]) {
  const run=(s,opt)=>E.run(s,{optimize,...opt});
  const fee='fn fee(pass:bool) -> int {\n  if pass { return 12 }\n}\non start { log fee(false) }';
  assert.throws(()=>run(fee),e=>{
    assert.equal(e.code,'E1101');
    assert.equal(e.line,2);
    const [result]=e.related;
    assert.equal(fee.slice(result.s,result.e),'int');
    return true;
  });
  const old=run(fee,{edition:'legacy'});
  assert.deepEqual(old.log,['0']);
  assert.equal(old.c.warnings[0].code,'E1101');
  for(const body of ['','if pass { if pass { return 1 } } else { return 2 }',
    'if pass { return } return 3','repeat 0 { return 1 }','for i in 0..n { return i }',
    'while pass { return n }','loop { if pass { break } return 2 }','loop { break return 1 }',
    'repeat 1 { continue return 1 }','if false { return 1 }']) {
    assert.throws(()=>run('fn f(pass:bool,n:int) -> int { '+body+' }'),{code:'E1101'},body);
  }
  assert.throws(()=>run('fn f(a:bool) { if a { return 1 } }'),{code:'E1101'});
  const src=`enum Coin { Gold, Silver }
fn pick(c:Coin, pass:bool) -> int {
  match c {
    Coin.Gold => { if pass { return 5 } else { return 4 } }
    Coin.Silver => { return 3 }
  }
}
fn yes() -> int { if true { return 9 } }
fn once() -> int { repeat 1 { return 1 } }
fn spin() -> int { loop { if false { break } loop { break } return 8 } }
fn empty() { return }
on start { empty() log pick(Coin.Gold,false) log pick(Coin.Silver,true) log yes() log once() log spin() }`;
  assert.deepEqual(run(src).log,['4','3','9','1','8']);
  assert.throws(()=>run(src.replace('return 3','log 3')),{code:'E1101'});
  assert.throws(()=>run(src.replace('return 3','return')),{code:'E1101'});
  assert.throws(()=>run('fn wait_for_it() -> int { wait 1s }'),/return/);
}
console.log('Return paths passed in both compiler modes.');
