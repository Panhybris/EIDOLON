'use strict';
// Units: wrong mixes are refused, right ones give the SI answer.
// The second half writes random formulas and works each one out separately.
const assert=require('node:assert/strict'),E=require('../src/node');
const run=(body,top='')=>E.run(`${top}\nfn main() {\n${body}\n}\non start { main() }`).log;
const near=(got,want,why)=>assert(Math.abs(got-want)<=1e-9*Math.max(1,Math.abs(want)),`${why}: ${got}, expected ${want}`);
const value=(expr,unit,top)=>+run(`log number_text((${expr}) / 1${unit})`,top)[0];
const refused=(body,words,top)=>{let e;try{E.compile(`${top||''}\nfn main() {\n${body}\n}\non start { main() }`);}catch(x){e=x;}assert(e,'accepted: '+body);assert(words.test(e.message),`${body}\n  said: ${e.message}`);};

// Answers from a physics book. Game memory counts lengths in points, 16 a metre.
for(const top of ['','game "g" { metre 48 }']){
  near(value('0.5 * 2kg * sq(3m/s)','J',top),9,'kinetic energy');
  near(value('70kg * 9.81m/s2 * 2m','J',top),1373.4,'lifting a person');
  near(value('70kg * 9.81m/s² / (0.02m * 0.03m)','kPa',top),1144.5,'pressure under a heel');
  near(value('sqrt(2 * 9.81m/s2 * 20m)','m/s',top),Math.sqrt(392.4),'speed after a fall');
  near(value('sqrt(2 * 20m / 9.81m/s2)','s',top),Math.sqrt(40/9.81),'time of a fall');
  near(value('1000kg/m³ * 9.81m/s2 * 10m','kPa',top),98.1,'pressure at 10 m depth');
}
near(+run('log number_text(5L / 0.005m³)')[0],1,'five litres');
near(+run('log number_text(5m² / (5m * 1m))')[0],1,'5m² is five square metres');
near(+run('if 0.5 * 2kg * sq(3m/s) == 9J { log "1" } else { log "0" }')[0],1,'comparing converts');
near(+run('let e: J = 1kJ\n e += 0.5 * 2kg * sq(3m/s)\n log number_text(e)')[0],1009,'adding converts');
near(+run('log number_text(fall(20) / 1s)',"fn fall(h: m) -> s { return sqrt(2 * h / 9.81m/s2) }")[0],Math.sqrt(40/9.81),'a bare number takes the stated unit');
near(+run('log number_text(max(0.5 * 2kg * sq(3m/s), 5J))')[0]/1,9*256,'max keeps the first size');
near(+run('log number_text(G * 2s / 1m/s)','const G = 9.81m/s2')[0],19.62,'constants');
near(+run('h[1] = 4\n log number_text(h[1] / 1m)','array h: m[3]')[0],4,'lists');

refused('let a = 0.5 * 2kg * sq(3m/s) + 1N',/energy and a force/);
refused('let a = 9.81 * 2s + 3m/s',/time and a speed/);
refused('let a = sqrt(9m²) + 2kg',/distance and a mass/);
refused('let a = sin(3m)',/needs an angle, but this is a distance/);
refused('let a = max(3m, 2s)',/mixes a distance and a time/);
refused('let a = if 1 > 0 then 3m else 2s',/mix a distance and a time/);
refused('wait 2 * 5m',/needs a time/);
refused('let f: N = 3kg',/needs a force, but this is a mass/);
refused('let a = fall(3kg)',/needs a distance, but this is a mass/,'fn fall(h: m) -> s { return 1s }');
refused('let a = 1',/needs a time, but this is a distance/,'fn fall(h: m) -> s { return h }\non start { log fall(1) }');
refused('let a = fall(3) + 1m',/time and a distance/,'fn fall(h: m) -> s { return 1s }');
refused('let a = 3m\n a *= 2s',/turn a distance into something else/);
refused('let h: cm = 3\n let b = h + 1',/no unit/);
refused('let a = G + 1m',/acceleration and a distance/,'const G = 9.81m/s2');
refused('let a = 1',/distance and a mass/,'const G = 5m + 3kg');

