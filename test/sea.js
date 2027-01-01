'use strict';
// A choppy sea against Gerstner's wave of 1804. A white board stands across the
// waves, and its waterline has to follow the formula.
// node test/sea.js --gpu needs the renderer and a graphics card.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const at=process.argv.indexOf('--renderer');
const bin=at>0?path.resolve(process.argv[at+1]):path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film');
const W=640,H=240,UP=6,AWAY=20,FOV=5,G=9.81;
const HIGH=.25,LONG=2,SHARP=.9,K=2*Math.PI/LONG;
// 131 points a row, so the groups of eight run across the ends of the rows.
const source=foam=>`on start {
  studio_begin(${W}, ${H}, 24, 7)
  studio_sky("ffffff", 1, 0, 64, 2)
  studio_paint("000000", 1, 0, 0, 0)
  studio_wave(${HIGH}, ${LONG}, 0, 0)
  studio_sea(0, 0, 0, 8, 8, 130)
  studio_tide(50, ${G})
  studio_chop(${SHARP}, ${foam})
  studio_paint("ffffff", 1, 0, 0, 0)
  studio_box(0, 0, -0.05, 7, 3, 0.1, 0)
  studio_camera(0, 0, ${UP}, ${AWAY}, 0, 0, 0, ${FOV}, ${Math.hypot(UP,AWAY)}, 0)
}`;
// Where each column of the picture crosses from white board to black water.
function waterline({w,h,data}){
  const line=[],far=Math.hypot(UP,AWAY),tall=Math.tan(FOV*Math.PI/360),down=UP/far,ahead=AWAY/far;
  for(let x=0;x<w;x++){
    let white=0;for(let y=0;y<12;y++)white+=data[4*(y*w+x)+1]/12;
    let y=12;while(y<h&&data[4*(y*w+x)+1]>white/2)y++;
    assert(y<h,'The board has no waterline');
    const a=data[4*((y-1)*w+x)+1],b=data[4*(y*w+x)+1],row=y-.5+(a-white/2)/(a-b);
    // The ray through this point, met with the front of the board.
    const u=(2*(x+.5)-w)/h*tall,v=(1-2*row/h)*tall,reach=AWAY/(ahead+v*down);
    line.push([u*reach,UP+reach*(v*ahead-down)]);
  }
  return line;
}
// Height of the wave at x, when a crest stands at x=crest.
function wave(x,crest){
  let p=K*(x-crest);const want=p;
  for(let i=0;i<40;i++)p-=(p-SHARP*HIGH*K*Math.sin(p)-want)/(1-SHARP*HIGH*K*Math.cos(p));
  return HIGH*Math.cos(p);
}
function fit(line){
  const off=c=>Math.sqrt(line.reduce((s,[x,y])=>s+(y-wave(x,c))**2,0)/line.length);
  let best=0;for(let c=0;c<LONG;c+=.02)if(off(c)<off(best))best=c;
  for(let step=.01;step>1e-5;step/=2)for(const c of [best-step,best+step])if(off(c)<off(best))best=c;
  return {crest:best,off:off(best)};
}
async function main(){
  assert(Math.abs(wave(.3,.3)-HIGH)<1e-9&&Math.abs(wave(1.3,.3)+HIGH)<1e-9);
  if(!process.argv.includes('--gpu'))return console.log('Sea: the formula holds. Add --gpu to test the renderer.');
  const {render}=require('../tools/gauntlet'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-sea-'));
  let checks=0;const near=(got,want,slack,what)=>{checks++;console.log(`  ${what}: ${got.toFixed(4)}, formula ${want.toFixed(4)}`);assert(Math.abs(got-want)<=slack,what);};
  try{
    for(const foam of [0,1]){
      const {images}=await render(bin,source(foam),'sea'+foam,dir,{}),first=waterline(images[0]),last=waterline(images[6]),name=foam?'with foam':'without foam';
      const a=fit(first),b=fit(last),run=((b.crest-a.crest)%LONG+LONG)%LONG,heights=first.map(p=>p[1]);
      near(Math.max(...heights),HIGH,.01,`Crest ${name}`);
      near(Math.min(...heights),-HIGH,.01,`Trough ${name}`);
      near(a.off,0,.01,`Distance from the formula ${name}, first picture`);
      near(b.off,0,.01,`Distance from the formula ${name}, a quarter of a second later`);
      near(Math.min(run,LONG-run),Math.sqrt(G/K)*6/24,.01,`Way the crest ran ${name}`);
    }
    console.log(`Sea: ${checks} answers passed.`);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
