// Sleeves and trouser legs that are drawn anew in every pose. A limb is two soft tubes with one
// outline around both. So an elbow never gets thin, a line never tears, and cloth hangs down
// whatever way the arm points. Hands and feet are drawings of their own at the end.
'use strict';
const{go}=require('./drawnbones'),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const LIGHT=[-.55,.835];
function limb(t,sheet,fig,part,world,to,scale,opt){
  const L=part.limb,{hex,curve,band,through}=t,colour=c=>t.tint(hex(L.swap?.[c]??c)),ink=colour(L.ink??opt.ink),lw=(L.line??1.25)*(opt.line??1),W=L.bones.map(n=>world[n]),B=L.bones.map(n=>fig.bones[n]),A=go(W[0],B[0].at),E=go(W[1],B[1].at),H=go(W[1],B[1].to);
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=a=>Math.hypot(a[0],a[1]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l]},add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k],perp=a=>[-a[1],a[0]];
  const u=[unit(sub(E,A)),unit(sub(H,E))],long=[len(sub(E,A)),len(sub(H,E))],turn=Math.atan2(u[0][0]*u[1][1]-u[0][1]*u[1][0],u[0][0]*u[1][0]+u[0][1]*u[1][1]);
  // How wide the cloth is at a part of the way, 0 at the top joint, 1 in the middle, 2 at the cuff.
  const wide=x=>{const R=L.wide;for(let i=1;i<R.length;i++)if(x<=R[i][0]){const[a,p]=R[i-1],[b,q]=R[i],f=ease((x-a)/(b-a||1));return p+(q-p)*f}return R.at(-1)[1]};
  // Cloth hangs: the lower side of a level limb bulges, the upper side lies close.
  const side=(k,x,s)=>{const n=perp(u[k]).map(v=>v*s),r=wide(x);return[n,r*(1+(L.sag??.16)*clamp(-n[1],-.75,1)*(k?1:.5))]};
  const tube=(k,grow)=>{const P=k?E:A,l=[],r=[],N=14,x0=k?1:0;
    for(let i=0;i<=N;i++){const x=x0+i/N,c=add(P,u[k],long[k]*i/N);for(const[s,q]of[[1,l],[-1,r]]){const[n,w]=side(k,x,s);q.push(add(c,n,Math.max(.2,w+grow)))}}
    const cap=(c,x,from,way)=>{const o=[];for(let i=1;i<8;i++){const a=from+way*Math.PI*i/8,n=[Math.cos(a),Math.sin(a)],R=wide(x)*(1+(L.sag??.16)*clamp(-n[1],-.75,1)*(x>1?1:.5));o.push(add(c,n,Math.max(.2,R+grow)))}return o},a=Math.atan2(u[k][1],u[k][0]);
    // The top of the upper tube and the joint end in half circles, the cuff end is flat.
    return k?[...l,...r.reverse(),...cap(E,1,a-Math.PI/2,-1)]:[...l,...cap(E,1,a+Math.PI/2,-1),...r.reverse(),...cap(A,0,a-Math.PI/2,-1)]};
  const put=p=>to(p.flat()),fill=(s,p,c,m)=>s.fill([m?m(put(p)):put(p)],c),stroke=(s,p,w,c,m)=>{const d=curve(put(p),w.map(v=>v*scale)),q=band(d.d,d.w);if(q)s.fill([m?m(q):q],c)};
  // --- what comes out of the cuff
  if(L.end){const e=fig.bones[L.end.bone],w=world[L.end.bone],[x,y]=sub(go(w,e.to),go(w,e.at));opt.attach(L.end,[w.x,w.y],e.sole?w.r:Math.atan2(x,-y),L.swap)}
  const C=L.cuff;
  if(C){const n=perp(u[1]),d=u[1],w0=C.wide,w1=C.wide*(C.close??.95),q=(g,e)=>[add(add(H,d,-1.5),n,w0+g),add(add(H,d,C.long*.5),n,(w0+w1)/2+g+.25),add(add(H,d,C.long+e),n,w1+g),add(add(H,d,C.long+e+.7),n,0),add(add(H,d,C.long+e),n,-w1-g),add(add(H,d,C.long*.5),n,-(w0+w1)/2-g-.25),add(add(H,d,-1.5),n,-w0-g)];
    fill(sheet,q(lw/2,lw/2),ink);const ring=q(-lw/2,-lw/2);through(sheet,[put(ring)],(s,m)=>{fill(s,ring,colour(C.colour),m);const shade=n[0]*LIGHT[0]+n[1]*LIGHT[1]<0?1:-1;fill(s,[add(H,n,shade*w0*.30),add(H,n,shade*w0*2),add(add(H,d,C.long+3),n,shade*w0*2),add(add(H,d,C.long+3),n,shade*w0*.34)],colour(C.shade),m);for(const k of[-.52,0,.52])stroke(s,[add(add(H,d,1.5),n,k*w0),add(add(H,d,C.long),n,k*w1)],[.5,.5],colour(C.rib??C.shade),m)})}
  // --- cloth: first both tubes in ink and a little larger, then in colour. What stays is one line.
  const soft=[lw*.10*-LIGHT[0],lw*.10*-LIGHT[1]];for(const k of[0,1])fill(sheet,tube(k,lw/2).map(p=>add(p,soft)),ink);
  const inner=[tube(0,-lw/2),tube(1,-lw/2)];for(const p of inner)fill(sheet,p,colour(L.colour));
  through(sheet,inner.map(put),(s,m)=>{
    // The side away from the light lies in shadow, all along the limb.
    for(const k of[0,1]){const P=k?E:A,x0=k?1:0,n=perp(u[k]),e=n[0]*LIGHT[0]+n[1]*LIGHT[1]<0?1:-1,a=[],b=[];for(let i=-1;i<=13;i++){const f=i/12,c=add(P,u[k],long[k]*f),[v,r]=side(k,clamp(x0+f,0,2),e),wave=.34+.05*Math.sin(f*7+k*2);a.push(add(c,v,r*wave));b.push(add(c,v,r*1.9))}fill(s,[...a,...b.reverse()],colour(L.shade),m)}
    // Near the cuff the cloth is gathered: darker, with short folds.
    const n=perp(u[1]),low=L.gather??.14,c0=add(E,u[1],long[1]*(1-low)),[,r0]=side(1,2-low,1),[,r1]=side(1,2-low,-1);if(L.deep)fill(s,[add(c0,n,r0*1.5),add(add(c0,u[1],long[1]*.035),n,r0*.4),add(add(c0,u[1],long[1]*.04),n,-r1*.4),add(c0,n,-r1*1.5),add(add(H,u[1],6),n,-r1*1.5),add(add(H,u[1],6),n,r0*1.5)],colour(L.deep),m);
    for(const[k,h]of L.folds??[[-.62,.15],[-.05,.19],[.55,.16]]){const w=wide(2),far=k>0?r0:r1;stroke(s,[add(H,n,k*w),add(add(H,u[1],-long[1]*h*.5),n,k*(w*.5+far*.38)),add(add(H,u[1],-long[1]*h),n,k*far*.82)],[lw*.75,lw*.8,lw*.12],ink,m)}
  });
  // --- folds where the limb bends
  const b=Math.abs(turn),k=ease((b-.30)/1.1);
  if(k>.02){const s=Math.sign(turn),m=unit(sub(u[1],u[0])),R=wide(1),p=add(E,m,R*(1/Math.max(.72,Math.cos(b/2)))*.97),dir=unit(add(m.map(v=>-v),u[0],.32*(1))),q=perp(dir).map(v=>v*s);
    through(sheet,inner.map(put),(z,mv)=>{const l=R*(.55+.65*k);stroke(z,[p,add(add(p,dir,l*.5),q,l*.06),add(add(p,dir,l),q,-l*.05)],[lw*1.05,lw*.9,lw*.1],ink,mv);if(k>.35){const o=add(p,u[0],-R*.30);stroke(z,[o,add(add(o,dir,l*.34),q,l*.05),add(add(o,dir,l*.62),q,-l*.06)],[lw*.9,lw*.7,lw*.08],ink,mv);const o2=add(p,u[1],R*.34),d2=unit(add(m.map(v=>-v),u[1],-.25));stroke(z,[o2,add(add(o2,d2,l*.3),q,-l*.04),add(o2,d2,l*.55)],[lw*.9,lw*.65,lw*.08],ink,mv)}})}
}
module.exports={limb};