// Films count in metres, seconds, degrees and SI, whatever unit is written.
{
  const {compile}=require('../film/tools/studio/build'),fs=require('fs'),os=require('os'),path=require('path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-units-'));
  const scene=(n,body)=>{const f=path.join(dir,n+'.eid');fs.writeFileSync(f,`film "u" 1s at 30 size 64x64 {\n  sky(#ffffff, spp:4)\n  paint(#5fa88e)\n${body}\n  camera(0,0,1,5, 0,0,0, 35, 5, 0)\n}`);return JSON.stringify(compile(f),(k,v)=>v instanceof Map?[...v]:ArrayBuffer.isView(v)?[...v]:['file','source','uuid'].includes(k)?0:v);};
  const plain=scene('a','  ball(0, 1.5, 0, 0.65)\n  turn(30, 0, 0)\n  lamp(2, 3, 0, 0.1)');
  assert.equal(scene('b','  let h = 1m\n  ball(0cm, h + 0.5, 0, 650mm)\n  turn(30deg, 0, 0)\n  lamp(200cm, 3m, 0, 10cm)'),plain,'units and plain numbers must build the same film');
  for(const [bad,say] of [['ball(0, 1s, 0, 0.65)',/needs y as a distance, but this is a time/],['ball(0,0,0,1)\n  turn(3m, 0, 0)',/as an angle, but this is a distance/]])
    assert.throws(()=>scene('c','  '+bad),say);
  fs.rmSync(dir,{recursive:true});
}

// Random formulas. This half has its own table and its own arithmetic.
let state=20261231;const draw=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
const pick=a=>a[Math.floor(draw()*a.length)];
const table=[['m',1,1,0,0],['cm',.01,1,0,0],['km',1000,1,0,0],['s',1,0,0,1],['ms',.001,0,0,1],['kg',1,0,1,0],['g',.001,0,1,0],['N',1,1,1,-2],
  ['J',1,2,1,-2],['kW',1000,2,1,-3],['kPa',1000,-1,1,-2],['m/s',1,1,0,-1],['m/s2',1,1,0,-2],['kg/m³',1,-3,1,0],['m²',1,2,0,0],['cm³',1e-6,3,0,0]];
function formula(depth){
  if(!depth){const [u,si,...d]=pick(table),n=1+Math.floor(draw()*90)/10;return {t:n+u,v:n*si,d};}
  const a=formula(depth-1),k=draw();
  if(k<.12&&Math.max(...a.d.map(Math.abs))<4)return {t:`sq(${a.t})`,v:a.v**2,d:a.d.map(x=>2*x)};
  if(k<.2)return {t:`sqrt(${a.t})`,v:Math.sqrt(a.v),d:a.d.map(x=>x/2)};
  const b=formula(depth-1);
  if(k<.5)return {t:`(${a.t} * ${b.t})`,v:a.v*b.v,d:a.d.map((x,i)=>x+b.d[i])};
  if(k<.75)return {t:`(${a.t} / (${b.t}))`,v:a.v/b.v,d:a.d.map((x,i)=>x-b.d[i])};
  // A sum of the same kind, built with a quotient so the second term fits.
  const n=1+Math.floor(draw()*9);return {t:`(${a.t} + ${b.t} * (${a.t}) / (${b.t}) * ${n})`,v:a.v*(1+n),d:a.d};
}
let right=0,wrong=0;const good=[],values=[];
for(let i=0;i<400;i++){
  const a=formula(1+i%3),b=formula(1+(i>>1)%3),fits=a.d.every((x,k)=>Math.abs(x-b.d[k])<1e-9);
  if(!fits){let e;try{E.compile(`fn main() { if ${a.t} > ${b.t} { log "x" } }\non start { main() }`);}catch(x){e=x;}
    assert(e&&/can't compare/.test(e.message),`mixed kinds accepted: ${a.t} > ${b.t}`);wrong++;}
  // Bring it back to a plain number with base units, and compare the values.
  const [L,M,T]=a.d,base=[['1m',L],['1kg',M],['1s',T]].map(([u,p])=>p?` / pow(${u}, ${p})`:'').join('');
  good.push(`log number_text((${a.t})${base})`);values.push(a);
}
for(let i=0;i<good.length;i+=50){
  const log=run(good.slice(i,i+50).join('\n'));
  log.forEach((t,k)=>{const a=values[i+k];assert(Math.abs(+t/a.v-1)<1e-9,`${a.t}: ${t}, expected ${a.v}`);right++;});
}
console.log(`Units: ${right} random formulas give the SI answer, ${wrong} wrong mixes refused, films and book answers passed.`);
// Names that look like units still work, and so does old point-based code.
assert.deepEqual(E.run('object N { x 0 }\nfn f(a: N) -> num { return a.x }\non start { log f(spawn N at (3, 4)) }').log,['3']);
assert.deepEqual(E.run('struct K { v: num }\non start { let k: K = K { v: 2 } log k.v }').log,['2']);
assert.deepEqual(E.run('on start { let m = 4 log 20N / m }').log,['5']);
assert.deepEqual(E.run('object A { x 0\n on start { let t = 2s\n x += 50 * t\n log x } }\non start { spawn A at (0,0) }').log,['100']);
assert.deepEqual(E.run('fn fall(height: m) -> s {\n  return sqrt(2 * height / 9.81m/s²)\n}\non start {\n  let energy: J = 0.5 * 2kg * sq(3m/s)\n  log energy\n  log fall(20m) / 1s\n}').log.map(v=>(+v).toFixed(2)),['9.00','2.02']);
