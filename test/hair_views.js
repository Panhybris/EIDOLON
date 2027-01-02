'use strict';
// Hair after drawn locks: a front picture cannot show that the hair at the sides runs back. So
// each picture counts only where the head faces its camera. Here the side pictures show hair
// that runs back over the ear by 29 degrees, and the front picture shows the same hair falling
// straight down. The mean of both is a way that no picture shows. So half of the locks run back
// and the others fall.
// Needs film/people/woman.glb. A path to another groom.js tests that one instead.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),studio=path.join(root,'film/tools/studio'),file=path.join(root,'film/people/woman.glb');
if(!fs.existsSync(file)){console.log('Skipped: this needs film/people/woman.glb.');process.exit(0);}
const groom=require(process.argv[2]?path.resolve(process.argv[2]):path.join(studio,'groom')),her=require(path.join(studio,'glb')).read(file);
const [mx,my,mz]=groom.head(her,{cut:'long',length:1,mess:0,seed:7}).lead.mid,[sx,sy,sz,k]=her.extras?.head||[0,0,0,1];
const back=l=>l.map((v,i)=>(v-[sx,sy,sz][i%3])/k),y=[],half=[];
for(let h=.14;h>=-.24;h-=.005){y.push(my+h);half.push(.125*Math.sqrt(Math.max(0,1-(Math.max(0,h)/.13)**2)));}
const outline={top:(my+.13-sy)/k,y:y.map(v=>(v-sy)/k),left:half.map(v=>v*.9/k),right:half.map(v=>v*.9/k),front:half.map(v=>v/k),back:half.map(v=>v/k)};
// One lock on the side of the head, from high to low, that runs back by "sweep" on its way.
const lock=(side,z,sweep)=>{const l=[];for(let j=0;j<=16;j++){const t=j/16,h=.095-.20*t,d=z-sweep*t,r=.108*Math.sqrt(Math.max(.05,1-(Math.max(0,h)/.125)**2-(d/.13)**2));l.push(mx+side*r,my+h,mz+d);}return l;};
const locks=[],from=[];
for(const side of [-1,1])for(let i=0;i<6;i++){
  const z=.05-.02*i;
  locks.push(lock(side,z,.11));from.push([side,0,0]);
  locks.push(lock(side,z,0));from.push([0,0,1]);
}
for(let i=0;i<5;i++){const x=(i-2)*.03,l=[];for(let j=0;j<=16;j++){const t=j/16,h=.11-.10*t;l.push(mx+x,my+h,mz+.118*Math.sqrt(1-(h/.128)**2));}locks.push(l);from.push([0,0,1]);}
function sweep(seen) {
  const model={...her,extras:{...her.extras,look:{...her.extras?.look,locks:locks.map(back),lock_from:seen?from:undefined,lock_share:undefined,hair_outline:outline}}};
  const h=groom.head(model,{cut:'drawn',length:1,mess:1,seed:7});let run=0,all=0;
  // Above the ears, at both sides: the share of the hair that runs back by 22 degrees or more.
  for(let i=0;i<h.count;i+=4)for(let j=3;j<h.per;j++){
    const p=4*(i*h.per+j),q=h.points;assert(Number.isFinite(q[p]),'A hair has no place');
    if(Math.abs(q[p]-mx)<.055||q[p+1]-my<.02||q[p+1]-my>.085||Math.abs(q[p+2]-mz)>.05)continue;
    const a=q[p+1]-q[p-3],b=q[p+2]-q[p-2],l=Math.hypot(a,b);if(Math.atan2(-b,-a)>22*Math.PI/180)run+=l;all+=l;
  }
  return 100*run/all;
}
const mixed=sweep(false),seen=sweep(true);
console.log(`Above the ears ${mixed.toFixed(0)}% of the hair runs back when all pictures count alike, ${seen.toFixed(0)}% when each counts where it can see`);
assert(seen>1.3*mixed,'The front picture still pulls the hair at the sides straight down');
assert(seen<55,'No hair is left that falls beside the neck');
console.log('Hair from several pictures passed.');
