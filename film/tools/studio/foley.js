'use strict';
// Original mechanical and environmental effects. No recordings or music.
const fs=require('node:fs');
const {random}=require('./space');
const rate=48000;
function foley(file,scene,first=0,end=scene.frames){
  const chapel=scene.tracks?.has('blade.tip');
  const rand=random(7301), start=Math.round(first*rate/scene.fps);
  const count=Math.round(end*rate/scene.fps)-start;
  if(count>rate*600)throw Error('Render foley in sections of ten minutes or less');
  const buffer=new Float32Array(count*2);
  function event(onset,duration,pan,fn){
    const at=Math.round(onset*rate)-start,n=Math.round(duration*rate);
    pan=Math.max(-1,Math.min(1,pan));
    const l=Math.sqrt((1-pan)*.5),r=Math.sqrt((1+pan)*.5);
    for(let j=0;j<n;j++){
      const i=(at+j)*2,v=fn(j/rate,j/n);
      if(i>=0&&i<buffer.length) {buffer[i]+=l*v;buffer[i+1]+=r*v;}
    }
  }
  function noise(){return 2*rand()-1;}
  if(scene.footfalls?.length)require('./footfalls')(scene,event);
  // An impact excites three damped modes. Travel time and pan are relative
  // to the camera at contact. Distances are in metres, delays in seconds.
  for(const [t,x,y,z,hz,tau,gain] of scene.knocks??[]){
    const [ex,ey,ez,ax,,az]=require('./packet').sample(scene.cameras,t,scene.curve);
    const distance=Math.hypot(x-ex,y-ey,z-ez);
    const pan=((x-ex)*(ez-az)+(z-ez)*(ax-ex))/Math.max(.0001,distance*Math.hypot(ax-ex,az-ez));
    const amplitude=gain/Math.max(1,distance);
    event(t+distance/343,7*tau,pan,(dt)=>{
      const phase=2*Math.PI*hz*dt;
      return amplitude*(Math.exp(-dt/tau)*Math.sin(phase)+.47*Math.exp(-dt*2/tau)*Math.sin(2.36*phase)
        +.2*Math.exp(-dt*5/tau)*Math.sin(3.13*phase)+.22*noise()*Math.exp(-dt*740));
    });
  }
  if(scene.sounds?.length)require('./score').play(scene.sounds,buffer,start);
  const ocean=!scene.sounds?.length&&scene.objects?.find(o=>o.owner.water)?.owner.water;
  if(ocean){
    // Sample the rendered wave field and drive a band-limited wash with
    // the local surface velocity. Overlap neighbouring deterministic blocks.
    for(let b=Math.max(0,Math.floor(first/scene.fps)-1);b<Math.ceil(end/scene.fps);b++){
      for(const side of [-1,1]){
        const rng=random(8031+b*4+side);
        let low=0,mid=0,high=0,amplitude=0,previous=0;
        event(b-.08,1.16,.77*side,(t,u)=>{
          const i=Math.round(t*rate);
          if(i%240===0){
            const moment=b-.08+t;
            const speed=(ocean.height(side*.49,.3,moment+.005)-ocean.height(side*.49,.3,moment-.005))*100;
            previous=i===0?0:amplitude;
            amplitude=.024+Math.min(1,Math.abs(speed))*.159;
          }
          const n=rng()*2-1;
          low+=.009*(n-low);mid+=.081*(n-mid);high+=.47*(n-high);
          const a=previous+(amplitude-previous)*(i%240)/240;
          return a*(4*low+mid+.23*high)*Math.min(1,t/.16,(1.16-t)/.16);
        });
      }
    }
  }
  // Fixed sections let a trimmed shot start with exactly the same noise field.
  if(!ocean&&!scene.knocks?.length&&!scene.sounds?.length&&!scene.footfalls?.length)for(let block=Math.max(0,Math.floor(first/scene.fps)-1);block<Math.ceil(end/scene.fps);block++){
    const rnd=random(34197+block);
    for(const pan of [-.9,.9]){
      let low=0,high=0,prev=0;
      event(block-.05,1.1,pan,(t,x)=>{
        low+=.005*(rnd()*2-1-low);high+=.47*(rnd()*2-1-high);
        const rain=.017*(high+.17*prev)+low*.135;prev=high;
        return rain*(chapel?.24:1)*Math.min(1,x*11,(1-x)*11);
      });
    }
  }
  const blade=kind=>['high','low','bind','disarm','parry'].includes(kind);
  if(scene.contacts?.some(c=>blade(c.kind))){
    // Wind and occasional creaking boards. Keep the environment well under the steel.
    for(let i=0;i<Math.ceil(scene.frames/scene.fps);i++){
      const n=random(928+i);
      let wind=0;
      event(i-.14,1.36,n()-.5,(t,x)=>{
        wind+=.008*(n()*2-1-wind);
        return .44*wind*Math.sin(x*Math.PI)**2*(.68+.3*Math.sin((i+t)*1.13));
      });
    }
    for(let i=0;i<(chapel?0:8);i++){
      const n=random(261+i);let lo=0;
      event(3.21+i*.69,.28,i%2?.46:-.47,t=>{
        lo+=.061*(n()*2-1-lo);
        return (.36*lo+.057*Math.sin(386*t))*Math.exp(-18*t);
      });
    }
  }
  if(chapel) {
    for(let i=0;i<Math.ceil(scene.frames/scene.fps*1.83);i++){
      const time=i/1.83,at=time%9.67;
      if(at>8.38||time>17.14)continue;
      let scrape=0,rumble=0;
      const n=random(7194+i),pitch=71+31*n();
      event(time,.26,i%2?.24:-.31,(t,x)=>{
        scrape+=.17*(2*n()-1-scrape);rumble+=.04*(scrape-rumble);
        return (1-Math.exp(-394*t))*Math.exp(-t*19)*(.26*scrape+.96*rumble+.148*Math.sin(pitch*t*6.283));
      });
    }
    for(let i=0;i<114;i++){
      let crackle=0;
      event(rand()*scene.frames/scene.fps,.041,noise(),t=>{
        crackle+=.5*(noise()-crackle);
        return .057*crackle*Math.exp(-134*t);
      });
    }
  }
  for(const c of scene.contacts??[]){
    if(Math.abs(c.gapMetres)>.02)continue;
    const time=c.frame/scene.fps,pan=chapel&&time>=9.67?-c.position[2]*.85:c.position[0]*.85,hard=c.kind==='kick'?1:c.kind==='jab'?.68:.84;
    if(blade(c.kind)){
      const late=c.kind==='disarm',side=c.attacker==='reed'?-.23:.23;
      const weight=late?1:c.kind==='low'?.73:.84;
      let air=0,floor=0;
      event(time-.355,.354,side,(t,x)=>{
        air+=.183*(noise()-air);floor+=.032*(air-floor);
        return .34*(air+floor)*Math.sin(Math.PI*x*x)**2;
      });
      for(const [delay,gain] of [[0,1],[.061,.12],[.142,.074],[.25,.031]]){
        let ring=0,grit=0;
        const f=late?766:c.kind==='high'?1139:c.kind==='low'?658:874;
        event(time+delay,1.6,delay?-side:side,(t,x)=>{
          grit+=.32*(noise()-grit);ring+=.11*(grit-ring);
          const ping=.183*Math.sin(6.2831853*f*t)*Math.exp(-6*t)+.126*Math.sin(6.2831853*2.311*f*t)*Math.exp(-4.3*t)
            +.109*Math.sin(6.2831853*4.303*f*t)*Math.exp(-14*t);
          const hard=.41*Math.sin(6.2831853*(198*t+.64*(1-Math.exp(-107*t))))*Math.exp(-38*t);
          return weight*gain*(ping+hard+1.23*(noise()-ring)*Math.exp(-98*t))*(1-Math.exp(-8500*t));
        });
      }
      for(const [at,loud] of (late?[[.58,.22],[.72,.094],[1.33,.36],[3.09,.34]]:[[.195,.132]])){
        let last=0;
        event(time+at,.37,side,(t,x)=>{
          last+=.12*(noise()-last);
          return loud*(last+.6*Math.sin(6.2831853*91*t)+.32*Math.sin(6.2831853*254*t))*Math.exp(-21*t);
        });
      }
      continue;
    }
    if(chapel){
      let air=0,fabric=0;
      event(time-.264,.373,pan+.22,(t,x)=>{
        air+=.083*(noise()-air);
        return .62*air*Math.sin(x*x*Math.PI)**2;
      });
      event(time,.265,pan,(t,x)=>{
        fabric+=.54*(noise()-fabric);
        return (.36*fabric+.128*Math.sin(530*t+2.6*fabric))*Math.exp(-t*14)*(.4+.6*Math.sin(t*129)**2);
      });
      if(c.kind==='finish'||c.kind==='sever'){
        for(const [delta,gain] of [[.622,.19],[.71,.078],[.85,.54],[.95,.11]]){
          let scrape=0;
          event(time+delta,.64,delta<.8?-.43:.38,(t,x)=>{
            scrape+=.084*(noise()-scrape);
            const steel=Math.sin(t*5572)+.54*Math.sin(t*9865);
            const body=2.35*scrape+Math.sin(6.283*(49*t+1.6*(1-Math.exp(-54*t))));
            return gain*(delta<.8?steel:body)*Math.exp(-t*(delta<.8?9:16))*(1-Math.exp(-2000*t));
          });
        }
      }
    }
    let low=0,band=0;
    event(time-.184,.226,-pan,(t,x)=>{
      low+=.024*(noise()-low);band+=.29*(low-band);
      return (low-band)*Math.sin(Math.PI*x)**2*.52;
    });
    for(const [delay,gain] of [[0,1],[.036,.19],[.078,.09],[.135,.045]]){
      let grit=0;
      event(time+delay,.44,delay?-pan:pan,(t,x)=>{
        grit+=.32*(noise()-grit);
        const hit=.48*Math.sin(2*Math.PI*(58*t+1.81*(1-Math.exp(-62*t))))*Math.exp(-20*t);
        const shell=.17*Math.sin(2*Math.PI*181*t)*Math.exp(-39*t)+.06*Math.sin(2*Math.PI*1467*t)*Math.exp(-47*t);
        return (hit+shell+.77*grit*Math.exp(-52*t))*hard*gain*(1-Math.exp(-2500*t));
      });
    }
    for(let j=0;j<18;j++) {
      const h=rand()*3400+1600;
      event(time+.04+rand()*.28,.027,pan+noise()*.3,t=>.014*Math.sin(2*Math.PI*h*t)*Math.exp(-230*t));
    }
  }
  if(chapel||scene.footfalls?.length){
    // Independent early reflections. A damped, orthogonal feedback matrix
    // disperses the late field without moving the onsets of dry transients.
    const ring=[1741,2399,2801,3181,3469,3821,4073,4337].map(n=>new Float32Array(n));
    const tap=new Float32Array(ring.length);
    for(let i=0;i<count;i++){
      const x=buffer[2*i],y=buffer[2*i+1];
      let total=0,l=0,r=0;
      for(let j=0;j<ring.length;j++){
        const d=ring[j];
        tap[j]+=.52*(d[i%d.length]-tap[j]);total+=tap[j];
        if(j&1)l+=tap[j];else r+=tap[j];
      }
      for(let j=0;j<ring.length;j++){
        const d=ring[j];
        d[i%d.length]=.768*(.25*total-tap[j])+(j%3===0?-.18:.19)*(j&1?y:x);
      }
      const fade=Math.min(1,(count-i)/3000);
      buffer[2*i]=(x+.44*l)*fade;
      buffer[2*i+1]=(y+.44*r)*fade;
    }
  }
  const bytes=Buffer.alloc(44+count*4);
  bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);
  bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*4,28);bytes.writeUInt16LE(4,32);
  bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(count*4,40);
  for(let i=0;i<buffer.length;i++)bytes.writeInt16LE(Math.round(31200*Math.tanh(buffer[i]*1.48)),44+i*2);
  fs.writeFileSync(file,bytes);
}
module.exports=foley;
