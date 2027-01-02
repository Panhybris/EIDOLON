'use strict';
// Hair after drawn locks: where a lock turns out at its end, the shorter strands in it turn
// out as well. Once they were cut off before the turn, and every end hung straight.
// Needs film/people/woman.glb. A path to another groom.js tests that one instead.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),studio=path.join(root,'film/tools/studio'),file=path.join(root,'film/people/woman.glb');
if(!fs.existsSync(file)){console.log('Skipped: this needs film/people/woman.glb.');process.exit(0);}
const groom=require(process.argv[2]?path.resolve(process.argv[2]):path.join(studio,'groom')),her=require(path.join(studio,'glb')).read(file);
const [mx,my,mz]=groom.head(her,{cut:'long',length:1,mess:0,seed:7}).lead.mid;
// A simple cut all around: twenty locks from the crown, and a round outline.
const locks=[],y=[],half=[];
for(let i=0;i<20;i++) {
  const a=(i+.5)/20*2*Math.PI,ahead=Math.cos(a)>.5,low=ahead?-.005:-.13,l=[];
  for(let j=0;j<=16;j++){const t=j/16,h=.10+(low-.10)*t,r=.118*Math.sqrt(Math.max(0,1-(Math.max(0,h)/.125)**2));l.push(mx+Math.sin(a)*r*.86,my+h,mz+Math.cos(a)*r);}
  locks.push(l);
}
for(let h=.14;h>=-.24;h-=.005){y.push(my+h);half.push(.125*Math.sqrt(Math.max(0,1-(Math.max(0,h)/.13)**2)));}
const [sx,sy,sz,k]=her.extras?.head||[0,0,0,1],back=l=>l.map((v,i)=>(v-[sx,sy,sz][i%3])/k);
her.extras={...her.extras,look:{...her.extras?.look,locks:locks.map(back),hair_outline:{top:(my+.13-sy)/k,y:y.map(v=>(v-sy)/k),left:half.map(v=>v*.9/k),right:half.map(v=>v*.9/k),front:half.map(v=>v/k),back:half.map(v=>v/k)}}};
const h=groom.head(her,{cut:'drawn',length:1,mess:1,seed:7}),per=h.per;
// How far the last piece points away from straight down, behind and beside the head.
function ends(points,wide,count) {
  const all=[];
  for(let i=0;i<count;i++) {
    const e=wide*(i*per+per-1),b=wide*(i*per+per-4),d=[0,1,2].map(c=>points[e+c]-points[b+c]),l=Math.hypot(...d);
    assert(Number.isFinite(l),'A hair has no place');
    if(points[e+2]-mz>.02||points[e+1]>my)continue;
    all.push(Math.acos(Math.max(-1,Math.min(1,-d[1]/l)))*180/Math.PI);
  }
  return all.sort((a,b)=>a-b)[all.length>>1];
}
const lock=ends(h.lead.points,3,h.lead.count),hair=ends(h.points,4,h.count);
console.log(`Ends turn away from straight down: locks by ${lock.toFixed(0)} degrees, hairs by ${hair.toFixed(0)}`);
assert(lock>25,'The locks themselves do not turn out');
assert(hair>.85*lock,'The hairs lose the turn that their lock makes at its end');
// At the side of her head "away from the head" points at whoever looks from there, and that turn is not
// seen. So the ends turn along the head there: forward beside the neck, most of them back behind it.
// Three seeds count, because a single one can be lucky.
const neck=[],rear=[];
for(const seed of [7,8,9]) {
  const q=seed===7?h:groom.head(her,{cut:'drawn',length:1,mess:1,seed}),n=[0,0],r=[0,0];
  for(let i=0;i<q.count;i+=3) {
    const e=4*(i*per+per-1),b=4*(i*per+per-4),p=q.points,z=p[e+2]-mz;
    if(Math.abs(p[e]-mx)<.07||p[e+1]-my>-.01||z>.01||z<-.09)continue;
    const a=Math.atan2(-(p[e+2]-p[b+2]),-(p[e+1]-p[b+1]))*180/Math.PI;
    if(z>-.015){n[1]++;if(a<-25)n[0]++;}else if(z<-.05){r[1]++;if(a>40)r[0]++;}
  }
  assert(n[1]>100&&r[1]>100,'Too little hair hangs beside her to judge it');neck.push(100*n[0]/n[1]);rear.push(100*r[0]/r[1]);
}
const mean=l=>l.reduce((a,b)=>a+b)/l.length;
console.log(`Seen from the side: beside the neck ${mean(neck).toFixed(0)}% of the ends turn forward, behind it ${mean(rear).toFixed(0)}% turn back`);
assert(mean(neck)>28,'Beside the neck the ends do not turn forward');
assert(mean(rear)>28,'Behind the neck the ends do not turn back');
console.log('Hair ends passed.');
