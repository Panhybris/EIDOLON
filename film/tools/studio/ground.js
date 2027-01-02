'use strict';
// Lands in a film: which statement belongs to which land, what stands on it, the fixed body
// that others fall on, and the numbers for film/shaders/land.glsl. The shapes come from land.js.
const Land=require('./land');
const STEPS=new Set(Land.STEPS);
const recent=[];
// Takes the calls of a program one by one, in the order in which they were made. ground() may
// ask in the middle of a program, so a land is only worked out when somebody needs to know.
class Lands{
  constructor(edits){this.edits=edits;this.list=[];this.at=0;this.known=new Map();}
  read(edit){
    if(this.known.has(edit))return this.known.get(edit);
    const {kind,values}=edit;let one;
    if(kind==='land'){
      Land.check('land',values);
      if(this.list.length>=8)throw Error('Use up to 8 lands in one film');
      const [x,y,z,width,depth,divisions]=values;
      one={spec:{x,y,z,width,depth,divisions,steps:[]},land:null};this.list.push(one);
    }else{
      one=this.list.at(-1);
      if(!one)throw Error('Use '+kind+' after a land');
      Land.check(kind,values);
      if(kind==='cover'&&one.spec.steps.some(s=>s.kind==='cover'))throw Error('Use cover once for each land. Paint other places with brush');
      one.spec.steps.push({kind,values});
    }
    this.known.set(edit,one);return one;
  }
  // The land with all its steps so far.
  shape(one){
    if(!one.land||one.land.spec.steps.length>one.spec.steps.length){
      const like=recent.filter(l=>l.spec.steps.every((s,i)=>one.spec.steps[i]&&s.kind===one.spec.steps[i].kind&&String(s.values)===String(one.spec.steps[i].values)))
        .sort((a,b)=>b.spec.steps.length-a.spec.steps.length)[0]??recent.at(-1);
      one.land=Land.make({...one.spec,steps:one.spec.steps.slice()},like);
    }else for(let i=one.land.spec.steps.length;i<one.spec.steps.length;i++)Land.add(one.land,one.spec.steps[i]);
    return one.land;
  }
  // The highest ground at a place, or NaN beside every land.
  height(x,z){
    let top=NaN;for(const one of this.list){const y=Land.height(this.shape(one),x,z);if(!(top>=y)&&y===y)top=y;}
    return top;
  }
  need(x,z){
    if(!this.list.length)throw Error('There is no land yet. Make one with land before this');
    const y=this.height(x,z);if(y===y)return y;
    const s=n=>String(Math.round(n*100)/100),{land:l}=this.list.at(-1);
    throw Error(`There is no land at ${s(x)}, ${s(z)}. It reaches from ${s(l.x0)}, ${s(l.z0)} to ${s(l.x0+l.width)}, ${s(l.z0+l.depth)}`);
  }
  // Answers ground(x,z) while the program still runs.
  ask(x,z){
    for(;this.at<this.edits.length;this.at++){
      const edit=this.edits[this.at];if(edit.kind!=='land'&&!STEPS.has(edit.kind))continue;
      try{this.read(edit);}catch(e){throw Error(String(edit.line).toLowerCase()+', '+edit.kind+': '+e.message);}
    }
    return this.need(x,z);
  }
  remember(){
    for(const one of this.list){this.shape(one);const i=recent.indexOf(one.land);if(i>=0)recent.splice(i,1);recent.push(one.land);}
    while(recent.length>6)recent.shift();
  }
}
// Meshes of the last lands. An editor reads a film again after every change, and most
// changes leave the land as it is.
const drawn=new Map();
function once(key,make){
  if(!drawn.has(key))drawn.set(key,make());
  const mesh=drawn.get(key);drawn.delete(key);drawn.set(key,mesh);
  while(drawn.size>4)drawn.delete(drawn.keys().next().value);
  return mesh;
}
// The drawn body: the ground itself, and walls down to a flat floor, so that the land is a
// solid block and no light comes from below.
function block(land,T){
  const {nx,nz,width,depth,heights}=land,{v,t}=Land.mesh(land),n=nx*nz;
  let low=Infinity;for(const h of heights)if(h<low)low=h;
  const floor=low-.04*Math.max(width,depth),rim=[];
  for(let i=0;i<nx;i++)rim.push(i);for(let k=1;k<nz;k++)rim.push(k*nx+nx-1);
  for(let i=nx-2;i>=0;i--)rim.push((nz-1)*nx+i);for(let k=nz-2;k>0;k--)rim.push(k*nx);
  const m=rim.length,pos=new Float32Array(3*(n+4*m+4)),nor=new Float32Array(pos.length),index=new Uint32Array(t.length+6*m+6);
  for(let o=0;o<n;o++){
    pos[3*o]=v[6*o]-land.x;pos[3*o+1]=v[6*o+1]-land.y;pos[3*o+2]=v[6*o+2]-land.z;
    nor[3*o]=v[6*o+3];nor[3*o+1]=v[6*o+4];nor[3*o+2]=v[6*o+5];
  }
  index.set(t);let at=n,o=t.length;
  for(let j=0;j<m;j++){
    const a=rim[j],b=rim[(j+1)%m],out=j<nx-1?[0,0,-1]:j<nx+nz-2?[1,0,0]:j<2*nx+nz-3?[0,0,1]:[-1,0,0];
    for(const [c,down] of [[a,0],[b,0],[a,1],[b,1]]){pos.set([pos[3*c],down?floor:pos[3*c+1],pos[3*c+2]],3*at);nor.set(out,3*at);at++;}
    index.set([at-4,at-3,at-2,at-3,at-1,at-2],o);o+=6;
  }
  for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]]){pos.set([x*width/2,floor,z*depth/2],3*at);nor.set([0,-1,0],3*at);at++;}
  index.set([at-4,at-3,at-2,at-3,at-1,at-2],o);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setIndex(new T.BufferAttribute(index,1));
  return g;
}
// After the last statement: draw every land as it is now, and put on it what stands on it.
function finish(scene,lands,T,pose){
  if(!lands.list.length)return;
  lands.remember();scene.lands=lands;
  for(const one of lands.list){
    const land=one.land,o=one.object;o.mesh=once(JSON.stringify(land.spec),()=>block(land,T));
    if(land.cover||one.blades||Object.keys(land.paint).length){
      const old=o.paint,stock=old.stock;
      if(stock||old.finish)throw Object.assign(Error('A land with a cover has its own surface. Use paint alone before it, without a surface'),{edit:o.owner.declaration});
      o.paint=Object.assign([...old],{finish:17});
      for(const k of ['declaration','finishFrom'])if(k in old)Object.defineProperty(o.paint,k,{value:old[k],configurable:true});
      if(land.cover)o.paint[4]=0;
    }
  }
  for(const one of lands.list)if(one.blades&&scene.cameras.length)grow(scene,one,T);
  for(const wall of scene.walls??[])foot(scene,lands,wall,pose,T);
  for(const owner of new Set(scene.objects.map(o=>o.owner)))if(owner.stand&&!owner.cell){
    const e=owner.matrix.elements,lift=(x,z)=>lands.need(x,z)-owner.stand.sink;
    owner.stand.lift=lift;
    try{
      if(!owner.keys.length)e[13]+=lift(e[12],e[14]);
      else for(const k of owner.keys)lift(k[1],k[3]);
    }catch(x){throw Object.assign(Error(x.message),{edit:owner.stand.from});}
  }
  // The sun of a day is a lamp 4 km away. Over a wide land its rays would fan out.
  const wide=Math.max(...lands.list.map(({land:l})=>Math.hypot(l.width,l.depth)));
  if(wide>150)for(const sun of scene.lights)if(sun.axes?.[5]===-1&&!sun.far){
    sun.far=25;for(let j=0;j<4;j++)sun[j]*=25;for(let j=4;j<7;j++)sun[j]*=625;
  }
}
// Masons build on a level footing. stand() lifts a wall until its lowest row lies on the
// highest ground below it. Where the ground falls away from a wall, stone goes down to it.
function foot(scene,lands,wall,pose,T){
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9,high=-Infinity,low=Infinity,d=0;
  const row=wall.cells.filter(c=>!c.row);
  for(const c of row){x0=Math.min(x0,c.at[0]-c.size[0]/2);x1=Math.max(x1,c.at[0]+c.size[0]/2);z0=Math.min(z0,c.at[2]-c.size[2]/2);z1=Math.max(z1,c.at[2]+c.size[2]/2);}
  const nx=Math.ceil((x1-x0)/.25)+1,nz=Math.ceil((z1-z0)/.25)+1;
  for(let k=0;k<=nz;k++)for(let i=0;i<=nx;i++){const y=lands.height(x0+(x1-x0)*i/nx,z0+(z1-z0)*k/nz);if(y===y){high=Math.max(high,y);low=Math.min(low,y);}}
  const own=scene.objects.filter(o=>!o.child&&o.owner.cell?.wall===wall);
  if(!(low<Infinity)){if(wall.stand)throw Object.assign(Error('There is no land below this wall'),{edit:wall.stand.from});return;}
  if(wall.stand){
    d=high-wall.stand.sink;wall.floor+=d;
    for(const c of wall.cells)c.at[1]+=d;for(const b of wall.bonds)b.at[1]+=d;for(const o of own)o.owner.matrix.elements[13]+=d;
  }
  const deep=wall.floor-low;if(deep<.01)return;
  const dims=[x1-x0+.06,deep+.12,z1-z0+.06],owner={matrix:pose((x0+x1)/2,wall.floor-dims[1]/2,(z0+z1)/2),keys:[],shape:{dims,bevel:0},body:[0,.7,.05]};
  Object.defineProperties(owner,{declaration:{value:own[0].owner.declaration},keySources:{value:[]}});
  scene.objects.push({owner,child:false,paint:Object.assign([.235,.225,.205,.92,0,0,0],{finish:15}),mesh:new T.BoxGeometry(...dims)});
}
// Real blades of grass where grass lies, for the ground near the lens: many and fine close
// by, fewer and wider farther off, so that they cover the ground evenly in the picture.
function grow(scene,one,T){
  const {land,blades:{count,height,reach,from}}=one,o=one.object;
  const g=once(JSON.stringify([land.spec,count,height,reach,scene.cameras,scene.curve,scene.width/scene.height]),()=>leaves(scene,land,count,height,reach,from,T));
  one.leaves={owner:o.owner,child:true,paint:Object.assign([...o.paint],{finish:17}),mesh:g};
  scene.objects.splice(scene.objects.indexOf(o)+1,0,one.leaves);
}
function leaves(scene,land,count,height,reach,from,T){
  const view=Land.look(land),green=Land.grassy(land,view),{sample}=require('./packet'),{random}=require('./strands');
  const roll=random(7919),eyes=[],times=scene.cameras.length>1?16:1,end=scene.cameras.at(-1)?.[0]??0;
  for(let j=0;j<times;j++){
    const c=sample(scene.cameras,end*j/Math.max(1,times-1),scene.curve),f=[c[3]-c[0],c[4]-c[1],c[5]-c[2]],l=Math.hypot(...f);
    const tall=Math.tan(c[6]*Math.PI/360),wide=tall*scene.width/scene.height,r=[-f[2],0,f[0]],q=Math.hypot(r[0],r[2]);
    eyes.push({at:c,f:f.map(x=>x/l),r:r.map(x=>x/q),tall:tall*1.12+.03,wide:wide*1.12+.03,flat:Math.atan2(f[0],f[2]),half:Math.min(Math.PI,Math.atan(wide*1.15)/Math.max(.35,q/l)+.1)});
  }
  const v=new Float32Array(count*15),n=new Float32Array(count*15),ix=new Uint32Array(count*9);let many=0;
  const near=Math.min(2.5,reach/3),log=Math.log(reach/near),inner=.5/(.5+log);
  for(let tries=0;many<count&&tries<count*6;tries++){
    const eye=eyes[Math.floor(roll()*eyes.length)],u=roll(),r=u<inner?near*Math.sqrt(u/inner):near*Math.exp((u-inner)/(1-inner)*log);
    const a=eye.flat+(2*roll()-1)*eye.half,x=eye.at[0]+r*Math.sin(a),z=eye.at[2]+r*Math.cos(a),g=green(x,z),grow_=roll(),tall=roll(),way=roll()*2*Math.PI,lean=roll(),twist=roll();
    if(grow_>g)continue;
    const y=Land.height(land,x,z);if(!(y===y))continue;
    const d=[x-eye.at[0],y-eye.at[1],z-eye.at[2]],deep=d[0]*eye.f[0]+d[1]*eye.f[1]+d[2]*eye.f[2];
    if(Math.hypot(...d)>2.2){
      // Out of the picture: nobody would see it.
      const s=d[0]*eye.r[0]+d[2]*eye.r[2],up=(d[1]+height/2-deep*eye.f[1])/Math.sqrt(Math.max(.05,1-eye.f[1]**2));
      if(deep<=0||Math.abs(s)>deep*eye.wide||Math.abs(up)>deep*eye.tall+height)continue;
    }
    // Grass grows in tufts, higher here and lower there.
    const tuft=.72+.5*Land.noise(x*1.1,z*1.1,31)+.3*Land.noise(x*4.3,z*4.3,32),fade=Math.min(1,(1-r/reach)/.35),H=height*(.45+.55*tall)*Math.max(.25,tuft)*fade*(.5+.5*g);
    if(H<.01)continue;
    const w=(.0016+.00042*r)*(.6+.8*twist),sx=Math.cos(way),sz=Math.sin(way),fx=-sz,fz=sx,b=H*(.12+1.05*lean*lean),o=15*many,X=x-land.x,Y=y-land.y-.01,Z=z-land.z;
    const put=(j,px,py,pz,bend,side)=>{v[o+3*j]=px;v[o+3*j+1]=py;v[o+3*j+2]=pz;const l=Math.hypot(1,bend,.5*side);n[o+3*j]=(fx+.5*side*sx)/l;n[o+3*j+1]=-bend/l;n[o+3*j+2]=(fz+.5*side*sz)/l;};
    put(0,X-w*sx,Y,Z-w*sz,0,-1);put(1,X+w*sx,Y,Z+w*sz,0,1);
    const mx=X+.3*b*fx,mz=Z+.3*b*fz,my=Y+.6*H;put(2,mx-.75*w*sx,my,mz-.75*w*sz,.5*b/H,-1);put(3,mx+.75*w*sx,my,mz+.75*w*sz,.5*b/H,1);
    put(4,X+b*fx,Y+H*(1-.25*lean*lean),Z+b*fz,1.4*b/H,0);
    const k=5*many;ix.set([k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4],9*many);many++;
  }
  if(!many)throw Object.assign(Error('No grass grows where the camera looks. Use cover("meadow") or brush("grass", ...), or come closer'),{edit:from});
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(v.slice(0,15*many),3));g.setAttribute('normal',new T.BufferAttribute(n.slice(0,15*many),3));g.setIndex(new T.BufferAttribute(ix.slice(0,9*many),1));
  return g;
}
// Height under a moving thing at every moment, not only at its keys.
const carry=(owner,row)=>{if(owner.stand?.lift&&owner.keys.length)row[1]+=owner.stand.lift(row[0],row[2]);return row;};

