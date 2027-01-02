'use strict';
// A list that runs full in a flat game makes room, or says so. Before, rope number
// 1,025 was left out without a word and its weight fell.
const assert=require('node:assert/strict'),E=require('../src/node');
let count=0;
const game=(body,{cap=64,tick=60,more=''}={},opt)=>E.run(`game "Full" { size 640 x 360 capacity ${cap} tick ${tick} ${more} }\n${body}`,opt);
const ROPES=`object Hook { shape circle 2 fixed }
object Weight { shape circle 4 material iron }
let low = 0
fn hang(from: int, to: int) { for i in from..to { let h = spawn Hook at (i*40, 0)  let w = spawn Weight at (i*40, 30)  joint_rope(h, w, 30) } }
always { low = 0  for w in Weight { if w.y > 60 { low += 1 } } }`;
// Every weight hangs on its own rope. How many fall?
for(const [n,cap] of [[1,64],[1000,4096],[1024,4096],[1025,4096],[1100,4096],[3000,8192]])for(const tick of n===1100?[20,60,240]:[60]){
  const g=game(ROPES+` on start { hang(0, ${n}) }`,{cap,tick});
  g.step(tick);
  assert.equal(g.g('low'),0,`${g.g('low')} of ${n} weights fall at ${tick} pictures a second`);
  assert.equal(g.g('j_n'),n);assert.deepEqual(g.log,[]);count++;
}
// Two small crowds of things can have more ropes than objects: many ropes on one pair.
const MANY=`object Hook { shape circle 2 fixed }
object Weight { shape circle 4 material iron }
let h: entity
let w: entity
on start { h = spawn Hook at (0,0)  w = spawn Weight at (0,30) }`;
{ // the list runs full in the middle of the game: the world grows and nothing is lost
  const g=game(MANY+' always { if tick == 10 { for i in 0..5000 { joint_rope(h, w, 30) } } }');
  g.step(60);assert.equal(g.g('j_n'),5000,'ropes made during the game are lost');
  assert.ok(g.c.max>64,'the game did not grow');assert.deepEqual(g.log,[]);count++;
}
{ // one moment asks for far more than four times the room
  const g=game(MANY+' always { if tick == 10 { for i in 0..30000 { joint_rope(h, w, 30) } } }');
  g.step(12);assert.equal(g.g('j_n'),30000);assert.deepEqual(g.log,[]);count++;
}
{ // more than any game can hold: it says so once and goes on
  const g=game(MANY+' let n = 0 on start { for i in 0..300000 { joint_rope(h, w, 30) } } always { n += 1  joint_rope(h, w, 30) }');
  g.step(3);assert.equal(g.g('n'),3);assert.equal(g.log.length,1,'said '+g.log.length+' times');
  assert.match(g.log[0],/no room for more than [\d,]+ joints/i);count++;
}
{ // no memory to grow: the game goes on and says so, and never stops
  const g=game(MANY+' always { if tick == 10 { for i in 0..5000 { joint_rope(h, w, 30) } } }',{more:'instances 64 particles 64 fibers 4 memory 4000000'});
  g.step(30);assert.equal(g.g('tick'),30);assert.equal(g.log.length,1);assert.match(g.log[0],/joints/);count++;
}
{ // contacts: 80 balls inside 40 zones that only notice, 3,200 pairs in a game with room for 400
  const g=game(`object Zone { shape box 4000 x 400 fixed sensor  on hit Ball { met += 1 } }
object Ball { shape circle 4 fixed:false }
let met = 0
on start { for i in 0..40 { spawn Zone at (0,0) }  for i in 0..30 { spawn Ball at (i*20-300, -150) } }`.replace(' fixed:false',''),{cap:100});
  g.step(3);assert.equal(g.g('met'),1200,'a zone misses balls when the list of contacts is full');assert.deepEqual(g.log,[]);count++;
}
{ // waves: every basin takes a splash, not only the first eight
  const g=game(`object Pool { shape box 100 x 60 water }
let wet = 0
on start { for i in 0..20 { spawn Pool at (i*200, 0) } }
always { if tick == 2 { for i in 0..20 { splash_at((i*200, 0), 50) } }  wet = wv_n }`);
  g.step(5);assert.equal(g.g('wet'),20,'only '+g.g('wet')+' of 20 basins have waves');count++;
}
{ // saved and loaded, also into a game with less room
  const src=ROPES+' on start { hang(0, 1100) }',a=game(src,{cap:4096});a.step(5);
  const bytes=E.pack(a.game,a.game.first),b=game(src,{cap:4096});
  const r=E.unpack(b.game,bytes);assert.ok(r.ok,r.why);b.step(60);a.step(60);
  assert.equal(b.g('j_n'),1100);assert.equal(b.g('low'),0);assert.deepEqual(b.p('y',5),a.p('y',5));count++;
  const many=game(MANY+' on start { for i in 0..5000 { joint_rope(h, w, 30) } }');many.step(1);
  const small=game(MANY);assert.match(E.unpack(small.game,E.pack(many.game,many.game.first)).why||'',/j_n/,'a save with too many joints must be refused, not cut');count++;
}
{ // the world grows in the middle of movement, and the movement stays the same as in a roomy world
  const src=MANY+' on start { w.vx = 90 } always { if tick == 20 { for i in 0..2000 { joint_rope(h, w, 30) } } }';
  const a=game(src,{cap:64}),b=game(src,{cap:4096});a.step(50);b.step(50);
  assert.equal(a.g('j_n'),b.g('j_n'));
  const [x,y]=['x','y'].map(k=>Math.abs(a.p(k,2)-b.p(k,2)));assert.ok(x<1e-9&&y<1e-9,`growing moved the weight by ${x}, ${y}`);count++;
}
console.log(`Full lists: ${count} cases, each list makes room or says so.`);
