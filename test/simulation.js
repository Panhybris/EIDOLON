'use strict';
const assert=require('node:assert/strict'),E=require('../src/node');
const run=(src,opt)=>E.run('game "Sim" { capacity 64 }\n'+src,{seed:1234,...opt});
for(const action of ['save','load']){
  const store=E.memoryStore();
  const g=run('fn view() { '+action+' "slot" }',{store,schedule:{presentation:{tasks:['view']}}});
  assert.throws(()=>g.renderAt(1),/presentation/);
  g.step();
  assert.deepEqual(store.names('Sim'),[]);
  assert.deepEqual(g.log,[]);
}
const files=new Map();
const writer=run('fn view() { write_text("output","oops") }',{files,schedule:{presentation:{tasks:['view']}}});
assert.throws(()=>writer.renderAt(1),/presentation/);
assert.equal(files.size,0);
const rewards=`let loot:num=0
let damage:num=0
always {
  loot=random_gameplay()
  damage=random()
}`;
const a=run(rewards);
const b=run(rewards.replace('loot=random_gameplay()',`let a=random_world()
  let b=random_idle()
  let c=random_camera()
  let d=random_particles()
  loot=random_gameplay()`));
for(let i=0;i<6;i++) {
  a.step();b.step();
  for(const name of ['loot','damage'])assert.equal(a.g(name),b.g(name));
}
assert.equal(new Set(['seed','seed_world','seed_idle','seed_camera','seed_particles'].map(n=>b.g(n))).size,5);
const save=E.pack(b.game,b.game.first);
const next=run(rewards);
assert.ok(E.unpack(next.game,save).ok);
for(const name of ['seed','seed_world','seed_idle','seed_camera','seed_particles'])assert.equal(b.g(name),next.g(name));
b.step();next.step();assert.equal(b.g('damage'),next.g('damage'));
assert.throws(()=>run('fn f() needs {} { let a=random_idle() }'),/random/);
const human=run(`use "human"
let person:int=0
let observed:num=0
on start { person=human_create(1.78,76.0,0.16,0.65,29.0,0.0,42) }
always {
  human_physio_step(person,dt,0.18)
  let eye=human_saccade_step(person,0.1,0.2,dt)
  observed=hm_time[person]
}`);
human.step(60);
assert.ok(Math.abs(human.g('observed')-1)<1e-12);
const src=`let score:int=0
fn read_input() { score=1 }
fn award() { score+=2 }
fn boost() { score+=4 }
fn animate() { score*=3 }
fn view() { score+=10 log score }
fn mix_time(t:Tick) -> int { return raw_value(t) }`;
const schedule={input:{tasks:['read_input']},simulation:{tasks:['award','boost']},animation:{tasks:['animate']},presentation:{tasks:['view']}};
assert.throws(()=>run(src,{schedule}),/simulation.*score.*award.*boost/);
schedule.simulation.reductions={score:'sum'};
const game=run(src,{schedule});
game.step();
assert.equal(game.g('score'),21);
game.renderAt(2);game.renderAt(2);
assert.equal(game.g('score'),21);
assert.deepEqual(game.log,['31','31']);
assert.throws(()=>run(src+'\non start { log mix_time(AudioSample(1)) }'),/Tick/);
assert.throws(()=>run(src,{schedule:{bad:{tasks:[]}}}),/stage/);
const queue=run('let pressed:int=0 on press a { pressed+=1 }');
queue.queueKey(2,'a',false);
queue.queueKey(2,'a',true);
queue.step();assert.equal(queue.g('pressed'),0);
queue.step();assert.equal(queue.g('pressed'),1);
assert.deepEqual(run('on start { log raw_value(wall_ticks(WallTime(1.09),60)) log raw_value(render_samples(RenderTime(0.5),48000)) }').log,['65','24000']);
console.log('Scheduled writes, presentation isolation, human time and saved stream isolation passed.');
