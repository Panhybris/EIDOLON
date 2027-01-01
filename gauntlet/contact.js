'use strict';
// Does anything pass through anything? This is the first part of the contact
// meter that gauntlet/PROMPT.md asks for. It shoots small, thin and fast things
// at thin walls in every physics EIDOLON has, and counts what really crossed:
// a shot counts only while it is below the wall and well inside its edges.
// Run: node gauntlet/contact.js
// "holds" cases must stay at 0, or this ends with an error. "open" cases are
// known faults. When one reaches 0, change its word to "holds" so it stays there.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process');
const SHOTS=100,studio=path.join(__dirname,'../film/tools/studio');

// Flat physics, lib/physics.eid. Sizes in points, speeds in points a second.
function flat({shape,wall,speed,metre=16,grazing=0}) {
  const E=require('../src/node'),across=grazing?speed:0,down=grazing?speed/10:speed;
  const game=E.run(`game "Shots" { size 640 x 360 metre ${metre} capacity 4096 }
object Wall { shape box 60000 x ${wall} fixed }
object Shot { shape ${shape} density 7800 }
array seen: int[4200]
let through = 0
on start {
  spawn Wall at (0,0)
  for i in 0..${SHOTS} {
    let c = spawn Shot at (i*400-20000, -400 - random(0,300))
    c.angle = random(0,6.283)
    c.spin = random(-20,20)
    c.vx = ${across} * (if i < ${SHOTS/2} then 1 else -1)
    c.vy = ${down}
  }
}
always {
  let k = 0
  for c in Shot { if c.y > ${wall/2+2} and abs(c.x) < 29000 and seen[k] == 0 { seen[k] = 1  through += 1 }  k += 1 }
}`);
  game.step(Math.min(240,Math.ceil(60*900/down)+30));
  return [game.g('through'),SHOTS];
}
// A ball falls on a floor of the given width. Nothing warns when a floor is too wide to be felt.
function floor({wide,capacity}) {
  const E=require('../src/node');
  const game=E.run(`game "Floor" { size 640 x 360 capacity ${capacity} }
object Floor { shape box ${wide} x 20 fixed }
object Ball { shape circle 10 material iron }
let y = 0
on start { spawn Floor at (0,0)  spawn Ball at (0,-300) }
always { for c in Ball { y = c.y } }`);
  game.step(240);
  return [game.g('y')>0?1:0,1];
}
// Solid things, lib/solid.eid. Metres. A wall of 2 mm, 40 shots a run.
function solid({make,speed}) {
  const E=require('../src/node'),n=40;
  const game=E.run(`game "Shots" { size 640 x 360 capacity 64 }
use "solid"
let through = 0
array who: int[64]
array seen: int[64]
on start {
  let wall = solid_box(200,0.002,200,100)
  solid_put(wall,0,0,0)
  solid_hold(wall)
  for i in 0..${n} {
    let c = ${make}
    solid_put(c,(i % 8)*2-8,0.5+random(0,0.3),(i / 8)*2-8)
    solid_turn(c,random(-1,1),random(-1,1),random(-1,1),random(0,3.1))
    solid_speed(c,0,${-speed},0)
    solid_spin(c,random(-20,20),random(-20,20),random(-20,20))
    who[i] = c
  }
}
always {
  for i in 0..${n} { let p = solid_where(who[i])  if p.y < -0.05 and abs(p.x) < 99 and abs(p.z) < 99 and seen[i] == 0 { seen[i] = 1  through += 1 } }
}`);
  game.step(60);
  return [game.g('through'),n];
}
// Film bodies, made by the same function that builds a film, so a repair there
// shows here. Drops from 1 to 20 m onto a steel sheet of 2 mm.
async function film({half,round,spin=0}) {
  const R=require(path.join(studio,'node_modules/@dimforge/rapier3d-compat')),{world,body:make}=require(path.join(studio,'forces'));
  await R.init({});
  let through=0,n=0;
  for(const high of [1,3,5,10,20])for(let k=0;k<10;k++) {
    const w=world(R,24),wall=w.createRigidBody(R.RigidBodyDesc.fixed());
    w.createCollider(R.ColliderDesc.cuboid(10,.001,10).setFriction(.5).setRestitution(.2),wall);
    const body=w.createRigidBody(make(R,7800).setTranslation(.01*k,high+k*.0137,0)
      .setRotation({x:Math.sin(k*.13),y:0,z:0,w:Math.cos(k*.13)}).setAngvel({x:spin,y:0,z:spin*.3}));
    const shape=round?R.ColliderDesc.ball(round):R.ColliderDesc.cuboid(...half);
    w.createCollider(shape.setDensity(7800).setFriction(.5).setRestitution(.2),body);
    const steps=Math.round((Math.sqrt(2*high/9.81)+.8)/w.timestep);
    for(let i=0;i<steps;i++){w.step();const p=body.translation();if(p.y<-.031){through+=Math.abs(p.x)<9&&Math.abs(p.z)<9;break;}}
    n++;w.free();
  }
  return [through,n];
}
const coin='box 25 x 2',rod='solid_rod(0.005,0.29,0.18)',disc='solid_drum(0.0125,0.002,0.0075)',brick='solid_box(0.215,0.065,0.1025,2.3)';
const CASES=[
  ['flat games','bullet 6x2 points, wall of 16 points, 3,000 points/s','holds',flat,{shape:'box 6 x 2',wall:16,speed:3000}],
  ['flat games','the same, grazing','holds',flat,{shape:'box 6 x 2',wall:16,speed:3000,grazing:1}],
  ['flat games','bullet 6x2 points, wall of 4 points, 3,000 points/s','holds',flat,{shape:'box 6 x 2',wall:4,speed:3000}],
  ['flat games','the same, grazing','open',flat,{shape:'box 6 x 2',wall:4,speed:3000,grazing:1}],
  ['flat games','the same, grazing, 10,000 points/s','open',flat,{shape:'box 6 x 2',wall:4,speed:10000,grazing:1}],
  ['flat games','ball 20 mm, 2 mm wall, 20 m/s','holds',flat,{shape:'circle 10',wall:2,speed:20000,metre:1000}],
  ['flat games','coin 25x2 mm, 2 mm wall, 5 m/s','open',flat,{shape:coin,wall:2,speed:5000,metre:1000}],
  ['flat games','floor 20,000 points wide, capacity 4096','holds',floor,{wide:20000,capacity:4096}],
  ['flat games','floor 20,000 points wide, capacity 64','holds',floor,{wide:20000,capacity:64}],
  ['3D solids','ball 20 mm, 2 mm wall, 1,000 m/s','holds',solid,{make:'solid_ball(0.01,0.03)',speed:1000}],
  ['3D solids','brick, 2 mm wall, 1,000 m/s','holds',solid,{make:brick,speed:1000}],
  ['3D solids','coin 25x2 mm, 2 mm wall, 100 m/s','holds',solid,{make:disc,speed:100}],
  ['3D solids','coin 25x2 mm, 2 mm wall, 1,000 m/s','open',solid,{make:disc,speed:1000}],
  ['3D solids','rod 30x1 cm, 2 mm wall, 100 m/s','open',solid,{make:rod,speed:100}],
  ['films','dropped coin 25x2 mm','holds',film,{half:[.0125,.001,.0125]}],
  ['films','the same coin, spinning 40 rad/s','holds',film,{half:[.0125,.001,.0125],spin:40}],
  ['films','dropped rod 30x1 cm','holds',film,{half:[.15,.005,.005]}],
  ['films','the same rod, spinning 40 rad/s','holds',film,{half:[.15,.005,.005],spin:40}],
  ['films','dropped ball 20 mm','holds',film,{round:.01}],
];
const one=process.argv.indexOf('--case');
if(one>0) {
  const [,,,run,with_]=CASES[+process.argv[one+1]];
  Promise.resolve(run(with_)).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exit(1);});
} else {
  const films=fs.existsSync(path.join(studio,'node_modules/@dimforge/rapier3d-compat')),found=[],todo=CASES.map((c,i)=>i).filter(i=>films||CASES[i][0]!=='films');
  const next=()=>{
    const i=todo.shift();if(i===undefined)return Promise.resolve();
    return new Promise(done=>{
      const p=spawn(process.execPath,[__filename,'--case',String(i)],{windowsHide:true});let out='',err='';
      p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);
      p.on('close',code=>{found[i]=code?{error:err.trim().split('\n').at(-1)}:JSON.parse(out);done();});
    }).then(next);
  };
  const cores=Math.max(1,Math.min(4,require('node:os').cpus().length-1));
  Promise.all(Array.from({length:cores},next)).then(()=>{
    let worse=0,open=0,held=0,better=0;
    CASES.forEach(([where,what,word],i)=>{
      const r=found[i];if(!r)return;
      const bad=r.error||word==='holds'&&r[0]>0;
      worse+=!!bad;held+=!bad&&word==='holds';if(!bad&&word==='open')r[0]?open++:better++;
      console.log(`${where.padEnd(11)} ${what.padEnd(58)} ${r.error?'could not run: '+r.error:`${String(r[0]).padStart(3)} of ${String(r[1]).padEnd(3)} through  ${bad?'GOT WORSE':word==='open'&&!r[0]?'now 0, change it to "holds"':word}`}`);
    });
    if(!films)console.log('films       left out. Run npm ci --ignore-scripts --prefix film/tools/studio first.');
    console.log(`Contact: ${held} cases hold, ${open} known faults are open${better?`, ${better} can be moved to "holds"`:''}${worse?`, ${worse} got worse`:''}.`);
    if(worse)process.exitCode=1;
  });
}
