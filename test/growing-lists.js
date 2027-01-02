'use strict';
// A list that grows: list names: text, then push, pop, remove, clear, count, names[i] and
// "for name in names". Before, every list had a fixed size, and a program had to guess how much
// it will ever hold. A plain JavaScript list does the same steps and knows every right answer.
const E=require('../src/node'),assert=require('node:assert/strict');
let checks=0;const same=(a,b,why)=>{assert.deepEqual(a,b,why);checks++;};
const both=(src,want,opt={})=>{for(const optimize of [true,false]){const g=E.run(src,{optimize,...opt});same(g.log,want,src.slice(0,300)+' optimize '+optimize);}};
// what the lists took behind the memory of the program itself
const extra=g=>g.mem.buffer.byteLength-g.c.pages*65536;
// every kind of value, with its own size in memory
both(`list a: int
list b: num
list c: bool
list d: text
list e: vec
list f: byte
list g: f32
list h: vec
list k: color
enum Side { Left, Right }
list s: Side
on start {
  for i in 0..40 { push(a, i*3)  push(b, i+.5)  push(c, i%2==0)  push(d, "t{i}")  push(e, vec(i,-i))  push(f, 200+i)  push(g, i*.25)  push(h, vec(i,2))  push(k, #ff8800)  push(s, Side.Right) }
  log "{count(a)} {a[39]} {b[39]} {c[38]} {c[39]} {d[39]} {e[39]} {f[39]} {g[39]} {h[39]} {count(k)}"
  if s[39] == Side.Right { log "right" }
}`,['40 117 39.50 1 0 t39 39, -39 239 9.75 39, 2 40','right']);
// nothing, one, and the last place
both(`list a: int
on start {
  log "{count(a)}"
  for x in a { log "never" }
  push(a, 7)
  for x in a { log "{x}" }
  log "{pop(a)} {count(a)}"
  clear(a)
  push(a, 1)  push(a, 2)  push(a, 3)
  remove(a, 1)
  log "{count(a)} {a[0]} {a[1]}"
  remove(a, 1)  remove(a, 0)
  log "{count(a)}"
}`,['0','7','7 0','2 1 3','0']);
// outside: a message, and nothing is touched. An empty place reads as nothing
both(`list a: int
list t: text
on start {
  log "{a[0]}|{t[0]}"
  push(a, 5)
  a[1] = 99
  a[-1] = 98
  log "{a[1]} {a[0]}"
  log "{pop(a)} {pop(a)}"
  remove(a, 3)
  log "{count(a)}"
}`,['Line 4: position 0 is outside the list, which is empty. Nothing was changed there','0|',
  'Line 6: position 1 is outside the list, which has only place 0. Nothing was changed there',
  'Line 7: position -1 is outside the list, which has only place 0. Nothing was changed there',
  'Line 8: position 1 is outside the list, which has only place 0. Nothing was changed there','0 5',
  'Line 9: position 0 is outside the list, which is empty. Nothing was changed there','5 0',
  'Line 10: position 3 is outside the list, which is empty. Nothing was changed there','0']);
// a list that moves while a value for it is worked out
both(`list a: int
fn more() -> int { for i in 0..1000 { push(a, i) }  return count(a) }
on start {
  push(a, 1)
  a[0] = more()
  a[0] += more()
  push(a, more())
  log "{a[0]} {a[1]} {a[1000]} {count(a)} {a[count(a)-1]}"
  push(a, pop(a) + pop(a))
  log "{count(a)}"
}`,['3002 0 999 3002 3001','3001']);
// texts are kept while thousands of others are made, and through functions
both(`list names: text
fn greet(n: int) -> text { return "hello {n}" }
on start {
  for i in 0..3000 { push(names, greet(i)) }
  for i in 0..30000 { let junk = "some other text {i}" if junk == "" { log "no" } }
  let wrong = 0
  for i in 0..3000 { if names[i] != "hello {i}" { wrong += 1 } }
  log "{wrong} {names[2999]}"
  let last = pop(names)
  for i in 0..30000 { let junk = "some other text {i}" if junk == "" { log "no" } }
  log last
  let long = 0
  for name in names where char_count(name) == 10 { long += 1 }
  log "{long}"
}`,['0 hello 2999','hello 2999','1999']);
// break and continue, and a list in a list
both(`list a: int
list b: int
on start { for i in 0..5 { push(a, i) push(b, i*10) }
  let sum = 0
  for x in a { if x == 1 { continue } if x == 4 { break } for y in b { sum += x*y } }
  log "{sum}" }`,['500']);
