'use strict';
// The sky without a sun above the horizon: twilight down to 18 degrees under it,
// and the night with its moon, stars and Milky Way. The air is that of air.js.
// Nothing comes from a picture or a catalogue. Stars are drawn by rule from a
// number, and the face of the moon is put together from the places and sizes of
// its dark plains and from craters thrown at random.
const twilight=require('./twilight'),kelvin=require('./kelvin'),{random}=require('./space');
const W=2048,H=512,PI=Math.PI,RAD=PI/180,FAR=4000;
const WIDE=.2590*RAD;                       // half the width of the moon in the sky
const shine=kelvin.shine,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x);};
// Film for lamp light makes moonlight blue, and cinema has taught us to see night so.
const COOL=[.72,.90,1.36];
// How bright a sky is shown. By day a film sets its own exposure. When the sun goes
// under, the light falls a hundred thousand times, and a camera opens up. So does
// this: strength 1 is a picture that a photographer would take, a little darker for
// every degree. The true light stays in `lux`.
const SHOWN=[[-18,.010],[-12,.020],[-6,.042],[0,.055]];
function shownAt(height){
  let i=0;while(i<SHOWN.length-2&&height>SHOWN[i+1][0])i++;
  const [a,x]=SHOWN[i],[b,y]=SHOWN[i+1];return Math.exp(Math.log(x)+(Math.log(y)-Math.log(x))*clamp((height-a)/(b-a)));
}
function toward(height,heading){
  const a=heading*RAD,f=Math.cos(height*RAD);return [Math.sin(a)*f,Math.sin(height*RAD),-Math.cos(a)*f];
}
// Adds a sky that was worked out over height and turn from the sun to a panorama.
function lay(map,g,heading,gain){
  const across=new Float64Array(W);
  for(let x=0;x<W;x++){let d=Math.abs(((x+.5)/W-.5)*2*PI-heading*RAD)%(2*PI);across[x]=d>PI?2*PI-d:d;}
  const c=[0,0,0];
  for(let y=0;y<H;y++){const row=twilight.row(g,PI/2-(y+.5)*PI/(2*H));for(let x=0;x<W;x++){row(across[x],c);const o=(y*W+x)*3;map[o]+=gain[0]*c[0];map[o+1]+=gain[1]*c[1];map[o+2]+=gain[2]*c[2];}}
}
function lump(x,y,z,seed){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=[x-i,y-j,z-k].map(t=>t*t*(3-2*t));let sum=0;
  for(let n=0;n<8;n++){
    const a=n&1,b=n>>1&1,c=n>>2;let h=Math.imul(i+a,1597334677)^Math.imul(j+b,-482951495)^Math.imul(k+c,-1496170881)^Math.imul(seed,668265263);
    h=Math.imul(h^h>>>15,2146121005);h=Math.imul(h^h>>>13,-2071254358);h=(h^h>>>16)>>>0;
    sum+=h/4294967296*(a?f[0]:1-f[0])*(b?f[1]:1-f[1])*(c?f[2]:1-f[2]);
  }
  return sum;
}
const cloudy=(d,scale,seed,n=5)=>{let s=0,a=.5,t=0;for(let i=0;i<n;i++){s+=a*lump(d[0]*scale,d[1]*scale,d[2]*scale,seed+i);t+=a;a*=.55;scale*=2.07;}return s/t;};
// The Milky Way: a soft band around the sky, wider and warmer towards its heart,
// with dark lanes of dust along its middle.
const POLE=(()=>{const v=[.62,.34,.71],l=Math.hypot(...v);return v.map(x=>x/l);})();
const HEART=(()=>{const a=[-.25,.50,-.83],d=a[0]*POLE[0]+a[1]*POLE[1]+a[2]*POLE[2],v=a.map((x,i)=>x-d*POLE[i]),l=Math.hypot(...v);return v.map(x=>x/l);})();
function milk(d){
  const b=Math.asin(clamp(d[0]*POLE[0]+d[1]*POLE[1]+d[2]*POLE[2],-1,1))/RAD;
  if(Math.abs(b)>34)return [0,0,0];
  const near=Math.max(0,d[0]*HEART[0]+d[1]*HEART[1]+d[2]*HEART[2]),heart=near**6,wide=6.5+6*heart;
  const puffs=cloudy(d,5,31,4),band=Math.exp(-Math.pow(Math.abs(b+2.5*(cloudy(d,3,57,3)-.5))/wide,1.35)),fade=ease((34-Math.abs(b))/14);
  const lane=ease((cloudy(d,9,77)-.40-.030*Math.abs(b-.8))*6)*Math.exp(-(((b-.8)/(4.5+3*heart))**2));
  const grain=.85+.3*lump(d[0]*150,d[1]*150,d[2]*150,9)*lump(d[0]*61,d[1]*61,d[2]*61,10)*2;
  const light=grain*fade*band*(.28+1.05*heart)*(.60+.85*ease((puffs-.3)*2.2))*(1-.84*lane);
  const warm=.2+.6*heart;
  return [light*(.80+.22*warm),light*(.92+.05*warm),light*(1.16-.26*warm)];
}
// It is the same every night, so it is drawn once, at half the size, and kept.
let band=null;
function river(){
  if(band)return band;
  const w=W/2,h=H/2,small=new Float32Array((w+1)*(h+1)*3);
  for(let y=0;y<=h;y++){
    const e=PI/2-Math.max(.25,y*2-.5)*PI/(2*H),s=Math.sin(Math.max(0,e)),c=Math.cos(e);
    for(let x=0;x<=w;x++){const a=((x%w*2+.5)/W-.5)*2*PI;small.set(milk([Math.sin(a)*c,s,-Math.cos(a)*c]),(y*(w+1)+x)*3);}
  }
  band=new Float32Array(W*H*3);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=x>>1,j=Math.min(h-1,(y+1)>>1),f=(x&1)/2,g=y&1?0:.5,o=(j*(w+1)+i)*3,u=o+(w+1)*3;
    for(let k=0;k<3;k++)band[(y*W+x)*3+k]=(1-g)*((1-f)*small[o+k]+f*small[o+3+k])+g*((1-f)*small[u+k]+f*small[u+3+k]);
  }
  return band;
}
// How much of a star's light the air lets through, in red, green and blue.
const thin=y=>{const m=1/(Math.max(0,y)+.045);return [.07,.12,.24].map(t=>Math.exp(-t*(m-.95)));};
// Each half step in brightness has 1.8 times as many stars, as in the real sky:
// few are bright and most are at the edge of what can be seen.
const SIDE=96;
function stars(count,level,seed=42){
  if(!(count>0)||!(level>0))return {side:1,list:new Float32Array(0),cells:null};
  const next=random(seed),cells=Array.from({length:SIDE*SIDE},()=>[]);
  const faint=6.5+Math.log10(count/9000)/.51;
  for(let i=0;i<count;i++){
    let d,keep;
    // Faint stars crowd in the Milky Way, because that is what it is made of.
    do{const z=2*next()-1,a=2*PI*next(),s=Math.sqrt(1-z*z);d=[s*Math.cos(a),z,s*Math.sin(a)];keep=next();}while(keep>.30+.70*Math.exp(-(((d[0]*POLE[0]+d[1]*POLE[1]+d[2]*POLE[2])/.15)**2)));
    put(d,faint+Math.log10(Math.max(1e-9,next()))/.51);
  }
  // Between them lie many more that only a good lens shows one by one. Their dust makes the band.
  for(let i=0;i<5*count;i++){
    const z=2*next()-1,a=2*PI*next(),s=Math.sqrt(1-z*z),d=[s*Math.cos(a),z,s*Math.sin(a)];
    if(d[1]>.004&&next()<1.6*milk(d)[1])put(d,faint+2.2*Math.sqrt(next()));
  }
  function put(d,m){
    const pick=next(),spread=next()-.5;
    if(d[1]<=.004)return;
    // Blue giants, suns and red giants, in the shares that the eye sees.
    const warm=pick<.46?9800*Math.exp(.75*spread):pick<.68?6100*Math.exp(.25*spread):4150*Math.exp(.35*spread);
    const c=kelvin.colour(warm),through=thin(d[1]),flux=1.4e-5*level*Math.pow(10,-.4*Math.max(-1,m));
    const way=1+.22*clamp((2.2-m)/3),row=[...d,way,...c.map((x,k)=>x*flux*through[k]),0];
    const u=.5+.5*d[0]/Math.sqrt(1+d[1]),v=.5+.5*d[2]/Math.sqrt(1+d[1]),reach=.0075;
    for(let y=Math.max(0,Math.floor((v-reach)*SIDE));y<=Math.min(SIDE-1,Math.floor((v+reach)*SIDE));y++)
      for(let x=Math.max(0,Math.floor((u-reach)*SIDE));x<=Math.min(SIDE-1,Math.floor((u+reach)*SIDE));x++)cells[x+SIDE*y].push(row);
  }
  const starts=new Uint32Array(SIDE*SIDE+1);cells.forEach((c,i)=>starts[i+1]=starts[i]+c.length);
  return {side:SIDE,list:Float32Array.from(cells.flat(2)),cells:starts};
}
// Dark plains of the moon: latitude, longitude, half height, half width in
// degrees, and how dark. Then young craters with bright rays.
const PLAINS=[[33,-16,18,19,1],[28,17.5,11,11.5,1],[8.5,31,10.5,14,1],[17,59,7.5,9.5,1],[-7.5,51.5,13,9,.85],[-15,34.5,5.5,5.5,.85],[-24,-38.5,6.5,6.5,.95],[-21,-16.5,9.5,11.5,.8],
  [20,-57,26,15,.95],[2,-46,16,13,.9],[-9,-27,11,12,.75],[57,-4,4,34,.7],[13,3.5,4.5,5.5,.8],[2.5,1.5,4.5,6,.7],[7,-10,6,8,.72],[-5,-44,9,10,.8],[14,86,7,5,.7],[57,81,5,9,.5],[38,30,4,5,.55],[45,-34,6,7,.9]];
