// The brush. It shapes and paints what is chosen, and each stroke becomes one line of code that can
// be changed or taken away later. A surface says where the mouse meets it, shows a stroke while
// the hand still moves, and writes it down. So land, and later other things, share one brush.
import * as T from 'three';
import {START} from './person.js';
export const LAND={raise:'Raise',dig:'Dig',smooth:'Smooth',level:'Level',rough:'Roughen',grass:'Grass',soil:'Soil',rock:'Rock',sand:'Sand',snow:'Snow'};
// Metres for what moves the ground, a share from 0 to 1 for everything else.
export const inMetres=k=>['raise','dig','rough'].includes(k);
export class LandSurface{
  constructor(view,owner,land){this.view=view;this.owner=owner;this.land=land.land;this.skin=land;this.hand=null;this.kind='land';}
  // Where a ray of sight meets the ground. It walks over the cells, which is quicker than asking every triangle.
  hit(ray){
    const L=window.EidLand,l=this.land,o=ray.origin,d=ray.direction;let a=0,b=1e6;
    for(const [p,q,lo,hi] of [[o.x,d.x,l.x0,l.x0+l.width],[o.z,d.z,l.z0,l.z0+l.depth]]){if(Math.abs(q)<1e-9){if(p<lo||p>hi)return null;continue;}const s=(lo-p)/q,t=(hi-p)/q;a=Math.max(a,Math.min(s,t));b=Math.min(b,Math.max(s,t));}
    if(a>=b)return null;const flat=Math.max(1e-3,Math.hypot(d.x,d.z)),step=Math.max((b-a)/4000,l.cell*.8/flat),above=t=>{const y=L.height(l,o.x+d.x*t,o.z+d.z*t);return y===y?o.y+d.y*t-y:1;};
    let was=above(a+1e-6);if(was<0)return null;
    for(let t=a+step;;t+=step){const e=Math.min(t,b-1e-6),h=above(e);if(h<=0){let lo=e-step,hi=e;for(let i=0;i<18;i++){const m=(lo+hi)/2;above(m)>0?lo=m:hi=m;}return new T.Vector3(o.x+d.x*hi,o.y+d.y*hi,o.z+d.z*hi);}if(e>=b-1e-6)return null;was=h;}
  }
  ring(at,radius){const L=window.EidLand,out=[];for(let i=0;i<=72;i++){const a=i/72*Math.PI*2,x=at.x+radius*Math.cos(a),z=at.z+radius*Math.sin(a),y=L.height(this.land,x,z);out.push(new T.Vector3(x,(y===y?y:at.y)+this.land.cell*.15,z));}return out;}
  // The path of a stroke that stands in the code already.
  path(text){const L=window.EidLand,p=L.points.read(text),out=[];for(let i=0;i<p.length;i+=2){const n=i+2<p.length?Math.max(1,Math.ceil(Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1])/this.land.cell/2)):1;for(let j=0;j<n;j++){const u=j/n,x=p[i]+(i+2<p.length?(p[i+2]-p[i])*u:0),z=p[i+1]+(i+2<p.length?(p[i+3]-p[i+1])*u:0),y=L.height(this.land,x,z);out.push(new T.Vector3(x,(y===y?y:0)+this.land.cell*.3,z));}}return out;}
  begin(){this.hand=window.EidLand.trial(this.land);this.points=[];}
  words(b){return [b.kind,b.radius,b.strength,window.EidLand.points.write(this.points,Math.max(.02,b.radius*.03))];}
  move(at,b){const p=this.points,n=p.length;if(n&&Math.hypot(at.x-p[n-2],at.z-p[n-1])<b.radius*.06)return false;p.push(at.x,at.z);this.skin.changed(this.hand.show({kind:'brush',values:this.words(b)}));return true;}
  end(){this.hand.keep();this.hand=null;return this.points.length>0;}
  cancel(){if(this.hand){this.skin.changed(this.hand.drop());this.hand=null;}}
}
// The ground as the quick view shows it: the same heights as in the film, with the colours of its cover.
export class LandSkin{
  constructor(spec,base,before){
    const L=window.EidLand,l=this.land=L.make(spec,before?.land);this.base=base;const m=this.m=L.mesh(l),c=this.c=L.colours(l,base),g=this.geometry=new T.BufferGeometry(),v=this.v=new T.InterleavedBuffer(m.v,6);v.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0));g.setAttribute('normal',new T.InterleavedBufferAttribute(v,3,3));g.setAttribute('color',this.ink=new T.BufferAttribute(c,3));this.ink.setUsage(T.DynamicDrawUsage);g.setIndex(new T.BufferAttribute(m.t,1));
    // The shape stands in world places already. The object that carries it has its place as well, which is taken out again.
    g.translate(-l.x,-l.y,-l.z);g.computeBoundingSphere();this.at=[l.x,l.y,l.z];
  }
  changed(r){
    if(!r||r[2]<r[0])return;const L=window.EidLand,l=this.land,[x,y,z]=this.at,v=this.m.v,i0=Math.max(0,r[0]-1),i1=Math.min(l.nx-1,r[2]+1),k0=Math.max(0,r[1]-1),k1=Math.min(l.nz-1,r[3]+1);
    L.refresh(l,this.m,r);for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){const q=6*(k*l.nx+i);v[q]-=x;v[q+1]-=y;v[q+2]-=z;}
    L.colours(l,this.base,r,this.c);const a=k0*l.nx,n=(k1-k0+1)*l.nx;this.v.clearUpdateRanges();this.v.addUpdateRange(a*6,n*6);this.v.needsUpdate=true;this.ink.clearUpdateRanges();this.ink.addUpdateRange(a*3,n*3);this.ink.needsUpdate=true;
  }
}
export class Brush{
  constructor(view,{start,draw,done}){
    Object.assign(this,{view,start,draw,done,surface:null,mode:'land',land:{kind:'raise',radius:4},clay:{kind:'grab',hard:.2,mirror:true,sizes:structuredClone(START)},metres:1.5,share:.7,down:false});
    this.cursor=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xff7a3c,depthTest:false,transparent:true}));this.cursor.visible=false;this.cursor.frustumCulled=false;this.inner=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xff7a3c,depthTest:false,transparent:true,opacity:.35}));this.inner.visible=false;this.inner.frustumCulled=false;
    this.trace=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xff7a3c,depthTest:false,transparent:true}));this.trace.visible=false;this.trace.frustumCulled=false;view.help.add(this.cursor,this.inner,this.trace);
    // Before the other handles hear of it: the left button draws, the right one still turns the view.
    const box=view.canvas.parentElement;box.addEventListener('pointerdown',e=>{if(!this.surface||e.target!==view.canvas)return;if(e.button!==0||e.altKey)return;e.stopPropagation();e.preventDefault();this.press(e);},true);
    box.addEventListener('pointermove',e=>{if(!this.surface)return;if(this.down)e.stopPropagation();this.over(e);},true);const up=e=>{if(!this.down)return;e.stopPropagation();this.lift();};box.addEventListener('pointerup',up,true);box.addEventListener('pointercancel',up,true);view.canvas.addEventListener('pointerleave',()=>{if(!this.down)this.hide();});
  }
  // The kind and the size that are chosen now, for land in metres and for a body in millimetres.
  get kind(){return this[this.mode].kind;}set kind(k){this[this.mode].kind=k;}
  get radius(){return this.mode==='clay'?this.clay.sizes[this.clay.kind][0]:this.land.radius;}set radius(r){if(this.mode==='clay')this.clay.sizes[this.clay.kind][0]=r;else this.land.radius=r;}
  get strength(){return this.mode==='clay'?this.clay.sizes[this.clay.kind][1]:inMetres(this.kind)?this.metres:this.share;}
  // What a stroke does now: with Shift it smooths, with Ctrl it does the opposite.
  now(e){let kind=this.kind,strength=this.strength;if(this.mode==='clay'){const c=this.clay,pair={draw:'dig',dig:'draw',mask:'unmask',unmask:'mask'};let radius=this.radius;if(e?.shiftKey&&kind!=='grab'){kind='smooth';strength=c.sizes.smooth[1];}else if(e?.ctrlKey&&pair[kind])kind=pair[kind];if(e?.pointerType==='pen'&&e.pressure>0&&!['grab','fine'].includes(kind))strength=Math.max(.0001,strength*Math.min(1,.15+1.2*e.pressure));return {kind,radius,strength,hard:c.hard,mirror:c.mirror};}
    if(e?.shiftKey){kind='smooth';strength=this.share;}else if(e?.ctrlKey){if(kind==='raise')kind='dig';else if(kind==='dig')kind='raise';else if(!inMetres(kind)&&!['smooth','level'].includes(kind))strength=-strength;}return {kind,radius:this.radius,strength};}
  use(surface){if(this.surface===surface)return;this.surface?.cancel();this.surface=surface;if(surface)this.mode=surface.kind;this.down=false;this.view.brushing=false;const o=this.view.orbit;o.mouseButtons=surface?{LEFT:null,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE}:{LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.PAN};this.view.canvas.style.cursor=surface?'crosshair':'';if(!surface)this.hide();}
  hide(){this.cursor.visible=this.inner.visible=false;this.view.need();}
  ray(e){const v=this.view,b=v.canvas.getBoundingClientRect(),k=v.cam===v.film&&v.box?v.box:{x:0,y:0,w:v.w,h:v.h},r=new T.Raycaster();r.setFromCamera(new T.Vector2((e.clientX-b.left-k.x)/k.w*2-1,1-(e.clientY-b.top-k.y)/k.h*2),v.cam);return r.ray;}
  press(e){const at=this.surface.hit(this.ray(e),e);if(!at)return;this.view.canvas.setPointerCapture?.(e.pointerId);this.down=true;this.view.brushing=true;this.what=this.now(e);this.surface.begin(this.what);this.start(this.what);if(this.surface.move(at,this.what,this.ray(e)))this.draw(this.surface.words(this.what));this.show(at);}
  over(e){
    const ray=this.ray(e);if(this.down&&this.surface.grip?.()){if(this.surface.move(null,this.what,ray))this.draw(this.surface.words(this.what));this.view.need();return;}
    const at=this.surface.hit(ray,e);if(!at){if(!this.down)this.hide();return;}if(this.down&&this.surface.move(at,this.what,ray))this.draw(this.surface.words(this.what));this.show(at);}
  show(at){for(const [l,r] of [[this.cursor,1],[this.inner,.5]]){l.geometry.setFromPoints(this.surface.ring(at,this.radius*r));l.visible=true;}this.view.need();}
  lift(){this.down=false;const ok=this.surface.end();this.view.brushing=false;this.done(ok&&this.surface.words(this.what),this.what);this.view.need();}
  mark(points){this.trace.visible=!!points;if(points)this.trace.geometry.setFromPoints(points.length>1?points:[points[0],points[0].clone().add(new T.Vector3(0,.5,0))]);this.view.need();}
}
