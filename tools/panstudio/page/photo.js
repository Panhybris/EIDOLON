// A photograph in the window: any part of it at any size, before and after, and a hand that
// crops, repairs and paints. Every movement of the hand becomes one line of the code.
const make=(tag,more={})=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(more))if(k==='class')e.className=v;else e.setAttribute(k,v);return e;};
export const HANDS={look:'Hand',crop:'Crop',remove:'Remove a spot',paint:'Paint a mask',ellipse:'Round mask',linear:'Gradient mask',point:'One point'};
export class Photo{
  constructor(box,{ask,stroke,shape,told,point,move,pick}){
    Object.assign(this,{box,ask,stroke,shape,told,point,move,pick});this.grips=null;this.sheet=make('canvas',{class:'shot'});this.over=make('canvas',{class:'over'});this.line=make('div',{class:'cutline',hidden:''});box.append(this.sheet,this.over,this.line);this.c=this.sheet.getContext('2d');this.o=this.over.getContext('2d');
    this.data=null;this.tool='look';this.radius=24;this.hard=50;this.less=false;this.ratio=0;this.top=54;this.foot=50;this.slow=999;this.split=null;this.zoom=0;this.at=[0,0];this.turn=0;this.masked=null;this.pics={};
    new ResizeObserver(()=>{if(!box.hidden)this.size();}).observe(box.parentElement);
    const where=e=>{const b=box.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];};
    this.over.addEventListener('wheel',e=>{e.preventDefault();if(!this.data)return;const [x,y]=where(e),p=this.inner(x,y),z=this.scale*Math.exp(-e.deltaY*.0016);this.zoom=Math.max(this.fitted*.5,Math.min(32,z));this.at=[p[0]-(x-this.w/2)/this.zoom,p[1]-(y-this.my)/this.zoom];this.draw();this.want();},{passive:false});
    this.over.addEventListener('pointermove',e=>{this.mouse=where(e);if(!this.hand){this.marks();if(this.grips)this.over.style.cursor=this.near(this.mouse)?'move':this.tool==='look'?'grab':'crosshair';}});this.over.addEventListener('pointerleave',()=>{this.mouse=null;this.marks();});
    this.over.addEventListener('pointerdown',e=>{if(!this.data||e.button>1)return;e.preventDefault();const o=this.over,a=where(e);o.setPointerCapture(e.pointerId);const tool=e.button===1||e.altKey?'look':this.tool,p=this.to(...a);
      const grip=e.button===0&&!e.altKey&&this.near(a);if(grip){const d=[grip.at[0]-p[0],grip.at[1]-p[1]];let on=false;o.onpointermove=m=>{const b=where(m);if(!on&&Math.hypot(b[0]-a[0],b[1]-a[1])<3)return;on=true;const q=this.to(...b);this.move(grip,q[0]+d[0],q[1]+d[1]);};o.onpointerup=o.onpointercancel=m=>{o.onpointermove=o.onpointerup=o.onpointercancel=null;if(on){const q=this.to(...where(m));this.move(grip,q[0]+d[0],q[1]+d[1],true);}};return;}
      if(tool==='look'){const from=this.middle();let far=false;o.onpointerup=()=>{o.onpointermove=o.onpointerup=null;if(far)this.want();else if(e.button===0&&!e.altKey)this.pick(...p);};o.onpointermove=m=>{const b=where(m);if(!far&&Math.hypot(b[0]-a[0],b[1]-a[1])<4)return;far=true;this.zoom=this.scale;this.at=[from[0]-(b[0]-a[0])/this.scale,from[1]-(b[1]-a[1])/this.scale];this.draw();this.want();};return;}
      else if(tool==='point'){this.point(...p);return;}
      else if(tool==='remove'||tool==='paint'){this.hand={tool,points:[p]};const go=m=>{const q=this.to(...where(m)),l=this.hand.points.at(-1);this.mouse=where(m);if(Math.hypot(q[0]-l[0],q[1]-l[1])>this.radius*.15)this.hand.points.push(q);this.marks();};o.onpointermove=go;this.marks();}
      else{const crop=tool==='crop',spot=(...v)=>crop?this.inner(...v):this.to(...v),held=crop&&this.grip(a),b=spot(...a);this.hand={tool,a:b,b,held,from:held&&[...this.cut()]};o.onpointermove=m=>{const q=spot(...where(m));this.mouse=null;this.hand.b=q;this.marks();};}
      o.onpointerup=o.onpointercancel=()=>{o.onpointermove=o.onpointerup=o.onpointercancel=null;const h=this.hand;this.hand=null;if(!h){this.want();return;}if(h.points)this.stroke(h.tool,h.points,this.radius,this.hard);else if(h.tool==='crop'){const r=this.pulled(h);if(r[2]>4&&r[3]>4)this.shape('crop',this.cropped(r));}else if(Math.hypot(h.b[0]-h.a[0],h.b[1]-h.a[1])>3)this.shape(h.tool,[...h.a,...h.b]);this.marks();};});
    this.line.onpointerdown=e=>{e.preventDefault();this.line.setPointerCapture(e.pointerId);this.line.onpointermove=m=>{this.split=Math.max(0,Math.min(1,(m.clientX-box.getBoundingClientRect().left)/this.w));this.draw();};this.line.onpointerup=()=>{this.line.onpointermove=null;};};
  }
  size(){const b=this.box.parentElement,k=Math.min(2,devicePixelRatio);this.w=b.clientWidth;this.h=b.clientHeight;this.k=k;for(const c of [this.sheet,this.over]){c.width=this.w*k;c.height=this.h*k;c.style.width=this.w+'px';c.style.height=this.h+'px';}this.draw();this.want();}
  // The frame is what the crop leaves, turned and mirrored as its line says. Places in the code are points of the
  // opened picture. inner and outer go between the window and the frame, out and back between the frame and the picture.
  get frame(){const d=this.data,f=d.frame;return this.tool==='crop'?{x:0,y:0,w:d.width,h:d.height,turn:f.turn,flip:f.flip}:f;}
  get my(){return this.top+(this.h-this.top-this.foot)/2;}
  get fitted(){const f=this.frame;return Math.max(.001,Math.min((this.w-40)/f.w,(this.h-this.top-this.foot)/f.h));}
  get scale(){return this.zoom||this.fitted;}
  middle(){const f=this.frame;return this.zoom?[...this.at]:[f.w/2,f.h/2];}
  inner(x,y){const m=this.middle(),s=this.scale;return [m[0]+(x-this.w/2)/s,m[1]+(y-this.my)/s];}
  outer(x,y){const m=this.middle(),s=this.scale;return [this.w/2+(x-m[0])*s,this.my+(y-m[1])*s];}
  way(f=this.frame){const a=(f.turn||0)*Math.PI/180;return {f,c:Math.cos(a),s:Math.sin(a),x:f.x+f.w/2,y:f.y+f.h/2,mx:/horizontal|both/.test(f.flip)?-1:1,my:/vertical|both/.test(f.flip)?-1:1};}
  out(p,q,f){const t=this.way(f),u=(p-t.f.w/2)*t.mx,v=(q-t.f.h/2)*t.my;return [t.x+u*t.c+v*t.s,t.y-u*t.s+v*t.c];}
  back(X,Y,f){const t=this.way(f),x=X-t.x,y=Y-t.y;return [(x*t.c-y*t.s)*t.mx+t.f.w/2,(x*t.s+y*t.c)*t.my+t.f.h/2];}
  to(x,y){return this.out(...this.inner(x,y));}
  from(x,y){return this.outer(...this.back(x,y));}
  fit(){this.zoom=0;this.draw();this.want();}one(){const m=this.middle();this.zoom=1/this.k;this.at=m;this.draw();this.want();}
  show(d){const first=!this.data||this.data.width!==d.width||this.data.height!==d.height;this.data=d;if(first){this.zoom=0;this.pics={};this.slow=999;}this.turn++;this.want();}
  drop(){this.data=null;this.pics={};this.turn++;this.split=null;this.masked=null;}
  use(t){const other=(t==='crop')!==(this.tool==='crop');this.tool=t;this.over.style.cursor=t==='look'?'grab':'crosshair';if(other)this.zoom=0;if(this.data){this.draw();this.want();}}
  // What is seen is asked for: first small, when the last one took long, then in full. The view before the edits is kept apart.
  want(){if(!this.data||this.box.hidden)return;this.wanted=true;if(this.asking)return;this.asking=true;(async()=>{while(this.wanted&&this.data){this.wanted=false;const turn=this.turn;try{
      const whole=this.tool==='crop';for(const [name,until] of [['now',null],...(this.split===null?[]:[['was',this.data.edits[0].id]])]){const r=this.seen(),f=this.frame;if(!r)break;const key=JSON.stringify([r,name==='was'?f:turn,until,whole,this.scale]);if(this.pics[name]?.key===key)continue;const full=Math.max(1,Math.round(r[2]*this.scale*this.k)),t0=performance.now();
        for(const size of (this.slow>220?[Math.round(full/4),full]:[full])){const q=await this.ask({job:'view',rect:r,size:Math.max(1,Math.min(size,8000)),until,whole});if(!q||q.trouble)break;this.slow=size===full?performance.now()-t0:this.slow;if(turn!==this.turn&&name==='now')break;const i=new ImageData(new Uint8ClampedArray(q.data),q.w,q.h),c=new OffscreenCanvas(q.w,q.h);c.getContext('2d').putImageData(i,0,0);this.pics[name]={c,rect:r,f,key:size===full?key:'',ms:q.took};this.draw();if(this.wanted)break;}if(this.wanted)break;}
      if(this.masked&&this.maskOf!==this.masked+turn){const n=this.masked,q=await this.ask({job:'mask',name:n,size:900});if(q&&!q.trouble){const d=new ImageData(q.w,q.h);for(let i=0;i<q.w*q.h;i++){d.data[4*i]=255;d.data[4*i+1]=90;d.data[4*i+2]=40;d.data[4*i+3]=q.data[i]*.6;}const c=new OffscreenCanvas(q.w,q.h);c.getContext('2d').putImageData(d,0,0);this.maskPic=c;this.maskOf=n+turn;this.draw();}}
      this.told?.(this);}catch(e){if(!/Stopped/.test(e.message))this.told?.(this,e);}}this.asking=false;})();}
  seen(){const f=this.frame,[x0,y0]=this.inner(0,0),[x1,y1]=this.inner(this.w,this.h),x=Math.max(0,Math.floor(x0)),y=Math.max(0,Math.floor(y0)),w=Math.min(f.w,Math.ceil(x1))-x,h=Math.min(f.h,Math.ceil(y1))-y;return w>0&&h>0?[x,y,w,h]:null;}
  draw(){
    const c=this.c,k=this.k||1;if(!this.data||!this.w)return;c.setTransform(k,0,0,k,0,0);c.clearRect(0,0,this.w,this.h);const f=this.frame,s=this.scale,[x,y]=this.outer(0,0);c.fillStyle='#24221f';c.fillRect(x,y,f.w*s,f.h*s);
    // A picture that came for another crop lies where its points belong until the new one is there.
    const corner=(q,a,b)=>{const same=q.f===f||JSON.stringify(q.f)===JSON.stringify(f);return same?this.outer(a,b):this.from(...this.out(a,b,q.f));};
    const lay=(p,clip)=>{if(!p)return;const [a,b,w,h]=p.rect,o=corner(p,a,b),u=corner(p,a+w,b),v=corner(p,a,b+h);c.save();c.beginPath();c.rect(x,y,f.w*s,f.h*s);c.clip();if(clip){c.beginPath();c.rect(...clip);c.clip();}c.imageSmoothingEnabled=s*k<4;c.imageSmoothingQuality='high';c.transform((u[0]-o[0])/p.c.width,(u[1]-o[1])/p.c.width,(v[0]-o[0])/p.c.height,(v[1]-o[1])/p.c.height,o[0],o[1]);c.drawImage(p.c,0,0);c.restore();},cutx=this.split===null?null:this.split*this.w;
    lay(this.pics.now);if(cutx!==null)lay(this.pics.was,[0,0,cutx,this.h]);this.line.hidden=cutx===null;if(cutx!==null)this.line.style.left=cutx+'px';
    if(this.masked&&this.maskPic&&this.maskOf?.startsWith(this.masked)){const d=this.data,m=this.maskPic,o=this.from(0,0),u=this.from(d.width,0),v=this.from(0,d.height);c.save();c.beginPath();c.rect(x,y,f.w*s,f.h*s);c.clip();c.transform((u[0]-o[0])/m.width,(u[1]-o[1])/m.width,(v[0]-o[0])/m.height,(v[1]-o[1])/m.height,o[0],o[1]);c.drawImage(m,0,0);c.restore();}
    this.marks();
  }
  // The crop in points of the whole picture as it is turned, and the way back to the numbers of the code.
  cut(){const f=this.data.frame,W=this.data.width,H=this.data.height;if(!f.turn&&f.flip==='none')return [f.x,f.y,f.w,f.h];const [u,v]=this.back(f.x+f.w/2,f.y+f.h/2,{...f,x:0,y:0,w:W,h:H});return [u-f.w/2,v-f.h/2,f.w,f.h];}
  cropped([x,y,w,h]){const f=this.data.frame;if(!f.turn&&f.flip==='none')return [x,y,w,h];const [u,v]=this.out(x+w/2,y+h/2,{...f,x:0,y:0,w:this.data.width,h:this.data.height});return [Math.round(u-w/2),Math.round(v-h/2),w,h];}
  grip([x,y]){const [a,b,w,h]=this.cut(),[x0,y0]=this.outer(a,b),[x1,y1]=this.outer(a+w,b+h),near=(p,q)=>Math.abs(p-q)<12,l=near(x,x0),r=near(x,x1),t=near(y,y0),d=near(y,y1);if(x<x0-12||x>x1+12||y<y0-12||y>y1+12)return null;return l||r||t||d?{l,r,t,d}:{all:true};}
  // What the hand leaves of the picture: a new box, one that is moved, or one pulled at a side or a corner, with the wanted ratio.
  pulled(h){
    const W=this.data.width,H=this.data.height,R=this.ratio,at=(v,m)=>Math.max(0,Math.min(m,v)),whole=b=>b.map(Math.round),dx=h.b[0]-h.a[0],dy=h.b[1]-h.a[1];
    if(h.held?.all){const [x,y,w,q]=h.from;return whole([at(x+dx,W-w),at(y+dy,H-q),w,q]);}
    const o=h.held?h.from:[at(h.a[0],W),at(h.a[1],H),0,0],k=h.held||{l:dx<0,r:dx>=0,t:dy<0,d:dy>=0};let x0=o[0],y0=o[1],x1=x0+o[2],y1=y0+o[3];
    if(k.l)x0=Math.min(x1-4,at(x0+dx,W));if(k.r)x1=Math.max(x0+4,at(x1+dx,W));if(k.t)y0=Math.min(y1-4,at(y0+dy,H));if(k.d)y1=Math.max(y0+4,at(y1+dy,H));
    if(R){let w=x1-x0,q=y1-y0;if((k.l||k.r)&&(k.t||k.d)?w/R>q:k.l||k.r)q=w/R;else w=q*R;const left=k.l?x1:k.r?x0:0,up=k.t?y1:k.d?y0:0,fit=Math.min(1,(k.l?x1:W-x0)/w,(k.t?y1:H-y0)/q);w*=fit;q*=fit;if(k.l)x0=x1-w;else x1=x0+w;if(k.t)y0=y1-q;else y1=y0+q;}
    x0=Math.round(x0);y0=Math.round(y0);return [x0,y0,Math.round(x1)-x0,Math.round(y1)-y0];
  }
  // A handle of the chosen thing under the hand. Inside a box, the whole box is its handle while the hand tool is on.
  near([x,y]){const g=this.grips;if(!g||this.tool==='crop')return null;const on=g.g.find(q=>{const p=this.from(...q.at);return Math.hypot(p[0]-x,p[1]-y)<11;});if(on)return on;if(this.tool!=='look')return null;const all=g.g.find(q=>q.all);return all&&this.inside(g,...this.to(x,y))?all:null;}
  inside({kind,v},X,Y){return kind==='box'||kind==='letters'?X>v[0]&&Y>v[1]&&X<v[0]+v[2]&&Y<v[1]+v[3]:kind==='round'?Math.hypot((X-v[0])/(v[2]/2),(Y-v[1])/(v[3]/2))<1:kind==='ring'&&Math.hypot(X-v[0],Y-v[1])<v[2];}
  // The hand and what it draws, above the picture.
  marks(){
    const o=this.o,k=this.k||1;o.setTransform(k,0,0,k,0,0);o.clearRect(0,0,this.w||0,this.h||0);if(!this.data)return;const s=this.scale,h=this.hand,ink='#ff7a3c',path=(p,r)=>{o.lineCap=o.lineJoin='round';o.lineWidth=2*r*s;o.strokeStyle='#ff7a3c55';o.beginPath();p.forEach((q,i)=>{const [x,y]=this.from(...q);i?o.lineTo(x,y):o.moveTo(x,y);});if(p.length===1){const [x,y]=this.from(...p[0]);o.lineTo(x+.01,y);}o.stroke();};o.lineWidth=1.4;
    if(this.grips&&this.tool!=='crop'){const {kind,v,g,turned}=this.grips,line=l=>{o.beginPath();l.forEach((q,i)=>{const p=this.from(...q);i?o.lineTo(...p):o.moveTo(...p);});},round=(x,y,a,b)=>line(Array.from({length:65},(_,i)=>[x+a*Math.cos(i*Math.PI/32),y+b*Math.sin(i*Math.PI/32)]));o.strokeStyle=ink;o.lineWidth=1.4;
      if(turned)o.beginPath();else if(kind==='box'||kind==='letters')line([[v[0],v[1]],[v[0]+v[2],v[1]],[v[0]+v[2],v[1]+v[3]],[v[0],v[1]+v[3]],[v[0],v[1]]]);else if(kind==='round')round(v[0],v[1],v[2]/2,v[3]/2);else if(kind==='ring')round(v[0],v[1],v[2],v[2]);else if(kind==='two')line([[v[0],v[1]],[v[2],v[3]]]);else o.beginPath();o.stroke();
      for(const q of g){const p=this.from(...q.at);o.fillStyle=ink;o.beginPath();o.arc(p[0],p[1],5,0,7);o.fill();o.strokeStyle='#14120f';o.stroke();}}
    if(this.chosen?.stroke)path(this.chosen.stroke,this.chosen.radius);if(h?.points)path(h.points,this.radius);
    if(this.tool==='crop'){const [x,y,w,q]=h?this.pulled(h):this.cut(),[a,b]=this.outer(x,y);o.fillStyle='#0b0a09b0';o.beginPath();o.rect(0,0,this.w,this.h);o.rect(a,b,w*s,q*s);o.fill('evenodd');o.strokeStyle='#ffffffc0';o.lineWidth=1;o.strokeRect(a,b,w*s,q*s);o.strokeStyle='#ffffff40';o.beginPath();for(const t of [1/3,2/3]){o.moveTo(a+w*s*t,b);o.lineTo(a+w*s*t,b+q*s);o.moveTo(a,b+q*s*t);o.lineTo(a+w*s,b+q*s*t);}o.stroke();o.fillStyle=ink;for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]])o.fillRect(a+w*s*u-4,b+q*s*v-4,8,8);o.fillStyle='#e9e4d9';o.font='12px Bahnschrift, Segoe UI';o.fillText(Math.round(w)+' × '+Math.round(q),a+8,b+18);}
    else if(h&&h.a){const [x,y]=this.from(...h.a),[u,v]=this.from(...h.b);o.strokeStyle=ink;o.beginPath();if(h.tool==='ellipse')o.ellipse((x+u)/2,(y+v)/2,Math.abs(u-x)/2,Math.abs(v-y)/2,0,0,7);else{o.moveTo(x,y);o.lineTo(u,v);}o.stroke();}
    if(this.mouse&&['remove','paint'].includes(this.tool)){o.strokeStyle='#ffffffd0';o.lineWidth=1;o.beginPath();o.ellipse(...this.mouse,this.radius*s,this.radius*s,0,0,7);o.stroke();}
  }
}
// A curve that is pulled: points from 0 to 100 in both directions, as the code writes them.
export function curveBox(text,{bins,live,done}){
  const box=make('canvas',{class:'curve',width:480,height:320}),c=box.getContext('2d'),read=t=>t.trim().split(/\s+/).map(p=>p.split(',').map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite)).sort((a,b)=>a[0]-b[0]);let p=read(text),hold=-1;if(p.length<2)p=[[0,0],[100,100]];
  // The same smooth line that never overshoots, after Fritsch and Carlson.
  const at=x=>{const n=p.length;if(x<=p[0][0])return p[0][1];if(x>=p[n-1][0])return p[n-1][1];const d=[],m=[];for(let i=0;i<n-1;i++)d.push((p[i+1][1]-p[i][1])/((p[i+1][0]-p[i][0])||1e-6));m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;for(let i=0;i<n-1;i++){if(!d[i]){m[i]=m[i+1]=0;continue;}const a=m[i]/d[i],b=m[i+1]/d[i],q=a*a+b*b;if(q>9){const t=3/Math.sqrt(q);m[i]=t*a*d[i];m[i+1]=t*b*d[i];}}let i=0;while(x>p[i+1][0])i++;const h=p[i+1][0]-p[i][0],t=(x-p[i][0])/h;return p[i][1]*(1+2*t)*(1-t)**2+h*m[i]*t*(1-t)**2+p[i+1][1]*t*t*(3-2*t)+h*m[i+1]*t*t*(t-1);};
  const X=v=>12+v*4.56,Y=v=>308-v*2.96,write=()=>p.map(q=>q.map(v=>Math.round(v*10)/10).join(',')).join(' ');
  const draw=()=>{c.clearRect(0,0,480,320);if(bins){const top=Math.max(...bins.slice(1,255))||1;c.fillStyle='#57514a';for(let i=0;i<256;i++){const h=Math.min(1,Math.sqrt(bins[i]/top))*290;c.fillRect(X(i/2.55),308-h,2,h);}}c.strokeStyle='#3a3631';c.lineWidth=1;c.beginPath();for(const v of [0,25,50,75,100]){c.moveTo(X(v),Y(0));c.lineTo(X(v),Y(100));c.moveTo(X(0),Y(v));c.lineTo(X(100),Y(v));}c.stroke();c.strokeStyle='#e9e4d9';c.lineWidth=2.4;c.beginPath();for(let i=0;i<=200;i++)c[i?'lineTo':'moveTo'](X(i/2),Y(Math.max(-2,Math.min(102,at(i/2)))));c.stroke();c.fillStyle='#ff7a3c';for(const q of p){c.beginPath();c.arc(X(q[0]),Y(q[1]),6.5,0,7);c.fill();}};draw();
  const spot=e=>{const r=box.getBoundingClientRect();return [((e.clientX-r.left)/r.width*480-12)/4.56,(308-(e.clientY-r.top)/r.height*320)/2.96];},near=q=>p.findIndex(a=>Math.hypot((a[0]-q[0])*4.56,(a[1]-q[1])*2.96)<16);
  box.onpointerdown=e=>{e.preventDefault();box.setPointerCapture(e.pointerId);const q=spot(e);hold=near(q);if(hold<0){p.push([Math.max(0,Math.min(100,q[0])),Math.max(0,Math.min(100,q[1]))]);p.sort((a,b)=>a[0]-b[0]);hold=near(q);}const go=m=>{const [x,y]=spot(m),n=p.length;p[hold]=[Math.max(hold?p[hold-1][0]+1:0,Math.min(hold<n-1?p[hold+1][0]-1:100,x)),Math.max(0,Math.min(100,y))];draw();live(write());};go(e);box.onpointermove=go;box.onpointerup=()=>{box.onpointermove=box.onpointerup=null;done(write());};};
  box.ondblclick=e=>{const i=near(spot(e));if(i>0&&i<p.length-1){p.splice(i,1);draw();live(write());done(write());}};box.title='Pull a point. A click makes a new one, a double click takes it away';return box;
}
