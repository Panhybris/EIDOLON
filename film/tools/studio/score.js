'use strict';
// Weather and instruments made from arithmetic. No recordings, no samples.
const {random}=require('./space');
const rate=48000,TAU=2*Math.PI;
const kinds=['rain','wind','sea','thunder','strings','choir','bell','creak'];
// One resonance of a voice or a room (Robert Bristow-Johnson's published
// band-pass form).
function band(freq,q){
  const w=TAU*freq/rate,a=Math.sin(w)/(2*q),b0=a/(1+a),a1=-2*Math.cos(w)/(1+a),a2=(1-a)/(1+a);
  let x1=0,x2=0,y1=0,y2=0;
  return x=>{const y=b0*(x-x2)-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y;};
}
const ease=(t,n,a,b)=>Math.min(1,t/a,(n-t)/b);
function voice(kind,length,hz,seed){
  const rnd=random(seed),noise=()=>2*rnd()-1;
  if(kind==='rain'){
    let low=0,high=0,drop=0,body=band(2600+hz,.6);
    return t=>{
      const n=noise();low+=.02*(n-low);high+=.5*(n-high);
      if(rnd()<.0009)drop=.5+rnd();drop*=.994;
      return (.20*(n-high)+.35*body(n)+.6*low+.10*drop*body(noise()))*ease(t,length,1.2,1.6);
    };
  }
  if(kind==='wind'){
    const a=band(hz,3),b=band(hz*1.9,5);
    return t=>{const n=noise(),g=.55+.3*Math.sin(TAU*.13*t+seed)+.15*Math.sin(TAU*.37*t);return (2.6*a(n)+1.1*b(n)*g)*g*ease(t,length,1.5,1.8);};
  }
  if(kind==='sea'){
    let low=0,mid=0;
    return t=>{const n=noise();low+=.006*(n-low);mid+=.09*(n-mid);
      const w=.5+.5*Math.sin(TAU*t/hz+seed);return (3.4*low*(.5+.5*w)+.5*(mid-low)*w*w*w)*ease(t,length,1,1.4);};
  }
  if(kind==='thunder'){
    // Sound from the near and far ends of the channel arrives seconds apart.
    const claps=Array.from({length:22},(_,i)=>[i?.05+length*.55*Math.pow(rnd(),1.7):0,(i?.25+.6*rnd():1.3),.05+.3*rnd()]);
    let low=0,deep=0,crack=0;
    return t=>{
      let e=0;for(const [at,g,tau] of claps)if(t>at)e+=g*Math.exp(-(t-at)/tau)*(1-Math.exp(-(t-at)*700));
      const n=noise();low+=.030*(n-low);deep+=.0065*(n-deep);crack+=.42*(n-crack);
      return (2.4*low+7*deep+.5*crack*Math.exp(-t*7))*e*.62*ease(t,length,.002,.8);
    };
  }
  if(kind==='bell'){
    const parts=[[.5,.5,1],[1,1,.8],[1.19,.6,.55],[1.5,.4,.5],[2,.6,.4],[2.74,.3,.25],[3.76,.2,.18]];
    return t=>parts.reduce((s,[f,g,d])=>s+g*Math.sin(TAU*hz*f*t)*Math.exp(-t/(length*.35*d)),0)*.3*ease(t,length,.003,.2);
  }
  if(kind==='creak'){
    const b=band(hz,14),c=band(hz*2.7,18);let phase=0;
    return t=>{phase+=(26+30*Math.sin(3*t))/rate;const p=phase%1<.04?1:0;return 9*(b(p)+.6*c(p))*ease(t,length,.05,.15);};
  }
  // Bowed strings and voices: several players, each a little off, in motion.
  const choir=kind==='choir',players=Array.from({length:choir?9:7},()=>({f:hz*Math.pow(2,(rnd()-.5)*(choir?.022:.014)),p:rnd(),v:4.7+1.3*rnd(),o:rnd()*6}));
  const shape=choir?[[band(620,7),1],[band(1050,9),.55],[band(2750,11),.22]]:[[band(420,1.1),.8],[band(1250,1.4),.55],[band(2900,1.8),.2]];
  let low=0;
  return t=>{
    let s=0;
    for(const q of players){
      q.p+=q.f*(1+(choir?.0065:.0042)*Math.min(1,t)*Math.sin(TAU*q.v*t+q.o))/rate;q.p-=Math.floor(q.p);
      s+=2*q.p-1;
    }
    s=s/players.length+(choir?.10:.03)*noise();
    low+=TAU*hz*1.2/rate*(s-low);
    let y=.55*low;for(const [f,g] of shape)y+=g*2.1*f(s);
    return y*ease(t,length,choir?1.1:.9,1.5);
  };
}
// Echo of a wide stone room: four combs and two all-passes per side
// (Manfred Schroeder, 1962).
function room(buffer,wet){
  for(const side of [0,1]){
    const combs=[1687,1931,2053,2251].map(n=>({b:new Float32Array(n+side*37),i:0,l:0})),pass=[347,113].map(n=>({b:new Float32Array(n+side*11),i:0}));
    for(let i=side;i<buffer.length;i+=2){
      const x=buffer[i];let y=0;
      for(const c of combs){const o=c.b[c.i];c.l+=.32*(o-c.l);c.b[c.i]=x+.86*c.l;c.i=(c.i+1)%c.b.length;y+=o;}
      y*=.25;
      for(const p of pass){const o=p.b[p.i],v=y+.6*o;p.b[p.i]=v;p.i=(p.i+1)%p.b.length;y=o-.6*v;}
      buffer[i]=x+wet*y;
    }
  }
}
// Adds every sound that touches this section to an interleaved stereo buffer.
// Music starts four seconds early, so the room is already ringing when a
// film is delivered in several pieces.
function play(sounds,buffer,start){
  const lead=4*rate,music=new Float32Array(buffer.length+2*lead);
  sounds.forEach(([kind,at,length,hz,gain,pan],n)=>{
    const tuned=['strings','choir','bell'].includes(kind),into=tuned?music:buffer;
    for(const side of [0,1]){
      const make=voice(kind,length,hz,n*977+side*31+7),level=gain*Math.sqrt((1+(side?pan:-pan))/2)*1.41;
      const first=Math.round(at*rate)-start+(tuned?lead:0),count=Math.round(length*rate);
      for(let j=0;j<count;j++){
        const v=make(j/rate),i=2*(first+j)+side;
        if(i>=0&&i<into.length)into[i]+=level*v;
      }
    }
  });
  room(music,.9);
  for(let i=0;i<buffer.length;i++)buffer[i]+=music[i+2*lead];
}
module.exports={kinds,play};
