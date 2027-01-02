'use strict';
// Lists that grow: list names: text, then add, count, remove, clear and names[i]. Nobody says how
// long a list gets. A game that runs out of room gets more in the middle of play, and nothing it
// held is lost. Every answer here is compared with a plain JavaScript array that does the same.
const assert=require('node:assert/strict'),E=require('../src/node');
let count=0;const head='game "Lists" { size 64 x 64 capacity 4096 }\n',play=(src,steps=1,top=head,opt)=>{const g=E.run(top+src,opt);g.step(steps);return g;};
const ok=(src,want,steps,top)=>{const g=play(src,steps,top);assert.deepEqual(g.log,want);count++;return g;};
const wrong=(src,what)=>{assert.throws(()=>E.compile(head+src),what);count++;};

{ // A whole struct past the end of a plain array: it said that nothing was changed, and wrote over the next array.
  const g=play(`struct P { x: num, y: num }
array before: P[4]
array after: num[4]
on start { for k in 0..4 { after[k] = 7 } for i in 3..60 { before[i] = P { x: 111, y: 222 } } log "{after[0]} {after[1]} {after[2]} {after[3]} {before[3].y}" }`);
  assert.equal(g.log.at(-1),'7 7 7 7 222','a struct past the end was written over another array');assert.match(g.log[0],/outside the list/);count++;
}
// The five words, for every kind of value.
ok(`list names: text
on start {
  log "{count(names)}"
  add(names, "Mara")  add(names, "Ὀδυσσεύς")  add(names, "Mara" + "!")
  for i in 0..count(names) { log "{i} {names[i]}" }
  remove(names, 0)  log "{count(names)} {names[0]} {names[1]}"
  names[1] = "Ida"  log names[1]
  clear(names)  log "{count(names)}"  add(names, "new")  log names[0]
}`,['0','0 Mara','1 Ὀδυσσεύς','2 Mara!','2 Ὀδυσσεύς Mara!','Ida','0','new']);
ok(`struct Item { name: text, price: num, many: int }
enum Mood { Calm, Angry }
list bag: Item
list moods: Mood
list yes: bool
list small: byte
list ways: vec
on start {
  add(bag, Item { name: "rope", price: 2.5, many: 3 })  add(bag, Item { name: "lamp", price: 9, many: 1 })  add(bag, Item { name: "bread", price: 1, many: 6 })
  bag[1].many += 4  remove(bag, 0)
  for i in 0..count(bag) { log "{bag[i].name} {bag[i].price} {bag[i].many}" }
  add(moods, Mood.Angry)  add(yes, true)  add(yes, false)  add(small, 200)  add(ways, vec(3, 4))
  log "{moods[0] == Mood.Angry} {yes[0]} {yes[1]} {small[0]} {ways[0].x + ways[0].y}"
}`,['lamp 9 5','bread 1 6','1 1 0 200 7']);
// A value that is made from the list itself, and one that adds to the same list while it is made.
ok(`list a: num
fn deep() -> num { add(a, 1)  return 2 }
on start { add(a, count(a) + 10)  add(a, a[0] * 2)  add(a, deep())  log "{count(a)} {a[0]} {a[1]} {a[2]} {a[3]}" }`,['4 10 20 1 2']);
// for item in list. A struct is the place itself, other values are copies. What is removed is not visited, what is added waits.
ok(`struct Item { name: text, price: num }
list bag: Item
list a: num
on start {
  add(bag, Item { name: "rope", price: 2 })  add(bag, Item { name: "lamp", price: 9 })
  for item in bag { item.price *= 2  log "{item.name} {item.price}" }
  for item in bag where item.price > 5 { log "dear {item.name}" }
  for i in 0..5 { add(a, i) }
  for v in a { if v == 1 { continue }  if v == 4 { break }  log "{v}" }
  for v in a { add(a, v) }  log "{count(a)}"
  let seen = 0  for v in a { seen += 1  remove(a, count(a) - 1) }  log "{seen} {count(a)}"
  clear(a)  for v in a { log "never" }
}`,['rope 4','lamp 18','dear lamp','0','2','3','10','5 5']);
// Everywhere a statement may stand: in an object, between waits, in both kinds of match arms, in loops in loops.
ok(`enum Mood { Calm, Angry }
list a: int
list b: int
let m = Mood.Calm
object Dot { on start { add(b, 7) } }
on start {
  match m { Mood.Calm => add(a, 1), Mood.Angry => { add(a, 2) } }
  m = Mood.Angry  match m { Mood.Calm => add(a, 1), Mood.Angry => { add(a, 2) } }
  spawn Dot at (1, 2)  spawn Dot at (3, 2)
  for i in 0..3 { add(a, i * 10)  wait 0.02s }
  let s: int = 0  for p in a { for q in b { s += p * q } }  log "{count(a)} {count(b)} {s}"
}`,['5 2 462'],12);
// Outside: behind the last, before the first, in an empty list. It says so, and nothing changes.
for(const [what,more] of [['log "{a[2]}"',/position 2 is outside the list, which has places 0 to 1/],['a[2] = 9',/position 2 is outside/],['a[0-1] = 9',/position -1 is outside/],['remove(a, 2)',/position 2 is outside/],['remove(a, 0-1)',/position -1 is outside/],['clear(a)\n log "{a[0]}"',/position 0 is outside the list, which is empty/]]){
  const g=play(`list a: num\nlist b: num\non start { add(a, 5)  add(a, 6)  add(b, 7)  add(b, 8)\n ${what}\n log "{count(b)} {b[0]} {b[1]}" }`);
  assert.match(g.log[0],more,what);assert.equal(g.log.at(-1),'2 7 8',what);if(!what.startsWith('clear'))assert.equal(g.g('a.count'),2);count++;
}
{ // The same long row of random steps in EIDOLON and in JavaScript.
  const g=play(`list a: int
let seed_: int = 12345
let sum: num = 0
fn next_(n: int) -> int { seed_ = (seed_ * 1103 + 12345) % 65536  return seed_ % n }
always { for t in 0..400 {
  let w = next_(10)
  if w < 6 or count(a) == 0 { add(a, next_(1000)) } else if w < 9 { remove(a, next_(count(a))) } else { a[next_(count(a))] = next_(1000) }
  if next_(900) == 0 { clear(a) }
  sum = (sum * 31 + count(a)) % 1000003  if count(a) > 0 { sum = (sum * 31 + a[count(a) - 1] + a[0]) % 1000003 }
} }`,30);
  let seed=12345,sum=0,a=[];const next=n=>{seed=(seed*1103+12345)%65536;return seed%n;};
  for(let t=0;t<12000;t++){const w=next(10);if(w<6||!a.length)a.push(next(1000));else if(w<9)a.splice(next(a.length),1);else{const i=next(a.length);a[i]=next(1000);}if(next(900)===0)a=[];sum=(sum*31+a.length)%1000003;if(a.length)sum=(sum*31+a.at(-1)+a[0])%1000003;}
  assert.equal(g.g('sum'),sum,'the list and a JavaScript array part ways');assert.equal(g.g('a.count'),a.length);assert.deepEqual(g.log,[]);count++;
}
// Growing: just below the first room, at it, one over, and far over. At the start and in the middle of play.
const FILL=(n,when)=>`list a: num\nlist t: text\nlist other: int\nlet bad: int = 0\nlet ticks: int = 0
fn fill() { for i in 0..${n} { add(a, i * 0.5) } add(t, "first") add(t, "last") }
fn check() { bad = 0  for i in 0..count(a) { if a[i] != i * 0.5 { bad += 1 } } if t[0] != "first" or t[1] != "last" or other[0] != 77 { bad += 1 } }
on start { add(other, 77) ${when?'':'fill() check()'} }
always { ticks += 1 ${when?`if ticks == ${when} { fill() } if ticks == ${when+2} { check() }`:''} }`;
for(const n of [1,4095,4096,4097,20000,300000])for(const when of [0,9]){
  const g=play(FILL(n,when),15);assert.equal(g.g('a.count'),n,`${n} at ${when}`);assert.equal(g.g('bad'),0,`${n} at ${when}: something was lost`);assert.equal(g.g('ticks'),15,'a step ran twice or never');assert.deepEqual(g.log,[]);count++;
}
{ // No memory to grow: it says so once, the game goes on, and what fitted is whole.
  const g=play('list a: num\nlet bad: int = 0\non start { for i in 0..5000 { add(a, i) } for i in 0..count(a) { if a[i] != i { bad += 1 } } }\nlet ticks: int = 0\nalways { ticks += 1 }',5,'game "Lists" { size 64 x 64 capacity 64 instances 64 particles 64 fibers 4 memory 2900000 }\n');
  assert.ok(g.g('a.count')>=256&&g.g('a.count')<5000,'it held '+g.g('a.count'));assert.equal(g.g('bad'),0);assert.equal(g.g('ticks'),5);assert.equal(g.log.length,1,g.log.join('\n'));assert.match(g.log[0],/no room for more in a list/);count++;
}
{ // A large list is saved, and loaded by a game that is still small.
  const src='list a: num\nlist t: text\nlet go: int = 0\nlet ticks: int = 0\nalways { ticks += 1  if ticks == 1 and not saved("big") { for i in 0..9000 { add(a, i) } add(t, "Ὀδυσσεύς") } if ticks == 2 and not saved("big") { save "big" } if ticks == 1 and saved("big") { load "big"  } }';
  const store=E.memoryStore(),one=play(src,4,head,{store});assert.deepEqual(one.log,[]);assert.equal(one.g('a.count'),9000);
  const two=play(src,4,head,{store});assert.deepEqual(two.log,[]);assert.equal(two.g('a.count'),9000,'the saved list did not come back');const m=new Float64Array(two.game.mem.buffer,two.game.c.arrays.a.a,9000);assert(m.every((v,i)=>v===i));count++;
}
// Mistakes are explained.
wrong('on start { add(nothing, 1) }',/./);wrong('list a: num\non start { add(a, "text") }',/a new value of a" needs a number/);wrong('list a: num\non start { add(a) }',/add\(a, value\)/);wrong('list a: num\non start { remove(a) }',/remove\(a, position\)/);
wrong('list a: num\nlet a = 3\non start { }',/already used/);wrong('list a: num\non start { let a = 3\n log "{a}" }',/"a" is a list/);wrong('list a: num[20]\non start { }',/grows by itself/);wrong('list a: Nobody\non start { }',/Nobody/);wrong('list a: num\non start { let b = a }',/whole list|list/);
// A program of its own may still have functions with these names.
ok('list a: num\nfn add(x: num, y: num) -> num { return x + y }\non start { add(a, add(2, 3))  log "{a[0]} {add(1, 1)}" }',['5 2']);
console.log(`Lists that grow: ${count} checks`);
