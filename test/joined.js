'use strict';
// Features written in two separate branches must also work together.
const assert=require('node:assert/strict');
const E=require('../src/node');
const num=(src,name='r',opt={})=>{const g=E.run(src,opt);g.step(1);return g.g(name);};
const fn='fn mix(a:num,b:num=10,c:num=100)->num { return a*10000+b*100+c }\nlet r:num=0\n';
assert.equal(num(fn+'always { r=mix(1) }'),11100);
assert.equal(num(fn+'always { r=mix(1,2) }'),10300);
assert.equal(num(fn+'always { r=mix(c:3,a:1) }'),11003);
assert.equal(num(fn+'always { r=mix(1,c:3) }'),11003);
assert.throws(()=>E.compile(fn+'always { r=mix(c:3) }'),/every argument/);
assert.throws(()=>E.compile(fn+'always { r=mix(1,a:3) }'),/Repeated argument/);
const pick='fn pick<T>(yes:bool,a:T,b:T)->T { if yes { return a } return b }\nlet r:num=0\n';
assert.equal(num(pick+'always { r=pick(false,4,7) }'),7);
assert.equal(num(pick+'always { r=pick(b:7,a:4,yes:true) }'),4);
// A traced value keeps every write, also in loops that normally run two at a time.
const loop='array xs:num[64]\nlet r:num=0\nalways { for i in 0..64 { xs[i]=i*2 } r=r+xs[63] }';
const plain=E.run(loop),traced=E.run(loop,{trace:{field:'r'}});
plain.step(3);traced.step(3);
assert.equal(traced.g('r'),plain.g('r'));
assert.equal(plain.g('r'),378);
// Oversized lists are refused before the size wraps to 32 bits.
for(const n of ['4294967297','2147483648','0']) assert.throws(()=>E.compile('array huge: num['+n+']'),/size/);
assert.throws(()=>E.compile('game { particles 4294967297 }'),/whole number/);
// Strict and legacy editions never share a cached reading of a file.
const gap='fn f(a:int)->int { if a>0 { return 1 } }\nlet r:int=0\nalways { r=f(1) }',cache=E.createCompileCache();
assert.ok(E.compile(gap,E.LIBS,{cache,edition:'legacy'}).warnings.length);
assert.throws(()=>E.compile(gap,E.LIBS,{cache}),/without a value/);
assert.ok(E.compile(gap,E.LIBS,{cache,edition:'legacy'}).warnings.length);
console.log('Defaults, named and generic calls, tracing, sizes and editions work together');
