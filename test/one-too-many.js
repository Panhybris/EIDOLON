'use strict';
// One too many never takes the place of another. Before, person 33 got the number of
// person 32 without a word, and two people shared one body. The same happened to crowds,
// actors, agents, and to walkers and boxes in 3D.
const assert=require('node:assert/strict'),E=require('../src/node');
let count=0;
const game=(body,{cap=64,tick=60,more=''}={})=>E.run(`game "Many" { size 640 x 360 capacity ${cap} tick ${tick} ${more} }\n${body}`);
// Each list: how one is made, what is read back of number i, and its size before this repair.
const LISTS={
  people:{was:32,make:'human_create(1.5+i*0.0001, 50+i*0.01, 0.2, 0.5, 30, 0, i)',read:'human_total_mass(id)',want:'50+i*0.01'},
  crowd:{was:512,make:'crowd_spawn(i, 0, 0.3, 2)',read:'crowd_x(id)',want:'i'},
  actors:{was:32,make:'gp_actor_spawn(100+i, 10, 0)',read:'gp_actor_hp(id)',want:'100+i'},
  agents:{was:32,make:'nav_agent_spawn(i, 0, 0, 0, 10, 0.3, 5)',read:'nav_agent_x(id)',want:'i'},
  walkers:{was:32,make:'g3d_char_spawn(i, 0, 0, 0.3, 1.8)',read:'g3d_char_x(id)',want:'i'},
};
const BODY=(l,n,when)=>`let bad = 0
let first: int = -1
let last: int = -1
fn fill() { for i in 0..${n} { let id = ${l.make}  if i == 0 { first = id }  last = id  if id != i { bad += 1 } } }
fn check() { bad = 0  for i in 0..${n} { let id = i  if abs(${l.read} - (${l.want})) > 0.000001 { bad += 1 } } }
${when===0?'on start { fill() check() }':`always { if tick == ${when} { fill() }  if tick == ${when} + 2 { check() } }`}`;
for(const [name,l] of Object.entries(LISTS)){
  // just below the old limit, at it, one over, and far over. At the start, and in the middle of play.
  for(const n of [1,l.was-1,l.was,l.was+1,l.was*4])for(const when of [0,10])for(const cap of [64,4096]){
    const g=game(BODY(l,n,when),{cap});g.step(15);
    assert.equal(g.g('last'),n-1,`${name}: number ${n} got the place of another (capacity ${cap}, tick ${when})`);
    assert.equal(g.g('bad'),0,`${name}: ${g.g('bad')} of ${n} lost what was theirs`);
    assert.deepEqual(g.log,[]);count++;
  }
  // No memory to grow: it says so once, the game goes on, and the ones that fit keep what is theirs.
  // The rest all get the number after the last one. That spare place is nobody's.
  const g=game(`let n: int = 0
let low = 0
let keep = 0
on start { for i in 0..3000 { n = ${l.make} }  for i in 0..n { let id = i  if abs(${l.read} - (${l.want})) > 0.000001 { keep += 1 } } }
always { low += 1 }`,{more:'instances 64 particles 64 fibers 4 memory 2900000'});
  g.step(5);
  assert.equal(g.g('low'),5,name+': the game stopped');
  assert.ok(g.g('n')>=l.was&&g.g('n')<3000,`${name}: ${g.g('n')} fit, so a full list was not tested`);
  assert.equal(g.g('keep'),0,name+': one too many wrote over another');
  assert.equal(g.log.length,1,name+' said '+g.log.length+' times');assert.match(g.log[0],/no room for more/);count++;
}
{ // a wall made after 256 others stops a walker, and a ray
  const g=game(`let w: int = 0
let hit = 0
on start {
  g3d_add_box(0, -1, 0, 50, 1, 50, 1, 1)
  for i in 0..300 { g3d_add_box(1000+i*3, 0, 0, 1, 1, 1, 1, 1) }
  g3d_add_box(0, 1, -4, 5, 2, 0.5, 1, 1)
  w = g3d_char_spawn(0, 0.1, 0, 0.3, 1.8)
  hit = g3d_raycast(0, 1, 0, 0, 0, -1, 50, 1)
}
always { g3d_char_step(w, 0, -1, false, false, false, dt, 1) }
let z = 0
always { z = g3d_char_z(w) }`);
  g.step(240);
  assert.ok(Math.abs(g.g('z')+3.2)<0.01,'the walker went through wall 302 and stands at '+g.g('z'));
  assert.ok(Math.abs(g.g('hit')-3.5)<1e-6,'the ray went through the wall: '+g.g('hit'));count++;
}
{ // an agent does not see through wall 129
  const g=game(`let sees = true
on start {
  nav_init(-24, -24, 1, 48, 48)
  for i in 0..200 { nav_bake_box(1000, 50, 1000+i, 0.1, 0.1, 0.1, 0) }
  nav_bake_box(0, 1, 3, 5, 2, 0.5, 0)
  sees = nav_los(0, 1, 0, 0, 1, 8)
}`);
  g.step(2);assert.equal(!!g.g('sees'),false,'an agent sees through the wall');count++;
}
// A world that grew for many is saved. A fresh, small game loads it: the world grows again and nobody is lost.
for(const [name,l] of Object.entries(LISTS)){
  const n=l.was*12,src=does=>`game "Many" { size 640 x 360 capacity 64 }
let bad: int = -1
fn fill() { for i in 0..${n} { let id = ${l.make} } }
fn check() { bad = 0  for i in 0..${n} { let id = i  if abs(${l.read} - (${l.want})) > 0.000001 { bad += 1 } } }
always { ${does} }`,make=src('if tick == 3 { fill() }  if tick == 6 { save "many" }'),take=src('if tick == 3 { load "many" }  if tick == 12 { check() }');
  const store=E.memoryStore(),opt={store};
  const a=E.run(make,opt);a.step(8);
  assert.ok(a.game.c.max>64,name+': the world did not grow, so nothing was tested');
  const b=E.run(take,opt);b.step(20);
  assert.equal(b.g('bad'),0,`${name}: ${b.g('bad')} of ${n} are wrong after loading`);assert.deepEqual(b.log,[]);count++;
  // Handed straight to a game without the room, the save is refused and not cut.
  const small=E.run(take);
  assert.match(E.unpack(small.game,E.pack(a.game,a.game.first)).why||'',/exceeds the new capacity/,name+': a save that does not fit was cut');count++;
}
console.log(`One too many: ${count} cases, everybody keeps their own place.`);
