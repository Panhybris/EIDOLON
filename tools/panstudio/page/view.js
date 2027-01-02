// The live picture. It shows the scene that the builder of the film made, lets
// things be picked and moved, and plays the movement that the film itself plays.
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {LandSkin} from './brush.js';
import {PersonSkin,SolidSkin} from './person.js';
// Against stripes of shadow a place is moved a little along the way its surface looks, before it asks
// whether the lamp sees it. Seen from inside, that way leads into the surface: there it is turned around.
{const find='vec4 shadowWorldPosition;',at='shadowmap_vertex';if(!T.ShaderChunk[at].includes(find))throw Error('three.js has changed: its shadows need another look');
  T.ShaderChunk[at]=T.ShaderChunk[at].replace(find,find+`
	#ifdef DOUBLE_SIDED
		if(dot(transformedNormal,mvPosition.xyz)>0.)shadowWorldNormal=-shadowWorldNormal;
	#endif`);}
// The film curve of the renderer (printSDR in film/shaders/post.comp), so that the quick
// view has the same brightness and colours. Once for the graphics card and once for plain numbers.
const CURVE=(a,b,w)=>`vec3 CustomToneMapping(vec3 color){
  vec3 c=max(color*toneMappingExposure,vec3(0.))*exp2(${w.toFixed(4)}*vec3(.39,.0,-.46));float y=max(.0000001,dot(c,vec3(.2126,.7152,.0722))),ev=log2(y/.18),mapped=ev*${a.toFixed(4)};
  {float reach=ev<0.?3.45:3.85,limit=ev<0.?.94:1.04,excess=max(0.,${a.toFixed(4)}-limit);mapped-=excess*(ev-ev*inversesqrt(1.+(ev/reach)*(ev/reach)));}
  float odds=exp2(min(80.,mapped))*(.18/.82),grey=odds/(1.+odds);grey-=.018*smoothstep(.62,1.,grey);float chroma=${b.toFixed(4)};
  chroma*=1.-.085*(1.-smoothstep(.0,.062,grey))-.28*smoothstep(.48,.99,grey);
  vec3 hue=(c/y-1.)*grey*chroma;float hi=max(hue.r,max(hue.g,hue.b)),lo=-min(hue.r,min(hue.g,hue.b)),bound=max(hi/max(1e-6,.984-grey),lo/max(1e-6,grey));if(bound>.74)hue*=(.74+.26*(1.-exp(-3.8461538*(bound-.74))))/bound;return clamp(grey+hue,0.,1.);}`;
