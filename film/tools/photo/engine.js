// Works a stack of edits out, in tiles, and only where somebody looks. Like ops.js it knows no files
// and no Node, so it also runs in a worker of a browser page.
//
// The stack comes as plain data: nodes that each name the node below them, and masks that are
// built the same way. Every tile has a name made of everything that its pixels depend on: the
// file, the edits that reach this tile, and the strokes that touch it. A tile is remembered
// under that name. So what did not change is found again, also after the code was edited or an
// edit was moved back, and one more brush stroke only costs the tiles under it.
//
// A view that is smaller than the picture works on a smaller picture: the file is averaged in
// whole blocks of k by k points and every length in the edits is divided by k.
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make(require('./ops'));else root.EidPhotoEngine=make(root.EidPhotoOps);})(globalThis,function(O){
'use strict';
const T=256,STEPS=[1,2,3,4,6,8,12,16,24,32,48,64];
const level=scale=>{let k=1;for(const s of STEPS)if(s*scale<=1+1e-9)k=s;return k;};
// From this width on a blur is worked out on a smaller picture.
const WIDE=8;
// How a wide blur is split: blocks of q pixels, the blur s that is left to do on them, and how many
// pixels of the full picture it looks at in all.
function split(sigma){let q=2;while(q*2<=sigma/4&&q<64)q*=2;const s=Math.sqrt(sigma*sigma/q/q-1/12),r=O.reach(s);return {q,s,r,far:(r+4)*q};}
const far=sigma=>sigma>=WIDE?split(sigma).far:O.reach(sigma);
const LAYER=new Set(['layer','fill','gradient','shape','line']),REPAIR=new Set(['heal','clone','remove','patch']);

// A piece of a file as working light, averaged over blocks of k. Outside the picture its border goes on.
function load(src,k,x0,y0,w,h){
  const W=Math.ceil(src.w/k),H=Math.ceil(src.h/k);
  if(x0<0||y0<0||x0+w>W||y0+h>H){
    const ax=O.clamp(x0,0,W-1),ay=O.clamp(y0,0,H-1),bx=O.clamp(x0+w,ax+1,W),by=O.clamp(y0+h,ay+1,H);return stretch(load(src,k,ax,ay,bx-ax,by-ay),bx-ax,by-ay,ax-x0,ay-y0,w,h,4);
  }
  const out=new Float32Array(w*h*4),{data:d,channels:C,luts,matrix:m,multiplied,opaque}=src,top=src.bits===8?255:src.bits===16?65535:1,N=C<3?1:3,alpha=C===2||C===4,[L0,L1,L2]=luts||[],plain=m===O.UNIT||m.every((v,i)=>v===O.UNIT[i]);
  for(let y=0,o=0;y<h;y++)for(let x=0;x<w;x++,o+=4){
    let r=0,g=0,b=0,a=0,n=0;const X=(x0+x)*k,Y=(y0+y)*k,X1=Math.min(src.w,X+k),Y1=Math.min(src.h,Y+k);
    for(let v=Y;v<Y1;v++)for(let u=X,i=(v*src.w+X)*C;u<X1;u++,i+=C){
      let p,q,s,t=1;if(luts){p=L0[d[i]];if(N===3){q=L1[d[i+1]];s=L2[d[i+2]];}}else{p=d[i];if(N===3){q=d[i+1];s=d[i+2];}}if(N===1)q=s=p;
      if(alpha&&!opaque){t=d[i+C-1]/top;if(!multiplied){p*=t;q*=t;s*=t;}}
      r+=p;g+=q;b+=s;a+=t;n++;
    }
    if(n>1){r/=n;g/=n;b/=n;a/=n;}
    if(plain||N===1){out[o]=r;out[o+1]=g;out[o+2]=b;}else{out[o]=m[0]*r+m[1]*g+m[2]*b;out[o+1]=m[3]*r+m[4]*g+m[5]*b;out[o+2]=m[6]*r+m[7]*g+m[8]*b;}
    out[o+3]=a;
  }
  return out;
}
// Lays a piece of sw by sh into a larger one at left, up, and repeats its border around it.
function stretch(s,sw,sh,left,up,w,h,n){
  const o=new Float32Array(w*h*n);
  for(let y=0;y<h;y++){const row=O.clamp(y-up,0,sh-1)*sw,at=y*w;
    for(let x=0;x<w;x++){const i=(row+O.clamp(x-left,0,sw-1))*n,q=(at+x)*n;for(let c=0;c<n;c++)o[q+c]=s[i+c];}}
  return o;
}
const NOTHING=0; // The name of a mask tile that holds nothing.
class Engine{
  constructor({budget=768e6,tile=T}={}){this.T=tile;this.budget=budget;this.held=0;this.peak=0;this.tiles=new Map();this.repairs=new Map();this.worked=0;this.found=0;this.turn=0;this.stop=null;this.keep=new Set();this.names=new Map();this.known=new Map();this.g=null;}
  // Takes a new stack. The place where it first differs from the last one is where somebody is
  // working. What lies just below that place is kept, so that the next change there is quick.
  set(g){
    const old=this.g,keep=new Set();this.g=g;this.known.clear();if(this.names.size>2e6)this.forget();
    if(old){const was=new Set(old.nodes.map(n=>n.key));for(const n of g.nodes)if(!was.has(n.key)&&n.in>=0&&was.has(g.nodes[n.in].key)){keep.add(g.nodes[n.in].key);break;}if(!keep.size)this.keep.forEach(k=>was.has(k)&&keep.add(k));}
    this.keep=keep;return this;
  }
  forget(){this.names.clear();this.known.clear();this.tiles.clear();this.repairs.clear();this.held=0;}
  name(t){let n=this.names.get(t);if(n===undefined)this.names.set(t,n=this.names.size+1);return n;}
  // The name of a tile of a node. An edit that does not reach the tile leaves the name as it was.
  id(i,k,tx,ty){
    const at='n'+i+'/'+k+'/'+tx+'/'+ty,was=this.known.get(at);if(was!==undefined)return was;
    const n=this.g.nodes[i],p=n.p,here=this.place(k,tx,ty),below=()=>this.id(n.in,k,tx,ty),sel=n.mask>=0?this.idOf(n.mask,k,tx,ty):-1;let r;
    if(n.in<0)r=this.name(n.key+'/'+k+'/'+tx+'/'+ty);
    else if(sel===NOTHING||n.opacity<=0)r=below();
    else if(LAYER.has(n.op)&&p.bounds&&!this.meets(p.bounds,k,here,2))r=below();
    else if(n.op==='group')r=this.name('g'+n.own+'/'+below()+'/'+this.id(n.sub,k,tx,ty)+'/'+sel);
    else if(REPAIR.has(n.op))r=this.meets(p.bounds,k,here,8)?this.name('r'+n.key+'/'+k+'/'+tx+'/'+ty):below();
    else{
      const z={k,W:this.g.width,H:this.g.height},A=O.AREA[n.op];let m=0;
      if(A){const S=A.wide?A.wide(p,k):0;m=S>=WIDE?split(S).far:A.margin(p,k,z);if(A.shapes){const q=A.shapes(p,k,z);if(q)m=q*2+4*64;}}
      r=this.name('o'+n.own+'/'+(m?tx+'/'+ty+'/'+this.near(k,here,m,(x,y)=>this.id(n.in,k,x,y)):below())+'/'+sel);
    }
    this.known.set(at,r);return r;
  }
  idOf(i,k,tx,ty){
    const at='m'+i+'/'+k+'/'+tx+'/'+ty,was=this.known.get(at);if(was!==undefined)return was;
    const m=this.g.masks[i],p=m.p,here=this.place(k,tx,ty),before=m.prev>=0?this.idOf(m.prev,k,tx,ty):NOTHING,place='/'+k+'/'+tx+'/'+ty;let r,own;
    if(m.kind==='feather'||m.kind==='grow'){const reach=m.kind==='grow'?Math.ceil(Math.abs(p.radius)/k):far(p.radius/2/k),t=this.near(k,here,reach,(x,y)=>this.idOf(m.prev,k,x,y));r=/^(0,)+$/.test(t)?NOTHING:this.name(m.own+place+'/'+t);}
    else{
      if(m.kind==='brush')own=this.touching(p.strokes,k,here);
      else if(m.kind==='shape')own=this.meets(m.bounds,k,here,far(p.feather/2/k)+2)?m.own+place:'';
      else if(m.kind==='ramp')own=m.own+place;
      else if(m.kind==='use'){const o=this.idOf(p.other,k,tx,ty);own=o===NOTHING?'':'u'+o;}
      else if(m.kind==='invert')own='';
      else{const e=far((p.sample||0)/2/k);own=m.own+'/'+(e?place+this.near(k,here,e,(x,y)=>this.id(m.at,k,x,y)):this.id(m.at,k,tx,ty));}
      const empty=own===''&&!m.invert;
      if(m.kind==='invert')r=this.name('v'+before+place);
      else if(m.how==='add')r=empty?before:this.name('a'+own+'/'+m.invert+'/'+before+place);
      else if(before===NOTHING)r=NOTHING;
      else if(m.how==='subtract')r=empty?before:this.name('s'+own+'/'+m.invert+'/'+before+place);
      else r=empty?NOTHING:this.name('i'+own+'/'+m.invert+'/'+before+place);
    }
    this.known.set(at,r);return r;
  }
  meets([l,t,r,b],k,[x,y,w,h],m){return r/k>x-m&&b/k>y-m&&l/k<x+w+m&&t/k<y+h+m;}
  near(k,[x,y,w,h],m,f){const [W,H]=this.size(k);let t='';for(let v=Math.floor(Math.max(0,y-m)/this.T);v*this.T<Math.min(H,y+h+m);v++)for(let u=Math.floor(Math.max(0,x-m)/this.T);u*this.T<Math.min(W,x+w+m);u++)t+=f(u,v)+',';return t;}
  // Which pieces of the strokes touch the tile. Only those belong to its name.
  touching(list,k,[x,y,w,h]){
    let t='';const X0=(x-1)*k,Y0=(y-1)*k,X1=(x+w+1)*k,Y1=(y+h+1)*k;
    for(const s of list){const p=s.points;let any='';for(let i=0;i<p.length;i+=3){const j=i+3<p.length?i+3:i;if(j===i&&p.length>3)break;const R=s.radius*Math.max(p[i+2],p[j+2])+k;
      if(Math.min(p[i],p[j])-R<X1&&Math.max(p[i],p[j])+R>X0&&Math.min(p[i+1],p[j+1])-R<Y1&&Math.max(p[i+1],p[j+1])+R>Y0)any+=p[i]+','+p[i+1]+','+p[i+2]+','+p[j]+','+p[j+1]+','+p[j+2]+';';}
      if(any)t+=s.radius+'|'+s.hardness+'|'+s.flow+'|'+(s.erase?1:0)+'|'+any;}
    return t&&'b'+this.name(t);
  }
  check(){if(this.stop&&this.stop())throw Object.assign(Error('Stopped'),{stopped:true});}
  size(k){return [Math.ceil(this.g.width/k),Math.ceil(this.g.height/k)];}
  // The tiles used longest ago go first. What the piece in hand has already used stays, even above the
  // budget: letting go of it would mean to work it out again and again.
  store(key,b){
    this.tiles.set(key,{b,turn:this.turn});this.held+=b.byteLength;this.peak=Math.max(this.peak,this.held);
    for(const [k,v] of this.tiles){if(this.held<=this.budget||v.turn===this.turn)break;this.tiles.delete(k);this.held-=v.b.byteLength;}
  }
  recall(key){const v=this.tiles.get(key);if(!v)return undefined;this.tiles.delete(key);v.turn=this.turn;this.tiles.set(key,v);this.found++;return v.b;}
  place(k,tx,ty){const [W,H]=this.size(k);return [tx*this.T,ty*this.T,Math.min(this.T,W-tx*this.T),Math.min(this.T,H-ty*this.T)];}
  // Says which edit an error belongs to, so that whoever holds the code can name its line.
  blame(n,f){try{return f();}catch(e){if(e.edit===undefined&&!e.stopped)e.edit=n.edit;throw e;}}
  // A tile that others may look at but not change.
  tile(i,k,tx,ty){const key=this.id(i,k,tx,ty);let b=this.recall(key);if(!b){b=this.work(i,k,tx,ty);this.store(key,b);}return b;}
  // A tile for the asker to change.
  own(i,k,tx,ty){const n=this.g.nodes[i],key=this.id(i,k,tx,ty),b=this.recall(key);if(b)return b.slice();const r=this.work(i,k,tx,ty);if(this.keep.has(n.key))this.store(key,r.slice());return r;}
  // The steps of a mask build on each other. Only its end, and what a wide step looks at, is kept.
  part(i,k,tx,ty){const key=this.idOf(i,k,tx,ty),b=this.recall(key);if(b)return b;const [,,w,h]=this.place(k,tx,ty);return key===NOTHING?new Float32Array(w*h):this.select(i,k,tx,ty);}
  mask(i,k,tx,ty){const key=this.idOf(i,k,tx,ty);let b=this.recall(key);if(!b){if(key===NOTHING){const [,,w,h]=this.place(k,tx,ty);return new Float32Array(w*h);}b=this.select(i,k,tx,ty);this.store(key,b);}return b;}
  // Any piece of a node or a mask, put together from tiles. Beyond the picture its border goes on.
  grab(i,k,x0,y0,w,h,n=4){
    const [W,H]=this.size(k),ax=O.clamp(x0,0,W-1),ay=O.clamp(y0,0,H-1),bx=O.clamp(x0+w,ax+1,W),by=O.clamp(y0+h,ay+1,H),pw=bx-ax,ph=by-ay,out=new Float32Array(pw*ph*n);
    for(let ty=Math.floor(ay/this.T);ty*this.T<by;ty++)for(let tx=Math.floor(ax/this.T);tx*this.T<bx;tx++){
      const [X,Y,tw,th]=this.place(k,tx,ty),b=n===4?this.tile(i,k,tx,ty):this.mask(i,k,tx,ty),l=Math.max(X,ax),r=Math.min(X+tw,bx);
      for(let y=Math.max(Y,ay);y<Math.min(Y+th,by);y++)out.set(b.subarray(((y-Y)*tw+l-X)*n,((y-Y)*tw+r-X)*n),((y-ay)*pw+l-ax)*n);
    }
    return pw===w&&ph===h&&ax===x0&&ay===y0?out:stretch(out,pw,ph,ax-x0,ay-y0,w,h,n);
  }
  work(i,k,tx,ty){return this.blame(this.g.nodes[i],()=>this.make(i,k,tx,ty));}
  make(i,k,tx,ty){
    this.check();const n=this.g.nodes[i],[x0,y0,w,h]=this.place(k,tx,ty),p=n.p;this.worked++;
    if(n.op==='clear')return new Float32Array(w*h*4);
    if(n.op==='picture')return load(this.g.sources[p.source],k,x0,y0,w,h);
    if(n.in>=0&&this.id(i,k,tx,ty)===this.id(n.in,k,tx,ty))return this.own(n.in,k,tx,ty);
    let cover=null,some=true;if(n.mask>=0){cover=this.mask(n.mask,k,tx,ty);some=cover.some(v=>v>0);}
    if(!some||n.opacity<=0)return this.own(n.in,k,tx,ty);
    if(n.op==='group'){const d=this.own(n.in,k,tx,ty);O.over(d,this.own(n.sub,k,tx,ty),cover,n.opacity,n.blend);return d;}
    if(LAYER.has(n.op)){const d=this.own(n.in,k,tx,ty),s=this.layer(n,k,x0,y0,w,h);if(s)O.over(d,s,cover,n.opacity,n.blend);return d;}
    const whole=!cover&&n.opacity>=1&&n.blend==='normal',z={k,W:this.g.width,H:this.g.height,frame:this.g.frame};
    if(O.AREA[n.op]){
      const A=O.AREA[n.op],S=A.wide?A.wide(p,k):0;
      if(S>=WIDE){const r=this.soft(n.in,k,tx,ty,S,4);if(whole)return r;const d=this.own(n.in,k,tx,ty);O.mix(d,r,cover,n.opacity,n.blend);return d;}
      const m=A.margin(p,k,z);if(A.shapes){const r=A.shapes(p,k,z);z.shapes=r?this.shapes(n.in,k,tx,ty,r):null;}
      const s=this.grab(n.in,k,x0-m,y0-m,w+2*m,h+2*m),r=A.run(s,w+2*m,h+2*m,m,p,z);if(whole)return r;
      const d=m?new Float32Array(w*h*4):s;if(m)for(let y=0;y<h;y++)d.set(s.subarray(((y+m)*(w+2*m)+m)*4,((y+m)*(w+2*m)+m+w)*4),y*w*4);
      O.mix(d,r,cover,n.opacity,n.blend);return d;
    }
    const d=this.own(n.in,k,tx,ty);
    if(REPAIR.has(n.op)){
      const r=this.repair(n,k),ax=Math.max(x0,r.x),ay=Math.max(y0,r.y),bx=Math.min(x0+w,r.x+r.w),by=Math.min(y0+h,r.y+r.h);if(ax>=bx||ay>=by)return d;
      const e=d.slice();for(let y=ay;y<by;y++)for(let x=ax;x<bx;x++){const c=r.cover[(y-r.y)*r.w+x-r.x];if(!(c>0))continue;const a=((y-y0)*w+x-x0)*4,b=((y-r.y)*r.w+x-r.x)*4;for(let q=0;q<4;q++)e[a+q]+=(r.data[b+q]-e[a+q])*c;}
      if(whole)return e;O.mix(d,e,cover,n.opacity,n.blend);return d;
    }
    const f=O.MAKE[n.op](p,z);if(whole){O.point(f,d,w,h,x0,y0,k);return d;}
    const r=d.slice();O.point(f,r,w,h,x0,y0,k);O.mix(d,r,cover,n.opacity,n.blend);return d;
  }
  // A tile of a node (n 4), a mask (n 1) or its brightness (n 0) averaged over q by q pixels. What
  // is very soft can be worked out on those without a visible difference, and much faster.
  low(i,k,q,tx,ty,n){
    const key=(n===1?'m'+this.idOf(i,k,tx,ty):'n'+this.id(i,k,tx,ty))+'/'+q+(n?'':'light')+(n===1?'/'+k+'/'+tx+'/'+ty:''),was=this.recall(key);if(was)return was;
    const [x0,y0,w,h]=this.place(k,tx,ty),W=Math.ceil(w/q),H=Math.ceil(h/q),c=n||1,o=new Float32Array(W*H*c);
    let b=n===1?this.mask(i,k,tx,ty):this.tile(i,k,tx,ty);if(!n){const t=new Float32Array(w*h);for(let j=0;j<t.length;j++)t[j]=O.clear(b,j*4);b=t;}
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=Math.min(w,(x+1)*q),Y=Math.min(h,(y+1)*q),N=(X-x*q)*(Y-y*q);for(let e=0;e<c;e++){let s=0;for(let v=y*q;v<Y;v++)for(let u=x*q;u<X;u++)s+=b[(v*w+u)*c+e];o[(y*W+x)*c+e]=s/N;}}
    this.store(key,o);return o;
  }
  lows(i,k,q,x0,y0,w,h,n){
    const [W,H]=this.size(k).map(v=>Math.ceil(v/q)),t=this.T/q,c=n||1,ax=O.clamp(x0,0,W-1),ay=O.clamp(y0,0,H-1),bx=O.clamp(x0+w,ax+1,W),by=O.clamp(y0+h,ay+1,H),out=new Float32Array((bx-ax)*(by-ay)*c);
    for(let ty=Math.floor(ay/t);ty*t<by;ty++)for(let tx=Math.floor(ax/t);tx*t<bx;tx++){const b=this.low(i,k,q,tx,ty,n),tw=Math.min(t,W-tx*t),l=Math.max(tx*t,ax),r=Math.min(tx*t+tw,bx);for(let y=Math.max(ty*t,ay);y<Math.min((ty+1)*t,by);y++)out.set(b.subarray(((y-ty*t)*tw+l-tx*t)*c,((y-ty*t)*tw+r-tx*t)*c),((y-ay)*(bx-ax)+l-ax)*c);}
    return stretch(out,bx-ax,by-ay,ax-x0,ay-y0,w,h,c);
  }
  // A wide bell curve over a tile: average in blocks, blur those, and draw them up again. The blocks
  // themselves already blur a little, which is taken off first.
  soft(i,k,tx,ty,sigma,n){
    const {q,s,r}=split(sigma),[x0,y0,w,h]=this.place(k,tx,ty),W=Math.ceil(w/q)+4,H=Math.ceil(h/q)+4;
    return O.enlarge(O.gauss(this.lows(i,k,q,x0/q-2-r,y0/q-2-r,W+2*r,H+2*r,n),W+2*r,H+2*r,r,s,n),w,h,q,n);
  }
  shapes(i,k,tx,ty,radius){
    let q=1;while(q*2<=radius/6&&q<64)q*=2;const [x0,y0,w,h]=this.place(k,tx,ty),r=Math.max(1,Math.round(radius/q)),W=Math.ceil(w/q)+4,H=Math.ceil(h/q)+4,m=2*r;
    return O.enlarge(O.shapes(this.lows(i,k,q,x0/q-2-m,y0/q-2-m,W+2*m,H+2*m,0),W+2*m,H+2*m,r,.0045),w,h,q,2);
  }
  layer(n,k,x0,y0,w,h){
    const p=n.p;
    if(n.op==='gradient')return O.gradient(p,x0,y0,w,h,k);
    if(n.op==='fill'){const c=O.hex(p.hex),o=new Float32Array(w*h*4);for(let i=0;i<o.length;i+=4){o[i]=c[0];o[i+1]=c[1];o[i+2]=c[2];o[i+3]=1;}return o;}
    const [l,t,r,b]=p.bounds;if(r/k<=x0-1||b/k<=y0-1||l/k>=x0+w+1||t/k>=y0+h+1)return null;
    if(n.op==='line')return O.paint(O.hex(p.hex),O.strokes(p.strokes,x0,y0,w,h,k));
    const cover=O.raster(k===1?p.loops:p.loops.map(l=>l.map(v=>v/k)),x0,y0,w,h);
    if(n.op==='shape')return O.paint(O.hex(p.hex),cover);
    // A picture on the picture. First averaged in blocks, then placed, then cut to its clean edge.
    const s=this.g.sources[p.source],sx=s.w/p.width,sy=s.h/p.height,kk=level(1/Math.max(1,k*Math.min(sx,sy))),a=p.turn*Math.PI/180,cs=p.turn?Math.cos(a):1,sn=p.turn?Math.sin(a):0,cx=p.x+p.width/2,cy=p.y+p.height/2;
    const X=sx/kk,Y=sy/kk,map=[k*cs*X,k*sn*X,(s.w/2)/kk-(cx*cs+cy*sn)*X,-k*sn*Y,k*cs*Y,(s.h/2)/kk-(cy*cs-cx*sn)*Y];for(const i of [0,1,3,4])if(Math.abs(map[i])<1e-12)map[i]=0;
    for(const i of [0,4])if(Math.abs(map[i]-1)<1e-12)map[i]=1;
    const o=O.resample((...q)=>load(s,kk,...q),map,x0,y0,w,h);for(let i=0;i<cover.length;i++){const c=cover[i];if(c<1)for(let q=0;q<4;q++)o[i*4+q]*=c;}
    return o;
  }
  select(i,k,tx,ty){
    this.check();const m=this.g.masks[i],p=m.p,[x0,y0,w,h]=this.place(k,tx,ty),before=()=>m.prev>=0?this.part(m.prev,k,tx,ty):null;let b;
    switch(m.kind){
      case 'feather':{const s=p.radius/2/k;if(s>=WIDE)return this.soft(m.prev,k,tx,ty,s,1);const r=O.reach(s);return O.gauss(this.grab(m.prev,k,x0-r,y0-r,w+2*r,h+2*r,1),w+2*r,h+2*r,r,s,1);}
      case 'grow':{const r=Math.abs(p.radius)/k,e=Math.ceil(r);return e?O.spread(this.grab(m.prev,k,x0-e,y0-e,w+2*e,h+2*e,1),w+2*e,h+2*e,e,p.radius/k,1):before().slice();}
      case 'invert':return before().map(v=>1-v);
      case 'use':b=this.mask(p.other,k,tx,ty).slice();break;
      case 'shape':{
        const s=p.feather/2/k;
        if(s>=WIDE){const {q,s:e,r}=split(s),W=Math.ceil(w/q)+4,H=Math.ceil(h/q)+4;b=O.enlarge(O.gauss(O.raster(p.loops.map(l=>l.map(v=>v/k/q)),x0/q-2-r,y0/q-2-r,W+2*r,H+2*r),W+2*r,H+2*r,r,e,1),w,h,q,1);break;}
        const r=O.reach(s),l=p.loops.map(l=>l.map(v=>v/k));b=O.raster(l,x0-r,y0-r,w+2*r,h+2*r);if(s>=.18)b=O.gauss(b,w+2*r,h+2*r,r,s,1);else if(r)b=O.raster(l,x0,y0,w,h);break;}
      case 'ramp':b=O.ramp(p,x0,y0,w,h,k);break;
      case 'brush':b=O.strokes(p.strokes,x0,y0,w,h,k);break;
      default:{ // Looked up in a softened picture when a sample size is given, so that noise makes no holes.
        const s=(p.sample||0)/2/k,r=O.reach(s);let t;
        if(!r)t=this.tile(m.at,k,tx,ty);
        else{const key='soft'+s+'/'+tx+'/'+ty+'/'+this.near(k,[x0,y0,w,h],far(s),(x,y)=>this.id(m.at,k,x,y));t=this.recall(key);if(!t)this.store(key,t=s>=WIDE?this.soft(m.at,k,tx,ty,s,4):O.gauss(this.grab(m.at,k,x0-r,y0-r,w+2*r,h+2*r),w+2*r,h+2*r,r,s,4));}
        b=O.pick(O.PICK[m.kind](p),t,w,h);
      }
    }
    return O.join(before(),b,m.how,m.invert);
  }
  // A repair is worked out once for its whole place, because its edge and its middle depend on
  // each other. Then tiles take their share.
  repair(n,k){
    const key=n.key+'/'+k;let r=this.repairs.get(key);if(r)return r;
    const p=n.p,S=p.strokes,[W,H]=this.size(k);
    const around=(k,pad)=>{const [W,H]=this.size(k),[l,t,r,b]=p.bounds,x=Math.max(0,Math.floor(l/k)-pad),y=Math.max(0,Math.floor(t/k)-pad);return [x,y,Math.min(W,Math.ceil(r/k)+pad)-x,Math.min(H,Math.ceil(b/k)+pad)-y];};
    if(n.op==='patch'&&k>1){ // Built on the real picture and then averaged, so that a small view shows the same thing.
      const f=this.repair(n,1),x=Math.floor(f.x/k),y=Math.floor(f.y/k),w=Math.min(W,Math.ceil((f.x+f.w)/k))-x,h=Math.min(H,Math.ceil((f.y+f.h)/k))-y,data=this.grab(n.in,k,x,y,w,h),cover=new Float32Array(w*h);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){let c=0;const s=[0,0,0,0];for(let v=0;v<k;v++)for(let u=0;u<k;u++){const X=(x+i)*k+u-f.x,Y=(y+j)*k+v-f.y;if(X<0||Y<0||X>=f.w||Y>=f.h)continue;const q=Y*f.w+X,a=f.cover[q];if(!a)continue;c+=a;for(let e=0;e<4;e++)s[e]+=f.data[q*4+e]*a;}if(c>0){cover[j*w+i]=c/(k*k);for(let e=0;e<4;e++)data[(j*w+i)*4+e]=s[e]/c;}}
      r={x,y,w,h,data,cover};
    }else{
      const [x,y,w,h]=around(k,n.op==='patch'?Math.ceil(O.clamp(Math.max(p.bounds[2]-p.bounds[0],p.bounds[3]-p.bounds[1])*.9,24,160)):6);if(w<1||h<1)return {x:0,y:0,w:0,h:0};
      const to=this.grab(n.in,k,x,y,w,h),cover=O.strokes(S,x,y,w,h,k);let data;
      if(n.op==='patch'){
        const t=flat(to),hole=new Uint8Array(w*h);for(let i=0;i<hole.length;i++)hole[i]=cover[i]>0?1:0;
        const a=O.rebuild(t,hole,w,h,()=>this.check()).at;data=whole(O.heal(t,a,cover,w,h),to);
      }else{
        const [dx,dy]=n.op==='remove'?this.search(n):[p.dx,p.dy],from=this.grab(n.in,k,x+Math.round(dx/k),y+Math.round(dy/k),w,h);
        data=n.op==='clone'?from:whole(O.heal(flat(to),flat(from),cover,w,h),to);
      }
      r={x,y,w,h,data,cover};
    }
    this.repairs.set(key,r);if(this.repairs.size>200)this.repairs.delete(this.repairs.keys().next().value);return r;
  }
  // Looks for clean skin, wall or sky beside a mark. It looks at one fixed size, whatever the
  // view is, so that the small view and the export take the same place.
  search(n){
    if(n.where)return n.where;const key=n.key+'/where';let r=this.repairs.get(key);if(r)return r;
    const p=n.p,wide=Math.min(p.bounds[2]-p.bounds[0],p.bounds[3]-p.bounds[1]),k=level(1/Math.max(1,wide/22)),[W,H]=this.size(k),[l,t,e,b]=p.bounds.map(v=>v/k),R=Math.ceil(Math.max(wide/k*2.5,(e-l+b-t)*.6)+6);
    const x=Math.max(0,Math.floor(l)-R-5),y=Math.max(0,Math.floor(t)-R-5),w=Math.min(W,Math.ceil(e)+R+5)-x,h=Math.min(H,Math.ceil(b)+R+5)-y,s=flat(this.grab(n.in,k,x,y,w,h)),c=O.strokes(p.strokes,x,y,w,h,k),bad=new Uint8Array(w*h);for(let i=0;i<bad.length;i++)bad[i]=c[i]>0?1:0;
    const ring=[],inside=[];for(let j=0;j<h;j++)for(let i=0;i<w;i++){if(bad[j*w+i]){inside.push([i,j]);continue;}let near=false;for(let v=-3;v<=3&&!near;v++)for(let u=-3;u<=3;u++){const X=i+u,Y=j+v;if(X>=0&&Y>=0&&X<w&&Y<h&&bad[Y*w+X]){near=true;break;}}if(near)ring.push([i,j]);}
    const thin=Math.max(1,Math.ceil(ring.length/400)),some=ring.filter((_,i)=>i%thin===0),spots=O.standout(s,bad,w,h,ring,Math.max(2,wide/k/4)),rough=ring.length&&O.match(s,bad,w,h,some,inside,0,0,R,R,2,R,spots),best=rough&&O.match(s,bad,w,h,some,inside,rough[0],rough[1],1,1,1,R,spots);
    if(!best)throw Error('There is no clean place beside this mark. Use heal with a source of your own, or patch');
    r=[best[0]*k,best[1]*k];this.repairs.set(key,r);return r;
  }
  // The finished picture, or a piece of it. out: {width, height} of the whole result in pixels,
  // and left, top when the whole begins between two pixels. x, y, w, h: the piece. node: the last edit that counts. full: work on every point of the original.
  view(node,out,x,y,w,h,full){
    this.turn++;const {frame:f,width:W,height:H}=this.g,sx=f.w/out.width,sy=f.h/out.height,k=full?1:level(1/Math.max(1,Math.min(sx,sy))),a=f.turn*Math.PI/180,cs=f.turn?Math.cos(a):1,sn=f.turn?Math.sin(a):0,cx=f.x+f.w/2,cy=f.y+f.h/2,mx=f.flip==='horizontal'||f.flip==='both'?-1:1,my=f.flip==='vertical'||f.flip==='both'?-1:1;
    const A=sx*mx,B=sy*my,map=[A*cs/k,B*sn/k,(cx-mx*f.w/2*cs-my*f.h/2*sn)/k,-A*sn/k,B*cs/k,(cy+mx*f.w/2*sn-my*f.h/2*cs)/k];
    if(out.left||out.top){map[2]+=map[0]*(out.left||0)+map[1]*(out.top||0);map[5]+=map[3]*(out.left||0)+map[4]*(out.top||0);}
    for(const i of [0,1,3,4]){if(Math.abs(map[i])<1e-12)map[i]=0;if(Math.abs(map[i]-1)<1e-12)map[i]=1;}
    const o=O.resample((X,Y,w,h)=>this.grab(node,k,X,Y,w,h),map,x,y,w,h);
    // Where a turned frame reaches over the picture there is nothing, with a clean edge.
    const corner=[[0,0],[out.width,0],[out.width,out.height],[0,out.height]].map(([u,v])=>[(map[0]*u+map[1]*v+map[2])*k,(map[3]*u+map[4]*v+map[5])*k]);
    if(corner.some(([u,v])=>u<-.01||v<-.01||u>W+.01||v>H+.01)){
      const det=map[0]*map[4]-map[1]*map[3],back=(X,Y)=>{const u=X/k-map[2],v=Y/k-map[5];return [(map[4]*u-map[1]*v)/det,(map[0]*v-map[3]*u)/det];},c=O.raster([[...back(0,0),...back(W,0),...back(W,H),...back(0,H)]],x,y,w,h);
      for(let i=0;i<c.length;i++)if(c[i]<1)for(let q=0;q<4;q++)o[i*4+q]*=c[i];
    }
    return o;
  }
}
// Colours on the looks-equal scale, out of their alpha, three numbers a pixel, and back again.
function flat(b){const o=new Float32Array(b.length/4*3);for(let i=0,j=0;i<b.length;i+=4,j+=3){const a=b[i+3];if(a>0)for(let c=0;c<3;c++)o[j+c]=O.enc(b[i+c]/a);}return o;}
function whole(t,like){const o=new Float32Array(like.length);for(let i=0,j=0;i<o.length;i+=4,j+=3){const a=like[i+3];for(let c=0;c<3;c++)o[i+c]=O.dec(t[j+c])*a;o[i+3]=a;}return o;}
return {Engine,T,level,load};
});
