'use strict';
// Drawn figures, from a picture to a film. The pictures are made here from exact shapes, so the
// true place, width and colour of everything is known before anything is traced.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),drawn=require('../film/tools/drawn'),bones=require('../film/tools/drawnbones'),{read}=require('../film/tools/edit'),{render}=require('../film/tools/compose'),png=require('../film/tools/png'),pip=require('./pip'),character=require('../tools/character');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eid-drawing-')),at=(...n)=>path.join(dir,...n);
const limits=[],within=(name,value,limit)=>{limits.push(name+' '+(+value.toFixed(3))+' (limit '+limit+')');assert.ok(value<=limit,name+': '+value+' is over the limit '+limit);};
const unpack=f=>{const b=fs.readFileSync(f);return JSON.parse(b[0]===31?zlib.gunzipSync(b):b);};
function make(body,w=320,h=180){fs.writeFileSync(at('scene.eid'),'edit "T" 4s at 24 size '+w+'x'+h+' {\n  card(#4060a0,0,4,0,0,'+w+','+h+')\n'+body+'\n}');return read(at('scene.eid'));}
function picture(p,frame,name){const out=at(name+'.png');fs.rmSync(out,{force:true});render(p,{frame,out,codec:'png'});const{w,rgb}=png.read(out);return{rgb,at:(x,y)=>[...rgb.subarray((y*w+x)*3,(y*w+x)*3+3)]};}
const change=(a,b)=>{let n=0;for(let i=0;i<a.rgb.length;i+=3)if(Math.abs(a.rgb[i]-b.rgb[i])+Math.abs(a.rgb[i+1]-b.rgb[i+1])+Math.abs(a.rgb[i+2]-b.rgb[i+2])>24)n++;return n;};