export function curve(rgb,exposure,[a,b,w]=[1.24,.96,0]){const st=(x,y,v)=>{const t=Math.max(0,Math.min(1,(v-x)/(y-x)));return t*t*(3-2*t);};const c=rgb.map((v,i)=>Math.max(0,v*exposure)*2**(w*[.39,0,-.46][i])),y=Math.max(1e-7,.2126*c[0]+.7152*c[1]+.0722*c[2]),ev=Math.log2(y/.18);let m=ev*a;m-=Math.max(0,a-(ev<0?.94:1.04))*(ev-ev/Math.sqrt(1+(ev/(ev<0?3.45:3.85))**2));const odds=2**Math.min(80,m)*.18/.82;let g=odds/(1+odds);g-=.018*st(.62,1,g);let k=b;k*=1-.085*(1-st(0,.062,g))-.28*st(.48,.99,g);let h=c.map(v=>(v/y-1)*g*k);const bound=Math.max(Math.max(...h)/Math.max(1e-6,.984-g),-Math.min(...h)/Math.max(1e-6,g));if(bound>.74)h=h.map(v=>v*(.74+.26*(1-Math.exp(-3.8461538*(bound-.74))))/bound);return h.map(v=>Math.max(0,Math.min(1,g+v)));}
const PLAIN=T.ShaderChunk.tonemapping_pars_fragment,NONE=/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/;
// Sun and moon stand so far away that only their direction counts.
const FAR=new Set(['day','night']);
export class View{
  constructor(canvas,{fetchMesh,fetchAsset,onPick,onMove,onDone,say}){
    Object.assign(this,{canvas,fetchMesh,fetchAsset,onPick,onMove,onDone,say});
    const r=this.r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});r.setPixelRatio(Math.min(devicePixelRatio,2));this.develop(null);r.toneMapping=T.CustomToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.autoClear=false;
    this.scene=new T.Scene();this.help=new T.Scene();this.free=new T.PerspectiveCamera(40,1,.01,4000);this.free.position.set(3.2,2.1,4.6);this.film=new T.PerspectiveCamera(40,16/9,.01,4000);this.cam=this.free;
    this.orbit=new OrbitControls(this.free,canvas);this.orbit.target.set(0,.5,0);this.orbit.enableDamping=true;this.orbit.dampingFactor=.16;this.orbit.addEventListener('change',()=>this.need());
    this.mirror=new T.PMREMGenerator(r);this.lit=new T.Group();this.world=new T.Group();this.scene.add(this.lit,this.world);
    // The true picture of the film renderer, when there is one, takes the place of the quick one.
    this.plate=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{m:{value:null}},vertexShader:'varying vec2 u;void main(){u=vec2(uv.x,1.-uv.y);gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D m;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(m,u).rgb,1.);}'}));this.plateScene=new T.Scene();this.plateScene.add(this.plate);this.truth=null;
    const grid=this.grid=new T.GridHelper(20,20,0x6f685d,0x3a3631);grid.material.transparent=true;grid.material.opacity=.5;grid.material.depthWrite=false;this.help.add(grid);this.marks=new T.Group();this.help.add(this.marks);
    this.hook=new T.Object3D();this.help.add(this.hook);const g=this.gizmo=new TransformControls(this.free,canvas);g.setSize(.85);g.setColors?.(0xe0664f,0x9dbf6e,0x6fa3d8,0xff7a3c);g.attach(this.hook);this.help.add(g.getHelper());g.enabled=false;g.getHelper().visible=false;
    g.addEventListener('dragging-changed',e=>{this.orbit.enabled=!e.value;if(e.value){this.start={p:this.hook.position.clone(),q:this.hook.quaternion.clone(),s:this.hook.scale.clone()};this.moving=true;this.onMove('start');}else{this.moving=false;this.onDone();}});
    g.addEventListener('objectChange',()=>{this.carry();this.onMove('move');this.need();});g.addEventListener('change',()=>this.need());
    this.shapes=new Map();this.models=new Map();this.data=null;this.meshes=[];this.owners=[];this.chosen=null;this.same=[];
    this.mask=new T.WebGLRenderTarget(4,4,{samples:4});this.white=new T.MeshBasicMaterial({color:0xffffff});this.grey=new T.MeshBasicMaterial({color:0x550000});
    this.edge=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,uniforms:{m:{value:this.mask.texture},d:{value:new T.Vector2()}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'uniform sampler2D m;uniform vec2 d;varying vec2 u;void main(){float c=texture2D(m,u).r,a=0.,b=0.;for(int i=0;i<12;i++){float t=float(i)*.5236;vec2 o=vec2(cos(t),sin(t))*d;float s=texture2D(m,u+o*2.).r;a=max(a,s);b=max(b,step(.1,s)*(1.-step(.5,s)));}float k=step(.5,a)*(1.-step(.5,c));float w=b*(1.-step(.1,c))*(1.-k);gl_FragColor=vec4(1.,.478,.235,max(k,w*.42));}'}));this.edgeScene=new T.Scene();this.edgeScene.add(this.edge);this.flat=new T.Camera();
    let down=null;canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY,g.axis];});canvas.addEventListener('pointerup',e=>{if(!down||down[2]||e.button!==0||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return;this.pick(e);});
    new ResizeObserver(()=>this.size()).observe(canvas.parentElement);this.size();const loop=t=>{requestAnimationFrame(loop);this.tick?.(t);if(this.cam===this.free)this.orbit.update();if(this.wants){this.wants=false;this.draw();}};requestAnimationFrame(loop);
  }
  // The film curve for this film, with the finish that the renderer gives it. Other values mean other programs on the card, so it is set only when they change.
  develop(print){const k=print?[print.contrast,print.saturation,print.warmth]:[1.24,.96,0],key=k.join();if(key===this.curveKey)return;this.curveKey=key;this.grade=k;if(!NONE.test(PLAIN))throw Error('This version of three keeps its film curve elsewhere');T.ShaderChunk.tonemapping_pars_fragment=PLAIN.replace(NONE,()=>CURVE(...k));for(const m of this.coats?.values()||[])m.dispose();this.coats=new Map();}
  need(){this.wants=true;}
  size(){const b=this.canvas.parentElement,w=Math.max(2,b.clientWidth),h=Math.max(2,b.clientHeight);this.w=w;this.h=h;this.r.setSize(w,h,false);const k=this.r.getPixelRatio();this.mask.setSize(w*k,h*k);this.edge.material.uniforms.d.value.set(k/(w*k),k/(h*k));this.free.aspect=w/h;this.free.updateProjectionMatrix();this.fit();this.need();}
  // The camera of the film shows its own frame inside the window, in its own shape.
  fit(){const f=this.data?.film;if(!f?.width){this.box=null;return;}const a=f.width/f.height,w=Math.min(this.w-24,(this.h-24)*a),h=w/a;this.box={x:(this.w-w)/2,y:(this.h-h)/2,w,h};this.film.aspect=a;this.film.updateProjectionMatrix();this.onFrame?.(this.cam===this.film?this.box:null);}
  look(name){
    if(name==='film'){this.cam=this.film;this.orbit.enabled=false;this.gizmo.camera=this.film;}else{this.cam=this.free;this.orbit.enabled=true;this.gizmo.camera=this.free;
      if(name!=='free'){const c=this.chosen?this.centre():this.orbit.target.clone(),d=Math.max(1,this.free.position.distanceTo(this.orbit.target)),v={front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],top:[0,1,.0001]}[name];if(v){this.orbit.target.copy(c);this.free.position.copy(c).add(new T.Vector3(...v).multiplyScalar(d));}}}
    this.fit();this.need();
  }
  near(){const b=new T.Box3();if(this.hooked){b.expandByPoint(this.hook.position);const aim=this.sight?.children.find(m=>m.userData.aim);if(aim)b.expandByPoint(aim.position);b.expandByScalar(.25);}
    // For a person the face is what matters most.
    const who=this.chosen!==null&&this.skinOf(this.chosen);if(who){b.expandByPoint(who.head);b.expandByScalar(.105);}const list=this.hooked||who?[]:this.chosen!==null?this.meshes.filter(m=>m.userData.owner===this.chosen):this.meshes.filter(m=>{const s=m.geometry.boundingSphere;return s&&s.radius<6;});for(const m of list)b.expandByObject(m);if(b.isEmpty())return;const s=b.getBoundingSphere(new T.Sphere()),d=this.free.position.clone().sub(this.orbit.target).normalize();this.orbit.target.copy(s.center);this.free.position.copy(s.center).addScaledVector(d,Math.max(.15,s.radius/Math.sin(this.free.fov*Math.PI/360)*1.15));this.need();}
  async shape(id){
    if(!id)return null;if(this.shapes.has(id))return this.shapes.get(id);
    const p=(async()=>{const b=await this.fetchMesh(id),h=new DataView(b),n=h.getUint32(0,true),t=h.getUint32(4,true),g=new T.BufferGeometry(),v=new T.InterleavedBuffer(new Float32Array(b,8,n*6),6);g.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0));g.setAttribute('normal',new T.InterleavedBufferAttribute(v,3,3));g.setIndex(new T.BufferAttribute(new Uint32Array(b,8+n*24,t*3),1));g.computeBoundingSphere();g.computeBoundingBox();this.shapes.set(id,g);return g;})();
    this.shapes.set(id,p);return p;
  }
  // Both sides are drawn, so that an open bowl has an inside. Shadows come from the inner side alone.
  coat(o){const [r,g,b,rough,metal,clear,glow]=o.paint,key=JSON.stringify([o.paint,o.finish]);this.coats??=new Map();let m=this.coats.get(key);if(!m){m=new T.MeshPhysicalMaterial({roughness:Math.max(.04,rough),metalness:metal,clearcoat:Math.min(1,clear),clearcoatRoughness:.06,side:o.glass?T.FrontSide:T.DoubleSide,shadowSide:T.BackSide});m.color.setRGB(r,g,b);if(metal>.5&&this.glints)m.envMap=this.glints.texture;if(glow>0){m.emissive.setRGB(r,g,b);m.emissiveIntensity=glow;}if(o.glass){m.transmission=1;m.thickness=.2;m.ior=1.52;m.clearcoat=0;m.metalness=0;}this.coats.set(key,m);if(this.coats.size>600)this.coats.delete(this.coats.keys().next().value);}return m;}
  // The ground of a film. The one from before is taken over, so that one more stroke costs next to nothing.
  skin(owner,spec,paint){this.lands??=new Map();const key=JSON.stringify(spec)+paint.slice(0,3),old=this.lands.get(owner);if(old?.key===key)return old.geometry;const s=new LandSkin(spec,paint.slice(0,3),old);s.key=key;this.lands.set(owner,s);old?.geometry.dispose();return s.geometry;}
  // Takes a new scene over. Shapes and materials that are there already are used again.
  async show(data){
    const turn=this.turn=(this.turn||0)+1,shapes=await Promise.all(data.objects.map(o=>o.mesh?.startsWith('land:')?this.skin(o.owner,data.things[o.owner].land,o.paint):this.shape(o.mesh)));if(turn!==this.turn)return false;
    // The curve first: with another one all materials are made anew.
    this.develop(data.film.print);this.data=data;const old=this.meshes;this.meshes=[];
    data.objects.forEach((o,i)=>{const g=shapes[i];let m=old[i];if(!m||!m.isMesh){m=new T.Mesh();m.matrixAutoUpdate=false;m.castShadow=m.receiveShadow=true;this.world.add(m);}m.geometry=g||new T.BufferGeometry();m.material=data.things[o.owner].land?this.earth??=new T.MeshStandardMaterial({vertexColors:true,roughness:.95}):o.unseen?this.ghost??=new T.MeshBasicMaterial({color:0xd9c9b4,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}):this.coat(o);m.visible=!!g&&!data.things[o.owner].person;m.castShadow=!(o.paint[6]>0)&&!o.glass&&!o.unseen;m.userData={owner:o.owner,i,unseen:o.unseen};this.meshes.push(m);});
    for(const k of this.lands?.keys()||[])if(!data.things[k]?.land){this.lands.get(k).geometry.dispose();this.lands.delete(k);}
    for(const m of old.slice(data.objects.length))this.world.remove(m);
    this.r.toneMappingExposure=data.film.exposure??1;await this.sky(data);if(turn!==this.turn)return false;
    this.lights(data);if(this.solo)this.only(this.solo.i<data.lights.length?this.solo.i:null,this.solo.without);this.people(data);this.kneadAll(data);this.rows=null;this.place(data.places);this.fit();this.choose(this.chosen);this.need();return true;
  }
  // The sky shines from everywhere and is mirrored in all that is smooth. It is one colour, or the
  // sky of the film: above the horizon its own light, below it the floor colour.
  async sky(data){
    const film=data.film,s=film.sky||[.1,.1,.12],h=film.horizon,key=JSON.stringify([s,h]),near=data.lights.filter(l=>!FAR.has(l.kind)&&l.kind!=='spot'&&Math.hypot(...l.v.slice(0,3))<500),at=data.camera?data.camera.slice(3,6):[0,.5,0],lamps=key+JSON.stringify([at.map(n=>Math.round(n*10)),near.map(l=>[l.v,l.axes]),data.objects.filter(o=>o.paint[6]>0).slice(0,400).map(o=>o.mesh+o.paint)]);
    if(key!==this.skyKey){this.skyKey=key;this.dome?.dispose();this.dome=null;this.lampKey='';
      if(h){const b=await this.fetchMesh(h.id),d=new Float32Array(b,8,512*128*3),t=new Float32Array(512*256*4);if(key!==this.skyKey)return;
        // Rows of a picture of the whole sky run from below to above. The film counts from behind, this picture from the side.
        for(let y=0;y<256;y++)for(let x=0;x<512;x++){const up=(y+.5)/256*Math.PI-Math.PI/2,k=(y*512+x)*4,row=up>=0?Math.min(127,Math.floor((Math.PI/2-up)/(Math.PI/2)*128)):127,col=((Math.floor(x+.5+512*(h.rotation+.25))%512)+512)%512,f=Math.max(0,Math.min(1,(Math.sin(up)+.075)/.075)),m=f*f*(3-2*f);for(let c=0;c<3;c++){const l=d[(row*512+col)*3+c]*h.gain,floor=h.sea?l*.04:1;t[k+c]=s[c]*(floor*(1-m)+l*m);}t[k+3]=1;}
        this.dome=new T.DataTexture(t,512,256,T.RGBAFormat,T.FloatType);this.dome.mapping=T.EquirectangularReflectionMapping;this.dome.minFilter=this.dome.magFilter=T.LinearFilter;this.dome.wrapS=T.RepeatWrapping;this.dome.needsUpdate=true;}}
    // What is smooth also mirrors the things that glow, and is lit by them. Metal has no colour of its own but what
    // it mirrors, so its sky holds the lamps as well. All as seen from where the camera looks.
    if(lamps!==this.lampKey&&!this.moving){this.lampKey=lamps;const glow=data.objects.map((o,i)=>[o,i,this.shapes.get(o.mesh)]).filter(([o,,g])=>o.paint[6]>0&&g?.boundingSphere).map(([o,i,g])=>{const m=new T.Matrix4().fromArray(data.places,i*16),c=g.boundingSphere.center.clone().applyMatrix4(m);return {o,g,m,c,r:g.boundingSphere.radius*m.getMaxScaleOnAxis()};}).sort((a,b)=>b.r*b.r*b.o.paint[6]-a.r*a.r*a.o.paint[6]).slice(0,80);
      const away=[...near.map(l=>Math.hypot(l.v[0]-at[0],l.v[1]-at[1],l.v[2]-at[2])),...glow.map(q=>Math.max(q.r*.5,q.c.distanceTo(new T.Vector3(...at))))].filter(d=>d>1e-6),big=away.length?1/Math.min(...away):1,room=new T.Scene(),all=new T.Group();room.background=this.dome||new T.Color().setRGB(...s);all.scale.setScalar(big);room.add(all);
      const put=(g,c,p)=>{const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false}));m.material.color.setRGB(...c);p(m);all.add(m);return m;},turn=(name,from)=>{this[name]?.dispose();this[name]=this.mirror.fromScene(room,0,.01,1e5);};
      for(const q of glow){const e=q.o.paint;put(q.g,[e[0]*e[6],e[1]*e[6],e[2]*e[6]],m=>{m.matrixAutoUpdate=false;m.matrix.makeTranslation(-at[0],-at[1],-at[2]).multiply(q.m);});}
      turn('air');this.scene.environment=this.air.texture;
      for(const l of near){const [x,y,z,rad,...c]=l.v,p=new T.Vector3(x-at[0],y-at[1],z-at[2]);if(l.axes?.some(Boolean)){const a=new T.Vector3(...l.axes.slice(0,3)),b=new T.Vector3(...l.axes.slice(3,6)),n=a.clone().cross(b),size=n.length();if(!size)continue;put(new T.PlaneGeometry(1,1),c.map(v=>v/size),m=>{m.matrixAutoUpdate=false;m.matrix.makeBasis(a,b,n.normalize()).setPosition(p);}).own=true;}else{const r=Math.max(rad,.02/big);put(new T.SphereGeometry(r,16,10),c.map(v=>v/(Math.PI*r*r)),m=>m.position.copy(p)).own=true;}}
      turn('glints');for(const m of all.children){if(m.own)m.geometry.dispose();m.material.dispose();}for(const m of this.coats.values())if(m.metalness>.5){m.envMap=this.glints.texture;m.needsUpdate=true;}}
    // A plain background is not developed by the card, so its colour is worked out here.
    this.back=this.dome||new T.Color().setRGB(...curve(s,film.exposure??1,this.grade));this.scene.background=this.back;
  }
  // The shadow picture of a soft lamp would open 172 degrees wide, and one dot of it would cover 8 cm of
  // a thing 3 m away. It stops at 152: beyond, the lamp sends less than a quarter of its light.
  lights(data){
    for(const l of [...this.lit.children]){l.shadow?.map?.dispose();this.lit.remove(l);}this.marks.clear();let shadows=0;
    data.lights.forEach((l,i)=>{const [x,y,z,rad,r,g,b]=l.v,most=Math.max(r,g,b,1e-6);let q;
      if(l.kind==='spot'){q=new T.SpotLight(0xffffff,most,0,Math.min(1.5,Math.acos(l.axes[3])),Math.max(.02,1-Math.acos(l.axes[4])/Math.max(1e-3,Math.acos(l.axes[3]))),2);q.target.position.set(x+l.axes[0],y+l.axes[1],z+l.axes[2]);this.lit.add(q.target);}
      else if(l.axes&&l.axes.some(Boolean)&&!FAR.has(l.kind)){const a=new T.Vector3(...l.axes.slice(0,3)),c=new T.Vector3(...l.axes.slice(3,6)),n=a.clone().cross(c).normalize();q=new T.SpotLight(0xffffff,most,0,1.5,1,2);q.target.position.set(x,y,z).add(n);this.lit.add(q.target);}
      else if(FAR.has(l.kind)||Math.hypot(x,y,z)>500){q=new T.DirectionalLight(0xffffff,most/(x*x+y*y+z*z));const d=new T.Vector3(x,y,z).normalize().multiplyScalar(30);q.position.copy(d);const c=q.shadow.camera;c.left=c.bottom=-8;c.right=c.top=8;c.far=80;}
      else q=new T.PointLight(0xffffff,most,0,2);
      q.color.setRGB(r/most,g/most,b/most);if(!FAR.has(l.kind)&&Math.hypot(x,y,z)<=500)q.position.set(x,y,z);if(shadows<4&&!q.isPointLight||shadows<2){q.castShadow=true;const fine=q.isSpotLight?2048:1024;q.shadow.mapSize.set(fine,fine);if(q.angle>1.33)q.shadow.focus=1.33/q.angle;q.shadow.bias=-.0004;q.shadow.normalBias=.02;q.shadow.radius=6;shadows++;}this.lit.add(q);
      if(Math.hypot(x,y,z)<=500){const ink=new T.LineBasicMaterial({color:q.color,depthTest:false}),grab=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});let m;
        // A soft light is drawn as the surface that it is, with the way it looks. A lamp is a small mark that is as large from near as from far.
        if(l.kind==='spot'){const way=new T.Vector3(...l.axes.slice(0,3)),far=.55,wide=far*Math.tan(Math.min(1.4,Math.acos(l.axes[3]))),u=new T.Vector3(0,1,0).cross(way);if(u.lengthSq()<1e-6)u.set(1,0,0);u.normalize();const w=way.clone().cross(u),rim=Array.from({length:25},(_,i)=>{const t=i/24*Math.PI*2;return way.clone().multiplyScalar(far).addScaledVector(u,wide*Math.cos(t)).addScaledVector(w,wide*Math.sin(t));}),o=new T.Vector3();m=new T.LineSegments(new T.BufferGeometry().setFromPoints([...rim.slice(1).flatMap((v,i)=>[rim[i],v]),...[0,6,12,18].flatMap(i=>[o,rim[i]])]),ink);m.userData.even=.16;m.add(new T.Mesh(new T.SphereGeometry(.22),grab));}
        else if(l.axes?.some(Boolean)){const a=new T.Vector3(...l.axes.slice(0,3)).multiplyScalar(.5),b=new T.Vector3(...l.axes.slice(3,6)).multiplyScalar(.5),n=a.clone().cross(b).normalize().multiplyScalar(Math.max(a.length(),b.length())),c=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>a.clone().multiplyScalar(i).addScaledVector(b,j)),o=new T.Vector3();m=new T.LineSegments(new T.BufferGeometry().setFromPoints([...c.flatMap((v,i)=>[v,c[(i+1)%4]]),o,n]),ink);const g=new T.BufferGeometry().setFromPoints(c);g.setIndex([0,1,2,0,2,3]);m.add(new T.Mesh(g,grab));}
        else{m=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:q.color,wireframe:true,depthTest:false}));m.userData.even=.011;m.add(new T.Mesh(new T.SphereGeometry(2.2),grab));}
        m.position.set(x,y,z);m.userData.light=i;m.children[0].userData={light:i};this.marks.add(m);}q.userData={light:i,power:q.intensity};});
    (data.zones||[]).forEach((z,i)=>{const [x,y,zz,a,b,c]=z.box,g=z.round?new T.SphereGeometry(1,20,12):new T.BoxGeometry(2,2,2),col=z.round?0x8d83a8:z.color?new T.Color().setRGB(...z.color):0x9fb0bd,m=new T.LineSegments(z.round?new T.WireframeGeometry(new T.IcosahedronGeometry(1,1)):new T.EdgesGeometry(g),new T.LineBasicMaterial({color:col,transparent:true,opacity:.55,depthTest:false}));m.position.set(x,y,zz);m.scale.set(a,b,c);m.userData={zone:i};g.dispose();const grab=new T.Mesh(new T.SphereGeometry(1),new T.MeshBasicMaterial({visible:false}));grab.scale.setScalar(.3);grab.userData={zone:i};m.add(grab);this.marks.add(m);});
    if(data.cameras.length>1){const p=data.cameras.map(c=>new T.Vector3(c.v[1],c.v[2],c.v[3]));this.marks.add(new T.Line(new T.BufferGeometry().setFromPoints(p),new T.LineBasicMaterial({color:0xa39b8d,transparent:true,opacity:.6})));}
    data.cameras.forEach((c,i)=>{const m=new T.Mesh(new T.ConeGeometry(1,2,4),new T.MeshBasicMaterial({color:0xa39b8d,wireframe:true,depthTest:false}));m.position.set(c.v[1],c.v[2],c.v[3]);m.lookAt(c.v[4],c.v[5],c.v[6]);m.rotateX(-Math.PI/2);m.userData={camera:i,even:.012};const grab=new T.Mesh(new T.SphereGeometry(2.2),new T.MeshBasicMaterial({visible:false}));grab.userData={camera:i};m.add(grab);this.marks.add(m);});
  }
  // The point that a light or a camera looks at, as a second thing to take hold of.
  aim(from,to,on){if(this.sight){this.help.remove(this.sight);this.sight=null;}if(from&&to){const g=this.sight=new T.Group(),a=new T.Vector3(...from),b=new T.Vector3(...to),line=new T.Line(new T.BufferGeometry().setFromPoints([a,b]),new T.LineDashedMaterial({color:0xff7a3c,dashSize:a.distanceTo(b)/40,gapSize:a.distanceTo(b)/60,transparent:true,opacity:.55,depthTest:false}));line.computeLineDistances();const m=new T.Mesh(new T.SphereGeometry(1,14,8),new T.MeshBasicMaterial({color:on?0xff7a3c:0xd9c9b4,wireframe:!on,depthTest:false}));m.position.copy(b);m.userData={even:.008,aim:true};m.add(new T.Mesh(new T.SphereGeometry(2.6),new T.MeshBasicMaterial({visible:false})));m.children[0].userData={aim:true};g.add(line,m);this.help.add(g);}this.need();}
  // A picture to work after stands half see-through where the chosen thing stands, from the front or from the side.
  sheet(s){
    if(this.page){this.help.remove(this.page);this.page.geometry.dispose();this.page.material.map?.dispose();this.page.material.dispose();this.page=null;}if(!s){this.need();return;}
    const m=this.page=new T.Mesh(new T.PlaneGeometry(s.size*s.wide,s.size),new T.MeshBasicMaterial({transparent:true,opacity:s.opacity,depthTest:false,depthWrite:false,side:T.DoubleSide,toneMapped:false}));const t=new T.Texture(s.image);t.colorSpace=T.NoColorSpace;t.needsUpdate=true;m.material.map=t;m.renderOrder=-1;m.rotation.y={front:0,side:Math.PI/2,back:Math.PI}[s.from];const a=m.rotation.y;m.position.set(s.at[0]+s.x*Math.cos(a),s.at[1]+s.size/2+s.y,s.at[2]-s.x*Math.sin(a));this.help.add(m);this.need();}
  // One light alone, or all but one. Only for looking, the film stays as it is.
  only(i,without){this.solo=i===null?null:{i,without};for(const q of this.lit.children)if(q.userData.power!==undefined)q.intensity=!this.solo||(q.userData.light===i)!==!!without?q.userData.power:0;this.need();}
  async people(data){
    for(const [i,t] of data.things.entries()){if(!t.person?.file)continue;const key=t.person.file;let m=this.models.get(key);
      if(!m){m=(async()=>{this.say?.('Loading '+key+' …');const b=await this.fetchAsset(key);let p=null;
          // Our own people can be shaped by hand. Any other model is only shown.
          try{p={model:window.EidForm.read(b)};if(!p.model.parts.some(q=>/skin/i.test(q.name)&&!q.net))throw Error('no skin');}catch{const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js'),g=await new GLTFLoader().parseAsync(b,'');g.scene.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;}});p={scene:g.scene,tall:g.parser.json.extras?.standing||1.7,sole:g.parser.json.extras?.sole||0};}
          this.say?.('');return p;})().catch(e=>{this.say?.('This person cannot be shown here: '+e.message);return null;});this.models.set(key,m);}
      const p=await m;if(!p||this.data!==data)continue;this.bodies??=new Map();const first=this.meshes.findIndex(q=>q.userData.owner===i);this.meshes[first].visible=false;let o=this.bodies.get(i);
      if(!o||o.userData.key!==key){if(o)this.world.remove(o);if(p.model){const skin=new PersonSkin(p.model);o=skin.group;o.userData={skin};}else{o=p.scene;o.matrixAutoUpdate=false;o.userData={k:t.person.height/p.tall,sole:p.sole};}this.bodies.set(i,o);this.world.add(o);}
      Object.assign(o.userData,{owner:i,first,key,height:t.person.height});const skin=o.userData.skin;
      if(skin){const forms=Object.fromEntries(t.changes.filter(c=>c.kind==='form').map(c=>[window.EidForm.known(c.values[0]),c.values[1]])),file=t.changes.find(c=>c.kind==='sculpt')?.values[0];let strokes=[];if(file)try{strokes=await this.strokes(file);}catch(e){this.say?.(e.message);}if(this.data!==data)continue;skin.set(forms,strokes);}
      this.place(this.now);this.onPerson?.(i);this.need();}
    for(const [i,o] of this.bodies||[])if(!data.things[i]?.person?.file){this.world.remove(o);this.bodies.delete(i);}
  }
  skinOf(owner){return this.bodies?.get(owner)?.userData.skin||this.clays?.get(owner)||null;}
  // A solid thing that has strokes, or that the brush is about to touch, shows as clay in place of its plain shape.
  async knead(owner,strokes){
    this.clays??=new Map();const t=this.data.things[owner],m=this.meshes.find(q=>q.userData.owner===owner);if(!t?.clay||!m)return null;let c=this.clays.get(owner);
    if(!c||c.base!==t.clay){const g=await this.shape(t.clay);if(!g)return null;if(c)this.world.remove(c.group);c=new SolidSkin(m,g);c.base=t.clay;c.group.userData={owner,skin:c};this.clays.set(owner,c);this.world.add(c.group);}
    c.mesh.material=m.material;c.set(null,strokes);c.stand(m.matrix);m.visible=false;c.group.userData.owner=owner;this.need();return c;
  }
  async kneadAll(data){for(const [i,c] of this.clays||[])if(!data.things[i]?.changes.some(q=>q.kind==='sculpt')||data.things[i].person){this.world.remove(c.group);this.clays.delete(i);}
    for(const [i,t] of data.things.entries())if(t.clay&&t.changes.some(c=>c.kind==='sculpt'))try{const s=await this.strokes(t.changes.find(c=>c.kind==='sculpt').values[0]);if(this.data===data)await this.knead(i,s);}catch(e){this.say?.(e.message);}}
  // Where the mouse touches a body, and which way the skin faces there. One single point is drawn with its place in
  // place of a colour, which the card does faster than asking half a million triangles.
  feel(e,group){
    const b=this.canvas.getBoundingClientRect(),k=this.cam===this.film&&this.box?this.box:{x:0,y:0,w:this.w,h:this.h},x=e.clientX-b.left-k.x,y=e.clientY-b.top-k.y;if(x<0||y<0||x>=k.w||y>=k.h)return null;
    if(!this.touch){this.touch=new T.WebGLRenderTarget(1,1,{type:T.FloatType,count:2,minFilter:T.NearestFilter,magFilter:T.NearestFilter});this.probe=new T.Scene();this.probe.overrideMaterial=new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:'out vec3 p;out vec3 n;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'in vec3 p;in vec3 n;layout(location=0) out vec4 a;layout(location=1) out vec4 b;void main(){a=vec4(p,1.);b=vec4(normalize(n),1.);}'});}
    const r=this.r,c=this.cam;this.probe.children=Array.isArray(group)?group:[group];c.setViewOffset(k.w,k.h,Math.floor(x),Math.floor(y),1,1);const t=r.toneMapping,s=r.shadowMap.autoUpdate;r.toneMapping=T.NoToneMapping;r.shadowMap.autoUpdate=false;r.setRenderTarget(this.touch);r.setClearColor(0,0);r.clear();r.render(this.probe,c);const p=new Float32Array(4),n=new Float32Array(4);r.readRenderTargetPixels(this.touch,0,0,1,1,p,undefined,0);r.readRenderTargetPixels(this.touch,0,0,1,1,n,undefined,1);r.setRenderTarget(null);r.toneMapping=t;r.shadowMap.autoUpdate=s;c.clearViewOffset();this.probe.children=[];
    return p[3]>.5?{p:new T.Vector3(p[0],p[1],p[2]),n:new T.Vector3(n[0],n[1],n[2]).normalize()}:null;}
  async act(pieces){const turn=this.turn,shapes=await Promise.all(pieces.map(o=>this.shape(o.mesh)));if(turn!==this.turn)return false;const old=this.meshes;this.meshes=pieces.map((o,i)=>{let m=old[i];if(!m){m=new T.Mesh();m.matrixAutoUpdate=false;this.world.add(m);}m.geometry=shapes[i]||new T.BufferGeometry();m.material=this.coat(o);m.visible=!!shapes[i];m.castShadow=!(o.paint[6]>0)&&!o.glass;m.receiveShadow=true;m.userData={owner:o.owner,i};return m;});for(const m of old.slice(pieces.length))this.world.remove(m);this.need();return true;}
  // While its bones are placed, a creature stands where it was made, whatever its keys say.
  rested(){const r=this.atRest;if(r)for(const m of this.meshes)if(m.userData.owner===r.owner){m.matrix.makeTranslation(...r.foot);m.matrixWorldNeedsUpdate=true;}}
  place(m){if(!m)return;this.now=m;queueMicrotask(()=>{for(const [i,c] of this.clays||[]){const q=this.meshes.find(q=>q.userData.owner===i);if(q)c.stand(q.matrix);}});this.meshes.forEach((q,i)=>{if(i*16+15<m.length){q.matrix.fromArray(m,i*16);q.matrixWorldNeedsUpdate=true;}});this.rested();for(const [i,o] of this.bodies||[]){const f=this.meshes[o.userData.first];if(f&&o.userData.skin)o.userData.skin.stand(f.matrix,o.userData.height);else if(f){o.matrix.copy(f.matrix).multiply(new T.Matrix4().makeTranslation(0,o.userData.sole*o.userData.k,0)).scale(new T.Vector3().setScalar(o.userData.k));o.matrixWorldNeedsUpdate=true;}}if(!this.moving)this.settle();this.need();}
  // One row of the finished movement: the camera first, then three numbers for each column.
  row(rows,width,frame){const a=frame*width+9,n=this.meshes.length,m=this.buffer?.length===n*16?this.buffer:this.buffer=new Float32Array(n*16);for(let i=0;i<n;i++)for(let c=0;c<4;c++){const s=a+i*12+c*3,d=i*16+c*4;m[d]=rows[s];m[d+1]=rows[s+1];m[d+2]=rows[s+2];m[d+3]=c===3?1:0;}this.lens(rows.subarray(frame*width,frame*width+9));this.place(m);}
  // What the renderer needs to stand where the view stands. Nothing when the film's own camera has it already.
  eye(frame){if(this.cam===this.film){const v=this.seen,t=this.taken?.(frame);return v&&!(t&&t.every((n,i)=>Math.abs(n-v[i])<1e-5*Math.max(1,Math.abs(n))))?[...v]:null;}const p=this.free.position,t=this.orbit.target;return [p.x,p.y,p.z,t.x,t.y,t.z,this.free.fov,p.distanceTo(t),0];}
  stand(){return [this.free.position.clone(),this.free.quaternion.clone()];}
  lens(v){this.seen=Array.from(v.slice(0,9));const c=this.film;c.position.set(v[0],v[1],v[2]);c.up.set(0,1,0);c.lookAt(v[3],v[4],v[5]);if(c.fov!==v[6]){c.fov=v[6];c.updateProjectionMatrix();}c.updateMatrixWorld();this.need();}
  base(owner){const m=this.meshes.find(q=>q.userData.owner===owner);return m?.matrix;}
  boxOf(owner){const b=new T.Box3();for(const m of this.meshes)if(m.userData.owner===owner)b.expandByObject(m);return b;}
  centre(){const b=new T.Box3();for(const m of this.meshes)if(m.userData.owner===this.chosen)b.expandByObject(m);return b.isEmpty()?this.hook.position.clone():b.getCenter(new T.Vector3());}
  choose(owner,same=[],hook=null,can=true){this.chosen=owner;this.same=same;const on=!!((owner!==null&&owner!==undefined||hook)&&can);this.hooked=hook;this.gizmo.enabled=on;this.gizmo.getHelper().visible=on;this.settle();this.need();}
  settle(){if(this.hooked){this.hook.position.copy(this.hooked);this.hook.quaternion.identity();this.hook.scale.set(1,1,1);}else if(this.chosen!==null){const m=this.base(this.chosen);if(m){const s=new T.Vector3();m.decompose(this.hook.position,this.hook.quaternion,s);this.hook.scale.set(1,1,1);}}this.hook.updateMatrixWorld();}
  mode(m){this.gizmo.setMode({move:'translate',turn:'rotate',size:'scale'}[m]);this.gizmo.setSpace(m==='move'?'world':'local');this.need();}
  // While the handle moves, the thing goes along at once.
  carry(){if(this.hooked||this.chosen===null||!this.start)return;this.hook.updateMatrix();const a=new T.Matrix4().compose(this.start.p,this.start.q,this.start.s),by=this.hook.matrix.clone().multiply(a.invert());this.carried??=null;const list=this.meshes.filter(m=>m.userData.owner===this.chosen);if(!this.rest){this.rest=list.map(m=>m.matrix.clone());const b=this.bodies?.get(this.chosen);this.restBody=b&&b.matrix.clone();}list.forEach((m,i)=>{m.matrix.copy(by).multiply(this.rest[i]);m.matrixWorldNeedsUpdate=true;});const b=this.bodies?.get(this.chosen);if(b){b.matrix.copy(by).multiply(this.restBody);b.matrixWorldNeedsUpdate=true;}}
  let_go(){this.rest=this.restBody=null;}
  change(){const h=this.hook,s=this.start;return {move:h.position.clone().sub(s.p).toArray(),at:h.position.toArray(),turn:new T.Euler().setFromQuaternion(h.quaternion,'YXZ').toArray().slice(0,3).map(a=>a*180/Math.PI),extra:new T.Euler().setFromQuaternion(s.q.clone().invert().multiply(h.quaternion),'YXZ').toArray().slice(0,3).map(a=>a*180/Math.PI),size:h.scale.toArray()};}
  pick(e){if(this.bones?.on){const q=this.bones.under(e);if(q)return this.onPick(q);}const b=this.canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,v=this.cam===this.film&&this.box?this.box:{x:0,y:0,w:this.w,h:this.h},p=new T.Vector2((x-v.x)/v.w*2-1,1-(y-v.y)/v.h*2);if(Math.abs(p.x)>1||Math.abs(p.y)>1)return;const ray=new T.Raycaster();ray.setFromCamera(p,this.cam);
    if(this.cam===this.free&&this.marks.visible){const m=ray.intersectObjects([...(this.sight?.children||[]),...this.marks.children].flatMap(q=>q.children),false).find(h=>!h.object.isLine);if(m){const u=m.object.userData;return this.onPick(u.aim?{aim:true}:u.zone!==undefined?{zone:u.zone}:u.light!==undefined?{light:u.light}:{camera:u.camera});}}
    const hit=ray.intersectObjects(this.world.children,true).find(h=>h.object.visible);if(!hit)return this.onPick(null);let o=hit.object;while(o&&o.userData.owner===undefined)o=o.parent;this.onPick(o?{owner:o.userData.owner}:null,e.altKey);}
  // The picture of the renderer as a texture. Another size needs another texture.
  hang(){const t=this.truth,u=this.plate.material.uniforms.m;if(t.fresh){t.fresh=false;let m=u.value;if(!m||m.image.width!==t.w||m.image.height!==t.h){m?.dispose();m=u.value=new T.DataTexture(t.data,t.w,t.h,T.RGBAFormat,T.UnsignedByteType);m.minFilter=m.magFilter=T.LinearFilter;}else m.image.data=t.data;m.needsUpdate=true;}}
  draw(){const t=this.truth;if(!t?.from||this.cam!==this.free)return this.paint();
    // Grid and handles are drawn from where the true picture was taken, so that all fits together.
    const c=this.free,p=c.position.clone(),q=c.quaternion.clone();c.position.copy(t.from[0]);c.quaternion.copy(t.from[1]);c.updateMatrixWorld();this.paint();c.position.copy(p);c.quaternion.copy(q);c.updateMatrixWorld();}
  paint(){for(const m of this.meshes)if(m.userData.unseen)m.visible=this.cam===this.free;for(const m of [...this.marks.children,...(this.sight?.children||[])])if(m.userData.even)m.scale.setScalar(this.cam.position.distanceTo(m.position)*m.userData.even);const r=this.r,film=this.cam===this.film,k=film&&this.box?this.box:{x:0,y:0,w:this.w,h:this.h};r.setScissorTest(false);r.setClearColor(0x0d0c0b,1);r.setViewport(0,0,this.w,this.h);r.clear();const y=this.h-k.y-k.h;r.setViewport(k.x,y,k.w,k.h);r.setScissor(k.x,y,k.w,k.h);r.setScissorTest(true);if(this.truth){this.hang();r.render(this.plateScene,this.flat);}else r.render(this.scene,this.cam);r.clearDepth();
    if(!film){const d=this.r.toneMapping;r.toneMapping=T.NoToneMapping;this.grid.visible=this.showGrid!==false;
      // The grid lies behind everything solid: depth is drawn first, without colour.
      const keep=this.scene.background;this.scene.background=null;this.scene.overrideMaterial=this.deep??=new T.MeshBasicMaterial({colorWrite:false});r.render(this.scene,this.cam);this.scene.overrideMaterial=null;this.scene.background=keep;r.render(this.help,this.cam);r.toneMapping=d;}
    else if(this.gizmo.enabled){const d=r.toneMapping;r.toneMapping=T.NoToneMapping;const g=this.grid.visible,m=this.marks.visible;this.grid.visible=this.marks.visible=false;r.render(this.help,this.cam);this.grid.visible=g;this.marks.visible=m;r.toneMapping=d;}
    if(this.chosen!==null&&!this.bare){const own=this.meshes.map(m=>[m,m.material,m.visible]),bodies=[...(this.bodies||[])];for(const [m] of own){const mine=m.userData.owner===this.chosen;m.visible=m.visible&&(mine||this.same.includes(m.userData.owner));m.material=mine?this.white:this.grey;}for(const [i,o] of bodies)o.visible=i===this.chosen;const keep=this.scene.background;this.scene.background=null;const t=r.toneMapping;r.toneMapping=T.NoToneMapping;if(bodies.length)this.scene.overrideMaterial=this.chosen!==null&&this.bodies.has(this.chosen)?this.white:null;
      const q=r.getPixelRatio();this.mask.viewport.set(k.x*q,y*q,k.w*q,k.h*q);this.mask.scissorTest=false;r.setRenderTarget(this.mask);r.setClearColor(0,0);r.clear();r.shadowMap.autoUpdate=false;r.render(this.scene,this.cam);r.shadowMap.autoUpdate=true;r.setRenderTarget(null);this.scene.overrideMaterial=null;for(const [m,mat,v] of own){m.material=mat;m.visible=v;}for(const [,o] of bodies)o.visible=true;this.scene.background=keep;r.setViewport(0,0,this.w,this.h);r.setScissor(k.x,y,k.w,k.h);r.render(this.edgeScene,this.flat);r.toneMapping=t;}
    r.setScissorTest(false);this.frames=(this.frames||0)+1;}
}
