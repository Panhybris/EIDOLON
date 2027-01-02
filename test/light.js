'use strict';
// Light and darkness in films, measured against known answers. Pictures are read
// as raw light, without the noise filter. Needs the renderer and its graphics card.
//   --pure   leaves out everything that needs them
//   --show   prints every number
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const root=path.join(__dirname,'..'),studio=path.join(root,'film/tools/studio');
const lights=require(path.join(studio,'lights')),kelvin=require(path.join(studio,'kelvin')),heavens=require(path.join(studio,'heavens')),twilight=require(path.join(studio,'twilight')),air=require(path.join(studio,'air'));
const {compile,bake}=require(path.join(studio,'build')),{audit}=require(path.join(studio,'projection'));
const show=process.argv.includes('--show'),PI=Math.PI,RAD=PI/180;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-light-'));
let answers=0;const say=[];
const near=(got,want,part,what)=>{answers++;const off=Math.abs(got-want)/Math.max(1e-12,Math.abs(want));if(show)console.log(`${what}: ${got.toPrecision(4)} against ${want.toPrecision(4)}, ${(100*off).toFixed(2)}% off`);assert(off<=part,`${what}: ${got} against ${want}, ${(100*off).toFixed(1)}% off`);return off;};
const yes=(ok,what)=>{answers++;assert(ok,what);};
const write=(name,text)=>{const f=path.join(dir,name+'.eid');fs.writeFileSync(f,text);return f;};
const scene=(text,name='s')=>compile(write(name,text));
const frame='camera(0, 0,2,5, 0,0.5,0, 40,5,0)\n ball(0,0.5,0,0.5)';
const film=(body,head='1s at 24 size 64x64')=>`film "T" ${head} {\n ${body}\n}`;

