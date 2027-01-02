'use strict';
// Words for light and darkness in films: spot, kelvin, flicker, candle, night,
// flag, unseen, darkness, fog, tag and lights. build.js hands each call over
// with what it knows of the film, and packet.js asks for the block that the
// renderer reads (film/src/Lanterns.cs). Films without them write no block.
const T=require('three');
const kelvin=require('./kelvin'),candle=require('./candle');
const MOST=1024;
const kinds=new Set(['spot','kelvin','flicker','candle','night','flag','unseen','darkness','fog','tag','lights']);
function range(x,min,max,what){if(!Number.isFinite(x)||x<min||x>max)throw Error(`${what} must be in ${min}..${max}`);}
function room(scene){if(scene.lights.length>=MOST)throw Error(`Use up to ${MOST} lights`);}
// A flame is mostly calm and now and then it ducks. The sum of slow waves, all
// slower than `speed` a second, has no more tops than that. The curve over it
// only bends it, so a light never flashes more often than the rule allows.
const SLOW=2.4;
function flicker(amount,speed,seed){
  const next=require('./space').random(seed),waves=[.23,.41,.62,.83,1].map((f,i)=>({f:f*speed,a:[.34,.26,.20,.12,.08][i],p:2*Math.PI*next()}));
  const calm=x=>1-amount*Math.pow(.5-.5*x,2.2);
  let mean=0;for(let i=0;i<64;i++)mean+=calm(Math.sin((i+.5)*Math.PI/32)*.62)/64;
  return t=>calm(waves.reduce((s,w)=>s+w.a*Math.sin(2*Math.PI*w.f*t+w.p),0))/mean;
}
function aim(x,y,z,tx,ty,tz,what){
  const d=[tx-x,ty-y,tz-z],l=Math.hypot(...d);
  if(!(l>1e-6))throw Error(what+' needs a target away from itself');
  return d.map(n=>n/l);
}
// One word. Returns what the next fade, kelvin, flicker or lights will act on.
function word(kind,v,film){
  const {scene,lit,last,add,declaration}=film,[x,y,z,a,b,c,d]=v;
  const light=what=>{if(lit?.kind!==0)throw Error(`Use ${what} right after a light`);return lit.light;};
  switch(kind){
    case 'spot':{
      const [wide,soft,red,green,blue,radius]=v.slice(6);
      room(scene);range(wide,.1,170,'Width of the spot in degrees');range(soft,0,1,'Softness');range(Math.min(red,green,blue),0,1e9,'Light');range(radius,0,100,'Radius of the lamp');
      const way=aim(x,y,z,a,b,c,'A spot'),half=wide*Math.PI/360,spot=[x,y,z,radius,red,green,blue];
      // The way, and the cosines of the outer and the inner edge.
      spot.axes=[...way,Math.cos(half),Math.cos(half*(1-soft)),0];spot.kind='spot';scene.lights.push(spot);
      return {kind:0,light:spot};
    }
    case 'kelvin':{
      const l=light('kelvin');
      range(x,1000,40000,'Warmth in kelvin');
      if(l.kind==='night'||l.axes?.[5]===-1)throw Error('The sun and the moon have their own colour. Use kelvin after a lamp, area, spot or candle');
      const bright=kelvin.shine(l.slice(4,7));
      kelvin.colour(x).forEach((n,k)=>{l[4+k]=n*bright;});
      l.kelvin=x;(l.changes??=[]).push(declaration);return lit;
    }
    case 'flicker':{
      range(x,0,1,'Amount');range(y,.05,SLOW,'Speed in flickers a second');
      if(lit?.kind!==0&&!(lit?.kind===1&&lit.object.paint[6]>0))throw Error('Use flicker right after a light or a glowing object');
      const on=lit.light??lit.object,all=scene.flickers??=[],old=all.find(f=>f.on===on);
      const row={on,amount:x,speed:y,seed:z,declaration};
      if(old)Object.assign(old,row);else all.push(row);
      return lit;
    }
    case 'candle':{
      room(scene);range(a,0,1000,'Strength');
      const wax=new T.Matrix4().setPosition(x,y,z),paint=[.80,.70,.52,.42,0,.12,0],black=[.018,.015,.012,.9,0,0,0];
      add(wax,[{mesh:candle.wax(b),paint,kin:0x80000000},{mesh:candle.wick(b),paint:black,kin:0x80000000}]);
      const owner=last(),top=candle.TALL+candle.WICK*.30,l=[x,y+top+.5*candle.FLAME,z,.0075,...kelvin.colour(2100).map(n=>n*1.15*a)];
      l.axes=[0,0,0,0,0,0];l.kind='candle';scene.lights.push(l);
      (scene.flames??=[]).push({light:l,owner,at:[0,top,0],tall:candle.FLAME,seed:b,declaration});
      (scene.flickers??=[]).push({on:l,amount:.30,speed:2,seed:b,declaration});
      (scene.links??=new Map()).set(l,{how:'not',mask:0x80000000});
      return {kind:0,light:l};
    }
    case 'night':{
      const [height,heading,phase,stars,strength]=v;
      range(height,-90,90,'Moon height');range(heading,-360,360,'Heading');range(phase,0,1,'Phase');range(stars,0,20000,'Stars');range(strength,.0001,1000,'Strength');
      if(scene.night)throw Error('Use night once');
      if(scene.horizon&&!scene.heavens)throw Error('A night needs the sky for itself. Use it without horizon and with the sun under the horizon');
      room(scene);
      const H=require('./heavens'),sky=H.night(height,heading,phase,stars,strength),l=[...sky.way.map(n=>n*H.FAR),H.FAR*H.WIDE,...sky.light.map(n=>n*H.FAR*H.FAR)];
      l.axes=[0,0,0,0,0,-1];l.kind='night';scene.lights.push(l);scene.night={light:l,sky,declaration};scene.haze??=.05;
      heavens(scene,sky);return {kind:0,light:l};
    }
    case 'flag':{
      const [wide,high]=v.slice(6);
      range(wide,.001,1000,'Width');range(high,.001,1000,'Height');
      const n=aim(x,y,z,a,b,c,'A flag'),up=Math.abs(n[1])>.9999?new T.Vector3(0,0,1):new T.Vector3(0,1,0),m=new T.Matrix4().lookAt(new T.Vector3(...n),new T.Vector3(),up).setPosition(x,y,z);
      add(m,[{mesh:new T.BoxGeometry(wide,high,.004),paint:[.012,.012,.012,.95,0,0,0],unseen:2}]);
      last().flag=true;return undefined;
    }
    case 'unseen':{
      const how={camera:1,shadow:2}[x];
      if(!how)throw Error('Use unseen("camera") for a thing that mirrors still show, or unseen("shadow") for one that leaves only its shadow');
      const owner=last(),own=scene.objects.filter(o=>o.owner===owner);
      if(own.some(o=>o.mesh.splats))throw Error('A captured scene cannot be made unseen');
      for(const o of own)o.unseen=how;
      return lit;
    }
    case 'darkness':{
      const [r,amount]=v.slice(3);
      range(r,.001,1e5,'Radius');range(amount,0,.9999,'Amount');
      if((scene.darks??=[]).length>=256)throw Error('Use up to 256 balls of darkness');
      const dark={x,y,z,radius:r,amount};Object.defineProperties(dark,{declaration:{value:declaration}});scene.darks.push(dark);
      return {kind:6,object:dark};
    }
    case 'fog':{
      const [w,h,deep,density,hex]=v.slice(3);
      for(const [n,what] of [[w,'Width'],[h,'Height'],[deep,'Depth']])range(n,.01,1e5,what);
      range(density,0,1000,'Density');
      if((scene.fogs??=[]).length>=64)throw Error('Use up to 64 banks of fog');
      const bank={x,y,z,width:w,height:h,depth:deep,density,color:film.color(hex)};Object.defineProperties(bank,{declaration:{value:declaration}});scene.fogs.push(bank);
      return {kind:6,object:bank};
    }
    case 'tag':{
      if(!/^[a-zA-Z][a-zA-Z0-9_ -]*$/.test(x))throw Error('Use a name of letters, such as tag("vase")');
      const bit=group(scene,x),owner=last();
      for(const o of scene.objects)if(o.owner===owner)o.kin=(o.kin??0)|bit;
      (scene.tagged??=new Set()).add(x);return lit;
    }
    case 'lights':{
      const l=light('lights'),links=scene.links??=new Map(),old=links.get(l);
      if(x!=='only'&&x!=='not')throw Error('Use lights("only","name") or lights("not","name"). Name things with tag("name")');
      if(old?.names&&old.how!==x)throw Error('One light is for some things only, or for all but some. Use "only" or "not", not both');
      const bit=group(scene,y),names=[...old?.names??[],y];
      // The light of a candle never falls on its own wax.
      links.set(l,{how:x,mask:((old?.mask&&(old.names||x==='not')?old.mask:0)|bit)>>>0,names,line:declaration.line});
      (l.changes??=[]).push(declaration);return lit;
    }
  }
}
// Each name has one bit. The last one belongs to the wax of candles.
function group(scene,name){
  const all=scene.groups??=new Map();
  if(!all.has(name)){if(all.size>=31)throw Error('Use up to 31 names for things');all.set(name,(1<<all.size)>>>0);}
  return all.get(name);
}
// Two skies add up: the last light of day and the moon.
function heavens(scene,sky){
  const H=require('./heavens'),all=scene.heavens??=[];all.push(sky);
  const p=H.panorama(all);all.data=p.data;scene.horizon={data:p.data,rotation:0,gain:1};scene.ground=p.ground;scene.air=p.mean;
}
function dusk(v,scene){
  const [height,heading,haze,strength]=v;room(scene);
  if(scene.horizon&&!scene.heavens)throw Error('Use one sky: day or horizon');
  const H=require('./heavens'),sky=H.dusk(height,heading,haze,strength);scene.haze=haze;
  const l=[...sky.way.map(n=>n*H.FAR),H.FAR*Math.tan(.2666*Math.PI/180),...sky.light.map(n=>n*H.FAR*H.FAR)];
  l.axes=[0,0,0,0,0,-1];l.kind='day';scene.lights.push(l);scene.twilight={height,lux:sky.lux,lift:sky.lift};
  heavens(scene,sky);return {kind:0,light:l};
}
// After the last word. The sky of a night or a twilight keeps its own colours.
function settle(scene){
  for(const l of scene.links?.values()??[])for(const n of l.names??[])if(!scene.tagged?.has(n))throw Error(`No thing has the name "${n}". Write tag("${n}") after it`);
  if(scene.heavens){
    if(scene.horizon.data!==scene.heavens.data)throw Error('Use one sky. A night goes with a sun under the horizon, not with day above it or with horizon');
    scene.sky=[1,1,1];scene.mist??=scene.air;
  }
}
// Levels over time for the renderer: what fade says, times what flicker does.
function levels(scene){
  const own=(scene.fades??[]).filter(f=>f.kind!==6);
  if(!scene.flickers?.length)return own;
  const {sample}=require('./packet'),rest=[...own],made=[];
  for(const f of scene.flickers){
    const at=rest.findIndex(t=>(t.light??(t.kind===1?t.object:undefined))===f.on),old=at<0?null:rest.splice(at,1)[0],wave=flicker(f.amount,f.speed,f.seed);
    const isLight=scene.lights.includes(f.on),keys=Array.from({length:scene.frames},(_,i)=>{const t=i/scene.fps;return [t,wave(t)*(old?sample(old.keys,t,scene.curve)[0]:1)];});
    made.push({...(old??(isLight?{kind:0,light:f.on}:{kind:1,object:f.on})),keys});
  }
  return [...rest,...made];
}
const needed=scene=>scene.lights.length>24||scene.darks||scene.fogs||scene.flames||scene.heavens||scene.links||scene.lights.some(l=>l.kind==='spot')||scene.objects.some(o=>o.unseen);
// The block of the packet. Numbers in the order in which Lanterns.cs reads them.
function pack(scene){
  if(!needed(scene))return [];
  const {darks=[],fogs=[],flames=[],lights,objects,frames,fps}=scene,{sample}=require('./packet'),out=[];
  const uint=(...v)=>out.push(new Uint32Array(v)),floats=(...v)=>out.push(new Float32Array(v));
  const spots=lights.filter(l=>l.kind==='spot'),unseen=objects.filter(o=>o.unseen),linked=!!scene.links?.size;
  const level=thing=>{
    const f=scene.fades?.find(t=>t.kind===6&&t.object===thing);
    uint(f?1:0);if(f)out.push(Float32Array.from({length:frames},(_,i)=>sample(f.keys,i/fps,scene.curve)[0]));
  };
  uint(0x4554494C,darks.length,fogs.length,flames.length,spots.length,unseen.length,linked?1:0,scene.heavens?1:0);
  // How bright a flame looks. A true one would be a white hole beside a room that it lights.
  floats(6);
  // amount is the share of light that dies on the way through the middle.
  for(const d of darks){floats(d.x,d.y,d.z,d.radius,-Math.log(1-d.amount));level(d);}
  fogs.forEach((f,i)=>{
    const wisp=Math.min(1.6,Math.max(.10,.55*Math.min(f.height,Math.sqrt(f.width*f.depth))));
    floats(f.x,f.y,f.z,f.density,f.width/2,f.height/2,f.depth/2,wisp,...f.color,i+1);level(f);
  });
  for(const f of flames){
    uint(lights.indexOf(f.light),objects.findIndex(o=>o.owner===f.owner&&!o.child));floats(...f.at,f.tall,f.seed);
    const light=levels(scene).find(t=>t.light===f.light),sway=[1,2,3].map(k=>flicker(1,.9+.3*k,f.seed*31+k)),base=Math.cbrt(Math.max(.05,Math.min(8,kelvin.shine(f.light.slice(4,7))/1.15)));
    const row=new Float32Array(frames*4);
    for(let i=0;i<frames;i++){
      const t=i/fps,l=light?sample(light.keys,t,scene.curve)[0]:1;
      // It ducks when it is weak, and its tip wanders.
      row.set([l,.16*(sway[0](t)-1),.16*(sway[1](t)-1),base*(.80+.20*Math.min(1.4,l))*(1+.05*(sway[2](t)-1))],4*i);
    }
    out.push(row);
  }
  for(const s of spots){uint(lights.indexOf(s));floats(...s.axes.slice(0,5));}
  for(const o of unseen)uint(objects.indexOf(o),o.unseen);
  if(linked){
    out.push(Uint32Array.from(objects,o=>(o.kin??0)>>>0));
    out.push(Uint32Array.from(lights.flatMap(l=>{const k=scene.links.get(l);return k?[k.how==='only'?1:2,k.mask]:[0,0];})));
  }
  if(scene.heavens){
    const moon=scene.night?.sky.moon,all=scene.heavens.map(s=>s.stars).filter(s=>s.list.length),most=all.sort((a,b)=>b.list.length-a.list.length)[0];
    out.push(new Int32Array([moon?lights.indexOf(scene.night.light):-1]));
    floats(...(moon?[...moon.east,...moon.north,...moon.toward,moon.wide,...moon.shine]:[1,0,0,0,1,0,0,0,1,1,0,0,0]),...scene.ground);
    uint(most?.side??1,most?most.list.length/8:0);
    if(most)out.push(most.cells,most.list);
    if(moon)out.push(moon.face);
  }
  return out;
}
module.exports={kinds,word,dusk,settle,levels,pack,flicker,needed,MOST};
