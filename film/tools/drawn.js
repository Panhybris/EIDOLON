// Paints a drawing made of ink lines and flat colour areas. No graphics card needed.
//   node film/tools/drawn.js FILE.ink --out PICTURE.png [--drawing NAME] [--height 1200] [--paper #e9e6ee] [--face '{"open":.5}']
// Every edge is exact: a point of the picture takes as much of a colour as the shape covers of it.
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib');
const hex=c=>{const n=parseInt(c.slice(1),16);return[n>>16&255,n>>8&255,n&255]};

// A sheet of paper that shapes are painted on. Colours are 0 to 255, clear paper has a = 0.
class Sheet{
  constructor(w,h,paper){
    this.w=w;this.h=h;this.p=new Float32Array(w*h*4);this.cover=new Float32Array((w+2)*(h+1));
    if(paper){const[r,g,b]=hex(paper);for(let i=0;i<this.p.length;i+=4){this.p[i]=r;this.p[i+1]=g;this.p[i+2]=b;this.p[i+3]=1}}
  }
  // rings: lists of x,y,x,y in points of the sheet. Holes run the other way round.
  fill(rings,colour,much=1){
    const{w,h,cover}=this,W=w+2;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const q of rings)for(let i=0;i<q.length;i+=2){const x=q[i],y=q[i+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    const l=Math.max(0,Math.floor(x0)),r=Math.min(w,Math.ceil(x1)+1),t=Math.max(0,Math.floor(y0)),b=Math.min(h,Math.ceil(y1)+1);
    if(!(l<r&&t<b))return;
    for(let y=t;y<b;y++)cover.fill(0,y*W+l,y*W+r+2);
    const edge=(ax,ay,bx,by)=>{
      if(ay===by)return;let way=1;if(ay>by){[ax,ay,bx,by]=[bx,by,ax,ay];way=-1}
      if(by<=t||ay>=b)return;const m=(bx-ax)/(by-ay);if(ay<t){ax+=m*(t-ay);ay=t}if(by>b){bx=ax+m*(b-ay);by=b}
      let x=ax;
      for(let y=Math.floor(ay);y<by;y++){
        const top=Math.max(ay,y),end=Math.min(by,y+1),d=end-top;if(d<=0)continue;const nx=ax+m*(end-ay),row=y*W;
        let a=Math.min(x,nx),c=Math.max(x,nx);x=nx;
        // Left of the sheet the whole row counts, right of it nothing does.
        if(c<=l){cover[row+l]+=way*d;continue}if(a>=r)continue;if(a<l)a=l;if(c>r)c=r;
        const i=Math.floor(a),j=Math.floor(c);
        if(i===j){const q=(a+c)/2-i;cover[row+i]+=way*d*(1-q);cover[row+i+1]+=way*d*q}
        else{const s=1/(c-a),k=.5*s*(i+1-a)*(i+1-a);cover[row+i]+=way*d*k;let all=k;
          for(let e=i+1;e<j;e++){const full=s*(e+.5-a);cover[row+e]+=way*d*(full-all);all=full}
          const q=c-j,last=1-.5*s*q*q;cover[row+j]+=way*d*(last-all);cover[row+j+1]+=way*d*(1-last)}
      }
    };
    for(const q of rings){const n=q.length;let ax=q[n-2],ay=q[n-1];for(let i=0;i<n;i+=2){const x=q[i],y=q[i+1];edge(ax,ay,x,y);ax=x;ay=y}}
    const p=this.p,[R,G,B]=colour;
    for(let y=t;y<b;y++){let s=0;for(let x=l,i=y*W+l,k=(y*w+l)*4;x<r;x++,i++,k+=4){
      s+=cover[i];let a=Math.abs(s);if(a<.002)continue;a=Math.min(1,a)*much;const o=p[k+3],n=a+o*(1-a),f=a/n;
      p[k]+=(R-p[k])*f;p[k+1]+=(G-p[k+1])*f;p[k+2]+=(B-p[k+2])*f;p[k+3]=n}}
  }
  rgba(){const o=Buffer.alloc(this.w*this.h*4),p=this.p;const to=v=>v<0?0:v>255?255:v+.5;for(let i=0;i<p.length;i+=4){o[i]=to(p[i]);o[i+1]=to(p[i+1]);o[i+2]=to(p[i+2]);o[i+3]=to(p[i+3]*255)}return o}
}
// Points between the given ones on a smooth curve that goes through all of them.
function curve(d,w){
  const n=w.length;if(n<3)return{d,w};const x=[],y=[],o=[];
  for(let i=0;i<n-1;i++){const a=Math.max(0,i-1),b=i,c=i+1,e=Math.min(n-1,i+2),L=Math.hypot(d[c*2]-d[b*2],d[c*2+1]-d[b*2+1]),m=Math.max(1,Math.min(8,Math.ceil(L/3)));
    // Spread by the root of the distance, so the curve makes no loops (Yuksel and others 2011).
    const k=(p,q)=>Math.max(1e-4,Math.sqrt(Math.hypot(d[q*2]-d[p*2],d[q*2+1]-d[p*2+1]))),t1=k(a,b),t2=t1+k(b,c),t3=t2+k(c,e);
    for(let j=0;j<m;j++){const t=t1+(t2-t1)*j/m,at=z=>{const A=a===b?d[b*2+z]:((t1-t)*d[a*2+z]+t*d[b*2+z])/t1,B=((t2-t)*d[b*2+z]+(t-t1)*d[c*2+z])/(t2-t1),C=c===e?d[c*2+z]:((t3-t)*d[c*2+z]+(t-t2)*d[e*2+z])/(t3-t2),D=a===b?B:((t2-t)*A+t*B)/t2,E=c===e?B:((t3-t)*B+(t-t1)*C)/(t3-t1);return((t2-t)*D+(t-t1)*E)/(t2-t1)};
      x.push(at(0));y.push(at(1));o.push(w[b]+(w[c]-w[b])*j/m)}}
  x.push(d[n*2-2]);y.push(d[n*2-1]);o.push(w[n-1]);const q=[];for(let i=0;i<x.length;i++)q.push(x[i],y[i]);return{d:q,w:o};
}
// The outline of a line that swells and thins, with round ends.
function band(d,w){
  const n=w.length,l=[],r=[];if(n<2)return null;
  for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);let x=d[b*2]-d[a*2],y=d[b*2+1]-d[a*2+1];const s=Math.hypot(x,y)||1;x/=s;y/=s;const h=w[i]/2;l.push(d[i*2]-y*h,d[i*2+1]+x*h);r.push(d[i*2]+y*h,d[i*2+1]-x*h)}
  const cap=(i,way)=>{const h=w[i]/2,a=i?i-1:0,b=i?i:1;let x=d[b*2]-d[a*2],y=d[b*2+1]-d[a*2+1];const s=Math.hypot(x,y)||1;x*=way/s;y*=way/s;const q=[],m=h>.6?6:2;for(let k=1;k<m;k++){const t=Math.PI*k/m,c=Math.cos(t),e=Math.sin(t);q.push(d[i*2]-y*h*c+x*h*e,d[i*2+1]+x*h*c+y*h*e)}return q};
  const back=[];for(let i=n-1;i>=0;i--)back.push(r[i*2],r[i*2+1]);
  return[...l,...cap(n-1,1),...back,...cap(0,-1)];
}
// Paints on a sheet of its own and lets only the part inside the rings through.
function through(sheet,rings,draw,most=0){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const q of rings)for(let i=0;i<q.length;i+=2){x0=Math.min(x0,q[i]);x1=Math.max(x1,q[i]);y0=Math.min(y0,q[i+1]);y1=Math.max(y1,q[i+1])}
  const ox=Math.max(0,Math.floor(x0)-2),oy=Math.max(0,Math.floor(y0)-2),w=Math.min(sheet.w,Math.ceil(x1)+3)-ox,h=Math.min(sheet.h,Math.ceil(y1)+3)-oy;if(!(w>0&&h>0))return;
  const move=d=>{const q=new Float64Array(d.length);for(let i=0;i<d.length;i+=2){q[i]=d[i]-ox;q[i+1]=d[i+1]-oy}return q},under=new Sheet(w,h),cut=new Sheet(w,h);draw(under,move);cut.fill(rings.map(move),[0,0,0]);
  for(let v=0;v<h;v++)for(let u=0;u<w;u++){const i=(v*w+u)*4,k=((v+oy)*sheet.w+u+ox)*4,a=under.p[i+3]*cut.p[i+3];if(a<.002)continue;const n=a+sheet.p[k+3]*(1-a),f=a/n;for(let c=0;c<3;c++)sheet.p[k+c]+=(under.p[i+c]-sheet.p[k+c])*f;sheet.p[k+3]=n}
}
// at: where the feet stand on the sheet, and how many points one point of the drawing takes.
function paint(sheet,file,drawing,at,opt={}){
  const{x,y,scale}=at,flip=at.flip?-1:1,up=scale*(at.rise??1),bend=at.bend,to=d=>{const q=new Float64Array(d.length);for(let i=0;i<d.length;i+=2){let u=d[i],v=d[i+1];if(bend)[u,v]=bend(u,v);q[i]=x+u*scale*flip;q[i+1]=y-v*up}return q};
  const sun=opt.light,tint=c=>{const q=typeof c==='string'?hex(opt.swap?.[c]??c):c;if(!sun)return q;const k=sun.much*.62;return q.map((v,i)=>Math.min(255,v*(1-k)+v*sun.rgb[i]/255*1.06*k))};
  const pal=file.colours.map(tint),ink=tint(hex(file.ink)),thick=opt.line??1;
  // Everything reaches past the outline and is cut by it, so no gap opens and no line leaves the figure.
  through(sheet,drawing.edge.map(to),(s,move)=>{
    const go=d=>move(to(d)),line=l=>{const c=curve(go(l.d),l.w.map(v=>v*scale*(l.k?1:thick))),q=band(c.d,c.w);if(q)s.fill([q],l.c?tint(l.c):ink)};
    // Where three areas meet a little hole would stay, so each area first paints a wider rim.
    const all=drawing.areas.map(a=>[a.d.map(go),pal[a.c]]);for(const[q,c]of all)for(const d of q){const n=d.length/2,ring=new Float64Array(d.length+2);ring.set(d);ring[n*2]=d[0];ring[n*2+1]=d[1];const b=band(ring,Array(n+1).fill(1.3*scale));if(b)s.fill([b],c)}for(const[q,c]of all)s.fill(q,c);
    // Shapes one over the other. A group is cut by the shape that it belongs to.
    const put=(list,S,G)=>{for(const a of list)if(a.clip)through(S,a.clip.map(G),(t,m)=>put(a.items,t,d=>m(G(d))));else if(a.l)for(const l of a.l){const c=curve(G(l.d),l.w.map(v=>v*scale*(l.k?1:thick))),q=band(c.d,c.w);if(q)S.fill([q],l.c?tint(l.c):ink)}else S.fill([G(a.d)],tint(a.c))};
    put(drawing.fixes||[],s,go);
    // Light from one side catches the edge that faces it, just inside the line.
    if(sun&&!opt.inner)for(const r of drawing.rim||[]){const n=r.w.length,d=go(r.d),q=new Float64Array(n*2+2),w=new Float64Array(n+1),wide=sun.much*3.1*scale;for(let i=0;i<=n;i++){const k=i%n,a=bend?bend(r.d[k*2],r.d[k*2+1]):[0,0],b=bend?bend(r.d[k*2]+r.n[k*2]*.5,r.d[k*2+1]+r.n[k*2+1]*.5):[r.n[k*2],r.n[k*2+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=(b[0]-a[0])/l*flip,ny=-(b[1]-a[1])/l,face=Math.max(0,-(nx*sun.x+ny*sun.y)-.25)/.75,h=r.w[k]*thick*scale+wide*face*.5;q[i*2]=d[k*2]+nx*h;q[i*2+1]=d[k*2+1]+ny*h;w[i]=wide*face}
      for(let i=0;i<=n;){while(i<=n&&w[i]<.3)i++;let e=i;while(e<=n&&w[e]>=.3)e++;if(e-i>3){const c=curve(q.subarray(i*2,e*2),w.subarray(i,e).map((v,k,A)=>v*Math.min(1,k/3,(A.length-1-k)/3))),b=band(c.d,c.w);if(b)s.fill([b],sun.rgb,.72)}i=e+1}}
    // The line around the figure lies inside its edge, whatever its thickness.
    if(!drawing.cel)for(const r of drawing.rim||[]){const n=r.w.length,d=go(r.d),q=new Float64Array(n*2+2),w=new Float64Array(n+1);for(let i=0;i<=n;i++){const k=i%n,h=r.w[k]*thick*scale/2;let nx=r.n[k*2],ny=r.n[k*2+1];if(bend){const a=bend(r.d[k*2],r.d[k*2+1]),b=bend(r.d[k*2]+nx*.5,r.d[k*2+1]+ny*.5),l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;nx=(b[0]-a[0])/l;ny=(b[1]-a[1])/l}q[i*2]=d[k*2]+nx*flip*h;q[i*2+1]=d[k*2+1]-ny*h;w[i]=r.w[k]*thick*scale}
      for(let i=0;i<=n;){while(i<=n&&w[i]<.12*scale)i++;let e=i;while(e<=n&&w[e]>=.12*scale)e++;if(e-i>2){const c=curve(q.subarray(i*2,e*2),w.subarray(i,e)),b=band(c.d,c.w);if(b)s.fill([b],ink)}i=e+1}}
    for(const b of drawing.black)s.fill([go(b)],ink);
    for(const l of[...(drawing.shine||[]),...drawing.lines])line(l);
  });
  if(drawing.face)require('./drawnface').face({hex,band,curve,through},sheet,drawing.face,to,scale,ink,opt.state);
  // Hair that hangs before the face.
  if(drawing.over)for(const a of drawing.over)sheet.fill(a.d.map(to),pal[a.c]);
}
// A figure with bones is painted part by part, from the far arm to the near one.
function figure(sheet,file,fig,at,frame,opt={}){
  const B=require('./drawnbones'),W=B.stand(fig,frame.turn,[0,frame.root[1]]),{x,y,scale}=at,flip=at.flip?-1:1,to=d=>{const q=new Float64Array(d.length);for(let i=0;i<d.length;i+=2){q[i]=x+d[i]*scale*flip;q[i+1]=y-d[i+1]*scale}return q};
  const sun=opt.light,tint=q=>{if(!sun)return q;const k=sun.much*.62;return q.map((v,i)=>Math.min(255,v*(1-k)+v*sun.rgb[i]/255*1.06*k))};
  // A hand or a foot sits at the end of its limb and turns with it.
  const attach=(end,place,angle,swap)=>{const c=Math.cos(angle),s=Math.sin(angle);paint(sheet,file,file.drawings[opt.hands?.[end.bone]??end.drawing],{...at,bend:(u,v)=>[place[0]+c*u-s*v,place[1]+s*u+c*v]},{...opt,swap,state:undefined})};
  for(const p of fig.parts)if(p.limb)require('./drawnlimbs').limb({hex,curve,band,through,tint},sheet,fig,p,W,to,scale,{ink:file.ink,line:opt.line,attach});else paint(sheet,file,file.drawings[p.drawing],{...at,bend:B.bender(fig,p,W)},opt);
}
// Its shadow on the ground: the same outline, laid down and drawn away from the light.
function shade(sheet,rings,x,y,{long=.5,lean=0,much=.3,rgb=[20,14,34]}={}){
  const s=new Sheet(sheet.w,sheet.h);for(const q of rings){const d=new Float64Array(q.length);for(let i=0;i<q.length;i+=2){const up=y-q[i+1];d[i]=q[i]+up*lean;d[i+1]=y+up*long*.55}s.fill([d],rgb)}
  for(let i=0;i<s.p.length;i+=4){const a=s.p[i+3]*much;if(a<.003)continue;const n=a+sheet.p[i+3]*(1-a),f=a/n;for(let c=0;c<3;c++)sheet.p[i+c]+=(rgb[c]-sheet.p[i+c])*f;sheet.p[i+3]=n}
}
function save(file,w,h,rgba,level=4){
  const T=new Int32Array(256).map((_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^i>>>1:i>>>1;return i}),part=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length,0);b.write(t,4,'latin1');d.copy(b,8);let c=-1;for(let i=4;i<8+d.length;i++)c=T[(c^b[i])&255]^c>>>8;b.writeUInt32BE(~c>>>0,8+d.length);return b};
  const hd=Buffer.alloc(13);hd.writeUInt32BE(w,0);hd.writeUInt32BE(h,4);hd[8]=8;hd[9]=6;const r=Buffer.alloc(h*(w*4+1));
  for(let y=0;y<h;y++){r[y*(w*4+1)]=1;for(let x=0;x<w*4;x++)r[y*(w*4+1)+1+x]=rgba[y*w*4+x]-(x>3?rgba[y*w*4+x-4]:0)}
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),part('IHDR',hd),part('IDAT',zlib.deflateSync(r,{level})),part('IEND',Buffer.alloc(0))]));
}
const load=f=>{const b=fs.readFileSync(f),d=JSON.parse((b[0]===31&&b[1]===139?zlib.gunzipSync(b):b).toString());if(d.eidolon!=='drawing')throw Error(f+' is not a drawing. Make one with tools/trace_drawing.py');return d};
const opened=new Map(),open=f=>{const t=fs.statSync(f).mtimeMs,o=opened.get(f);if(o&&o.t===t)return o.d;const d=load(f);opened.set(f,{t,d});return d};
// "walk" is a whole movement and goes round and round. "turn:8-0" plays a part of it once and stays.
function pose(file,text){
  const m=/^(.*?)(?::(\d+)-(\d+))?$/.exec(text.trim()),name=m[1],C=file.clips||{};if(!m[2]&&file.drawings[name])return{pose:text,list:[name],once:true};
  if(file.figures?.[name])return{pose:text,figure:name,list:[name],once:true};
  const c=C[name];if(!c)throw Error('There is no drawing "'+name+'". There are '+[...Object.keys(file.figures||{}),...Object.keys(C),...Object.keys(file.drawings).filter(k=>!k.includes('.')&&!Object.values(C).some(c=>c.drawings.includes(k)))].join(', '));
  if(!m[2])return{pose:text,list:c.drawings,steps:c.steps};const[a,b]=[+m[2],+m[3]];if(Math.max(a,b)>=c.drawings.length)throw Error('"'+name+'" has the drawings 0 to '+(c.drawings.length-1));
  const order=Array.from({length:Math.abs(b-a)+1},(_,i)=>a+(b>=a?i:-i));return{pose:text,list:order.map(i=>c.drawings[i]),once:true};
}
// Moods only say what differs from the face as it was drawn.
const MOODS={calm:{},happy:{open:.84,brow:.45,tilt:-.45,smile:1},laughing:{open:0,brow:.7,tilt:-.3,smile:1,mouth:.62,wide:.5},sad:{open:.76,tilt:.55,smile:-.55,look:[0,-.45]},angry:{open:.80,brow:-.55,tilt:-1.7,smile:-.45},surprised:{open:1.12,brow:1,tilt:-.25,mouth:.5,wide:-.6},sleepy:{open:.42,brow:.15},asleep:{open:0}};
const CALM={open:1,look:[0,0],brow:0,tilt:0,smile:0,mouth:0,wide:0},LIPS={a:[.72,.1],e:[.42,.6],i:[.26,.9],y:[.26,.9],o:[.58,-.6],u:[.30,-.9],m:[0,0],b:[0,0],p:[0,0],' ':[0,0],'.':[0,0],',':[0,0]};
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
function feeling(a,t,index=0){
  let now={...CALM};const blend=(to,u)=>{for(const k in to)now[k]=k==='look'?now.look.map((v,i)=>v+(to.look[i]-v)*u):now[k]+(to[k]-now[k])*u};
  for(const e of a.acts.filter(e=>(e.mood||e.look)&&t>=e.at-1e-6).sort((p,q)=>p.at-q.at))blend(e.mood?{...CALM,...MOODS[e.mood]}:{look:e.look},e.over>0?ease((t-e.at)/e.over):1);
  // Nobody stares: without a word about it, the eyes close every few seconds, each figure in its own beat.
  let blinks=a.acts.filter(e=>e.blink).map(e=>e.at);if(!blinks.length){let s=(index*7919+17)%997/997,at=1+2*s;while(at<a.d){blinks.push(at);s=(s*9301+.49297)%1;at+=2.2+2.8*s}}
  for(const b of blinks){const d=t-b;if(d>=-1e-6&&d<.25)now.open=Math.min(now.open,[.38,0,.45][Math.min(2,Math.floor(d*12+1e-6))])}
  for(const e of a.acts)if(e.say&&t>=e.at-1e-6&&t<e.at+e.long){const n=e.say.length,i=(t-e.at)/e.long*n,near=e.say.slice(Math.floor(i),Math.floor(i+Math.max(1,n/e.long/12))).toLowerCase(),c=[...near].find(c=>'aeiouy'.includes(c))||near[0]||' ',[open,wide]=LIPS[c]||[.14,.1];now.mouth=Math.max(now.mouth,open);now.wide=wide}
  return now;
}
// What a drawn layer shows in one frame: which drawing, where the feet stand, and the face.
function moment(a,fps,i,index=0){
  const{position}=require('./edit'),t=i/fps,rate=a.rate*(a.walk||1),n=Math.floor(t*rate+1e-6),L=a.list.length,k=a.once?Math.min(n,L-1):n%L,beat=Math.floor(t*12+1e-6)/12,f=open(a.file),name=a.list[k],scale=a.height/reach(f);
  let[x,y]=a.motion?.[i]??position(a,t);
  if(a.figure){
    // On twos: body, face and place change together, so a foot on the ground never slides.
    const fig=f.figures[a.figure],hz=a.rate,key=a.figure+hz+JSON.stringify(a.acts)+(a.walk||1),T=(a.track?.key===key?a.track:a.track={key,frames:require('./drawnbones').track(fig,a.acts.filter(e=>e.act),a.d,hz,{speed:a.walk||1,wind:a.wind||0})}).frames,q=T[Math.min(T.length-1,Math.floor(t*hz+1e-6))];
    return{figure:a.figure,drawing:a.figure,x:x+q.root[0]*scale*(a.flip?-1:1),y,scale,flip:!!a.flip,frame:q,rise:1,face:feeling(a,beat,index)};
  }
if(a.walk){const all=a.steps.reduce((p,q)=>p+q,0);let d=Math.floor(n/L)*all;for(let j=0;j<k;j++)d+=a.steps[j];x-=d*scale*(a.flip?-1:1)}
  const still=L===1||(a.once&&n>=L-1);return{drawing:name,x,y,scale,flip:!!a.flip,rise:still?1+.0035*(a.breath??1)*Math.sin(beat*2*Math.PI/3.7+index):1,face:feeling(a,beat,index)};
}
// All drawings of a figure share one size: that of the tallest standing one.
const sizes=new WeakMap(),reach=f=>{if(!sizes.has(f)){const h=f.height||Object.entries(f.drawings).filter(([k])=>!k.includes('.')).map(([,d])=>d.height).sort((a,b)=>b-a);sizes.set(f,typeof h==='number'?h:h[Math.floor(h.length*.25)])}return sizes.get(f)};
function soft(points,round){if(!round)return points.flat();const n=points.length,o=[];for(let i=0;i<n;i++){const a=points[(i+n-1)%n],b=points[i],c=points[(i+1)%n],r=round*.5,p=[b[0]+(a[0]-b[0])*r,b[1]+(a[1]-b[1])*r],q=[b[0]+(c[0]-b[0])*r,b[1]+(c[1]-b[1])*r];for(let k=0;k<=10;k++){const t=k/10,u=1-t;o.push(u*u*p[0]+2*u*t*b[0]+t*t*q[0],u*u*p[1]+2*u*t*b[1]+t*t*q[1])}}return o}
function still(p,a,i,index){
  const s=new Sheet(p.width,p.height);
  if(a.kind==='shape'){const{position}=require('./edit'),[x,y]=position(a,i/p.fps);s.fill([soft(a.points.map(([u,v])=>[u+x,v+y]),a.round)],hex(a.rgb));return s}
  if(a.kind==='gradient'){const C=a.stops.map(hex),{x,y,w,h}=a;for(let v=Math.max(0,y);v<Math.min(s.h,y+h);v++){const u=(v-y+.5)/h*(C.length-1),k=Math.min(C.length-2,Math.floor(u)),t=u-k;for(let q=Math.max(0,x);q<Math.min(s.w,x+w);q++){const o=(v*s.w+q)*4,grain=((q*7+v*13+((q*v)>>3))%16-7.5)/24;for(let c=0;c<3;c++)s.p[o+c]=C[k][c]+(C[k+1][c]-C[k][c])*t+grain;s.p[o+3]=1}}return s}
  const m=moment(a,p.fps,i,index),f=open(a.file),L=a.light&&{rgb:hex(a.light.rgb),much:a.light.much,x:Math.cos(a.light.from*Math.PI/180),y:-Math.sin(a.light.from*Math.PI/180)},at={x:m.x,y:m.y,scale:m.scale,flip:m.flip,rise:m.rise};
  if(a.shadow){const way=(d,bend)=>{const q=new Float64Array(d.length);for(let i=0;i<d.length;i+=2){let u=d[i],v=d[i+1];if(bend)[u,v]=bend(u,v);q[i]=m.x+u*m.scale*(m.flip?-1:1);q[i+1]=m.y-v*m.scale}return q};let rings;if(m.figure){const B=require('./drawnbones'),fig=f.figures[m.figure],W=B.stand(fig,m.frame.turn,[0,m.frame.root[1]]);rings=fig.parts.filter(q=>!q.limb).flatMap(q=>{const b=B.bender(fig,q,W);return f.drawings[q.drawing].edge.map(d=>way(d,b))})}else rings=f.drawings[m.drawing].edge.map(d=>way(d));shade(s,rings,m.x,m.y-3*m.scale,a.shadow)}
  if(m.figure){figure(s,f,f.figures[m.figure],at,m.frame,{line:a.thick,state:m.face,light:L});return s}paint(s,f,f.drawings[m.drawing],{x:m.x,y:m.y,scale:m.scale,flip:m.flip,rise:m.rise},{line:a.thick,state:m.face,light:L});return s;
}
// Writes the sheets of one layer as numbered pictures. Equal moments are painted once.
function plates(p,a,folder,only=null){
  const index=p.layers.indexOf(a),name=i=>require('node:path').join(folder,String(i).padStart(6,'0')+'.png');
  if(only!==null){const s=still(p,a,only,index);save(name(0),s.w,s.h,s.rgba(),1);return 1}
  const count=a.last-a.first,same=new Map(),jobs=[];if(a.kind==='gradient'||a.kind==='shape'&&!a.keys.length){const s=still(p,a,0,index);save(name(0),s.w,s.h,s.rgba(),1);return 1}
  const first=new Array(count);for(let i=0;i<count;i++){const key=a.kind!=='drawn'?String(i):JSON.stringify(moment(a,p.fps,i,index));if(!same.has(key)){same.set(key,i);jobs.push(i)}first[i]=same.get(key)}
  const{execFileSync}=require('node:child_process'),os=require('node:os'),path=require('node:path'),list=path.join(folder,'jobs.json');fs.writeFileSync(list,JSON.stringify({p:{...p,layers:[]},a,index,jobs,folder}));
  // The painters work side by side in a helper program, because this one has to wait.
  execFileSync(process.execPath,[__filename,'--jobs',list,String(Math.max(1,Math.min(jobs.length,(os.availableParallelism?.()??os.cpus().length)-2,10)))],{stdio:['ignore','ignore','inherit'],windowsHide:true});fs.unlinkSync(list);
  for(let i=0;i<count;i++)if(first[i]!==i){try{fs.linkSync(name(first[i]),name(i))}catch{fs.copyFileSync(name(first[i]),name(i))}}
  return count;
}
module.exports={Sheet,curve,band,through,paint,figure,save,load,open,pose,moment,feeling,plates,still,reach,soft,MOODS,hex};
const T=require('node:worker_threads');
if(!T.isMainThread&&T.workerData?.drawn){const{p,a,index,jobs,folder}=T.workerData.drawn;for(const i of jobs){const s=still(p,a,i,index);save(require('node:path').join(folder,String(i).padStart(6,'0')+'.png'),s.w,s.h,s.rgba(),1)}}
else if(require.main===module&&process.argv[2]==='--jobs'){const w=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),n=+process.argv[4];for(let k=0;k<n;k++)new T.Worker(__filename,{workerData:{drawn:{...w,jobs:w.jobs.filter((_,i)=>i%n===k)}}}).on('error',e=>{console.error(e.message);process.exit(1)})}
else if(require.main===module){
  const a=process.argv.slice(2),opt=(k,d)=>a.includes(k)?a[a.indexOf(k)+1]:d,f=load(a[0]),name=opt('--drawing',Object.keys(f.drawings)[0]),d=f.drawings[name];if(!d)throw Error('No drawing '+name+'. There are '+Object.keys(f.drawings).join(', '));
  const H=+opt('--height',1200),scale=H/d.height,all=[...d.edge.flat()],xs=all.filter((_,i)=>!(i&1)),ys=all.filter((_,i)=>i&1),pad=+opt('--pad',Math.round(H*.02)),W=Math.ceil((Math.max(...xs)-Math.min(...xs))*scale)+2*pad,T=Math.ceil((Math.max(...ys)-Math.min(...ys,0))*scale)+2*pad,fixed=opt('--sheet')?.split(',').map(Number),feet=opt('--feet')?.split(',').map(Number),s=new Sheet(...(fixed||[W,T]),opt('--paper'));
  const t=performance.now();paint(s,f,d,{x:feet?feet[0]:pad-Math.min(...xs)*scale,y:feet?feet[1]:pad+Math.max(...ys)*scale,scale:+opt('--scale',scale)},{line:+opt('--line',1),state:JSON.parse(opt('--face','{}'))});const ms=performance.now()-t;save(opt('--out'),s.w,s.h,s.rgba());console.log(JSON.stringify({drawing:name,w:s.w,h:s.h,ms:Math.round(ms)}));
}