const RAYS=[[-43.3,-11.3,2.6,34,1],[9.6,-20.1,2.7,13,.85],[8.1,-38,1.3,9,.8],[23.7,-47.5,1.2,7,1],[-8.9,60.9,2,11,.6],[16,46.8,1,5,.8],[-20.3,-68.6,1.3,7,.6],[61,-1,1.2,8,.5]];
const FACE=512;let bare=null;
function ground(){
  if(bare)return bare;
  const tone=new Float32Array(FACE*FACE),high=new Float32Array(FACE*FACE),next=random(1609),at=(la,lo)=>[Math.cos(la*RAD)*Math.sin(lo*RAD),Math.sin(la*RAD),Math.cos(la*RAD)*Math.cos(lo*RAD)];
  const plains=PLAINS.map(([la,lo,h,w,dark])=>{const c=at(la,lo),e=[Math.cos(lo*RAD),0,-Math.sin(lo*RAD)],n=[-Math.sin(la*RAD)*Math.sin(lo*RAD),Math.cos(la*RAD),-Math.sin(la*RAD)*Math.cos(lo*RAD)];return {c,e,n,h:Math.sin(h*RAD),w:Math.sin(w*RAD),dark};});
  const young=RAYS.map(([la,lo,r,reach,bright])=>({c:at(la,lo),r:r*RAD,reach:reach*RAD,bright}));
  for(let y=0;y<FACE;y++)for(let x=0;x<FACE;x++){
    const u=2*x/(FACE-1)-1,v=2*y/(FACE-1)-1,q=1-u*u-v*v;
    if(q<-.03)continue;
    const d=[u,v,Math.sqrt(Math.max(0,q))],rough=cloudy(d,5.5,11),fine=cloudy(d,19,23,4);let dark=0;
    for(const p of plains){
      const a=(d[0]*p.e[0]+d[1]*p.e[1]+d[2]*p.e[2])/p.w,b=(d[0]*p.n[0]+d[1]*p.n[1]+d[2]*p.n[2])/p.h,front=d[0]*p.c[0]+d[1]*p.c[1]+d[2]*p.c[2];
      if(front<=0)continue;
      dark=Math.max(dark,p.dark*ease((1.10-Math.hypot(a,b)+1.5*(rough-.5)+.5*(fine-.5))*3.2));
    }
    let t=.80+.28*(fine-.5)+.22*(rough-.5)-dark*(.41+.20*(rough-.5)-.12*(fine-.5));
    for(const c of young){
      const g=Math.acos(clamp(d[0]*c.c[0]+d[1]*c.c[1]+d[2]*c.c[2],-1,1));
      if(g>c.reach*1.6)continue;
      const ex=d[0]-c.c[0],ey=d[1]-c.c[1],turn=Math.atan2(ey,ex),streak=ease((lump(turn*5.5+40*c.r,7.7,3.3,5)+.6*lump(turn*14,1.1,9.3,6)-.78)*2.6);
      t+=c.bright*(.20*Math.exp(-((g/(c.r*1.5))**2))+.32*streak*Math.exp(-g/(c.reach*.55))*ease(g/c.r-.8)*(.6+.8*fine));
    }
    tone[y*FACE+x]=clamp(t,.2,1.15);high[y*FACE+x]=.0045*(rough-.5)*(1-dark)+.0030*(fine-.5)*(1-.8*dark);
  }
  // Craters: many small ones and few large ones, fewer on the plains.
  for(let i=0;i<1500;i++){
    const z=next(),a=2*PI*next(),s=Math.sqrt(1-z*z),c=[s*Math.cos(a),s*Math.sin(a),z],r=Math.min(.056,.0070*Math.pow(1-.995*next(),-.50)),soft=.35+.65*next();
    const px=Math.round((c[0]+1)/2*(FACE-1)),py=Math.round((c[1]+1)/2*(FACE-1)),w=Math.ceil(1.9*r*FACE/2)+1;
    if(tone[py*FACE+px]<.60&&next()<.8)continue;
    for(let y=Math.max(0,py-w);y<=Math.min(FACE-1,py+w);y++)for(let x=Math.max(0,px-w);x<=Math.min(FACE-1,px+w);x++){
      const u=2*x/(FACE-1)-1,v=2*y/(FACE-1)-1,q=1-u*u-v*v;if(q<=0)continue;
      const g=Math.hypot(u-c[0],v-c[1],Math.sqrt(q)-c[2])/r;if(g>1.9)continue;
      high[y*FACE+x]+=soft*r*(g<1?.17*(g*g-1)+.055:.055*Math.exp(-(((g-1)/.28)**2)));
    }
  }
  return bare={tone,high};
}
// Moonlight is not like the light of a ball of chalk. The full face is flat and
// bright to its rim, because dust hides its own shadows (Lommel and Seeliger).
const faces=new Map();
function face(phase){
  const key=phase.toFixed(4);if(faces.has(key))return faces.get(key);
  const {tone,high}=ground(),out=new Float32Array(FACE*FACE),t=2*PI*phase,sun=[Math.sin(t),0,-Math.cos(t)];
  for(let y=0;y<FACE;y++)for(let x=0;x<FACE;x++){
    const u=2*x/(FACE-1)-1,v=2*y/(FACE-1)-1,r=Math.hypot(u,v),q=Math.sqrt(Math.max(.0004,1-Math.min(1,r*r))),i=y*FACE+x;
    if(r>1.02)continue;
    // The slope of the ground tilts the face towards the sun or away from it.
    const X=Math.min(FACE-2,Math.max(1,x)),Y=Math.min(FACE-2,Math.max(1,y)),j=Y*FACE+X,s=(FACE-1)/4,hx=(high[j+1]-high[j-1])*s,hy=(high[j+FACE]-high[j-FACE])*s,rim=ease((1-r)*14);
    const n=[u-rim*hx*2.5,v-rim*hy*2.5,q],l=Math.hypot(...n),in_=(n[0]*sun[0]+n[1]*sun[1]+n[2]*sun[2])/l,base=u*sun[0]+q*sun[2];
    // The shadow side is lit by the Earth, a little.
    out[i]=tone[i]*(2*Math.max(0,in_)/(Math.max(0,in_)+q+.02)*ease((base+.06)/.10)+.006);
  }
  if(faces.size>8)faces.clear();faces.set(key,out);return out;
}
// How much light the whole moon sends, full moon is one. Away from full it falls
// much faster than the lit part of the face: Allen, Astrophysical Quantities, 1973.
function phaseLight(phase){const a=Math.abs(180-360*phase);return Math.pow(10,-.4*(.026*a+4e-9*a**4));}
const MOON=.66;
function night(height,heading,phase,count,strength){
  const map=new Float32Array(W*H*3),way=toward(height,heading),power=phaseLight(phase)*strength*MOON,up=height>0;
  let light=[0,0,0];
  if(up){
    const g=twilight.grid(Math.max(.05,height),.05);
    light=g.sun.map((x,k)=>x*COOL[k]*power);lay(map,g,heading,COOL.map(x=>x*power));
  }
  // Starlight and the glow of the air itself. It looks brighter without a moon,
  // because the eye and the camera open up.
  const dim=1-.86*clamp(up?phaseLight(phase)*ease(height/8):0),floor=.0135*strength*dim,stream=.027*strength*dim,milky=river();
  const white=[.62,.92,1.42];
  for(let y=0;y<H;y++){
    const e=PI/2-(y+.5)*PI/(2*H),s=Math.sin(e),through=thin(s),base=.72+1.1*Math.pow(1-s,5)*(1-.45*Math.exp(-s/.03));
    for(let x=0;x<W;x++){
      const o=(y*W+x)*3;
      for(let k=0;k<3;k++)map[o+k]+=floor*white[k]*base+stream*milky[o+k]*through[k];
    }
  }
  // The eye turns the moon so that its lit side points to where the sun went.
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);};
  const right=norm(cross(way,Math.abs(way[1])>.999?[0,0,1]:[0,1,0])),over=cross(right,way),tilt=(phase<.5?-1:1)*18*RAD*Math.abs(Math.sin(2*PI*phase));
  const east=right.map((x,i)=>x*Math.cos(tilt)+over[i]*Math.sin(tilt)),north=over.map((x,i)=>x*Math.cos(tilt)-right[i]*Math.sin(tilt));
  const through=up?thin(way[1]):[0,0,0];
  return {map,way,light,stars:stars(count,strength*(.55+.45*dim)),moon:up?{east,north,toward:way,wide:Math.tan(WIDE),face:face(phase),
    // Shown as bright as a film can hold. The true moon is a thousand times brighter than the land.
    shine:[1.02,.97,.88].map((x,k)=>1.5*Math.min(1.6,Math.sqrt(strength))*x*through[k])}:null};
}
function dusk(height,heading,haze,strength){
  const g=twilight.grid(height,haze),ground=twilight.onGround(g),mean=(shine(ground)-shine(g.sun)*Math.max(0,g.up))/PI,map=new Float32Array(W*H*3);
  const lift=Math.exp(ease(1-height)*Math.log(shownAt(Math.min(0,height))/Math.max(1e-12,mean)))*strength;
  lay(map,g,heading,[lift,lift,lift]);
  // The first stars come out when the sun is five degrees under, the last at eighteen.
  const level=Math.pow(clamp((-height-5)/12),1.4);
  if(level>.3)for(let y=0,milky=river();y<H;y++){
    const t=thin(Math.sin(PI/2-(y+.5)*PI/(2*H)));
    for(let x=0;x<W;x++)for(let k=0,o=(y*W+x)*3;k<3;k++)map[o+k]+=.013*strength*(level-.3)*milky[o+k]*t[k];
  }
  return {map,way:toward(height,heading),light:height>0?g.sun.map(x=>x*lift):[0,0,0],stars:stars(6000,level*strength),moon:null,lift,lux:shine(ground)*128000};
}
// Sum of several skies as the panorama that the renderer reads, and the light
// that the land below the horizon sends back. Land is dark: 8 parts in 100.
function panorama(skies){
  const {DataUtils}=require('three'),out=new Uint16Array(W*H*3),sum=[0,0,0];
  for(let y=0;y<H;y++){
    const e=PI/2-(y+.5)*PI/(2*H),w=Math.sin(e)*Math.cos(e)*(PI/(2*H))*(2*PI/W);
    for(let x=0;x<W;x++)for(let k=0;k<3;k++){
      let v=0;for(const s of skies)v+=s.map[(y*W+x)*3+k];
      sum[k]+=v*w;out[y*W+x+[2,0,1][k]*W*H]=DataUtils.toHalfFloat(v);
    }
  }
  const ground=sum.map((x,k)=>.08/PI*(x+skies.reduce((a,s)=>a+s.light[k]*Math.max(0,s.way[1]),0)));
  return {data:Buffer.from(out.buffer),ground,mean:sum.map(x=>x/PI)};
}
// The sky of a film is asked for again at every change of a word. Keep the last few.
const kept=new Map();
function keep(name,fn,...v){
  const key=name+v.join(',');if(!kept.has(key)){if(kept.size>=6)kept.delete(kept.keys().next().value);kept.set(key,fn(...v));}
  return kept.get(key);
}
const day=(...v)=>keep('day',require('./air').day,...v);
module.exports={day,dusk:(...v)=>keep('dusk',dusk,...v),night:(...v)=>keep('night',night,...v),panorama,face,phaseLight,stars,FAR,WIDE,COOL,MOON,toward};
