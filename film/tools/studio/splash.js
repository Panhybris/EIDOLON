'use strict';
const T=require('three'),{mat,aim,matrix}=require('./kit'),{random}=require('./space');
const V=T.Vector3;
const clamp=t=>Math.max(0,Math.min(1,t));
module.exports=function splash(actor,at){
  const {time,colour,amount,seed}=actor.splash;
  const r=random(seed),parts=[];
  const pigment=mat(colour,.24,.05,.79,.24),dark=mat('4a0610',.32,.08,.51,.048);
  const globe=new T.SphereGeometry(.01,7,5),hide=matrix(0,-2,0);
  const start=new V(.154,.236,-actor.side*.108).applyMatrix4(at(time).bones.torso);
  const origin=start.clone();origin.z+=.123;
  // A directed fan, then individual droplets under gravity and linear drag.
  // Compute first ground contact once. The spreading ellipse then stays put.
  for(let i=0;i<Math.round(98*amount);i++){
    const wait=i<65?r()*.084:.05+.48*r();
    const source=origin.clone().add(new V(r()*.118-.085,.081*r()-.041,.122*r()-.061));
    const vel=new V(-actor.side*(r()*4.45-2.62),r()*3.77-.92,.071+2.18*r());
    if(i>64)vel.multiplyScalar(.26);
    const radius=.24+r()**3*1.41,drag=1.5+r()*1.7,g=9.81;
    function center(t){
      const u=(1-Math.exp(-drag*t))/drag;
      const p=source.clone().addScaledVector(vel,u);p.y+=g*(u-t)/drag;return p;
    }
    let a=0,b=2;for(let j=0;j<20;j++){const h=(a+b)*.5;if(center(h).y>0)a=h;else b=h;}
    const rest=center(b);rest.y=.0037+i*.000003;
    const turn=Math.atan2(vel.x,vel.z),w=.86+r()*.63;
    parts.push({mesh:globe,paint:i%4?pigment:dark,local:(_,now)=>{
      const t=now-time-wait;if(t<0)return hide;
      if(t>=b) {
        if(Math.abs(rest.z)>2.24)return hide;
        const s=radius*(1+1.24*clamp((t-b)*28));
        return matrix(...rest.toArray(),0,turn).scale(new V(s,.064,s*w*1.54));
      }
      const p=center(t),q=center(t+.005);
      return aim(p,q).scale(new V(radius*.69,radius*(1+4*Math.exp(-t*11)),radius*.69));
    }});
  }
  for(let i=0;i<15;i++){
    const y=.126+r()*.215,z=-actor.side*(.03+.132*r()),x=.123+r()*.038;
    const s=1.4+r()*2.2;
    parts.push({mesh:globe,paint:i%3===0?pigment:dark,local:(_,now)=>{
      if(now<time)return hide;
      const a=clamp((now-time)*6)+.02;
      return at(now).bones.torso.clone().multiply(matrix(x,y,z)).scale(new V(s*a,s*(1+1.45*a),s*a));
    }});
  }
  return parts;
};