// loops whose end or whose values change on the way
both(`list a: int
on start {
  let i = 0
  while i < count(a) + 1 and i < 50 { push(a, i) i += 1 }
  let first = 0
  for k in 0..5 { a[0] = k*10  push(a, a[0]+1)  first += a[0] }
  log "{count(a)} {first} {a[54]}"
  let sum = 0
  while count(a) > 0 { sum += pop(a) }
  log "{sum} {count(a)}"
  for x in a { log "never" }
  for k in 0..3 { clear(a)  for j in 0..3 { push(a, j+k) } }
  log "{a[0]} {a[2]} {count(a)}"
}`,['55 100 41','1370 0','2 4 3']);
// inside objects, and a local value with the name of a list
both(`list seen: int
object Dot {
  me:int=4
  shape circle 1 fixed
  fn note() { push(seen, me)  me += 1  push(seen, me) }
}
fn local() -> int { let seen = 8 return seen }
on start { let d = spawn Dot at (0,0)  d.note()  d.note()  log "{count(seen)} {seen[3]} {local()}" }`,['4 6 8']);
// units, objects and waiting code
both(`list way: m
list crew: entity
object Crate { shape box 4 x 4 fixed }
on start { push(way, 50cm)  log "{way[0] == 0.5m}"
  let c = spawn Crate at (3, 4)  push(crew, c)  log "{crew[0].x}" }`,['1','3']);
{ // values that arrive over time
  const g=E.run('list t: text\non start { for i in 0..5 { push(t, "n{i}")  wait 0.1s }  for x in t { log x  wait 0.1s } }');g.step(90);same(g.log,['n0','n1','n2','n3','n4']);
}
{ // a long walk of random steps, two lists beside each other, against JavaScript
  const R=(s=>()=>(s=Math.imul(s^s>>>15,1|s)+0x6d2b79f5|0,(s^s>>>14)>>>0))(5),a=[],t=[],code=[],want=[];
  for(let i=0;i<1500;i++){const k=R()%10,v=R()%1000;
    if(k<4){a.push(v);code.push(`push(a,${v})`);}else if(k<7){t.push('w'+v);code.push(`push(t,"w${v}")`);}
    else if(k===7&&a.length){const at=R()%a.length;a.splice(at,1);code.push(`remove(a,${at})`);}
    else if(k===8&&t.length){want.push(t.pop());code.push('log pop(t)');}
    else if(a.length){const at=R()%a.length;a[at]=v;code.push(`a[${at}]=${v}`);}
    if(R()%400===0){a.length=0;code.push('clear(a)');}}
  const parts=[];for(let i=0;i<code.length;i+=100)parts.push(code.slice(i,i+100));
  both(`list a: int\nlist t: text\n${parts.map((p,i)=>`fn p${i}() { ${p.join('\n')} }`).join('\n')}\non start { ${parts.map((_,i)=>`p${i}()`).join('\n')}\nfor x in a { log "{x}" }\nfor x in t { log x } }`,[...want,...a.map(String),...t]);
}
{ // a million places: each value right, and not more than four times the room
  const g=E.run('list a: num\nlet sum = 0\non start { for i in 0..1000000 { push(a, i) }  for x in a { sum += x } }');
  same(g.g('sum'),499999500000);assert(extra(g)<34e6,'a million numbers of 8 bytes take '+(extra(g)/1e6|0)+' MB');checks++;
}
{ // filled and emptied again and again: the room is used again
  const g=E.run('list a: int\nlist b: int\non start { for r in 0..200 { for i in 0..5000 { push(a, i) push(b, i) }  clear(a)  clear(b) } }');
  assert(extra(g)<3e5,'room is lost: '+(extra(g)/1e3|0)+' KB');checks++;
}
// the values of a list, read from outside
const inside=(g,n)=>{const d=g.game.c.lists[n],[a,many]=new Int32Array(g.mem.buffer,d.a,2);return d.t==='num'?[...new Float64Array(g.mem.buffer,a,many)]:[...new Int32Array(g.mem.buffer,a,many)].map(v=>d.t==='text'?E.textAt(g.game,v):v);};
{ // saved, changed, loaded. Also in a program with other code around it
  const store=E.memoryStore(),half=Array.from({length:500},(_,i)=>i/2),names=half.map((_,i)=>'n'+i);
  const g=E.run(`list score: num
list names: text
list gone: int
on start { for i in 0..500 { push(score, i/2) push(names, "n{i}") }  push(gone, 1) }
always { if tick == 5 { save "a" }  if tick == 6 { clear(score) push(names, "late") names[0] = "changed" }  if tick == 7 { load "a" } }`,{store});
  g.step(6);same([inside(g,'score').length,inside(g,'names')[0],inside(g,'names').length],[0,'changed',501]);
  g.step(1);same([inside(g,'score'),inside(g,'names'),inside(g,'gone')],[half,names,[1]]);
  const h=E.run('let other: text = "x"\nlist fresh: text\nlist names: text\nlist score: num\nlist gone: text\non start { push(fresh, "kept{1}") push(names, "start") push(gone, "new{2}") }\nalways { if tick == 3 { load "a" } }',{store});
  h.step(3);same([inside(h,'score'),inside(h,'names'),inside(h,'fresh'),inside(h,'gone')],[half,names,['kept1'],['new2']]);
  assert(h.log.some(l=>/no longer exist.*gone/.test(l)),JSON.stringify(h.log));checks++;
}
{ // the world grows while it runs: lists come along
  const g=E.run(`game "G" { capacity 64 }\nobject Dot { shape circle 1 fixed }\nlist t: text\non start { for i in 0..300 { push(t, "d{i}") } }\nalways { if tick == 3 { for i in 0..500 { spawn Dot at (i*9, 0) } } }`);
  g.step(8);assert(g.c.max>64);same(inside(g,'t'),Array.from({length:300},(_,i)=>'d'+i));
}
{ // going back in time inside one running game
  const g=E.run('list a: int\nalways { for i in 0..300 { push(a, tick) } }');g.step(3);
  const shot=E.shot(g.game),n=()=>{let c=g.game.c.lists.a;return new Int32Array(g.mem.buffer,c.a,2)[1];};same(n(),900);
  g.step(50);same(n(),15900);E.unshot(g.game,shot);same(n(),900);g.step(1);same(n(),1200);
  const at=new Int32Array(g.mem.buffer,g.game.c.lists.a.a,1)[0],v=new Int32Array(g.mem.buffer,at,1200);same([v[0],v[899],v[900],v[1199]],[1,3,4,4]);
  // drawing may not change the game, also when it makes a list longer
  g.renderAt(1);same(n(),1200);
}
{ // no room left: it says so and stops, and never writes somewhere else
  assert.throws(()=>E.run('game "G" { memory 20000000 }\nlist a: num\non start { for i in 0..9000000 { push(a, i) } }'),e=>/no room for a list of/.test(e.message)&&e.line===3);checks++;
}
const bad=(src,why)=>{assert.throws(()=>E.run(src),e=>why.test(e.message+' '+(e.hint||'')),src);checks++;};
bad('list a: int\non start { push(a, "x") }',/text|number/);
bad('list a: int\non start { push(b, 1) }',/"b" is not a list/);
bad('array a: int[4]\non start { push(a, 1) }',/fixed size/);
bad('list a: int\non start { log "{a}" }',/whole list/);
bad('list a: int\nlist a: num',/already used/);
bad('struct P { x: int = 0 }\nlist a: P',/one list for each field/);
bad('list a: int\non start { push(a) }',/push\(a, value\)/);
bad('list a: int\non start { together for i in 0..9 { push(a, i) } }',/several cores/);
bad('list a: int\nfn f() -> int pure { push(a, 1) return 1 }\non start { log "{f()}" }',/pure function/);
// words of a program itself stay its own, and programs without such a list are the same as before
both('let list = 3\nfn push(a: int, b: int) -> int { return a*b }\nfn clear(a: int) -> int { return a }\non start { log "{push(list, 4)} {clear(5)}" }',['12 5']);
console.log(`Growing lists passed: ${checks} checks.`);
