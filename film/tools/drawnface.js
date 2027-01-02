// The face of a drawn figure: eyes that open, close and look, brows that rise and fall, a mouth
// that smiles and talks. The places come from the drawing, the state from the film.
//   state: {open:1, look:[0,0], brow:0, tilt:0, smile:0, mouth:0, wide:0, blush:1}
'use strict';
const COLOURS={white:'#fdf9f7',shade:'#c8c3d6',ring:'#0c1626',deep:'#122a47',iris:'#1f5084',low:'#3c82c0',glow:'#86c3ee',pupil:'#070c16',shine:'#ffffff',fold:'#b6715a',rim:'#c98d74',nose:'#a95a42',lip:'#8a3f31',inside:'#67191f',tongue:'#d76d66',teeth:'#fff7f0',blush:'#ee7d66'};
const mix=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
// Height of an open line at a place x. Lines may run either way.
function at(line,x,pick=Math.max){let best=null;for(let i=1;i<line.length;i++){let[a,b]=[line[i-1],line[i]];if(a[0]>b[0])[a,b]=[b,a];if(x>=a[0]&&x<=b[0]){const y=mix(a[1],b[1],(x-a[0])/Math.max(1e-6,b[0]-a[0]));best=best===null?y:pick(best,y)}}
  if(best!==null)return best;const e=[line[0],line.at(-1)].sort((a,b)=>Math.abs(a[0]-x)-Math.abs(b[0]-x))[0];return e[1]}
// A smooth closed or open line through points.
function round(p,closed=false,steps=6){const n=p.length,q=[],g=i=>closed?p[(i+n)%n]:p[clamp(i,0,n-1)];for(let i=0;i<(closed?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);for(let k=0;k<steps;k++){const t=k/steps,u=t*t,v=u*t;q.push([0,1].map(z=>.5*(2*b[z]+(c[z]-a[z])*t+(2*a[z]-5*b[z]+4*c[z]-d[z])*u+(3*b[z]-a[z]-3*c[z]+d[z])*v)))}}if(!closed)q.push(p[n-1]);return q}
const oval=(x,y,a,b,tilt=0,n=44)=>{const c=Math.cos(tilt*Math.PI/180),s=Math.sin(tilt*Math.PI/180);return Array.from({length:n},(_,i)=>{const t=2*Math.PI*i/n,u=a*Math.cos(t),v=b*Math.sin(t);return[x+u*c-v*s,y+u*s+v*c]})};
const pairs=d=>{const q=[];for(let i=0;i<d.length;i+=2)q.push([d[i],d[i+1]]);return q};

