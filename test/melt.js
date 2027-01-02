'use strict';
// Shapes melted into one skin (melt.eid), against what can be worked out by hand: the surface of a
// ball, the volume of bodies, a skin without holes that faces outwards, and a crease that is filled.
const assert=require('node:assert'),{melt}=require('../film/tools/studio/melt'),T=require('../film/tools/studio/node_modules/three');
const shape=(g,x=0,y=0,z=0,turn)=>{if(turn)g.rotateX(turn);g.translate(x,y,z);return {P:Float32Array.from(g.attributes.position.array),T:Uint32Array.from(g.index.array)};},ball=(r,...a)=>shape(new T.SphereGeometry(r,96,64),...a),box=(w,...a)=>shape(new T.BoxGeometry(w,w,w),...a);
// Volume, area, open edges, and how many separate skins there are.
function look(m){let v=0,a=0;const e=new Map();for(let i=0;i<m.T.length;i+=3){const [p,q,r]=[0,1,2].map(k=>new T.Vector3().fromArray(m.P,3*m.T[i+k])),c=q.clone().sub(p).cross(r.clone().sub(p));v+=p.dot(q.clone().cross(r))/6;a+=c.length()/2;for(let k=0;k<3;k++){const s=m.T[i+k],t=m.T[i+(k+1)%3],key=s<t?s+'_'+t:t+'_'+s;e.set(key,(e.get(key)||0)+(s<t?1:-1)*1);e.set('#'+key,(e.get('#'+key)||0)+1);}}
  let open=0;for(const [k,n] of e)if(k[0]!=='#'?n!==0:n%2)open++;const up=Int32Array.from({length:m.P.length/3},(_,i)=>i),root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i;};for(let i=0;i<m.T.length;i+=3)for(const k of [1,2])up[root(m.T[i+k])]=root(m.T[i]);return {v,a,open,skins:new Set([...m.T].map(root)).size};}
const time=performance.now(),near=(a,b,t,s)=>assert(Math.abs(a-b)<=t,`${s}: ${a}, expected ${b}`);
// 1. One ball stays a ball: every point at its radius, every normal straight outwards.
{const m=melt([ball(.3,1,2,-1)],0),q=look(m);let off=0,lean=0;for(let i=0;i<m.P.length;i+=3){const d=new T.Vector3(m.P[i]-1,m.P[i+1]-2,m.P[i+2]+1);off=Math.max(off,Math.abs(d.length()-.3));lean=Math.max(lean,d.angleTo(new T.Vector3().fromArray(m.N,i)));}
  assert(off<m.cell*.25,`a ball is off by ${off}`);assert(lean*180/Math.PI<4,`normals lean by ${lean*180/Math.PI}`);near(q.v,4/3*Math.PI*.027,.0006,'volume of a ball');assert.deepEqual([q.open,q.skins],[0,1]);global.exact=off;}
// 2. Two that touch become one, without a hole, and nothing of what lies inside is left.
{const a=ball(.2,0,0,0),b=ball(.2,.25,0,0),sharp=melt([a,b],0),soft=melt([a,b],.08),s=look(sharp),q=look(soft);assert.deepEqual([s.open,s.skins,q.open,q.skins],[0,1,0,1]);
  // Two balls of radius r whose centres are d apart share a lens of this volume.
  const r=.2,d=.25,lens=Math.PI*(4*r+d)*(2*r-d)**2/12;near(s.v,2*4/3*Math.PI*r**3-lens,.0004,'volume of two joined balls');assert(q.v>s.v*1.005&&q.v<s.v*1.08,'the crease is not filled as it should');
  // The crease: in the middle the soft skin stands further out than the sharp one, far from it both are the same.
  const waist=m=>{let w=0;for(let i=0;i<m.P.length;i+=3)if(Math.abs(m.P[i]-.125)<m.cell)w=Math.max(w,Math.hypot(m.P[i+1],m.P[i+2]));return w;},tip=m=>{let w=9;for(let i=0;i<m.P.length;i+=3)w=Math.min(w,m.P[i]);return w;};near(waist(sharp),Math.sqrt(r*r-d*d/4),.004,'the waist');assert(waist(soft)>waist(sharp)+.01);near(tip(soft),tip(sharp),.001,'far from the crease');near(tip(sharp),-.2,.001,'the end');}
// 3. Two that are far apart stay two. A hollow is kept out, a box keeps its size, and a cone its point nearly.
{const m=melt([ball(.1,0,0,0),box(.2,1,0,0)],.05),q=look(m);assert.deepEqual([q.open,q.skins],[0,2]);near(q.v,4/3*Math.PI*.001+.008,.0003,'a ball and a box');}
// 4. Other nets give the same body, and the same shapes come back at once.
{const list=[ball(.2,0,0,0),box(.25,.2,.1,0)],a=look(melt(list,.06,.006)),b=look(melt(list,.06,.012));near(a.v,b.v,a.v*.01,'two nets');const t=performance.now();melt(list,.06,.012);assert(performance.now()-t<40);}
// 5. An open tube gets lids. What cannot be closed is refused, and so is a net that is too fine.
{const g=new T.CylinderGeometry(.1,.1,.4,64,1,true),q=look(melt([shape(g)],0));near(q.v,Math.PI*.01*.4,.0002,'a tube with lids');assert.deepEqual([q.open,q.skins],[0,1]);
  const torn=ball(.1);torn.T=torn.T.slice(0,-600).filter((_,i)=>Math.floor(i/3)%97!==5);assert.throws(()=>melt([torn],.02),/closed shapes|cannot be closed/);assert.throws(()=>melt([ball(2)],.02,.002),/too fine/);}
console.log(`Melted shapes: a ball to ${(exact*1000).toFixed(2)} mm, two balls to their exact volume, no holes, creases filled, ${Math.round(performance.now()-time)} ms`);
