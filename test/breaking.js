'use strict';
// Stress, strength and falling debris against textbook answers.
const assert=require('node:assert/strict'),R=require('../film/tools/studio/node_modules/@dimforge/rapier3d-compat');
const {STUFF,grid,masonry,Standing}=require('../film/tools/studio/breaking'),forces=require('../film/tools/studio/forces');
let checks=0;const near=(got,want,part,name)=>{checks++;if(process.argv.includes('-v'))console.log(name,got,want);assert.ok(Math.abs(got/want-1)<part,`${name}: ${got} against ${want}`);};
const c=STUFF.concrete,I=.1**4/12;
{// Timoshenko beam: bending plus shear.
  const s=grid([2,.1,.1],[40,1,1],c).hold(0),f=new Float64Array(s.x.length),L=1.95;f[6*39+1]=-100;s.solve(f);
  near(-s.x[6*39+1],100*L**3/(3*c.young*I)+100*L/(5/6*c.young/(2*(1+c.poisson))*.01),.002,'Tip of a loaded beam');}
{const s=grid([.1,3,.1],[1,30,1],c).hold(29);s.solve(s.weight());near(s.strain(s.bonds[28]).pull,2400*9.81*2.9,1e-6,'Stress in a hanging column');}
{// The beam must snap at the force where the top fibre reaches the strength, and at the wall.
  const snaps=F=>{const s=grid([2,.2,.1],[20,1,1],c).hold(0),f=new Float64Array(s.x.length);f[6*19+1]=-F;s.fail(f);return s;};
  let a=1,b=1e5;for(let i=0;i<40;i++){const m=(a+b)/2;if(snaps(m).bonds.some(q=>!q.whole))b=m;else a=m;}
  near(b,c.tension*.1*.2**2/6/1.85,1e-4,'Force that snaps a beam');assert.ok(!snaps(b*1.01).bonds[0].whole);checks++;}
{// A block many cells high. The method itself settles 3 to 4% too soft here,
  // at 20, 40 and 80 cells alike, so this checks its known accuracy.
  const s=grid([2,.4,.1],[40,8,1],c),f=new Float64Array(s.x.length);for(let j=0;j<8;j++){s.hold(s.id(0,j,0));f[6*s.id(39,j,0)+1]=-100/8;}
  s.solve(f);near(-s.x[6*s.id(39,4,0)+1],100*1.95**3/(3*c.young*.1*.4**3/12)+100*1.95/(5/6*c.young/2.4*.04),.045,'Tip of a deep beam');}
(async()=>{
  await R.init();
  function hit(speed,mass,stuff,bond){
    const w=forces.world(R,60);w.createCollider(R.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0).setFriction(.6));
    const s=masonry([0,0,0],[2.4,1.5,.115],.24,.075,stuff,bond),wall=new Standing(R,w,s),r=.12;
    const ball=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.9,.4).setLinvel(0,0,-speed).setCcdEnabled(true));w.createCollider(R.ColliderDesc.ball(r).setMass(mass).setRestitution(.1),ball);
    const kick=()=>{let z=0;w.forEachRigidBody(b=>{if(b.isDynamic())z+=b.mass()*b.linvel().z;});return z;};
    let first=null;for(let i=0;i<1920*1.2;i++){const n=wall.broken,m=kick();wall.step();if(first===null&&wall.broken>n)first=kick()/m;}
    const heavy=wall.groups.reduce((q,g)=>q+(g.held?g.ids.reduce((a,i)=>a+s.cells[i].volume*stuff.density,0):g.body.mass()),0);
    const low=Math.min(...s.cells.map((_,i)=>wall.pose(i).at[1]));
    const out={broken:wall.broken,parts:wall.groups.length,mass:heavy,first,ball:ball.linvel().z,low,solves:wall.solves,far:Math.max(...s.cells.map((_,i)=>Math.abs(wall.pose(i).at[2])))};w.free();return out;
  }
  const soft=hit(.02,1,STUFF.brick,STUFF.mortar),hard=hit(9,40,STUFF.brick,STUFF.mortar),steel=hit(9,40,STUFF.steel,STUFF.steel);
  if(process.argv.includes('-v'))console.log(soft,hard,steel);
  assert.equal(soft.broken,0,'A gentle touch must not crack a wall');assert.ok(hard.broken>10&&hard.parts>3,'A heavy ball must break the wall');assert.equal(steel.broken,0,'The same blow must not break steel');checks+=3;
  near(hard.mass,2.4*1.5*.115*1900,1e-5,'Mass of all parts');
  assert.ok(hard.low>0,'Debris must not sink into the floor: '+hard.low);checks++;
  // The blow goes into the debris. Bricks still held by the ground take a share.
  assert.ok(hard.first>.3&&hard.first<=1.0001,'Momentum after the blow: '+hard.first);checks++;
  console.log(checks+' breaking answers match.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
