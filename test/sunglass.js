'use strict';
// Sunlight through small pieces of glass. The sun is wider than any glass, so
// its rays have to be aimed at the glass and not at a ball as wide as the sun.
// node test/sunglass.js --gpu needs the renderer and a graphics card.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const O=require('../film/tools/studio/optics'),{render}=require('../tools/gauntlet');
const at=process.argv.indexOf('--renderer'),rad=Math.PI/180;
const bin=at>0?path.resolve(process.argv[at+1]):path.join(__dirname,'../film/build/bin',process.platform==='win32'?'eidolon-film.exe':'eidolon-film');
// Part of the light that gets through a flat pane, with every echo inside it.
function pane(n,angle){
  const c=Math.cos(angle),t=Math.sqrt(1-(Math.sin(angle)/n)**2);
  const s=((c-n*t)/(c+n*t))**2,p=((n*c-t)/(n*c+t))**2;
  return ((1-s)/(1+s)+(1-p)/(1+p))/2;
}
// Even light on a ball of glass, and how bright it is `down` below the middle of
// the ball, `off` metres aside. Two rays a hair apart are followed through it.
function marble(n,R,down,off){
  const land=h=>{
    const a=Math.asin(h/R),b=Math.asin(h/R/n),turn=2*(a-b),out=a-2*b; // out: angle of the exit point
    return {r:-R*Math.sin(out)-(down-R*Math.cos(out))*Math.tan(turn),keep:(1-O.dielectric(Math.cos(a),1,n))**2};
  };
  let lo=0,hi=R/3;for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(Math.abs(land(mid).r)<off)lo=mid;else hi=mid;}
  const e=R*1e-5,a=land(lo-e).r,b=land(lo+e).r;
  return land(lo).keep*lo*2*e/Math.abs(land(lo).r*(b-a));
}
async function light(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-sunglass-')),N=60,said=[];
  // One bounce only: the floor shows the sun's light and nothing from the sky.
  const shot=async(name,height,body,eye,part=.8)=>{
    const {images:[{data}]}=await render(bin,`game "Sun" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("000000", 1, 0, 256, 1)\n  studio_day(${height}, 0, 0, 0.34)\n  studio_linear(0.5, 0.5, 0.5, 1, 0, 0, 0)\n  studio_glaze(1, 1, 1)\n  studio_box(0, -0.5, 0, 40, 1, 40, 0)\n  studio_linear(1, 1, 1, 0, 0, 0, 0)\n  ${body}\n  studio_camera(0, ${eye.join(', ')}, 0, 0, 0, 1, 1, 0)\n}`,name,dir,{});
    let sum=0,square=0,n=0;
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      if(Math.max(Math.abs(x+.5-N/2),Math.abs(y+.5-N/2))>part*N/2)continue;
      const v=data[4*(y*N+x)+1];sum+=v;square+=v*v;n++;
    }
    const mean=sum/n;return {mean,grain:Math.sqrt(Math.max(0,square/n-mean*mean))/mean};
  };
  const check=(name,lit,bare,want,part)=>{
    const got=lit.mean/bare.mean;said.push(`${name} ${got.toFixed(3)}, truth ${want.toFixed(3)}, grain ${(100*lit.grain).toFixed(0)}%`);
    return [Math.abs(got/want-1)<=part&&lit.grain<=.25,name];
  };
  const results=[];
  try{
    const eye=[.3,.06,.02];
    const noon=await shot('noon',90,'',eye),late=await shot('late',50,'',eye);
    // A 12 cm pane, 15 cm up, and the sun at two heights.
    const shade=.15/Math.tan(50*rad);
    results.push(check('pane, sun overhead',await shot('pane90',90,'studio_glass(1.5, 1)\n  studio_box(0, 0.15, 0, 0.12, 0.006, 0.12, 0)',eye),noon,pane(1.5,0),.03));
    const toward=require('../film/tools/studio/air').day(50,0,0).toward,k=.15/toward[1];
    results.push(check('pane, sun at 50 degrees',await shot('pane50',50,`studio_glass(1.5, 1)\n  studio_box(${(toward[0]*k).toFixed(6)}, 0.15, ${(toward[2]*k).toFixed(6)}, 0.12, 0.006, 0.12, 0)`,eye),late,pane(1.5,40*rad),.03));
    // A glass ball the size of a marble, seen past its focus.
    const near=[.3,.2,.02],plain=await shot('plain',90,'',near,.3);
    results.push(check('marble',await shot('marble',90,'studio_glass(1.5, 1)\n  studio_ball(0, 0.06, 0, 0.02)',near,.3),plain,marble(1.5,.02,.06,.0005),.04));
    // The sun itself in a pane lying flat. The front mirrors it, the back does too,
    // and light goes back and forth between them. All of that has to be there once.
    const sun=require('../film/tools/studio/air').day(30,0,0).toward;
    const face=async(name,body,from,to)=>{
      const {images:[{data}]}=await render(bin,`game "Sun" { size ${N} x ${N} }\non start {\n  studio_begin(${N}, ${N}, 1, 1)\n  studio_sky("000000", 1, 0, 1024, 12)\n  studio_day(30, 0, 0, 0.34)\n  studio_linear(1, 1, 1, 0.02, 0, 0, 0)\n  ${body}\n  studio_camera(0, ${from.join(', ')}, ${to.join(', ')}, 3, 5, 0)\n}`,name,dir,{});
      let sum=0;for(let i=0;i<N*N;i++)sum+=data[4*i+1];return sum;
    };
    const got=await face('mirrored','studio_glass(1.5, 1)\n  studio_box(0, -0.05, 0, 3, 0.1, 3, 0)',sun.map((v,i)=>i===1?v*2:-v*2),[0,0,0])/await face('straight','studio_ball(0, -50, 0, 0.1)',[0,0,0],sun.map(v=>v*5));
    const want=1-pane(1.5,60*rad);
    said.push(`the sun in a pane ${got.toFixed(3)}, truth ${want.toFixed(3)}`);results.push([Math.abs(got/want-1)<=.08,'the sun in a pane']);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  console.log('  '+said.join('\n  '));
  for(const [ok,name] of results)assert(ok,name+': wrong amount of light, or too grainy');
  console.log('Sunlight through glass: '+results.length+' answers passed.');
}
assert(Math.abs(pane(1.5,0)-2*1.5/(1.5*1.5+1))<1e-12);
// Close to the middle a ball is a lens that focuses at 1.5 times its radius.
assert(Math.abs(marble(1.5,.02,.06,1e-6)/.96**2-1)<1e-3);
if(process.argv.includes('--gpu'))light().catch(e=>{console.error(e);process.exitCode=1;});
else console.log('Sunlight through glass: 2 answers passed. Add --gpu to test the renderer.');
