'use strict';
const T=require('three'),{Kit,mat}=require('./kit');
const {random,terrain}=require('./space');
const {pose}=require('./packet');
const TAU=Math.PI*2;
function rooftop(seed,drops,duration){
  const k=new Kit(),rng=random(seed),height=terrain(seed+31),field=terrain(seed);
  const charcoal=mat('26303d',.56,.62),iron=mat('364252',.32,.68,.44),black=mat('141e27',.53,.21);
  const amber=mat('ff8938',.34,.3,.2,6),blue=mat('69d9ff',.29,.1,.4,5);
  const dot=mat('ff3d12',.35,.04,.3,12),white=mat('e4faff',.28,.13,.04,10);
  const stripe=mat('c2aa81',.42,.24,.1);
  // One continuous surface with wet and dry patches and sub-centimetre transverse ripples.
  const surfaces=[mat('1e2931',.135,.24,.62),mat('303740',.19,.25,.5),mat('303942',.29,.26,.4),mat('293341',.48,.21,.23)];
  const N=210,side=9,indices=surfaces.map(()=>[]),vert=[];
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){
    const x=(j/N-.5)*side,z=(i/N-.5)*side;
    const wet=field(x*1.6,z*2.7,.3);
    const y=.009*(height(x*3,z*14,.6)-.55)*(.6+wet)+.0018*(rng()-.5)-.002;
    vert.push(x,y,z);
    if(i&&j){
      const o=i*(N+1)+j;
      const group=wet<.416?0:wet<.516?1:wet<.58?2:3;
      indices[group].push(o-N-2,o-1,o,o-N-2,o,o-N-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vert,3));
  geo.setIndex(indices.flat());geo.computeVertexNormals();
  for(let i=0;i<4;i++){geo.setIndex(indices[i]);k.part(surfaces[i],geo);}
  k.block(black,0,-.091,0,20,.14,18);
  for(const r of [1.71,1.794,2.77]){
    for(let i=0;i<192;i++){
      const a=i/192*TAU;
      if(r===1.71&&rng()<.22 || r>2&&i%7===0)continue;
      k.block(r>2?iron:stripe,Math.sin(a)*r,-.002,Math.cos(a)*r,TAU*r/192*.998,.006,r<1.78?.031:.013,0,0,a);
    }
  }
  for(const s of [-1,1]){
    for(let i=-5;i<=5;i++){
      k.block(iron,i*.84,.006,s*2.96,.826,.07,.29);
      for(let j=0;j<12;j++) k.block(black,i*.84-.37+j*.066,.043,s*2.96,.038,.007,.21);
    }
    const glow=s<0?amber:blue;
    for(const z of [-2.9,-1.5,0,1.5]){
      const x=s*2.93;
      k.block(iron,x,1.04,z,.176,2.08,.18,.012);
      k.block(black,x,1.03,z,.221,.9,.214,.015);
      k.block(glow,x-s*.115,1.04,z,.013,.78,.073);
      k.block(glow,x,1.87,z,.179,.063,.184);
      k.block(black,x,.156,z,.38,.312,.35,.018);
      k.bar(iron,[x,.04,z],[x+s*.74,.04,z],.05);
    }
    for(let j=0;j<4;j++) k.bar(iron,[s*2.93,.36+j*.41,-2.9],[s*2.93,.36+j*.41,3],.019);
    const x=s*2.59,z=-3.48;
    for(let i=-1;i<=1;i+=2)k.bar(iron,[x+i*.167,.02,z],[x+i*.167,4.39,z],.037);
    for(let i=0;i<11;i++)k.bar(charcoal,[x-.16,i*.39,z],[x+.16,i*.39+.38,z],.016);
    for(const y of [2.4,2.71]){
      k.block(black,x,y,z,.97,.297,.25,.021);
      for(let i=-1;i<=1;i++)k.block(i?glow:white,x+i*.299,y,z+.13,.249,.225,.025,.007);
    }
    k.block(black,x,1.1,z,.61,1.7,.3,.025);
    for(let j=0;j<8;j++)k.block(iron,x,.56+j*.051,z+.171,.518,.026,.057);
    for(let i=0;i<3;i++)k.block(glow,x-.114+i*.067,1.48,z+.16,.018,.116,.018);
  }
  for(let j=-5;j<=5;j++){
    k.block(iron,j*.946,.362,-3.85,.937,.74,.5,.006);
    k.block(black,j*.946,.37,-3.58,.86,.467,.112);
    for(let i=0;i<8;i++)k.block(charcoal,j*.946,.18+.055*i,-3.513,.82,.025,.031);
    k.block(j<0?amber:blue,j*.946,.772,-3.72,.736,.028,.072);
    k.bar(iron,[j*.946,.752,-3.91],[j*.946,1.413,-3.91],.026);
  }
  for(const y of [1.02,1.4])k.bar(iron,[-5,y,-3.91],[5,y,-3.91],.019);
  // A dense background of mostly dark offices, with lit floors set into the facades.
  const windows=['ffa250','d3edff','83bfff','ffc784','57bbee'].map((h,i)=>mat(h,.44,.3,0,[1.34,.76,.53,.77,1.27][i]));
  const skyline=['1a2c3c','182739','121d2b','152332'].map((h,i)=>mat(h,.77,.11,0,.24+i*.07));
  for(let depth=0;depth<3;depth++){
    const z=-9-depth*8;
    for(let j=-7;j<=7;j++){
      const x=j*2.54+rng()*1.08+depth*.75;
      const size=1.6+1.04*rng(),top=1+depth*2.5+5.9*rng();
      const fz=z-rng()*3;
      k.block(skyline[(j+depth+20)%4],x,top*.5-2,fz,size,top+4,2);
      if(rng()<.72) {
        k.bar(black,[x,top,fz],[x,top+1.9,fz],.052);
        k.oval(dot,x,top+1.924,fz,.038,.048,.045);
        k.block(rng()>.56?windows[4]:windows[2],x+size*.475,top*.5,fz+1.01,.021,top,.02);
      }
      const cols=5+Math.floor(rng()*4),glass=windows[Math.floor(rng()*5)];
      for(let y=-1.52;y<top-.24;y+=.401){
        if(rng()<.47)continue;
        for(let i=1;i<cols;i++) {
          if(rng()<.46)continue;
          k.block(rng()<.76?glass:windows[Math.floor(rng()*5)],x+(i/cols-.5)*size,y,fz+1.012,size*.63/cols,.064+rng()*.078,.015);
        }
      }
    }
  }
  const parts=k.finish();
  // Moving curtains of small tapered drops. No position wraps inside a shutter.
  const rain=mat('9cb4cc',.23,.52,.5,.265);
  for(let layer=0;layer<5 && drops;layer++){
    const sheet=new Kit();
    const speed=4.8+.55*layer;
    for(let i=layer;i<drops;i+=5){
      const x=rng()*9-5, y=rng()*(5+duration*speed),z=-5.4+rng()*7.32;
      const h=.025+rng()**2*.123;
      sheet.bar(rain,[x,y,z],[x-h*.095,y+h,z],.0012,.00023,3);
    }
    parts.push(...sheet.finish((_,t)=>pose(t*speed*.095,-speed*t,0)));
  }
  return parts;
}
module.exports=rooftop;