function face(tools,sheet,F,to,scale,ink,state={}){
  const{hex,band,curve,through}=tools,C={...COLOURS,...F.colours},S={open:1,look:[0,0],brow:0,tilt:0,smile:0,mouth:0,wide:0,blush:1,...state};
  const lash=C.lash?hex(C.lash):ink,hair=C.brow?hex(C.brow):ink,put=p=>to(p.flat()),fill=(s,p,c,much=1,move)=>s.fill([move?move(put(p)):put(p)],hex(C[c]??c),much),line=(s,p,w,c,move)=>{const d=curve(put(p),w.map(v=>v*scale)),q=band(d.d,d.w);if(q)s.fill([move?move(q):q],typeof c==='string'?hex(C[c]??c):c)};
  for(const[x,y,a,b]of F.cheeks||[])for(let i=0;i<7;i++)fill(sheet,oval(x,y,a*(1-i*.115),b*(1-i*.115)),'blush',.055*S.blush);
  for(const e of F.eyes||[]){
    const top=pairs(e.top),low=pairs(e.low),lid=pairs(e.lid),open=clamp(Math.min(S.open,e.most??9),0,1.15),xs=lid.map(p=>p[0]),x0=Math.min(...xs),x1=Math.max(...xs);
    // The lid sinks by the height of the opening at each place, so the lash keeps its thickness.
    const gap=x=>{const u=clamp(x,x0,x1);return Math.max(0,at(low,u)-at(lid,u,Math.min))},sink=x=>(1-open)*.90*gap(x)*(x<x0||x>x1?Math.exp(-Math.pow((x<x0?x0-x:x-x1)/3,2)):1),down=p=>p.map(([x,y])=>[x,y-sink(x)]);
    const T=down(round(top)),W=down(round(low)),L=round(lid),hole=[...L,...W.map(([x,y],i)=>{const t=i/(W.length-1);return[x,y+.55*Math.sin(Math.PI*clamp(t*1.15))]})];
    if(open>.06)through(sheet,[put(hole)],(s,move)=>{
      fill(s,hole,'white',1,move);const[ix,iy,a,b,tilt=0]=e.iris,x=ix+S.look[0]*a*.55,y=iy+S.look[1]*b*.35-(1-open)*b*.12,ball=(k,l=k,dx=0,dy=0)=>oval(x+dx*a,y+dy*b,a*k,b*l,tilt);
      fill(s,ball(1),'ring',1,move);
      through(s,[move(put(ball(.87,.90)))],(r,m)=>{const go=p=>m(move(p));r.fill([go(put(ball(1)))],hex(C.iris));
        r.fill([go(put([...oval(x-a*.05,y+b*.62,a*1.2,b*.66,tilt)]))],hex(C.deep));
        // Light falls in from above and gathers below.
        r.fill([go(put(oval(x,y-b*.66,a*.80,b*.46,tilt)))],hex(C.low));r.fill([go(put(oval(x,y-b*.80,a*.56,b*.30,tilt)))],hex(C.glow));
      },4);
      fill(s,oval(x,y+b*.08,a*.40,b*.43,tilt),'pupil',1,move);
      // The lid throws a small shadow on the eye.
      const under=[...W,...W.slice().reverse().map(([px,py])=>[px,py-.16*b-.02*scale*0])];fill(s,under,'shade',.55,move);
      for(const[hx,hy,ha,hb,ht=0]of e.shine||[])fill(s,oval(hx+S.look[0]*a*.45,hy+S.look[1]*b*.3-sink(hx)*.45,ha,hb,ht,30),'shine',1,move);
    });
    const far=L.filter((_,i)=>i>L.length*.12&&i<L.length*.97);if(open>.1&&far.length>3)line(sheet,far.filter((_,i)=>i%3===0||i===far.length-1),far.filter((_,i)=>i%3===0||i===far.length-1).map((_,i,q)=>.18+.34*(i/(q.length-1))),'rim');
    if(e.fold)line(sheet,pairs(e.fold.d).map(([x,y])=>[x,y-sink(x)*.45]),e.fold.w,'fold');
    sheet.fill([put([...T,...W])],lash);
    for(const f of e.flicks||[])sheet.fill([put(down(pairs(f)))],lash);
  }
  for(const b of F.brows||[]){const p=pairs(b.d),[ax,ay]=p[0],[bx,by]=p.at(-1),L=Math.hypot(bx-ax,by-ay);
    // tilt lifts the inner end (worry) or lowers it (anger). The outer end stays.
    line(sheet,p.map(([x,y])=>{const t=Math.hypot(x-ax,y-ay)/L;return[x,y+S.brow*(b.reach??2.4)*(1-.35*t)+S.tilt*(b.reach??2.4)*(1-t)*(1-t)]}),b.w,hair)}
  if(F.nose)line(sheet,pairs(F.nose.d),F.nose.w,'nose');
  if(F.mouth){const m=F.mouth,p=pairs(m.d),n=p.length,a=p[0],z=p.at(-1),half=Math.abs(z[0]-a[0])/2,cx=(a[0]+z[0])/2,cy=(a[1]+z[1])/2,turn=m.side?1:0;
    const shape=p.map(([x,y])=>{const u=turn?clamp((x-a[0])/(z[0]-a[0])):(x-cx)/half;return[cx+(x-cx)*(1+.28*S.wide),y+S.smile*half*(turn?.62*u*u:.66*u*u-.22)]});
    if(S.mouth<.04)line(sheet,shape,m.w,'lip');
    else{const deep=half*(.25+1.15*S.mouth)*(1-.25*S.wide),up=round(shape.map(([x,y],i)=>{const u=turn?(x-a[0])/(z[0]-a[0]):(x-cx)/half;return[x,y+half*.16*S.mouth*Math.max(0,1-u*u)]})),lowp=[];
      for(let i=0;i<=14;i++){const t=i/14,q=up[Math.round((1-t)*(up.length-1))],u=turn?1-t:2*t-1;lowp.push([q[0]*.92+.08*cx,q[1]-deep*(turn?Math.sqrt(Math.max(0,1-u*u)):Math.pow(Math.max(0,1-u*u),.55))])}
      const ring=[...up,...lowp];through(sheet,[put(ring)],(s,move)=>{fill(s,ring,'inside',1,move);fill(s,oval(cx,cy-deep*.98,half*.72,deep*.48),'tongue',1,move);if(S.mouth>.3)fill(s,[...up,...up.slice().reverse().map(([x,y])=>[x,y-half*.24])],'teeth',1,move)});
      const edge=[...ring,ring[0]];line(sheet,edge.filter((_,i)=>i%2===0),edge.filter((_,i)=>i%2===0).map(()=>.34),'lip')}
  }
}
module.exports={face,COLOURS};
