'use strict';
// The particle liquid against exact answers.
const assert=require('node:assert/strict'),{Fluid}=require('../film/tools/studio/fluid');let checks=0;
const near=(got,want,part,name)=>{checks++;assert.ok(Math.abs(got/want-1)<part,`${name}: ${got} against ${want}`);};
{// A still tank: pressure = density x gravity x depth, at every particle.
  const s=.02,f=new Fluid({step:s,speed:3,flat:true,viscosity:1,damping:.1,ramp:.5});
  for(let i=0;i<20;i++)for(let j=0;j<20;j++)f.add([(i+.5)*s,(j+.5)*s,0]);
  for(let i=-3;i<23;i++)for(let j=-3;j<30;j++)if(i<0||i>=20||j<0)f.wall([(i+.5)*s,(j+.5)*s,0]);
  f.start().advance(1.5);let e=0,low=0,n=0,top=0;
  for(let i=0;i<f.n;i++){e+=(f.p[i]-9810*(.4-f.y[i]))**2;top=Math.max(top,f.y[i]);if(f.y[i]<s){low+=f.p[i];n++;}}
  near(low/n,9810*.39,.01,'Pressure at the bottom');near(top+s/2,.4,.01,'Surface height');
  assert.ok(Math.sqrt(e/f.n)<.01*3924);checks++;}
{// Viscosity: a wave of sideways flow fades at nu k^2.
  const s=.01,L=.4,k=2*Math.PI/L,f=new Fluid({step:s,speed:.1,flat:true,viscosity:5,gravity:[0,0,0],damping:0});
  for(let i=-10;i<50;i++)for(let j=-10;j<50;j++){const y=(j+.5)*s;f.add([(i+.5)*s,y,0],[.1*Math.sin(k*y),0,0]);}
  f.start();const size=()=>{let a=0,b=0;for(let i=0;i<f.n;i++)if(f.x[i]>.05&&f.x[i]<.35&&f.y[i]>.1&&f.y[i]<.3){const q=Math.sin(k*f.y[i]);a+=f.u[i]*q;b+=q*q;}return a/b;};
  const a=size();f.advance(.1);near(Math.log(a/size())/.1,.005*k*k,.03,'Fading of shear');}
{// Flow between plates, Poiseuille.
  const s=.01,H=.2,mu=10,g=.5,want=y=>g*1000/(2*mu)*y*(H-y),f=new Fluid({step:s,speed:.3,flat:true,viscosity:mu,gravity:[g,0,0],damping:0});
  for(let i=0;i<120;i++)for(let j=-3;j<23;j++){const p=[(i+.5)*s,(j+.5)*s,0];if(j<0||j>=20)f.wall(p);else f.add(p,[want(p[1]),0,0]);}
  f.start().advance(.35);let a=0,b=0;for(let i=0;i<f.n;i++)if(f.x[i]>.5&&f.x[i]<.8){a+=f.u[i];b+=want(f.y[i]);}
  near(a,b,.02,'Flow between plates');}
{// Two free blobs collide in three dimensions. Momentum must stay exactly.
  const s=.02,f=new Fluid({step:s,speed:4,gravity:[0,0,0]});
  for(let i=0;i<8;i++)for(let j=0;j<8;j++)for(let k=0;k<8;k++){f.add([(i-10)*s,j*s,k*s],[2,0,0]);if(i<6)f.add([(i+1)*s,(j+3)*s,k*s],[-1,.5,0]);}
  f.start();const a=f.momentum();f.advance(.06);const b=f.momentum();a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-12));checks++;}
{// Collapse of a water column in a tank. Before the front hits anything, it
  // cannot beat the shallow-water limit 2 sqrt(g H) (Ritter, 1892).
  const s=.01,H=.2,f=new Fluid({step:s,speed:2*Math.sqrt(9.81*H),flat:true,damping:.03,slip:true});
  for(let i=0;i<10;i++)for(let j=0;j<20;j++)f.add([(i+.5)*s,(j+.5)*s,0]);
  for(let i=-3;i<90;i++)for(let j=-3;j<26;j++)if(i<0||j<0)f.wall([(i+.5)*s,(j+.5)*s,0]);
  f.start();const e=()=>{let k=0;for(let i=0;i<f.n;i++)k+=.5*(f.u[i]**2+f.v[i]**2)+9.81*f.y[i];return k;};
  const e0=e();f.advance(.15);const x=Math.max(...f.x.slice(0,f.n));f.advance(.05);const v=(Math.max(...f.x.slice(0,f.n))-x)/.05;
  assert.ok(v<1.05*2*Math.sqrt(9.81*H)&&v>.6*Math.sqrt(2*9.81*H),'Front speed '+v);assert.ok(e()<=e0*1.002,'Energy must not grow: '+e()/e0);checks+=2;}
console.log(checks+' fluid answers match.');
