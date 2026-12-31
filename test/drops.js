'use strict';
// Drops against measurements and exact answers.
const assert=require('node:assert/strict');
const D=require('../film/tools/studio/drops'),{random}=require('../film/tools/studio/space');
const near=(got,want,part,name)=>assert.ok(Math.abs(got/want-1)<part,`${name}: ${got} against ${want}`);
// Slow drag in thick air must follow Stokes, 1851.
{const d=2e-5,q=D.drop([0,0,0],[0,0,0],d);for(let i=0;i<400;i++)D.fly(q,.001);
  near(-q.speed[1],(D.WATER.density-D.AIR.density)*9.81*d*d/(18*D.AIR.viscosity),.01,'Stokes fall');}
// Raindrops in still air, measured by Gunn and Kinzer, 1949. The published drag
// formulas are good to 8% here, so the check cannot ask for more.
for(const [d,v] of [[.0002,.72],[.0005,2.06],[.001,4.03],[.0015,5.41],[.002,6.49],[.003,8.06],[.004,8.83]]){
  const q=D.drop([0,0,0],[0,0,0],d);for(let i=0;i<4000;i++)D.fly(q,.002);
  near(-q.speed[1],v,.08,`Rain of ${d*1000} mm`);
}
// The same flight in large and small steps.
{const a=D.drop([0,0,0],[8,6,0],.003),b=D.drop([0,0,0],[8,6,0],.003);
  for(let i=0;i<50;i++)D.fly(a,.01);for(let i=0;i<5000;i++)D.fly(b,.0001);
  assert.ok(Math.hypot(...a.at.map((v,i)=>v-b.at[i]))<.05);}
// Trembling: Rayleigh, 1879, and fading: Lamb, 1932.
{const d=.004,q=D.drop([0,0,0],[0,0,0],d);q.y=.1;let last=q.y,cross=[],dt=2e-5;
  for(let i=1;i<20000&&cross.length<9;i++){D.fly(q,dt,{gravity:[0,0,0]});if(last>0!==q.y>0)cross.push(i*dt);last=q.y;}
  near((cross[8]-cross[0])/4,2*Math.PI*Math.sqrt(D.WATER.density*(d/2)**3/(8*D.WATER.tension)),.002,'Trembling');}
// Break-up in a sudden wind starts near Weber number 12.
{const d=.003,breaks=we=>{const s=Math.sqrt(we*D.WATER.tension/(D.AIR.density*d)),q=D.drop([0,0,0],[0,0,0],d);
    for(let i=0;i<4000;i++){D.fly(q,1e-5,{wind:[s,0,0],gravity:[0,0,0]});if(q.y>1)return true;}return false;};
  let lo=2,hi=40;for(let i=0;i<30;i++){const m=(lo+hi)/2;if(breaks(m))hi=m;else lo=m;}
  near(hi,12,.12,'Weber number at break-up');}
// Children keep mass and momentum.
{const q=D.drop([1,2,3],[20,-4,3],.004);q.y=1;q.vy=900;const all=D.burst(q,random(3)),m=v=>v.d**3;
  near(all.reduce((s,c)=>s+m(c),0),m(q),1e-9,'Mass');
  for(let k=0;k<3;k++)near(all.reduce((s,c)=>s+m(c)*c.speed[k],0),m(q)*q.speed[k],1e-9,'Momentum');}
assert.ok(!D.impact(.5,.002).splash&&D.impact(6,.003).splash);
console.log('Drops passed: fall, trembling, break-up, mass and momentum.');
