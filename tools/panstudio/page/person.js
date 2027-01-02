// A person under the hand: the same shaping as in the film (form.js and sculpt.js), shown by the
// quick view at once and by the film renderer a moment later. The person stands as the model rests,
// so what is seen is exactly what the brush touches.
import * as T from 'three';
export const CLAY={grab:'Grab',draw:'Raise',dig:'Press in',inflate:'Inflate',smooth:'Smooth',flatten:'Flatten',pinch:'Pinch',crease:'Crease',fine:'Finer net',mask:'Protect',unmask:'Free again'};
// What a brush does by itself: a share for what takes hold or protects, millimetres for what moves the skin.
export const START={grab:[24,1],draw:[9,.8],dig:[8,.8],inflate:[16,1],smooth:[12,1],flatten:[14,1],pinch:[9,.6],crease:[5,.6],fine:[14,1.5],mask:[14,1],unmask:[14,1]};
export const isShare=k=>['grab','mask','unmask'].includes(k);
const COAT=[[/eye/i,0xf1ece6,.12],[/skin/i,0xd8a58c,.5],[/sole/i,0xe8e4da,.7],[/shoe|tongue|tab|lining/i,0x6d675f,.8],[/lace|sock/i,0xded9cf,.9],[/jean|trouser|pant/i,0x46566f,.9],[/.*/,0xb9b4a8,.9]];
const geometry=(p,n,t)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(n,3).setUsage(T.DynamicDrawUsage));g.setIndex(new T.BufferAttribute(t,1));return g;};
const even=(p,t)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(new T.BufferAttribute(t,1));g.computeVertexNormals();return g.attributes.normal.array;};
export class PersonSkin{
  constructor(model){
    const F=window.EidForm;this.figure=new F.Figure(model,{mirror:true});this.model=model;this.key='';this.group=new T.Group();this.group.matrixAutoUpdate=false;
    // Cloth is a sheet. With its front alone, one looks through a sleeve or a hem from inside.
    // Its shadow comes from the inner side alone, or the cloth would throw dark spots on itself.
    this.parts=model.parts.map((q,i)=>{const [,colour,rough]=COAT.find(([r])=>r.test(q.name)),m=new T.Mesh(geometry(q.p.slice(),(q.n||even(q.p,q.t)).slice(),q.t),new T.MeshStandardMaterial({color:colour,roughness:rough,side:T.DoubleSide,shadowSide:T.BackSide}));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;this.group.add(m);
      // The iris, so that one can see where somebody looks.
      const e=this.figure.eyes.find(e=>e.part===i);if(e){const c=new Float32Array(q.p.length),n=q.p.length/3;for(let k=0;k<n;k++){const x=q.p[3*k]-e.at[0],y=q.p[3*k+1]-e.at[1],z=q.p[3*k+2]-e.at[2],a=Math.hypot(x,y)/Math.hypot(x,y,z)*(z>0?1:9);c.set(a<.17?[.03,.03,.03]:a<.47?[.3,.36,.27]:[1,1,1],3*k);}m.geometry.setAttribute('color',new T.BufferAttribute(c,3));m.material.vertexColors=true;}
      return m;});
  }
  // Brings the shape to what the code and the strokes say. Only what changed is worked out again.
  set(forms,strokes){const a=JSON.stringify(forms),b=strokes.map(s=>JSON.stringify(s)).join();if(a+'|'+b===this.key)return null;const f=this.figure,old=this.key.split('|')[0];this.key=a+'|'+b;let r=null;if(a!==(old||'{}'))r=f.forms(forms);if(b!==f.strokes.map(s=>JSON.stringify(s)).join()||!r)r=f.sculpt(strokes);this.wear(r,true);return r;}
  same(forms){this.key=JSON.stringify(forms)+'|'+this.figure.strokes.map(s=>JSON.stringify(s)).join();}
  // Takes over what the figure says has moved. all: the net itself may be another one.
  wear(r,all=false){
    if(!r)return;if(r.net)return this.cut();
    for(const q of r.parts){if(q.under)continue;const m=this.parts[q.part],g=m.geometry,p=g.attributes.position,n=g.attributes.normal;
      if(q.net){const part=this.model.parts[q.part],b=part.bind,w=part.share,per=b.length/(part.p.length/3)|0,old=part.net.p;for(let i=0;i<part.p.length/3;i++)for(let c=0;c<3;c++){let d=0;for(let j=0;j<per;j++){const v=3*b[i*per+j]+c;d+=w[i*per+j]*(q.net[v]-old[v]);}p.array[3*i+c]=part.p[3*i+c]+d;}p.clearUpdateRanges();}
      else if(!q.index){if(q.p.length!==p.array.length){if(all)return this.cut();continue;}p.array.set(q.p);n.array.set(q.n);p.clearUpdateRanges();n.clearUpdateRanges();}
      else{let lo=Infinity,hi=-1;for(let k=0;k<q.index.length;k++){const o=3*q.index[k];if(o<lo)lo=o;if(o>hi)hi=o;for(let c=0;c<3;c++){p.array[o+c]=q.p[3*k+c];n.array[o+c]=q.n[3*k+c];}}for(const a of [p,n]){a.clearUpdateRanges();if(hi>=lo)a.addUpdateRange(lo,hi-lo+3);}}
      p.needsUpdate=n.needsUpdate=true;}
  }
  // A finer net has other triangles, so the skin is built anew.
  cut(){const f=this.figure,r=f.finished();f.bare.forEach((i,k)=>{const m=this.parts[i],p=r.p.get(i),n=r.n.get(i);m.geometry.dispose();m.geometry=geometry(p.slice(),n.slice(),r.tri?Uint32Array.from(r.tri[k]):this.model.parts[i].t);});for(const q of r.parts)if(q.part!==undefined&&!f.bare.includes(q.part))this.wear({parts:[q]});}
  // Feet on the ground, and as tall as the film says.
  stand(matrix,height){const f=this.figure,k=height/(this.model.standing===undefined?1.7:this.model.standing+f.lift());this.k=k;this.group.matrix.copy(matrix).multiply(new T.Matrix4().makeTranslation(0,(this.model.sole-f.ground())*k,0)).scale(new T.Vector3(k,k,k));this.group.matrixWorldNeedsUpdate=true;}
  get head(){const a=this.figure.at.Head||[0,1.6,0];return new T.Vector3(a[0],a[1]+.07,a[2]+.05).applyMatrix4(this.group.matrix);}
}
// A solid thing under the same brush: a ball, a box or a turned shape becomes clay. Its net is made fine enough first.
export class SolidSkin{
  constructor(mesh,base){
    const v=base.attributes.position.data.array,n=v.length/6,p=new Float32Array(3*n),q=new Float32Array(3*n);for(let i=0;i<n;i++)for(let c=0;c<3;c++){p[3*i+c]=v[6*i+c];q[3*i+c]=v[6*i+3+c];}
    const clay=this.clay=window.EidSculpt.solid({p,n:q,t:Uint32Array.from(base.index.array)});this.key='';this.group=new T.Group();this.group.matrixAutoUpdate=false;this.mesh=new T.Mesh(new T.BufferGeometry(),mesh.material);this.mesh.castShadow=this.mesh.receiveShadow=true;this.group.add(this.mesh);this.parts=[this.mesh];this.k=1;
    // The brush speaks to a person and to a solid thing in the same words.
    const all=r=>r?{...r,net:!!r.net}:null;this.figure={clay,get strokes(){return clay.strokes;},start:b=>clay.start(b),dab:(...a)=>all(clay.dab(...a)),finish:()=>clay.finish(),undo:()=>all(clay.undo())};this.cut();
  }
  set(_,strokes){const k=strokes.map(s=>JSON.stringify(s)).join();if(k===this.key)return null;this.key=k;if(k!==this.clay.strokes.map(s=>JSON.stringify(s)).join()){this.clay.replay(strokes.map(s=>({...s})));this.cut();}return true;}
  same(){this.key=this.clay.strokes.map(s=>JSON.stringify(s)).join();}
  wear(r){if(!r)return;if(r.net)return this.cut();const g=this.mesh.geometry,p=g.attributes.position,n=g.attributes.normal;for(let k=0;k<r.count;k++)for(let c=0;c<3;c++){p.array[3*r.index[k]+c]=r.p[3*k+c];n.array[3*r.index[k]+c]=r.n[3*k+c];}p.needsUpdate=n.needsUpdate=true;}
  cut(){const c=this.clay;this.mesh.geometry.dispose();this.mesh.geometry=geometry(c.places().slice(),c.normals().slice(),Uint32Array.from(c.R));}
  stand(matrix){this.group.matrix.copy(matrix);this.k=new T.Vector3().setFromMatrixScale(matrix).x||1;this.group.matrixWorldNeedsUpdate=true;}
}
// What the brush asks of a surface, for a person.
export class PersonSurface{
  constructor(view,owner,skin,person){Object.assign(this,{view,owner,skin,person,kind:'clay'});}
  hit(ray,e){const q=this.view.feel(e,this.skin.group);if(!q)return null;this.turned=q.n;return q.p;}
  get units(){return this.skin.k/1000;}
  // A ring that lies on the skin where the brush touches it.
  ring(at,radius){const n=this.turned||new T.Vector3(0,0,1),u=Math.abs(n.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0).cross(n).normalize(),v=n.clone().cross(u).normalize(),r=radius*this.units,out=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2;out.push(at.clone().addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*Math.sin(a)).addScaledVector(n,r*.06));}return out;}
  begin(b){const f=this.skin.figure;this.b=b;this.back=this.skin.group.matrixWorld.clone().invert();this.turn=new T.Matrix3().getNormalMatrix(this.back);this.last=null;this.from=null;f.start({brush:b.kind,radius:b.radius,strength:b.strength,hard:b.hard,mirror:b.mirror});}
  local(at,n){const p=at.clone().applyMatrix4(this.back),q=n.clone().applyMatrix3(this.turn).normalize();return [[p.x,p.y,p.z],[q.x,q.y,q.z]];}
  // grab takes hold once and follows the hand on a plane that faces the eye. All others leave a mark every quarter of their size.
  move(at,b,ray){
    const f=this.skin.figure;let r;
    if(b.kind==='grab'){
      if(!this.from){this.from={at:at.clone(),n:this.turned.clone()};const face=this.view.cam.getWorldDirection(new T.Vector3());this.flat=new T.Plane().setFromNormalAndCoplanarPoint(face,at);[this.p,this.n]=this.local(at,this.turned);r=f.dab(this.p,this.n,[0,0,0]);}
      else{const to=ray.intersectPlane(this.flat,new T.Vector3());if(!to)return false;const m=to.sub(this.from.at).applyMatrix3(new T.Matrix3().setFromMatrix4(this.back));r=f.dab(this.p,this.n,[m.x,m.y,m.z]);}
    }else{if(this.last&&at.distanceTo(this.last)<Math.max(1e-4,b.radius*this.units*.22))return false;this.last=at.clone();r=f.dab(...this.local(at,this.turned));}
    this.skin.wear(r);this.press(r);return true;
  }
  // The same change goes to the film renderer, which keeps it until it has the film itself.
  press(r){const f=this.skin.figure;if(!f.pack)return this.view.kneaded?.(this.owner,r);this.view.pressed?.(this.person,r.net?f.pack(f.finished()):f.pack(r));}
  end(){const s=this.skin.figure.finish();this.stroke=s;return !!s;}
  cancel(){if(this.skin.figure.clay.stroke){this.skin.figure.finish();const r=this.skin.figure.undo();this.skin.wear(r);if(r)this.press(r);}}
  words(){return this.stroke;}
  grip(){return this.b?.kind==='grab';}
}
