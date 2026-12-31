'use strict';
// Breaking by stress. A solid is cut into convex cells that share faces. Each
// face is an elastic bond. The loads are spread through the bonds, and a bond
// fails when its stress passes the strength of the material. What comes loose
// becomes new bodies with their own mass, so mass and momentum are kept.
//
// Bonded blocks after Kawai's rigid body spring model, 1978. Failure rule:
// tension limit with Coulomb shear, as used for concrete and stone.
// Stiffness k = E A / L along the bond and E A / (2 (1 + nu) L) across it.
// Known limits: solids many cells deep bend 3 to 4% too much, however fine the
// cells. Loads count as steady, so stress waves are left out.
// Strengths are typical handbook values. Real batches differ widely.
const STUFF={
  //         kg/m3      E, Pa          tension      shear        friction inside
  concrete:{density:2400,young:30e9, poisson:.20,tension:3e6,  cohesion:6e6,  slope:.75},
  brick:   {density:1900,young:15e9, poisson:.18,tension:2e6,  cohesion:4e6,  slope:.70},
  mortar:  {density:1900,young:5e9,  poisson:.20,tension:.3e6, cohesion:.5e6, slope:.70},
  glass:   {density:2500,young:70e9, poisson:.22,tension:45e6, cohesion:90e6, slope:.30},
  oak:     {density:700, young:11e9, poisson:.35,tension:90e6, cohesion:11e6, slope:.40},
  steel:   {density:7850,young:200e9,poisson:.30,tension:400e6,cohesion:230e6,slope:0},
};
// cells: {at, volume, inertia}. bonds: {a, b, at, normal, area, wide:[u, w, Iu, Iw], length}.
class Structure{
  constructor(cells,bonds,stuff){
    this.cells=cells;this.bonds=bonds.map(b=>({...b,stuff:b.stuff??stuff,whole:true}));this.stuff=stuff;
    this.held=new Set();this.x=new Float64Array(6*cells.length);
  }
  hold(...i){for(const k of i)this.held.add(k);return this;}
  // Six forces of one bond, per unit of the movement it sees.
  prepare(){
    for(const b of this.bonds){
      const {young:E,poisson:nu}=b.stuff,[u,w,Iu,Iw]=b.wide,G=E/(2*(1+nu));
      const s=[E*b.area/b.length,G*b.area/b.length*5/6,G*b.area/b.length*5/6,G*(Iu+Iw)/b.length,E*Iu/b.length,E*Iw/b.length];
      const axes=[b.normal,u,w];
      // Rows map the 12 movements of the two cells to six relative ones.
      b.rows=[];
      const cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]];
      const ra=b.at.map((v,k)=>v-this.cells[b.a].at[k]),rb=b.at.map((v,k)=>v-this.cells[b.b].at[k]);
      for(const e of axes)b.rows.push([...e.map(v=>-v),...cross(ra,e).map(v=>-v),...e,...cross(rb,e)]);
      for(const e of axes)b.rows.push([0,0,0,...e.map(v=>-v),0,0,0,...e]);
      b.stiff=s;
    }
  }
  bondForce(b,x){
    const out=new Float64Array(6);
    for(let r=0;r<6;r++){let s=0;const row=b.rows[r];for(let k=0;k<6;k++)s+=row[k]*x[6*b.a+k]+row[6+k]*x[6*b.b+k];out[r]=s*b.stiff[r];}
    return out;
  }
  // K x = f by conjugate gradients with a diagonal guide (Hestenes and Stiefel, 1952).
  solve(load,{small=1e-9,rounds=20000}={}){
    if(!this.bonds[0]?.rows)this.prepare();
    const n=this.x.length,free=i=>!this.held.has(i/6|0),x=this.x,D=new Float64Array(n).fill(1e-30),live=this.bonds.filter(b=>b.whole);
    const times=v=>{const o=new Float64Array(n);for(const b of live){const f=this.bondForce(b,v);for(let r=0;r<6;r++){const row=b.rows[r];for(let k=0;k<6;k++){o[6*b.a+k]+=row[k]*f[r];o[6*b.b+k]+=row[6+k]*f[r];}}}for(const h of this.held)o.fill(0,6*h,6*h+6);return o;};
    for(const b of live)for(let r=0;r<6;r++)for(let k=0;k<6;k++){D[6*b.a+k]+=b.stiff[r]*b.rows[r][k]**2;D[6*b.b+k]+=b.stiff[r]*b.rows[r][6+k]**2;}
    // Loose parts cannot carry load. Leave them out.
    const tied=this.tied(),f=Float64Array.from(load,(v,i)=>free(i)&&tied[i/6|0]?v:0);
    for(let i=0;i<n;i++)if(!free(i)||!tied[i/6|0])x[i]=0;
    const Ax=times(x),r=f.map((v,i)=>tied[i/6|0]?v-Ax[i]:0),z=r.map((v,i)=>v/D[i]),p=z.slice();
    let rz=0,ff=0;for(let i=0;i<n;i++){rz+=r[i]*z[i];ff+=f[i]*f[i];}
    let k=0,rr=Infinity;if(ff===0){x.fill(0);return {rounds:0,residual:0};}
    for(;k<rounds;k++){
      const q=times(p);let pq=0;for(let i=0;i<n;i++)pq+=p[i]*q[i];if(!(pq>0))break;
      const a=rz/pq;rr=0;let next=0;for(let i=0;i<n;i++){x[i]+=a*p[i];r[i]-=a*q[i];z[i]=r[i]/D[i];rr+=r[i]*r[i];next+=r[i]*z[i];}
      if(rr<=small*small*ff)break;
      const g=next/rz;rz=next;for(let i=0;i<n;i++)p[i]=z[i]+g*p[i];
    }
    const residual=Math.sqrt(rr/ff);if(!(residual<=small*1.01))throw Error('The load calculation did not settle: '+residual);
    return {rounds:k,residual};
  }
  // Largest tension and shear on the face of a bond, as a share of strength.
  strain(b){
    const [N,S,Q,,Mu,Mw]=this.bondForce(b,this.x),{tension,cohesion,slope}=b.stuff,[,,Iu,Iw,hu,hw]=b.wide;
    const pull=N/b.area+Math.abs(Mu)*hw/Iu+Math.abs(Mw)*hu/Iw,shear=1.5*Math.hypot(S,Q)/b.area;
    return {pull,shear,use:Math.max(pull/tension,shear/Math.max(1,cohesion-slope*N/b.area))};
  }
  parts(){
    const id=new Int32Array(this.cells.length).fill(-1),near=this.cells.map(()=>[]);let n=0;
    for(const b of this.bonds)if(b.whole){near[b.a].push(b.b);near[b.b].push(b.a);}
    for(let i=0;i<id.length;i++)if(id[i]<0){const s=[i];id[i]=n;while(s.length)for(const j of near[s.pop()])if(id[j]<0){id[j]=n;s.push(j);}n++;}
    return {id,count:n};
  }
  tied(){const {id}=this.parts(),ok=new Set([...this.held].map(i=>id[i]));return Array.from(id,v=>ok.has(v));}
  // Break the most loaded bonds, share the load again, until all hold.
  // struck: cells that carry the blow. Once one is loose the load is gone.
  fail(load,struck=[],most=4000){
    let broken=0;
    for(let k=0;k<most;k++){
      this.solve(load);const tied=this.tied();let worst=1;
      for(const b of this.bonds)if(b.whole&&tied[b.a]){b.use=this.strain(b).use;worst=Math.max(worst,b.use);}
      if(worst<=1)break;
      for(const b of this.bonds)if(b.whole&&b.use>=.98*worst&&tied[b.a]){b.whole=false;broken++;}
      if(struck.length){const t=this.tied();if(struck.some(i=>!t[i]))break;}
    }
    return broken;
  }
  weight(g=[0,-9.81,0]){const f=new Float64Array(this.x.length);this.cells.forEach((c,i)=>g.forEach((v,k)=>f[6*i+k]=v*c.volume*this.stuff.density));return f;}
}
// A box cut into nx by ny by nz bricks.
function grid(size,count,stuff,origin=[0,0,0]){
  const d=size.map((s,i)=>s/count[i]),cells=[],bonds=[],[nx,ny,nz]=count,id=(i,j,k)=>i+nx*(j+ny*k);
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const at=[i,j,k].map((v,q)=>origin[q]-size[q]/2+(v+.5)*d[q]);cells.push({at,volume:d[0]*d[1]*d[2],size:d});
    [[i,1,2,0],[j,2,0,1],[k,0,1,2]].forEach(([v,a,b,n])=>{
      if(v+1>=count[n])return;
      const e=q=>[0,1,2].map(c=>+(c===q)),to=[i,j,k];to[n]++;
      bonds.push({a:id(i,j,k),b:id(...to),at:at.map((c,q)=>c+(q===n?d[n]/2:0)),normal:e(n),area:d[a]*d[b],length:d[n],
        wide:[e(a),e(b),d[a]*d[b]**3/12,d[b]*d[a]**3/12,d[a]/2,d[b]/2]});
    });
  }
  return Object.assign(new Structure(cells,bonds,stuff),{count,id});
}
// Bricks in running bond: every second row is shifted by half a brick.
function masonry([x,y,z],[w,h,d],long,high,stuff,bond){
  const rows=Math.max(1,Math.round(h/high)),n=Math.max(1,Math.round(w/long)),H=h/rows,L=w/n,cells=[],bonds=[];
  for(let j=0;j<rows;j++){
    const cuts=[0];if(j%2)for(let i=0;i<n;i++)cuts.push((i+.5)*L);else for(let i=1;i<n;i++)cuts.push(i*L);cuts.push(w);
    for(let i=0;i+1<cuts.length;i++)cells.push({at:[x-w/2+(cuts[i]+cuts[i+1])/2,y+(j+.5)*H,z],size:[cuts[i+1]-cuts[i],H,d],row:j});
  }
  for(const c of cells)c.volume=c.size[0]*c.size[1]*c.size[2];
  cells.forEach((a,i)=>cells.forEach((b,j)=>{
    if(j<=i||b.row-a.row>1)return;
    const side=a.row===b.row,lo=Math.max(a.at[0]-a.size[0]/2,b.at[0]-b.size[0]/2),hi=Math.min(a.at[0]+a.size[0]/2,b.at[0]+b.size[0]/2);
    if(side?Math.abs(lo-hi)>1e-6:hi-lo<1e-6)return;
    const u=side?H:d,v=side?d:hi-lo,length=side?(a.size[0]+b.size[0])/2:H;
    bonds.push({a:i,b:j,at:side?[lo,a.at[1],z]:[(lo+hi)/2,a.at[1]+H/2,z],normal:side?[1,0,0]:[0,1,0],area:u*v,length,stuff:bond,
      wide:[side?[0,1,0]:[0,0,1],side?[0,0,1]:[1,0,0],u*v**3/12,v*u**3/12,u/2,v/2]});
  }));
  const s=new Structure(cells,bonds,stuff);
  cells.forEach((c,i)=>{if(!c.row)s.hold(i);});
  return s;
}
// A structure inside the world of solid bodies. It stands still while it holds.
// When a contact would break it, that step is taken back, the loose parts
// become bodies, and the step runs again, so the blow moves the parts.
// A blow between hard bodies lasts about a millisecond (Hertz, 1882: a 40 kg
// steel ball at 9 m/s on brick, 0.9 ms). Forces are averaged over that time.
const BLOW=.001;
class Standing{
  constructor(R,world,structure,{friction=.6,bounce=.05}={}){
    Object.assign(this,{R,world,s:structure,friction,bounce});this.home=new Map();this.broken=0;this.solves=0;
    this.groups=[];this.make([...structure.cells.keys()],null);
    this.rest=structure.weight();structure.fail(this.rest);if(structure.bonds.some(b=>!b.whole))this.split();
  }
  make(ids,old){
    const {R,world,s}=this,held=ids.some(i=>s.held.has(i)),mass=ids.reduce((q,i)=>q+s.cells[i].volume,0);
    const mid=[0,1,2].map(k=>ids.reduce((q,i)=>q+s.cells[i].at[k]*s.cells[i].volume,0)/mass);
    const from=old?old.body:null,q=from?from.rotation():{x:0,y:0,z:0,w:1};
    // Place the part where it is now, with the speed of that spot.
    const arm=turn(q,mid.map((v,k)=>v-(old?old.mid[k]:mid[k]))),p=from?from.translation():{x:mid[0],y:mid[1],z:mid[2]},at=from?[p.x+arm[0],p.y+arm[1],p.z+arm[2]]:mid;
    const b=world.createRigidBody((held?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic()).setTranslation(...at).setRotation(q));
    if(from&&!held&&from.isDynamic()){const v=from.linvel(),w=from.angvel();b.setLinvel({x:v.x+w.y*arm[2]-w.z*arm[1],y:v.y+w.z*arm[0]-w.x*arm[2],z:v.z+w.x*arm[1]-w.y*arm[0]},true);b.setAngvel(w,true);}
    const g={body:b,ids,mid,held,safe:0};
    for(const i of ids){const c=s.cells[i];const col=world.createCollider(R.ColliderDesc.cuboid(...c.size.map(v=>v/2-1e-4)).setTranslation(...c.at.map((v,k)=>v-mid[k])).setMass(c.volume*s.stuff.density).setFriction(this.friction).setRestitution(this.bounce),b);this.home.set(col.handle,[g,i]);c.group=g;}
    this.groups.push(g);return g;
  }
  split(){
    const {id}=this.s.parts();
    for(const g of this.groups.slice()){
      const by=new Map();for(const i of g.ids){if(!by.has(id[i]))by.set(id[i],[]);by.get(id[i]).push(i);}
      if(by.size<2)continue;
      for(let i=0;i<g.body.numColliders();i++)this.home.delete(g.body.collider(i).handle);
      this.groups.splice(this.groups.indexOf(g),1);
      const parts=[...by.values()].map(ids=>this.make(ids,g));this.world.removeRigidBody(g.body);parts.forEach(q=>q.safe=0);
    }
  }
  // Contact forces of the last step, in the frame the structure was built in.
  loads(dt){
    const out=new Map();
    for(const [handle,[g,i]] of this.home){
      const col=this.world.getCollider(handle);
      const share=Math.min(1,dt/BLOW);this.world.contactPairsWith(col,other=>{
        const o=this.home.get(other.handle);if(o&&o[0]===g)return;
        this.world.contactPair(col,other,(m,flip)=>{
          const n=m.normal(),sign=flip?1:-1;let j=0;for(let k=0;k<m.numContacts();k++)j+=m.contactImpulse(k);
          if(!(j>0))return;
          if(!out.has(g))out.set(g,[]);const q=g.body.rotation();
          out.get(g).push([i,turn({x:-q.x,y:-q.y,z:-q.z,w:q.w},[n.x,n.y,n.z].map(v=>sign*v*j/dt*share)),j/dt*share]);
        });
      });
    }
    return out;
  }
  check(dt){
    let any=false;
    for(const [g,list] of this.loads(dt)){
      const total=list.reduce((q,l)=>q+l[2],0);if(g.ids.length<2||total<=1.02*g.safe)continue;
      const f=new Float64Array(this.s.x.length);
      if(g.held)for(const i of g.ids)for(let k=0;k<6;k++)f[6*i+k]=this.rest[6*i+k];
      for(const [i,p] of list)for(let k=0;k<3;k++)f[6*i+k]+=p[k];
      let pin=null;
      if(!g.held){// A free part: take away the motion it gets as a whole.
        const m=g.ids.map(i=>this.s.cells[i].volume*this.s.stuff.density),M=m.reduce((a,b)=>a+b,0),F=[0,0,0],N=[0,0,0];
        for(const [i,p] of list){const r=this.s.cells[i].at.map((v,k)=>v-g.mid[k]);p.forEach((v,k)=>F[k]+=v);N[0]+=r[1]*p[2]-r[2]*p[1];N[1]+=r[2]*p[0]-r[0]*p[2];N[2]+=r[0]*p[1]-r[1]*p[0];}
        const I=[[0,0,0],[0,0,0],[0,0,0]];
        g.ids.forEach((i,k)=>{const c=this.s.cells[i],r=c.at.map((v,q)=>v-g.mid[q]),rr=r[0]**2+r[1]**2+r[2]**2,z=c.size;for(let a=0;a<3;a++)for(let b=0;b<3;b++)I[a][b]+=m[k]*((a===b?rr+(z[0]**2+z[1]**2+z[2]**2-z[a]**2)/12:0)-r[a]*r[b]);});
        const w=require('./estimate').solve(I,N);
        g.ids.forEach((i,k)=>{const c=this.s.cells[i],r=c.at.map((v,q)=>v-g.mid[q]),z=c.size,a=[w[1]*r[2]-w[2]*r[1],w[2]*r[0]-w[0]*r[2],w[0]*r[1]-w[1]*r[0]];
          for(let q=0;q<3;q++){f[6*i+q]-=m[k]*(F[q]/M+a[q]);f[6*i+3+q]-=m[k]*(z[0]**2+z[1]**2+z[2]**2-z[q]**2)/12*w[q];}});
        pin=g.ids[0];
      }
      const keep=this.s.held;this.s.held=pin===null?new Set([...keep].filter(i=>g.ids.includes(i))):new Set([pin]);
      this.solves++;const n=this.s.fail(f,list.map(l=>l[0]));this.s.held=keep;
      if(n){this.broken+=n;any=true;}else g.safe=total;
    }
    return any;
  }
  step(){stepAll(this.world,[this]);}
  pose(i){const {body:b,mid}=this.s.cells[i].group,q=b.rotation(),p=b.translation(),a=turn(q,this.s.cells[i].at.map((v,k)=>v-mid[k]));return {at:[p.x+a[0],p.y+a[1],p.z+a[2]],turn:q};}
}
function turn(q,v){
  const c=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],u=[q.x,q.y,q.z],t=c(u,v).map(x=>2*x),s=c(u,t);
  return v.map((x,i)=>x+q.w*t[i]+s[i]);
}
function stepAll(w,list){
  const before=[];
  w.forEachRigidBody(b=>{if(b.isDynamic())before.push([b.handle,b.translation(),b.rotation(),b.linvel(),b.angvel()]);});
  w.step();
  if(!list.filter(s=>s.check(w.timestep)).length)return;
  for(const [h,p,q,v,a] of before){const b=w.getRigidBody(h);b.setTranslation(p,true);b.setRotation(q,true);b.setLinvel(v,true);b.setAngvel(a,true);}
  for(const s of list)s.split();
  w.step();
}
module.exports={STUFF,Structure,Standing,stepAll,grid,masonry};