function kelvinColours(){
  // The CIE curves as sums of bells: Wyman, Sloan and Shirley, "Simple Analytic
  // Approximations to the CIE XYZ Color Matching Functions", 2013. They share
  // nothing with the table in air.js. Planck's law over 1 nm steps.
  const bell=(l,m,a,b)=>Math.exp(-.5*((l-m)*(l<m?a:b))**2);
  const X=l=>1.056*bell(l,599.8,.0264,.0323)+.362*bell(l,442,.0624,.0374)-.065*bell(l,501.1,.0490,.0382);
  const Y=l=>.821*bell(l,568.8,.0213,.0247)+.286*bell(l,530.9,.0613,.0322);
  const Z=l=>1.217*bell(l,437,.0845,.0278)+.681*bell(l,459,.0385,.0725);
  const toRGB=([x,y,z])=>[3.2406*x-1.5372*y-.4986*z,-.9689*x+1.8758*y+.0415*z,.0557*x-.2040*y+1.0570*z];
  const sum=power=>{const s=[0,0,0];for(let l=380;l<=715;l++){const p=power(l);s[0]+=p*X(l);s[1]+=p*Y(l);s[2]+=p*Z(l);}return s;};
  const even=toRGB(sum(()=>1)),uv=c=>{const [r,g,b]=c,x=.4124*r+.3576*g+.1805*b,y=.2126*r+.7152*g+.0722*b,z=.0193*r+.1192*g+.9505*b,d=x+15*y+3*z;return [4*x/d,9*y/d];};
  let worst=0;
  for(const t of [1900,2300,2700,3200,4000,5000,5600,6500,8000,10000,15000]){
    const want=toRGB(sum(l=>1/(l**5*Math.expm1(1.438777e7/(l*t))))).map((v,k)=>v/even[k]),a=uv(kelvin.glow(t)),b=uv(want);
    const off=Math.hypot(a[0]-b[0],a[1]-b[1]);worst=Math.max(worst,off);answers++;
    if(show)console.log(`${t} K: u'v' off by ${off.toFixed(4)}`);
  }
  assert(worst<.006,'kelvin is off the line of glowing bodies by '+worst);
  const warm=[1900,2700,4000,5600,10000].map(t=>{const c=kelvin.colour(t);return c[2]/c[0];});
  yes(warm.every((x,i)=>!i||x>warm[i-1]),'warmth must go from red to blue');
  const s=scene(film(frame+'\n lamp(0,3,0, 0.1, 9,5,2)\n kelvin(2700)')),l=s.lights[0];
  near(kelvin.shine(l.slice(4,7)),kelvin.shine([9,5,2]),1e-9,'kelvin keeps the brightness');
  say.push(`warmth within ${worst.toFixed(4)} of the Planckian locus (u'v')`);
}
function flames(){
  // WCAG 2.3.1: a flash is a rise and a fall of a tenth or more. Never more than three in any second.
  const flashes=level=>{const out=[];let low=level[0],high=level[0],up=null;
    level.forEach((x,i)=>{if(up!==true&&x>low*1.1){up=true;high=x;}else if(up!==false&&x<high/1.1){if(up)out.push(i);up=false;low=x;}high=up?Math.max(high,x):up===null?Math.max(high,x):high;low=up===false?Math.min(low,x):up===null?Math.min(low,x):low;});return out;};
  assert.equal(flashes([1,2,1,2,1,2,1]).length,3);
  let most=0;const rate=120;
  for(let seed=0;seed<300;seed++){
    const wave=lights.flicker(1,2.4,seed),level=Array.from({length:40*rate},(_,i)=>Math.max(1e-4,wave(i/rate))),at=flashes(level);
    for(let i=0;i<at.length;i++){let n=1;while(i+n<at.length&&at[i+n]-at[i]<rate)n++;most=Math.max(most,n);}
  }
  answers++;assert(most<=3,`a flame flashed ${most} times in a second`);
  const calm=lights.flicker(.3,2,7),all=Array.from({length:2400},(_,i)=>calm(i/24)),mean=all.reduce((a,b)=>a+b)/all.length;
  near(mean,1,.08,'a flicker keeps the mean light');yes(Math.min(...all)>.6&&Math.max(...all)<1.25,'an amount of 0.3 stays small');
  say.push(`at most ${most} flashes in any second over 300 flames`);
}
function skies(){
  // Light on level ground under a clear sky: Janiczek and DeYoung, "Computer Programs for Sun
  // and Moon Illuminance", US Naval Observatory Circular 171, 1987. log10 of lux over x = height/90.
  const fit=[[-.8,[2.88,22.26,-207.64,1034.30]],[-5,[2.88,21.81,-258.11,-858.36]],[-12,[2.70,12.17,-431.69,-1899.83]]];
  const known=h=>{const c=fit.find(p=>h>=p[0])[1],x=h/90;return 10**(c[0]+c[1]*x+c[2]*x*x+c[3]*x**3);};
  let worst=1;
  for(const h of [0,-2,-4,-6,-8,-10,-12]){
    const e=twilight.onGround(twilight.grid(h,.1)),lux=kelvin.shine(e)*128000,off=lux/known(h);worst=Math.max(worst,off,1/off);answers++;
    if(show)console.log(`sun ${h}: ${lux.toPrecision(3)} lux, measured ${known(h).toPrecision(3)}, ratio ${off.toFixed(2)}`);
    if(h===-6)yes(e[2]>1.8*e[0],'the blue hour must be blue');
  }
  assert(worst<1.45,'twilight is off by a factor of '+worst);
  // The same air by day: two ways to work it out must agree.
  const g=twilight.grid(35,.1),old=air.solve(35,.1,.08),w=air.daylight(),L=new Float64Array(34);
  for(const [e,turn] of [[75,30],[25,100],[8,170]]){const m=Math.sin(e*RAD),t=m*old.up+Math.cos(e*RAD)*old.flat*Math.cos(turn*RAD);near(twilight.read(g,e*RAD,turn*RAD,1),air.rgb(old.view(m,t,L))[1]*w[1],.05,`sky at ${e} degrees`);}
  const s=scene(film(frame+'\n night(30,40,0.5)')),l=s.lights[0],far=Math.hypot(...l.slice(0,3));
  near(l[1]/far,.5,1e-6,'moon height');near(l[0]/far,Math.sin(40*RAD)*Math.cos(30*RAD),1e-6,'moon heading');
  // A quarter moon gives a tenth of the full one, not half: Allen, Astrophysical Quantities, 1973.
  near(heavens.phaseLight(.25),10**(-.4*2.602),.01,'light of the half moon');near(heavens.phaseLight(.5),1,1e-9,'light of the full moon');
  for(const p of [.15,.25,.35,.5]){const f=heavens.face(p);let lit=0,all=0;for(let y=0;y<512;y++)for(let x=0;x<512;x++)if(Math.hypot(x-255.5,y-255.5)<255){all++;if(f[y*512+x]>.03)lit++;}yes(Math.abs(lit/all-(1-Math.cos(2*PI*p))/2)<.03,`lit part of the face at phase ${p}: ${lit/all}`);}
  const stars=heavens.stars(8000,1),list=Array.from({length:stars.list.length/8},(_,i)=>kelvin.shine(stars.list.slice(8*i+4,8*i+7))).sort((a,b)=>b-a);
  yes(list[0]>60*list[list.length>>1],'a few stars must be much brighter than most');
  yes(scene(film(frame+'\n night(-5,0)')).lights[0].slice(4,7).every(x=>x===0),'a moon under the horizon gives no light');
  say.push(`twilight from 0 to -12 degrees within a factor of ${worst.toFixed(2)} of the measured light`);
}
function words(){
  const bad=(body,what)=>{answers++;assert.throws(()=>scene(film(frame+'\n '+body)),e=>{assert.match(e.message,what);return true;},body);};
  bad('spot(0,3,0, 0,3,0)',/target away from itself/);bad('spot(0,3,0, 0,0,0, 200)',/Width of the spot in degrees must be in/);bad('spot(0,3,0, 0,0,0, 40,2)',/Softness must be in 0..1/);
  bad('kelvin(2700)',/right after a light/);bad('lamp(0,3,0)\n kelvin(5)',/Warmth in kelvin must be in 1000..40000/);bad('day(20)\n kelvin(2700)',/own colour/);
  bad('flicker()',/after a light or a glowing object/);bad('lamp(0,3,0)\n flicker(0.5,9)',/flickers a second must be in/);bad('candle(0,0,0,-1)',/Strength/);
  bad('night(120)',/Moon height/);bad('night(20,0,2)',/Phase/);bad('night(20)\n night(20)',/once/);bad('day(20)\n night(20)',/sun under the horizon/);bad('night(20)\n day(20)',/one sky/);bad('day(-19)',/Sun height must be in -18..90/);
  bad('unseen("me")',/unseen\("camera"\)/);bad('darkness(0,0,0,1,1)',/Amount must be in 0..0.9999/);bad('darkness(0,0,0,-1)',/Radius/);bad('fog(0,0,0,0,1,1)',/Width/);bad('fog(0,0,0,1,1,1,0.3,"zz")',/six hex digits/);
  bad('lights("only","a")',/right after a light/);bad('lamp(0,3,0)\n lights("only","vase")',/No thing has the name "vase"/);bad('tag("a")\n lamp(0,3,0)\n lights("just","a")',/lights\("only"/);bad('flag(0,1,0, 0,1,0)',/target away/);
  bad('for i in 0..1025 { lamp(0,3,i) }',/up to 1024/);
  // Each word has a long name outside a film block, and both give the same film.
  const body=p=>`${p}sky("ffffff")\n ${p}camera(0, 0,2,5, 0,0.5,0, 40,5,0)\n ${p}ball(0,0.5,0,0.5)\n ${p}tag("a")\n ${p}spot(0,3,1, 0,0,0)\n ${p}kelvin(3000)\n ${p}flicker(0.2)\n ${p}lights("not","a")\n ${p}candle(1,0,1)\n ${p}night(20,10)\n ${p}flag(0,2,0, 0,3,1)\n ${p}unseen("shadow")\n ${p}darkness(1,1,1)\n ${p}fog(0,1,0, 3,2,3)\n`;
  const pack=s=>crypto.createHash('sha256').update(Buffer.concat(lights.pack(s).map(x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength)))).digest('hex');
  const long=scene(`on start {\n studio_begin(64,64,24,24)\n studio_sky("ffffff",1.14,0.08,32,5)\n studio_camera(0, 0,2,5, 0,0.5,0, 40,5,0)\n studio_ball(0,0.5,0,0.5)\n studio_tag("a")\n studio_spot(0,3,1, 0,0,0, 40,0.4,30,27,22,0.05)\n studio_kelvin(3000)\n studio_flicker(0.2,2,7)\n studio_lights("not","a")\n studio_candle(1,0,1,1,7)\n studio_night(20,10,0.45,8000,1)\n studio_flag(0,2,0, 0,3,1, 1,0.7)\n studio_unseen("shadow")\n studio_darkness(1,1,1,1,0.98)\n studio_fog(0,1,0, 3,2,3, 0.35,"dfe6ee")\n}`),short=scene(film(body('')));
  assert.equal(pack(short),pack(long));answers++;
  // What a window needs to show a handle and to write a number back.
  const s=compile(write('sites',film(body(''))),new Map(),{callSites:true});
  assert.deepEqual(s.lightFrom.map(d=>d.kind),['spot','candle','night']);assert.deepEqual(s.lights.map(l=>l.kind),['spot','candle','night']);
  assert.equal(s.darks[0].declaration.kind,'darkness');assert.equal(s.fogs[0].declaration.values[3],3);assert(s.lightFrom.every(d=>d.site));assert.equal(s.objects.at(-1).owner.declaration.kind,'flag');answers++;
  // Films that use nothing of this get no new block, so the old programs draw them.
  for(const f of ['first_light','tide','shock_front'])yes(!lights.needed(compile(path.join(root,'examples',f+'.eid'))),f+' must stay with the old program');
}
// ---- Pictures ----
const bin=path.join(root,'film/build/bin/eidolon-film'+(process.platform==='win32'?'.exe':''));
let count=0,running=0;const queue=[];
// A few at a time. Each answer is the raw light of one frame.
function render(body,{size='64x64',spp=256,bounces=1,flags=[],head}={}){
  const text=film(`sky(#000000,1,0,${spp},${bounces})\n `+body,head??`1s at 1 size ${size}`),name='p'+count++;
  return new Promise((done,fail)=>{queue.push(async()=>{
    try{
      const f=write(name,text),out=path.join(dir,name);await bake(compile(f),f+'3',audit([],false));
      await new Promise((ok,no)=>{const p=spawn(bin,['packet','--in',f+'3','--out',out,'--end','1','--raw','--linear','--starburst','0',...flags],{windowsHide:true});let said='';p.stderr.on('data',x=>said+=x);p.stdout.resume();p.on('error',no);p.on('close',c=>c?no(Error(said.slice(0,300))):ok());});
      const b=fs.readFileSync(path.join(out,'000000.rgba32f')),[w,h]=text.match(/size (\d+)x(\d+)/).slice(1).map(Number),d=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
      done({w,h,d,at:(x,y,k=1)=>d[4*(y*w+x)+k],mean:(k=1)=>{let s=0;for(let i=0;i<w*h;i++)s+=d[4*i+k];return s/w/h;},
        part:(x0,y0,x1,y1,k=1)=>{let s=0,n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){s+=d[4*(y*w+x)+k];n++;}return s/n;}});
    }catch(e){fail(e);}
  });pump();});
}
function pump(){while(running<3&&queue.length){running++;queue.shift()().finally(()=>{running--;pump();});}}
const card='linear(0.5,0.5,0.5,1,0,0,0)\n box(0,-0.05,0, 40,0.1,40)';
const over=(h,fov=2)=>`camera(0, 0,${h},0.001, 0,0,0, ${fov},${h},0)`;
async function spots(){
  const at=h=>render(`${over(6,1)}\n ${card}\n spot(0,${h},0, 0,0,0, 30,0.3, 8,8,8)`,{size:'16x16'});
  const wide=`${over(10,20)}\n ${card}\n`,[a,b,c,lamp,spot]=await Promise.all([at(1),at(2),at(4),render(`${wide} lamp(0,3,0, 0.05, 8,8,8)`),render(`${wide} spot(0,3,0, 0,0,0, 40,0.5, 8,8,8)`)]);
  near(a.mean()/b.mean(),4,.005,'twice as far gives a quarter');near(b.mean()/c.mean(),4,.005,'and again');
  // Across the cone: full up to 10 degrees, nothing from 20 on, smooth between.
  const half=10*Math.tan(10*RAD),O=Math.cos(20*RAD),I=Math.cos(10*RAD);let worst=0;
  for(let x=32;x<64;x++){const r=(x+.5-32)/32*half,t=Math.atan(r/3),s=Math.min(1,Math.max(0,(Math.cos(t)-O)/(I-O))),want=s*s*(3-2*s),got=spot.part(x,30,x+1,34)/lamp.part(x,30,x+1,34);worst=Math.max(worst,Math.abs(got-want));}
  answers++;assert(worst<.03,'the edge of the spot is off by '+worst);yes(spot.at(1,32)===0,'no light outside the cone');
  say.push(`spot: inverse square within 0.5%, cone within ${worst.toFixed(3)}`);
}
async function darkness(){
  const wall='linear(1,1,1,1,0,0,1)\n box(0,0,-5, 30,30,0.1)\n',eye='camera(0, 0,0,5, 0,0,0, 20,5,0)\n ';
  const [one,two,inside,bare,under,shade]=await Promise.all([render(eye+wall+'darkness(0,0,0, 1,0.9)',{spp:64}),render(eye+wall+'darkness(0,0,0, 1,0.9)\n darkness(0,0,-2, 1,0.5)',{spp:64}),
    render('camera(0, 0,0,0, 0,0,-1, 1,5,0)\n '+wall+'darkness(0,0,0, 1,0.9)',{spp:64}),render(`${over(6,1)}\n ${card}\n lamp(1.5,3,0, 0.01, 8,8,8)`,{size:'16x16'}),
    render(`${over(6,1)}\n ${card}\n lamp(1.5,3,0, 0.01, 8,8,8)\n darkness(0.75,1.5,0, 0.5,0.8)`,{size:'16x16'}),render(`${over(6,1)}\n ${card}\n lamp(1.5,3,0, 0.01, 8,8,8)\n darkness(-3,1.5,0, 0.5,0.8)`,{size:'16x16'})]);
  // Straight through the middle a tenth is left. Beside it, by the closed form.
  const half=5*Math.tan(10*RAD);let worst=0;
  for(let x=32;x<64;x++){const s=(x+.5-32)/32*Math.tan(10*RAD),d=5*s/Math.hypot(1,s),q=Math.max(0,1-d*d),want=Math.exp(Math.log(.1)*q**2.5);worst=Math.max(worst,Math.abs(one.part(x,31,x+1,33)-want));}
  answers++;assert(worst<.006,'darkness is off its formula by '+worst);
  near(one.part(31,31,33,33),.1,.02,'amount 0.9 leaves a tenth');near(two.part(31,31,33,33)/one.part(31,31,33,33),.5,.02,'two balls multiply');near(inside.mean(),Math.sqrt(.1),.01,'from the middle it is half the way');
  near(under.mean()/bare.mean(),.2,.01,'light of a lamp through darkness');near(shade.mean()/bare.mean(),1,1e-6,'darkness elsewhere takes nothing');
  say.push(`darkness within ${worst.toFixed(4)} of its formula`);
}
async function flags(){
  const look=over(5,24)+`\n ${card}\n lamp(0,3,0, 0.01, 8,8,8)\n`,mirror='camera(0, 0,3,4, 0,0,0, 60,5,0)\n linear(1,1,1,0,1,0,0)\n box(0,-0.05,0, 9,0.1,9)\n linear(1,1,1,1,0,0,1)\n box(0,1.5,-2, 9,1,0.05)\n';
  const [bare,flag,seen,camera,shadow]=await Promise.all([render(look),render(look+' flag(0,1.5,0, 0,3,0.0001, 0.4,0.4)'),render(mirror,{bounces:3}),render(mirror+'unseen("camera")',{bounces:3}),render(mirror+'unseen("shadow")',{bounces:3})]);
  // Half a pixel is 1.7 cm. The flag hides 0.29 m from the eye and shades 0.40 m.
  const m=5*Math.tan(12*RAD),px=x=>Math.round(32+x/m*32);
  yes(flag.at(32,32)===0&&flag.at(px(.34),32)===0&&flag.at(px(-.34),32)===0,'the shadow of the flag must be black');
  near(flag.part(px(.55),28,px(.9),36)/bare.part(px(.55),28,px(.9),36),1,1e-5,'beside the shadow all light is there');
  // The strip is above the floor. Its image in the floor lies below the middle of the picture.
  const top=i=>i.part(0,0,64,13),low=i=>i.part(0,22,64,64);
  yes(top(seen)>.05&&low(seen)>.05,'the strip and its image are seen');yes(top(camera)===0,'the camera must not see it');near(low(camera),low(seen),.02,'the mirror still shows it');yes(top(shadow)===0&&low(shadow)<1e-3,'not even in the mirror');
}
async function chosen(){
  const two=`camera(0, 0,1.5,6, 0,0.5,0, 30,6,0)\n linear(0.5,0.5,0.5,1,0,0,0)\n box(-1,0.5,0,1,1,1)\n tag("left")\n box(1,0.5,0,1,1,1)\n tag("right")\n`,both=await Promise.all(['','lights("only","left")','lights("not","left")'].map(x=>render(two+`lamp(0,2,5, 0.05, 30,30,30)\n ${x}`)));
  const l=i=>i.part(12,28,26,38),r=i=>i.part(38,28,52,38);
  near(l(both[1]),l(both[0]),1e-5,'the chosen thing keeps its light');yes(r(both[1])===0&&l(both[2])===0,'the other gets none');near(r(both[2]),r(both[0]),1e-5,'not means all others');
}
async function fogs(){
  // White fog takes no light away. In an even white world nobody can see it.
  const eye='camera(0, 0,0,6, 0,0,0, 20,5,0)\n linear(0.5,0.5,0.5,1,0,0,0)\n ball(0,-50,0,0.1)\n ',sky=s=>s.replace('sky(#000000','sky(#ffffff');
  const white=async(body,spp,bounces)=>{const f=write('w'+count++,sky(film(`sky(#000000,1,0,${spp},${bounces})\n ${eye}${body}`,'1s at 1 size 32x32'))),out=f+'.d';await bake(compile(f),f+'3',audit([],false));
    await new Promise((ok,no)=>{const p=spawn(bin,['packet','--in',f+'3','--out',out,'--raw','--linear'],{windowsHide:true});p.stdout.resume();p.on('error',no);p.on('close',c=>c?no(Error('the renderer stopped')):ok());});
    const b=fs.readFileSync(path.join(out,'000000.rgba32f'));let s=0;for(let i=0;i<32*32;i++)s+=b.readFloatLE(16*i+4);return s/1024;};
  const [thin,black,thick]=await Promise.all([white('fog(0,0,0, 3,3,3, 0.6, #ffffff)',256,32),white('fog(0,0,0, 3,3,3, 0.6, #000000)',64,8),white('fog(0,0,0, 3,3,3, 1.2, #000000)',64,8)]);
  near(thin,1,.01,'white fog in a white world');yes(black>.25&&black<.75,'black fog swallows light: '+black);yes(thick<black&&thick>black*black*.9,'twice as thick, much darker');
  // A beam shows in fog and not without it, and a thing in the way cuts it.
  const beam='camera(0, 0,1,6, 0,1,0, 25,6,0)\n linear(0,0,0,1,0,0,0)\n box(0,-0.05,0,9,0.1,9)\n spot(-2,1,0, 2,1,0, 14,0.3, 40,40,40)\n ',mist='fog(0,1,0, 5,3,3, 0.15, #ffffff)\n ';
  const [clear,lit,cut]=await Promise.all([render(beam),render(beam+mist),render(beam+mist+'box(0,1,0,0.1,1,1)')]);
  yes(clear.part(36,28,60,36)<1e-4,'no fog, no beam');yes(lit.part(36,28,60,36)>.004,'the beam must be seen: '+lit.part(36,28,60,36));yes(cut.part(40,28,60,36)<.05*lit.part(40,28,60,36),'the box cuts the beam');
  say.push(`white fog loses ${(100*Math.abs(thin-1)).toFixed(1)}% of the light`);
}
async function nights(){
  // A post of one metre under the moon: dark where its shadow must fall, light on the other side.
  const s=`camera(0, 0,9,0.01, 0,0,0, 24,9,0)\n linear(0.5,0.5,0.5,1,0,0,0)\n box(0,-0.05,0, 20,0.1,20)\n box(0,0.5,0, 0.12,1,0.12)\n night(40,120,0.5,0)`,moon='camera(0, 0,1,0, 0,1.5773503,-1, 1,1000,0)\n linear(0.1,0.1,0.1,1,0,0,0)\n box(0,0,0,1,0.1,1)\n night(30,0,0.5,0)';
  const star=size=>render('camera(0, 0,1,0, 0.35,3.9,-3.5, 30,1000,0)\n linear(0.1,0.1,0.1,1,0,0,0)\n box(0,0,0,0.1,0.1,0.1)\n night(-10,0,0.5,8000)',{size,spp:64}),none=render('camera(0, 0,1,0, 0.35,3.9,-3.5, 30,1000,0)\n linear(0.1,0.1,0.1,1,0,0,0)\n box(0,0,0,0.1,0.1,0.1)\n night(-10,0,0.5,0)',{size:'128x128',spp:64});
  const [post,face,small,large,bare]=await Promise.all([render(s,{size:'128x128'}),render(moon,{size:'128x128',spp:64}),star('128x128'),star('512x512'),none]);
  const way=heavens.toward(40,120),len=1/Math.tan(40*RAD)*.75,m=9*Math.tan(12*RAD),spot=k=>{const x=Math.round(64+k*way[0]/Math.hypot(way[0],way[2])*len/m*64),y=Math.round(64+k*way[2]/Math.hypot(way[0],way[2])*len/m*64);return post.part(x-1,y-1,x+2,y+2);};
  yes(spot(-1)<.45*spot(1),`the shadow must fall away from the moon: ${spot(-1)} against ${spot(1)}`);
  // One degree is 128 pixels high. The moon is half a degree and a little.
  const sky=face.at(5,5);let n=0;if(show)console.log('moon',face.at(64,64),'sky',sky);for(let y=0;y<128;y++)for(let x=0;x<128;x++)if(face.at(x,y)>1.7*sky)n++;
  near(2*Math.sqrt(n/PI)/128,.518,.03,'width of the moon in degrees');
  const light=i=>i.mean()-bare.mean();near(light(large)/light(small),1,.05,'stars give the same light at every size of the picture');
}
// The noise filter must not take the stars away. It works on the finished picture.
async function filtered(){
  const f=write('stars',film('sky(#ffffff,1.14,0,32,4)\n camera(0, 0,1,0, 0.35,3.9,-3.5, 40,1000,0)\n paint(#222222)\n box(0,0,0,0.1,0.1,0.1)\n night(-10,0,0.5,8000)','1s at 1 size 640x360'));await bake(compile(f),f+'3',audit([],false));
  const png=require(path.join(root,'film/tools/png')),[raw,clean]=await Promise.all([['--raw'],[]].map((more,i)=>new Promise((ok,no)=>{const out=f+i,p=spawn(bin,['packet','--in',f+'3','--out',out,...more],{windowsHide:true});p.stdout.resume();p.on('error',no);p.on('close',c=>c?no(Error('the renderer stopped')):ok(png.read(path.join(out,'000000.png'))));})));
  const count=p=>{let n=0;for(let y=1;y<p.h-1;y++)for(let x=1;x<p.w-1;x++){const v=(a,b)=>p.rgb[3*((y+b)*p.w+x+a)+1],c=v(0,0);if(c>v(-1,0)&&c>=v(1,0)&&c>v(0,-1)&&c>=v(0,1)&&c>(v(-1,0)+v(1,0)+v(0,1)+v(0,-1))/4+6)n++;}return n;};
  yes(count(raw)>40,'there must be stars to see: '+count(raw));yes(count(clean)>=.95*count(raw),`the filter ate stars: ${count(clean)} of ${count(raw)}`);
}
async function many(){
  const field=(n,extra='')=>{let s='camera(0, 0,3,9, 0,0.6,0, 40,9,0)\n linear(0.5,0.5,0.5,0.8,0,0,0)\n box(0,-0.05,0,24,0.1,24)\n';
    for(let i=0;i<16;i++){const a=i*2.4,r=1+i*.35;s+=`linear(${(.2+.05*((i*7)%10)).toFixed(2)},0.4,0.3,${(i%4)*.25+.1},${i%3?0:1},0,0)\n box(${(r*Math.cos(a)).toFixed(3)},0.4,${(r*Math.sin(a)).toFixed(3)},0.5,0.8,0.5)\n`;}
    for(let i=0;i<n;i++){const a=i*2.39996,r=.52*Math.sqrt(i*200/n),c=[0,2,4].map(k=>((1+.8*Math.cos(i+k))*50/n).toFixed(4));s+=`lamp(${(r*Math.cos(a)).toFixed(3)},${(.4+((i*.37)%1)*1.6).toFixed(3)},${(r*Math.sin(a)).toFixed(3)},0.03,${c})\n`;}
    return s+extra;};
  const off='linear(0,0,0,1,0,0,0)\n box(0,-9,0,0.1,0.1,0.1)\n unseen("shadow")';
  const o={size:'160x90',bounces:4};
  const [ref,got,few,same]=await Promise.all([render(field(200),{...o,spp:2048}),render(field(200),{...o,spp:64}),render(field(24),{...o,bounces:1,spp:512}),render(field(24,off),{...o,bounces:1,spp:512})]);
  let sum=0,all=ref.w*ref.h;for(let i=0;i<all;i++){const y=d=>kelvin.shine(d.subarray(4*i,4*i+3));sum+=((y(got.d)-y(ref.d))/(y(ref.d)+.01))**2;}
  const noise=Math.sqrt(sum/all);answers++;assert(noise<.06,'200 lamps are too noisy: '+noise);
  near(got.mean(),ref.mean(),.01,'200 lamps at 64 rays against 2048');near(same.mean(),few.mean(),.002,'24 lamps in the old and in the new program');
  say.push(`200 lamps at 64 rays: ${(100*noise).toFixed(1)}% noise against 2048 rays`);
}
// The renderer that stays open must draw each film as a fresh one does, whatever came before.
async function rooms(){
  const A='sky(#ffffff,1.2,0.05,16,4)\n night(25,10)\n camera(0, 0,1.5,5, 0,0.8,0, 40,5,0)\n paint(#886655,0.5)\n box(0,-0.05,0,9,0.1,9)\n ball(0,0.5,0,0.5)\n candle(0.9,0,0.6)\n key(0,0.9,0,0.6)\n key(1,1.1,0,0.8)\n fog(0,1,0,4,2,4)\n darkness(-1,1,0,0.7)\n spot(-2,3,1, 0,0,0)\n flag(0,2,1, 0,3,2)';
  let B='sky(#223344,1,0.05,16,4)\n camera(0, 0,1.5,5, 0,0.8,0, 40,5,0)\n paint(#886655,0.5)\n box(0,-0.05,0,9,0.1,9)\n ball(0,0.5,0,0.5)\n area(1,2,1, 0,0,0, 1,1, 9,8,7)\n';for(let i=0;i<23;i++)B+=` lamp(${i%5-2},${1+i%3},${i%4-1},0.05,0.5,0.4,0.3)\n`;
  const C=B+Array.from({length:40},(_,i)=>` lamp(${i%7-3},2,${i%5-2},0.05,0.2,0.2,0.3)`).join('\n'),png=require(path.join(root,'film/tools/png'));
  const files=await Promise.all([A,B,C].map(async(t,i)=>{const f=write('room'+i,film(t,'1s at 24 size 128x96'));await bake(compile(f),f+'3',audit([],false));return f+'3';}));
  const fresh=await Promise.all(files.map(f=>new Promise((ok,no)=>{const p=spawn(bin,['packet','--in',f,'--out',f+'.f','--start','5','--end','6'],{windowsHide:true});p.stdout.resume();p.on('error',no);p.on('close',c=>c?no(Error('the renderer stopped')):ok(png.read(path.join(f+'.f','000005.png')).rgb));})));
  const order=[0,1,2,0,2,1],p=spawn(bin,['room'],{windowsHide:true});let held=Buffer.alloc(0),wake=()=>{};p.stdout.on('data',d=>{held=Buffer.concat([held,d]);wake();});
  const gone=new Promise((_,no)=>{p.on('error',no);p.on('close',()=>no(Error('the open renderer stopped')));});gone.catch(()=>{});
  const answer=async()=>{for(;;){if(held.length>=16){const n=held.readInt32LE(12);if(held.length>=16+n){const a={id:held.readInt32LE(0),w:held.readInt32LE(4),data:held.subarray(16,16+n)};held=held.subarray(16+n);return a;}}await Promise.race([new Promise(ok=>{wake=ok;}),gone]);}};
  await answer();
  for(const [k,i] of order.entries()){
    p.stdin.write(JSON.stringify({id:2*k+1,load:files[i],settings:[]})+'\n');const l=await answer();assert.equal(l.w,0,l.data.toString());
    p.stdin.write(JSON.stringify({id:2*k+2,frame:5,width:128,height:96,spp:16,samples:1,shutter:0})+'\n');const a=await answer();assert.equal(a.w,128,a.data.toString());
    let worst=0;for(let q=0;q<128*96;q++)for(let c=0;c<3;c++)worst=Math.max(worst,Math.abs(a.data[4*q+c]-fresh[i][3*q+c]));
    answers++;assert.equal(worst,0,`film ${i} after others differs by ${worst}`);
  }
  p.stdin.end();
  // An open shutter: the candle is carried along, and its light with it.
  const still=await render(A.replace(/^.*\n/,''),{head:'1s at 24 size 64x48',spp:96,bounces:3}),blur=await render(A.replace(/^.*\n/,''),{head:'1s at 24 size 64x48',spp:96,bounces:3,flags:['--shutter','180','--samples','4']});
  near(blur.mean(),still.mean(),.05,'an open shutter keeps the light');
}
(async()=>{
  const began=Date.now(),time=async(name,fn)=>{const t=Date.now();await fn();if(show)console.log(`-- ${name} ${Date.now()-t} ms`);};
  try{
    await time('kelvin',kelvinColours);await time('flames',flames);await time('skies',skies);await time('words',words);
    if(!process.argv.includes('--pure')){
      if(!fs.existsSync(bin))throw Error('Build the renderer first with node tools/build-studio.js, or use --pure');
      await time('pictures',async()=>{for(const r of await Promise.allSettled([spots(),darkness(),flags(),chosen(),fogs(),nights(),filtered(),many()]))if(r.status==='rejected')throw r.reason;});await time('room',rooms);
    }
    console.log(`Light: ${answers} answers passed in ${((Date.now()-began)/1000).toFixed(0)} s. ${say.join('. ')}.`);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