// The ground that others fall on. Rapier cuts each cell into the same two triangles that are
// drawn, and smooths the edges between them, so that a ball does not trip over them.
function solid(R,world,scene){
  for(const {land:l} of scene.lands?.list??[]){
    const h=new Float32Array(l.nx*l.nz);
    for(let k=0;k<l.nz;k++)for(let i=0;i<l.nx;i++)h[i*l.nz+k]=l.heights[k*l.nx+i];
    const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(l.x,l.y,l.z));
    world.createCollider(R.ColliderDesc.heightfield(l.nz-1,l.nx-1,h,{x:l.width,y:1,z:l.depth},R.HeightFieldFlags.FIX_INTERNAL_EDGES).setFriction(.7).setRestitution(.12),body);
  }
}
// The part of the packet that film/src/Land.cs reads.
function pack(scene){
  const lands=scene.lands?.list;if(!lands)return [];
  const reach=Math.max(300,...lands.map(({land:l})=>{let top=0;for(const h of l.heights)top=Math.max(top,Math.abs(h));return 2.2*(Math.hypot(l.width,l.depth)+top);}),
    ...scene.cameras.map(c=>1.5*Math.max(...lands.map(({land:l})=>Math.hypot(c[1]-l.x,c[2]-l.y,c[3]-l.z)+Math.hypot(l.width,l.depth)))));
  // The haze of a day is its depth straight up. Haze thins by e every 1.2 km (air.js).
  const haze=Math.max(1e-7,(scene.haze??0)/1200),covered=lands.filter(o=>o.object.paint.finish===17),out=[new Uint32Array([0x444E414C]),new Float32Array([reach,haze]),new Uint32Array([covered.length])];
  for(const {land:l,object} of covered){
    const view=Land.look(l),m=view.made,rel=Land.hollows(l),n=l.nx*l.nz;
    out.push(new Uint32Array([scene.objects.indexOf(object),l.nx,l.nz]),new Float32Array([-l.width/2,-l.depth/2,1/l.cell,view.snow,view.green,view.band,view.layers,view.stones,view.high-view.low,
      m.rock,m.grass,m.snow,m.sand,m.green,m.craters,m.ripples,view.kind==='beach'?.25-l.y:-1e6,...m.colours.flat()]));
    const grid=new Uint8Array(8*n),c=Land.COVERS.map(k=>l.paint[k]);
    for(let o=0;o<n;o++){
      for(let j=0;j<5;j++)if(c[j])grid[8*o+j]=c[j][o];
      grid[8*o+5]=Math.round(rel[o]*127);if(l.flow){grid[8*o+6]=l.flow[o];grid[8*o+7]=l.settled[o];}
    }
    out.push(grid);
  }
  const leafy=covered.filter(o=>o.leaves);out.push(new Uint32Array([leafy.length,...leafy.flatMap(o=>[scene.objects.indexOf(o.leaves),covered.indexOf(o)])]));
  return out;
}
module.exports={Lands,STEPS,finish,carry,solid,pack};
