// Bones inside a drawing. The parts of a figure bend softly at their joints, the foot on the
// ground stays where it is, and hair swings after the head. Movements come from moves.json,
// which tools/flat_moves.py makes from EIDOLON's own motion, so a drawn figure can do what a
// solid one does.
'use strict';
const fs=require('node:fs'),path=require('node:path');
let moves;const library=()=>moves??=JSON.parse(fs.readFileSync(path.join(__dirname,'moves.json'),'utf8'));
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},RAD=Math.PI/180,near=a=>Math.atan2(Math.sin(a),Math.cos(a));
const UP=new Set(['hips','chest','head']);
// The angles of a movement at a time. Between two pictures the way is straight.
function sample(move,t){
  const m=library()[move],n=m.angles.length,u=m.loop?((t/m.seconds)%1+1)%1*n:clamp(t/m.seconds)*(n-1),i=Math.floor(u)%n,j=m.loop?(i+1)%n:Math.min(n-1,i+1),f=u-Math.floor(u),o={};
  m.bones.forEach((b,k)=>{const a=m.angles[i][k],c=m.angles[j][k];o[b]=(a+near((c-a)*RAD)/RAD*f)*RAD});
  return{angles:o,hips:m.hips[i]+(m.hips[j]-m.hips[i])*f,ground:m.ground[f<.5?i:j]};
}
// How far each bone has to turn from the way it was drawn.
function turns(fig,angles){
  const s=fig.faces,o={};
  for(const[n,b]of Object.entries(fig.bones)){
    if(n in angles===false)continue;const a=angles[n];
    if(UP.has(n)){o[n]=-s*a;continue}
    if(b.sole){const[h,t]=b.sole,p=a-Math.atan2(1,.35);o[n]=near(Math.atan2(Math.sin(p),s*Math.cos(p))-Math.atan2(t[1]-h[1],t[0]-h[0]));continue}
    o[n]=near(Math.atan2(-Math.cos(a),s*Math.sin(a))-Math.atan2(b.to[1]-b.at[1],b.to[0]-b.at[0]));
  }
  // A hand goes with its arm and bends only a little by itself.
  for(const h of['handN','handF']){const arm='fore'+h.at(-1);if(h in o&&arm in o)o[h]=o[arm]+clamp(.2*near(o[h]-o[arm]),-.12,.12)}
  return o;
}
// Where every bone stands: a turn and the place of its joint, following its parent.
function stand(fig,turn,root=[0,0]){
  const o={},G=even(fig),get=n=>{if(o[n])return o[n];const b=fig.bones[n],p=b.parent&&get(b.parent),r=turn[n]??(p?p.r:0),l=Math.hypot(b.to[0]-b.at[0],b.to[1]-b.at[1])||1;let x=b.at[0]+root[0],y=b.at[1]+root[1];if(p)[x,y]=go(p,b.at);return o[n]={r,c:Math.cos(r),s:Math.sin(r),ax:b.at[0],ay:b.at[1],x,y,g:(G[n]??1)-1,dx:(b.to[0]-b.at[0])/l,dy:(b.to[1]-b.at[1])/l}};
  for(const n in fig.bones)get(n);return o;
}
// A bone may be a little longer than it was drawn: then its points stretch along it.
const go=(b,[x,y])=>{let u=x-b.ax,v=y-b.ay;if(b.g){const k=b.g*(u*b.dx+v*b.dy);u+=k*b.dx;v+=k*b.dy}return[b.x+b.c*u-b.s*v,b.y+b.s*u+b.c*v]};
// The far leg is often drawn shorter, because it is farther away. Both have to reach the ground.
const grown=new WeakMap();
function even(fig){
  if(grown.has(fig))return grown.get(fig);const o={},B=fig.bones,long=s=>{const[a,b,f]=['thigh'+s,'shin'+s,'foot'+s].map(n=>B[n]);if(!a||!b||!f?.sole)return null;const l=q=>Math.hypot(q.to[0]-q.at[0],q.to[1]-q.at[1]),[h,t]=f.sole,n=Math.hypot(t[0]-h[0],t[1]-h[1]),low=Math.abs((t[0]-h[0])*(f.at[1]-h[1])-(t[1]-h[1])*(f.at[0]-h[0]))/n;return{leg:l(a)+l(b),low,hip:a.at[1]}},N=long('N'),F=long('F');
  if(N&&F){const want=N.leg+N.low-(N.hip-F.hip)-F.low-(fig.step??4),k=want/F.leg;if(k>.8&&k<1.3)o.thighF=o.shinF=k}grown.set(fig,o);return o;
}
// A part bends like a sleeve: every point turns around the joint, the farther along the more.
// It keeps its distance to the joint, so an elbow never gets thin and no seam opens.
function bender(fig,part,world){
  const B=part.bones.map(n=>fig.bones[n]),W=part.bones.map(n=>world[n]),dir=b=>{const x=b.to[0]-b.at[0],y=b.to[1]-b.at[1],l=Math.hypot(x,y)||1;return[x/l,y/l,l]},D=B.map(dir),G=W.map(w=>w.g||0);
  // First the whole part stretched, as it would stand unbent.
  const grow=(x,y)=>{let X=x,Y=y;for(let i=0;i<B.length;i++)if(G[i]){const u=clamp((x-B[i].at[0])*D[i][0]+(y-B[i].at[1])*D[i][1],0,D[i][2])*G[i];X+=u*D[i][0];Y+=u*D[i][1]}return[X,Y]};
  const cuts=[];for(let i=1;i<B.length;i++){const p=D[i-1],q=D[i],against=p[0]*q[0]+p[1]*q[1]<.2,x=q[0]+(against?0:p[0]),y=q[1]+(against?0:p[1]),l=Math.hypot(x,y)||1,[jx,jy]=grow(...B[i].at);cuts.push({x:jx,y:jy,dx:x/l,dy:y/l,w:part.soft?.[i-1]??10,turn:near(W[i].r-W[i-1].r)})}
  const first=W[0],o=grow(...B[0].at),c=Math.cos(first.r),s=Math.sin(first.r);
  return(x,y)=>{
    const[gx,gy]=G.some(Boolean)?grow(x,y):[x,y];let X=gx,Y=gy;
    for(let i=cuts.length-1;i>=0;i--){const k=cuts[i],t=ease(((gx-k.x)*k.dx+(gy-k.y)*k.dy)/(2*k.w)+.5);if(t<=0)continue;const a=k.turn*t,C=Math.cos(a),S=Math.sin(a),u=X-k.x,v=Y-k.y;X=k.x+C*u-S*v;Y=k.y+S*u+C*v}
    const u=X-o[0],v=Y-o[1];return[first.x+c*u-s*v,first.y+s*u+c*v]};
}
// The whole way of a layer, picture by picture: turns of all bones and where the feet carry it.
function track(fig,acts,seconds,hz,{speed=1,wind=0}={}){
  const list=[...acts].sort((a,b)=>a.at-b.at);if(!list.length||list[0].at>0)list.unshift({act:'stand',at:0});
  for(const a of list)if(!library()[a.act])throw Error('There is no movement "'+a.act+'". There are '+Object.keys(library()).join(', '));
  const sub=Math.max(2,Math.ceil(96/hz)),dt=1/hz/sub,n=Math.ceil(seconds*hz)+1,frames=[],feet=Object.keys(fig.bones).filter(b=>fig.bones[b].sole),hang=Object.keys(fig.bones).filter(b=>/^(hair|cloth|tail)/.test(b));
  const tall=Math.max(...Object.values(fig.bones).flatMap(b=>[b.at[1],b.to[1]]));
  const look=t=>{
    let i=0;while(i+1<list.length&&list[i+1].at<=t+1e-9)i++;const a=sample(list[i].act,(t-list[i].at)*speed),T=turns(fig,a.angles),u=i?ease((t-list[i].at)/(list[i].blend??.25)):1;let hips=a.hips;
    if(u<1){const b=sample(list[i-1].act,(t-list[i-1].at)*speed),Q=turns(fig,b.angles);for(const k in T)T[k]=Q[k]+near(T[k]-Q[k])*u;hips=b.hips+(hips-b.hips)*u}
    return{T,hips,ground:a.ground,air:a.ground[0]+a.ground[1]===0&&u===1};
  };
  // First the height of the hips over the ground, as the legs of this figure allow it.
  const raw=[];for(let i=0;i<=(n-1)*sub;i++){const q=look(i*dt),W=stand(fig,q.T),pts=feet.flatMap(f=>{const k=f.endsWith('F')?1:0;return fig.bones[f].sole.map(p=>{const at=go(W[f],p);return{f,on:q.ground[k],at:[at[0],at[1]-(k?fig.step??4:0)]}})}),on=feet.filter((f,k)=>pts.some(p=>p.f===f&&p.on)),each=(on.length?on:feet).map(f=>Math.min(...pts.filter(p=>p.f===f).map(p=>p.at[1]))),low=on.length>1?Math.max(...each):Math.min(...each);raw.push({...q,low,pts})}
  const held=raw.filter(r=>!r.air),lift=held.length?held.reduce((s,r)=>s-r.low-r.hips*tall,0)/held.length:0;
  const y=raw.map(r=>r.air?r.hips*tall+lift:-r.low),soft=y.map((_,i)=>{let s=0,w=0;for(let k=-5;k<=5;k++){const j=i+k;if(j<0||j>=y.length)continue;const g=Math.exp(-k*k/8);s+=y[j]*g;w+=g}return s/w});
  let x=0,vel=null,last=null;const pin={};
  // A planted foot keeps its exact place: knee and hip give way a little, as in real legs.
  const plant=(W,T,r,root)=>{for(const f of feet){const s=f.at(-1),k=s==='F'?1:0,P=pin[f]??={e:[0,0]},on=!r.air&&r.ground[k],A=W[f],H=W['thigh'+s],K=W['shin'+s];if(!H||!K)continue;
      if(on){const q=fig.bones[f].sole.map(p=>go(A,p)),i=q[0][1]<=q[1][1]?0:1;if(P.i!==i||!P.at){P.at=[q[i][0]+P.e[0],k?fig.step??4:0];P.i=i}P.e=[P.at[0]-q[i][0],(P.at[1]-q[i][1])*.9]}else{P.at=null;P.e=P.e.map(v=>v*.93)}
      const[ex,ey]=P.e;if(Math.hypot(ex,ey)<.02)continue;const l1=Math.hypot(K.x-H.x,K.y-H.y),l2=Math.hypot(A.x-K.x,A.y-K.y),tx=A.x+ex-H.x,ty=A.y+ey-H.y,d=Math.min(l1+l2-.01,Math.hypot(tx,ty)),c=clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1),way=Math.atan2(ty,tx),side=Math.sign((K.x-H.x)*(A.y-H.y)-(K.y-H.y)*(A.x-H.x))||1,a=way-side*Math.acos(c),kx=H.x+l1*Math.cos(a),ky=H.y+l1*Math.sin(a),len=Math.hypot(tx,ty)||1,ax=H.x+tx/len*d,ay=H.y+ty/len*d;
      T['thigh'+s]=H.r+near(a-Math.atan2(K.y-H.y,K.x-H.x));T['shin'+s]=K.r+near(Math.atan2(ay-ky,ax-kx)-Math.atan2(A.y-K.y,A.x-K.x))}
    return stand(fig,T,root)};
  const swing=hang.map(()=>({a:0,v:0}));
  for(let i=0;i<raw.length;i++){
    const r=raw[i];
    if(i){const p=raw[i-1];
      // The point that carries the weight does not move. Everything else moves around it.
      if(!r.air&&!p.air){const way=[];for(const f of feet){let best=-1,low=1e9;r.pts.forEach((q,k)=>{if(q.f===f&&q.on&&p.pts[k].on&&q.at[1]+p.pts[k].at[1]<low){low=q.at[1]+p.pts[k].at[1];best=k}});if(best>=0)way.push(r.pts[best].at[0]-p.pts[best].at[0])}
        if(way.length){const d=way.reduce((a,b)=>a+b)/way.length;x-=d;vel=-d/dt*.1+(vel??-d/dt)*.9}}
      else x+=(vel??0)*dt}
    r.T={...r.T};const W=plant(stand(fig,r.T,[x,soft[i]]),r.T,r,[x,soft[i]]);
    if(hang.length){
      // Hair is a chain of small pendulums. The head pulls it along, air and weight bring it back.
      const h=W[fig.bones[hang[0]].parent],top=go(h,fig.bones[hang[0]].at),v=last?[(top[0]-last.p[0])/dt,(top[1]-last.p[1])/dt]:[0,0],a=last?[(v[0]-last.v[0])/dt,(v[1]-last.v[1])/dt]:[0,0];last={p:top,v:i<2?[0,0]:v};
      let over=h.r;hang.forEach((b,k)=>{const B=fig.bones[b],d=Math.atan2(B.to[1]-B.at[1],B.to[0]-B.at[0]),s=swing[k],g=d+over*.35+s.a,nx=-Math.sin(g),ny=Math.cos(g),stiff=[62,40,26][Math.min(2,k)],goal=(-v[0]*nx*.00075+wind*.25*Math.sin(i*dt*2.1+k*.8))*(1+.35*k);
        const pull=i<3?0:-clamp(a[0]*nx+a[1]*ny,-4000,4000)*.0030*(1+.3*k);s.v+=(stiff*(goal-s.a)-2*.34*Math.sqrt(stiff)*s.v+pull)*dt;s.a=clamp(s.a+s.v*dt,-.38-.1*k,.38+.1*k);r.T[b]=over*.35+s.a});
    }
    if(i%sub===0)frames.push({turn:{...r.T},root:[x,soft[i]],ground:r.air?[0,0]:r.ground});
  }
  return frames;
}
module.exports={library,sample,turns,stand,bender,track,go};
