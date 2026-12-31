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
{// A sudden pull on the end of a long bar. The stress wave that runs off has the
  // stress density x sound speed x pulling speed (Saint-Venant), so the bar must
  // tear at exactly one speed.
  const sound=Math.sqrt(c.young/c.density),tears=v=>grid([8,.1,.1],[400,1,1],c).blow([...Array(400).keys()],[{i:0,push:[-1,0,0],share:1,speed:v,mass:1e9,give:0}])>0;
  let a=0,b=5;for(let i=0;i<20;i++){const m=(a+b)/2;if(tears(m))b=m;else a=m;}
  near(b,c.tension/(c.density*sound),.02,'Speed that tears a bar');}
{// Real walls: the faster the blow, the smaller the damaged spot.
  const s=masonry([0,0,0],[2.4,1.65,.115],.24,.075,STUFF.brick,STUFF.mortar),i=130,all=[...s.cells.keys()];
  const spot=v=>{for(const b of s.bonds)b.whole=true;const k=4/3*15.5e9*.4,n=s.blow(all,[{i,push:[0,0,-1],share:1,speed:v,mass:135,give:(1.25*135*v*v/k)**.8/(135*v*v)}]);
    return [n,Math.max(0,...s.bonds.filter(b=>!b.whole).map(b=>Math.hypot(...b.at.map((x,k)=>x-s.cells[i].at[k]))))];};
  const [none]=spot(.02),[slow,wide]=spot(1),[fast,narrow]=spot(25);if(process.argv.includes('-v'))console.log({slow,wide,fast,narrow});
  assert.equal(none,0,'A nudge must not crack the wall');assert.ok(fast>0&&fast<slow&&narrow<wide,'A faster blow must break a smaller spot');checks+=2;}
{// A loose brick bends under a blow. Exact answers for a beam that floats.
  const size=[.24,.075,.115],L=size[0],A=size[1]*size[2],cell={size,volume:L*A,group:{ids:[0],held:false}},w=Object.create(Standing.prototype);w.s={stuff:STUFF.brick,cells:[cell]};
  const run=hits=>w.judge({i:0,c:null,long:L,A,hits:hits.map(([x,f])=>({press:0,spots:[{at:[x,.0375,0],force:[0,f,0]}]}))}),full=1.29*2e6*A*size[1]/6;
  near(run([[0,1e4]]).use,1e4*L/8/full,1e-9,'Brick struck in the middle');const e=run([[L/2,1e4]]);near(e.use,1e4*L*4/27/full,1e-9,'Brick struck at its end');near(e.snap.at[0],L/6,1e-9,'It snaps a third of the way along');
  near(run([[0,-1e4],[.1,5e3],[-.1,5e3]]).use,1e4*.2/4/full,1e-9,'Brick pressed on two supports');
}
{// Pieces must fill the block exactly and look like broken rock: 556 real ones
  // had 6.63 faces and 8.93 corners on average (Domokos and others, 2020).
  const S=require('../film/tools/studio/shards'),rand=require('../film/tools/studio/space').random(5),size=[.24,.075,.115];let f=0,c=0,n=0;
  for(let i=0;i<300;i++){
    const r=S.shatter(S.box(size),{area:.08,hit:[.1*(rand()-.5),0,.05],rand});let v=0;
    for(const p of r.parts){n++;f+=p.faces.length;const k=S.corners(p).length;c+=k;v+=p.volume;assert.equal(k-p.faces.reduce((q,e)=>q+e.length,0)/2+p.faces.length,2,'A piece must be closed');}
    assert.ok(Math.abs(v/(size[0]*size[1]*size[2])-1)<1e-12&&(r.area>=.08||r.parts.length===24),'Pieces must fill the block');
  }
  checks+=2;near(f/n,6.63,.12,'Faces of a piece');near(c/n,8.93,.12,'Corners of a piece');
  const warp=S.roughness(size,3);let v=0;for(const p of S.shatter(S.box(size),{area:.08,rand}).parts){const {points:q}=S.skin(p,warp);for(let k=0;k<q.length;k+=9)v+=(q[k]*(q[k+4]*q[k+8]-q[k+5]*q[k+7])+q[k+1]*(q[k+5]*q[k+6]-q[k+3]*q[k+8])+q[k+2]*(q[k+3]*q[k+7]-q[k+4]*q[k+6]))/6;}
  near(v,size[0]*size[1]*size[2],2e-3,'Volume with rough faces');
}
(async()=>{
  await R.init();
  // Mass, momentum and spin of everything that moves.
  const sums=w=>{const o=new Float64Array(7);w.forEachRigidBody(b=>{if(!b.isDynamic())return;const m=b.mass(),v=b.linvel(),p=b.worldCom(),a=b.angvel(),q=b.rotation(),I=b.principalInertia(),t=b.principalInertiaLocalFrame();
    const T=require('../film/tools/studio/node_modules/three'),f=new T.Quaternion(q.x,q.y,q.z,q.w).multiply(new T.Quaternion(t.x,t.y,t.z,t.w)),s=new T.Vector3(a.x,a.y,a.z).applyQuaternion(f.clone().invert()).multiply(new T.Vector3(I.x,I.y,I.z)).applyQuaternion(f);
    [m,m*v.x,m*v.y,m*v.z,m*(p.y*v.z-p.z*v.y)+s.x,m*(p.z*v.x-p.x*v.z)+s.y,m*(p.x*v.y-p.y*v.x)+s.z].forEach((e,i)=>o[i]+=e);});return o;};
  // One brick falls on a stone floor, tilted. Spin is measured against the
  // momentum times the length of the brick.
  function drop(height,stuff,tilt=.6){
    const w=forces.world(R,60);w.createCollider(R.ColliderDesc.cuboid(5,.5,5).setTranslation(0,-.5,0).setFriction(.6));
    const s=grid([.24,.075,.115],[1,1,1],stuff,[0,height+.13,0]),one=new Standing(R,w,s),b=one.groups[0].body;b.setRotation({x:0,y:0,z:Math.sin(tilt),w:Math.cos(tilt)},true);if(tilt)b.setAngvel({x:1,y:2,z:3},true);
    let kept=0;const crack=one.shatter;one.shatter=function(){const a=sums(w);crack.call(this);const b=sums(w);kept=Math.max(kept,...a.map((v,i)=>Math.abs(v-b[i])/(i?Math.hypot(a[1],a[2],a[3])*(i<4?1:.24):a[0])));};
    for(let i=0;i<1920*(1+Math.sqrt(height));i++)one.step();
    const parts=one.chunks.filter(c=>!c.gone),low=Math.min(1,...parts.map(c=>c.body.translation().y)),mass=parts.reduce((q,c)=>q+c.body.mass(),0);w.free();return {crushed:one.crushed,parts:parts.length,kept,low,mass};
  }
  const flat=drop(1,STUFF.brick,0),tap=drop(.05,STUFF.brick),fall=drop(4,STUFF.brick),beam=drop(4,STUFF.steel);if(process.argv.includes('-v'))console.log(tap,fall,beam);
  assert.equal(flat.crushed,0,'A brick that lands flat from 1 m must stay whole');checks++;
  assert.equal(tap.crushed,0,'A brick dropped 5 cm must stay whole');assert.ok(fall.parts>1,'A brick dropped 4 m must break');assert.equal(beam.crushed,0,'Steel must not shatter');
  assert.ok(fall.kept<1e-4,'Mass, momentum and spin must survive the crack: '+fall.kept);assert.ok(fall.low>0,'Pieces must stay above the floor');near(fall.mass,.24*.075*.115*1900,1e-5,'Mass of the pieces');checks+=5;
  function hit(speed,mass,stuff,bond,seconds=1.2,r=.12){
    const w=forces.world(R,60);w.createCollider(R.ColliderDesc.cuboid(20,.5,20).setTranslation(0,-.5,0).setFriction(.6));
    const s=masonry([0,0,0],[2.4,1.5,.115],.24,.075,stuff,bond),wall=new Standing(R,w,s);
    const ball=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,.9,.4).setLinvel(0,0,-speed).setCcdEnabled(true));w.createCollider(R.ColliderDesc.ball(r).setMass(mass).setRestitution(.1),ball);
    const kick=()=>{let z=0;w.forEachRigidBody(b=>{if(b.isDynamic())z+=b.mass()*b.linvel().z;});return z;};
    let first=null;for(let i=0;i<1920*seconds;i++){const n=wall.broken,m=kick();wall.step();if(first===null&&wall.broken>n)first=kick()/m;}
    const heavy=wall.groups.reduce((q,g)=>q+(g.held?g.ids.reduce((a,i)=>a+s.cells[i].volume*stuff.density,0):g.body.mass()),0)+wall.chunks.reduce((q,c)=>q+(c.gone?0:c.body.mass()),0);
    const low=Math.min(...s.cells.map((_,i)=>wall.parted.has(i)?1:wall.pose(i).at[1]),...wall.chunks.map(c=>c.gone?1:c.body.translation().y));
    const out={broken:wall.broken,parts:wall.groups.length,mass:heavy,first,ball:ball.linvel().z,low,solves:wall.solves,crushed:wall.crushed,pieces:wall.chunks.filter(c=>!c.gone).length};w.free();return out;
  }
  // A 135 kg ball at 90 km/h must go through, and a harder one not come back.
  const shot=hit(25,135,STUFF.brick,STUFF.mortar,.03,.16),shell=hit(40,135,STUFF.brick,STUFF.mortar,.02,.16);if(process.argv.includes('-v'))console.log(shot,shell);
  assert.ok(shot.ball<-15&&shell.ball<-28&&shot.crushed>3,'A fast heavy ball must punch through: '+shot.ball+', '+shell.ball);assert.ok(shot.first<=1.0001&&shot.ball>-25,'The wall must take some of its motion');near(shot.mass,2.4*1.5*.115*1900,1e-5,'Mass after the shot');checks+=2;
  const soft=hit(.02,1,STUFF.brick,STUFF.mortar),hard=hit(9,40,STUFF.brick,STUFF.mortar),steel=hit(9,40,STUFF.steel,STUFF.steel);
  if(process.argv.includes('-v'))console.log(soft,hard,steel);
  assert.equal(soft.broken,0,'A gentle touch must not crack a wall');assert.ok(hard.broken>10&&hard.parts>3,'A heavy ball must break the wall');assert.equal(steel.broken,0,'The same blow must not break steel');checks+=3;
  near(hard.mass,2.4*1.5*.115*1900,1e-5,'Mass of all parts');
  assert.ok(hard.low>0,'Debris must not sink into the floor: '+hard.low);checks++;
  // The blow goes into the debris. Bricks still held by the ground take a share.
  assert.ok(hard.first>.3&&hard.first<=1.0001,'Momentum after the blow: '+hard.first);checks++;
  console.log(checks+' breaking answers match.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
