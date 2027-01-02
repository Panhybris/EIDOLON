'use strict';
// People who are alive. They breathe, blink, never stand quite still, and look
// at things as people do: the eyes jump first and stay on the spot while the
// head follows softly, and the neck and the chest come last and turn less.
// Written from published measurements:
//   the smoothest way to move (Flash and Hogan, 1985), movements that overlap
//   add up (Flash and Henis, 1991), how long an eye takes for a jump (Bahill,
//   Clark and Stark, 1975; Carpenter, 1988), how head and eyes share a turn
//   (Guitton and Volle, 1987; Stahl, 1999), lids that close fast and open
//   slowly, often during a turn (Evinger and others, 1991 and 1994).
const DEG=180/Math.PI,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const glide=u=>u<=0?0:u>=1?1:u*u*u*(10+u*(6*u-15));
// A head gets going a little faster than it settles.
const settle=u=>u<=0?0:u>=1?1:glide(u**.86);
function dice(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// A slow, smooth wander between -1 and 1.
function wander(seed,t,hertz) {
  let sum=0;
  for(const [k,a] of [[1,.7],[2.3,.3]]) {
    const x=t*hertz*k+seed*7.31,i=Math.floor(x),f=x-i,at=n=>dice(Math.imul(n+4099,2654435761)^Math.imul(seed+k*10|0,40503))()*2-1;
    const [p,q,r,s]=[at(i-1),at(i),at(i+1),at(i+2)];
    sum+=a*(q+.5*f*(r-p+f*(2*p-5*q+4*r-s+f*(3*(q-r)+s-p))));
  }
  return sum;
}
// Eyes do not rest on one point. Every half second or so they jump a little.
function glances(own,end) {
  const out=[[-1,0,0]];
  for(let t=.2;t<end+1;t+=.3+1.1*own()**1.5){const wide=own()<.3?1.1:.32;out.push([t,wide*(own()*2-1),.7*wide*(own()*2-1)]);}
  return out;
}
function blinks(own,end,looks) {
  const out=[];
  let t=.9+2*own();
  while(t<end+1){out.push([t,.94+.06*own()]);t+=2+3.6*own();}
  // A wide turn of the eyes brings a blink with it.
  for(const k of looks)if(k.second>0&&k.wide>20){
    for(let i=out.length-1;i>=0;i--)if(Math.abs(out[i][0]-k.second)<1)out.splice(i,1);
    out.push([k.second-.01,1]);
  }
  return out;
}
function lidDown(t,list) {
  let w=0;
  for(const [at,much] of list){const u=t-at;if(u>0&&u<.4)w=Math.max(w,much*(u<.085?glide(u/.085):u<.115?1:1-glide(((u-.115)/.26)**.75)));}
  return w;
}
// Turns in degrees and weights of face shapes for every picture, added to what
// the film itself asks for. Nothing at all for a model without these joints.
function live(p,{frames,fps,curve},number=0) {
  const {model}=p,has=name=>model.joints.includes(name);
  const much=p.alive??(p.clip&&!p.stands?0:1),looks=(p.looks??[]).map(k=>({...k}));
  if(!has('Head')||!much&&!looks.length)return null;
  const {sample}=require('./packet'),end=frames/fps,own=dice(977+number*7919),size=p.height/model.standing;
  const eyes=['Eye_L','Eye_R'].filter(has),eye=[0,1,2].map(c=>size*(eyes.length?eyes:['Head']).reduce((s,n)=>s+model.place(n)[c],0)/Math.max(1,eyes.length));
  const apart=eyes.length===2?size*Math.abs(model.place('Eye_L')[0]-model.place('Eye_R')[0])/2:.0315;
  const who=p.objects[0].owner,e=who.matrix.elements;
  const standing=t=>{
    if(!who.keys?.length)return [e[12],e[13],e[14],Math.atan2(e[8],e[10])];
    const k=require('./ground').carry(who,sample(who.keys,t,curve));return [k[0],k[1],k[2],k[4]/DEG];
  };
  // Where a place in the room is, seen from the eyes: to the side and down, in
  // degrees, and how far.
  const seen=(k,t)=>{
    const [x,y,z,turn]=standing(t),s=Math.sin(turn),c=Math.cos(turn);
    const dx=k.x-x-(c*eye[0]+s*eye[2]),dy=k.y-y-eye[1],dz=k.z-z-(c*eye[2]-s*eye[0]);
    const side=c*dx-s*dz,ahead=s*dx+c*dz,far=Math.hypot(side,ahead);
    return [clamp(Math.atan2(side,ahead)*DEG,-110,110),-Math.atan2(dy,far)*DEG,Math.hypot(far,dy)];
  };
  // Small turns are for the eyes alone. The head leaves some of a wide one to them.
  const share=a=>Math.sign(a)*Math.max(0,Math.abs(a)-5)*.86;
  const first=looks[0]?.second<=0?looks.shift():null,start=t=>first?seen(first,t):[0,0,3];
  let before=start(0);
  for(const k of looks){const now=seen(k,k.second);k.wide=Math.hypot(now[0]-before[0],now[1]-before[1]);before=now;}
  const jumps=glances(own,end),closed=blinks(own,end,looks),out={turns:new Map(),shapes:new Map()};
  const into=(map,name,width)=>{if(!map.has(name))map.set(name,new Float32Array(frames*width));return map.get(name);};
  const breath=[];for(let t=-4*own();t<end+1;t+=3.8+.9*own())breath.push(t);
  const sway=(k,hertz)=>much*wander(k+number*31,t_,hertz);
  let t_=0;
  for(let f=0;f<frames;f++) {
    const t=t_=f/fps;
    let [gy,gp,far]=start(t);
    const part=[[.16,.12,1.4],[.34,.05,1.15],[.50,.03,1]].map(([amount,lag,slow])=>({amount,lag,slow,yaw:amount*share(gy),pitch:amount*.8*gp}));
    let creep=.05*gy,tilt=0,dip=0,before=start(t);
    for(const k of looks) {
      if(t<k.second)break;
      const u=t-k.second,to=seen(k,t),jump=glide(u/(.021+.0022*k.wide));
      gy+=(to[0]-gy)*jump;gp+=(to[1]-gp)*jump;far+=(to[2]-far)*jump;
      const long=clamp(.46+.0145*k.wide,.4,1.7)/k.hurry;
      for(const q of part){const s=settle((u-q.lag/k.hurry)/(long*q.slow));q.yaw+=(q.amount*share(to[0])-q.yaw)*s;q.pitch+=(q.amount*.8*to[1]-q.pitch)*s;}
      const s=settle((u-.03)/long),bump=4*s*(1-s);
      tilt-=.03*bump*(to[0]-before[0]);dip+=.028*bump*k.wide;
      creep+=(.05*to[0]-creep)*settle(u/2.6);before=to;
    }
    // A breath: in, out more slowly, and a short rest.
    let b=0;
    for(let i=0;i+1<breath.length;i++)if(t>=breath[i]&&t<breath[i+1]){const u=(t-breath[i])/(breath[i+1]-breath[i]);b=u<.40?glide(u/.40):1-glide(Math.min(1,(u-.40)/.47));}
    b*=much;
    const [chest,neck,head]=part,turn=(name,a,y,r)=>{if(has(name))into(out.turns,name,3).set([a,y,r],3*f);};
    const c=[chest.pitch-.45*b+.16*sway(1,.19),chest.yaw+.30*sway(2,.13),.02*-chest.yaw+.24*sway(3,.16)];
    const n=[neck.pitch+.30*b+.22*sway(4,.27),neck.yaw+.35*sway(5,.21),.35*tilt+.26*sway(6,.23)];
    const h=[head.pitch+dip+.34*sway(7,.33),head.yaw+creep+.42*sway(8,.29),.65*tilt+.38*sway(9,.25)];
    turn('Chest',...c);turn('Neck',...n);turn('Head',...h);
    let side=0,down=0;
    for(const [at,x,y] of jumps)if(t>=at){const s=glide((t-at)/.028);side+=(x-side)*s;down+=(y-down)*s;}
    const reach=(x,most)=>{const a=Math.abs(x);return a<most-8?x:Math.sign(x)*(most-8+8*Math.tanh((a-most+8)/8));};
    const ey=reach(gy+much*side-c[1]-n[1]-h[1],33),ep=reach(gp+much*down-c[0]-n[0]-h[0],30);
    // Both eyes meet at the place they look at. The model meets them at 1.1 m.
    const meet=Math.atan(apart/Math.max(.12,far))*DEG-1.6,lid=lidDown(t,closed)*Math.min(1,much+(looks.length?1:0));
    turn('Eye_L',ep+1.2*lid,ey-meet,0);turn('Eye_R',ep+1.2*lid,ey+meet,0);
    // At rest the upper lid covers the top of the iris. It goes along with the
    // eyes when they look up or down.
    const along=clamp(.11+(ep<0?ep/90:ep/46),0,.5),shut=1-(1-lid)*(1-along);
    for(const name of ['blink_L','blink_R'])if(model.shapes.includes(name))into(out.shapes,name,1)[f]=shut*(name==='blink_R'?.985:1);
    if(model.shapes.includes('breath'))into(out.shapes,'breath',1)[f]=b;
  }
  return out;
}
module.exports={live,glide};
