'use strict';
const assert=require('node:assert/strict');
const E=require('../src/node');
const pairs=[[2147483647,2147483647],[-2147483648, -1],[-2147483647,2147483647],
  [2147483647,2],[-1073741825,-1073741825],[46341,46341],[65537,65537],[0,2147483647],[2,-3]];
const mul=(a,b)=>Number(BigInt.asIntN(32,BigInt(a)*BigInt(b)));
for (const optimize of [false,true]) {
  assert.deepEqual(E.run('on start { log random() log random() }',{seed:1234,optimize}).log,['0.89','0.23']);
  const cases=pairs.map(([a,b],i)=>`const K${i} = ${a} * ${b}
let literal${i}:int = ${a} * ${b}
let argument${i}:int = times(${a},${b})
let direct${i}:num = num(${a} * ${b})
let nested${i}:int = (${a} * ${b}) * -17
let named${i}:int = K${i} * -17
let constant${i}:int = K${i}`).join('\n');
  const g=E.run(`fn times(a:int,b:int) -> int { return a*b }
fn result(b:bool) -> int { if b { return 2147483647*2147483647 } return times(2147483647,2147483647) }
fn small(i:int[0..2]) -> int { return i }
${cases}
let float:num = 2147483647.0 * 2147483647.0
on start { log result(true) log result(false) }`,{optimize});
  for(const [i,[a,b]] of pairs.entries()) {
    const want=mul(a,b);
    for(const n of ['literal','argument','direct','constant'])assert.equal(g.g(n+i),want,n+i);
    for(const n of ['nested','named'])assert.equal(g.g(n+i),mul(want,-17),n+i);
  }
  assert.equal(g.g('float'),2147483647**2);
  assert.deepEqual(g.log,['1','1']);
  assert.deepEqual(E.run('fn small(i:int[0..2]) -> int { return i } on start { log small(2147483647*2147483647) }',{optimize}).log,['1']);
  const edges=E.run(`array a:int[2]
let inf:num=1/0
let nan:num=0/0
const SignedRem=-5 % 3
let constantRem:num=SignedRem
let rem:num=-5 % 3
let cast:int=int(0/0)
let huge:int=int(1/0)
let low:int=int(-1/0)
let high:int=int(2147483648.0)
on start { a[0]=23
log a[-1]
a[10]=77
log a[4]
log a[0]
}`,{optimize});
  assert.deepEqual(['inf','nan','rem','cast','huge','low','high'].map(n=>edges.g(n)),[Infinity,NaN,1,0,2147483647,-2147483648,2147483647]);
  assert.equal(edges.g('constantRem'),-2,'preserve the original signed constant remainder');
  assert.deepEqual(edges.log.filter(s=>!s.includes('outside the list')),['0','77','23']);
  assert.equal(edges.c.warnings.length,3);
}
console.log('Integer products and numeric edge cases passed in both modes.');
