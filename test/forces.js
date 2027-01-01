'use strict';
// Solid bodies against exact answers, with the settings every film uses.
const assert=require('node:assert/strict');
const R=require('../film/tools/studio/node_modules/@dimforge/rapier3d-compat');
const forces=require('../film/tools/studio/forces'),g=9.81;
let count=0;
const near=(name,got,want,tolerance)=>{assert.ok(Math.abs(got-want)<=tolerance,`${name}: got ${got}, expected ${want} within ${tolerance}`);count++;};
function setup(fps,zero){const w=forces.world(R,fps);if(zero)w.gravity={x:0,y:0,z:0};return w;}
function put(w,density,at,shape,{friction=0,bounce=0,speed,turn}={}){
  const d=forces.body(R,density).setTranslation(...at);
  if(speed)d.setLinvel(...speed);
  if(turn)d.setRotation(turn);
  const b=w.createRigidBody(d);
  w.createCollider((Array.isArray(shape)?R.ColliderDesc.cuboid(...shape):R.ColliderDesc.ball(shape)).setDensity(density).setFriction(friction).setRestitution(bounce),b);
  return b;
}
const run=(w,time,each)=>{const n=Math.round(time/w.timestep);for(let i=0;i<n;i++){w.step();each?.();}};
const place=b=>{const p=b.translation();return [p.x,p.y,p.z];};
const apart=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
R.init({}).then(()=>{
  for(const fps of [24,25,30,50,60,120]){
    let w=setup(fps),b=put(w,1000,[0,20,0],.1);
    run(w,1);near('fall at '+fps,20-place(b)[1],g/2,.005);w.free();
    for(const h of [.2,1,4])for(const r of [.03,.1,.4])for(const e of [.3,.8]){
      w=setup(fps);put(w,0,[0,-.5,0],[5,.5,5],{bounce:e});b=put(w,1000,[0,h+r,0],r,{bounce:e});
      let before=0,after=0;
      run(w,1.2,()=>{const v=b.linvel().y;if(!after){if(v<0)before=-v;else if(v>0)after=v;}});
      near(`bounce ${e} from ${h} m, ball ${r} m, ${fps} fps`,after/before,e,.01);w.free();
    }
  }
  const a=Math.PI/6,turn={x:0,y:0,z:Math.sin(a/2),w:Math.cos(a/2)};
  const above=d=>[-Math.sin(a)*d,Math.cos(a)*d,0];
  let w=setup(24);put(w,0,[0,0,0],[20,.5,5],{friction:.2,turn});
  let b=put(w,1000,above(.601),[.2,.1,.2],{friction:.2,turn}),from=place(b);
  run(w,1);near('slide',apart(place(b),from),.5*g*(Math.sin(a)-.2*Math.cos(a)),.005);w.free();
  w=setup(24);put(w,0,[0,0,0],[20,.5,5],{friction:.7,turn});b=put(w,1000,above(.601),[.2,.1,.2],{friction:.7,turn});
  run(w,.5);from=place(b);run(w,3);near('hold on a slope',apart(place(b),from),0,1e-4);w.free();
  w=setup(24);put(w,0,[0,0,0],[30,.5,5],{friction:1,turn});b=put(w,1000,above(.7),.2,{friction:1});from=place(b);
  run(w,1);near('roll',apart(place(b),from),.5*5/7*g*Math.sin(a),.005);w.free();
  for(const [m,e] of [[1,1],[3,.5],[1,0]]){
    w=setup(24,true);const one=put(w,1000*m,[-1,0,0],.1,{bounce:e,speed:[3,0,0]}),two=put(w,1000,[0,0,0],.1,{bounce:e});
    run(w,1);near('struck ball',two.linvel().x,3*m*(1+e)/(m+1),.005);near('striking ball',one.linvel().x,3*(m-e)/(m+1),.005);w.free();
  }
  w=setup(24,true);put(w,0,[0,0,0],[.005,2,2]);b=put(w,1000,[-5,0,0],.05,{speed:[400,0,0]});
  run(w,.2);near('fast ball stops at a thin wall',place(b)[0],-.055,.001);w.free();
  w=setup(24);put(w,0,[0,-.5,0],[5,.5,5],{friction:.6});let top;
  for(let i=0;i<10;i++)top=put(w,1000,[0,.1+.2*i,0],[.1,.1,.1],{friction:.6});
  run(w,10);near('tower of ten',apart(place(top),[0,1.9,0]),0,.002);w.free();
  w=setup(24);put(w,0,[0,-.5,0],[5,.5,5],{friction:.6});put(w,100,[0,.1,0],[.1,.1,.1],{friction:.6});top=put(w,20000,[0,.4,0],[.2,.2,.2],{friction:.6});
  run(w,4);near('1600 times the weight on one block',place(top)[1],.4,.006);w.free();
  // These five falls went through a sheet of 2 mm before falling things were watched.
  for(const [high,k] of [[3,0],[5,0],[10,0],[10,2],[20,0]]){
    w=setup(24);put(w,0,[0,0,0],[10,.001,10],{friction:.5,bounce:.2});
    const coin=put(w,7800,[.01*k,high+k*.0137,0],[.0125,.001,.0125],{friction:.5,bounce:.2,turn:{x:Math.sin(k*.13),y:0,z:0,w:Math.cos(k*.13)}});let low=1;
    run(w,Math.sqrt(2*high/g)+.8,()=>{low=Math.min(low,coin.translation().y);});assert.ok(low>0,`a coin falls through a 2 mm sheet from ${high} m`);count++;w.free();
  }
  console.log(count+' physics answers match the textbook');
}).catch(e=>{console.error(e.message);process.exitCode=1;});
