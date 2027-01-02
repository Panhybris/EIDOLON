'use strict';
// Reads a .glb model: which parts, joints, clips and face shapes it has, and
// the points that hair can grow on. film/src/GltfAsset.cs loads the same parts
// in the same order.
const fs=require('node:fs'),path=require('node:path');
const COUNT={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const TYPE={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
function read(file) {
  const raw=fs.readFileSync(file);
  if(raw.length<20||raw.readUInt32LE(0)!==0x46546C67)throw Error(path.basename(file)+' is not a .glb model');
  const size=raw.readUInt32LE(12),json=JSON.parse(raw.toString('utf8',20,20+size));
  let bin=Buffer.alloc(0);
  for(let at=20+size;at+8<=raw.length;at+=8+raw.readUInt32LE(at))
    if(raw.readUInt32LE(at+4)===0x004E4942){bin=raw.subarray(at+8,at+8+raw.readUInt32LE(at));break;}
  const numbers=i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],per=COUNT[a.type],T=TYPE[a.componentType],wide=T.BYTES_PER_ELEMENT;
    const from=(v.byteOffset??0)+(a.byteOffset??0),step=v.byteStride??wide*per,out=new (a.normalized?Float32Array:T)(a.count*per);
    if(a.sparse)throw Error(path.basename(file)+' stores points sparsely. Export it without sparse accessors');
    const top={Uint8Array:255,Uint16Array:65535,Int8Array:127,Int16Array:32767}[T.name];
    const view=new DataView(bin.buffer,bin.byteOffset,bin.length),get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];
    for(let k=0;k<a.count;k++)for(let c=0;c<per;c++){
      const n=view[get](from+k*step+c*wide,true);out[k*per+c]=a.normalized?n/top:n;
    }
    return out;
  };
  const parts=[];
  for(const node of json.nodes??[]) {
    if(node.mesh===undefined)continue;
    const mesh=json.meshes[node.mesh];
    for(const p of mesh.primitives)if(p.attributes.POSITION!==undefined)
      parts.push({mesh:mesh.name??'',material:json.materials?.[p.material]?.name??'',skinned:node.skin!==undefined,
        attributes:p.attributes,indices:p.indices,shapes:mesh.extras?.targetNames??[],numbers});
  }
  if(!parts.length)throw Error(path.basename(file)+' has no surface');
  // Where a joint is at rest, in the model's own places.
  const up=new Map();(json.nodes??[]).forEach((n,i)=>n.children?.forEach(c=>up.set(c,i)));
  const place=name=>{
    let i=json.nodes.findIndex(n=>n.name===name),p=[0,0,0];
    for(;i>=0;i=up.get(i)??-1) {
      const {translation:t=[0,0,0],rotation:q=[0,0,0,1],scale:s=[1,1,1]}=json.nodes[i],v=p.map((x,c)=>x*s[c]);
      const a=[2*(q[1]*v[2]-q[2]*v[1]),2*(q[2]*v[0]-q[0]*v[2]),2*(q[0]*v[1]-q[1]*v[0])];
      p=[v[0]+q[3]*a[0]+q[1]*a[2]-q[2]*a[1]+t[0],v[1]+q[3]*a[1]+q[2]*a[0]-q[0]*a[2]+t[1],v[2]+q[3]*a[2]+q[0]*a[1]-q[1]*a[0]+t[2]];
    }
    return p;
  };
  // All bones as the model has them at a moment of one of its clips, each in the space of the bone above it.
  const nodes=json.nodes??[],rest=nodes.map((n,i)=>({name:n.name??'bone'+i,up:up.get(i)??-1,t:n.translation??[0,0,0],q:n.rotation??[0,0,0,1],s:n.scale?.[0]??1}));let clipsRead=new Map();
  const bones=(clip,time)=>{
    const out=rest.map(b=>({...b,turn:[0,0,0]}));if(!clip)return out;
    if(!clipsRead.has(clip)){const a=(json.animations??[]).find((a,i)=>(a.name??'clip'+i)===clip);clipsRead.set(clip,a?a.channels.filter(c=>['translation','rotation','scale'].includes(c.target.path)).map(c=>{const k=a.samplers[c.sampler];return {node:c.target.node,path:c.target.path,at:numbers(k.input),v:numbers(k.output),how:k.interpolation??'LINEAR'};}):[]);}
    const tracks=clipsRead.get(clip),far=Math.max(0,...tracks.map(k=>k.at.at(-1))),t=far>0?((time%far)+far)%far:0;
    for(const k of tracks){const n=k.path==='rotation'?4:3,cubic=k.how==='CUBICSPLINE',get=i=>[...k.v.subarray((cubic?3*i+1:i)*n,(cubic?3*i+1:i)*n+n)];let i=0;while(i<k.at.length-1&&k.at[i+1]<=t)i++;let v=get(i);
      if(i<k.at.length-1&&t>k.at[i]&&k.how!=='STEP'){const b=get(i+1),u=(t-k.at[i])/(k.at[i+1]-k.at[i]);if(n===4){let d=v.reduce((s,x,c)=>s+x*b[c],0),e=d<0?-1:1;d=Math.min(1,Math.abs(d));const a=Math.acos(d),p=a<1e-4?1-u:Math.sin((1-u)*a)/Math.sin(a),q=a<1e-4?u:Math.sin(u*a)/Math.sin(a);v=v.map((x,c)=>x*p+b[c]*q*e);const l=Math.hypot(...v);v=v.map(x=>x/l);}else v=v.map((x,c)=>x+(b[c]-x)*u);}
      const o=out[k.node];if(k.path==='rotation')o.q=v;else if(k.path==='translation')o.t=v;else o.s=v[0];}
    return out;
  };
  // Shoes lift a person off the ground.
  const lift=json.extras?.sole??0,above=name=>{const p=place(name);p[1]+=lift;return p;};
  const standing=json.extras?.standing??Math.max(...parts.map(p=>json.accessors[p.attributes.POSITION].max?.[1]??0),.01);
  return {file,parts,bones,lift,extras:json.extras,place:above,standing,joints:[...new Set((json.skins??[]).flatMap(s=>s.joints.map(j=>json.nodes[j].name)))],
    clips:(json.animations??[]).map((a,i)=>a.name??'clip'+i),shapes:[...new Set(parts.flatMap(p=>p.shapes))].filter(s=>!s.endsWith('_half'))};
}
module.exports={read};
