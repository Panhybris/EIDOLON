'use strict';
// Times of the photo engine on a picture of 24 million points, made here from the example portrait.
//   node benchmarks/photo.js [HELPERS]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Session}=require('../film/tools/photo/render'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-photo-bench-')),at=n=>path.join(dir,n);
const portrait=path.join(__dirname,'../examples/photo/portrait.jpg');
let peak=0;const watch=setInterval(()=>{peak=Math.max(peak,process.memoryUsage.rss());},10);
const rows=[];async function time(name,f){const t=performance.now(),r=await f(),ms=performance.now()-t;rows.push([name,Math.round(ms)]);return r;}
(async()=>{
  fs.copyFileSync(portrait,at('small.jpg'));
  fs.writeFileSync(at('make.eid'),'photo "Large" { canvas(6000,4000,#808080) layer("small.jpg", 0,-900, width:6000) grain(25) export("large.jpg") }');
  const maker=new Session(),m=maker.read(at('make.eid'));await maker.export(m,m.exports[0]);await maker.close();
  const code=more=>'photo "Bench" {\n open("large.jpg")\n exposure(0.3)\n mask_ellipse("face",2750,1000,2000,2400,feather:300)\n curve("0,0 25,23 75,79 100,100",mask:"face")\n tone(shadows:30,highlights:-20)\n hsl(#c9a050,hue:30,saturation:10)\n sharpen(60)\n vignette(-30)\n'+more+'\n export("out.jpg")\n export("out.tif",profile:"a98-rgb")\n}';
  const s=new Session(process.argv[2]===undefined?{}:{helpers:Number(process.argv[2])}),read=t=>s.read(at('bench.eid'),{text:code(t)});fs.writeFileSync(at('bench.eid'),code(''));
  let d=await time('open the file (JPEG, 24 million points) and read the code',()=>read(''));
  await time('first view, 1600 wide',()=>s.view(d,{size:1600}));await time('the same view again',()=>s.view(d,{size:1600}));
  for(const v of [12,15,18]){d=read(`saturation(${v})`);await time('one more edit at the end, value '+v,()=>s.view(d,{size:1600}));}
  const pts=[];for(let i=0;i<36;i++){pts.push((2300+i*22)+','+(900+Math.round(Math.sin(i/5)*120)));if(i%9===8){const t=performance.now();d=read(`mask_brush("b","${pts.join(' ')}",70,20)\n exposure(0.3,mask:"b")`);await s.view(d,{size:1600});rows.push(['brush at the end of the stack, '+pts.length+' touches',Math.round(performance.now()-t)]);}}
  const low=p=>s.read(at('bench.eid'),{text:code('').replace(' tone(',` mask_brush("b","${p}",70,20)\n exposure(0.3,mask:"b")\n tone(`)});await s.view(low(pts.slice(0,20).join(' ')),{size:1600});await time('brush below three filters, a few more touches',()=>s.view(low(pts.slice(0,26).join(' ')),{size:1600}));
  d=read('');await time('real points, 1600 by 1000',()=>s.view(d,{size:1600,rect:[2000,600,1600,1000]}));
  const a=await time('full export, JPEG',()=>s.export(d,d.exports[0]));const b=await time('full export, 16-bit TIFF',()=>s.export(d,d.exports[1]));
  clearInterval(watch);for(const [n,v] of rows)console.log(String(v).padStart(7)+' ms  '+n);console.log(`helpers ${s.count}, largest memory ${Math.round(peak/1048576)} MB, files ${Math.round(a.bytes/1e5)/10} and ${Math.round(b.bytes/1e5)/10} MB`);await s.close();
})().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1;clearInterval(watch);});
