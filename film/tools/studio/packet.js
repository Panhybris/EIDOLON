'use strict';
// Immutable geometry and animation tracks for the Vulkan renderer.
// All offsets and lengths in the stream count little-endian 32-bit words.
const fs = require('node:fs');
const os = require('node:os');
const { Matrix4, Vector3, Quaternion, Euler } = require('three');
const rad = Math.PI / 180;
// Monotone cubic Hermite interpolation avoids overshoot of lens and scale values.
function sample(keys, time, curve='linear') {
  let i=0, hi=keys.length;
  while (i<hi) {
    const mid=(i+hi)>>>1;
    if(keys[mid][0]<time) i=mid+1; else hi=mid;
  }
  if (i === keys.length) return keys.at(-1).slice(1);
  if (!i) return keys[0].slice(1);
  const a = keys[i-1], b = keys[i], t = (time-a[0])/(b[0]-a[0]);
  if (curve!=='smooth') return a.slice(1).map((x,j)=>x+(b[j+1]-x)*t);
  const slope=(k,j)=>{
    if(!k || k===keys.length-1) return 0;
    const prev=keys[k-1], here=keys[k], next=keys[k+1];
    const left=(here[j]-prev[j])/(here[0]-prev[0]);
    const right=(next[j]-here[j])/(next[0]-here[0]);
    return left*right>0?2*left*right/(left+right):0;
  };
  return a.slice(1).map((x,j)=>x+(b[j+1]-x)*t*t*(3-2*t)+
    t*(1-t)*(b[0]-a[0])*((1-t)*slope(i-1,j+1)-t*slope(i,j+1)));
}
// The turns of a joint between its keys. Small turns, and turns around one axis, go as they always
// went: each angle by itself. A large turn around several axes at once goes the shortest way, as
// one turn, because its three angles taken one by one would twist the limb on the way.
const spin=d=>new Quaternion().setFromEuler(new Euler(d[0]*rad,d[1]*rad,d[2]*rad,'YXZ'));
const log=q=>{const s=q.w<0?-1:1,l=Math.hypot(q.x,q.y,q.z),k=l<1e-9?2*s:2*Math.atan2(l,q.w*s)/l*s;return new Vector3(q.x*k,q.y*k,q.z*k);};
const exp=v=>{const a=v.length();return a<1e-9?new Quaternion(v.x/2,v.y/2,v.z/2,1).normalize():new Quaternion().setFromAxisAngle(v.clone().divideScalar(a),a);};
const wide=(a,b)=>[1,2,3].filter(k=>Math.abs(b[k]-a[k])>30).length>1;
function turned(keys,time) {
  const plain=sample(keys,time,'smooth');
  let i=keys.findIndex(k=>k[0]>=time);
  if(i<1 || !wide(keys[i-1],keys[i])) return plain;
  const a=keys[i-1],b=keys[i],far=b[0]-a[0],t=(time-a[0])/far;
  const way=(k)=>k>0&&k<keys.length?log(spin(keys[k-1].slice(1)).invert().multiply(spin(keys[k].slice(1)))).divideScalar(keys[k][0]-keys[k-1][0]):null;
  // How fast it turns at a key, seen from the key. It rests where the turn changes its sense.
  const speed=k=>{const l=way(k),r=way(k+1);if(!l||!r)return new Vector3();const q=log(new Quaternion());for(const c of ['x','y','z'])q[c]=l[c]*r[c]>0?2*l[c]*r[c]/(l[c]+r[c]):0;return q;};
  const from=spin(a.slice(1)),d=log(from.clone().invert().multiply(spin(b.slice(1)))),end=speed(i).applyQuaternion(exp(d));
  const q=from.multiply(exp(d.clone().multiplyScalar(t*t*(3-2*t)).addScaledVector(speed(i-1),t*(1-t)*far*(1-t)).addScaledVector(end,-t*(1-t)*far*t)));
  // Back to three angles, of both ways to write them the one nearer to what stood there.
  const e=new Euler().setFromQuaternion(q,'YXZ'),near=(v,o)=>v+Math.round((o-v)/360)*360,x=e.x/rad,y=e.y/rad,z=e.z/rad;
  const one=[x,y,z].map((v,k)=>near(v,plain[k])),two=[180-x,y+180,z+180].map((v,k)=>near(v,plain[k])),off=w=>w.reduce((n,v,k)=>n+Math.abs(v-plain[k]),0);
  return off(two)<off(one)-1e-6?two:one;
}
function pose(x,y,z,rx=0,ry=0,rz=0,scale=1) {
  const q = new Quaternion().setFromEuler(new Euler(rx*rad,ry*rad,rz*rad,'YXZ'));
  return new Matrix4().compose(new Vector3(x,y,z),q,new Vector3().setScalar(scale));
}
function geometry(mesh) {
  const p = mesh.attributes.position;
  if (!mesh.attributes.normal) mesh.computeVertexNormals();
  const n = mesh.attributes.normal;
  const vertices = new Float32Array(p.count*6);
  for (let i=0; i<p.count; i++) {
    vertices.set([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)],6*i);
  }
  const indices = mesh.index ? Uint32Array.from(mesh.index.array) : Uint32Array.from({length:p.count}, (_,i)=>i);
  if (!vertices.length || !vertices.every(Number.isFinite) || !indices.length || indices.length%3 ||
      indices.some(x=>x>=p.count)) throw Error('Invalid triangle geometry');
  return {vertices, indices};
}
// Let the bodies move first and write down where each one is at every frame.
// Which blocks break, and into what, is known only when all is at rest.
function live(scene,world,steps,afloat,wakeCtx){
  const {frames,fps}=scene,walls=(scene.walls??[]).map(w=>w.standing),log=[];
  const owners=[...new Set(scene.objects.filter(o=>!o.child&&(o.owner.rb||o.owner.cell)).map(o=>o.owner))];
  const {trackWetness}=wakeCtx?require('./wake'):{};
  for(let frame=0;frame<frames;frame++){
    if(wakeCtx){
      const {sim,etaFrames,bodies}=wakeCtx,off=frame*sim.N*sim.N;
      for(let i=0;i<sim.N*sim.N;i++)etaFrames[off+i]=sim.eta[i];
      for(const b of bodies)b.track[frame]=b.wetState.wetness;
    }
    const now=new Map();
    for(const a of owners)
      if(a.rb){const p=a.rb.translation(),q=a.rb.rotation();now.set(a,{at:[p.x,p.y,p.z],turn:q});}
      else if(!a.cell.wall.standing.parted.has(a.cell.i))now.set(a,a.cell.wall.standing.pose(a.cell.i));
    for(const w of walls)for(const c of w.chunks)if(!c.gone)now.set(c,w.frame(c));
    log.push(now);
    if(frame+1<frames)for(let j=0;j<steps;j++){
      // Water forces change slowly. Refresh them 240 times a second.
      if(afloat.length&&j%8===0){
        const dt=8/(steps*fps),t=frame/fps+j/(steps*fps);
        if(wakeCtx){
          const {sim,water:w0,bodies}=wakeCtx;
          sim.clearDraft();
          for(const b of bodies){
            const p=b.rb.translation(),q=b.rb.rotation();
            if(b.shape.radius)sim.stampBody({type:'ball',cx:p.x,cy:p.y,cz:p.z,r:b.shape.radius},(x,z)=>w0.height(x,z,t));
            else if(b.shape.dims)sim.stampBody({type:'box',cx:p.x,cy:p.y,cz:p.z,hx:b.shape.dims[0]*.5,hy:b.shape.dims[1]*.5,hz:b.shape.dims[2]*.5,qx:q.x,qy:q.y,qz:q.z,qw:q.w},(x,z)=>w0.height(x,z,t));
          }
          sim.step(dt);
          for(const b of bodies){const info=b.wetFn(t,dt);trackWetness(info,dt,b.wetState);}
        }else{
          for(const wet of afloat)wet(t,dt);
        }
      }
      if(walls.length)require('./breaking').stepAll(world,walls);else world.step();
    }
  }
  // A block that broke is drawn as its final pieces from the first frame on.
  // Until it cracks they move as one, and they fit together exactly.
  const pieces=scene.objects.filter(o=>!o.child&&o.owner.cell?.wall.standing.parted.has(o.owner.cell.i));
  if(pieces.length){
    const Shards=require('./shards'),{triangles}=require('./space');
    // Child objects come right after the block they sit on.
    const lost=new Set(pieces.map(o=>o.owner));scene.objects=scene.objects.filter(o=>!lost.has(o.owner));
    for(const o of pieces){
      const {wall,i,gap}=o.owner.cell,w=wall.standing,size=wall.cells[i].size,fit=Shards.fit(size,gap,.003,7*i+1);
      for(const c of w.chunks)if(c.i===i&&!c.gone){
        const line=[];for(let q=c;q;q=q.from)line.push(q);line.push(o.owner);
        const {points,normals}=Shards.skin(c.solid,fit);
        const owner={matrix:new Matrix4(),keys:[],line};
        scene.objects.push({owner,child:false,paint:o.paint,mesh:triangles(points,normals)});
        // The mortar on a broken block breaks along the same cracks.
        for(const m of wall.mortar?.get(i)??[]){const bit=Shards.within(m.box,m.at,c.solid,size);if(bit)scene.objects.push({owner,child:true,paint:m.paint,mesh:triangles(...Shards.plain(bit))});}
      }
    }
  }
  return log;
}
function write(file, scene, world, steps, review, afloat=[], wakeCtx=null) {
  if (os.endianness() !== 'LE') throw Error('EID1 needs a little-endian host');
  const moves=world?live(scene,world,steps,afloat,wakeCtx):null;
  const cloud=moves&&scene.walls?require('./dust').film(scene,moves):null;
  const {width,height,fps,frames,sky,exposure,bloom,spp,bounces,lights,objects,cameras} = scene;
  const meshes = new Map();
  const water=objects.filter(o=>!o.child&&o.owner.water);
  const stocks=[...new Set(objects.map(o=>o.paint.stock).filter(Boolean))];
  if(stocks.length>32)throw Error('Use up to 32 distinct learned materials per film');
  const floating=new Map();
  for(const {owner} of objects)if(owner.buoy&&!floating.has(owner))
    floating.set(owner,require('./surfaces').floatPose(owner.buoy,scene.fps));
  for (const o of objects) if (!meshes.has(o.mesh)) meshes.set(o.mesh, meshes.size);
  const descriptor = fs.openSync(file,'w');
  const send = view => {
    let at = 0;
    const bytes=Buffer.from(view.buffer,view.byteOffset,view.byteLength);
    while (at < bytes.length) at += fs.writeSync(descriptor,bytes,at,bytes.length-at);
  };
  const uint = (...v)=>send(new Uint32Array(v));
  const floats = v=>send(new Float32Array(v));
  let triangles = 0;
  try {
    uint(0x31444945,width,height,fps,frames,meshes.size,objects.length,lights.length,spp,bounces);
    floats([...sky,exposure,bloom,...lights.flat()]);
    for (const mesh of meshes.keys()) {
      const {vertices,indices} = geometry(mesh);
      triangles += indices.length/3;
      uint(vertices.length/6,indices.length/3);
      send(vertices);
      send(indices);
    }
    for (const o of objects) { uint(meshes.get(o.mesh)); floats(o.paint); }
    const row = new Float32Array(9+objects.length*12);
    const v = new Vector3(), q = new Quaternion(), unit = new Vector3(1,1,1);
    const rig=require('./mount')(scene);
    for (let frame=0;frame<frames;frame++) {
      const time = frame/fps;
      row.set(sample(cameras,time,scene.curve));
      if(rig)rig(row,time);
      if(scene.afloat){
        // The camera rides the long waves at its own spot, as a swimmer would.
        const {water,clearance}=scene.afloat,lift=water.swell(row[0],row[2],time)+clearance;
        const [dx,dz]=water.drift(row[0],row[2],time);
        row[0]+=dx;row[2]+=dz;row[3]+=dx;row[5]+=dz;
        row[1]+=lift;row[4]+=.75*lift+.25*water.swell(row[3],row[5],time);
      }
      let offset = 9;
      for (const o of objects) {
        const a = o.owner;
        if (!o.child) {
          if (a.rb||a.cell||a.line) {const now=moves[frame],p=now.get(a.line?a.line.find(c=>now.has(c)):a);a.matrix.compose(v.set(...p.at),q.copy(p.turn),unit);}
          if (a.keys.length) a.matrix = pose(...require('./ground').carry(a,sample(a.keys,time,scene.curve)));
        }
        const local = typeof o.local==='function' ? o.local(a.matrix,time) : o.local;
        if(!o.child&&a.buoy)a.floatMatrix=floating.get(a)(a.matrix,time);
        const base=a.buoy?a.floatMatrix:a.matrix;
        const m = (local ? new Matrix4().multiplyMatrices(base,local) : base).elements;
        for (let j=0;j<16;j++) if ((j&3)!==3) row[offset++] = m[j];
      }
      require('./projection').evaluate(scene,frame,row,review);
      if (!row.every(Number.isFinite)) throw Error('Non-finite pose at frame ' + frame);
      send(row);
    }
    const clouds=objects.filter(o=>o.mesh.splats);
    if(clouds.length){
      uint(0x54504C53,clouds.length);
      for(const o of clouds){uint(objects.indexOf(o),o.mesh.count);send(o.mesh.splats);}
    }
    if(cloud)for(const part of cloud.parts)send(part);
    if(scene.clouds)for(const part of require('./clouds').pack({...scene.clouds,haze:scene.haze??.1}))send(part);
    const deforms=objects.filter(o=>!o.child&&o.owner.deform);
    if(deforms.length){
      const streams=require('./soft').bakeFrames(scene,moves,deforms);
      uint(0x4D46444D,deforms.length);
      for(let i=0;i<deforms.length;i++){
        uint(objects.indexOf(deforms[i]),deforms[i].mesh.attributes.position.count);
        send(streams[i]);
      }
    }
    if(wakeCtx){
      const {sim,seaObj,bodies,etaFrames}=wakeCtx;
      const wetObjs=bodies.map(b=>({idx:objects.findIndex(o=>!o.child&&o.owner===b.owner),track:b.track})).filter(w=>w.idx>=0);
      uint(0x454B4157,objects.indexOf(seaObj),sim.N,wetObjs.length);
      floats([sim.cx,sim.cz,sim.span]);
      send(etaFrames);
      for(const w of wetObjs){uint(w.idx);send(w.track);}
    }
    if(scene.people?.some(p=>p.model.words))for(const part of require('./shape').pack(scene))send(part);
    for(const part of require('./folk').pack(scene))send(part);
    for(const part of require('./ground').pack(scene))send(part);
    const fades=require('./lights').levels(scene);
    const {beams=[]}=scene,rough=water.find(o=>o.owner.water.chop!==undefined)?.owner.water;
    if(fades.length||beams.length||scene.mist||scene.rain||rough){
      uint(0x31455645,fades.length);
      for(const f of fades){
        uint(f.kind,f.kind===0?lights.indexOf(f.light):f.kind===1||f.kind===5?objects.indexOf(f.object):0);
        floats(Array.from({length:frames},(_,i)=>sample(f.keys,i/fps,scene.curve)[0]));
      }
      uint(beams.length);
      for(const b of beams){uint(lights.indexOf(b.light));floats([b.heading,b.rate,b.pitch,b.width]);}
      floats([...(scene.mist??[-1,-1,-1]),scene.rain??0,rough?.chop??0,rough?.foam??0]);
    }
    for(const part of require('./lights').pack(scene))send(part);
    // Optional, versioned trailer for shaped lights and layered finishes.
    // Motion offsets stay unchanged for readers of the base EID1 stream.
    if(scene.horizon||stocks.length||water.length||lights.some(l=>l.axes)||objects.some(o=>o.paint.finish)){
      uint(scene.horizon?0x34584645:stocks.length?0x33584645:water.length?0x32584645:0x31584645);
      for(const light of lights)floats(light.axes&&light.kind!=='spot'?light.axes:[0,0,0,0,0,0]);
      for(const {paint} of objects)floats([paint.finish||0,paint.baseIor||1.5,paint.coatIor||1.5]);
      if(water.length||stocks.length||scene.horizon){
        uint(water.length);
        for(const o of water){
          const {waves}=o.owner.water;
          uint(objects.indexOf(o),waves.length);
          for(const w of waves)floats([w.a,w.kx,w.kz,w.phase,w.omega]);
        }
      }
      if(stocks.length||scene.horizon){
        uint(stocks.length);
        for(const stock of stocks){
          floats([stock.span]);
          send(require('./stock').synthesize(stock));
        }
        send(Uint32Array.from(objects,o=>o.paint.stock?
          1+stocks.indexOf(o.paint.stock)+(o.owner.buoy&&o.paint.finish===7?64:0):0));
      }
      if(scene.horizon){
        floats([scene.horizon.rotation,scene.horizon.gain]);
        send(scene.horizon.data);
      }
    }
  } finally { fs.closeSync(descriptor); }
  return {width,height,fps,frames,spp,bounces,meshes:meshes.size,triangles,instances:objects.length,
    bodies:objects.filter(o=>!o.child && o.owner.rb?.isDynamic()).length,lights:lights.length};
}
module.exports = {turned, sample, pose, write };
