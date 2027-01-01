'use strict';
const {random}=require('./space');
const {sample}=require('./packet');

// Each strike starts at a measured contact. The sole compresses after the heel,
// earlier and harder at speed. Filtered friction drives the scuff and the roll.
module.exports=function footfalls(scene,event){
  const rand=random(5387),noise=()=>rand()*2-1;
  for(const side of [-1,1]){
    let slow=0,air=0;
    const duration=scene.frames/scene.fps;
    event(0,duration,side*.73,(t,x)=>{
      const n=noise();
      slow+=.005*(n-slow);
      air+=.11*(n-air);
      return (.064*slow+.005*air)*Math.min(1,t/.35,duration*(1-x)/.35);
    });
  }
  for(const {time,point,speed,drop} of scene.footfalls){
    const [ex,ey,ez,ax,,az]=sample(scene.cameras,time,scene.curve);
    const [x,y,z]=point;
    const range=Math.hypot(x-ex,y-ey,z-ez);
    const pan=((x-ex)*(ez-az)-(z-ez)*(ex-ax))/Math.max(.001,range*Math.hypot(ax-ex,az-ez));
    const run=Math.min(1,speed/3.5);
    const gain=(.23+.40*run+.25*Math.min(1,drop/2.5))*(1+.07*noise())/(1+range*.21);
    const onset=time+range/343;
    let cloth=0,scrape=0;
    event(onset-.083,.17,pan,(t,x)=>{
      cloth+=.116*(noise()-cloth);
      scrape+=.022*(cloth-scrape);
      return gain*(cloth-scrape)*Math.sin(Math.PI*x)**2*(.11+.10*run);
    });
    for(const tap of [0,1]){
      const delay=tap?.068-.035*run+.009*noise():0;
      const strength=gain*(tap?.52:1);
      const hz=(tap?128:73)+noise()*8;
      let body=0,sole=0,grit=0;
      event(onset+delay,.36,pan,t=>{
        const n=noise();
        body+=.027*(n-body); sole+=.141*(n-sole); grit+=.45*(n-grit);
        const thud=Math.sin(2*Math.PI*(hz*t+.77*(1-Math.exp(-94*t))));
        return strength*(1-Math.exp(-1450*t))*
          ((.61*thud+1.6*body)*Math.exp(-32*t)+1.2*sole*Math.exp(-52*t)+
           .57*(grit-sole)*Math.exp(-108*t));
      });
    }
  }
};
