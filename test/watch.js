'use strict';
// Parts cut from sheet, gears that mesh, and metal with tool marks.
// node test/watch.js [--gpu] [--renderer FILE]
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compile}=require('../film/tools/studio/build'),{Cutter,machined}=require('../film/tools/studio/plate');
const root=path.join(__dirname,'..');

// A closed skin: the volume is exact and every edge is used once each way.
function solid(mesh){
  const p=mesh.attributes.position.array,ix=mesh.index.array,at=i=>[p[3*i],p[3*i+1],p[3*i+2]];
  const key=v=>v.map(x=>Math.round(x*1e6)).join(),edges=new Map();let volume=0;
  for(let i=0;i<ix.length;i+=3){
    const t=[at(ix[i]),at(ix[i+1]),at(ix[i+2])],[a,b,c]=t;
    volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
    for(let k=0;k<3;k++){const e=key(t[k]),f=key(t[(k+1)%3]);edges.set(e+'|'+f,(edges.get(e+'|'+f)??0)+1);}
  }
  let open=0;for(const [e,n] of edges){const [a,b]=e.split('|');if(edges.get(b+'|'+a)!==n)open++;}
  return {volume,open};
}
function frame(bevel,backwards=false){
  const c=new Cutter(),put=(list,loop)=>{for(const [x,z] of backwards?[...list].reverse():list)c.point(x,z,loop);};
  put([[-1,-.5],[1,-.5],[1,.5],[-1,.5]],0);put([[-.25,-.25],[.25,-.25],[.25,.25],[-.25,.25]],1);
  return solid(c.cut(.1,bevel));
}
for(const way of [false,true]){
  const plain=frame(0,way);assert.equal(plain.open,0);assert(Math.abs(plain.volume-.175)<1e-7);
  // A 45 degree bevel takes b*b/2 from each edge, less at four outer corners
  // and more at four inner ones, which cancel here.
  const cut=frame(.01,way),want=.175-2*(6+2)*.01*.01/2;
  assert.equal(cut.open,0);assert(Math.abs(cut.volume-want)<1e-6,`${cut.volume} ${want}`);
}
assert.throws(()=>new Cutter().cut(.1,0),/Draw the outside/);
assert.throws(()=>frame(.06),/Bevel/);
assert.throws(()=>new Cutter().point(0,0,-1),/loop 0/);
assert.throws(()=>machined([1,1,1,.2,0,0,0],'turned',.001,.1),/metal/);
assert.throws(()=>machined([1,1,1,.2,1,0,0],'filed',.001,.1),/Unknown tool/);

// The outer edge of a wheel as it stands in the film, seen from above.
function edge(o){
  const p=o.mesh.attributes.position,out=[],m=o.owner.matrix.elements;
  for(let i=0;;i+=4){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    out.push([m[0]*x+m[4]*y+m[8]*z+m[12],m[2]*x+m[6]*y+m[10]*z+m[14]]);
    if(p.getX(i+1)===p.getX(0)&&p.getZ(i+1)===p.getZ(0))return out;
  }
}
const inside=(q,line)=>{let odd=false;for(let i=0,j=line.length-1;i<line.length;j=i++){const [x,y]=line[i],[u,v]=line[j];
  if((y>q[1])!==(v>q[1])&&q[0]<(u-x)*(q[1]-y)/(v-y)+x)odd=!odd;}return odd;};
// Smallest distance between whole outline a and whole outline b. The points of
// a that matter are the ones near b.
const apart=(a,close,b)=>{let best=1e9;const side=(from,line)=>{for(const q of from)for(let i=0,j=line.length-1;i<line.length;j=i++){
  const [x,y]=line[j],dx=line[i][0]-x,dy=line[i][1]-y,t=Math.max(0,Math.min(1,((q[0]-x)*dx+(q[1]-y)*dy)/(dx*dx+dy*dy)));
  best=Math.min(best,Math.hypot(q[0]-x-t*dx,q[1]-y-t*dy));}};side(close,b);side(b,a);return best;};