function words(){
  assert.ok(fs.readFileSync(path.join(root,'examples','pip.ink'),'utf8').trim()===pip.text().trim(),'examples/pip.ink is old. Run node test/pip.js');
  fs.copyFileSync(path.join(root,'examples','pip.ink'),at('pip.ink'));
  const D=(pose='front',more='')=>'  drawn("pip.ink",0,4,"'+pose+'",160,170,150)\n'+more;
  const look=(body,frame,name)=>picture(make(body),frame,name),plain=look(D('front','breath(0)'),12,'plain');
  assert.ok(change(plain,look('',12,'empty'))>3000,'drawn paints nothing');
  const body=plain.at(162,96);assert.ok(Math.abs(body[0]-47)+Math.abs(body[1]-156)+Math.abs(body[2]-149)<12,'the colour of the figure is '+body);
  for(const[name,more,least]of[['mood','mood("surprised",0,0.1)',40],['blink','blink(0.45)',40],['say','say("aaaa",0.2,1)',12],['gaze','gaze(1,0,0,0.1)',8],['flip','flip()',150],['light','light(#ff2000,1,45)',1500],['shadow','shadow(0.3,1,0.6)',150],['ink','ink(3)',300],['move','move(200,170)',1500]])
    assert.ok(change(plain,look(D('front',(name==='breath'?'':'breath(0) ')+more),name==='move'?60:12,name))>=least,name+' changes nothing');
  const walk=make(D('walker','walk(1)')),step=picture(walk,0,'walk0');assert.ok(change(step,picture(walk,24,'walk24'))>2000,'walk does not move it');
  assert.ok(change(look(D('walker','act("stand",0)'),30,'stand'),look(D('walker','act("sit",0)'),30,'sit'))>500,'act changes nothing');
  assert.ok(change(look(D('wave','rate(12)'),0,'wave0'),look(D('wave','rate(12)'),4,'wave2'))>60,'a movement shows one drawing only');
  const shape=look('  shape(#ff0000,0,4,"40,40 120,40 120,120 40,120")\n  gradient("#000000 #ffffff",0,4,200,0,100,180)',0,'shape');
  assert.ok(Math.abs(shape.at(80,80)[0]-255)<4&&shape.at(80,80)[1]<4,'shape');const g=[2,90,177].map(y=>shape.at(250,y)[0]);assert.ok(g[0]<8&&Math.abs(g[1]-128)<8&&g[2]>247,'gradient '+g);
  console.log('ok drawn, shape, gradient, walk, act, mood, blink, say, gaze, light, shadow, ink, flip and rate');
  const no=(body,say)=>assert.throws(()=>make(body),say,body);
  no(D('dance'),/no drawing "dance"/);no('  card(#ffffff,0,4,0,0,9,9) mood("happy")',/after drawn/);no(D('front','mood("hungry")'),/no mood "hungry"/);no(D('front','act("walk")'),/figure with bones/);
  no(D('walker','act("fly")'),/no movement "fly"/);no(D('front','walk(1)'),/no steps/);no(D('front','say(" ")'),/Nothing to say/);no(D('front','blink(9)'),/must be/);no(D('front','gaze(3,0)'),/must be/);
  no('  shape(#ffffff,0,4,"1,1 2,2")',/three points/);no('  gradient("#ffffff",0,4,0,0,9,9)',/two colours/);no('  drawn("nobody.ink",0,4,"front",1,1,100)',/Missing file/);no(D('front','shadow(9)'),/must be/);no(D('front','light(#ffffff,4)'),/must be/);
  console.log('ok fourteen wrong inputs are refused in plain words');
  const same=make(D('walker','walk(1) blink(0.5) shadow() light(#ffb37a)'));picture(same,31,'one');picture(same,7,'other');picture(same,31,'two');
  assert.ok(fs.readFileSync(at('one.png')).equals(fs.readFileSync(at('two.png'))),'the same frame differs between two runs');
  console.log('ok two runs give the same picture to the last bit');
}
function feet(){
  const file=drawn.open(at('pip.ink')),fig=file.figures.walker,tall=194;
  for(const[move,limit]of[['walk',.15],['run',.6]]){
    const T=bones.track(fig,[{act:move,at:0}],6,24,{}),slides=[];let away=0;
    for(let i=1;i<T.length;i++)for(const[k,f]of['footN','footF'].entries())if(T[i].ground[k]&&T[i-1].ground[k]){
      const P=[T[i-1],T[i]].map(q=>{const W=bones.stand(fig,q.turn,q.root)[f];return fig.bones[f].sole.map(p=>bones.go(W,p));}),low=P[0][0][1]+P[1][0][1]<P[0][1][1]+P[1][1][1]?0:1;
      slides.push(Math.hypot(P[1][low][0]-P[0][low][0],P[1][low][1]-P[0][low][1])/tall*100);
    }
    away=Math.abs(T.at(-1).root[0]-T[0].root[0])/tall;slides.sort((a,b)=>a-b);assert.ok(slides.length>40&&away>1,move+' stays where it is');
    // In percent of the figure's height. Standing 1.7 m tall, 0.1 percent are 1.7 mm.
    within(move+': a planted foot slides, 95 of 100 pictures, percent of the height',slides[Math.floor(slides.length*.95)],limit);
  }
  console.log('ok a planted foot stays where it is');
}
// --- exact pictures: every shape knows how far a point is from its edge
const disc=(x,y,r)=>(u,v)=>Math.hypot(u-x,v-y)-r,slab=(x,y,a,b,r)=>(u,v)=>{const p=Math.abs(u-x)-a+r,q=Math.abs(v-y)-b+r;return Math.hypot(Math.max(p,0),Math.max(q,0))+Math.min(Math.max(p,q),0)-r;};
const way=(pts,w)=>(u,v)=>{let d=1e9;for(let i=1;i<pts.length;i++){const[a,b]=[pts[i-1],pts[i]],x=b[0]-a[0],y=b[1]-a[1],t=Math.min(1,Math.max(0,((u-a[0])*x+(v-a[1])*y)/(x*x+y*y)));d=Math.min(d,Math.hypot(u-a[0]-x*t,v-a[1]-y*t));}return d-w/2;};
const around=(f,w)=>(u,v)=>Math.abs(f(u,v))-w/2,bow=(x,y,r,a,b,n=40)=>Array.from({length:n+1},(_,i)=>{const t=a+(b-a)*i/n;return[x+r*Math.cos(t),y+r*Math.sin(t)];});
function paint(w,h,list,paper){
  const o=new Uint8Array(w*h*4),N=4;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const s=[0,0,0];let n=0;const P=paper?paper(x,y):null;
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=x+(i+.5)/N,v=y+(j+.5)/N;let c=P;for(const[f,k]of list)if(f(u,v)<=0)c=k;if(c){n++;for(let z=0;z<3;z++)s[z]+=c[z];}}
    const q=(y*w+x)*4;if(n)for(let z=0;z<3;z++)o[q+z]=Math.round(s[z]/n);o[q+3]=Math.round(255*n/(N*N));
  }
  return o;
}
const INK=[24,16,22],RED=[214,92,72],SKIN=[244,214,170],BLUE=[58,110,172];
// Head, body with an arm that leaves a hole, three lines of known width, and a blue patch.
function known(x,y,k=1){
  const X=u=>x+u*k,Y=v=>y+v*k,lines=[{pts:[[X(-22),Y(-150)],[X(-22),Y(-70)]],w:2*k},{pts:[[X(-6),Y(-90)],[X(36),Y(-120)]],w:3.4*k},{pts:bow(X(0),Y(-232),16*k,.35,Math.PI-.35),w:2.6*k}],head=disc(X(0),Y(-235),42*k),body=slab(X(0),Y(-97),52*k,97*k,20*k),arm=around(disc(X(60),Y(-130),30*k),12*k);
  return{lines,hole:[X(66),Y(-130)],seen:[[RED,X(-36),Y(-40)],[SKIN,X(-14),Y(-252)],[BLUE,X(24),Y(-44)]],shapes:[[around(disc(X(60),Y(-130),30*k),18*k),INK],[arm,RED],[body,INK],[slab(X(0),Y(-97),49*k,94*k,17*k),RED],[disc(X(24),Y(-44),15*k),BLUE],[head,INK],[disc(X(0),Y(-235),39*k),SKIN],...lines.map(l=>[way(l.pts,l.w),INK])]};
}
function run(...args){const r=spawnSync(process.execPath,[path.join(root,'tools','eid.js'),'character',...args],{encoding:'utf8',windowsHide:true});return{code:r.status,out:r.stdout+r.stderr};}
function tracing(){
  const W=190,H=300,K=known(80,290);fs.mkdirSync(at('single'));drawn.save(at('single','hero-front.png'),W,H,paint(W,H,K.shapes));
  for(let i=0;i<3;i++)drawn.save(at('single','hero-nod_'+i+'.png'),W,H,paint(W,H,known(80+i*2,290).shapes));
  const first=run(at('single'),'--name','hero','--flat','no');assert.equal(first.code,0,first.out);assert.match(first.out,/nod \(3\)/);assert.match(first.out,/cannot yet: blink/);
  const F=unpack(at('single','hero.ink')),d=F.drawings.front,X=p=>[p[0]-d.at[0],d.at[1]-p[1]];assert.ok(d&&F.clips.nod.drawings.length===3);
  // Every line: where it runs and how wide it is, between its ends.
  const all=d.lines.flatMap(l=>l.w.map((w,i)=>[l.d[i*2],l.d[i*2+1],w]));let off=0,wide=0,mean=0;
  const dense=d.lines.flatMap(l=>{const o=[];for(let i=1;i<l.w.length;i++)for(let k=0;k<8;k++){const t=k/8,m=(a,b)=>a+(b-a)*t;o.push([m(l.d[i*2-2],l.d[i*2]),m(l.d[i*2-1],l.d[i*2+1]),m(l.w[i-1],l.w[i])]);}return o;});assert.ok(all.length);
  for(const l of K.lines){const way=[0,0];for(let i=2;i<=18;i++){const u=i/20*(l.pts.length-1),j=Math.min(l.pts.length-2,Math.floor(u)),t=u-j,p=[0,1].map(z=>l.pts[j][z]+(l.pts[j+1][z]-l.pts[j][z])*t),q=X([p[0]+8,p[1]+8]);
    const b=dense.reduce((a,c)=>{const e=Math.hypot(c[0]-q[0],c[1]-q[1]);return e<a.e?{e,w:c[2],c}:a;},{e:1e9});off=Math.max(off,b.e);way[0]+=(b.c[0]-q[0])/17;way[1]+=(b.c[1]-q[1])/17;wide=Math.max(wide,Math.abs(b.w-l.w)/l.w);}mean=Math.max(mean,Math.hypot(...way));}
  return{K,F,d,off,wide,mean};
}
module.exports={paint,known,disc,slab,way,around};
function pictures(){
  try{character.python();}catch(e){console.log('NOT TESTED: tracing and the sheet. '+e.message);return false;}
  const{K,d,off,wide,mean}=tracing();
  // The single drawings get eight points of clear paper on each side, and their places count from there.
  within('a traced line is away from the true one, points, worst place',off,.4);within('a whole line lies to one side, points',mean,.27);within('its width is wrong by a part of it, worst place',wide,.15);
  const out=at('copy.png'),r=spawnSync(process.execPath,[path.join(root,'film/tools/drawn.js'),at('single','hero.ink'),'--drawing','front','--out',out,'--sheet','206,316','--feet',d.at[0]+','+d.at[1],'--scale','1','--paper','#00ff00'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const{w,rgb}=png.read(out),see=(x,y)=>[...rgb.subarray((Math.round(y)*w+Math.round(x))*3,(Math.round(y)*w+Math.round(x))*3+3)];let worst=0;
  for(const[c,x,y]of K.seen)worst=Math.max(worst,...see(x+8,y+8).map((v,i)=>Math.abs(v-c[i])));within('a traced colour is wrong, of 255',worst,2);
  assert.deepEqual(see(K.hole[0]+8,K.hole[1]+8),[0,255,0],'the hole under the arm is filled');
  const m=JSON.parse(fs.readFileSync(at('single','hero-parts','steps.json'),'utf8')).measured.front;within('the outline is away, points',m.edge,.08);within('the whole copy differs, of 255',m.colour,2.5);
  console.log('ok a drawing with known lines, widths and colours comes back');
  const ink=fs.statSync(at('single','hero.ink')).mtimeMs,t=Date.now(),again=run(at('single'),'--name','hero','--flat','no');assert.equal(again.code,0,again.out);assert.match(again.out,/already done[\s\S]*already done/);assert.equal(fs.statSync(at('single','hero.ink')).mtimeMs,ink);within('the second run takes, seconds',(Date.now()-t)/1000,4);
  const film=read(at('single','hero.eid'));assert.equal(film.layers.length,3);console.log('ok eid character keeps what is done and writes a film that runs');
  sheet();marked();return true;
}
function sheet(){
  const W=760,H=420,paper=(x,y)=>[214+x/W*6,216+y/H*5,221],ids=[known(110,370),known(360,372,.97),known(600,368)],list=ids.flatMap(k=>k.shapes),shade=[110,360,600].map(x=>(u,v)=>Math.hypot((u-x)/80,(v-372)/13));
  const P=paint(W,H,list,(x,y)=>{const c=paper(x,y),s=Math.min(...shade.map(f=>f(x+.5,y+.5))),k=1-.34*Math.max(0,1-s);return c.map(v=>v*k);});drawn.save(at('sheet.png'),W,H,P);
  const r=run(at('sheet.png'),'--name','trio');assert.equal(r.code,0,r.out);assert.match(r.out,/3 whole figures \(front, side, back\)/);assert.match(r.out,/in flat colours/);
  const m=JSON.parse(fs.readFileSync(at('trio-parts','steps.json'),'utf8')).measured;assert.equal(Object.keys(m).length,3);
  for(const n of['front','back']){within('flat colours, '+n+': the copy differs, of 255',m[n].colour,1.5);within('flat colours, '+n+': the outline is away, points',m[n].edge,.1);}
  // This one was drawn 3 percent smaller. It is enlarged first, and that makes its edges softer than the copy.
  within('flat colours, side, drawn smaller: the copy differs, of 255',m.side.colour,3.5);within('flat colours, side, drawn smaller: the outline is away, points',m.side.edge,.2);
  const A=spawnSync(character.python(),['-c','import sys,json;from PIL import Image;a=Image.open(sys.argv[1]).convert("RGBA");print(json.dumps([a.width,a.height,a.tobytes().hex()]))',at('trio-parts','front.png')],{encoding:'utf8',maxBuffer:1<<28}),[w,h,x]=JSON.parse(A.stdout),B=Buffer.from(x,'hex');
  // The same figure without any paper is the truth. Find where the cut one lies on it.
  const T=paint(W,H,ids[0].shapes);let best=null;for(let dy=60;dy<110;dy++)for(let dx=20;dx<70;dx++){let e=0;for(let y=8;y<h-8;y+=9)for(let u=4;u<w-4;u+=5){const a=(y*w+u)*4+3,b=((y+dy)*W+u+dx)*4+3;e+=Math.abs(B[a]-(T[b]??0));}if(!best||e<best.e)best={e,dx,dy};}
  let sum=0,n=0,halo=0,out=0;for(let y=0;y<h;y++)for(let u=0;u<w;u++){const a=(y*w+u)*4,b=((y+best.dy)*W+u+best.dx)*4,t=T[b+3]??0,c=B[a+3];if(t>0&&t<255){n++;sum+=Math.abs(t-c)/255;for(let z=0;z<3;z++)halo+=Math.abs(T[b+z]*t-B[a+z]*c)/255/3;}else if(t===0)out=Math.max(out,c);}
  within('cut out: the soft edge is wrong by, of 1',sum/n,.03);within('cut out: light rim around the figure, of 255',halo/n,8);within('cut out: what is left of paper and shadow, of 255',out,10);
  const q=[Math.round(ids[0].hole[0]-best.dx),Math.round(ids[0].hole[1]-best.dy)];assert.equal(B[(q[1]*w+q[0])*4+3],0,'the gap under the arm is not clear');
  console.log('ok a sheet with shadows is cut into single figures');
}
// Eyes and mouth marked by hand, in points of the picture: then a traced drawing blinks and speaks.
function marked(){
  const file=drawn.load(at('pip.ink')),face=file.drawings.front.face,plain={...file.drawings.front};delete plain.face;const k=2,W=180,H=420,foot=[90,400],s=new drawn.Sheet(W,H);fs.mkdirSync(at('face'));
  drawn.paint(s,file,plain,{x:foot[0],y:foot[1],scale:k});drawn.save(at('face','front.png'),W,H,s.rgba());
  // Single drawings get eight points of clear paper on each side. Places count in NAME-parts/front.png.
  const P=(x,y)=>[foot[0]+8+x*k,foot[1]+8-y*k],list=d=>Array.from({length:d.length/2},(_,i)=>P(d[i*2],d[i*2+1])),spot=([x,y,a,b])=>[...P(x,y),a*k,b*k];
  const hand={front:{face:{colours:face.colours,eyes:face.eyes.map(e=>({top:list(e.top),low:list(e.low),lid:list(e.lid),iris:spot(e.iris),shine:e.shine.map(spot)})),brows:face.brows.map(b=>({d:list(b.d),w:b.w.map(v=>v*k)})),mouth:{d:list(face.mouth.d),w:face.mouth.w.map(v=>v*k)}}}};
  fs.writeFileSync(at('hand.json'),JSON.stringify(hand));const r=run(at('face'),'--name','pal','--touch',at('hand.json'));assert.equal(r.code,0,r.out);assert.match(r.out,/blink, speak and show moods \(front\)/);fs.copyFileSync(at('face','pal.ink'),at('pal.ink'));
  const D=more=>'  drawn("pal.ink",0,4,"front",160,170,150)\n breath(0) '+more,still=picture(make(D('')),12,'pal0');for(const[name,more]of[['blink','blink(0.45)'],['mood','mood("surprised",0,0.1)'],['say','say("aaaa",0.2,1)']])assert.ok(change(still,picture(make(D(more)),12,'pal_'+name))>=12,'a marked face does not '+name);
  console.log('ok a traced drawing with marked eyes and mouth blinks, speaks and shows moods');
}
function wrong(){
  const bad=(say,...args)=>{const r=run(...args);assert.equal(r.code,1,r.out);assert.match(r.out,say);assert.doesNotMatch(r.out,/\n\s+at /,'a stack of code lines is no answer');};
  bad(/Give the character a name/,at('single'));bad(/nothing at/,at('nowhere'),'--name','x');bad(/letters, numbers/,dir,'--name','../x');bad(/no option --fast/,dir,'--name','x','--fast');bad(/whole number/,dir,'--name','x','--colours','900');
  try{character.python();}catch{return;}
  fs.mkdirSync(at('none'));bad(/no pictures/,at('none'),'--name','x');
  let s=7;const noise=()=>(s=(s*48271)%2147483647)/2147483647,o=new Uint8Array(200*160*4);for(let y=0;y<160;y++)for(let x=0;x<200;x++){const q=(y*200+x)*4,v=128+90*Math.sin(x/9)*Math.cos(y/7)+60*noise();o[q]=v;o[q+1]=v*.8;o[q+2]=v*.6;o[q+3]=255;}
  fs.mkdirSync(at('photo'));drawn.save(at('photo','me.png'),200,160,o);const r=run(at('photo'),'--name','me');assert.equal(r.code,0,r.out);assert.match(r.out,/not made\s+with one command yet/);for(const t of['fit_face','film_person','trace_skin','trace_hair'])assert.ok(r.out.includes(t),t);assert.ok(!fs.existsSync(at('photo','me.ink')));
  assert.deepEqual(character.titles(['a/hero-walk_0.png','a/hero-walk_1.png','a/hero-front.png']),['walk_0','walk_1','front']);assert.deepEqual(character.titles(['a/walk_0.png','a/walk_1.png']),['walk_0','walk_1']);assert.deepEqual(character.titles(['a/hero walk 0.png','a/hero walk 1.png']),['walk_0','walk_1']);
  console.log('ok wrong input is answered in plain words, photos are told the honest way');
}
if(require.main===module)try{words();feet();const full=pictures();wrong();for(const l of limits)console.log('   '+l);console.log(full?'All drawing checks passed':'Drawing checks passed without tracing');}finally{fs.rmSync(dir,{recursive:true,force:true});}