const near=(line,c,r)=>line.filter(q=>Math.hypot(q[0]-c[0],q[1]-c[1])<r);
const film=run=>{
  const s=compile(path.join(root,'examples/watch.eid'),new Map([['run',String(run)]]));
  return s.objects.filter(o=>o.owner.declaration?.kind==='plate').map(o=>({o,at:[o.owner.matrix.elements[12],o.owner.matrix.elements[14]],line:edge(o)}));
};
const U=.05,sets=[[80,12,.16],[80,10,.13],[75,10,.11],[80,8,.10]];
const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],turned=w=>{const m=w.o.owner.matrix.elements;return Math.atan2(-m[2],m[0]);};
function train(parts){
  // A tooth has 13 points, which gives the tooth count of every toothed part.
  const gears=parts.filter(p=>p.line.length%13===0&&p.line.length>=8*13);
  return sets.map(([z,n,module])=>{
    const far=module*(z+n)/2*U;
    for(const a of gears)for(const b of gears)
      if(a.line.length===13*z&&b.line.length===13*n&&Math.abs(Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1])-far)<1e-6)return {a,b,z,n,far};
    throw Error('No pair with '+z+' and '+n+' teeth');
  });
}
let closest=1e9;const pitchOf=TAU=>TAU/80*6.6,steps=12;
const first=train(film(0));
for(let i=0;i<steps;i++){
  for(const {a,b,n} of train(film(pitchOf(2*Math.PI)*i/steps))){
    // Only the part where the two meet can touch.
    const B=b.line,mid=b.at,r=Math.max(...B.map(q=>Math.hypot(q[0]-mid[0],q[1]-mid[1])))*1.35,A=near(a.line,mid,r);
    assert(!B.some(q=>inside(q,a.line)),`a leaf of ${n} cuts into the wheel at step ${i}`);
    assert(!A.some(q=>inside(q,B)),`a tooth cuts into the pinion of ${n} at step ${i}`);
    closest=Math.min(closest,apart(a.line,A,B)/U);
  }
}
assert(closest>0);
// The same check must fail when a pinion stands half a tooth wrong.
{const {a,b,n}=first[1],t=Math.PI/n,c=Math.cos(t),s=Math.sin(t),wrong=b.line.map(([x,z])=>[b.at[0]+c*(x-b.at[0])-s*(z-b.at[1]),b.at[1]+s*(x-b.at[0])+c*(z-b.at[1])]);
  assert(wrong.some(q=>inside(q,a.line))||near(a.line,b.at,1).some(q=>inside(q,wrong)),'a wrong pinion must be noticed');}
// Each wheel turns by its tooth count, and neighbours turn opposite ways.
{const small=.001,later=train(film(small));let ratio=1;
  for(let i=0;i<4;i++){
    const da=turned(later[i].a)-turned(first[i].a),db=turned(later[i].b)-turned(first[i].b);ratio*=-sets[i][0]/sets[i][1];
    const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));assert(Math.abs(wrap(db)/wrap(da)+sets[i][0]/sets[i][1])<1e-3*sets[i][0],'ratio of pair '+i);
  }
  assert.equal(Math.round(ratio),4000);}
console.log(`Plates are closed with exact volume. Four gear pairs mesh through a whole tooth, closest gap ${(closest*1000).toFixed(0)} micrometres.`);

// In an evenly white room, perfectly white metal is exactly as bright as the
// room, whatever the tool did to it. Anything else is light lost or invented.
async function gpu(){
  const {render}=require('../tools/gauntlet'),k=process.argv.indexOf('--renderer'),N=64;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-watch-'));let count=0;
  process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
  const bin=k>0?path.resolve(process.argv[k+1]):path.join(root,'film/build/bin','eidolon-film'+(process.platform==='win32'?'.exe':''));
  const shot=async(body,sky='ffffff',eye='0, 1, 0.8')=>{
    const {images:[{data}]}=await render(bin,`game "Metal" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("${sky}", 1, 0, 256, 6)\n  studio_camera(0, ${eye}, 0, 0, 0, 20, 1.28, 0)\n${body}\n  studio_outline(-3, -3, 0)\n  studio_outline(3, -3, 0)\n  studio_outline(3, 3, 0)\n  studio_outline(-3, 3, 0)\n  studio_plate(0, -0.05, 0, 0.1, 0)\n}`,'shot'+count++,dir,{});
    return data;
  };
  const mean=d=>{let s=0;for(let i=0;i<N*N;i++)s+=d[4*i+1];return s/N/N;};
  const said=[];
  for(const tool of ['turned','brushed','spotted']){
    const got=mean(await shot(`  studio_linear(1, 1, 1, 0.22, 1, 0, 0)\n  studio_machined("${tool}", 0.001, 0.08)`));
    said.push(`${tool} ${got.toFixed(4)}`);assert(Math.abs(got-1)<.02,`${tool} returns ${got} of the light`);
  }
  // A small lamp must smear across the brush lines and stay narrow along them.
  const spread=async(x,z)=>{
    const d=await shot(`  studio_lamp(${x}, 1.28, ${z}, 0.02, 4, 4, 4)\n  studio_linear(1, 1, 1, 0.2, 1, 0, 0)\n  studio_machined("brushed", 0.0005, 0.1)`,'000000','0, 1.28, 0.02');
    // Only the middle: the mirror image of the lamp lies near the edge.
    let sum=0;for(let y=24;y<40;y++)for(let x=24;x<40;x++)sum+=d[4*(y*N+x)+1];return sum/256;
  };
  const across=await spread(0,.55),along=await spread(.55,0);
  said.push(`glare across the lines ${(across/along).toFixed(1)} times as strong as along them`);assert(across>3*along);
  console.log('White metal in a white room (truth 1): '+said.join(', ')+'.');
}
if(process.argv.includes('--gpu'))gpu().catch(e=>{console.error(e);process.exitCode=1;});
